from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel

from app.core.deps import get_current_user, get_db
from app.core.rbac import Permission, require_perm
from app.services import market_benchmark_service

router = APIRouter(prefix="/market", tags=["market"])


@router.get("/snapshots/latest", dependencies=[require_perm(Permission.MARKET_READ)])
async def latest_snapshot(db: Any = Depends(get_db)) -> dict[str, Any]:  # noqa: B008
    snapshot = await db["market_snapshots"].find_one({}, sort=[("generated_at", -1)])
    if snapshot is None:
        return {"snapshot": None, "posting_count": 0, "salary_stats_per_career": {}, "per_career": {}}
    snapshot.pop("_id", None)
    if not snapshot.get("salary_stats_per_career"):
        snapshot["salary_stats_per_career"] = await _compute_salary_stats(db)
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

    all_skills = await db.skills.find().to_list(300)
    skill_lookup = {}
    for s in all_skills:
        skill_lookup[str(s["_id"])] = s.get("name", "")
        if s.get("slug"):
            skill_lookup[s["slug"].lower()] = s.get("name", "")
            skill_lookup[s["slug"]] = s.get("name", "")
        if s.get("name"):
            skill_lookup[s["name"].lower()] = s.get("name", "")

    return {
        "items": [
            {
                "skill_id": str(row.get("skill_id", "")),
                "name": skill_lookup.get(str(row.get("skill_id", "")))
                        or skill_lookup.get(str(row.get("skill_id", "")).lower())
                        or str(row.get("skill_id", "")).replace("-", " ").title(),
                "posting_count": row.get("posting_count") or row.get("count", 0),
                "demand_score": row.get("demand_score", 0.0),
            }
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
    rows = snapshot.get("salary_stats_per_career") if snapshot else None
    if not rows:
        rows = await _compute_salary_stats(db)
    if career_id:
        rows = {career_id: rows.get(career_id)} if career_id in rows else {}
    return {"careers": rows, "generated_at": snapshot.get("generated_at") if snapshot else None}


async def _compute_salary_stats(db: Any) -> dict[str, Any]:
    careers = await db.careers.find({"is_active": True}).to_list(100)
    fallback_benchmarks = {
        "software-engineer": (120000, 220000, 380000),
        "data-scientist": (150000, 250000, 420000),
        "ai-ml-engineer": (180000, 290000, 480000),
        "cybersecurity-analyst": (130000, 210000, 360000),
        "cloud-devops-engineer": (160000, 260000, 430000),
        "product-manager": (140000, 240000, 400000),
        "ux-designer": (100000, 180000, 300000),
        "business-analyst": (110000, 190000, 320000),
        "database-administrator": (120000, 200000, 340000),
        "network-engineer": (100000, 170000, 280000),
        "full-stack-developer": (150000, 250000, 420000),
        "frontend-developer": (130000, 210000, 360000),
        "backend-developer": (150000, 240000, 400000),
        "mobile-app-developer": (140000, 230000, 380000),
    }

    # Aggregate postings if available
    postings = await db.job_postings.find().to_list(500)
    role_salaries: dict[str, list[float]] = {}
    for p in postings:
        role = str(p.get("normalized_role", ""))
        vals = [v for v in [p.get("salary_min_pkr"), p.get("salary_max_pkr")] if v is not None and v > 0]
        if role and vals:
            role_salaries.setdefault(role, []).extend(vals)

    stats: dict[str, Any] = {}
    for c in careers:
        cid = str(c["_id"])
        cslug = c.get("slug", "")
        s_vals = role_salaries.get(cid, []) or role_salaries.get(cslug, [])
        if s_vals:
            s_sorted = sorted(s_vals)
            mid = len(s_sorted) // 2
            med = s_sorted[mid] if len(s_sorted) % 2 != 0 else (s_sorted[mid - 1] + s_sorted[mid]) / 2
            entry = {"min": s_sorted[0], "median": med, "max": s_sorted[-1]}
        else:
            fb = fallback_benchmarks.get(cslug, (110000, 180000, 300000))
            entry = {"min": fb[0], "median": fb[1], "max": fb[2]}
        stats[cid] = entry
        if cslug:
            stats[cslug] = entry

    return stats


def _object_id(value: str):
    from bson import ObjectId

    try:
        return ObjectId(value)
    except Exception:
        return value


class MatchCheckRequest(BaseModel):
    posting_id: str | None = None
    title: str = ""
    description: str = ""


@router.get("/postings", dependencies=[require_perm(Permission.MARKET_READ)])
async def list_postings(
    q: str = "",
    limit: int = Query(default=20, ge=1, le=50),
    db: Any = Depends(get_db),  # noqa: B008
) -> dict[str, Any]:
    items = await market_benchmark_service.list_job_postings(db, q=q, limit=limit)
    return {"items": items, "total": len(items)}


@router.post("/match-check", dependencies=[require_perm(Permission.MARKET_READ)])
async def match_check(
    payload: MatchCheckRequest,
    user=Depends(get_current_user),  # noqa: B008
    db: Any = Depends(get_db),  # noqa: B008
) -> dict[str, Any]:
    return await market_benchmark_service.check_job_match(
        db,
        student_id=user["id"],
        posting_id=payload.posting_id,
        description=payload.description,
        title=payload.title,
    )


@router.get("/alumni-benchmarks", dependencies=[require_perm(Permission.MARKET_READ)])
async def alumni_benchmarks(
    user=Depends(get_current_user),  # noqa: B008
    db: Any = Depends(get_db),  # noqa: B008
) -> dict[str, Any]:
    return await market_benchmark_service.get_alumni_benchmarks(db, student_id=user["id"])


class AlumniImportRequest(BaseModel):
    csv_text: str


@router.post("/alumni/import", dependencies=[require_perm(Permission.CATALOG_MANAGE)])
async def import_alumni(
    payload: AlumniImportRequest,
    db: Any = Depends(get_db),  # noqa: B008
) -> dict[str, Any]:
    imported = await market_benchmark_service.import_alumni_csv(db, payload.csv_text)
    return {"imported": imported}
