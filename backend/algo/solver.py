"""Generic monotonic search-on-answer engine (stdlib only, zero web/DB imports).

Supports:
- linear_scan_min: naive x = LO, LO+1, ... (with optional safe cap & projected time)
- binary_search_min: floor-mid [LO, HI] for F,...,F,T,...,T (1-call HI pre-check)
- binary_search_max: ceil-mid [LO, HI] for T,...,T,F,...,F (1-call LO pre-check)
- exponential_search_min: galloping from LO then binary search inside bracket
"""

from __future__ import annotations

import math
import time
import tracemalloc
from dataclasses import dataclass, field
from typing import Any, Callable


@dataclass(frozen=True)
class ProbeStep:
    step: int
    lo: int
    mid: int
    hi: int
    feasible: bool
    check_ms: float
    note: str = ""

    def to_dict(self) -> dict[str, Any]:
        return {
            "step": self.step,
            "lo": self.lo,
            "mid": self.mid,
            "hi": self.hi,
            "feasible": self.feasible,
            "check_ms": round(self.check_ms, 5),
            "note": self.note,
        }


@dataclass
class SolveResult:
    algorithm: str
    status: str  # OPTIMAL | INFEASIBLE | CAPPED | INVALID_INPUT
    lo: int
    hi: int
    optimal: int | None
    feasible_calls: int
    total_solve_ms: float
    p95_check_ms: float
    avg_check_ms: float
    solves_per_sec: float
    min_check_ms: float = 0.0
    max_check_ms: float = 0.0
    peak_mem_kb: float | None = None
    check_times_ms: list[float] = field(default_factory=list)
    trace: list[ProbeStep] = field(default_factory=list)
    projected_total_ms: float | None = None
    reason: str | None = None

    def to_dict(self, *, include_trace: bool = True, max_trace: int = 200) -> dict[str, Any]:
        out: dict[str, Any] = {
            "algorithm": self.algorithm,
            "status": self.status,
            "lo": self.lo,
            "hi": self.hi,
            "optimal": self.optimal,
            "feasible_calls": self.feasible_calls,
            "total_solve_ms": round(self.total_solve_ms, 4),
            "p95_check_ms": round(self.p95_check_ms, 5),
            "min_check_ms": round(self.min_check_ms, 5),
            "max_check_ms": round(self.max_check_ms, 5),
            "avg_check_ms": round(self.avg_check_ms, 5),
            "solves_per_sec": round(self.solves_per_sec, 2),
            "peak_mem_kb": round(self.peak_mem_kb, 2) if self.peak_mem_kb is not None else None,
            "projected_total_ms": round(self.projected_total_ms, 4) if self.projected_total_ms is not None else None,
            "reason": self.reason,
        }
        if include_trace:
            out["trace"] = [s.to_dict() for s in self.trace[:max_trace]]
            out["trace_truncated"] = len(self.trace) > max_trace
        return out


def compute_p95_ms(times_ms: list[float]) -> float:
    """Nearest-rank 95th percentile latency in milliseconds."""
    if not times_ms:
        return 0.0
    ordered = sorted(times_ms)
    idx = max(0, math.ceil(0.95 * len(ordered)) - 1)
    return ordered[idx]


def _measure_peak_kb(run_fn: Callable[[], Any]) -> float | None:
    """Measure peak Python heap allocation of one untimed run (KB)."""
    if tracemalloc.is_tracing():
        return None
    tracemalloc.start()
    try:
        run_fn()
        _, peak_bytes = tracemalloc.get_traced_memory()
    finally:
        tracemalloc.stop()
    return peak_bytes / 1024.0


