from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class EmbedRequest(BaseModel):
    texts: list[str] = Field(min_length=1, max_length=128)


class InterestRequest(BaseModel):
    text: str = Field(min_length=1, max_length=20000)
    taxonomy: list[dict[str, Any]] = Field(default_factory=list)


class TranscriptRequest(BaseModel):
    text: str = Field(min_length=1, max_length=100000)


class SkillExtractRequest(BaseModel):
    text: str = Field(min_length=1, max_length=100000)
    skills: list[dict[str, Any]] = Field(default_factory=list)


class CareerPredictRequest(BaseModel):
    profile: dict[str, Any]


class GapRequest(BaseModel):
    required: list[dict[str, Any]]
    assessment_scores: dict[str, float] = Field(default_factory=dict)
    course_scores: dict[str, float] = Field(default_factory=dict)
    self_reported_skills: dict[str, float] = Field(default_factory=dict)


class RecommendationRequest(BaseModel):
    query_vector: list[float]
    candidates: list[dict[str, Any]] = Field(default_factory=list)
    required_skill_ids: list[str] = Field(default_factory=list)
    limit: int = Field(default=10, ge=1, le=100)


class ExternalRankRequest(BaseModel):
    query_vector: list[float]
    courses: list[dict[str, Any]] = Field(default_factory=list)
    limit: int = Field(default=10, ge=1, le=50)


class QuizGenerateRequest(BaseModel):
    skill_id: str
    skill_name: str
    source_chunks: list[str] = Field(default_factory=list)
    neighbor_skills: list[str] = Field(default_factory=list)
    count: int = Field(default=5, ge=1, le=20)


class ActivateModelRequest(BaseModel):
    version: str