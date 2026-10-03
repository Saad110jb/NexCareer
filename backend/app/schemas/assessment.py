from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class AssessmentStartRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    skill_id: str = Field(min_length=1, max_length=64)
    type: Literal["mcq", "coding"] = "mcq"


class AssessmentAnswerRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    question_id: str = Field(min_length=1, max_length=64)
    answer: Any
    tab_switch_count: int = Field(default=0, ge=0, le=1000)


class AssessmentSubmitRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    answers: list[AssessmentAnswerRequest] = Field(default_factory=list, max_length=50)


class QuestionCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    skill_id: str = Field(min_length=1, max_length=64)
    type: Literal["mcq", "coding"]
    difficulty: int = Field(ge=1, le=5)
    stem: str = Field(min_length=10, max_length=2000)
    options: list[str] = Field(default_factory=list, max_length=8)
    correct_index: int | None = Field(default=None, ge=0, le=7)
    explanation: str = Field(default="", max_length=2000)
    topic: str = Field(default="general", max_length=100)
    coding: dict[str, Any] = Field(default_factory=dict)

    @model_validator(mode="after")
    def validate_question_type(self):
        if self.type == "mcq":
            if (
                len(self.options) < 2
                or self.correct_index is None
                or self.correct_index >= len(self.options)
            ):
                raise ValueError("MCQ requires options and a valid correct_index.")
        elif not self.coding:
            raise ValueError("Coding questions require coding metadata and tests.")
        return self