def _finalize(
    *,
    algorithm: str,
    status: str,
    lo: int,
    hi: int,
    optimal: int | None,
    t0: float,
    times: list[float],
    trace: list[ProbeStep],
    peak_mem_kb: float | None = None,
    projected_total_ms: float | None = None,
    reason: str | None = None,
) -> SolveResult:
    total_ms = (time.perf_counter() - t0) * 1000.0
    avg_ms = (sum(times) / len(times)) if times else 0.0
    min_ms = min(times) if times else 0.0
    max_ms = max(times) if times else 0.0
    p95_ms = compute_p95_ms(times)
    sps = (1000.0 / total_ms) if total_ms > 0 else 0.0
    return SolveResult(
        algorithm=algorithm,
        status=status,
        lo=lo,
        hi=hi,
        optimal=optimal,
        feasible_calls=len(times),
        total_solve_ms=total_ms,
        p95_check_ms=p95_ms,
        min_check_ms=min_ms,
        max_check_ms=max_ms,
        avg_check_ms=avg_ms,
        solves_per_sec=sps,
        peak_mem_kb=peak_mem_kb,
        check_times_ms=times,
        trace=trace,
        projected_total_ms=projected_total_ms,
        reason=reason,
    )


def binary_search_min(
    lo: int,
    hi: int,
    feasible_fn: Callable[[int], bool],
    *,
    note_fn: Callable[[int, bool], str] | None = None,
    record_trace: bool = True,
    measure_memory: bool = False,
) -> SolveResult:
    """Find smallest x in [lo, hi] with feasible_fn(x) == True (monotonic F,...,F,T,...,T)."""
    t0 = time.perf_counter()
    if lo > hi:
        return _finalize(
            algorithm="binary_min",
            status="INVALID_INPUT",
            lo=lo,
            hi=hi,
            optimal=None,
            t0=t0,
            times=[],
            trace=[],
            reason=f"Invalid range: LO ({lo}) > HI ({hi}).",
        )

    times: list[float] = []
    trace: list[ProbeStep] = []

    def probe(x: int, cur_lo: int, cur_hi: int) -> bool:
        c0 = time.perf_counter()
        ok = bool(feasible_fn(x))
        c_ms = (time.perf_counter() - c0) * 1000.0
        times.append(c_ms)
        if record_trace:
            note = note_fn(x, ok) if note_fn else ("Feasible — search lower" if ok else "Too small — search higher")
            trace.append(ProbeStep(len(times), cur_lo, x, cur_hi, ok, c_ms, note))
        return ok

    # 1-call upper-bound pre-check catches INFEASIBLE immediately
    if not probe(hi, lo, hi):
        peak_kb = _measure_peak_kb(lambda: binary_search_min(lo, hi, feasible_fn, record_trace=False, measure_memory=False)) if measure_memory else None
        return _finalize(
            algorithm="binary_min",
            status="INFEASIBLE",
            lo=lo,
            hi=hi,
            optimal=None,
            t0=t0,
            times=times,
            trace=trace,
            peak_mem_kb=peak_kb,
            reason=f"Upper bound HI={hi} is infeasible.",
        )

    cur_lo, cur_hi = lo, hi
    while cur_lo < cur_hi:
        mid = cur_lo + (cur_hi - cur_lo) // 2
        if probe(mid, cur_lo, cur_hi):
            cur_hi = mid
        else:
            cur_lo = mid + 1

    peak_kb = _measure_peak_kb(lambda: binary_search_min(lo, hi, feasible_fn, record_trace=False, measure_memory=False)) if measure_memory else None
    return _finalize(
        algorithm="binary_min",
        status="OPTIMAL",
        lo=lo,
        hi=hi,
        optimal=cur_lo,
        t0=t0,
        times=times,
        trace=trace,
        peak_mem_kb=peak_kb,
    )


