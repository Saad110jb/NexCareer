from __future__ import annotations

import re
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator


class AuthorizedUserRequest(BaseModel):
    email: str
    role: Literal["student", "counselor", "admin"] = "student"
    batch: str | None = Field(default=None, max_length=64)
    department: str | None = Field(default=None, max_length=120)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        email = value.strip().lower()
        if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
            raise ValueError("A valid email address is required.")
        return email


class AuthorizedUserUpdate(BaseModel):
    role: Literal["student", "counselor", "admin"] | None = None
    batch: str | None = Field(default=None, max_length=64)
    department: str | None = Field(default=None, max_length=120)
    status: Literal["authorized", "revoked"] | None = None
    password: str | None = Field(default=None, min_length=4, max_length=128)



class CreateHeadAdminRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: str
    password: str | None = Field(default=None, min_length=8, max_length=128)
    department: str | None = Field(default="Computer Science", max_length=120)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        email = value.strip().lower()
        if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
            raise ValueError("A valid email address is required.")
        return email


class SignupDecision(BaseModel):
    reason: str | None = Field(default=None, max_length=500)


class DomainCreateRequest(BaseModel):
    domain: str = Field(min_length=3, max_length=120)
    role_scope: Literal["all", "student", "counselor", "admin"] = "all"

    @field_validator("domain")
    @classmethod
    def normalize_domain(cls, value: str) -> str:
        val = value.strip().lower()
        if val.startswith("@"):
            val = val[1:]
        if not val or "." not in val:
            raise ValueError("A valid domain name is required (e.g. cfd.nu.edu.pk).")
        return val


class CounselorAssignmentRequest(BaseModel):
    counselor_id: str
    scope: Literal["student", "batch", "department"] = "batch"
    student_id: str | None = None
    batch: str | None = Field(default=None, max_length=64)
    department: str | None = Field(default=None, max_length=120)

    @model_validator(mode="after")
    def validate_scope_target(self):
        if self.scope == "student" and not self.student_id:
            raise ValueError("student scope requires student_id")
        if self.scope == "batch" and not self.batch:
            raise ValueError("batch scope requires batch")
        if self.scope == "department" and not self.department:
            raise ValueError("department scope requires department")
        return self

