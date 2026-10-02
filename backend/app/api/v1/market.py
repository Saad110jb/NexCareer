from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi import APIRouter, Depends, Query

from app.core.deps import get_db
from app.core.rbac import Permission, require_perm

router = APIRouter(prefix="/market", tags=["market"])


@router.get("/snapshots/latest", dependencies=[require_perm(Permission.MARKET_READ)])
async def latest_snapshot(db: Any = Depends(get_db)) -> dict[str, Any]:  # noqa: B008
    snapshot = await db["market_snapshots"].find_one({}, sort=[("generated_at", -1)])
    if snapshot is None:
        return {"snapshot": None, "posting_count": 0}
    snapshot.pop("_id", None)
    return snapshot


@router.get("/trends", dependencies=[require_perm(Permission.MARKET_READ)])
async def market_trends(
    db: Any = Depends(get_db),  # noqa: B008
    career_id: str | None = None,
    window: str = Query(default="30d", pattern=r"^\d+d$"),
) -> dict[str, Any]:
    days = int(window[:-1])
    query = {"generated_at": {"$gte": datetime.now(UTC) - timedelta(days=days)}}
    snapshot = await db["market_snapshots"].find_one(query, sort=[("generated_at", -1)])
    rows = snapshot.get("per_career", {}) if snapshot else {}
    if career_id:
        rows = {career_id: rows.get(career_id, [])}
    return {
        "window": window,
        "generated_at": snapshot.get("generated_at") if snapshot else None,
        "careers": rows,
        "posting_count": snapshot.get("posting_count", 0) if snapshot else 0,
    }


@router.get("/skills/top", dependencies=[require_perm(Permission.MARKET_READ)])
async def top_skills(
    db: Any = Depends(get_db),  # noqa: B008
    limit: int = Query(default=20, ge=1, le=100),
) -> dict[str, Any]:
    snapshot = await db["market_snapshots"].find_one({}, sort=[("generated_at", -1)])
    items = snapshot.get("top_emerging_skills", []) if snapshot else []
    skills = {str(item["_id"]): item async for item in db.skills.find({"_id": {"$in": [
        _object_id(row["skill_id"]) for row in items[:limit]
    ]}})}
    return {
        "items": [
            {**row, "name": skills.get(row["skill_id"], {}).get("name", "Unknown skill")}
            for row in items[:limit]
        ],
        "generated_at": snapshot.get("generated_at") if snapshot else None,
    }


@router.get("/salaries", dependencies=[require_perm(Permission.MARKET_READ)])
async def market_salaries(
    db: Any = Depends(get_db),  # noqa: B008
    career_id: str | None = None,
) -> dict[str, Any]:
    snapshot = await db["market_snapshots"].find_one({}, sort=[("generated_at", -1)])
    rows = snapshot.get("salary_stats_per_career", {}) if snapshot else {}
    if career_id:
        rows = {career_id: rows.get(career_id)} if career_id in rows else {}
    return {"careers": rows, "generated_at": snapshot.get("generated_at") if snapshot else None}


def _object_id(value: str):
    from bson import ObjectId

    try:
        return ObjectId(value)
    except Exception:
        return value
