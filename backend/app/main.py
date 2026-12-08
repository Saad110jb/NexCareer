"""
NexCareer Backend — Application factory (Section 3).

Creates the FastAPI app with all middleware, exception handlers, and lifespan
events. Services are initialised at startup and torn down at shutdown.
"""
from __future__ import annotations

from contextlib import asynccontextmanager
from typing import TYPE_CHECKING

import redis.asyncio as aioredis
import structlog
from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from prometheus_fastapi_instrumentator import Instrumentator

from app.api.v1.router import api_router
from app.core.config import settings
from app.core.errors import AppError, app_error_handler, unhandled_error_handler
from app.core.events import event_bus
from app.core.internal import require_internal_network
from app.core.logging import RequestIDMiddleware, setup_logging
from app.core.middleware import NoSQLSanitizerMiddleware, SecurityHeadersMiddleware
from app.core.rate_limit import limiter
from app.db.mongo import close_db, connect_db, create_indexes
from app.services.ai_client import AIEngineClient

if TYPE_CHECKING:
    from collections.abc import AsyncGenerator

logger = structlog.get_logger("nexcareer.main")


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    """Startup and shutdown lifecycle hooks."""
    # ── Startup ──────────────────────────────────────────
    setup_logging(settings.LOG_LEVEL)
    logger.info("startup_begin", version="2.0.0")

    # MongoDB
    db = await connect_db()
    app.state.db = db
    await create_indexes(db)

    # Redis
    app.state.redis = None if settings.LOCAL_DEV else aioredis.from_url(
        settings.REDIS_URL,
        decode_responses=True,
    )
    logger.info("redis_skipped" if settings.LOCAL_DEV else "redis_connected")
    event_bus.set_redis(app.state.redis)

    # Rate limiter storage
    limiter.storage_uri = None if settings.LOCAL_DEV else settings.REDIS_URL

    # AI Engine HTTP client
    app.state.ai_client = AIEngineClient()
    logger.info("ai_client_initialized", url=settings.AI_ENGINE_URL)

    logger.info("startup_complete")
    yield

    # ── Shutdown ─────────────────────────────────────────
    logger.info("shutdown_begin")
    await app.state.ai_client.close()
    if app.state.redis is not None:
        await app.state.redis.aclose()
    event_bus.set_redis(None)
    await close_db()
    logger.info("shutdown_complete")


def create_app() -> FastAPI:
    """Application factory."""
    app = FastAPI(
        title="NexCareer API",
        description="AI-Powered University Career & Skill Development Platform",
        version="2.0.0",
        docs_url="/docs",
        redoc_url="/redoc",
        lifespan=lifespan,
    )

    # ── Middleware (order matters: outermost first) ───────
    app.add_middleware(NoSQLSanitizerMiddleware)
    app.add_middleware(SecurityHeadersMiddleware)
    app.add_middleware(RequestIDMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=[
            "Authorization",
            "Content-Type",
            "Accept",
            "Origin",
            "X-Requested-With",
            "X-CSRF-Token",
            "X-Request-ID",
        ],
        expose_headers=["X-Request-ID"],
    )

    # ── Rate limiting ────────────────────────────────────
    app.state.limiter = limiter

    # ── Exception handlers ───────────────────────────────
    app.add_exception_handler(AppError, app_error_handler)  # type: ignore[arg-type]
    app.add_exception_handler(Exception, unhandled_error_handler)  # type: ignore[arg-type]

    # ── Routers ──────────────────────────────────────────
    app.include_router(api_router)

    # ── Prometheus ───────────────────────────────────────
    Instrumentator().instrument(app).expose(
        app,
        endpoint="/metrics",
        include_in_schema=False,
        dependencies=[Depends(require_internal_network)],
    )

    return app


app = create_app()
