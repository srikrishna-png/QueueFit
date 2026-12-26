"""FastAPI entrypoint for QueueFit (zero Docker, GZip, CORS dev support)."""

from __future__ import annotations

import math
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse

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
    return app


app = create_app()
