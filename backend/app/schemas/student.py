from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class StudentRequest(BaseModel):
    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)


class CompletedCourse(StudentRequest):
    course_code: str = Field(min_length=1, max_length=32)
    course_title: str = Field(min_length=1, max_length=200)
    grade: str = Field(min_length=1, max_length=10)
    grade_points: float = Field(default=4.0, ge=0, le=4)
    semester: int = Field(default=1, ge=1, le=8)
    credit_hours: int = Field(default=3, ge=0, le=6)
    skill_ids: list[str] = Field(default_factory=list, max_length=100)

    @field_validator("course_code")
    @classmethod
    def normalize_course_code(cls, value: str) -> str:
        return value.upper()


class InterestTag(StudentRequest):
    domain_id: str
    tag: str = Field(min_length=1, max_length=100)
    confidence: float = Field(default=0.8, ge=0, le=1)
    source: Literal["nlp", "manual"] = "manual"


class VerifiedSkill(StudentRequest):
    skill_id: str
    score: float = Field(ge=0, le=100)
    confidence: float = Field(ge=0, le=1)
    attempts: int = Field(default=0, ge=0)
    source: Literal["assessment", "course", "self"] = "self"
    last_assessed_at: Any = None


class ProfileUpdate(StudentRequest):
    cgpa: float | None = Field(default=None, ge=0, le=4)
    current_semester: int | None = Field(default=None, ge=1, le=8)
    completed_courses: list[CompletedCourse] = Field(default_factory=list, max_length=100)
    interests_text: str = Field(default="", max_length=5000)
    interest_tags: list[InterestTag] = Field(default_factory=list, max_length=100)
    career_goals_text: str = Field(default="", max_length=5000)
    verified_skills: list[VerifiedSkill] = Field(default_factory=list, max_length=500)
    self_reported_skills: list[str] = Field(default_factory=list, max_length=200)


class InterestExtractRequest(StudentRequest):
    text: str = Field(min_length=1, max_length=5000)


class InterestConfirmRequest(StudentRequest):
    interests_text: str = Field(default="", max_length=5000)
    interest_tags: list[InterestTag] = Field(max_length=100)


class TranscriptConfirmRequest(StudentRequest):
    task_id: str = Field(min_length=1, max_length=64)
    completed_courses: list[CompletedCourse] = Field(max_length=100)
    cgpa: float | None = Field(default=None, ge=0, le=4)


class PredictionRequest(StudentRequest):
    career_id: str | None = None
