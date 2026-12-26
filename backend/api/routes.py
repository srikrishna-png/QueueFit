"""Clean REST API routes for QueueFit (works out-of-the-box offline or with MongoDB)."""

from __future__ import annotations

import json
import time
from pathlib import Path
from typing import Any, Literal

from fastapi import APIRouter, File, HTTPException, Response, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, StrictInt

from ..algo import (
    EDGE_CASE_PRESETS,
    compare_fifo_vs_lpt,
    generate_target_worker_workload,
    generate_workload,
    run_all_edge_cases,
    run_edge_case,
    run_fuzz_test,
    simulate_worker_pool,
    solve_worker_pool,
)
from ..db.config import load_settings
from ..db.connection import ping_database
from ..db.repositories import (
    delete_run,
    delete_workload,
    get_analytics,
    get_run,
    get_storage_warning,
    get_workload,
    list_runs,
    list_workloads,
    save_run,
    save_workload,
    seed_demo_workloads,
)

ROOT = Path(__file__).resolve().parent.parent.parent
RESULTS_PATH = ROOT / "benchmarks" / "results.json"
CHARTS_DIR = ROOT / "benchmarks" / "charts"

router = APIRouter(prefix="/api", tags=["queuefit"])


def _csv_safe(value: Any) -> str:
    """Prevent spreadsheet formula injection in exported CSV cells."""
    s = str(value if value is not None else "")
    if s and s[0] in ("=", "+", "-", "@", "\t", "\r"):
        s = "'" + s
    return '"' + s.replace('"', '""') + '"'


class OptimizeRequest(BaseModel):
    workload_id: str | None = None
    name: str | None = None
    durations: list[StrictInt] | None = None
    labels: list[str] | None = None
    deadline: StrictInt = Field(default=60)
    lo: StrictInt | None = None
    hi: StrictInt | None = None
    unit: str = "min"
    algorithm: Literal["binary_min", "exponential_min", "linear_min"] = "binary_min"
    compare_linear: bool = True
    persist_run: bool = True
    measure_memory: bool = True


class WhatIfRequest(BaseModel):
    durations: list[StrictInt]
    labels: list[str] | None = None
    deadline: StrictInt
    workers: StrictInt


class GenerateRequest(BaseModel):
    name: str = "Generated Queue"
    num_jobs: StrictInt = Field(default=50, ge=1, le=50_000)
    distribution: Literal["uniform", "skewed", "bimodal", "equal", "exact_target"] = "uniform"
    min_dur: StrictInt = Field(default=5, ge=1)
    max_dur: StrictInt = Field(default=60, ge=1)
    deadline: StrictInt = Field(default=120, ge=1)
    target_workers: StrictInt | None = Field(default=None, ge=1)
    seed: StrictInt = 42
    save: bool = True


class SaveWorkloadRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    durations: list[StrictInt]
    labels: list[str] | None = None
    deadline: StrictInt = Field(ge=1)
    lo: StrictInt | None = None
    hi: StrictInt | None = None
    category: str = "Custom"
    description: str = ""
    unit: str = "min"


class SensitivityRequest(BaseModel):
    durations: list[StrictInt]
    base_deadline: StrictInt = Field(ge=1)
    steps: StrictInt = Field(default=9, ge=3, le=20)


class CompareRunsRequest(BaseModel):
    run_ids: list[str] = Field(min_length=2)


class MiniBenchmarkRequest(BaseModel):
    num_jobs: StrictInt = Field(default=5_000, ge=50, le=20_000)
    range_hi: StrictInt = Field(default=100_000, ge=100, le=1_000_000)
    target_workers: StrictInt = Field(default=1_000, ge=1, le=20_000)


class FuzzRequest(BaseModel):
    num_cases: StrictInt = Field(default=300, ge=10, le=2_000)
    seed: StrictInt = 42
    max_jobs: StrictInt = Field(default=25, ge=2, le=60)


