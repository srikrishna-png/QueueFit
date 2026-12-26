"""Singleton MongoDB Atlas / Local connection helper with $jsonSchema and auto-seeding."""

from __future__ import annotations

import time
from typing import Any

from pymongo import MongoClient
from pymongo.errors import PyMongoError

from .config import load_settings

_CLIENT: MongoClient | None = None
_CLIENT_URI: str | None = None
_SCHEMA_DONE: set[str] = set()


def get_database(db_name: str | None = None):
    """Return a PyMongo Database or raise RuntimeError if MONGODB_URI is unset/unreachable."""
    global _CLIENT, _CLIENT_URI
    settings = load_settings()
    if not settings.mongodb_uri:
        raise RuntimeError("MONGODB_URI is not configured (running in built-in memory mode).")
    if _CLIENT is None or _CLIENT_URI != settings.mongodb_uri:
        _CLIENT = MongoClient(
            settings.mongodb_uri,
            serverSelectionTimeoutMS=3000,
            connectTimeoutMS=3000,
            maxPoolSize=10,
        )
        _CLIENT_URI = settings.mongodb_uri
    return _CLIENT[db_name or settings.mongodb_db]


def ping_database() -> dict[str, Any]:
    settings = load_settings()
    if not settings.mongodb_uri:
        return {
            "connected": False,
            "mode": "offline",
            "db_name": settings.mongodb_db,
            "ping_ms": None,
            "host": None,
            "configured": False,
        }
    try:
        db = get_database()
        t0 = time.perf_counter()
        db.command("ping")
        ping_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        mode = "atlas" if ("mongodb.net" in settings.mongodb_uri or "mongodb+srv://" in settings.mongodb_uri) else "local"
        storage: dict[str, Any] = {"quota_mb": 512.0}
        try:
            stats = db.command("dbStats")
            data_mb = float(stats.get("dataSize", 0)) / (1024 * 1024)
            storage_mb = float(stats.get("storageSize", 0)) / (1024 * 1024)
            index_mb = float(stats.get("indexSize", 0)) / (1024 * 1024)
            total_mb = storage_mb + index_mb
            storage = {
                "data_mb": round(data_mb, 3),
                "storage_mb": round(storage_mb, 3),
                "index_mb": round(index_mb, 3),
                "total_mb": round(total_mb, 3),
                "quota_mb": 512.0,
                "quota_pct": round(min(100.0, (total_mb / 512.0) * 100.0), 3),
            }
        except PyMongoError:
            pass
        return {
            "connected": True,
            "mode": mode,
            "db_name": settings.mongodb_db,
            "ping_ms": ping_ms,
            "host": mode,
            "configured": True,
            "storage": storage,
        }
    except (RuntimeError, PyMongoError) as exc:
        return {
            "connected": False,
            "mode": "offline",
            "db_name": settings.mongodb_db,
            "ping_ms": None,
            "host": None,
            "configured": True,
            "error": str(exc)[:180],
        }


def ensure_schema(db, *, force: bool = False) -> None:
    """Create indexes and $jsonSchema validator idempotently (skipped on normal Vercel reads)."""
    settings = load_settings()
    if not force and (settings.is_vercel or db.name in _SCHEMA_DONE):
        return
    if "jobs" not in db.list_collection_names():
        db.create_collection(
            "jobs",
            validator={
                "$jsonSchema": {
                    "bsonType": "object",
                    "required": ["workload_id", "seq", "duration"],
                    "properties": {
                        "workload_id": {"bsonType": "string"},
                        "seq": {"bsonType": ["int", "long"], "minimum": 0},
                        "duration": {"bsonType": ["int", "long"], "minimum": 0},
                    },
                }
            },
        )
    db["workloads"].create_index("workload_id", unique=True)
    db["workloads"].create_index([("created_at", -1)])
    db["jobs"].create_index([("workload_id", 1), ("seq", 1)], unique=True)
    db["optimization_runs"].create_index("run_id", unique=True)
    db["optimization_runs"].create_index([("created_at", -1)])
    db["optimization_runs"].create_index([("status", 1), ("created_at", -1)])
    _SCHEMA_DONE.add(db.name)
