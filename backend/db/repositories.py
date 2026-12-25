"""Storage layer — seamlessly persists to MongoDB when configured, otherwise in-memory."""

from __future__ import annotations

import threading
import uuid
from collections import OrderedDict
from datetime import datetime, timezone
from typing import Any

from ..algo.generator import DEMO_WORKLOADS
from .connection import ensure_schema, get_database

_LOCK = threading.Lock()
_MEM_WORKLOADS: dict[str, dict[str, Any]] = {}
_MEM_JOBS: dict[str, tuple[list[int], list[str]]] = {}
_MEM_RUNS: list[dict[str, Any]] = []
_LRU_JOBS: OrderedDict[tuple[str, str], tuple[list[int], list[str]]] = OrderedDict()
_LRU_CAP = 12
_LAST_DB_WARNING: str | None = None


def get_storage_warning() -> str | None:
    return _LAST_DB_WARNING


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _seed_memory() -> None:
    with _LOCK:
        if _MEM_WORKLOADS:
            return
        for item in DEMO_WORKLOADS:
            wid = item["workload_id"]
            durs = list(item["durations"])
            _MEM_WORKLOADS[wid] = {
                "workload_id": wid,
                "name": item["name"],
                "category": item["category"],
                "description": item["description"],
                "unit": item.get("unit", "min"),
                "deadline": item["deadline"],
                "lo": item.get("lo"),
                "hi": item.get("hi"),
                "job_count": len(durs),
                "total_work": sum(durs),
                "max_job": max(durs) if durs else 0,
                "source": "demo",
                "created_at": _now_iso(),
            }
            _MEM_JOBS[wid] = (durs, list(item.get("labels", [])))


_seed_memory()


def _try_db():
    global _LAST_DB_WARNING
    from .config import load_settings

    settings = load_settings()
    try:
        db = get_database()
        ensure_schema(db)
        _LAST_DB_WARNING = None
        return db
    except Exception as exc:  # noqa: BLE001
        if settings.mongodb_uri:
            _LAST_DB_WARNING = f"MongoDB configured but unreachable — using temporary memory fallback: {str(exc)[:140]}"
        else:
            _LAST_DB_WARNING = None
        return None


def list_workloads() -> tuple[list[dict[str, Any]], str]:
    db = _try_db()
    if db is not None:
        docs = list(db["workloads"].find({}, {"_id": 0}).sort("created_at", -1))
        if not docs:
            # First-time empty Atlas/local DB: auto-seed the 5 demo queues once!
            seed_demo_workloads()
            docs = list(db["workloads"].find({}, {"_id": 0}).sort("created_at", -1))
        return docs, "mongo"
    _seed_memory()
    with _LOCK:
        return list(_MEM_WORKLOADS.values()), "memory"


def get_workload(workload_id: str) -> tuple[dict[str, Any] | None, list[int], list[str]]:
    db = _try_db()
    if db is not None:
        meta = db["workloads"].find_one({"workload_id": workload_id}, {"_id": 0})
        if meta:
            key = (db.name, workload_id)
            with _LOCK:
                if key in _LRU_JOBS:
                    _LRU_JOBS.move_to_end(key)
                    durs, lbls = _LRU_JOBS[key]
                    return meta, durs, lbls
            rows = list(db["jobs"].find({"workload_id": workload_id}, {"_id": 0, "duration": 1, "label": 1}).sort("seq", 1))
            durs = [int(r["duration"]) for r in rows]
            lbls = [str(r.get("label") or f"Job #{i + 1}") for i, r in enumerate(rows)]
            with _LOCK:
                _LRU_JOBS[key] = (durs, lbls)
                if len(_LRU_JOBS) > _LRU_CAP:
                    _LRU_JOBS.popitem(last=False)
            return meta, durs, lbls
    _seed_memory()
    with _LOCK:
        meta = _MEM_WORKLOADS.get(workload_id)
        if not meta:
            return None, [], []
        durs, lbls = _MEM_JOBS[workload_id]
        return meta, list(durs), list(lbls)


