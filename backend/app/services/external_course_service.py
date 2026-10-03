from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any
from urllib.parse import quote_plus

from bson import ObjectId

from app.core.config import settings


def fallback_search_urls(query: str) -> dict[str, str]:
    encoded = quote_plus(query)
    return {
        "coursera": f"https://www.coursera.org/search?query={encoded}",
        "udemy": f"https://www.udemy.com/courses/search/?q={encoded}",
    }


async def resolve_skill_names(db: Any, skill_ids: list[str]) -> list[str]:
    ids = []
    for value in skill_ids:
        try:
            ids.append(ObjectId(value))
        except Exception:
            continue
    docs = await db.skills.find({"_id": {"$in": ids}, "is_active": True}).to_list(length=100)
    return [item["name"] for item in docs]


async def cache_provider_results(
    db: Any,
    provider_name: str,
    items: list[dict[str, Any]],
    skill_names: list[str],
) -> None:
    now = datetime.now(UTC)
    expires = now + timedelta(hours=settings.EXTERNAL_COURSE_CACHE_TTL_H)
    for item in items:
        document = item | {
            "skills": list(dict.fromkeys(item.get("skills", []) + skill_names)),
            "fetched_at": now,
            "expires_at": expires,
        }
        await db.external_courses.update_one(
            {"provider": provider_name, "external_id": item["external_id"]},
            {"$set": document},
            upsert=True,
        )


async def cached_courses(db: Any, skill_names: list[str], limit: int = 20) -> list[dict[str, Any]]:
    if not skill_names:
        return []
    return (
        await db.external_courses.find(
            {
                "skills": {"$in": skill_names},
                "expires_at": {"$gt": datetime.now(UTC)},
            }
        )
        .sort("rating", -1)
        .limit(limit)
        .to_list(length=limit)
    )


async def refresh_provider_caches(db: Any, skill_names: list[str], domain_tags: list[str]) -> None:
    from app.integrations.coursera import CourseraProvider
    from app.integrations.udemy import UdemyProvider

    providers = (CourseraProvider(), UdemyProvider())
    try:
        for provider in providers:
            try:
                results = await provider.search(skill_names, domain_tags, limit=10)
                await cache_provider_results(db, provider.name, results, skill_names)
            except Exception as exc:
                await db.error_logs.insert_one(
                    {
                        "level": "warning",
                        "service": "external_courses",
                        "message": f"{provider.name} search failed",
                        "context": {"exception": type(exc).__name__},
                        "created_at": datetime.now(UTC),
                    }
                )
    finally:
        for provider in providers:
            await provider.close()
