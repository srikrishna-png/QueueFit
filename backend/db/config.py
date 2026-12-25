"""Runtime configuration supporting Vercel Marketplace MongoDB Atlas env vars."""

from __future__ import annotations

import os
from dataclasses import dataclass

from dotenv import load_dotenv

load_dotenv("backend/.env")
load_dotenv(".env")


@dataclass(frozen=True)
class Settings:
    mongodb_uri: str
    mongodb_db: str
    max_linear_probes: int
    max_live_jobs: int
    is_vercel: bool


def load_settings() -> Settings:
    uri = (
        os.getenv("MONGODB_URI")
        or os.getenv("MONGO_URI")
        or os.getenv("MONGODB_URL")
        or ""
    ).strip()
    return Settings(
        mongodb_uri=uri,
        mongodb_db=(os.getenv("MONGODB_DB") or os.getenv("MONGO_DB") or "queuefit").strip() or "queuefit",
        max_linear_probes=max(100, int(os.getenv("MAX_LINEAR_PROBES", "5000"))),
        max_live_jobs=max(100, int(os.getenv("MAX_LIVE_JOBS", "50000"))),
        is_vercel=os.getenv("VERCEL") == "1",
    )
