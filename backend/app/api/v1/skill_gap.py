from __future__ import annotations

import json
from datetime import UTC, datetime, timedelta
from typing import Any

from bson import ObjectId
from fastapi import APIRouter, Depends
from motor.motor_asyncio import AsyncIOMotorDatabase  # noqa: TC002

from app.core.deps import get_ai_client, get_current_user, get_db, get_redis
from app.core.errors import NotFound, ValidationFailed
from app.core.rbac import Permission, Role, require_perm, require_roles
from app.schemas.learning_path import GapRunRequest  # noqa: TC001
from app.services.learning_path_service import calculate_gap, serialize
from app.services.profile_service import get_profile

router = APIRouter(prefix="/skill-gap", tags=["skill-gap"])
student_access = [require_perm(Permission.GAP_RUN), require_roles(Role.STUDENT)]


@router.post("/run", dependencies=student_access)
async def run_skill_gap(
    payload: GapRunRequest,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
    redis=Depends(get_redis),  # noqa: B008
    ai_client=Depends(get_ai_client),  # noqa: B008
):
    career = await _find_career(db, payload.career_id)
    if career is None:
        raise NotFound("Career was not found.")
    profile = await get_profile(db, user["id"])
    snapshot = await db["market_snapshots"].find_one({}, sort=[("generated_at", -1)])
    career_id = str(career["_id"])
    career_slug = str(career.get("slug", ""))
    market_career_id = career_id
    demand = _snapshot_demand(snapshot, career_id, career_slug)
    fallback_career_id = None
    if not demand:
        demand = await _live_job_demand(db, career_id, career_slug)
    if not demand:
        for related_id in career.get("related_career_ids", []):
            related = str(related_id)
            related_demand = _snapshot_demand(snapshot, related)
            if related_demand:
                demand = related_demand
                market_career_id = related
                fallback_career_id = related
                break

    stale = _snapshot_stale(snapshot)
    if stale and redis is not None:
        lock = f"scraper:targeted:{career_id}"
        if await redis.set(lock, "1", nx=True, ex=1800):
            await redis.lpush(
                "scraper:run",
                json.dumps({"source": "rozee", "query": career["title"], "targeted": True}),
            )

    local = calculate_gap(career, profile, demand)
    ai_payload = _ai_gap_payload(career, profile, demand)
    result = await ai_client.post("/v1/gap/compute", ai_payload, fallback=local)
    if not result.get("required") and local["required"]:
        result = local
    report = {
        "student_id": user["id"],
        "career_id": career_id,
        "career_title": career.get("title", ""),
        "career_slug": career_slug,
        "prediction_id": str(
            (
                await db.career_predictions.find_one(
                    {"student_id": user["id"], "is_current": True}, sort=[("created_at", -1)]
                )
                or {}
            ).get("_id", "")
        ),
        "market_snapshot_id": str(snapshot["_id"]) if snapshot else None,
        "required": result.get("required", local["required"]),
        "coverage_pct": float(result.get("coverage_pct", local["coverage_pct"])),
        "confidence_note": "assessment_based"
        if any(item.get("evidence") == "assessment" for item in result.get("required", []))
        else "course_title_only",
        "market_data_stale": stale,
        "fallback_career_id": fallback_career_id,
        "market_career_id": market_career_id,
        "generated_at": datetime.now(UTC),
        "is_current": True,
    }
    await db.skill_gap_reports.update_many(
        {"student_id": user["id"], "career_id": career_id, "is_current": True},
        {"$set": {"is_current": False}},
    )
    report["_id"] = (await db.skill_gap_reports.insert_one(report)).inserted_id
    return serialize(report)


