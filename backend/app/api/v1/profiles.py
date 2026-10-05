from __future__ import annotations

import hashlib
import uuid
from datetime import UTC, datetime
from pathlib import Path

from bson import ObjectId
from fastapi import APIRouter, Depends, File, Request, status
from motor.motor_asyncio import AsyncIOMotorDatabase, AsyncIOMotorGridFSBucket

from app.core.config import settings
from app.core.deps import get_ai_client, get_current_user, get_db
from app.core.errors import Conflict, NotFound, UploadInvalid
from app.core.events import event_bus
from app.core.rate_limit import limiter
from app.core.rbac import Permission, Role, require_perm, require_roles
from app.schemas.student import InterestConfirmRequest, InterestExtractRequest, ProfileUpdate, TranscriptConfirmRequest
from app.services import audit_service, profile_service
from app.workers.tasks.parse_pdf import parse_student_transcript

router = APIRouter(tags=["student-profile"])
student_only = require_roles(Role.STUDENT)
profile_read = require_perm(Permission.PROFILE_READ_OWN)
profile_write = require_perm(Permission.PROFILE_WRITE_OWN)
MAX_TRANSCRIPT_BYTES = settings.MAX_UPLOAD_MB * 1024 * 1024


def _serialize(value):
    if isinstance(value, ObjectId):
        return str(value)
    if isinstance(value, datetime):
        return value.isoformat()
    if isinstance(value, list):
        return [_serialize(item) for item in value]
    if isinstance(value, dict):
        return {("id" if key == "_id" else key): _serialize(item) for key, item in value.items()}
    return value


def gridfs_bucket(db):
    return AsyncIOMotorGridFSBucket(db)


