"""
NexCareer AI Engine — Internal FastAPI application (Section 8).

Not publicly exposed. All endpoints require X-Internal-Key header.
"""
from __future__ import annotations

import os
from contextlib import asynccontextmanager
from collections.abc import AsyncGenerator

import structlog
from fastapi import FastAPI
from motor.motor_asyncio import AsyncIOMotorClient

from engine.api.routes import router as ai_router
from engine.rag.vector_store import create_vector_store

logger = structlog.get_logger("nexcareer.ai_engine")


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    """Connect the taxonomy/vector store and release database resources."""
    logger.info("ai_engine_startup")
    mongo_client = AsyncIOMotorClient(os.getenv("MONGO_URI", "mongodb://mongo:27017"))
    database = mongo_client[os.getenv("MONGO_DB", "nexcareer")]
    await database.command("ping")
    app.state.db = database
    app.state.vector_store = create_vector_store(database)
    try:
        yield
    finally:
        mongo_client.close()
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

    app.include_router(ai_router)

    return app


app = create_app()
