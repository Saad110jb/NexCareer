from __future__ import annotations

from typing import TYPE_CHECKING, Literal

from pydantic import BaseModel, ConfigDict, Field

if TYPE_CHECKING:
    from datetime import datetime


class DocumentModel(BaseModel):
    model_config = ConfigDict(extra="ignore", populate_by_name=True)

    id: str | None = Field(default=None, alias="_id")
    created_at: datetime
    updated_at: datetime


class DomainDocument(DocumentModel):
    name: str
    slug: str
    description: str = ""
    tags: list[str] = Field(default_factory=list)
    is_active: bool = True


class TagDocument(DocumentModel):
    name: str
    slug: str
    domain_id: str
    aliases: list[str] = Field(default_factory=list)
    is_active: bool = True


class SkillDocument(DocumentModel):
    name: str
    slug: str
    aliases: list[str] = Field(default_factory=list)
    domain_id: str
    category: Literal["technical", "soft", "tool"]
    embedding: list[float] | None = None
    is_active: bool = True


class CareerDocument(DocumentModel):
    title: str
    slug: str
    description: str = ""
    required_skills: list[dict] = Field(default_factory=list)
    avg_salary_pkr: dict | None = None
    market_demand_index: float = 0
    related_career_ids: list[str] = Field(default_factory=list)


class CourseDocument(DocumentModel):
    code: str
    title: str
    credit_hours: int = 3
    department: str
    description: str = ""
    status: Literal["offered", "seats_full", "not_offered"]
    seats_total: int = 0
    seats_taken: int = 0
    semester_offered: list[int] = Field(default_factory=list)
    prerequisites: list[str] = Field(default_factory=list)
    domain_ids: list[str] = Field(default_factory=list)
    skill_ids: list[str] = Field(default_factory=list)
    syllabus_id: str | None = None
    embedding_id: str | None = None
    deleted_at: datetime | None = None
