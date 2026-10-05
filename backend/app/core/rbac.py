"""
NexCareer — RBAC: Role & Permission system (Section 6).

Data-driven permission matrix. ``require_roles()`` and ``require_perm()``
return FastAPI ``Depends`` callables for route-level enforcement.
"""
from __future__ import annotations

from enum import StrEnum
from typing import Any

from fastapi import Depends, Request

from app.core.deps import get_current_user
from app.core.errors import Forbidden

# ── Enums ────────────────────────────────────────────────────────────────────


class Role(StrEnum):
    STUDENT = "student"
    COUNSELOR = "counselor"
    ADMIN = "admin"
    SUPER_ADMIN = "super_admin"


class Permission(StrEnum):
    # Student
    PROFILE_READ_OWN = "profile:read_own"
    PROFILE_WRITE_OWN = "profile:write_own"
    PREDICT_RUN = "predict:run"
    GAP_RUN = "gap:run"
    REC_READ_OWN = "rec:read_own"
    ASSESS_TAKE = "assess:take"
    MARKET_READ = "market:read"
    MESSAGE_SEND = "message:send"

    # Counselor
    COUNSELOR_VIEW_ASSIGNED = "counselor:view_assigned"
    COUNSELOR_FLAG = "counselor:flag"
    COUNSELOR_OVERRIDE = "counselor:override"
    COUNSELOR_MESSAGE = "counselor:message"
    COUNSELOR_SCHEDULE = "counselor:schedule"
    COUNSELOR_REPORT = "counselor:report"
    COUNSELOR_NOTE = "counselor:note"

    # Admin
    CATALOG_MANAGE = "catalog:manage"
    SYLLABUS_MANAGE = "syllabus:manage"
    ACCESS_MANAGE = "access:manage"
    ANALYTICS_READ = "analytics:read"

    # Super Admin
    SCRAPER_MANAGE = "scraper:manage"
    MODEL_MANAGE = "model:manage"
    MODEL_MONITOR = "model:monitor"
    SYSTEM_MANAGE = "system:manage"
    AUDIT_READ = "audit:read"


# ── Permission Matrix ────────────────────────────────────────────────────────

ROLE_PERMISSIONS: dict[Role, frozenset[Permission]] = {
    Role.STUDENT: frozenset(
        {
            Permission.PROFILE_READ_OWN,
            Permission.PROFILE_WRITE_OWN,
            Permission.PREDICT_RUN,
            Permission.GAP_RUN,
            Permission.REC_READ_OWN,
            Permission.ASSESS_TAKE,
            Permission.MARKET_READ,
            Permission.MESSAGE_SEND,
        }
    ),
    Role.COUNSELOR: frozenset(
        {
            Permission.COUNSELOR_VIEW_ASSIGNED,
            Permission.COUNSELOR_FLAG,
            Permission.COUNSELOR_OVERRIDE,
            Permission.COUNSELOR_MESSAGE,
            Permission.MESSAGE_SEND,
            Permission.COUNSELOR_SCHEDULE,
            Permission.COUNSELOR_REPORT,
            Permission.COUNSELOR_NOTE,
            Permission.MARKET_READ,
            Permission.ANALYTICS_READ,
        }
    ),
    Role.ADMIN: frozenset(
        {
            Permission.CATALOG_MANAGE,
            Permission.SYLLABUS_MANAGE,
            Permission.ACCESS_MANAGE,
            Permission.ANALYTICS_READ,
        }
    ),
    Role.SUPER_ADMIN: frozenset(Permission),  # all permissions
}


def role_has_permission(role: Role, perm: Permission) -> bool:
    """Check if a role has a specific permission."""
    return perm in ROLE_PERMISSIONS.get(role, frozenset())


# ── FastAPI Dependencies ─────────────────────────────────────────────────────


def require_roles(*roles: Role):  # noqa: ANN201
    """Dependency that checks the current user has one of the allowed roles."""

    async def _check(
        request: Request,
        user: dict[str, Any] = Depends(get_current_user),  # noqa: B008
    ) -> dict[str, Any]:
        request.state.current_user = user
        user_role = user.get("role", "")
        try:
            role = Role(user_role)
        except ValueError as exc:
            raise Forbidden(f"Unknown role '{user_role}'.") from exc
        if role not in roles:
            raise Forbidden(f"Role '{user_role}' is not authorized for this resource.")
        return user

    return Depends(_check)


def require_perm(perm: Permission):  # noqa: ANN201
    """Dependency that checks the current user's role has a specific permission."""

    async def _check(
        request: Request,
        user: dict[str, Any] = Depends(get_current_user),  # noqa: B008
    ) -> dict[str, Any]:
        request.state.current_user = user
        user_role_str = user.get("role", "")
        try:
            user_role = Role(user_role_str)
        except ValueError as exc:
            raise Forbidden(f"Unknown role '{user_role_str}'.") from exc
        if not role_has_permission(user_role, perm):
            raise Forbidden(f"Permission '{perm}' is required.")
        return user

    return Depends(_check)
