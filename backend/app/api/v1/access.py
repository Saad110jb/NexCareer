from __future__ import annotations

import csv
import io
import secrets
from datetime import UTC, datetime
from typing import Any

from bson import ObjectId
from fastapi import APIRouter, Depends, File, Query, UploadFile, status
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.core.config import settings
from app.core.deps import get_current_user, get_db
from app.core.errors import Conflict, Forbidden, NotFound, ValidationFailed
from app.core.rbac import Permission, require_perm
from app.schemas.access import (
    AuthorizedUserRequest,
    AuthorizedUserUpdate,
    DomainCreateRequest,
    SignupDecision,
)
from app.services.auth_service import email_domain_allowed, hash_password

router = APIRouter(prefix="/access", tags=["access"])
admin_access = require_perm(Permission.ACCESS_MANAGE)


def _serialize(document: dict) -> dict:
    serialized = dict(document)
    object_id = serialized.pop("_id", None)
    if object_id is not None:
        serialized["id"] = str(object_id)
    return serialized


async def validate_role_domain(db: AsyncIOMotorDatabase, email: str, role: str) -> None:
    domain = email.rpartition("@")[2].lower().strip()

    # Look up custom domains configured by Head Admin / Super Admin
    custom_cursor = db["allowed_domains"].find({
        "$or": [{"role_scope": role}, {"role_scope": "all"}]
    })
    custom_domains = {doc["domain"].lower().strip() async for doc in custom_cursor}

    if role == "student":
        # Students must use @cfd.nu.edu.pk, @nu.edu.pk or an approved student domain
        allowed = {"cfd.nu.edu.pk", "nu.edu.pk"}.union(custom_domains)
        if domain not in allowed:
            raise Forbidden(f"Student email domain must be @cfd.nu.edu.pk or an approved student domain (found @{domain}).")
    elif role in ("admin", "counselor"):
        # Staff must use @nu.edu.pk or an approved institutional domain
        allowed = {"nu.edu.pk"}.union(custom_domains)
        if domain not in allowed:
            raise Forbidden(f"{role.capitalize()} email domain must be @nu.edu.pk or an approved institutional domain (found @{domain}).")
    else:
        allowed = {d.lower() for d in settings.allowed_domains}.union(custom_domains)
        if domain not in allowed:
            raise Forbidden(f"Email domain @{domain} is not authorized.")


@router.get("/domains", dependencies=[admin_access])
async def list_domains(db: AsyncIOMotorDatabase = Depends(get_db)):
    """List system allowed email domains, both defaults and custom configured."""
    defaults = [
        {"domain": "cfd.nu.edu.pk", "role_scope": "student", "is_default": True},
        {"domain": "nu.edu.pk", "role_scope": "all", "is_default": True},
    ]
    cursor = db["allowed_domains"].find({}).sort("domain", 1)
    custom = [_serialize(doc) async for doc in cursor]
    return {"defaults": defaults, "custom": custom}


