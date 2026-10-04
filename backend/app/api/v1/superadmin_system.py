"""
NexCareer — Super Admin system routes (Phase 11).

Covers system health, audit logs, error logs, and feature flags (Section 7).
"""
from __future__ import annotations

from datetime import UTC, datetime
from typing import TYPE_CHECKING, Any

import httpx
from bson import ObjectId
from fastapi import APIRouter, Depends, Query

from app.core.config import settings
from app.core.deps import get_current_user, get_db, get_redis
from app.core.errors import ValidationFailed
from app.core.rbac import Permission, require_perm
from app.services import audit_service

if TYPE_CHECKING:
    from motor.motor_asyncio import AsyncIOMotorDatabase

router = APIRouter(
    prefix="/superadmin",
    tags=["superadmin-system"],
    dependencies=[require_perm(Permission.SYSTEM_MANAGE)],
)


def _ser(doc: dict[str, Any]) -> dict[str, Any]:
    out = {}
    for key, value in doc.items():
        if key == "_id":
            out["id"] = str(value)
        elif isinstance(value, ObjectId):
            out[key] = str(value)
        elif isinstance(value, datetime):
            out[key] = value.isoformat()
        else:
            out[key] = value
    return out


# ── System health ─────────────────────────────────────────────────────────────

@router.get("/system/health")
async def system_health(
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
    redis=Depends(get_redis),  # noqa: B008
):
    """Return health status of all system components."""
    health: dict[str, Any] = {}

    # MongoDB
    try:
        await db.command("ping")
        health["mongo"] = {"status": "ok"}
    except Exception as exc:  # noqa: BLE001
        health["mongo"] = {"status": "error", "error": str(exc)[:200]}

    # Redis
    if redis is None:
        health["redis"] = {"status": "skipped", "note": "LOCAL_DEV mode"}
    else:
        try:
            await redis.ping()
            health["redis"] = {"status": "ok"}
        except Exception as exc:  # noqa: BLE001
            health["redis"] = {"status": "error", "error": str(exc)[:200]}

    # AI Engine
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(f"{settings.AI_ENGINE_URL}/healthz")
        health["ai_engine"] = {"status": "ok", "code": resp.status_code}
    except Exception as exc:  # noqa: BLE001
        health["ai_engine"] = {"status": "error", "error": str(exc)[:200]}

    # Celery workers (check via scrape_runs queued count as proxy)
    try:
        queued = await db.scrape_runs.count_documents({"status": "queued"})
        health["workers"] = {"status": "ok", "queued_scrape_runs": queued}
    except Exception as exc:  # noqa: BLE001
        health["workers"] = {"status": "error", "error": str(exc)[:200]}

    overall = "ok" if all(v.get("status") == "ok" for v in health.values() if isinstance(v, dict)) else "degraded"
    return {"overall": overall, "components": health, "checked_at": datetime.now(UTC).isoformat()}


# ── Audit logs ────────────────────────────────────────────────────────────────

@router.get("/audit-logs", dependencies=[require_perm(Permission.AUDIT_READ)])
async def list_audit_logs(
    actor_id: str | None = None,
    action: str | None = None,
    resource_type: str | None = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=200),
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    query: dict[str, Any] = {}
    if actor_id:
        query["actor_id"] = actor_id
    if action:
        query["action"] = action
    if resource_type:
        query["resource_type"] = resource_type
    total = await db.audit_logs.count_documents(query)
    rows = db.audit_logs.find(query).sort("created_at", -1).skip((page - 1) * page_size).limit(page_size)
    return {"items": [_ser(doc) async for doc in rows], "total": total, "page": page, "page_size": page_size}


# ── Error logs ────────────────────────────────────────────────────────────────

@router.get("/error-logs")
async def list_error_logs(
    level: str | None = None,
    service: str | None = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=200),
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    query: dict[str, Any] = {}
    if level:
        query["level"] = level
    if service:
        query["service"] = service
    total = await db.error_logs.count_documents(query)
    rows = db.error_logs.find(query).sort("created_at", -1).skip((page - 1) * page_size).limit(page_size)
    return {"items": [_ser(doc) async for doc in rows], "total": total, "page": page, "page_size": page_size}


# ── Feature flags / settings ──────────────────────────────────────────────────

# Allowed runtime feature flags (to avoid arbitrary key injection)
ALLOWED_FLAGS = frozenset({
    "SCRAPER_LINKEDIN_ENABLED",
    "SCRAPER_ROZEE_ENABLED",
    "AUTO_RETRAIN_ON_DRIFT",
    "AUTO_APPROVE_RAG",
    "ENABLE_MAINTENANCE_MODE",
    "ENABLE_REGISTRATION",
})


@router.get("/settings")
async def get_settings(db: AsyncIOMotorDatabase = Depends(get_db)):  # noqa: B008
    record = await db.system_settings.find_one({"_id": "feature_flags"})
    flags: dict[str, Any] = record.get("flags", {}) if record else {}
    return {"flags": flags}


@router.put("/settings")
async def update_settings(
    payload: dict[str, Any],
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    unknown = set(payload) - ALLOWED_FLAGS
    if unknown:
        raise ValidationFailed(f"Unknown flag(s): {sorted(unknown)}. Allowed: {sorted(ALLOWED_FLAGS)}")

    now = datetime.now(UTC)
    existing = await db.system_settings.find_one({"_id": "feature_flags"})
    before = existing.get("flags", {}) if existing else {}

    await db.system_settings.update_one(
        {"_id": "feature_flags"},
        {"$set": {"flags": payload, "updated_at": now, "updated_by": user["id"]}},
        upsert=True,
    )
    await audit_service.log(
        db,
        actor_id=user["id"],
        role=user.get("role", ""),
        action="system_settings.updated",
        resource_type="system_settings",
        resource_id="feature_flags",
        before=before,
        after=payload,
    )
    return {"flags": payload}
