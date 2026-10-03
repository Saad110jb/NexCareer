from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from bson import ObjectId
from fastapi import APIRouter, Depends, Query
from motor.motor_asyncio import AsyncIOMotorDatabase  # noqa: TC002

from app.core.deps import get_current_user, get_db
from app.core.errors import NotFound, ValidationFailed
from app.core.rbac import Permission, require_perm
from app.schemas.assessment import QuestionCreate  # noqa: TC001
from app.services.learning_path_service import serialize

router = APIRouter(prefix="/admin/questions", tags=["question-bank"])
admin_access = [require_perm(Permission.CATALOG_MANAGE)]


@router.get("", dependencies=admin_access)
async def list_questions(
    status_filter: str | None = Query(default=None, alias="status"),
    skill_id: str | None = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=100),
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    query: dict[str, Any] = {}
    if status_filter:
        query["status"] = status_filter
    if skill_id:
        query["skill_id"] = _skill_id(skill_id)
    total = await db.question_bank.count_documents(query)
    cursor = (
        db.question_bank.find(query)
        .sort("created_at", -1)
        .skip((page - 1) * page_size)
        .limit(page_size)
    )
    return {
        "items": [serialize(item) async for item in cursor],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.post("", status_code=201, dependencies=admin_access)
async def create_question(
    payload: QuestionCreate,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    skill_id = _skill_id(payload.skill_id)
    if not await db.skills.find_one({"_id": skill_id, "is_active": True}):
        raise NotFound("Active skill not found.")
    question = payload.model_dump()
    question.update(
        {
            "skill_id": skill_id,
            "source": "manual",
            "status": "draft",
            "usage_count": 0,
            "correct_rate": None,
            "created_by": user["id"],
            "created_at": datetime.now(UTC),
        }
    )
    question["_id"] = (await db.question_bank.insert_one(question)).inserted_id
    return serialize(question)


@router.post("/{question_id}/approve", dependencies=admin_access)
async def approve_question(
    question_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    result = await db.question_bank.update_one(
        {"_id": _question_id(question_id), "status": "draft"},
        {"$set": {"status": "approved", "approved_at": datetime.now(UTC)}},
    )
    if result.matched_count == 0:
        raise NotFound("Draft question not found.")
    return serialize(await db.question_bank.find_one({"_id": _question_id(question_id)}))


def _question_id(value: str) -> ObjectId:
    try:
        return ObjectId(value)
    except Exception as exc:
        raise NotFound("Question not found.") from exc


def _skill_id(value: str) -> ObjectId:
    try:
        return ObjectId(value)
    except Exception as exc:
        raise ValidationFailed("Invalid skill identifier.") from exc