@router.post("/domains", status_code=status.HTTP_201_CREATED, dependencies=[admin_access])
async def add_domain(
    payload: DomainCreateRequest,
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """Head Admin or Super Admin configures a new allowed email domain."""
    is_head = user.get("role") == "super_admin" or user.get("is_head_admin") is True
    if not is_head:
        raise Forbidden("Only Head Administrators or Super Administrators can add email domains.")

    clean_domain = payload.domain.lower().strip()
    if clean_domain in ("cfd.nu.edu.pk", "nu.edu.pk"):
        raise Conflict("Default institutional domains are already enabled.")

    existing = await db["allowed_domains"].find_one({"domain": clean_domain})
    if existing:
        raise Conflict("This domain is already registered.")

    document = {
        "domain": clean_domain,
        "role_scope": payload.role_scope,
        "created_by": user["id"],
        "created_at": datetime.now(UTC),
    }
    result = await db["allowed_domains"].insert_one(document)
    document["_id"] = result.inserted_id
    return _serialize(document)


@router.delete("/domains/{domain_key}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[admin_access])
async def remove_domain(
    domain_key: str,
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """Head Admin or Super Admin removes a custom email domain."""
    is_head = user.get("role") == "super_admin" or user.get("is_head_admin") is True
    if not is_head:
        raise Forbidden("Only Head Administrators or Super Administrators can remove email domains.")

    clean_domain = domain_key.strip().lower()
    if clean_domain.startswith("@"):
        clean_domain = clean_domain[1:]

    query: dict[str, Any] = {"domain": clean_domain}
    try:
        query = {"$or": [{"_id": ObjectId(domain_key)}, {"domain": clean_domain}]}
    except Exception:
        pass

    result = await db["allowed_domains"].delete_one(query)
    if result.deleted_count == 0:
        raise NotFound("Custom domain not found.")


@router.get("/authorized", dependencies=[admin_access])
async def list_authorized(
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    collection = db["authorized_users"]
    total = await collection.count_documents({})
    cursor = collection.find({}).sort("created_at", -1).skip((page - 1) * page_size).limit(page_size)
    return {"items": [_serialize(row) async for row in cursor], "total": total, "page": page, "page_size": page_size}


@router.post("/authorized", status_code=status.HTTP_201_CREATED, dependencies=[admin_access])
async def add_authorized(
    payload: AuthorizedUserRequest,
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    is_head = user.get("role") == "super_admin" or user.get("is_head_admin") is True

    # Only Head Admin or Super Admin can create/authorize administrators
    if payload.role == "admin" and not is_head:
        raise Forbidden("Only Head Administrators or Super Administrators can authorize university administrators.")

    # Enforce role-based email domain rules
    await validate_role_domain(db, payload.email, payload.role)

    # Password generation: students get username@123; staff get WelcomeXXXX!
    username = payload.email.split("@")[0]
    if payload.role == "student":
        temp_password = f"{username}@123"
    else:
        temp_password = f"Welcome{secrets.randbelow(9000) + 1000}!"

    hashed_pwd = hash_password(temp_password)
    now = datetime.now(UTC)

    # Automatically provision account in users collection so user can sign in immediately
    existing_user = await db["users"].find_one({"email": payload.email})
    if existing_user is None:
        user_doc = {
            "email": payload.email,
            "password_hash": hashed_pwd,
            "role": payload.role,
            "is_head_admin": False,
            "full_name": username.replace(".", " ").title(),
            "department": payload.department or ("Computer Science" if payload.role != "student" else None),
            "batch": payload.batch or (username[1:3] if username.startswith(("f", "l", "i", "k", "p")) and len(username) >= 3 and username[1:3].isdigit() else None),
            "is_active": True,
            "failed_attempts": 0,
            "locked_until": None,
            "last_login_at": None,
            "refresh_token_family": [],
            "created_at": now,
            "updated_at": now,
        }
        user_res = await db["users"].insert_one(user_doc)
        reg_user_id = str(user_res.inserted_id)
    else:
        reg_user_id = str(existing_user["_id"])
        await db["users"].update_one(
            {"_id": existing_user["_id"]},
            {"$set": {
                "password_hash": hashed_pwd,
                "role": payload.role,
                "is_active": True,
                "batch": payload.batch or existing_user.get("batch"),
                "department": payload.department or existing_user.get("department"),
                "updated_at": now,
            }}
        )

    # Upsert in authorized_users with temp_password
    document = payload.model_dump() | {
        "status": "authorized",
        "temp_password": temp_password,
        "invited_by": user["id"],
        "registered_user_id": reg_user_id,
        "created_at": now,
    }
    await db["authorized_users"].update_one(
        {"email": payload.email},
        {"$set": document},
        upsert=True,
    )
    auth_doc = await db["authorized_users"].find_one({"email": payload.email})
    return _serialize(auth_doc or document)


@router.post("/authorized/bulk", status_code=status.HTTP_200_OK, dependencies=[admin_access])
async def bulk_authorized(
    file: UploadFile = File(...),
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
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
        now = datetime.now(UTC)

        for line, row in enumerate(rows, start=2):
            try:
                payload = AuthorizedUserRequest.model_validate(row)
                is_head = user.get("role") == "super_admin" or user.get("is_head_admin") is True
                if payload.role == "admin" and not is_head:
                    raise Forbidden("Only Head Administrators or Super Administrators can authorize university administrators.")

                await validate_role_domain(db, payload.email, payload.role)

                username = payload.email.split("@")[0]
                temp_pwd = f"{username}@123" if payload.role == "student" else f"Welcome{secrets.randbelow(9000) + 1000}!"
                hashed = hash_password(temp_pwd)

                exist = await db["users"].find_one({"email": payload.email})
                if exist is None:
                    u_doc = {
                        "email": payload.email,
                        "password_hash": hashed,
                        "role": payload.role,
                        "is_head_admin": False,
                        "full_name": username.replace(".", " ").title(),
                        "department": payload.department or ("Computer Science" if payload.role != "student" else None),
                        "batch": payload.batch,
                        "is_active": True,
                        "failed_attempts": 0,
                        "locked_until": None,
                        "last_login_at": None,
                        "refresh_token_family": [],
                        "created_at": now,
                        "updated_at": now,
                    }
                    u_res = await db["users"].insert_one(u_doc)
                    r_id = str(u_res.inserted_id)
                else:
                    r_id = str(exist["_id"])
                    await db["users"].update_one(
                        {"_id": exist["_id"]},
                        {"$set": {"password_hash": hashed, "is_active": True, "role": payload.role, "updated_at": now}}
                    )

                document = payload.model_dump() | {
                    "status": "authorized",
                    "temp_password": temp_pwd,
                    "invited_by": user["id"],
                    "registered_user_id": r_id,
                    "created_at": now,
                }
                await db["authorized_users"].update_one(
                    {"email": payload.email}, {"$set": document}, upsert=True
                )
                created.append({"email": payload.email, "role": payload.role, "temp_password": temp_pwd})
            except Exception as exc:
                rejected.append({"line": line, "email": row.get("email", ""), "error": str(exc)})
    except (UnicodeDecodeError, csv.Error, ValueError) as exc:
        raise ValidationFailed("CSV could not be parsed.", details={"reason": str(exc)}) from exc

    return {"created": created, "rejected": rejected}


async def _guard_self_or_head_admin_modification(
    db: AsyncIOMotorDatabase,
    clean_email: str,
    current_user: dict[str, Any],
    *,
    action: str = "modify",
) -> None:
    """Prevent admins/head-admins from revoking or deleting their own or protected accounts."""
    actor_email = (current_user.get("email") or "").strip().lower()
    if clean_email == actor_email:
        raise Forbidden(f"You cannot {action} your own account.")

    target_user = await db["users"].find_one({"email": clean_email})
    if target_user:
        if target_user.get("role") == "super_admin":
            raise Forbidden(f"Super Admin accounts cannot be {action}d from access management.")
        if target_user.get("is_head_admin") and current_user.get("role") != "super_admin":
            raise Forbidden(f"Head Admin accounts cannot be {action}d here.")


@router.put("/authorized/{email}", dependencies=[admin_access])
async def update_authorized(
    email: str,
    payload: AuthorizedUserUpdate,
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """Edit an authorized user account (role, batch, department, status, password)."""
    is_head = user.get("role") == "super_admin" or user.get("is_head_admin") is True
    clean_email = email.strip().lower()
    auth_doc = await db["authorized_users"].find_one({"email": clean_email})
    if not auth_doc:
        raise NotFound("Authorized user not found.")

    if payload.status == "revoked":
        await _guard_self_or_head_admin_modification(db, clean_email, user, action="revoke")

    if payload.role == "admin" and not is_head:
        raise Forbidden("Only Head Admin or Super Admin can assign the administrator role.")

    update_fields: dict[str, Any] = {}
    if payload.role is not None:
        update_fields["role"] = payload.role
    if payload.batch is not None:
        update_fields["batch"] = payload.batch
    if payload.department is not None:
        update_fields["department"] = payload.department
    if payload.status is not None:
        update_fields["status"] = payload.status

    user_update: dict[str, Any] = {}
    if payload.role is not None:
        user_update["role"] = payload.role
    if payload.batch is not None:
        user_update["batch"] = payload.batch
    if payload.department is not None:
        user_update["department"] = payload.department
    if payload.status is not None:
        user_update["is_active"] = (payload.status == "authorized")
    if payload.password:
        update_fields["temp_password"] = payload.password
        user_update["password_hash"] = hash_password(payload.password)

    now = datetime.now(UTC)
    if update_fields:
        update_fields["updated_at"] = now
        await db["authorized_users"].update_one({"email": clean_email}, {"$set": update_fields})
    if user_update:
        user_update["updated_at"] = now
        await db["users"].update_one({"email": clean_email}, {"$set": user_update})

    updated_doc = await db["authorized_users"].find_one({"email": clean_email})
    return _serialize(updated_doc or {})


@router.post("/authorized/{email}/restore", dependencies=[admin_access])
async def restore_authorized(email: str, db: AsyncIOMotorDatabase = Depends(get_db)):
    """Re-activate / restore a revoked user so they can log in immediately."""
    clean_email = email.strip().lower()
    now = datetime.now(UTC)
    result = await db["authorized_users"].update_one(
        {"email": clean_email},
        {"$set": {"status": "authorized", "updated_at": now}}
    )
    if result.matched_count == 0:
        raise NotFound("Authorized email not found.")
    await db["users"].update_one(
        {"email": clean_email},
        {"$set": {"is_active": True, "updated_at": now}}
    )
    doc = await db["authorized_users"].find_one({"email": clean_email})
    return _serialize(doc or {})


@router.delete("/authorized/{email}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[admin_access])
async def revoke_authorized(
    email: str,
    permanent: bool = Query(False),
    current_user: dict[str, Any] = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """Revoke access or permanently delete an authorized account."""
    clean_email = email.strip().lower()
    await _guard_self_or_head_admin_modification(
        db, clean_email, current_user, action="delete" if permanent else "revoke"
    )
    if permanent:
        res = await db["authorized_users"].delete_one({"email": clean_email})
        await db["users"].delete_one({"email": clean_email})
        if res.deleted_count == 0:
            raise NotFound("Authorized email not found.")
        return

    result = await db["authorized_users"].update_one(
        {"email": clean_email}, {"$set": {"status": "revoked", "updated_at": datetime.now(UTC)}}
    )
    await db["users"].update_one(
        {"email": clean_email}, {"$set": {"is_active": False, "updated_at": datetime.now(UTC)}}
    )
    if result.matched_count == 0:
        raise NotFound("Authorized email not found.")


@router.delete("/authorized/{email}/permanent", status_code=status.HTTP_204_NO_CONTENT, dependencies=[admin_access])
async def delete_authorized_permanent(
    email: str,
    current_user: dict[str, Any] = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """Permanently delete an authorized user and their login account."""
    clean_email = email.strip().lower()
    await _guard_self_or_head_admin_modification(db, clean_email, current_user, action="delete")
    res = await db["authorized_users"].delete_one({"email": clean_email})
    await db["users"].delete_one({"email": clean_email})
    if res.deleted_count == 0:
        raise NotFound("Authorized email not found.")



@router.get("/requests", dependencies=[admin_access])
async def list_signup_requests(
    status_filter: str = Query("pending", alias="status", pattern="^(pending|approved|rejected|all)$"),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
    db: AsyncIOMotorDatabase = Depends(get_db),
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
        role = signup.get("requested_role", "student")
        await validate_role_domain(db, signup["email"], role)

        username = signup["email"].split("@")[0]
        temp_pwd = f"{username}@123" if role == "student" else f"Welcome{secrets.randbelow(9000) + 1000}!"
        hashed_pwd = hash_password(temp_pwd)
        now = datetime.now(UTC)

        exist = await db["users"].find_one({"email": signup["email"]})
        if exist is None:
            u_doc = {
                "email": signup["email"],
                "password_hash": hashed_pwd,
                "role": role,
                "is_head_admin": False,
                "full_name": signup.get("full_name") or username.replace(".", " ").title(),
                "department": signup.get("department"),
                "batch": signup.get("batch"),
                "is_active": True,
                "failed_attempts": 0,
                "locked_until": None,
                "last_login_at": None,
                "refresh_token_family": [],
                "created_at": now,
                "updated_at": now,
            }
            u_res = await db["users"].insert_one(u_doc)
            reg_id = str(u_res.inserted_id)
        else:
            reg_id = str(exist["_id"])
            await db["users"].update_one(
                {"_id": exist["_id"]},
                {"$set": {"password_hash": hashed_pwd, "is_active": True, "updated_at": now}}
            )

        await db["authorized_users"].update_one(
            {"email": signup["email"]},
            {"$set": {
                "role": role,
                "batch": signup.get("batch"),
                "department": signup.get("department"),
                "status": "authorized",
                "temp_password": temp_pwd,
                "invited_by": user["id"],
                "registered_user_id": reg_id,
                "created_at": now,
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
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    return await _review_request(request_id, "approved", payload.reason, user, db)


@router.post("/requests/{request_id}/reject", dependencies=[admin_access])
async def reject_request(
    request_id: str,
    payload: SignupDecision,
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    return await _review_request(request_id, "rejected", payload.reason, user, db)