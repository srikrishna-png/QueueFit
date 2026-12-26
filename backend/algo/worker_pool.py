"""Batch-Queue Concurrency Sizing simulator & solver (Option 2: FIFO Min-Heap).

Problem:
Given ordered job durations [d_0, d_1, ..., d_{M-1}] and a hard per-job completion
deadline T, find the minimum worker-pool size K* in [LO, HI] such that FIFO dispatch
(each job assigned to whichever worker frees up earliest, tracked with a min-heap)
finishes every job at or before T.

Monotonicity Guarantee:
Under identical independent workers, fixed FIFO order, and fixed durations starting at t=0,
increasing worker count K can only decrease (or keep equal) every job's start and finish
time. Therefore feasible(K) is strictly monotonic: F, F, ..., F, T, T, ..., T.
"""

from __future__ import annotations

import heapq
import math
import time
from dataclasses import dataclass
from typing import Any, Literal, Sequence

from .solver import SolveResult, binary_search_min, exponential_search_min, linear_scan_min

AlgoChoice = Literal["binary_min", "exponential_min", "linear_min"]


@dataclass(frozen=True)
class SimOutcome:
    feasible: bool
    workers: int
    makespan: int
    offending_job_index: int | None
    offending_job_finish: int | None
    total_work: int
    utilization_pct: float
    reason: str | None
    schedule: list[dict[str, Any]] | None = None


@dataclass
class WorkerPoolResult:
    status: str  # OPTIMAL | EMPTY_DEMAND | INFEASIBLE | INVALID_INPUT
    algorithm: str
    optimal_workers: int | None
    deadline: int
    job_count: int
    total_work: int
    max_job: int
    naive_lower_bound: int
    naive_underestimates: bool
    lo: int
    hi: int
    solve: SolveResult | None
    linear_compare: SolveResult | None
    proof: dict[str, Any] | None
    utilization_pct: float | None
    makespan: int | None
    slack: int | None
    schedule: list[dict[str, Any]] | None
    monotonicity_strip: list[dict[str, Any]] | None
    reason: str | None
    total_compute_ms: float

    def to_dict(self, *, include_trace: bool = True, max_schedule: int = 300) -> dict[str, Any]:
        return {
            "status": self.status,
            "algorithm": self.algorithm,
            "optimal_workers": self.optimal_workers,
            "deadline": self.deadline,
            "job_count": self.job_count,
            "total_work": self.total_work,
            "max_job": self.max_job,
            "naive_lower_bound": self.naive_lower_bound,
            "naive_underestimates": self.naive_underestimates,
            "lo": self.lo,
            "hi": self.hi,
            "solve": self.solve.to_dict(include_trace=include_trace) if self.solve else None,
            "linear_compare": self.linear_compare.to_dict(include_trace=include_trace) if self.linear_compare else None,
            "proof": self.proof,
            "utilization_pct": round(self.utilization_pct, 2) if self.utilization_pct is not None else None,
            "makespan": self.makespan,
            "slack": self.slack,
            "schedule": self.schedule[:max_schedule] if self.schedule is not None else None,
            "schedule_truncated": (len(self.schedule) > max_schedule) if self.schedule is not None else False,
            "monotonicity_strip": self.monotonicity_strip,
            "reason": self.reason,
            "total_compute_ms": round(self.total_compute_ms, 4),
        }


def validate_worker_inputs(
    durations: Sequence[Any],
    deadline: Any,
    lo: Any | None = None,
    hi: Any | None = None,
) -> tuple[list[int], int, int | None, int | None]:
    """Validate strictly (no bools masquerading as ints, no negatives/NaN)."""
    if isinstance(deadline, bool) or not isinstance(deadline, int):
        raise ValueError("Deadline T must be a positive integer.")
    if deadline <= 0:
        raise ValueError(f"Deadline T must be > 0 (got {deadline}).")

    clean: list[int] = []
    for idx, d in enumerate(durations):
        if isinstance(d, bool) or not isinstance(d, int):
            raise ValueError(f"Job #{idx + 1} duration must be a non-negative integer (got {d!r}).")
        if d < 0:
            raise ValueError(f"Job #{idx + 1} duration cannot be negative (got {d}).")
        clean.append(d)

    lo_val = lo
    hi_val = hi
    if lo_val is not None:
        if isinstance(lo_val, bool) or not isinstance(lo_val, int) or lo_val < 0:
            raise ValueError(f"Lower bound LO must be a non-negative integer (got {lo_val!r}).")
    if hi_val is not None:
        if isinstance(hi_val, bool) or not isinstance(hi_val, int) or hi_val < 0:
            raise ValueError(f"Upper bound HI must be a non-negative integer (got {hi_val!r}).")
    if lo_val is not None and hi_val is not None and lo_val > hi_val:
        raise ValueError(f"Lower bound LO ({lo_val}) cannot exceed HI ({hi_val}).")
    return clean, deadline, lo_val, hi_val