def binary_search_max(
    lo: int,
    hi: int,
    feasible_fn: Callable[[int], bool],
    *,
    note_fn: Callable[[int, bool], str] | None = None,
    record_trace: bool = True,
) -> SolveResult:
    """Find largest x in [lo, hi] with feasible_fn(x) == True (monotonic T,...,T,F,...,F)."""
    t0 = time.perf_counter()
    if lo > hi:
        return _finalize(
            algorithm="binary_max",
            status="INVALID_INPUT",
            lo=lo,
            hi=hi,
            optimal=None,
            t0=t0,
            times=[],
            trace=[],
            reason=f"Invalid range: LO ({lo}) > HI ({hi}).",
        )

    times: list[float] = []
    trace: list[ProbeStep] = []

    def probe(x: int, cur_lo: int, cur_hi: int) -> bool:
        c0 = time.perf_counter()
        ok = bool(feasible_fn(x))
        c_ms = (time.perf_counter() - c0) * 1000.0
        times.append(c_ms)
        if record_trace:
            note = note_fn(x, ok) if note_fn else ("Feasible — search higher" if ok else "Infeasible — search lower")
            trace.append(ProbeStep(len(times), cur_lo, x, cur_hi, ok, c_ms, note))
        return ok

    if not probe(lo, lo, hi):
        return _finalize(
            algorithm="binary_max",
            status="INFEASIBLE",
            lo=lo,
            hi=hi,
            optimal=None,
            t0=t0,
            times=times,
            trace=trace,
            reason=f"Lower bound LO={lo} is infeasible.",
        )

    cur_lo, cur_hi = lo, hi
    while cur_lo < cur_hi:
        mid = cur_lo + (cur_hi - cur_lo + 1) // 2
        if probe(mid, cur_lo, cur_hi):
            cur_lo = mid
        else:
            cur_hi = mid - 1

    return _finalize(
        algorithm="binary_max",
        status="OPTIMAL",
        lo=lo,
        hi=hi,
        optimal=cur_lo,
        t0=t0,
        times=times,
        trace=trace,
    )


def exponential_search_min(
    lo: int,
    hi: int,
    feasible_fn: Callable[[int], bool],
    *,
    note_fn: Callable[[int, bool], str] | None = None,
    record_trace: bool = True,
    measure_memory: bool = False,
) -> SolveResult:
    """Gallop outward from LO (offset 0, 1, 2, 4, ...) then binary search the tight bracket.

    Complexity: O(log(x* - LO + 1) * cost(check)). Optimal when x* is near LO.
    """
    t0 = time.perf_counter()
    if lo > hi:
        return _finalize(
            algorithm="exponential_min",
            status="INVALID_INPUT",
            lo=lo,
            hi=hi,
            optimal=None,
            t0=t0,
            times=[],
            trace=[],
            reason=f"Invalid range: LO ({lo}) > HI ({hi}).",
        )

    times: list[float] = []
    trace: list[ProbeStep] = []

    def probe(x: int, cur_lo: int, cur_hi: int, prefix: str = "") -> bool:
        c0 = time.perf_counter()
        ok = bool(feasible_fn(x))
        c_ms = (time.perf_counter() - c0) * 1000.0
        times.append(c_ms)
        if record_trace:
            base = note_fn(x, ok) if note_fn else ("Feasible — narrow down" if ok else "Too small — double step")
            trace.append(ProbeStep(len(times), cur_lo, x, cur_hi, ok, c_ms, f"{prefix}{base}"))
        return ok

    # Check LO first
    if probe(lo, lo, hi, "[Gallop] "):
        peak_kb = _measure_peak_kb(lambda: exponential_search_min(lo, hi, feasible_fn, record_trace=False, measure_memory=False)) if measure_memory else None
        return _finalize(
            algorithm="exponential_min",
            status="OPTIMAL",
            lo=lo,
            hi=hi,
            optimal=lo,
            t0=t0,
            times=times,
            trace=trace,
            peak_mem_kb=peak_kb,
        )

    prev = lo
    step = 1
    found_hi = None
    while prev < hi:
        cand = min(hi, lo + step)
        ok = probe(cand, prev + 1, hi, "[Gallop] ")
        if ok:
            found_hi = cand
            break
        prev = cand
        if cand == hi:
            peak_kb = _measure_peak_kb(lambda: exponential_search_min(lo, hi, feasible_fn, record_trace=False, measure_memory=False)) if measure_memory else None
            return _finalize(
                algorithm="exponential_min",
                status="INFEASIBLE",
                lo=lo,
                hi=hi,
                optimal=None,
                t0=t0,
                times=times,
                trace=trace,
                peak_mem_kb=peak_kb,
                reason=f"Upper bound HI={hi} is infeasible.",
            )
        step *= 2

    if found_hi is None:
        peak_kb = _measure_peak_kb(lambda: exponential_search_min(lo, hi, feasible_fn, record_trace=False, measure_memory=False)) if measure_memory else None
        return _finalize(
            algorithm="exponential_min",
            status="INFEASIBLE",
            lo=lo,
            hi=hi,
            optimal=None,
            t0=t0,
            times=times,
            trace=trace,
            peak_mem_kb=peak_kb,
            reason=f"Upper bound HI={hi} is infeasible.",
        )

    cur_lo, cur_hi = prev + 1, found_hi
    while cur_lo < cur_hi:
        mid = cur_lo + (cur_hi - cur_lo) // 2
        if probe(mid, cur_lo, cur_hi, "[Binary] "):
            cur_hi = mid
        else:
            cur_lo = mid + 1

    peak_kb = _measure_peak_kb(lambda: exponential_search_min(lo, hi, feasible_fn, record_trace=False, measure_memory=False)) if measure_memory else None
    return _finalize(
        algorithm="exponential_min",
        status="OPTIMAL",
        lo=lo,
        hi=hi,
        optimal=cur_lo,
        t0=t0,
        times=times,
        trace=trace,
        peak_mem_kb=peak_kb,
    )