def save_workload(
    *,
    name: str,
    durations: list[int],
    deadline: int,
    labels: list[str] | None = None,
    category: str = "Custom",
    description: str = "",
    unit: str = "min",
    lo: int | None = None,
    hi: int | None = None,
    source: str = "upload",
    workload_id: str | None = None,
) -> tuple[dict[str, Any], str]:
    wid = workload_id or f"wl-{uuid.uuid4().hex[:8]}"
    lbls = list(labels) if labels else [f"Job #{i + 1}" for i in range(len(durations))]
    meta = {
        "workload_id": wid,
        "name": name,
        "category": category,
        "description": description,
        "unit": unit,
        "deadline": int(deadline),
        "lo": lo,
        "hi": hi,
        "job_count": len(durations),
        "total_work": sum(durations),
        "max_job": max(durations) if durations else 0,
        "source": source,
        "created_at": _now_iso(),
    }
    db = _try_db()
    if db is not None:
        db["workloads"].replace_one({"workload_id": wid}, meta, upsert=True)
        db["jobs"].delete_many({"workload_id": wid})
        chunk = 5000
        for start in range(0, len(durations), chunk):
            batch = [
                {
                    "workload_id": wid,
                    "seq": i,
                    "duration": int(durations[i]),
                    "label": lbls[i] if i < len(lbls) else f"Job #{i + 1}",
                }
                for i in range(start, min(len(durations), start + chunk))
            ]
            if batch:
                db["jobs"].insert_many(batch)
        with _LOCK:
            _LRU_JOBS.pop((db.name, wid), None)
        return meta, "mongo"
    with _LOCK:
        _MEM_WORKLOADS[wid] = meta
        _MEM_JOBS[wid] = (list(durations), lbls)
    return meta, "memory"


def seed_demo_workloads() -> tuple[int, str]:
    db = _try_db()
    if db is not None:
        ensure_schema(db, force=True)
        for item in DEMO_WORKLOADS:
            save_workload(
                workload_id=item["workload_id"],
                name=item["name"],
                durations=list(item["durations"]),
                deadline=item["deadline"],
                labels=list(item.get("labels", [])),
                category=item["category"],
                description=item["description"],
                unit=item.get("unit", "min"),
                lo=item.get("lo"),
                hi=item.get("hi"),
                source="demo",
            )
        return len(DEMO_WORKLOADS), "mongo"
    _seed_memory()
    return len(DEMO_WORKLOADS), "memory"


def delete_workload(workload_id: str) -> bool:
    db = _try_db()
    if db is not None:
        res = db["workloads"].delete_one({"workload_id": workload_id})
        db["jobs"].delete_many({"workload_id": workload_id})
        with _LOCK:
            _LRU_JOBS.pop((db.name, workload_id), None)
        return res.deleted_count > 0
    with _LOCK:
        existed = workload_id in _MEM_WORKLOADS
        _MEM_WORKLOADS.pop(workload_id, None)
        _MEM_JOBS.pop(workload_id, None)
        return existed