@router.get("/current", dependencies=student_access)
async def current_skill_gap(
    career_id: str | None = None,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    query: dict[str, Any] = {"student_id": user["id"], "is_current": True}
    if career_id:
        career = await _find_career(db, career_id)
        if career is None:
            raise NotFound("Career was not found.")
        query["career_id"] = str(career["_id"])
    report = await db.skill_gap_reports.find_one(query, sort=[("generated_at", -1)])
    if report is None:
        raise NotFound("No current skill-gap report was found.")
    if not report.get("career_title"):
        try:
            c_doc = await db.careers.find_one({"_id": ObjectId(report.get("career_id"))})
            if c_doc:
                report["career_title"] = c_doc.get("title", "")
                report["career_slug"] = c_doc.get("slug", "")
        except Exception:
            pass
    return serialize(report)


async def _find_career(db: AsyncIOMotorDatabase, career_id: str) -> dict[str, Any] | None:
    if not career_id:
        raise ValidationFailed("career_id is required.")
    clean = str(career_id).strip()
    slug_hyphen = clean.replace("_", "-").lower()
    slug_underscore = clean.replace("-", "_").lower()
    candidates = list(dict.fromkeys([clean, slug_hyphen, slug_underscore]))
    query_or: list[dict[str, Any]] = [{"slug": {"$in": candidates}}]
    try:
        query_or.append({"_id": ObjectId(clean)})
    except Exception:
        pass
    return await db["careers"].find_one({"$or": query_or})


def _snapshot_demand(
    snapshot: dict[str, Any] | None, career_id: str, career_slug: str = ""
) -> dict[str, float]:
    if not snapshot:
        return {}
    per_career = snapshot.get("per_career", {})
    entries = per_career.get(career_id) or (per_career.get(career_slug) if career_slug else None) or []
    return {
        str(item["skill_id"]): max(0.0, float(item.get("demand_freq", 0)))
        for item in entries
    }


async def _live_job_demand(db: Any, career_id: str, career_slug: str = "") -> dict[str, float]:
    query_or: list[dict[str, Any]] = [{"normalized_role": career_id}]
    if career_slug:
        query_or.append({"career_slug": career_slug})
    postings = await db["job_postings"].find({"$or": query_or}).to_list(100)
    if not postings:
        return {}
    skill_counts: dict[str, int] = {}
    for p in postings:
        for s in p.get("extracted_skills", []):
            sid = str(s.get("skill_id"))
            skill_counts[sid] = skill_counts.get(sid, 0) + 1
    total = max(1, len(postings))
    return {sid: round(cnt / total, 3) for sid, cnt in skill_counts.items()}


def _snapshot_stale(snapshot: dict[str, Any] | None) -> bool:
    generated = snapshot.get("generated_at") if snapshot else None
    if isinstance(generated, str):
        try:
            generated = datetime.fromisoformat(generated.replace("Z", "+00:00"))
        except ValueError:
            return True
    return not isinstance(generated, datetime) or datetime.now(UTC) - generated.replace(
        tzinfo=generated.tzinfo or UTC
    ) > timedelta(days=14)


def _ai_gap_payload(
    career: dict[str, Any], profile: dict[str, Any], demand: dict[str, float]
) -> dict[str, Any]:
    required = [
        {
            "skill_id": str(item["skill_id"]),
            "min_level": item.get("min_level", item.get("required_level", 0)),
            "importance": item.get("importance", 1),
            "demand_freq": demand.get(str(item["skill_id"]), 1),
        }
        for item in career.get("required_skills", [])
    ]
    assessment_scores = {
        str(item["skill_id"]): float(item.get("score", 0))
        for item in profile.get("verified_skills", [])
        if item.get("source") == "assessment"
    }
    course_scores: dict[str, float] = {}
    for course in profile.get("completed_courses", []):
        score = min(60.0, max(0.0, float(course.get("grade_points", 0)) * 15))
        for skill_id in course.get("skill_ids", []):
            course_scores[str(skill_id)] = max(score, course_scores.get(str(skill_id), 0))
    self_reported = {str(value): 30.0 for value in profile.get("self_reported_skills", [])}
    return {
        "required": required,
        "assessment_scores": assessment_scores,
        "course_scores": course_scores,
        "self_reported_skills": self_reported,
    }
