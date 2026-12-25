"""Synthetic workload generators & named real-world demo queues for QueueFit."""

from __future__ import annotations

import random
from typing import Any

from .worker_pool import worker_pool_feasible

DEMO_WORKLOADS: list[dict[str, Any]] = [
    {
        "workload_id": "sample_2_trap",
        "name": "Example 2 — 90m Trap (INFEASIBLE)",
        "category": "Spec Example",
        "description": "Job #1 alone takes 90 min vs 60 min deadline. Naive ceil(130/60) = 3 workers fails!",
        "unit": "min",
        "deadline": 60,
        "lo": 1,
        "hi": 5,
        "durations": [90, 20, 20],
        "labels": ["Export Annual Ledger", "Send Summary Email", "Cleanup Temp Files"],
    },
    {
        "workload_id": "ci_test_pipeline",
        "name": "CI / CD Test Pipeline",
        "category": "DevOps",
        "description": "14 automated test & build jobs that must clear before a 10-minute (600s) PR SLA.",
        "unit": "sec",
        "deadline": 600,
        "lo": 1,
        "hi": 14,
        "durations": [180, 240, 120, 310, 95, 220, 150, 275, 110, 195, 260, 85, 170, 140],
        "labels": [
            "lint-frontend",
            "unit-auth",
            "unit-billing",
            "e2e-checkout",
            "typecheck",
            "build-docker",
            "unit-search",
            "e2e-dashboard",
            "security-scan",
            "unit-orders",
            "integration-db",
            "unit-utils",
            "build-assets",
            "smoke-api",
        ],
    },
    {
        "workload_id": "nightly_billing",
        "name": "Nightly Billing & Invoice Batch",
        "category": "Finance Ops",
        "description": "16 regional billing exports competing to finish within a 120-minute cron window.",
        "unit": "min",
        "deadline": 120,
        "lo": 1,
        "hi": 16,
        "durations": [42, 38, 55, 28, 31, 47, 19, 64, 33, 25, 44, 51, 22, 36, 29, 40],
        "labels": [
            "IN-North",
            "IN-South",
            "IN-West",
            "IN-East",
            "SG-Core",
            "JP-Retail",
            "AU-SMB",
            "EU-Central",
            "EU-West",
            "UK-Prime",
            "US-East-1",
            "US-West-2",
            "CA-Ent",
            "BR-Pay",
            "AE-Hub",
            "ZA-Ops",
        ],
    },
    {
        "workload_id": "video_transcode",
        "name": "Course Video Encoding Rush",
        "category": "Media Ops",
        "description": "12 lecture uploads queued for 1080p transcoding before the 90-minute publish cutoff.",
        "unit": "min",
        "deadline": 90,
        "lo": 1,
        "hi": 12,
        "durations": [34, 48, 22, 18, 52, 27, 41, 15, 39, 29, 44, 24],
        "labels": [f"Lecture-{i + 1:02d}" for i in range(12)],
    },
    {
        "workload_id": "kitchen_rush",
        "name": "Lunch-Hour Kitchen Queue",
        "category": "Retail Ops",
        "description": "15 dine-in & delivery orders needing to be cooked within a 35-minute promise.",
        "unit": "min",
        "deadline": 35,
        "lo": 1,
        "hi": 15,
        "durations": [14, 18, 9, 12, 22, 8, 15, 11, 17, 10, 19, 7, 13, 16, 9],
        "labels": [f"Order #{101 + i}" for i in range(15)],
    },
]


def generate_workload(
    num_jobs: int = 50,
    *,
    distribution: str = "uniform",
    min_dur: int = 5,
    max_dur: int = 60,
    seed: int = 42,
) -> list[int]:
    """Generate realistic synthetic job durations (uniform | skewed | bimodal | equal)."""
    rng = random.Random(seed)
    n = max(1, int(num_jobs))
    lo_d = max(1, int(min_dur))
    hi_d = max(lo_d, int(max_dur))

    if distribution == "equal":
        return [hi_d] * n
    if distribution == "skewed":
        out = []
        for i in range(n):
            if i % 10 == 0:
                out.append(rng.randint(int(lo_d + 0.7 * (hi_d - lo_d)), hi_d))
            else:
                out.append(rng.randint(lo_d, max(lo_d, int(lo_d + 0.25 * (hi_d - lo_d)))))
        return out
    if distribution == "bimodal":
        return [
            rng.randint(lo_d, max(lo_d, int(lo_d + 0.2 * (hi_d - lo_d))))
            if rng.random() < 0.7
            else rng.randint(int(lo_d + 0.75 * (hi_d - lo_d)), hi_d)
            for _ in range(n)
        ]
    return [rng.randint(lo_d, hi_d) for _ in range(n)]


def generate_target_worker_workload(
    num_jobs: int,
    target_workers: int,
    deadline: int | None = None,
) -> tuple[list[int], int]:
    """Deterministically construct M jobs whose EXACT optimal worker count is target_workers.

    Construction (1 <= k* <= M, T >= M - (k* - 1)):
    - Place (k* - 1) full-deadline jobs of duration T.
    - Place the remaining r = M - (k* - 1) jobs of duration 1.
    Proof:
    - At k = k*: workers 0..k*-2 run one T-job each (finish T); worker k*-1 runs r 1-jobs (finish r <= T) => PASS.
    - At k = k*-1: total work = (k*-1)*T + r > (k*-1)*T => FAIL by pigeonhole principle!
    """
    m = max(1, int(num_jobs))
    k_star = max(1, min(m, int(target_workers)))
    rem = m - (k_star - 1)
    T = max(rem, int(deadline)) if deadline is not None else max(m, 50_000)

    durations = [T] * (k_star - 1) + [1] * rem
    assert worker_pool_feasible(durations, T, k_star), f"Construction failed at k*={k_star}"
    if k_star > 1:
        assert not worker_pool_feasible(durations, T, k_star - 1), f"Construction did not fail at k*-1={k_star - 1}"
    return durations, T