def worker_pool_feasible(durations: Sequence[int], deadline: int, workers: int) -> bool:
    """Fast O(M log min(K, M)) feasibility check with zero wasted heap allocation.

    Crucial optimization: when workers >= len(durations), every job starts at t = 0
    on its own worker, so we simply check max(durations) <= deadline in O(M) with O(1) space.
    """
    m = len(durations)
    if m == 0:
        return True
    if workers <= 0:
        return False

    if workers >= m:
        for d in durations:
            if d > deadline:
                return False
        return True

    # Initialize heap directly from the first `workers` jobs (O(K) heapify, never allocates > M)
    first_slice = list(durations[:workers])
    for d in first_slice:
        if d > deadline:
            return False

    if workers == 1:
        total = first_slice[0]
        for i in range(1, m):
            total += durations[i]
            if total > deadline:
                return False
        return True

    heapq.heapify(first_slice)
    heappush = heapq.heappush
    heappop = heapq.heappop

    for i in range(workers, m):
        dur = durations[i]
        if dur > deadline:
            return False
        earliest = heappop(first_slice)
        finish = earliest + dur
        if finish > deadline:
            return False
        heappush(first_slice, finish)

    return True


def simulate_worker_pool(
    durations: Sequence[int],
    deadline: int,
    workers: int,
    *,
    labels: Sequence[str] | None = None,
    include_schedule: bool = True,
    max_schedule_jobs: int = 300,
) -> SimOutcome:
    """Full FIFO min-heap simulation returning makespan, utilization, offending job, and Gantt items."""
    m = len(durations)
    total_work = sum(durations)
    if m == 0:
        return SimOutcome(True, max(0, workers), 0, None, None, 0, 0.0, None, [] if include_schedule else None)
    if workers <= 0:
        return SimOutcome(False, workers, 0, 0, None, total_work, 0.0, f"Worker count must be >= 1 (got {workers}).", [])

    emit = include_schedule and m <= max_schedule_jobs
    schedule: list[dict[str, Any]] = []
    heap: list[tuple[int, int]] = [(0, w) for w in range(min(workers, m))]
    heapq.heapify(heap)

    makespan = 0
    offending_idx: int | None = None
    offending_finish: int | None = None

    for idx, dur in enumerate(durations):
        free_at, w_idx = heapq.heappop(heap)
        start = free_at
        finish = start + dur
        if finish > makespan:
            makespan = finish
        if offending_idx is None and finish > deadline:
            offending_idx = idx
            offending_finish = finish
        heapq.heappush(heap, (finish, w_idx))
        if emit:
            label = labels[idx] if (labels and idx < len(labels)) else f"Job #{idx + 1}"
            schedule.append(
                {
                    "job_index": idx,
                    "label": label,
                    "worker": w_idx,
                    "start": start,
                    "duration": dur,
                    "finish": finish,
                    "missed_deadline": finish > deadline,
                }
            )

    effective_workers = min(workers, m)
    denom = effective_workers * deadline if deadline > 0 else 1
    util = (total_work / denom) * 100.0 if denom > 0 else 0.0
    reason = (
        f"Job #{offending_idx + 1} (dur={durations[offending_idx]}) finishes at {offending_finish} > deadline {deadline}."
        if offending_idx is not None
        else None
    )
    return SimOutcome(
        feasible=(offending_idx is None),
        workers=workers,
        makespan=makespan,
        offending_job_index=offending_idx,
        offending_job_finish=offending_finish,
        total_work=total_work,
        utilization_pct=util,
        reason=reason,
        schedule=schedule if include_schedule else None,
    )


def _build_note(durations: Sequence[int], deadline: int, workers: int, ok: bool) -> str:
    if len(durations) <= 500:
        sim = simulate_worker_pool(durations, deadline, workers, include_schedule=False)
        if ok:
            return f"K={workers}: all {len(durations)} jobs finish in {sim.makespan}/{deadline} (slack {deadline - sim.makespan}) — search lower"
        if sim.offending_job_index is not None:
            j = sim.offending_job_index
            return f"K={workers}: Job #{j + 1} finishes at {sim.offending_job_finish} > {deadline} — add workers"
    return f"K={workers}: {'all jobs finish on time' if ok else 'exceeds deadline T'} — {'search lower' if ok else 'search higher'}"