def linear_scan_min(
    lo: int,
    hi: int,
    feasible_fn: Callable[[int], bool],
    *,
    max_probes: int | None = 5_000,
    note_fn: Callable[[int, bool], str] | None = None,
    record_trace: bool = True,
    max_trace: int = 200,
    measure_memory: bool = False,
) -> SolveResult:
    """Naive linear probing: x = LO, LO+1, ... until first True (capped cleanly if needed)."""
    t0 = time.perf_counter()
    if lo > hi:
        return _finalize(
            algorithm="linear_min",
            status="INVALID_INPUT",
            lo=lo,
            hi=hi,
            optimal=None,
            t0=t0,
            times=[],
            trace=[],
            reason=f"Invalid range: LO ({lo}) > HI ({hi}).",
        )

    times: list[float] = []
    trace: list[ProbeStep] = []
    limit = (hi - lo + 1) if max_probes is None else max(1, min(max_probes, hi - lo + 1))

    for idx in range(limit):
        cand = lo + idx
        c0 = time.perf_counter()
        ok = bool(feasible_fn(cand))
        c_ms = (time.perf_counter() - c0) * 1000.0
        times.append(c_ms)
        if record_trace and len(trace) < max_trace:
            note = note_fn(cand, ok) if note_fn else ("First feasible value found" if ok else "Infeasible — increment by 1")
            trace.append(ProbeStep(len(times), cand, cand, hi, ok, c_ms, note))
        if ok:
            peak_kb = _measure_peak_kb(lambda: linear_scan_min(lo, hi, feasible_fn, max_probes=max_probes, record_trace=False, measure_memory=False)) if measure_memory else None
            return _finalize(
                algorithm="linear_min",
                status="OPTIMAL",
                lo=lo,
                hi=hi,
                optimal=cand,
                t0=t0,
                times=times,
                trace=trace,
                peak_mem_kb=peak_kb,
            )

    if limit >= (hi - lo + 1):
        peak_kb = _measure_peak_kb(lambda: linear_scan_min(lo, hi, feasible_fn, max_probes=max_probes, record_trace=False, measure_memory=False)) if measure_memory else None
        return _finalize(
            algorithm="linear_min",
            status="INFEASIBLE",
            lo=lo,
            hi=hi,
            optimal=None,
            t0=t0,
            times=times,
            trace=trace,
            peak_mem_kb=peak_kb,
            reason=f"All values in [{lo}, {hi}] are infeasible.",
        )

    avg_ms = sum(times) / len(times)
    full_range = hi - lo + 1
    peak_kb = _measure_peak_kb(lambda: linear_scan_min(lo, hi, feasible_fn, max_probes=max_probes, record_trace=False, measure_memory=False)) if measure_memory else None
    return _finalize(
        algorithm="linear_min",
        status="CAPPED",
        lo=lo,
        hi=hi,
        optimal=None,
        t0=t0,
        times=times,
        trace=trace,
        peak_mem_kb=peak_kb,
        projected_total_ms=avg_ms * full_range,
        reason=f"Stopped at safe cap of {limit:,} probes (full range {full_range:,}).",
    )