@router.get("/health")
def health() -> dict[str, Any]:
    settings = load_settings()
    db = ping_database()
    workloads, storage_mode = list_workloads()
    return {
        "status": "ok",
        "project": "QueueFit (Option 2: Batch-Queue Concurrency Sizing)",
        "storage_mode": "mongo" if db["connected"] else storage_mode,
        "storage_warning": get_storage_warning(),
        "db": db,
        "workload_count": len(workloads),
        "max_linear_probes": settings.max_linear_probes,
    }


@router.post("/optimize")
def optimize(req: OptimizeRequest, response: Response) -> dict[str, Any]:
    settings = load_settings()
    t_db = time.perf_counter()
    labels = req.labels
    run_name = req.name or "Custom Queue"
    durations = req.durations
    unit = req.unit or "min"

    if req.workload_id:
        meta, loaded_durs, loaded_labels = get_workload(req.workload_id)
        if meta is None:
            raise HTTPException(status_code=404, detail=f"Workload {req.workload_id!r} not found.")
        durations = loaded_durs
        labels = loaded_labels
        run_name = req.name or meta["name"]
        unit = meta.get("unit") or unit
    elif durations is None:
        raise HTTPException(status_code=422, detail="Provide either workload_id or durations.")

    db_ms = (time.perf_counter() - t_db) * 1000.0
    if len(durations) > settings.max_live_jobs:
        raise HTTPException(status_code=413, detail=f"Maximum live queue size is {settings.max_live_jobs:,} jobs.")

    res = solve_worker_pool(
        durations,
        req.deadline,
        lo=req.lo,
        hi=req.hi,
        algorithm=req.algorithm,
        compare_linear=req.compare_linear,
        max_linear_probes=settings.max_linear_probes,
        labels=labels,
        include_trace=True,
        include_schedule=True,
        include_strip=True,
        measure_memory=req.measure_memory,
    )
    payload = res.to_dict(include_trace=True)
    payload["name"] = run_name
    payload["unit"] = unit
    payload["workload_id"] = req.workload_id
    payload["db_load_ms"] = round(db_ms, 2)
    # Include inline inputs + sensitivity curve + FIFO vs LPT insight (when <= 300 jobs)
    if len(durations) <= 300:
        payload["slider_durations"] = durations
        payload["slider_labels"] = labels or [f"Job #{i + 1}" for i in range(len(durations))]
        payload["sensitivity_points"] = _compute_sensitivity(durations, req.deadline, steps=8)
    if len(durations) <= 2_000:
        payload["lpt_compare"] = compare_fifo_vs_lpt(durations, req.deadline, lo=1, hi=req.hi)
    payload["storage_warning"] = get_storage_warning()

    saved_meta = None
    if req.persist_run and res.status in {"OPTIMAL", "INFEASIBLE", "EMPTY_DEMAND"}:
        saved_meta = save_run(run_name, payload)
        payload["run_id"] = saved_meta["run_id"]

    response.headers["Server-Timing"] = f"db;dur={db_ms:.2f}, algo;dur={res.total_compute_ms:.2f}"
    return payload


