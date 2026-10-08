from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from bson import ObjectId
from fastapi import APIRouter, Depends
from motor.motor_asyncio import AsyncIOMotorDatabase  # noqa: TC002

from app.core.deps import get_ai_client, get_current_user, get_db
from app.core.errors import NotFound, ValidationFailed
from app.core.rbac import Permission, Role, require_perm, require_roles
from app.schemas.learning_path import RecommendationGenerateRequest  # noqa: TC001
from app.services.external_course_service import (
    cached_courses,
    fallback_search_urls,
    resolve_skill_names,
)
from app.services.learning_path_service import (
    average_vectors,
    fallback_rank_courses,
    filter_eligible_courses,
    merge_overrides,
    serialize,
)
from app.services.profile_service import get_profile
from app.workers.tasks.external_courses import refresh_external_course_cache

router = APIRouter(prefix="/recommendations", tags=["recommendations"])
student_access = [require_perm(Permission.REC_READ_OWN), require_roles(Role.STUDENT)]


@router.post("/generate", dependencies=student_access)
async def generate_recommendations(
    payload: RecommendationGenerateRequest,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
    ai_client=Depends(get_ai_client),  # noqa: B008
):
    gap_report = await db.skill_gap_reports.find_one({"_id": _object_id(payload.gap_report_id)})
    if gap_report is None or gap_report.get("student_id") != user["id"]:
        raise NotFound("Skill-gap report not found.")
    profile = await get_profile(db, user["id"])
    courses = await db.courses.find({"deleted_at": None}).to_list(length=2000)
    eligible = filter_eligible_courses(courses, profile)
    gap_items = sorted(
        gap_report.get("required", []), key=lambda item: item.get("priority", 0), reverse=True
    )[:8]
    skill_ids = [str(item["skill_id"]) for item in gap_items]
    skill_oids = [_object_id(value) for value in skill_ids]
    skills = await db.skills.find({"_id": {"$in": skill_oids}, "is_active": True}).to_list(
        length=20
    )
    skill_names = {str(item["_id"]): item["name"] for item in skills}
    ranked: list[dict[str, Any]] = []
    fallback_reason = None
    if eligible and skills:
        texts = [
            skill_names.get(str(item["skill_id"]), "")
            for item in gap_items
        ]
        vector_response = await ai_client.post(
            "/v1/embed", {"texts": texts}, fallback={"vectors": []}
        )
        vectors = vector_response.get("vectors", [])
        query_vector = average_vectors(
            vectors, [max(0.01, float(item.get("priority", 0))) for item in gap_items]
        )
        if query_vector:
            response = await ai_client.recommendations(
                {
                    "query_vector": query_vector,
                    "required_skill_ids": skill_ids,
                    "limit": 50,
                }
            )
            eligible_by_id = {str(course["_id"]): course for course in eligible}
            for item in response.get("items", []):
                course_id = str(item.get("course_id", ""))
                if course_id not in eligible_by_id:
                    continue
                course = eligible_by_id[course_id]
                covered = sorted(set(map(str, course.get("skill_ids", []))) & set(skill_ids))
                ranked.append(_recommendation_item(item, course, covered, skill_names))
            if response.get("fallback"):
                fallback_reason = response["fallback"]
    else:
        fallback_reason = "no_eligible_courses_or_skill_vectors"

    if not ranked:
        fallback_reason = fallback_reason or "popularity_by_domain"
        fallback = fallback_rank_courses(eligible, gap_items)
        eligible_by_id = {str(course["_id"]): course for course in eligible}
        ranked = [
            _recommendation_item(
                item, eligible_by_id[item["course_id"]], item["skill_ids_covered"], skill_names
            )
            for item in fallback
        ]
    ranked.sort(key=lambda item: item["score"], reverse=True)
    overrides = [
        item
        async for item in db.recommendation_overrides.find(
            {
                "student_id": user["id"],
                "status": "active",
            }
        ).sort("version", 1)
    ]
    effective, orphaned = merge_overrides(ranked, overrides)
    document = {
        "student_id": user["id"],
        "gap_report_id": str(gap_report["_id"]),
        "items": ranked,
        "effective_items": effective,
        "orphaned_overrides": orphaned,
        "fallback": fallback_reason,
        "generated_at": datetime.now(UTC),
        "is_current": True,
    }
    await db.recommendations.update_many(
        {"student_id": user["id"], "is_current": True}, {"$set": {"is_current": False}}
    )
    document["_id"] = (await db.recommendations.insert_one(document)).inserted_id
    return serialize(document)