def save_run(name: str, result_dict: dict[str, Any]) -> dict[str, Any]:
    run_id = f"run-{uuid.uuid4().hex[:8]}"
    solve = result_dict.get("solve") or {}
    lin = result_dict.get("linear_compare") or {}
    doc = {
        "run_id": run_id,
        "name": name,
        "algorithm": result_dict.get("algorithm"),
        "status": result_dict.get("status"),
        "job_count": result_dict.get("job_count"),
        "deadline": result_dict.get("deadline"),
        "lo": result_dict.get("lo"),
        "hi": result_dict.get("hi"),
        "optimal_workers": result_dict.get("optimal_workers"),
        "naive_lower_bound": result_dict.get("naive_lower_bound"),
        "naive_underestimates": result_dict.get("naive_underestimates"),
        "feasible_calls": solve.get("feasible_calls", 0),
        "total_solve_ms": solve.get("total_solve_ms", 0.0),
        "p95_check_ms": solve.get("p95_check_ms", 0.0),
        "solves_per_sec": solve.get("solves_per_sec", 0.0),
        "utilization_pct": result_dict.get("utilization_pct"),
        "linear_calls": lin.get("feasible_calls") if lin else None,
        "linear_status": lin.get("status") if lin else None,
        "created_at": _now_iso(),
        "result": {**result_dict, "schedule": (result_dict.get("schedule") or [])[:120]},
    }
    db = _try_db()
    if db is not None:
        db["optimization_runs"].insert_one({**doc})
    else:
        with _LOCK:
            _MEM_RUNS.insert(0, doc)
            if len(_MEM_RUNS) > 100:
                _MEM_RUNS.pop()
    return {k: v for k, v in doc.items() if k != "result"}


def list_runs(limit: int = 50) -> tuple[list[dict[str, Any]], str]:
    db = _try_db()
    if db is not None:
        docs = list(db["optimization_runs"].find({}, {"_id": 0, "result": 0}).sort("created_at", -1).limit(limit))
        return docs, "mongo"
    with _LOCK:
        return [{k: v for k, v in r.items() if k != "result"} for r in _MEM_RUNS[:limit]], "memory"


def get_run(run_id: str) -> dict[str, Any] | None:
    db = _try_db()
    if db is not None:
        return db["optimization_runs"].find_one({"run_id": run_id}, {"_id": 0})
    with _LOCK:
        return next((r for r in _MEM_RUNS if r["run_id"] == run_id), None)


def delete_run(run_id: str) -> bool:
    db = _try_db()
    if db is not None:
        return db["optimization_runs"].delete_one({"run_id": run_id}).deleted_count > 0
    with _LOCK:
        before = len(_MEM_RUNS)
        _MEM_RUNS[:] = [r for r in _MEM_RUNS if r["run_id"] != run_id]
        return len(_MEM_RUNS) < before


