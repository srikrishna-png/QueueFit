"""Pure Python QueueFit engine (Batch-Queue Concurrency Sizing — Option 2)."""

from .edge_cases import EDGE_CASE_PRESETS, run_edge_case, run_all_edge_cases, run_fuzz_test
from .generator import DEMO_WORKLOADS, generate_target_worker_workload, generate_workload
from .solver import (
    ProbeStep,
    SolveResult,
    binary_search_max,
    binary_search_min,
    compute_p95_ms,
    exponential_search_min,
    linear_scan_min,
)
from .worker_pool import (
    WorkerPoolResult,
    compare_fifo_vs_lpt,
    simulate_worker_pool,
    solve_worker_pool,
    validate_worker_inputs,
    worker_pool_feasible,
)

__all__ = [
    "DEMO_WORKLOADS",
    "EDGE_CASE_PRESETS",
    "ProbeStep",
    "SolveResult",
    "WorkerPoolResult",
    "binary_search_max",
    "binary_search_min",
    "compare_fifo_vs_lpt",
    "compute_p95_ms",
    "exponential_search_min",
    "generate_target_worker_workload",
    "generate_workload",
    "linear_scan_min",
    "run_all_edge_cases",
    "run_edge_case",
    "run_fuzz_test",
    "simulate_worker_pool",
    "solve_worker_pool",
    "validate_worker_inputs",
    "worker_pool_feasible",
]
