"""
NexCareer — Super Admin system routes (Phase 11).

Covers system health, audit logs, error logs, and feature flags (Section 7).
"""
import secrets
from datetime import UTC, datetime
from typing import Any, Literal

import httpx
from bson import ObjectId
from fastapi import APIRouter, Depends, Query, status
from motor.motor_asyncio import AsyncIOMotorDatabase
from pydantic import BaseModel, Field

from app.core.config import settings
from app.core.deps import get_current_user, get_db, get_redis
from app.core.errors import Conflict, Forbidden, NotFound, ValidationFailed
from app.core.events import event_bus
from app.core.rbac import Permission, require_perm
from app.schemas.access import CreateHeadAdminRequest
from app.services import audit_service
from app.services.auth_service import email_domain_allowed, hash_password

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


# ── University Admin Governance & Head Admin Provisioning ─────────────────────

@router.post("/head-admin/create", status_code=status.HTTP_201_CREATED)
async def create_head_admin(
    payload: CreateHeadAdminRequest,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    """Super Admin provisions a new Head University Admin directly."""
    if not email_domain_allowed(payload.email):
        raise Forbidden("Email domain is not authorized for university accounts.")

    existing_user = await db["users"].find_one({"email": payload.email})
    if existing_user is not None:
        raise Conflict("User already exists with this email.")

    resolved_password = (
        payload.password.strip()
        if payload.password and payload.password.strip()
        else f"Welcome{secrets.randbelow(9000) + 1000}!"
    )
    hashed_pwd = hash_password(resolved_password)
    now = datetime.now(UTC)

    new_admin = {
        "email": payload.email,
        "password_hash": hashed_pwd,
        "role": "admin",
        "is_head_admin": True,
        "full_name": payload.name.strip(),
        "department": payload.department or "Computer Science",
        "batch": None,
        "is_active": True,
        "failed_attempts": 0,
        "locked_until": None,
        "last_login_at": None,
        "refresh_token_family": [],
        "created_at": now,
        "updated_at": now,
    }
    result = await db["users"].insert_one(new_admin)
    admin_id = str(result.inserted_id)

    # Pre-authorize and register in authorized_users collection
    await db["authorized_users"].update_one(
        {"email": payload.email},
        {
            "$set": {
                "email": payload.email,
                "role": "admin",
                "status": "registered",
                "registered_user_id": admin_id,
                "invited_by": user["id"],
                "department": payload.department or "Computer Science",
                "created_at": now,
            }
        },
        upsert=True,
    )

    await audit_service.log(
        db,
        actor_id=user["id"],
        role=user.get("role", ""),
        action="head_admin.provisioned",
        resource_type="user",
        resource_id=admin_id,
        before={},
        after={"email": payload.email, "full_name": payload.name, "role": "admin", "is_head_admin": True},
    )

    return {
        "message": "Head Admin provisioned successfully",
        "user": {
            "id": admin_id,
            "full_name": payload.name.strip(),
            "email": payload.email,
            "role": "admin",
            "is_head_admin": True,
            "department": payload.department or "Computer Science",
            "temp_password": resolved_password,
            "created_at": now.isoformat(),
        },
    }


@router.get("/admins")
async def list_university_admins(
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    """List all registered university administrators."""
    cursor = db["users"].find({"role": "admin"}).sort("created_at", -1)
    admins = []
    async for doc in cursor:
        admins.append({
            "id": str(doc["_id"]),
            "full_name": doc.get("full_name", ""),
            "email": doc.get("email", ""),
            "role": doc.get("role", "admin"),
            "department": doc.get("department", "Computer Science"),
            "is_head_admin": doc.get("is_head_admin", False),
            "is_active": doc.get("is_active", True),
            "locked_until": doc.get("locked_until").isoformat() if doc.get("locked_until") else None,
            "created_at": doc.get("created_at").isoformat() if doc.get("created_at") else None,
            "last_login_at": doc.get("last_login_at").isoformat() if doc.get("last_login_at") else None,
        })
    return {"items": admins, "total": len(admins)}


@router.put("/admins/{admin_id}/status")
async def update_admin_status(
    admin_id: str,
    payload: dict[str, Any],
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    """Enable, disable, or unlock a university administrator."""
    try:
        oid = ObjectId(admin_id)
    except Exception as exc:
        raise NotFound("Admin user not found.") from exc

    updates = {}
    if "is_active" in payload:
        updates["is_active"] = bool(payload["is_active"])
    if payload.get("unlock"):
        updates["failed_attempts"] = 0
        updates["locked_until"] = None

    if not updates:
        raise ValidationFailed("No valid status updates provided.")

    updates["updated_at"] = datetime.now(UTC)
    res = await db["users"].update_one({"_id": oid, "role": "admin"}, {"$set": updates})
    if res.matched_count == 0:
        raise NotFound("Admin user not found.")

    await audit_service.log(
        db,
        actor_id=user["id"],
        role=user.get("role", ""),
        action="admin_status.updated",
        resource_type="user",
        resource_id=admin_id,
        before={},
        after=updates,
    )
    return {"message": "Admin user updated successfully", "updates": updates}


# ── Global Broadcast Notification (Feature 3.1) ───────────────────────────────

class BroadcastRequest(BaseModel):
    target_role: Literal["student", "counselor", "admin", "all"] = "all"
    message: str = Field(min_length=1, max_length=2000)
    priority: Literal["low", "medium", "high", "urgent"] = "medium"
    title: str = Field(default="Global System Announcement", max_length=200)


@router.post("/broadcast", status_code=status.HTTP_201_CREATED)
async def send_global_broadcast(
    payload: BroadcastRequest,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    """Broadcast high-priority announcement to students, counselors, or university admins."""
    query: dict[str, Any] = {"is_active": True}
    if payload.target_role != "all":
        query["role"] = payload.target_role

    cursor = db.users.find(query, {"_id": 1, "role": 1})
    recipients = [str(doc["_id"]) async for doc in cursor]

    now = datetime.now(UTC)
    notifications = [
        {
            "user_id": uid,
            "type": "system_announcement",
            "title": payload.title,
            "body": payload.message,
            "priority": payload.priority,
            "channel": "in_app",
            "read_at": None,
            "created_at": now,
            "payload": {"sender_id": user["id"], "target_role": payload.target_role},
        }
        for uid in recipients
    ]

    if notifications:
        await db.notifications.insert_many(notifications)
        for uid in recipients:
            try:
                await event_bus.publish_user(
                    uid,
                    {
                        "type": "notification",
                        "data": {
                            "type": "system_announcement",
                            "title": payload.title,
                            "body": payload.message,
                            "priority": payload.priority,
                            "created_at": now.isoformat(),
                        },
                    },
                )
            except Exception:
                pass

    await audit_service.log(
        db,
        actor_id=user["id"],
        role=user.get("role", ""),
        action="broadcast.sent",
        resource_type="system_announcement",
        resource_id=str(len(recipients)),
        after={"recipients_count": len(recipients), "target_role": payload.target_role, "message": payload.message[:100]},
    )

    return {
        "message": f"Broadcast sent to {len(recipients)} {payload.target_role} accounts successfully.",
        "recipients_count": len(recipients),
    }