def _compute_sensitivity(durations: list[int], base_deadline: int, *, steps: int = 9) -> list[dict[str, Any]]:
    if not durations:
        return []
    max_d = max(durations)
    total = sum(durations)
    lo_t = max(1, min(base_deadline, max_d))
    hi_t = max(base_deadline * 2, lo_t + steps)
    span = max(1, hi_t - lo_t)
    seen = set()
    pts = []
    for i in range(steps):
        t = lo_t + round((span * i) / max(1, steps - 1))
        if t in seen:
            continue
        seen.add(t)
        r = solve_worker_pool(
            durations,
            t,
            lo=1,
            hi=len(durations),
            include_trace=False,
            include_schedule=False,
            include_strip=False,
            measure_memory=False,
        )
        pts.append(
            {
                "deadline": t,
                "workers": r.optimal_workers,
                "status": r.status,
                "utilization_pct": round(r.utilization_pct, 1) if r.utilization_pct is not None else None,
                "naive": max(1, (total + t - 1) // t) if total > 0 else 0,
            }
        )
    return pts


@router.post("/sensitivity")
def api_sensitivity(req: SensitivityRequest) -> dict[str, Any]:
    if any(d < 0 for d in req.durations):
        raise HTTPException(status_code=422, detail="Durations cannot be negative.")
    return {"points": _compute_sensitivity(req.durations, req.base_deadline, steps=req.steps)}


@router.post("/what-if")
def what_if(req: WhatIfRequest) -> dict[str, Any]:
    if req.deadline <= 0 or req.workers <= 0:
        raise HTTPException(status_code=422, detail="Deadline and workers must be positive integers.")
    if any(d < 0 for d in req.durations):
        raise HTTPException(status_code=422, detail="Durations cannot be negative.")
    sim = simulate_worker_pool(req.durations, req.deadline, req.workers, labels=req.labels, include_schedule=True)
    return {
        "feasible": sim.feasible,
        "workers": sim.workers,
        "makespan": sim.makespan,
        "deadline": req.deadline,
        "slack": req.deadline - sim.makespan,
        "utilization_pct": round(sim.utilization_pct, 2),
        "offending_job_index": sim.offending_job_index,
        "offending_job_finish": sim.offending_job_finish,
        "reason": sim.reason,
        "schedule": sim.schedule,
    }


@router.get("/workloads")
def api_list_workloads() -> dict[str, Any]:
    items, mode = list_workloads()
    return {"storage_mode": mode, "storage_warning": get_storage_warning(), "workloads": items}


@router.get("/workloads/{workload_id}")
def api_get_workload(workload_id: str) -> dict[str, Any]:
    meta, durs, lbls = get_workload(workload_id)
    if meta is None:
        raise HTTPException(status_code=404, detail="Workload not found.")
    return {**meta, "durations_preview": durs[:200], "labels_preview": lbls[:200], "durations": durs if len(durs) <= 500 else None}


@router.post("/workloads")
def api_create_workload(req: SaveWorkloadRequest) -> dict[str, Any]:
    if any(d < 0 for d in req.durations):
        raise HTTPException(status_code=422, detail="Durations cannot be negative.")
    meta, mode = save_workload(
        name=req.name,
        durations=req.durations,
        deadline=req.deadline,
        labels=req.labels,
        lo=req.lo,
        hi=req.hi,
        category=req.category,
        description=req.description,
        unit=req.unit,
        source="inline",
    )
    return {"storage_mode": mode, "storage_warning": get_storage_warning(), "workload": meta}


@router.put("/workloads/{workload_id}")
def api_update_workload(workload_id: str, req: SaveWorkloadRequest) -> dict[str, Any]:
    existing, _, _ = get_workload(workload_id)
    if existing is None:
        raise HTTPException(status_code=404, detail="Workload not found.")
    if any(d < 0 for d in req.durations):
        raise HTTPException(status_code=422, detail="Durations cannot be negative.")
    meta, mode = save_workload(
        workload_id=workload_id,
        name=req.name,
        durations=req.durations,
        deadline=req.deadline,
        labels=req.labels,
        lo=req.lo,
        hi=req.hi,
        category=req.category,
        description=req.description,
        unit=req.unit,
        source=existing.get("source", "inline"),
    )
    return {"storage_mode": mode, "storage_warning": get_storage_warning(), "workload": meta}


@router.post("/workloads/generate")
def api_generate_workload(req: GenerateRequest) -> dict[str, Any]:
    if req.distribution == "exact_target":
        target = min(req.num_jobs, req.target_workers or max(1, req.num_jobs // 2))
        durs, deadline = generate_target_worker_workload(req.num_jobs, target, deadline=max(req.deadline, req.num_jobs))
    else:
        durs = generate_workload(
            req.num_jobs,
            distribution=req.distribution,
            min_dur=req.min_dur,
            max_dur=req.max_dur,
            seed=req.seed,
        )
        deadline = req.deadline
    meta = None
    mode = "memory"
    if req.save:
        meta, mode = save_workload(
            name=req.name,
            durations=durs,
            deadline=deadline,
            category=f"Generated ({req.distribution})",
            description=f"{req.num_jobs:,} synthetic jobs, deadline={deadline}.",
            source="generated",
        )
    return {
        "storage_mode": mode,
        "workload": meta,
        "deadline": deadline,
        "job_count": len(durs),
        "durations_preview": durs[:100],
        "durations": durs if len(durs) <= 500 else None,
    }


@router.post("/workloads/upload")
async def api_upload_workload(file: UploadFile = File(...), deadline: int = 60, name: str | None = None) -> dict[str, Any]:
    raw = await file.read()
    if len(raw) > 4_718_592:
        raise HTTPException(status_code=413, detail="Upload exceeds 4.5 MB limit.")
    text = raw.decode("utf-8", errors="ignore").strip()
    if not text:
        raise HTTPException(status_code=422, detail="Uploaded file is empty.")
    durs: list[int] = []
    lbls: list[str] = []
    if text.startswith("[") or text.startswith("{"):
        try:
            parsed = json.loads(text)
            arr = parsed.get("durations", []) if isinstance(parsed, dict) else parsed
            if not isinstance(arr, list):
                raise ValueError("Expected JSON array of integer durations.")
            for i, v in enumerate(arr):
                if isinstance(v, dict):
                    raw_d = v["duration"]
                    if isinstance(raw_d, bool) or not isinstance(raw_d, int):
                        raise ValueError(f"Item #{i + 1} duration must be an integer.")
                    durs.append(raw_d)
                    lbls.append(str(v.get("label") or f"Job #{i + 1}"))
                else:
                    if isinstance(v, bool) or not isinstance(v, int):
                        raise ValueError(f"Item #{i + 1} duration must be an integer.")
                    durs.append(v)
                    lbls.append(f"Job #{i + 1}")
        except (json.JSONDecodeError, ValueError, TypeError, KeyError) as exc:
            raise HTTPException(status_code=422, detail=f"Invalid JSON workload file: {exc}") from exc
    else:
        for i, line in enumerate(text.splitlines()):
            parts = [p.strip() for p in line.replace(";", ",").split(",") if p.strip()]
            if not parts:
                continue
            if i == 0 and any(tok.isalpha() for tok in parts[0]) and len(parts) > 1 and not parts[1].lstrip("-").isdigit():
                continue
            if len(parts) == 1 and parts[0].lstrip("-").isdigit():
                durs.append(int(parts[0]))
                lbls.append(f"Job #{len(durs)}")
            elif len(parts) >= 2 and parts[-1].lstrip("-").isdigit():
                lbls.append(parts[0])
                durs.append(int(parts[-1]))
    if not durs:
        raise HTTPException(status_code=422, detail="Could not parse any integer job durations.")
    if any(d < 0 for d in durs):
        raise HTTPException(status_code=422, detail="Durations cannot be negative.")
    meta, mode = save_workload(
        name=name or (file.filename or "Uploaded Queue"),
        durations=durs,
        deadline=max(1, int(deadline)),
        labels=lbls,
        category="Uploaded",
        source="upload",
    )
    return {"storage_mode": mode, "storage_warning": get_storage_warning(), "workload": meta}


@router.post("/workloads/seed")
def api_seed_workloads() -> dict[str, Any]:
    count, mode = seed_demo_workloads()
    return {"seeded": count, "storage_mode": mode}


@router.delete("/workloads/{workload_id}")
def api_delete_workload(workload_id: str) -> dict[str, Any]:
    if not delete_workload(workload_id):
        raise HTTPException(status_code=404, detail="Workload not found.")
    return {"deleted": True, "workload_id": workload_id}


@router.get("/runs")
def api_list_runs() -> dict[str, Any]:
    runs, mode = list_runs(limit=100)
    return {"storage_mode": mode, "runs": runs, "analytics": get_analytics()}


@router.get("/analytics")
def api_analytics(range: str = "all", status: str = "all") -> dict[str, Any]:
    return get_analytics(range_filter=range, status_filter=status)


@router.get("/runs/{run_id}/export")
def api_export_run(run_id: str, format: Literal["json", "csv"] = "json"):
    doc = get_run(run_id)
    if doc is None:
        raise HTTPException(status_code=404, detail="Run not found.")
    if format == "csv":
        res = doc.get("result") or {}
        lines = ["step,lo,mid,hi,feasible,check_ms,note"]
        for s in (res.get("solve") or {}).get("trace") or []:
            lines.append(f'{s["step"]},{s["lo"]},{s["mid"]},{s["hi"]},{s["feasible"]},{s["check_ms"]},{_csv_safe(s.get("note", ""))}')
        return Response(
            content="\n".join(lines),
            media_type="text/csv",
            headers={"Content-Disposition": f'attachment; filename="{run_id}.csv"'},
        )
    return Response(
        content=json.dumps(doc, indent=2),
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="{run_id}.json"'},
    )


@router.get("/runs/{run_id}")
def api_get_run(run_id: str) -> dict[str, Any]:
    doc = get_run(run_id)
    if doc is None:
        raise HTTPException(status_code=404, detail="Run not found.")
    return doc


@router.post("/runs/compare")
def api_compare_runs(req: CompareRunsRequest) -> dict[str, Any]:
    docs = []
    for rid in req.run_ids:
        d = get_run(rid)
        if d:
            docs.append({k: v for k, v in d.items() if k != "result"})
    if len(docs) < 2:
        raise HTTPException(status_code=404, detail="Need at least 2 existing runs to compare.")
    fastest = min(docs, key=lambda r: r.get("feasible_calls", 10**9))
    return {"runs": docs, "winner_run_id": fastest["run_id"]}


@router.delete("/runs/{run_id}")
def api_delete_run(run_id: str) -> dict[str, Any]:
    if not delete_run(run_id):
        raise HTTPException(status_code=404, detail="Run not found.")
    return {"deleted": True}


@router.get("/benchmarks/latest")
def api_benchmarks_latest() -> dict[str, Any]:
    if not RESULTS_PATH.exists():
        raise HTTPException(status_code=404, detail="Benchmark results not generated yet.")
    return json.loads(RESULTS_PATH.read_text(encoding="utf-8"))


@router.get("/benchmarks/charts/{name}")
def api_benchmark_chart(name: str):
    allowed = {"calls_vs_range.png", "time_vs_range.png", "position_invariance.png"}
    if name not in allowed:
        raise HTTPException(status_code=404, detail="Unknown chart.")
    path = CHARTS_DIR / name
    if not path.exists():
        raise HTTPException(status_code=404, detail="Chart file missing.")
    return FileResponse(path, media_type="image/png")


@router.post("/benchmarks/run")
def api_run_mini_benchmark(req: MiniBenchmarkRequest) -> dict[str, Any]:
    target = min(req.num_jobs, req.target_workers, req.range_hi)
    durs, T = generate_target_worker_workload(req.num_jobs, target, deadline=max(req.num_jobs, 20_000))
    b = solve_worker_pool(durs, T, lo=1, hi=req.range_hi, algorithm="binary_min", compare_linear=True, max_linear_probes=1_000, include_trace=False, include_schedule=False, include_strip=False, measure_memory=True)
    e = solve_worker_pool(durs, T, lo=1, hi=req.range_hi, algorithm="exponential_min", compare_linear=False, include_trace=False, include_schedule=False, include_strip=False, measure_memory=True)
    return {
        "num_jobs": req.num_jobs,
        "range_hi": req.range_hi,
        "target_workers": target,
        "binary": b.solve.to_dict(include_trace=False) if b.solve else None,
        "exponential": e.solve.to_dict(include_trace=False) if e.solve else None,
        "linear": b.linear_compare.to_dict(include_trace=False) if b.linear_compare else None,
        "linear_true_calls": target,
    }


@router.get("/edge-cases")
def api_list_edge_cases() -> dict[str, Any]:
    return {"presets": EDGE_CASE_PRESETS}


@router.post("/edge-cases/run")
def api_run_edge_cases(preset_id: str | None = None) -> dict[str, Any]:
    if preset_id:
        try:
            return run_edge_case(preset_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
    return run_all_edge_cases()


@router.post("/edge-cases/fuzz")
def api_run_fuzz(req: FuzzRequest) -> dict[str, Any]:
    return run_fuzz_test(num_cases=req.num_cases, seed=req.seed, max_jobs=req.max_jobs)
