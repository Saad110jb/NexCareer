from __future__ import annotations

from typing import TYPE_CHECKING, Literal

from pydantic import BaseModel, ConfigDict, Field

if TYPE_CHECKING:
    from datetime import datetime


class StudentProfileDocument(BaseModel):
    model_config = ConfigDict(extra="ignore", populate_by_name=True)

    id: str | None = Field(default=None, alias="_id")
    user_id: str
    cgpa: float | None = None
    current_semester: int | None = None
    completed_courses: list[dict] = Field(default_factory=list)
    transcript_file_id: str | None = None
    interests_text: str = ""
    interest_tags: list[dict] = Field(default_factory=list)
    career_goals_text: str = ""
    verified_skills: list[dict] = Field(default_factory=list)
    self_reported_skills: list[str] = Field(default_factory=list)
    profile_completeness: int = 0
    data_version: int = 1
    created_at: datetime
    updated_at: datetime


class CareerPredictionDocument(BaseModel):
    model_config = ConfigDict(extra="ignore", populate_by_name=True)

    id: str | None = Field(default=None, alias="_id")
    student_id: str
    model_version: str
    feature_snapshot: dict
    top_paths: list[dict]
    trigger: Literal["profile_update", "assessment", "manual", "retrain"]
    is_current: bool = True
    created_at: datetime
