from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field


class GapRunRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    career_id: str = Field(min_length=1, max_length=128)


class RecommendationGenerateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    gap_report_id: str = Field(min_length=1, max_length=64)


class ExternalCourseQuery(BaseModel):
    model_config = ConfigDict(extra="forbid")
    skill_ids: list[str] = Field(default_factory=list, max_length=30)
    career_id: str | None = Field(default=None, max_length=128)
