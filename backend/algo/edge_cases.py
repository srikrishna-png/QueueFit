"""Executable edge-case presets (incl. Spec Example 2) and differential fuzz testing."""

from __future__ import annotations

import random
import time
from typing import Any

from .solver import binary_search_min, exponential_search_min, linear_scan_min
from .worker_pool import solve_worker_pool, worker_pool_feasible

EDGE_CASE_PRESETS: list[dict[str, Any]] = [
    {
        "id": "example_2_k5",
        "title": "Example 2 — 90m Job vs 60m SLA (K=5)",
        "description": "Naive ceil(130/60)=3 workers fails silently if single-job > T isn't checked.",
        "durations": [90, 20, 20],
        "deadline": 60,
        "lo": 1,
        "hi": 5,
        "expected_status": "INFEASIBLE",
        "expected_optimal": None,
    },
    {
        "id": "example_2_k1",
        "title": "Example 2 — Single Worker (K=1)",
        "description": "Explicitly tests the K=1 infeasible case from the project specification.",
        "durations": [90, 20, 20],
        "deadline": 60,
        "lo": 1,
        "hi": 1,
        "expected_status": "INFEASIBLE",
        "expected_optimal": None,
    },
    {
        "id": "naive_divergence_valid",
        "title": "Naive Lower-Bound Divergence (Valid)",
        "description": "Jobs [40, 40, 40], T=60: sum/T=2, yet NO 2 workers can hold 3 un-splittable 40m jobs — needs 3!",
        "durations": [40, 40, 40],
        "deadline": 60,
        "lo": 1,
        "hi": 5,
        "expected_status": "OPTIMAL",
        "expected_optimal": 3,
    },
    {
        "id": "empty_queue",
        "title": "Empty Job Queue",
        "description": "Zero jobs require 0 workers (EMPTY_DEMAND, never divides by zero or crashes).",
        "durations": [],
        "deadline": 60,
        "lo": None,
        "hi": None,
        "expected_status": "EMPTY_DEMAND",
        "expected_optimal": 0,
    },
    {
        "id": "all_zero_jobs",
        "title": "All Zero-Duration Jobs",
        "description": "All jobs finish immediately (0 work) — returns EMPTY_DEMAND with 0 workers.",
        "durations": [0, 0, 0, 0],
        "deadline": 30,
        "lo": None,
        "hi": None,
        "expected_status": "EMPTY_DEMAND",
        "expected_optimal": 0,
    },
    {
        "id": "hi_too_small",
        "title": "Search Upper Bound HI Too Small",
        "description": "Jobs [30, 30, 30], T=30, HI=2: every job fits alone, but 2 workers can't finish in time.",
        "durations": [30, 30, 30],
        "deadline": 30,
        "lo": 1,
        "hi": 2,
        "expected_status": "INFEASIBLE",
        "expected_optimal": None,
    },
    {
        "id": "single_job_exact",
        "title": "Single Job Exactly Equals Deadline",
        "description": "Job [60], T=60: boundary test where finish == T passes with 1 worker.",
        "durations": [60],
        "deadline": 60,
        "lo": 1,
        "hi": 5,
        "expected_status": "OPTIMAL",
        "expected_optimal": 1,
    },
    {
        "id": "k_equals_m",
        "title": "All Jobs Equal Deadline (K* = M)",
        "description": "5 jobs each lasting T=45 min require exactly 5 workers — zero slack.",
        "durations": [45, 45, 45, 45, 45],
        "deadline": 45,
        "lo": 1,
        "hi": 10,
        "expected_status": "OPTIMAL",
        "expected_optimal": 5,
    },
    {
        "id": "invalid_negative_duration",
        "title": "Negative Job Duration Rejected",
        "description": "Strict validation rejects negative durations instead of shrinking heap free-time!",
        "durations": [20, -10, 15],
        "deadline": 60,
        "lo": 1,
        "hi": 5,
        "expected_status": "INVALID_INPUT",
        "expected_optimal": None,
    },
    {
        "id": "invalid_deadline_zero",
        "title": "Zero Deadline T=0 Rejected",
        "description": "Prevents division-by-zero in ceil(sum / T) and returns INVALID_INPUT cleanly.",
        "durations": [10, 20],
        "deadline": 0,
        "lo": 1,
        "hi": 5,
        "expected_status": "INVALID_INPUT",
        "expected_optimal": None,
    },
]


