from __future__ import annotations

from enum import StrEnum

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class SkillCategory(StrEnum):
    TECHNICAL = "technical"
    SOFT = "soft"
    TOOL = "tool"


class CourseStatus(StrEnum):
    OFFERED = "offered"
    SEATS_FULL = "seats_full"
    NOT_OFFERED = "not_offered"


class StrictRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class DomainCreate(StrictRequest):
    name: str = Field(min_length=2, max_length=100)
    slug: str = Field(min_length=2, max_length=100, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    description: str = Field(default="", max_length=2000)
    tags: list[str] = Field(default_factory=list, max_length=100)
    is_active: bool = True


class TagCreate(StrictRequest):
    name: str = Field(min_length=1, max_length=100)
    slug: str = Field(min_length=1, max_length=100, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    domain_id: str
    aliases: list[str] = Field(default_factory=list, max_length=100)
    is_active: bool = True


class SkillCreate(StrictRequest):
    name: str = Field(min_length=1, max_length=100)
    slug: str = Field(min_length=1, max_length=100, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    aliases: list[str] = Field(default_factory=list, max_length=100)
    domain_id: str
    category: SkillCategory
    is_active: bool = True


class CareerSkillRequirement(StrictRequest):
    skill_id: str
    importance: float = Field(gt=0, le=1)
    min_level: int = Field(ge=0, le=100)


class SalaryRange(StrictRequest):
    min: int = Field(ge=0)
    median: int = Field(ge=0)
    max: int = Field(ge=0)


class CareerCreate(StrictRequest):
    title: str = Field(min_length=2, max_length=120)
    slug: str = Field(min_length=2, max_length=120, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    description: str = Field(default="", max_length=4000)
    required_skills: list[CareerSkillRequirement] = Field(default_factory=list)
    avg_salary_pkr: SalaryRange | None = None
    market_demand_index: float = Field(default=0, ge=0)
    related_career_ids: list[str] = Field(default_factory=list)


class CourseCreate(StrictRequest):
    code: str = Field(min_length=2, max_length=32)
    title: str = Field(min_length=2, max_length=200)
    credit_hours: int = Field(default=3, ge=1, le=6)
    department: str = Field(default="Computer Science", max_length=120)
    description: str = Field(default="", max_length=10000)
    status: CourseStatus = CourseStatus.OFFERED
    seats_total: int = Field(default=0, ge=0)
    seats_taken: int = Field(default=0, ge=0)
    semester_offered: list[int] = Field(default_factory=list, max_length=8)
    prerequisites: list[str] = Field(default_factory=list, max_length=30)
    domain_ids: list[str] = Field(default_factory=list, max_length=30)
    domain_id: str | None = None
    skill_ids: list[str] = Field(default_factory=list, max_length=200)
    syllabus_id: str | None = None
    embedding_id: str | None = None

    @model_validator(mode="after")
    def populate_domain_ids(self):
        if self.domain_id and self.domain_id not in self.domain_ids:
            self.domain_ids.append(self.domain_id)
        return self

    @field_validator("code")
    @classmethod
    def normalize_code(cls, value: str) -> str:
        return value.upper().strip()


class BulkCourseRequest(StrictRequest):
    dry_run: bool = True


class AvailabilityUpdate(StrictRequest):
    status: CourseStatus
    seats_total: int = Field(ge=0)
    seats_taken: int = Field(ge=0)
    semester_offered: list[int] | None = None
    department: str | None = None


class SyllabusKeywords(StrictRequest):
    manual_keywords: list[str] = Field(max_length=100)
