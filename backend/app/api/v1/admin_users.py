from __future__ import annotations

from datetime import UTC, datetime

from bson import ObjectId
from fastapi import APIRouter, Depends, Query, status
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.core.deps import get_current_user, get_db
from app.core.errors import Conflict, Forbidden, NotFound
from app.core.rbac import Permission, require_perm
from app.schemas.access import CounselorAssignmentRequest

router = APIRouter(prefix="/admin", tags=["admin-users"])
manage_access = require_perm(Permission.ACCESS_MANAGE)


@router.get("/counselors", dependencies=[manage_access])
async def list_counselors(db: AsyncIOMotorDatabase = Depends(get_db)):
    """List active counselors for assignment."""
    cursor = db["users"].find({"role": "counselor", "is_active": True}).sort("full_name", 1)
    items = []
    async for doc in cursor:
        items.append({
            "id": str(doc["_id"]),
            "full_name": doc.get("full_name", ""),
            "email": doc.get("email", ""),
            "department": doc.get("department", "Computer Science"),
        })
    return {"items": items}


@router.post("/counselor-assignments", status_code=status.HTTP_201_CREATED, dependencies=[manage_access])
async def create_assignment(
    payload: CounselorAssignmentRequest,
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    is_head = user.get("role") == "super_admin" or user.get("is_head_admin") is True
    if not is_head:
        raise Forbidden("Only Head Admin or Super Admin can assign counselors.")

    try:
        counselor_id = ObjectId(payload.counselor_id)
    except Exception as exc:
        raise NotFound("Counselor not found.") from exc
    counselor = await db["users"].find_one({"_id": counselor_id, "role": "counselor", "is_active": True})
    if counselor is None:
        raise NotFound("Active counselor not found.")
    target_field = {"student": "student_id", "batch": "batch", "department": "department"}[payload.scope]
    target = getattr(payload, target_field)
    if payload.scope == "student":
        try:
            student_oid = ObjectId(target)
        except Exception as exc:
            raise NotFound("Student not found.") from exc
        student = await db["users"].find_one({"_id": student_oid, "role": "student", "is_active": True})
        if student is None:
            raise NotFound("Active student not found.")
    query = {"counselor_id": str(counselor_id), "scope": payload.scope, target_field: target, "active": True}
    if await db["counselor_assignments"].find_one(query):
        raise Conflict("This active assignment already exists.")
    document = payload.model_dump() | {
        "counselor_id": str(counselor_id),
        "counselor_name": counselor.get("full_name", counselor.get("email", "")),
        "counselor_email": counselor.get("email", ""),
        "created_by": user["id"],
        "created_by_name": user.get("full_name", "Administrator"),
        "created_at": datetime.now(UTC),
        "active": True,
    }
    result = await db["counselor_assignments"].insert_one(document)
    document["id"] = str(result.inserted_id)
    document.pop("_id", None)
    return document


@router.get("/counselor-assignments", dependencies=[manage_access])
async def list_assignments(
    counselor_id: str | None = None,
    active: bool | None = True,
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    query = {}
    if counselor_id:
        query["counselor_id"] = counselor_id
    if active is not None:
        query["active"] = active
    collection = db["counselor_assignments"]
    total = await collection.count_documents(query)
    cursor = collection.find(query).sort("created_at", -1).skip((page - 1) * page_size).limit(page_size)
    items = []
    async for item in cursor:
        item["id"] = str(item.pop("_id"))
        items.append(item)
    return {"items": items, "total": total, "page": page, "page_size": page_size}


@router.delete("/counselor-assignments/{assignment_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[manage_access])
async def deactivate_assignment(
    assignment_id: str,
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    is_head = user.get("role") == "super_admin" or user.get("is_head_admin") is True
    if not is_head:
        raise Forbidden("Only Head Admin or Super Admin can deactivate counselor assignments.")

    try:
        oid = ObjectId(assignment_id)
    except Exception as exc:
        raise NotFound("Assignment not found.") from exc
    result = await db["counselor_assignments"].update_one(
        {"_id": oid, "active": True}, {"$set": {"active": False, "updated_at": datetime.now(UTC)}}
    )
    if result.matched_count == 0:
        raise NotFound("Active assignment not found.")