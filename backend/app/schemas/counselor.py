from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class CounselorNoteCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    body: str = Field(min_length=1, max_length=5000)
    visibility: Literal["counselor_only", "shared"] = "counselor_only"
    tags: list[str] = Field(default_factory=list, max_length=20)


class CounselorOverrideCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    recommendation_id: str = Field(min_length=1, max_length=64)
    action: Literal["approve", "modify", "add", "reject"]
    item_ref: str = Field(min_length=1, max_length=128)
    payload: dict[str, Any] = Field(default_factory=dict)
    note: str = Field(min_length=1, max_length=1000)


class CounselorFlagCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    type: Literal[
        "low_performance", "high_skill_gap", "misaligned_elective", "no_assessment", "stale_profile"
    ]
    severity: Literal["low", "med", "high"] = "med"
    details: dict[str, Any] = Field(default_factory=dict)


class CounselorReportCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    type: Literal["student_progress", "risk_analysis", "batch_analytics"]
    student_id: str | None = None
    batch: str | None = Field(default=None, max_length=64)
    format: Literal["pdf", "csv"] = "csv"
