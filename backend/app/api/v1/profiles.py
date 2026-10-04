from __future__ import annotations

import hashlib
import uuid
from datetime import UTC, datetime
from pathlib import Path
from typing import TYPE_CHECKING

from bson import ObjectId
from fastapi import APIRouter, Depends, File, Request, status
from motor.motor_asyncio import AsyncIOMotorDatabase, AsyncIOMotorGridFSBucket

from app.core.config import settings
from app.core.deps import get_ai_client, get_current_user, get_db
from app.core.errors import Conflict, NotFound, UploadInvalid
from app.core.events import event_bus
from app.core.rate_limit import limiter
from app.core.rbac import Permission, Role, require_perm, require_roles
from app.services import profile_service
from app.workers.tasks.parse_pdf import parse_student_transcript

if TYPE_CHECKING:
    from app.schemas.student import (
        InterestConfirmRequest,
        InterestExtractRequest,
        ProfileUpdate,
        TranscriptConfirmRequest,
    )

router = APIRouter(tags=["student-profile"])
student_only = require_roles(Role.STUDENT)
profile_read = require_perm(Permission.PROFILE_READ_OWN)
profile_write = require_perm(Permission.PROFILE_WRITE_OWN)
MAX_TRANSCRIPT_BYTES = settings.MAX_UPLOAD_MB * 1024 * 1024


def _serialize(value):
    if isinstance(value, ObjectId):
        return str(value)
    if isinstance(value, list):
        return [_serialize(item) for item in value]
    if isinstance(value, dict):
        return {("id" if key == "_id" else key): _serialize(item) for key, item in value.items()}
    return value


def gridfs_bucket(db):
    return AsyncIOMotorGridFSBucket(db)


@router.get("/profile/me", dependencies=[profile_read, student_only])
async def read_my_profile(
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    return _serialize(await profile_service.get_profile(db, user["id"]))


@router.put("/profile/me", dependencies=[profile_write, student_only])
async def save_my_profile(
    payload: ProfileUpdate,
    user=Depends(get_current_user),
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
    user=Depends(get_current_user),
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
    user=Depends(get_current_user),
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
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
    ai_client=Depends(get_ai_client),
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
    user=Depends(get_current_user),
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


def _object_id(value: str, label: str) -> ObjectId:
    try:
        return ObjectId(value)
    except Exception as exc:
        raise NotFound(f"{label} not found.") from exc
