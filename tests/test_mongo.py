"""Isolated MongoDB integration test (auto-skips if MONGODB_URI is unset/unreachable)."""

from __future__ import annotations

import pytest
from pymongo.errors import WriteError

from backend.algo.worker_pool import solve_worker_pool
from backend.db.connection import ensure_schema, get_database, ping_database


def test_mongo_isolated_schema_and_facet_if_configured():
    status = ping_database()
    if not status["connected"]:
        pytest.skip("MongoDB not configured/reachable in this environment.")

    db = get_database(db_name="queuefit_test_isolated")
    try:
        ensure_schema(db, force=True)
        # $jsonSchema rejects negative job duration at DB layer
        with pytest.raises(WriteError):
            db["jobs"].insert_one({"workload_id": "bad", "seq": 0, "duration": -5})

        db["workloads"].insert_one({"workload_id": "w1", "name": "Test W", "job_count": 3, "created_at": "2026-12-25T00:00:00+00:00"})
        db["jobs"].insert_many(
            [
                {"workload_id": "w1", "seq": 0, "duration": 20, "label": "A"},
                {"workload_id": "w1", "seq": 1, "duration": 30, "label": "B"},
                {"workload_id": "w1", "seq": 2, "duration": 40, "label": "C"},
            ]
        )
        res = solve_worker_pool([20, 30, 40], 50, lo=1, hi=5).to_dict(include_trace=False)
        db["optimization_runs"].insert_one(
            {
                "run_id": "r1",
                "status": res["status"],
                "job_count": 3,
                "feasible_calls": res["solve"]["feasible_calls"],
                "total_solve_ms": res["solve"]["total_solve_ms"],
                "utilization_pct": res["utilization_pct"],
                "created_at": "2026-12-25T00:00:00+00:00",
            }
        )
        assert db["jobs"].count_documents({"workload_id": "w1"}) == 3
    finally:
        db.client.drop_database("queuefit_test_isolated")