def solve_worker_pool(
    durations: Sequence[Any],
    deadline: Any,
    *,
    lo: int | None = None,
    hi: int | None = None,
    algorithm: AlgoChoice = "binary_min",
    compare_linear: bool = False,
    max_linear_probes: int = 5_000,
    labels: Sequence[str] | None = None,
    include_trace: bool = True,
    include_schedule: bool = True,
    include_strip: bool = True,
    measure_memory: bool = True,
) -> WorkerPoolResult:
    """Solve Batch-Queue Concurrency Sizing with validation, proof, naive trap check, and Gantt data."""
    t0 = time.perf_counter()
    try:
        clean, T, user_lo, user_hi = validate_worker_inputs(durations, deadline, lo, hi)
    except ValueError as exc:
        return WorkerPoolResult(
            status="INVALID_INPUT",
            algorithm=algorithm,
            optimal_workers=None,
            deadline=int(deadline) if isinstance(deadline, int) and not isinstance(deadline, bool) else 0,
            job_count=len(durations) if isinstance(durations, Sequence) else 0,
            total_work=0,
            max_job=0,
            naive_lower_bound=0,
            naive_underestimates=False,
            lo=lo if isinstance(lo, int) and not isinstance(lo, bool) else 0,
            hi=hi if isinstance(hi, int) and not isinstance(hi, bool) else 0,
            solve=None,
            linear_compare=None,
            proof=None,
            utilization_pct=None,
            makespan=None,
            slack=None,
            schedule=None,
            monotonicity_strip=None,
            reason=str(exc),
            total_compute_ms=(time.perf_counter() - t0) * 1000.0,
        )

    m = len(clean)
    total_work = sum(clean)
    max_job = max(clean) if clean else 0
    naive_lb = math.ceil(total_work / T) if total_work > 0 else 0

    if m == 0 or total_work == 0:
        return WorkerPoolResult(
            status="EMPTY_DEMAND",
            algorithm=algorithm,
            optimal_workers=0,
            deadline=T,
            job_count=m,
            total_work=0,
            max_job=0,
            naive_lower_bound=0,
            naive_underestimates=False,
            lo=0,
            hi=0,
            solve=None,
            linear_compare=None,
            proof={"note": "No positive job duration — 0 workers needed."},
            utilization_pct=0.0,
            makespan=0,
            slack=T,
            schedule=[] if include_schedule else None,
            monotonicity_strip=[] if include_strip else None,
            reason="Empty or zero-duration job queue requires 0 workers.",
            total_compute_ms=(time.perf_counter() - t0) * 1000.0,
        )

    # Search bounds
    eff_lo = user_lo if user_lo is not None else max(1, naive_lb)
    eff_hi = user_hi if user_hi is not None else m
    if eff_lo == 0:
        eff_lo = 1  # Positive work needs >= 1 worker (check handled cleanly below if user forced hi=0)

    # Guard: user explicitly passed hi == 0 with positive total work
    if eff_hi == 0:
        return WorkerPoolResult(
            status="INFEASIBLE",
            algorithm=algorithm,
            optimal_workers=None,
            deadline=T,
            job_count=m,
            total_work=total_work,
            max_job=max_job,
            naive_lower_bound=naive_lb,
            naive_underestimates=False,
            lo=0,
            hi=0,
            solve=None,
            linear_compare=None,
            proof={"hi_feasible": False, "single_job_exceeds_deadline": max_job > T},
            utilization_pct=None,
            makespan=None,
            slack=None,
            schedule=None,
            monotonicity_strip=None,
            reason="HI=0 cannot process non-zero jobs.",
            total_compute_ms=(time.perf_counter() - t0) * 1000.0,
        )

    if eff_lo > eff_hi:
        return WorkerPoolResult(
            status="INFEASIBLE",
            algorithm=algorithm,
            optimal_workers=None,
            deadline=T,
            job_count=m,
            total_work=total_work,
            max_job=max_job,
            naive_lower_bound=naive_lb,
            naive_underestimates=(max_job > T or naive_lb > eff_hi),
            lo=eff_lo,
            hi=eff_hi,
            solve=None,
            linear_compare=None,
            proof={
                "hi_feasible": False,
                "single_job_exceeds_deadline": max_job > T,
                "offending_job_duration": max_job if max_job > T else None,
            },
            utilization_pct=None,
            makespan=None,
            slack=None,
            schedule=None,
            monotonicity_strip=None,
            reason=(
                f"Single job of duration {max_job} exceeds deadline T={T} — no worker count can finish on time."
                if max_job > T
                else f"Minimum theoretical workers ceil({total_work}/{T})={naive_lb} exceeds HI={eff_hi}."
            ),
            total_compute_ms=(time.perf_counter() - t0) * 1000.0,
        )

    # Example 2 critical check: single job > T makes ANY worker count infeasible!
    def fn(k: int) -> bool:
        return worker_pool_feasible(clean, T, k)

    def note(k: int, ok: bool) -> str:
        return _build_note(clean, T, k, ok)

    if algorithm == "exponential_min":
        solve_res = exponential_search_min(eff_lo, eff_hi, fn, note_fn=note if include_trace else None, record_trace=include_trace, measure_memory=measure_memory)
    elif algorithm == "linear_min":
        solve_res = linear_scan_min(eff_lo, eff_hi, fn, max_probes=max_linear_probes, note_fn=note if include_trace else None, record_trace=include_trace, measure_memory=measure_memory)
    else:
        solve_res = binary_search_min(eff_lo, eff_hi, fn, note_fn=note if include_trace else None, record_trace=include_trace, measure_memory=measure_memory)

    # Handle structural single-job > T explicitly in reason & proof
    if max_job > T:
        off_idx = next(i for i, d in enumerate(clean) if d > T)
        sim_hi = simulate_worker_pool(clean, T, eff_hi, labels=labels, include_schedule=include_schedule) if m <= 300 else None
        return WorkerPoolResult(
            status="INFEASIBLE",
            algorithm=algorithm,
            optimal_workers=None,
            deadline=T,
            job_count=m,
            total_work=total_work,
            max_job=max_job,
            naive_lower_bound=naive_lb,
            naive_underestimates=True,
            lo=eff_lo,
            hi=eff_hi,
            solve=solve_res,
            linear_compare=None,
            proof={
                "hi_feasible": False,
                "single_job_exceeds_deadline": True,
                "exact_match": True,
                "offending_job_index": off_idx,
                "offending_job_duration": clean[off_idx],
                "note": (
                    f"Naive ceil(sum/T) = ceil({total_work}/{T}) = {naive_lb} underestimates because "
                    f"Job #{off_idx + 1} alone takes {clean[off_idx]} > deadline {T}."
                ),
            },
            utilization_pct=None,
            makespan=sim_hi.makespan if sim_hi else None,
            slack=None,
            schedule=sim_hi.schedule if sim_hi else None,
            monotonicity_strip=[{"workers": k, "feasible": False} for k in range(eff_lo, min(eff_hi, eff_lo + 12) + 1)] if include_strip else None,
            reason=f"INFEASIBLE: Job #{off_idx + 1} (duration {clean[off_idx]}) exceeds deadline T={T} regardless of worker count.",
            total_compute_ms=(time.perf_counter() - t0) * 1000.0,
        )

    linear_res: SolveResult | None = None
    if compare_linear:
        if algorithm == "linear_min":
            linear_res = solve_res
        else:
            linear_res = linear_scan_min(
                eff_lo,
                eff_hi,
                fn,
                max_probes=max_linear_probes,
                note_fn=note if include_trace and (eff_hi - eff_lo) <= 200 else None,
                record_trace=include_trace,
            )

    if solve_res.status == "INFEASIBLE":
        return WorkerPoolResult(
            status="INFEASIBLE",
            algorithm=algorithm,
            optimal_workers=None,
            deadline=T,
            job_count=m,
            total_work=total_work,
            max_job=max_job,
            naive_lower_bound=naive_lb,
            naive_underestimates=(naive_lb <= eff_hi),
            lo=eff_lo,
            hi=eff_hi,
            solve=solve_res,
            linear_compare=linear_res,
            proof={
                "hi_feasible": False,
                "single_job_exceeds_deadline": False,
                "exact_match": True,
                "note": f"Even HI={eff_hi} workers cannot finish all {m} jobs within T={T}.",
            },
            utilization_pct=None,
            makespan=None,
            slack=None,
            schedule=None,
            monotonicity_strip=None,
            reason=f"Even HI={eff_hi} workers miss deadline T={T}. Increase HI or relax T.",
            total_compute_ms=(time.perf_counter() - t0) * 1000.0,
        )

    x_star = solve_res.optimal
    if x_star is None:
        return WorkerPoolResult(
            status=solve_res.status,
            algorithm=algorithm,
            optimal_workers=None,
            deadline=T,
            job_count=m,
            total_work=total_work,
            max_job=max_job,
            naive_lower_bound=naive_lb,
            naive_underestimates=False,
            lo=eff_lo,
            hi=eff_hi,
            solve=solve_res,
            linear_compare=linear_res,
            proof=None,
            utilization_pct=None,
            makespan=None,
            slack=None,
            schedule=None,
            monotonicity_strip=None,
            reason=solve_res.reason,
            total_compute_ms=(time.perf_counter() - t0) * 1000.0,
        )

    # Boundary optimality proof: feasible(x*) == True and feasible(x* - 1) == False
    prev_ok = fn(x_star - 1) if x_star > eff_lo else None
    at_ok = fn(x_star)
    proof = {
        "x_star": x_star,
        "at_x_star_feasible": at_ok,
        "x_minus_1": x_star - 1 if x_star > eff_lo else None,
        "at_x_minus_1_feasible": prev_ok,
        "at_lower_bound": x_star == eff_lo,
        "single_job_exceeds_deadline": False,
        "verified": at_ok and (prev_ok is False or x_star == eff_lo),
    }

    sim_opt = simulate_worker_pool(clean, T, x_star, labels=labels, include_schedule=include_schedule) if m <= 20_000 else None
    strip: list[dict[str, Any]] | None = None
    if include_strip and m <= 2_000:
        span_lo = max(1, x_star - 6)
        span_hi = min(max(eff_hi, x_star + 4), x_star + 6)
        strip = [{"workers": k, "feasible": fn(k), "is_optimal": k == x_star} for k in range(span_lo, span_hi + 1)]

    return WorkerPoolResult(
        status="OPTIMAL",
        algorithm=algorithm,
        optimal_workers=x_star,
        deadline=T,
        job_count=m,
        total_work=total_work,
        max_job=max_job,
        naive_lower_bound=naive_lb,
        naive_underestimates=(x_star > naive_lb),
        lo=eff_lo,
        hi=eff_hi,
        solve=solve_res,
        linear_compare=linear_res,
        proof=proof,
        utilization_pct=sim_opt.utilization_pct if sim_opt else None,
        makespan=sim_opt.makespan if sim_opt else None,
        slack=(T - sim_opt.makespan) if sim_opt else None,
        schedule=sim_opt.schedule if sim_opt else None,
        monotonicity_strip=strip,
        reason=None,
        total_compute_ms=(time.perf_counter() - t0) * 1000.0,
    )


