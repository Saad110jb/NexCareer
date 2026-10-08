from __future__ import annotations

from datetime import UTC, datetime

from bson import ObjectId
from fastapi import APIRouter, Depends, Query, Request
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo.errors import DuplicateKeyError

from app.core.deps import get_ai_client, get_current_user, get_db
from app.core.errors import NotFound, ProfileIncomplete
from app.core.rate_limit import limiter
from app.core.rbac import Permission, Role, require_perm, require_roles
from app.services.profile_service import get_profile

router = APIRouter(prefix="/predictions", tags=["predictions"])
predict_permission = require_perm(Permission.PREDICT_RUN)
student_only = require_roles(Role.STUDENT)


def _serialize(value):
    if isinstance(value, ObjectId):
        return str(value)
    if isinstance(value, list):
        return [_serialize(item) for item in value]
    if isinstance(value, dict):
        return {("id" if key == "_id" else key): _serialize(item) for key, item in value.items()}
    return value


def _missing_fields(profile: dict) -> list[str]:
    missing = []
    if profile.get("cgpa") is None:
        missing.append("cgpa")
    if profile.get("current_semester") is None:
        missing.append("current_semester")
    if not profile.get("completed_courses"):
        missing.append("completed_courses")
    if not profile.get("interest_tags"):
        missing.append("interest_tags")
    if not profile.get("career_goals_text"):
        missing.append("career_goals_text")
    return missing


@router.post("/run", dependencies=[predict_permission, student_only])
@limiter.limit("10/hour")
async def run_prediction(
    request: Request,
    force: bool = Query(False),
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
    ai_client=Depends(get_ai_client),
):
    profile = await get_profile(db, user["id"])
    if profile.get("profile_completeness", 0) < 60:
        raise ProfileIncomplete(
            "Complete at least 60% of your profile before requesting career predictions.",
            details={"missing_fields": _missing_fields(profile), "profile_completeness": profile.get("profile_completeness", 0)},
        )

    cached = await db["career_predictions"].find_one(
        {"student_id": user["id"], "is_current": True}, sort=[("created_at", -1)]
    )
    if not force and cached and cached.get("feature_snapshot", {}).get("data_version") == profile.get("data_version"):
        active_model = await db["model_versions"].find_one({"name": "career_xgb", "is_active": True})
        if not active_model or cached.get("model_version") == active_model.get("version"):
            return _serialize(cached)

    ai_profile = await _profile_for_ai(db, profile)
    response = await ai_client.prediction(
        ai_profile,
        cached={"top_paths": cached.get("top_paths", []), "model_version": cached.get("model_version", "unknown")}
        if cached else None,
    )
    if response.get("stale"):
        response["stale"] = True
        return response

    top_paths = response.get("top_paths", [])[:3]
    if not top_paths:
        raise NotFound("AI engine returned no career predictions.")
    total_probability = sum(float(item.get("probability", 0)) for item in top_paths)
    if total_probability > 1.00001:
        raise NotFound("AI engine returned invalid career probabilities.")
    now = datetime.now(UTC)
    await db["career_predictions"].update_many(
        {"student_id": user["id"], "is_current": True},
        {"$set": {"is_current": False}},
    )
    prediction = {
        "student_id": user["id"],
        "model_version": response.get("model_version", "unknown"),
        "feature_snapshot": {"data_version": profile.get("data_version"), "profile": ai_profile},
        "top_paths": top_paths,
        "trigger": "manual",
        "is_current": True,
        "data_quality_flag": response.get("data_quality_flag"),
        "created_at": now,
    }
    try:
        result = await db["career_predictions"].insert_one(prediction)
    except DuplicateKeyError:
        winner = await db["career_predictions"].find_one(
            {"student_id": user["id"], "is_current": True}, sort=[("created_at", -1)]
        )
        if winner and winner.get("feature_snapshot", {}).get("data_version") == profile.get("data_version"):
            return _serialize(winner)
        raise
    prediction["_id"] = result.inserted_id
    return _serialize(prediction)


@router.get("/current", dependencies=[predict_permission, student_only])
async def current_prediction(
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    prediction = await db["career_predictions"].find_one(
        {"student_id": user["id"], "is_current": True}, sort=[("created_at", -1)]
    )
    if prediction is None:
        raise NotFound("No career prediction is available yet.")
    return _serialize(prediction)


@router.get("/history", dependencies=[predict_permission, student_only])
async def prediction_history(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    query = {"student_id": user["id"]}
    total = await db["career_predictions"].count_documents(query)
    cursor = db["career_predictions"].find(query).sort("created_at", -1).skip((page - 1) * page_size).limit(page_size)
    return {"items": [_serialize(item) async for item in cursor], "total": total, "page": page, "page_size": page_size}


async def _profile_for_ai(db: AsyncIOMotorDatabase, profile: dict) -> dict:
    result = _serialize(profile)
    course_codes = [item.get("course_code") for item in profile.get("completed_courses", [])]
    courses = await db["courses"].find({"code": {"$in": [code for code in course_codes if code]}}).to_list(length=500)
    course_domain_map = {}
    for course in courses:
        slug = course.get("code")
        domains = course.get("domain_ids", [])
        if slug and domains:
            course_domain_map[slug] = str(domains[0])
    domain_ids = {str(domain_id) for item in profile.get("interest_tags", []) if (domain_id := item.get("domain_id"))}
    domain_ids.update(course_domain_map.values())
    domains = await db["domains"].find({"_id": {"$in": [_object_id(value) for value in domain_ids]}}).to_list(length=500) if domain_ids else []
    domain_lookup = {str(item["_id"]): item["slug"] for item in domains}
    result["course_domain_map"] = {
        course_code: domain_lookup.get(domain_id, "") for course_code, domain_id in course_domain_map.items()
    }
    result["domain_id_to_slug"] = domain_lookup

    skill_ids = {
        str(skill_id)
        for course in profile.get("completed_courses", [])
        for skill_id in course.get("skill_ids", [])
    }
    skill_ids.update(
        str(item.get("skill_id"))
        for item in profile.get("verified_skills", [])
        if item.get("skill_id")
    )
    skill_docs = await db["skills"].find({"_id": {"$in": [_object_id(value) for value in skill_ids]}}).to_list(length=1000) if skill_ids else []
    result["skill_id_to_slug"] = {str(item["_id"]): item["slug"] for item in skill_docs}
    result["verified_skills"] = [
        item | {"slug": result["skill_id_to_slug"].get(str(item.get("skill_id")), "")}
        for item in profile.get("verified_skills", [])
    ]
    return result


def _object_id(value: str) -> ObjectId:
    try:
        return ObjectId(value)
    except Exception:
        return ObjectId("000000000000000000000000")