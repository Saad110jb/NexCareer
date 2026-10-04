"""
NexCareer — Super Admin scraper governance routes (Phase 11).

Covers scraper schedules, run-now, run history, and source toggles (Section 7).
"""
from __future__ import annotations

from datetime import UTC, datetime
from typing import TYPE_CHECKING, Any

from bson import ObjectId
from fastapi import APIRouter, Depends, Query

from app.core.config import settings
from app.core.deps import get_current_user, get_db
from app.core.errors import Conflict, ValidationFailed
from app.core.rbac import Permission, require_perm
from app.services import audit_service

if TYPE_CHECKING:
    from motor.motor_asyncio import AsyncIOMotorDatabase

router = APIRouter(
    prefix="/superadmin/scraper",
    tags=["superadmin-scraper"],
    dependencies=[require_perm(Permission.SCRAPER_MANAGE)],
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


# ── Scraper schedules ──────────────────────────────────────────────────────────

@router.get("/schedules")
async def list_scraper_schedules(db: AsyncIOMotorDatabase = Depends(get_db)):  # noqa: B008
    rows = db.scraper_schedules.find({})
    return {"items": [_ser(doc) async for doc in rows]}


@router.put("/schedules/{source}")
async def update_scraper_schedule(
    source: str,
    payload: dict[str, Any],
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    cron = payload.get("cron", "")
    enabled = bool(payload.get("enabled", True))
    min_interval = int(payload.get("min_interval_guard", settings.SCRAPER_MIN_INTERVAL_MIN))

    if not cron:
        raise ValidationFailed("cron is required.")
    if min_interval < settings.SCRAPER_MIN_INTERVAL_MIN:
        raise ValidationFailed(
            f"min_interval_guard must be >= {settings.SCRAPER_MIN_INTERVAL_MIN} minutes."
        )

    now = datetime.now(UTC)
    await db.scraper_schedules.update_one(
        {"source": source},
        {
            "$set": {
                "source": source,
                "cron": cron,
                "enabled": enabled,
                "min_interval_guard": min_interval,
                "updated_at": now,
            }
        },
        upsert=True,
    )
    await audit_service.log(
        db,
        actor_id=user["id"],
        role=user.get("role", ""),
        action="scraper_schedule.updated",
        resource_type="scraper_schedule",
        resource_id=source,
        after={"cron": cron, "enabled": enabled},
    )
    return {"source": source, "cron": cron, "enabled": enabled, "min_interval_guard": min_interval}


# ── Run-Now ───────────────────────────────────────────────────────────────────

@router.post("/run", status_code=202)
async def trigger_scraper_run(
    payload: dict[str, Any],
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    source = payload.get("source", "")
    if not source:
        raise ValidationFailed("source is required.")

    # Check rate: prevent running the same source too frequently
    recent = await db.scrape_runs.find_one(
        {"source": source, "status": {"$in": ["running", "queued"]}},
    )
    if recent:
        raise Conflict(f"A run for source '{source}' is already in progress.")

    now = datetime.now(UTC)
    run_doc = {
        "source": source,
        "triggered_by": "manual",
        "status": "queued",
        "started_at": now,
        "finished_at": None,
        "pages_fetched": 0,
        "postings_new": 0,
        "postings_dupe": 0,
        "errors": [],
        "blocked": False,
    }
    result = await db.scrape_runs.insert_one(run_doc)
    run_id = str(result.inserted_id)

    await audit_service.log(
        db,
        actor_id=user["id"],
        role=user.get("role", ""),
        action="scraper.run_triggered",
        resource_type="scrape_run",
        resource_id=run_id,
        after={"source": source},
    )

    # Enqueue via Celery (or mark as skipped if unavailable)
    try:
        from app.workers.tasks.scrape import run_scraper_source  # noqa: PLC0415
        run_scraper_source.delay(source, run_id)
    except Exception:  # noqa: BLE001
        # If Celery is unavailable, mark as completed-no-op for LOCAL_DEV
        await db.scrape_runs.update_one(
            {"_id": ObjectId(run_id)},
            {"$set": {"status": "skipped", "finished_at": datetime.now(UTC)}},
        )

    return {"scrape_run_id": run_id, "source": source, "status": "queued"}


# ── Scrape run history ────────────────────────────────────────────────────────

@router.get("/runs")
async def list_scrape_runs(
    source: str | None = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    query: dict[str, Any] = {}
    if source:
        query["source"] = source
    total = await db.scrape_runs.count_documents(query)
    rows = db.scrape_runs.find(query).sort("started_at", -1).skip((page - 1) * page_size).limit(page_size)
    return {"items": [_ser(doc) async for doc in rows], "total": total, "page": page, "page_size": page_size}


# ── Source toggles ────────────────────────────────────────────────────────────

@router.post("/sources/{source}/toggle")
async def toggle_scraper_source(
    source: str,
    payload: dict[str, Any],
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    enabled = bool(payload.get("enabled", True))
    now = datetime.now(UTC)
    await db.scraper_schedules.update_one(
        {"source": source},
        {"$set": {"enabled": enabled, "updated_at": now}},
        upsert=True,
    )
    await audit_service.log(
        db,
        actor_id=user["id"],
        role=user.get("role", ""),
        action="scraper.source_toggled",
        resource_type="scraper_schedule",
        resource_id=source,
        after={"enabled": enabled},
    )
    return {"source": source, "enabled": enabled}
