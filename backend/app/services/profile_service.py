from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from bson import ObjectId

from app.core.errors import NotFound, ValidationFailed


def calculate_completeness(profile: dict[str, Any]) -> int:
    checks = [
        profile.get("cgpa") is not None,
        profile.get("current_semester") is not None,
        bool(profile.get("completed_courses")),
        bool(profile.get("interests_text") or profile.get("interest_tags")),
        bool(profile.get("career_goals_text")),
    ]
    return round(100 * sum(checks) / len(checks))


async def get_profile(db: Any, user_id: str) -> dict[str, Any]:
    profile = await db["student_profiles"].find_one({"user_id": user_id})
    if profile is None:
        now = datetime.now(UTC)
        profile = {
            "user_id": user_id,
            "cgpa": None,
            "current_semester": None,
            "completed_courses": [],
            "transcript_file_id": None,
            "interests_text": "",
            "interest_tags": [],
            "career_goals_text": "",
            "verified_skills": [],
            "self_reported_skills": [],
            "profile_completeness": 0,
            "data_version": 1,
            "created_at": now,
            "updated_at": now,
        }
        inserted = await db["student_profiles"].insert_one(profile)
        profile["_id"] = inserted.inserted_id
    return profile


async def update_profile(db: Any, user_id: str, values: dict[str, Any]) -> dict[str, Any]:
    domain_ids = [item["domain_id"] for item in values.get("interest_tags", [])]
    if domain_ids:
        domains = [_object_id(value, "domain") for value in domain_ids]
        if await db["domains"].count_documents({"_id": {"$in": domains}, "is_active": True}) != len(set(domains)):
            raise NotFound("One or more interest domain references do not exist.")

    skill_ids = list(values.get("self_reported_skills", []))
    skill_ids.extend(item["skill_id"] for item in values.get("verified_skills", []))
    if "completed_courses" in values:
        codes = [item["course_code"] for item in values["completed_courses"]]
        if len(codes) != len(set(codes)):
            raise ValidationFailed("Completed course codes must be unique.")
        skill_ids.extend(skill_id for item in values["completed_courses"] for skill_id in item.get("skill_ids", []))
    if skill_ids:
        ids = [_object_id(value, "skill") for value in skill_ids]
        if await db["skills"].count_documents({"_id": {"$in": ids}, "is_active": True}) != len(set(ids)):
            raise NotFound("One or more skill references do not exist.")
    await get_profile(db, user_id)
    current = await db["student_profiles"].find_one({"user_id": user_id})
    updated_profile = current | values
    values["profile_completeness"] = calculate_completeness(updated_profile)
    values["data_version"] = int(current.get("data_version", 0)) + 1
    values["updated_at"] = datetime.now(UTC)
    result = await db["student_profiles"].find_one_and_update(
        {"user_id": user_id}, {"$set": values}, return_document=True
    )
    return result


def _object_id(value: str, name: str) -> ObjectId:
    try:
        return ObjectId(value)
    except Exception as exc:
        raise ValidationFailed(f"Invalid {name} identifier.") from exc
