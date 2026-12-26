"""Unit, spec-example, monotonicity, and API tests for QueueFit (Option 2)."""

from __future__ import annotations

import pytest
from backend.algo import (
    binary_search_max,
    binary_search_min,
    exponential_search_min,
    generate_target_worker_workload,
    linear_scan_min,
    run_all_edge_cases,
    run_fuzz_test,
    simulate_worker_pool,
    solve_worker_pool,
    worker_pool_feasible,
)


def test_example_2_trap_k5_and_k1():
    r5 = solve_worker_pool([90, 20, 20], 60, lo=1, hi=5, compare_linear=True)
    assert r5.status == "INFEASIBLE"
    assert r5.optimal_workers is None
    assert r5.naive_lower_bound == 3
    assert r5.naive_underestimates is True
    assert "90" in (r5.reason or "")

    r1 = solve_worker_pool([90, 20, 20], 60, lo=1, hi=1)
    assert r1.status == "INFEASIBLE"
    assert r1.optimal_workers is None


def test_corridor_max_helper_matches_spec_exercise():
    pos = [0, 2, 5, 9, 14, 20]
    def can_place(dist: int) -> bool:
        count, last = 1, pos[0]
        for p in pos[1:]:
            if p - last >= dist:
                count += 1
                last = p
                if count == 3:
                    return True
        return False

    res = binary_search_max(1, 20, can_place)
    assert res.status == "OPTIMAL"
    assert res.optimal == 9


def test_exact_target_generator_and_fast_k_ge_m():
    durs, T = generate_target_worker_workload(200, 73, deadline=300)
    res = solve_worker_pool(durs, T, lo=1, hi=500, algorithm="binary_min", compare_linear=True)
    assert res.status == "OPTIMAL"
    assert res.optimal_workers == 73
    assert res.proof is not None and res.proof["verified"] is True
    assert res.linear_compare is not None and res.linear_compare.optimal == 73
    assert worker_pool_feasible(durs, T, 500) is True  # triggers fast workers >= m path


def test_exponential_beats_binary_near_lo():
    durs, T = generate_target_worker_workload(500, 4, deadline=600)
    b = binary_search_min(1, 500, lambda k: worker_pool_feasible(durs, T, k))
    e = exponential_search_min(1, 500, lambda k: worker_pool_feasible(durs, T, k))
    assert b.optimal == e.optimal == 4
    assert e.feasible_calls < b.feasible_calls


def test_all_edge_case_presets_and_fuzz():
    ec = run_all_edge_cases()
    assert ec["failed"] == 0
    assert ec["passed"] == 10

    fz = run_fuzz_test(num_cases=500, seed=123, max_jobs=25)
    assert fz["failed"] == 0
    assert fz["non_monotonic"] == 0
    assert fz["passed"] == 500


def test_simulation_gantt_consistency():
    durs = [40, 40, 40]
    sim2 = simulate_worker_pool(durs, 60, 2)
    assert sim2.feasible is False
    assert sim2.offending_job_index == 2
    assert sim2.offending_job_finish == 80

    sim3 = simulate_worker_pool(durs, 60, 3)
    assert sim3.feasible is True
    assert sim3.makespan == 40
    assert len(sim3.schedule or []) == 3


def test_memory_and_check_latency_metrics():
    res = solve_worker_pool([40, 40, 40], 60, lo=1, hi=5, measure_memory=True)
    assert res.status == "OPTIMAL"
    assert res.solve is not None
    assert res.solve.peak_mem_kb is not None and res.solve.peak_mem_kb > 0
    assert res.solve.min_check_ms <= res.solve.avg_check_ms <= res.solve.max_check_ms

    trap = solve_worker_pool([90, 20, 20], 60, lo=1, hi=5, measure_memory=True)
    assert trap.status == "INFEASIBLE"
    assert trap.proof is not None and trap.proof["exact_match"] is True
    assert trap.solve is not None and trap.solve.peak_mem_kb is not None