def get_analytics(*, range_filter: str = "all", status_filter: str = "all") -> dict[str, Any]:
    from datetime import timedelta

    now = datetime.now(timezone.utc)
    db = _try_db()
    if db is not None:
        match: dict[str, Any] = {}
        if status_filter != "all":
            match["status"] = status_filter
        if range_filter in {"today", "7d", "30d"}:
            days = 1 if range_filter == "today" else 7 if range_filter == "7d" else 30
            cutoff = (now - timedelta(days=days)).isoformat()
            match["created_at"] = {"$gte": cutoff}

        pipeline = [
            {"$match": match},
            {
                "$facet": {
                    "summary": [
                        {
                            "$group": {
                                "_id": None,
                                "total_runs": {"$sum": 1},
                                "optimal_runs": {"$sum": {"$cond": [{"$eq": ["$status", "OPTIMAL"]}, 1, 0]}},
                                "infeasible_runs": {"$sum": {"$cond": [{"$eq": ["$status", "INFEASIBLE"]}, 1, 0]}},
                                "avg_checks": {"$avg": "$feasible_calls"},
                                "avg_solve_ms": {"$avg": "$total_solve_ms"},
                                "avg_utilization_pct": {
                                    "$avg": {
                                        "$cond": [
                                            {"$eq": ["$status", "OPTIMAL"]},
                                            "$utilization_pct",
                                            None,
                                        ]
                                    }
                                },
                            }
                        }
                    ],
                    "outcomes": [{"$group": {"_id": "$status", "count": {"$sum": 1}}}],
                    "size_buckets": [
                        {
                            "$bucket": {
                                "groupBy": "$job_count",
                                "boundaries": [0, 11, 51, 501],
                                "default": ">500",
                                "output": {"count": {"$sum": 1}},
                            }
                        }
                    ],
                    "runs": [
                        {"$sort": {"created_at": -1}},
                        {"$limit": 100},
                        {"$project": {"_id": 0, "result": 0}},
                    ],
                }
            },
        ]
        facet = next(iter(db["optimization_runs"].aggregate(pipeline)), {})
        s = (facet.get("summary") or [{}])[0]
        outcomes = {row["_id"] or "OTHER": row["count"] for row in (facet.get("outcomes") or [])}
        bucket_map = {"<=10": 0, "11-50": 0, "51-500": 0, ">500": 0}
        for b in facet.get("size_buckets") or []:
            bid = b["_id"]
            if bid == 0:
                bucket_map["<=10"] += b["count"]
            elif bid == 11:
                bucket_map["11-50"] += b["count"]
            elif bid == 51:
                bucket_map["51-500"] += b["count"]
            else:
                bucket_map[">500"] += b["count"]
        return {
            "storage_mode": "mongo",
            "total_runs": int(s.get("total_runs") or 0),
            "optimal_runs": int(s.get("optimal_runs") or 0),
            "infeasible_runs": int(s.get("infeasible_runs") or 0),
            "avg_checks": round(float(s.get("avg_checks") or 0.0), 2),
            "avg_solve_ms": round(float(s.get("avg_solve_ms") or 0.0), 2),
            "avg_utilization_pct": round(float(s.get("avg_utilization_pct") or 0.0), 1),
            "outcomes": outcomes,
            "size_buckets": bucket_map,
            "runs": facet.get("runs") or [],
        }

    runs, mode = list_runs(limit=500)
    filtered = []
    for r in runs:
        if status_filter != "all" and r.get("status") != status_filter:
            continue
        if range_filter in {"today", "7d", "30d"} and r.get("created_at"):
            try:
                dt = datetime.fromisoformat(r["created_at"].replace("Z", "+00:00"))
                days_ago = (now - dt).total_seconds() / 86400.0
                if range_filter == "today" and days_ago > 1.0:
                    continue
                if range_filter == "7d" and days_ago > 7.0:
                    continue
                if range_filter == "30d" and days_ago > 30.0:
                    continue
            except ValueError:
                pass
        filtered.append(r)

    total = len(filtered)
    buckets = {"<=10": 0, "11-50": 0, "51-500": 0, ">500": 0}
    outcomes: dict[str, int] = {}
    for r in filtered:
        jc = int(r.get("job_count") or 0)
        if jc <= 10:
            buckets["<=10"] += 1
        elif jc <= 50:
            buckets["11-50"] += 1
        elif jc <= 500:
            buckets["51-500"] += 1
        else:
            buckets[">500"] += 1
        st = r.get("status") or "OTHER"
        outcomes[st] = outcomes.get(st, 0) + 1

    if total == 0:
        return {
            "storage_mode": mode,
            "total_runs": 0,
            "optimal_runs": 0,
            "infeasible_runs": 0,
            "avg_checks": 0.0,
            "avg_solve_ms": 0.0,
            "avg_utilization_pct": 0.0,
            "outcomes": outcomes,
            "size_buckets": buckets,
            "runs": [],
        }
    opt_runs = [r for r in filtered if r["status"] == "OPTIMAL"]
    inf_runs = [r for r in filtered if r["status"] == "INFEASIBLE"]
    utils = [r["utilization_pct"] for r in opt_runs if r.get("utilization_pct") is not None]
    return {
        "storage_mode": mode,
        "total_runs": total,
        "optimal_runs": len(opt_runs),
        "infeasible_runs": len(inf_runs),
        "avg_checks": round(sum(r.get("feasible_calls", 0) for r in filtered) / total, 2),
        "avg_solve_ms": round(sum(r.get("total_solve_ms", 0.0) for r in filtered) / total, 2),
        "avg_utilization_pct": round(sum(utils) / len(utils), 1) if utils else 0.0,
        "outcomes": outcomes,
        "size_buckets": buckets,
        "runs": filtered,
    }
