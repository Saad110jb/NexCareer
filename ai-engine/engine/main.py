"""
NexCareer AI Engine — Internal FastAPI application (Section 8).

Not publicly exposed. All endpoints require X-Internal-Key header.
"""
from __future__ import annotations

import os
from contextlib import asynccontextmanager
from typing import AsyncGenerator

import structlog
from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.responses import JSONResponse

logger = structlog.get_logger("nexcareer.ai_engine")

INTERNAL_KEY = os.getenv("AI_INTERNAL_KEY", "change-me")


async def verify_internal_key(x_internal_key: str = Header(...)) -> None:
    """Validate internal API key on every request."""
    if x_internal_key != INTERNAL_KEY:
        raise HTTPException(status_code=403, detail="Invalid internal key.")


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    """AI Engine lifecycle — load models, taxonomy, etc."""
    logger.info("ai_engine_startup")
    # Phase 4: load models, embeddings, taxonomy here
    yield
    logger.info("ai_engine_shutdown")


def create_app() -> FastAPI:
    app = FastAPI(
        title="NexCareer AI Engine",
        description="Internal ML/NLP service",
        version="2.0.0",
        docs_url="/docs",
        lifespan=lifespan,
    )

    @app.get("/healthz")
    async def healthz():
        return {"status": "ok", "service": "ai-engine"}

    # Phase 4+: include routers for predict, interests, skills, gap, etc.
    # All will use Depends(verify_internal_key)

    return app


app = create_app()
