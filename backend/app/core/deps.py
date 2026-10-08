"""
NexCareer — FastAPI dependencies (Section 3).

Provides ``get_db``, ``get_redis``, ``get_current_user``, ``get_ai_client``.
These are used as ``Depends(...)`` on routes.
"""
from __future__ import annotations

from typing import TYPE_CHECKING, Any

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.errors import Unauthorized
from app.core.security import decode_token

if TYPE_CHECKING:
    import redis.asyncio as aioredis
    from motor.motor_asyncio import AsyncIOMotorDatabase

_bearer_scheme = HTTPBearer(auto_error=False)


async def get_db(request: Request) -> AsyncIOMotorDatabase:
    """Return the Motor database instance attached at startup."""
    return request.app.state.db


async def get_redis(request: Request) -> aioredis.Redis | None:
    """Return the async Redis client, or None in local development mode."""
    return getattr(request.app.state, "redis", None)


async def get_current_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
) -> dict[str, Any]:
    """Decode access token, fetch user from DB, attach to request.state."""
    if credentials is None:
        raise Unauthorized("Missing Authorization header.")

    payload = decode_token(credentials.credentials, expected_type="access")
    user_id = payload.get("sub")
    if not user_id:
        raise Unauthorized("Token missing subject.")

    user = await db["users"].find_one({"_id": _to_oid(user_id), "is_active": True})
    if user is None:
        raise Unauthorized("User not found or deactivated.")

    # Normalise _id to string for downstream use
    user["id"] = str(user["_id"])
    request.state.current_user = user
    return user


async def get_current_user_optional(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
) -> dict[str, Any] | None:
    """Like get_current_user but returns None instead of raising."""
    if credentials is None:
        return None
    try:
        return await get_current_user(request, credentials, db)
    except Unauthorized:
        return None


async def get_ai_client(request: Request):  # noqa: ANN201
    """Return the AI engine HTTP client from app state."""
    return getattr(request.app.state, "ai_client", None)


# ── Helpers ──────────────────────────────────────────────────────────────────


def _to_oid(oid_str: str):  # noqa: ANN201
    from bson import ObjectId

    try:
        return ObjectId(oid_str)
    except Exception:
        raise Unauthorized("Invalid user identifier.") from None
