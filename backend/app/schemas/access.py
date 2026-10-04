from __future__ import annotations

import re
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator


class AuthorizedUserRequest(BaseModel):
    email: str
    role: Literal["student", "counselor"] = "student"
    batch: str | None = Field(default=None, max_length=64)
    department: str | None = Field(default=None, max_length=120)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        email = value.strip().lower()
        if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
            raise ValueError("A valid email address is required.")
        return email


class SignupDecision(BaseModel):
    reason: str | None = Field(default=None, max_length=500)


class CounselorAssignmentRequest(BaseModel):
    counselor_id: str
    scope: Literal["student", "batch", "department"]
    student_id: str | None = None
    batch: str | None = Field(default=None, max_length=64)
    department: str | None = Field(default=None, max_length=120)

    @model_validator(mode="after")
    def validate_scope_target(self):
        expected = {
            "student": self.student_id,
            "batch": self.batch,
            "department": self.department,
        }[self.scope]
        if not expected:
            raise ValueError(f"{self.scope} scope requires its matching target field")
        return self