@router.get("/current", dependencies=student_access)
async def current_recommendations(
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    recommendation = await db.recommendations.find_one(
        {"student_id": user["id"], "is_current": True}, sort=[("generated_at", -1)]
    )
    if recommendation is None:
        raise NotFound("No current recommendations were found.")
    overrides = [
        item
        async for item in db.recommendation_overrides.find(
            {
                "student_id": user["id"],
                "status": "active",
            }
        ).sort("version", 1)
    ]
    effective, orphaned = merge_overrides(recommendation.get("items", []), overrides)
    recommendation["effective_items"] = effective
    recommendation["orphaned_overrides"] = orphaned
    return serialize(recommendation)


@router.get("/electives/{course_id}/availability", dependencies=student_access)
async def course_availability(
    course_id: str,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    course = await db.courses.find_one({"_id": _object_id(course_id), "deleted_at": None})
    if course is None:
        raise NotFound("Course not found.")
    profile = await get_profile(db, user["id"])
    skill_names = await resolve_skill_names(db, list(map(str, course.get("skill_ids", []))))
    domain_tags = [
        item.get("tag", "") for item in profile.get("interest_tags", []) if item.get("tag")
    ]
    alternatives = await cached_courses(db, skill_names or domain_tags, limit=10)
    refresh_external_course_cache.apply_async(args=[skill_names, domain_tags])
    return {
        "course_id": course_id,
        "status": course.get("status"),
        "alternatives": serialize(alternatives),
        "refresh_queued": True,
        "fallback_search_urls": fallback_search_urls(" ".join(skill_names or domain_tags))
        if not alternatives
        else {},
    }


def _recommendation_item(
    item: dict[str, Any], course: dict[str, Any], covered: list[str], skill_names: dict[str, str]
):
    matched = [skill_names[skill_id] for skill_id in covered if skill_id in skill_names]
    name = course.get("title", "this elective")
    sim = float(item.get("similarity", 0))
    sim_pct = int(sim * 100) if sim > 0 else 0
    if sim_pct > 0 and matched:
        why = f"{name} is a {sim_pct}% semantic match via AI Vector RAG and develops {', '.join(matched[:4])}."
    elif sim_pct > 0:
        why = f"{name} matches your target skill vector ({sim_pct}% semantic similarity)."
    elif matched:
        why = f"{name} develops {', '.join(matched[:4])}."
    else:
        why = f"{name} is a relevant elective based on your current skill gaps."
    return {
        "course_id": str(course["_id"]),
        "code": course.get("code"),
        "title": name,
        "similarity": float(item.get("similarity", 0)),
        "skill_coverage": float(item.get("skill_coverage", 0)),
        "score": float(item.get("score", 0)),
        "skill_ids_covered": covered,
        "explanation": {
            "matched_keywords": matched,
            "matched_skills": covered,
            "market_trend_note": "Ranked against current market and curriculum data.",
            "why_text": why,
        },
        "availability_snapshot": {
            "status": course.get("status"),
            "seats_total": course.get("seats_total", 0),
            "seats_taken": course.get("seats_taken", 0),
        },
    }


def _object_id(value: str):
    try:
        return ObjectId(value)
    except Exception as exc:
        raise ValidationFailed("Invalid object identifier.") from exc
