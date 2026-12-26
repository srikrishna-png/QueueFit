"""FastAPI endpoint integration tests for QueueFit."""

from __future__ import annotations

from fastapi.testclient import TestClient
from backend.main import create_app


def test_api_flow_end_to_end():
    client = TestClient(create_app())

    h = client.get("/api/health")
    assert h.status_code == 200
    assert h.json()["workload_count"] >= 5

    # Spec Example 2 trap via API
    trap = client.post("/api/optimize", json={"workload_id": "sample_2_trap", "deadline": 60, "lo": 1, "hi": 5})
    assert trap.status_code == 200
    assert trap.json()["status"] == "INFEASIBLE"
    assert trap.json()["naive_lower_bound"] == 3

    # Optimize CI test pipeline
    ci = client.post("/api/optimize", json={"workload_id": "ci_test_pipeline", "deadline": 600, "algorithm": "exponential_min"})
    assert ci.status_code == 200
    body = ci.json()
    assert body["status"] == "OPTIMAL"
    assert body["proof"]["verified"] is True
    assert "Server-Timing" in ci.headers

    # What-If single check
    wi = client.post("/api/what-if", json={"durations": [40, 40, 40], "deadline": 60, "workers": 2})
    assert wi.status_code == 200
    assert wi.json()["feasible"] is False

    # Edge cases + Fuzz
    ec = client.post("/api/edge-cases/run")
    assert ec.status_code == 200
    assert ec.json()["passed"] == 10

    fz = client.post("/api/edge-cases/fuzz", json={"num_cases": 50, "seed": 9})
    assert fz.status_code == 200
    assert fz.json()["failed"] == 0

    # Custom preset creation + sensitivity + analytics + export
    created = client.post(
        "/api/workloads",
        json={"name": "Smoke Preset", "durations": [20, 30, 40], "deadline": 50, "lo": 1, "hi": 5},
    )
    assert created.status_code == 200
    wid = created.json()["workload"]["workload_id"]
    upd = client.put(
        f"/api/workloads/{wid}",
        json={"name": "Smoke Preset v2", "durations": [20, 30, 40, 10], "deadline": 50, "lo": 1, "hi": 5},
    )
    assert upd.status_code == 200
    assert upd.json()["workload"]["name"] == "Smoke Preset v2"

    opt_lpt = client.post("/api/optimize", json={"workload_id": wid, "deadline": 50, "persist_run": False})
    assert opt_lpt.status_code == 200
    assert "lpt_compare" in opt_lpt.json()

    sens = client.post("/api/sensitivity", json={"durations": [20, 30, 40], "base_deadline": 50, "steps": 5})
    assert sens.status_code == 200
    assert len(sens.json()["points"]) >= 3

    an = client.get("/api/analytics?range=all&status=all")
    assert an.status_code == 200
    assert an.json()["total_runs"] >= 2
    rid = an.json()["runs"][0]["run_id"]
    exp_csv = client.get(f"/api/runs/{rid}/export?format=csv")
    assert exp_csv.status_code == 200
    assert "step,lo,mid,hi" in exp_csv.text
    assert client.delete(f"/api/workloads/{wid}").status_code == 200


def test_api_hardening_and_metrics():
    client = TestClient(create_app())

    # Raw NaN JSON returns clean 422 (never 500)
    nan_res = client.post("/api/optimize", content='{"durations":[NaN,10],"deadline":20}', headers={"Content-Type": "application/json"})
    assert nan_res.status_code == 422

    # StrictInt rejects bools and floats
    assert client.post("/api/optimize", json={"durations": [True, 10], "deadline": 20}).status_code == 422
    assert client.post("/api/optimize", json={"durations": [10.5, 10], "deadline": 20}).status_code == 422
    assert client.post("/api/what-if", json={"durations": [-5, 10], "deadline": 20, "workers": 1}).status_code == 422

    # Malformed JSON upload returns 422 (never 500)
    bad_up = client.post("/api/workloads/upload", files={"file": ("bad.json", b"{broken", "application/json")})
    assert bad_up.status_code == 422

    # Formula-injection CSV neutralization
    from backend.api.routes import _csv_safe
    assert _csv_safe("=SUM(A1)").startswith('"\'=')
    assert _csv_safe("+cmd").startswith('"\'+')

    # Metrics fields present on optimize + analytics
    opt = client.post("/api/optimize", json={"durations": [40, 25, 35], "deadline": 60, "lo": 1, "hi": 5, "measure_memory": True, "persist_run": True})
    assert opt.status_code == 200
    body = opt.json()
    assert body["unit"] == "min"
    assert body["solve"]["peak_mem_kb"] is not None
    assert body["solve"]["min_check_ms"] <= body["solve"]["max_check_ms"]

    an = client.get("/api/analytics?range=all&status=all").json()
    assert "avg_p95_ms" in an
    assert "avg_peak_mem_kb" in an
    assert "by_algorithm" in an
