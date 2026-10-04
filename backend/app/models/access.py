from __future__ import annotations

from typing import TYPE_CHECKING, Literal

from pydantic import BaseModel, ConfigDict, Field

if TYPE_CHECKING:
    from datetime import datetime


class AuthorizedUserRecord(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: str
    role: Literal["student", "counselor"]
    batch: str | None = None
    department: str | None = None
    status: Literal["authorized", "pending", "registered", "revoked"]
    invited_by: str | None = None
    registered_user_id: str | None = None
    created_at: datetime


class SignupRequestRecord(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: str
    full_name: str
    roll_no: str
    requested_role: Literal["student", "counselor"]
    status: Literal["pending", "approved", "rejected"]
    reviewed_by: str | None = None
    reason: str | None = None
    created_at: datetime


class CounselorAssignmentRecord(BaseModel):
    model_config = ConfigDict(extra="forbid")

    counselor_id: str
    scope: Literal["student", "batch", "department"]
    student_id: str | None = None
    batch: str | None = None
    department: str | None = None
    active: bool = True
    created_at: datetime

    def validate_scope(self) -> None:
        target = {
            "student": self.student_id,
            "batch": self.batch,
            "department": self.department,
        }[self.scope]
        if not target:
            raise ValueError(f"{self.scope} scope requires its matching target field")


class UserRecord(BaseModel):
    model_config = ConfigDict(extra="ignore")

    email: str
    password_hash: str
    role: Literal["student", "counselor", "admin", "super_admin"]
    full_name: str
    roll_no: str | None = None
    department: str | None = None
    batch: str | None = None
    is_active: bool = True
    failed_attempts: int = Field(default=0, ge=0)
    locked_until: datetime | None = None
    last_login_at: datetime | None = None
    refresh_token_family: list[str] = Field(default_factory=list)
