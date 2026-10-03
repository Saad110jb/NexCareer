from __future__ import annotations

from typing import Any

from bson import ObjectId
from fastapi import APIRouter, Depends, Query
from motor.motor_asyncio import AsyncIOMotorDatabase  # noqa: TC002

from app.core.deps import get_ai_client, get_current_user, get_db
from app.core.rbac import Permission, Role, require_perm, require_roles
from app.services.external_course_service import (
    cached_courses,
    fallback_search_urls,
    refresh_provider_caches,
    resolve_skill_names,
)
from app.services.learning_path_service import average_vectors, serialize
from app.services.profile_service import get_profile

router = APIRouter(prefix="/external-courses", tags=["external-courses"])
student_access = [require_perm(Permission.REC_READ_OWN), require_roles(Role.STUDENT)]


@router.get("", dependencies=student_access)
async def search_external_courses(
    skill_ids: list[str] = Query(default=[]),  # noqa: B008
    career_id: str | None = None,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
    ai_client=Depends(get_ai_client),  # noqa: B008
):
    profile = await get_profile(db, user["id"])
    selected_ids = list(skill_ids)
    if career_id and not selected_ids:
        career = await _career(db, career_id)
        if career:
            selected_ids = [str(item["skill_id"]) for item in career.get("required_skills", [])]
    skill_names = await resolve_skill_names(db, selected_ids)
    domain_tags = [
        item.get("tag", "") for item in profile.get("interest_tags", []) if item.get("tag")
    ]
    courses = await cached_courses(db, skill_names, limit=50)
    if not courses:
        await refresh_provider_caches(db, skill_names, domain_tags)
        courses = await cached_courses(db, skill_names, limit=50)
    if not courses and domain_tags:
        await refresh_provider_caches(db, [], domain_tags)
        courses = await cached_courses(db, domain_tags, limit=50)
    ranked = await _rank(ai_client, skill_names or domain_tags, courses)
    query = " ".join(skill_names or domain_tags)
    return {
        "items": serialize(ranked[:10]),
        "fallback_search_url": fallback_search_urls(query) if not ranked else None,
        "fallback": "interest_domains" if not skill_names and domain_tags and ranked else None,
    }


async def _rank(
    ai_client: Any, terms: list[str], courses: list[dict[str, Any]]
) -> list[dict[str, Any]]:
    if not courses:
        return []
    texts = [
        " ".join(terms),
        *[f"{item.get('title', '')} {item.get('description', '')}" for item in courses],
    ]
    response = await ai_client.post("/v1/embed", {"texts": texts[:128]}, fallback={"vectors": []})
    vectors = response.get("vectors", [])
    query_vector = average_vectors(vectors[:1]) if vectors else []
    ranked = []
    for index, course in enumerate(courses):
        similarity = (
            _cosine(query_vector, vectors[index + 1])
            if query_vector and index + 1 < len(vectors)
            else 0.0
        )
        rating = max(0.0, min(1.0, float(course.get("rating", 0)) / 5))
        ranked.append(course | {"similarity": similarity, "score": 0.8 * similarity + 0.2 * rating})
    return sorted(ranked, key=lambda item: item["score"], reverse=True)


def _cosine(left: list[float], right: list[float]) -> float:
    if not left or len(left) != len(right):
        return 0.0
    numerator = sum(a * b for a, b in zip(left, right, strict=True))
    left_norm = sum(value * value for value in left) ** 0.5
    right_norm = sum(value * value for value in right) ** 0.5
    return numerator / (left_norm * right_norm) if left_norm and right_norm else 0.0


async def _career(db: AsyncIOMotorDatabase, career_id: str):
    try:
        return await db.careers.find_one({"_id": ObjectId(career_id)})
    except Exception:
        return await db.careers.find_one({"slug": career_id})
