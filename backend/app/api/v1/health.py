"""
NexCareer — Health check endpoints (Section 7: Ops).

GET /health/live — always 200 if process is up.
GET /health/ready — checks Mongo + Redis connectivity.
"""
from __future__ import annotations

from typing import TYPE_CHECKING

from fastapi import APIRouter, Depends, Response

from app.core.config import settings
from app.core.deps import get_db, get_redis

if TYPE_CHECKING:
    from motor.motor_asyncio import AsyncIOMotorDatabase
    from redis.asyncio import Redis

router = APIRouter(prefix="/health", tags=["health"])


@router.get("/live")
async def liveness():
    """Liveness probe — process is running."""
    return {"status": "alive"}


@router.get("/ready")
async def readiness(
    response: Response,
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
    redis: Redis | None = Depends(get_redis),  # noqa: B008
):
    """
    Readiness probe — checks all critical dependencies.

    Returns 200 with component statuses or 503 if any critical dep is down.
    """
    checks: dict[str, str] = {}

    # MongoDB
    try:
        result = await db.command("ping")
        checks["mongo"] = "ok" if result.get("ok") == 1.0 else "degraded"
    except Exception:
        checks["mongo"] = "down"

    if settings.LOCAL_DEV:
        checks["redis"] = "skipped"
    else:
        try:
            checks["redis"] = "ok" if redis is not None and await redis.ping() else "down"
        except Exception:
            checks["redis"] = "down"

    all_ok = checks["mongo"] == "ok" and (settings.LOCAL_DEV or checks["redis"] == "ok")
    response.status_code = 200 if all_ok else 503
    return {
        "status": "ready" if all_ok else "degraded",
        "checks": checks,
    }
