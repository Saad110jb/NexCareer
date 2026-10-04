from __future__ import annotations

import csv
import io
from datetime import UTC, datetime
from typing import TYPE_CHECKING

from bson import ObjectId
from fastapi import APIRouter, Depends, File, Query, UploadFile, status

from app.core.config import settings
from app.core.deps import get_current_user, get_db
from app.core.errors import Conflict, Forbidden, NotFound, ValidationFailed
from app.core.rbac import Permission, require_perm
from app.schemas.access import AuthorizedUserRequest, SignupDecision
from app.services.auth_service import email_domain_allowed

if TYPE_CHECKING:
    from motor.motor_asyncio import AsyncIOMotorDatabase

router = APIRouter(prefix="/access", tags=["access"])
admin_access = require_perm(Permission.ACCESS_MANAGE)


def _serialize(document: dict) -> dict:
    serialized = dict(document)
    object_id = serialized.pop("_id", None)
    if object_id is not None:
        serialized["id"] = str(object_id)
    return serialized


def _validate_domain(email: str) -> None:
    if not email_domain_allowed(email):
        raise Forbidden("Email domain is not authorized.")


@router.get("/authorized", dependencies=[admin_access])
async def list_authorized(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    collection = db["authorized_users"]
    total = await collection.count_documents({})
    cursor = collection.find({}).sort("email", 1).skip((page - 1) * page_size).limit(page_size)
    return {"items": [_serialize(row) async for row in cursor], "total": total, "page": page, "page_size": page_size}


@router.post("/authorized", status_code=status.HTTP_201_CREATED, dependencies=[admin_access])
async def add_authorized(
    payload: AuthorizedUserRequest,
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    _validate_domain(payload.email)
    if await db["authorized_users"].find_one({"email": payload.email, "status": {"$ne": "revoked"}}):
        raise Conflict("This email already has an access record.")
    document = payload.model_dump() | {
        "status": "authorized",
        "invited_by": user["id"],
        "registered_user_id": None,
        "created_at": datetime.now(UTC),
    }
    result = await db["authorized_users"].insert_one(document)
    document["_id"] = result.inserted_id
    return _serialize(document)


@router.post("/authorized/bulk", status_code=status.HTTP_200_OK, dependencies=[admin_access])
async def bulk_authorized(
    file: UploadFile = File(...),
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    if file.size is not None and file.size > settings.MAX_UPLOAD_MB * 1024 * 1024:
        raise ValidationFailed("CSV file exceeds the upload limit.")
    raw = await file.read(settings.MAX_UPLOAD_MB * 1024 * 1024 + 1)
    if len(raw) > settings.MAX_UPLOAD_MB * 1024 * 1024:
        raise ValidationFailed("CSV file exceeds the upload limit.")
    try:
        rows = csv.DictReader(io.StringIO(raw.decode("utf-8-sig")))
        if not rows.fieldnames or "email" not in rows.fieldnames:
            raise ValueError("CSV must include an email column.")
        created, rejected = [], []
        for line, row in enumerate(rows, start=2):
            try:
                payload = AuthorizedUserRequest.model_validate(row)
                _validate_domain(payload.email)
                document = payload.model_dump() | {
                    "status": "authorized",
                    "invited_by": user["id"],
                    "registered_user_id": None,
                    "created_at": datetime.now(UTC),
                }
                await db["authorized_users"].update_one(
                    {"email": payload.email}, {"$setOnInsert": document}, upsert=True
                )
                created.append(payload.email)
            except Exception as exc:
                rejected.append({"line": line, "email": row.get("email", ""), "error": str(exc)})
    except (UnicodeDecodeError, csv.Error, ValueError) as exc:
        raise ValidationFailed("CSV could not be parsed.", details={"reason": str(exc)}) from exc
    return {"created": created, "rejected": rejected}


@router.delete("/authorized/{email}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[admin_access])
async def revoke_authorized(email: str, db: AsyncIOMotorDatabase = Depends(get_db)):
    result = await db["authorized_users"].update_one(
        {"email": email.strip().lower()}, {"$set": {"status": "revoked"}}
    )
    if result.matched_count == 0:
        raise NotFound("Authorized email not found.")


@router.get("/requests", dependencies=[admin_access])
async def list_signup_requests(
    status_filter: str = Query("pending", alias="status", pattern="^(pending|approved|rejected|all)$"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    query = {} if status_filter == "all" else {"status": status_filter}
    collection = db["signup_requests"]
    total = await collection.count_documents(query)
    cursor = collection.find(query).sort("created_at", -1).skip((page - 1) * page_size).limit(page_size)
    return {"items": [_serialize(row) async for row in cursor], "total": total, "page": page, "page_size": page_size}


async def _review_request(request_id: str, decision: str, reason: str | None, user: dict, db):
    try:
        oid = ObjectId(request_id)
    except Exception as exc:
        raise NotFound("Signup request not found.") from exc
    signup = await db["signup_requests"].find_one({"_id": oid, "status": "pending"})
    if signup is None:
        raise NotFound("Pending signup request not found.")
    if decision == "approved":
        _validate_domain(signup["email"])
        await db["authorized_users"].update_one(
            {"email": signup["email"]},
            {"$set": {
                "role": signup.get("requested_role", "student"),
                "batch": signup.get("batch"),
                "department": signup.get("department"),
                "status": "authorized",
                "invited_by": user["id"],
                "created_at": datetime.now(UTC),
            }},
            upsert=True,
        )
    await db["signup_requests"].update_one(
        {"_id": oid, "status": "pending"},
        {"$set": {"status": decision, "reviewed_by": user["id"], "reason": reason}},
    )
    return {"id": request_id, "status": decision}


@router.post("/requests/{request_id}/approve", dependencies=[admin_access])
async def approve_request(
    request_id: str,
    payload: SignupDecision,
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    return await _review_request(request_id, "approved", payload.reason, user, db)


@router.post("/requests/{request_id}/reject", dependencies=[admin_access])
async def reject_request(
    request_id: str,
    payload: SignupDecision,
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    return await _review_request(request_id, "rejected", payload.reason, user, db)
