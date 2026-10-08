from __future__ import annotations

import hashlib
import secrets
from datetime import UTC, datetime, timedelta
from typing import Any

from bson import ObjectId
from pymongo.errors import DuplicateKeyError

from app.core.config import settings
from app.core.errors import AccountLocked, Conflict, Forbidden, NotFound, Unauthorized
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    verify_password,
)


def _digest(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def email_domain_allowed(email: str) -> bool:
    domain = email.rpartition("@")[2].lower()
    return domain in {item.lower() for item in settings.allowed_domains}


def public_user(user: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": str(user.get("_id", user.get("id", ""))),
        "email": user["email"],
        "role": user["role"],
        "full_name": user["full_name"],
        "department": user.get("department"),
        "batch": user.get("batch"),
        "is_head_admin": bool(user.get("is_head_admin", False)),
    }


async def register(db: Any, *, email: str, password: str, full_name: str, roll_no: str) -> dict[str, Any]:
    if not email_domain_allowed(email):
        raise Forbidden("Email domain is not authorized.")

    authorized = await db["authorized_users"].find_one(
        {"email": email, "status": "authorized"}
    )
    if authorized is None:
        now = datetime.now(UTC)
        await db["signup_requests"].update_one(
            {"email": email, "status": "pending"},
            {
                "$set": {"full_name": full_name, "roll_no": roll_no},
                "$setOnInsert": {
                    "email": email,
                    "requested_role": "student",
                    "status": "pending",
                    "created_at": now,
                },
            },
            upsert=True,
        )
        return {"status": "pending_approval"}

    user = {
        "email": email,
        "password_hash": hash_password(password),
        "role": authorized.get("role", "student"),
        "full_name": full_name,
        "roll_no": roll_no,
        "department": authorized.get("department"),
        "batch": authorized.get("batch"),
        "is_active": True,
        "failed_attempts": 0,
        "locked_until": None,
        "last_login_at": None,
        "refresh_token_family": [],
        "created_at": datetime.now(UTC),
        "updated_at": datetime.now(UTC),
    }
    try:
        result = await db["users"].insert_one(user)
    except DuplicateKeyError as exc:
        raise Conflict("An account with this email or roll number already exists.") from exc
    await db["authorized_users"].update_one(
        {"_id": authorized["_id"]},
        {
            "$set": {
                "status": "registered",
                "registered_user_id": str(result.inserted_id),
            }
        },
    )
    user["_id"] = result.inserted_id
    return {"status": "registered", "user": public_user(user)}


async def authenticate(db: Any, email: str, password: str) -> dict[str, Any]:
    clean_email = email.strip().lower()
    auth_rec = await db["authorized_users"].find_one({"email": clean_email})
    if auth_rec and auth_rec.get("status") == "revoked":
        raise Unauthorized("Account access has been revoked. Contact administrator to re-activate.")

    user = await db["users"].find_one({"email": clean_email, "is_active": True})
    if user is None:
        raise Unauthorized("Invalid email or password.")


    now = datetime.now(UTC)
    locked_until = user.get("locked_until")
    if locked_until and locked_until.replace(tzinfo=UTC) > now:
        raise AccountLocked()
    if not verify_password(password, user["password_hash"]):
        attempts = int(user.get("failed_attempts", 0)) + 1
        lock_until = (
            now + timedelta(minutes=settings.ACCOUNT_LOCK_MIN)
            if attempts >= settings.ACCOUNT_LOCK_THRESHOLD
            else None
        )
        await db["users"].update_one(
            {"_id": user["_id"]},
            {"$set": {"failed_attempts": attempts, "locked_until": lock_until}},
        )
        if lock_until:
            raise AccountLocked()
        raise Unauthorized("Invalid email or password.")

    await db["users"].update_one(
        {"_id": user["_id"]},
        {
            "$set": {
                "failed_attempts": 0,
                "locked_until": None,
                "last_login_at": now,
            }
        },
    )
    user["last_login_at"] = now
    return user


async def issue_tokens(db: Any, user: dict[str, Any]) -> tuple[str, str]:
    jti = secrets.token_urlsafe(32)
    family = secrets.token_urlsafe(24)
    user_id = str(user["_id"])
    refresh = create_refresh_token(user_id, jti=jti, family=family)
    await db["users"].update_one(
        {"_id": user["_id"]}, {"$addToSet": {"refresh_token_family": _digest(jti)}}
    )
    return create_access_token(user_id, user["role"]), refresh


async def rotate_refresh(db: Any, token: str) -> tuple[dict[str, Any], str, str]:
    payload = decode_token(token, expected_type="refresh")
    subject, old_jti = payload.get("sub"), payload.get("jti")
    if not subject or not old_jti:
        raise Unauthorized("Refresh token is incomplete.")
    try:
        user_id = ObjectId(subject)
    except Exception as exc:
        raise Unauthorized("Invalid refresh token subject.") from exc

    old_hash = _digest(old_jti)
    user = await db["users"].find_one({"_id": user_id, "is_active": True})
    if user is None:
        raise Unauthorized("Refresh token is no longer valid.")
    if old_hash not in user.get("refresh_token_family", []):
        await db["users"].update_one(
            {"_id": user_id}, {"$set": {"refresh_token_family": []}}
        )
        raise Unauthorized("Refresh token reuse detected; sessions were revoked.")

    new_jti = secrets.token_urlsafe(32)
    new_refresh = create_refresh_token(subject, jti=new_jti, family=payload.get("family"))
    updated = await db["users"].update_one(
        {"_id": user_id, "refresh_token_family": old_hash},
        {"$set": {
            "refresh_token_family": [
                *_remaining_refresh_hashes(user.get("refresh_token_family", []), old_hash),
                _digest(new_jti),
            ]
        }},
    )
    if updated.modified_count != 1:
        await db["users"].update_one(
            {"_id": user_id}, {"$set": {"refresh_token_family": []}}
        )
        raise Unauthorized("Refresh token reuse detected; sessions were revoked.")
    return user, create_access_token(subject, user["role"]), new_refresh


def _remaining_refresh_hashes(hashes: list[str], consumed_hash: str) -> list[str]:
    return [item for item in hashes if item != consumed_hash]


async def revoke_refresh(db: Any, token: str) -> None:
    try:
        payload = decode_token(token, expected_type="refresh")
        user_id = ObjectId(payload["sub"])
    except Exception:
        return
    await db["users"].update_one(
        {"_id": user_id}, {"$pull": {"refresh_token_family": _digest(payload["jti"])} }
    )


async def change_password(db: Any, user: dict[str, Any], current: str, new: str) -> None:
    stored = await db["users"].find_one({"_id": user["_id"]})
    if stored is None or not verify_password(current, stored["password_hash"]):
        raise Unauthorized("Current password is incorrect.")
    await db["users"].update_one(
        {"_id": user["_id"]},
        {
            "$set": {"password_hash": hash_password(new), "updated_at": datetime.now(UTC)},
            "$unset": {"refresh_token_family": ""},
        },
    )


async def create_password_reset(db: Any, email: str) -> str | None:
    user = await db["users"].find_one({"email": email, "is_active": True})
    if user is None:
        return None
    token = secrets.token_urlsafe(32)
    await db["password_reset_tokens"].insert_one(
        {
            "user_id": user["_id"],
            "token_hash": _digest(token),
            "expires_at": datetime.now(UTC) + timedelta(minutes=30),
            "used": False,
        }
    )
    return token


async def reset_password(db: Any, token: str, new_password: str) -> None:
    now = datetime.now(UTC)
    reset = await db["password_reset_tokens"].find_one_and_update(
        {"token_hash": _digest(token), "used": False, "expires_at": {"$gt": now}},
        {"$set": {"used": True}},
    )
    if reset is None:
        raise Unauthorized("Password reset token is invalid or expired.")
    await db["users"].update_one(
        {"_id": reset["user_id"]},
        {
            "$set": {"password_hash": hash_password(new_password), "updated_at": now},
            "$unset": {"refresh_token_family": ""},
        },
    )


async def user_by_id(db: Any, user_id: str) -> dict[str, Any]:
    try:
        oid = ObjectId(user_id)
    except Exception as exc:
        raise NotFound("User not found.") from exc
    user = await db["users"].find_one({"_id": oid, "is_active": True})
    if user is None:
        raise NotFound("User not found.")
    return user