def run_edge_case(preset_id: str) -> dict[str, Any]:
    preset = next((p for p in EDGE_CASE_PRESETS if p["id"] == preset_id), None)
    if preset is None:
        raise KeyError(f"Unknown edge-case preset: {preset_id!r}")
    res = solve_worker_pool(
        preset["durations"],
        preset["deadline"],
        lo=preset["lo"],
        hi=preset["hi"],
        algorithm="binary_min",
        compare_linear=False,
        include_trace=True,
        include_schedule=True,
    )
    passed = (res.status == preset["expected_status"]) and (res.optimal_workers == preset["expected_optimal"])
    return {
        **preset,
        "actual_status": res.status,
        "actual_optimal": res.optimal_workers,
        "naive_lower_bound": res.naive_lower_bound,
        "naive_underestimates": res.naive_underestimates,
        "reason": res.reason,
        "passed": passed,
        "checks": res.solve.feasible_calls if res.solve else 0,
    }


def run_all_edge_cases() -> dict[str, Any]:
    results = [run_edge_case(p["id"]) for p in EDGE_CASE_PRESETS]
    passed = sum(1 for r in results if r["passed"])
    return {"total": len(results), "passed": passed, "failed": len(results) - passed, "cases": results}


def run_fuzz_test(*, num_cases: int = 500, seed: int = 42, max_jobs: int = 30) -> dict[str, Any]:
    """Differential fuzz suite verifying Binary == Exponential == Linear AND monotonicity."""
    t0 = time.perf_counter()
    rng = random.Random(seed)
    n_cases = max(1, min(5_000, int(num_cases)))

    passed = 0
    non_monotonic = 0
    failures: list[dict[str, Any]] = []
    bin_calls = 0
    exp_calls = 0
    lin_calls = 0

    for i in range(n_cases):
        m = rng.randint(1, max(2, int(max_jobs)))
        durations = [rng.randint(1, 50) for _ in range(m)]
        T = rng.randint(25, 180)
        lo = 1
        hi = rng.randint(1, m + 5)

        def fn(k: int) -> bool:
            return worker_pool_feasible(durations, T, k)

        # Monotonicity check across entire [lo, hi]
        seen_true = False
        mono_ok = True
        for k in range(lo, hi + 1):
            ok = fn(k)
            if ok:
                seen_true = True
            elif seen_true:
                mono_ok = False
                break
        if not mono_ok:
            non_monotonic += 1
            failures.append({"case": i, "reason": "non_monotonic", "durations": durations, "T": T, "hi": hi})
            continue

        b = binary_search_min(lo, hi, fn, record_trace=False)
        e = exponential_search_min(lo, hi, fn, record_trace=False)
        l = linear_scan_min(lo, hi, fn, max_probes=hi - lo + 1, record_trace=False)
        bin_calls += b.feasible_calls
        exp_calls += e.feasible_calls
        lin_calls += l.feasible_calls

        if b.status == e.status == l.status and b.optimal == e.optimal == l.optimal:
            passed += 1
        else:
            failures.append(
                {
                    "case": i,
                    "durations": durations,
                    "T": T,
                    "hi": hi,
                    "binary": (b.status, b.optimal),
                    "exponential": (e.status, e.optimal),
                    "linear": (l.status, l.optimal),
                }
            )

    avg_bin = bin_calls / n_cases
    avg_exp = exp_calls / n_cases
    avg_lin = lin_calls / n_cases
    reduction_pct = ((lin_calls - bin_calls) / lin_calls * 100.0) if lin_calls > 0 else 0.0
    return {
        "total": n_cases,
        "seed": seed,
        "passed": passed,
        "failed": len(failures),
        "non_monotonic": non_monotonic,
        "avg_binary_calls": round(avg_bin, 2),
        "avg_exponential_calls": round(avg_exp, 2),
        "avg_linear_calls": round(avg_lin, 2),
        "check_reduction_pct": round(reduction_pct, 2),
        "elapsed_ms": round((time.perf_counter() - t0) * 1000.0, 2),
        "failures": failures[:10],
    }
