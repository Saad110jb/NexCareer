from __future__ import annotations

import hashlib
import uuid
from datetime import UTC, datetime
from pathlib import Path

from bson import ObjectId
from fastapi import APIRouter, Depends, File, UploadFile, status
from motor.motor_asyncio import AsyncIOMotorGridFSBucket
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.core.config import settings
from app.core.deps import get_current_user, get_db
from app.core.errors import AIUnavailable, NotFound, UploadInvalid
from app.core.rbac import Permission, require_perm
from app.schemas.catalog import SyllabusKeywords
from app.workers.tasks.parse_pdf import parse_syllabus

router = APIRouter(tags=["syllabus"])
manage_syllabus = require_perm(Permission.SYLLABUS_MANAGE)
MAX_PDF_BYTES = settings.MAX_UPLOAD_MB * 1024 * 1024


def gridfs_bucket(db):
    return AsyncIOMotorGridFSBucket(db)


def _object_id(value: str, label: str) -> ObjectId:
    try:
        return ObjectId(value)
    except Exception as exc:
        raise NotFound(f"{label} not found.") from exc


import asyncio
from app.services.syllabus_service import parse_and_index


async def _execute_in_process_parse(db: AsyncIOMotorDatabase, syllabus_id: str, file_id: str, task_id: str):
    try:
        await db["tasks"].update_one({"task_id": task_id}, {"$set": {"status": "processing"}})
        result = await parse_and_index(db, syllabus_id, file_id)
        await db["tasks"].update_one(
            {"task_id": task_id},
            {"$set": {"status": "completed", "result": result, "completed_at": datetime.now(UTC)}}
        )
    except Exception as exc:
        await db["tasks"].update_one(
            {"task_id": task_id},
            {"$set": {"status": "failed", "error": str(exc)[:500]}}
        )
        await db["syllabi"].update_one(
            {"_id": ObjectId(syllabus_id)},
            {"$set": {"parse_status": "failed", "error": str(exc)[:500]}}
        )


async def _enqueue(db, syllabus_id: ObjectId, owner_id: str, file_id: str) -> str:
    task_id = str(uuid.uuid4())
    await db["tasks"].insert_one(
        {
            "task_id": task_id,
            "owner_id": owner_id,
            "type": "syllabus_parse",
            "status": "queued",
            "created_at": datetime.now(UTC),
        }
    )
    enqueued = False
    try:
        parse_syllabus.apply_async(args=[str(syllabus_id), file_id], task_id=task_id)
        enqueued = True
    except Exception:
        pass

    if not enqueued:
        asyncio.create_task(_execute_in_process_parse(db, str(syllabus_id), file_id, task_id))

    return task_id


@router.post(
    "/admin/courses/{course_id}/syllabus",
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[manage_syllabus],
)
async def upload_syllabus(
    course_id: str,
    file: UploadFile = File(...),
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    course_oid = _object_id(course_id, "Course")
    course = await db["courses"].find_one({"_id": course_oid, "deleted_at": None})
    if course is None:
        raise NotFound("Course not found.")
    content = await file.read(MAX_PDF_BYTES + 1)
    if len(content) > MAX_PDF_BYTES:
        raise UploadInvalid("Syllabus exceeds the configured upload limit.")
    if not content.startswith(b"%PDF-"):
        raise UploadInvalid("Syllabus must be a valid PDF file.")

    filename = Path(file.filename or "syllabus.pdf").name[:255]
    now = datetime.now(UTC)
    bucket = gridfs_bucket(db)
    file_id = await bucket.upload_from_stream(
        filename,
        content,
        metadata={
            "owner_id": user["id"],
            "purpose": "syllabus",
            "mime": "application/pdf",
            "size": len(content),
            "sha256": hashlib.sha256(content).hexdigest(),
            "created_at": now,
        },
    )
    syllabus = {
        "course_id": course_oid,
        "file_id": file_id,
        "raw_text": "",
        "topics": [],
        "learning_outcomes": [],
        "extracted_skill_ids": [],
        "manual_keywords": [],
        "parse_status": "queued",
        "error": None,
        "chunk_count": 0,
        "created_at": now,
        "updated_at": now,
    }
    result = await db["syllabi"].insert_one(syllabus)
    await db["courses"].update_one(
        {"_id": course_oid},
        {"$set": {"syllabus_id": str(result.inserted_id), "updated_at": now}},
    )
    task_id = await _enqueue(db, result.inserted_id, user["id"], str(file_id))
    return {"syllabus_id": str(result.inserted_id), "task_id": task_id, "parse_status": "queued"}


@router.get("/admin/syllabi/{syllabus_id}/status", dependencies=[manage_syllabus])
async def syllabus_status(syllabus_id: str, db: AsyncIOMotorDatabase = Depends(get_db)):
    syllabus = await db["syllabi"].find_one({"_id": _object_id(syllabus_id, "Syllabus")})
    if syllabus is None:
        raise NotFound("Syllabus not found.")
    return {
        "id": str(syllabus["_id"]),
        "parse_status": syllabus.get("parse_status", "queued"),
        "error": syllabus.get("error"),
        "chunk_count": syllabus.get("chunk_count", 0),
    }


@router.put("/admin/syllabi/{syllabus_id}/keywords", dependencies=[manage_syllabus])
async def update_syllabus_keywords(
    syllabus_id: str,
    payload: SyllabusKeywords,
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    keywords = [value.strip() for value in payload.manual_keywords]
    if any(not item or len(item) > 100 for item in keywords):
        raise UploadInvalid("manual_keywords must contain up to 100 non-empty strings of at most 100 characters.")
    syllabus_oid = _object_id(syllabus_id, "Syllabus")
    syllabus = await db["syllabi"].find_one({"_id": syllabus_oid})
    if syllabus is None:
        raise NotFound("Syllabus not found.")
    file_record = await db["fs.files"].find_one({"_id": syllabus["file_id"]})
    if file_record is None:
        raise NotFound("Syllabus file not found.")
    await db["syllabi"].update_one(
        {"_id": syllabus_oid},
        {"$set": {"manual_keywords": keywords, "parse_status": "queued", "updated_at": datetime.now(UTC)}},
    )
    task_id = await _enqueue(db, syllabus_oid, user["id"], str(file_record["_id"]))
    return {"syllabus_id": syllabus_id, "task_id": task_id, "parse_status": "queued"}