def compare_fifo_vs_lpt(
    durations: Sequence[int],
    deadline: int,
    *,
    lo: int = 1,
    hi: int | None = None,
) -> dict[str, Any] | None:
    """Compare strict FIFO order against LPT (Longest Processing Time first) scheduling.

    Does NOT alter the primary FIFO answer (required by spec). Shows whether sorting
    heavy jobs first saves workers when reordering is allowed.
    """
    m = len(durations)
    if m == 0 or m > 5_000 or deadline <= 0:
        return None
    if max(durations) > deadline:
        return {
            "fifo_workers": None,
            "lpt_workers": None,
            "workers_saved": 0,
            "note": "Single job exceeds deadline T — reordering cannot help.",
        }
    eff_hi = hi if (hi is not None and hi >= 1) else m
    fifo = solve_worker_pool(durations, deadline, lo=lo, hi=eff_hi, include_trace=False, include_schedule=False, include_strip=False, measure_memory=False)
    lpt_durs = sorted(durations, reverse=True)
    lpt = solve_worker_pool(lpt_durs, deadline, lo=lo, hi=eff_hi, include_trace=False, include_schedule=False, include_strip=False, measure_memory=False)
    saved = (
        max(0, (fifo.optimal_workers or 0) - (lpt.optimal_workers or 0))
        if (fifo.status == "OPTIMAL" and lpt.status == "OPTIMAL")
        else 0
    )
    return {
        "fifo_workers": fifo.optimal_workers,
        "fifo_makespan": fifo.makespan,
        "fifo_util_pct": round(fifo.utilization_pct, 1) if fifo.utilization_pct is not None else None,
        "lpt_workers": lpt.optimal_workers,
        "lpt_makespan": lpt.makespan,
        "lpt_util_pct": round(lpt.utilization_pct, 1) if lpt.utilization_pct is not None else None,
        "workers_saved": saved,
        "note": (
            f"Sorting longest jobs first (LPT) saves {saved} worker(s) compared to strict FIFO!"
            if saved > 0
            else "Strict FIFO already matches LPT on this queue."
        ),
    }
