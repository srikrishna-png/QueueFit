"""FastAPI entrypoint for QueueFit (zero Docker, GZip, CORS dev support)."""

from __future__ import annotations

import math
import os
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from .api.routes import router


def _scrub_nonfinite(val: Any) -> Any:
    if isinstance(val, float) and not math.isfinite(val):
        return str(val)
    if isinstance(val, dict):
        return {k: _scrub_nonfinite(v) for k, v in val.items()}
    if isinstance(val, list):
        return [_scrub_nonfinite(v) for v in val]
    return val


def create_app() -> FastAPI:
    app = FastAPI(
        title="QueueFit API — Batch-Queue Concurrency Sizing",
        description="ThresholdFit Option 2: Binary Search on Answer over a FIFO min-heap worker-pool simulator.",
        version="1.0.0",
    )
    app.add_middleware(GZipMiddleware, minimum_size=500)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://127.0.0.1:5173", "http://localhost:5173"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.exception_handler(RequestValidationError)
    async def safe_validation_handler(_req: Request, exc: RequestValidationError):
        return JSONResponse(status_code=422, content={"detail": _scrub_nonfinite(exc.errors())})

    app.include_router(router)

    dist_dir = Path(__file__).resolve().parent.parent / "frontend" / "dist"
    if not os.getenv("VERCEL") and (dist_dir / "index.html").is_file():
        if (dist_dir / "assets").is_dir():
            app.mount("/assets", StaticFiles(directory=dist_dir / "assets"), name="assets")

        @app.get("/{full_path:path}", include_in_schema=False)
        def serve_spa(full_path: str):
            if full_path.startswith("api/") or full_path == "api" or full_path in ("docs", "redoc", "openapi.json"):
                raise HTTPException(status_code=404, detail="Not found")
            dist_root = dist_dir.resolve()
            target = (dist_dir / full_path).resolve()
            if full_path and target.is_relative_to(dist_root) and target.is_file():
                return FileResponse(target)
            return FileResponse(dist_dir / "index.html")

    return app


app = create_app()
