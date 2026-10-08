from __future__ import annotations

from datetime import UTC, datetime, timedelta

from bson import ObjectId
from fastapi import APIRouter, Depends, status
from motor.motor_asyncio import AsyncIOMotorDatabase  # noqa: TC002

from app.core.deps import get_current_user, get_db
from app.core.errors import Conflict, NotFound, ValidationFailed
from app.core.rbac import Permission, Role, require_perm, require_roles
from app.schemas.assessment import (
    AssessmentAnswerRequest,  # noqa: TC001
    AssessmentStartRequest,  # noqa: TC001
    AssessmentSubmitRequest,  # noqa: TC001
)
from app.services import assessment_service
from app.services.learning_path_service import serialize
from app.workers.tasks.assessments import grade_coding_assessment

router = APIRouter(prefix="/assessments", tags=["assessments"])
student_access = [require_perm(Permission.ASSESS_TAKE), require_roles(Role.STUDENT)]


@router.get("/available", dependencies=student_access)
async def available_assessments(
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    cursor = db.question_bank.aggregate(
        [
            {"$match": {"status": "approved"}},
            {"$group": {"_id": {"skill_id": "$skill_id", "type": "$type"}, "count": {"$sum": 1}}},
            {"$sort": {"_id.skill_id": 1, "_id.type": 1}},
        ]
    )
    return {"items": [item async for item in cursor]}


@router.post("/start", status_code=status.HTTP_201_CREATED, dependencies=student_access)
async def start_assessment(
    payload: AssessmentStartRequest,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    assessment = await assessment_service.start_assessment(
        db, user["id"], payload.skill_id, payload.type
    )
    result = {
        "id": str(assessment["_id"]),
        "skill_id": assessment["skill_id"],
        "type": assessment["type"],
        "started_at": assessment["started_at"],
        "expires_at": assessment["expires_at"],
        "attempt_no": assessment["attempt_no"],
        "questions": [assessment_service.public_question(item) for item in assessment["questions"]],
    }
    return serialize(result)


@router.post("/{assessment_id}/answer", dependencies=student_access)
async def save_answer(
    assessment_id: str,
    payload: AssessmentAnswerRequest,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    assessment = await _owned_assessment(db, assessment_id, user["id"])
    if assessment.get("status") != "in_progress":
        raise Conflict("Assessment is no longer accepting answers.")
    if datetime.now(UTC) > assessment_service.as_utc(assessment["expires_at"]):
        await db.assessments.update_one({"_id": assessment["_id"]}, {"$set": {"status": "expired"}})
        raise Conflict("Assessment time has expired.")
    if payload.question_id not in assessment.get("question_ids", []):
        raise ValidationFailed("Question does not belong to this assessment.")
    answers = [
        row
        for row in assessment.get("answers", [])
        if row.get("question_id") != payload.question_id
    ]
    answers.append(
        {
            "question_id": payload.question_id,
            "answer": payload.answer,
            "saved_at": datetime.now(UTC),
        }
    )
    await db.assessments.update_one(
        {"_id": assessment["_id"]},
        {
            "$set": {
                "answers": answers,
                "tab_switch_count": max(
                    int(assessment.get("tab_switch_count", 0)), payload.tab_switch_count
                ),
            }
        },
    )
    return {"saved": True, "saved_at": datetime.now(UTC).isoformat()}


@router.post("/{assessment_id}/submit", dependencies=student_access)
async def submit_assessment(
    assessment_id: str,
    payload: AssessmentSubmitRequest,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    assessment = await _owned_assessment(db, assessment_id, user["id"])
    if assessment.get("status") == "graded":
        return serialize(assessment)
    if assessment.get("status") != "in_progress":
        raise Conflict("Assessment cannot be submitted in its current state.")
    if datetime.now(UTC) > assessment_service.as_utc(assessment["expires_at"]) + timedelta(minutes=5):
        await db.assessments.update_one({"_id": assessment["_id"]}, {"$set": {"status": "expired"}})
        raise Conflict("Assessment time has expired.")
    answers = {row.get("question_id"): row.get("answer") for row in assessment.get("answers", [])}
    answers.update({item.question_id: item.answer for item in payload.answers})
    saved = [
        {"question_id": str(question_id), "answer": answer}
        for question_id, answer in answers.items()
    ]
    updated = await db.assessments.update_one(
        {"_id": assessment["_id"], "status": "in_progress"},
        {
            "$set": {
                "answers": saved,
                "status": "submitted",
                "submitted_at": datetime.now(UTC),
            }
        },
    )
    if not updated.matched_count:
        latest = await db.assessments.find_one({"_id": assessment["_id"]})
        if latest and latest.get("status") == "graded":
            return serialize(latest)
        raise Conflict("Assessment submission has already been accepted.")
    if assessment.get("type") == "coding":
        try:
            grade_coding_assessment.apply_async(args=[str(assessment["_id"])])
        except Exception:
            pass
        score, per_question = assessment_service.grade_coding(assessment["questions"], saved)
        result = await assessment_service.persist_grade(db, assessment, score, per_question)
        return {"id": assessment_id, **result}
    score, per_question = assessment_service.grade_mcq(assessment["questions"], saved)
    result = await assessment_service.persist_grade(db, assessment, score, per_question)
    return {"id": assessment_id, **result}


@router.get("/{assessment_id}/result", dependencies=student_access)
async def assessment_result(
    assessment_id: str,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    assessment = await _owned_assessment(db, assessment_id, user["id"])
    if assessment.get("status") != "graded":
        return {"id": assessment_id, "status": assessment.get("status")}
    if not assessment.get("threshold_met"):
        await db.assessments.update_one(
            {"_id": assessment["_id"]}, {"$set": {"feedback_viewed": True}}
        )
    return serialize(assessment)


@router.get("/history", dependencies=student_access)
async def assessment_history(
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    rows = [
        item
        async for item in db.assessments.find({"student_id": user["id"]})
        .sort("started_at", -1)
        .limit(100)
    ]
    return {
        "items": [
            serialize({key: value for key, value in item.items() if key != "questions"})
            for item in rows
        ]
    }


async def _owned_assessment(db: AsyncIOMotorDatabase, assessment_id: str, student_id: str):
    try:
        query = {"_id": ObjectId(assessment_id), "student_id": student_id}
    except Exception as exc:
        raise NotFound("Assessment not found.") from exc
    assessment = await db.assessments.find_one(query)
    if assessment is None:
        raise NotFound("Assessment not found.")
    return assessment