@router.get("/profile/me", dependencies=[profile_read, student_only])
async def read_my_profile(
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    return _serialize(await profile_service.get_profile(db, user["id"]))


@router.put("/profile/me", dependencies=[profile_write, student_only])
async def save_my_profile(
    payload: ProfileUpdate,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    values = payload.model_dump(mode="json")
    saved = await profile_service.update_profile(db, user["id"], values)
    await event_bus.emit(
        "profile.updated",
        {"student_id": user["id"], "data_version": saved["data_version"]},
    )
    return _serialize(saved)


@router.post("/profile/me/transcript", status_code=status.HTTP_202_ACCEPTED, dependencies=[profile_write, student_only])
@limiter.limit("5/minute")
async def upload_transcript(
    request: Request,
    file: object = File(...),
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    content = await file.read(MAX_TRANSCRIPT_BYTES + 1)
    if len(content) > MAX_TRANSCRIPT_BYTES:
        raise UploadInvalid("Transcript exceeds the configured upload limit.")
    if not content.startswith(b"%PDF-"):
        raise UploadInvalid("Transcript must be a valid PDF file.")
    filename = Path(file.filename or "transcript.pdf").name[:255]
    digest = hashlib.sha256(content).hexdigest()
    file_id = await gridfs_bucket(db).upload_from_stream(
        filename,
        content,
        metadata={
            "owner_id": user["id"],
            "purpose": "transcript",
            "mime": "application/pdf",
            "size": len(content),
            "sha256": digest,
            "created_at": datetime.now(UTC),
        },
    )
    now = datetime.now(UTC)
    await db["files"].insert_one(
        {
            "_id": file_id,
            "owner_id": user["id"],
            "purpose": "transcript",
            "filename": filename,
            "mime": "application/pdf",
            "size": len(content),
            "sha256": digest,
            "created_at": now,
        }
    )
    await db["student_profiles"].update_one(
        {"user_id": user["id"]},
        {"$set": {"transcript_file_id": str(file_id), "updated_at": now}, "$inc": {"data_version": 1}},
        upsert=True,
    )
    task_id = str(uuid.uuid4())
    await db["tasks"].insert_one(
        {
            "task_id": task_id,
            "owner_id": user["id"],
            "type": "transcript_parse",
            "status": "queued",
            "file_id": str(file_id),
            "created_at": now,
        }
    )
    try:
        parse_student_transcript.apply_async(
            args=[task_id, user["id"], str(file_id)],
            task_id=task_id,
        )
    except Exception as exc:
        await db["tasks"].update_one(
            {"task_id": task_id}, {"$set": {"status": "failed", "error": "Background worker unavailable"}}
        )
        raise Conflict("Transcript processing could not be queued.") from exc
    return {"task_id": task_id, "status": "queued"}


@router.post("/profile/me/transcript/confirm", dependencies=[profile_write, student_only])
async def confirm_transcript(
    payload: TranscriptConfirmRequest,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    task = await db["tasks"].find_one(
        {"task_id": payload.task_id, "owner_id": user["id"], "type": "transcript_parse", "status": "completed"}
    )
    if task is None:
        raise Conflict("Parsed transcript task is not ready for confirmation.")
    saved = await profile_service.update_profile(
        db,
        user["id"],
        {
            "completed_courses": [item.model_dump(mode="json") for item in payload.completed_courses],
            "cgpa": payload.cgpa,
            "transcript_file_id": task.get("file_id"),
        },
    )
    await db["tasks"].update_one({"task_id": payload.task_id}, {"$set": {"confirmed_at": datetime.now(UTC)}})
    await event_bus.emit("profile.updated", {"student_id": user["id"], "data_version": saved["data_version"]})
    return _serialize(saved)


@router.post("/interests/extract", dependencies=[profile_write, student_only])
async def extract_my_interests(
    payload: InterestExtractRequest,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
    ai_client=Depends(get_ai_client),  # noqa: B008
):
    domains = await db["domains"].find({"is_active": True}).to_list(length=500)
    taxonomy = [
        {"domain_id": str(domain["_id"]), "domain": domain["name"], "tag": tag, "aliases": []}
        for domain in domains
        for tag in domain.get("tags", [])
    ]
    result = await ai_client.interests(payload.text, taxonomy)
    return result


@router.put("/interests/me", dependencies=[profile_write, student_only])
async def confirm_my_interests(
    payload: InterestConfirmRequest,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    domain_ids = {item.domain_id for item in payload.interest_tags}
    if domain_ids:
        ids = [_object_id(value, "domain") for value in domain_ids]
        if await db["domains"].count_documents({"_id": {"$in": ids}, "is_active": True}) != len(ids):
            raise NotFound("One or more selected domains do not exist.")
    values = {
        "interests_text": payload.interests_text,
        "interest_tags": [item.model_dump(mode="json") for item in payload.interest_tags],
    }
    saved = await profile_service.update_profile(db, user["id"], values)
    await event_bus.emit("interests.updated", {"student_id": user["id"], "data_version": saved["data_version"]})
    return _serialize(saved)


@router.get("/profile/me/export", dependencies=[profile_read, student_only])
async def export_my_data(
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    student_id = user["id"]
    user_doc = await db.users.find_one({"_id": _object_id(student_id, "user")})
    user_data = None
    if user_doc:
        user_data = {
            "id": str(user_doc["_id"]),
            "email": user_doc.get("email"),
            "full_name": user_doc.get("full_name"),
            "role": user_doc.get("role"),
            "batch": user_doc.get("batch"),
            "department": user_doc.get("department"),
            "created_at": user_doc.get("created_at"),
        }

    profile_doc = await db.student_profiles.find_one({"user_id": student_id})
    transcripts = [doc async for doc in db.files.find({"owner_id": student_id})]
    predictions = [doc async for doc in db.career_predictions.find({"student_id": student_id})]
    gap_reports = [doc async for doc in db.skill_gap_reports.find({"student_id": student_id})]
    recommendations = [doc async for doc in db.recommendations.find({"student_id": student_id})]
    enrollments = [doc async for doc in db.enrollments.find({"student_id": student_id})]
    assessments = [doc async for doc in db.assessments.find({"student_id": student_id})]
    notifications = [doc async for doc in db.notifications.find({"user_id": student_id})]
    meetings = [
        doc
        async for doc in db.meetings.find(
            {"$or": [{"student_id": student_id}, {"counselor_id": student_id}]}
        )
    ]

    await audit_service.log(
        db,
        actor_id=student_id,
        role=user.get("role", "student"),
        action="data.exported",
        resource_type="profile",
        resource_id=student_id,
    )

    export_payload = {
        "export_date": datetime.now(UTC),
        "user": user_data,
        "profile": profile_doc,
        "transcripts": transcripts,
        "predictions": predictions,
        "gap_reports": gap_reports,
        "electives": {
            "recommendations": recommendations,
            "enrollments": enrollments,
        },
        "assessments": assessments,
        "notifications": notifications,
        "meetings": meetings,
    }
    return _serialize(export_payload)


@router.delete("/profile/me", dependencies=[profile_write, student_only])
async def delete_my_profile(
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    student_id = user["id"]
    now = datetime.now(UTC)
    anonymized_email = f"deleted-{student_id}@nexcareer.internal"

    await db.users.update_one(
        {"_id": _object_id(student_id, "user")},
        {
            "$set": {
                "full_name": "Deleted User",
                "email": anonymized_email,
                "is_active": False,
                "anonymized_at": now,
            }
        },
    )

    await db.student_profiles.delete_many({"user_id": student_id})
    await db.career_predictions.delete_many({"student_id": student_id})
    await db.skill_gap_reports.delete_many({"student_id": student_id})
    await db.recommendations.delete_many({"student_id": student_id})
    await db.recommendation_overrides.delete_many({"student_id": student_id})
    await db.risk_flags.delete_many({"student_id": student_id})

    await audit_service.log(
        db,
        actor_id=student_id,
        role=user.get("role", "student"),
        action="profile.deleted_and_anonymized",
        resource_type="profile",
        resource_id=student_id,
    )

    await event_bus.emit(
        "profile.deleted",
        {"student_id": student_id},
    )

    return {
        "status": "deleted",
        "message": "Your profile has been anonymized and deleted.",
    }


def _object_id(value: str, label: str) -> ObjectId:
    try:
        return ObjectId(value)
    except Exception as exc:
        raise NotFound(f"{label} not found.") from exc