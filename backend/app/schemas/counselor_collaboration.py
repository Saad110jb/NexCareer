from __future__ import annotations

from typing import Any, Optional
from pydantic import BaseModel, Field


class ActionItemModel(BaseModel):
    id: str
    task: str
    priority: str = "medium"
    completed: bool = False


class CounselorNoteCreateRequest(BaseModel):
    student_id: str
    content: str = Field(min_length=1, max_length=5000)
    visibility: str = Field(default="counselor_only")  # "counselor_only" | "shared_with_student"
    tags: list[str] = Field(default_factory=list)
    action_items: list[ActionItemModel] = Field(default_factory=list)


class CounselorNoteUpdateRequest(BaseModel):
    content: Optional[str] = None
    visibility: Optional[str] = None
    tags: Optional[list[str]] = None
    action_items: Optional[list[ActionItemModel]] = None


class ActionItemToggleRequest(BaseModel):
    note_id: str
    action_item_id: str
    completed: bool


class MeetingCreateRequest(BaseModel):
    student_id: str
    title: str = Field(min_length=3, max_length=200)
    scheduled_at: str  # ISO string or YYYY-MM-DDTHH:MM
    duration_min: int = Field(default=30, ge=15, le=120)
    meeting_type: str = Field(default="in_person")  # "in_person" | "virtual"
    location_or_url: str = Field(default="Counselor Office", max_length=300)
    agenda: str = Field(default="", max_length=1000)


class MeetingStatusUpdateRequest(BaseModel):
    status: str = Field(...)  # "scheduled" | "completed" | "cancelled"
    outcome_summary: Optional[str] = None


class StudentMeetingRequest(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    preferred_date: str
    preferred_time: str
    meeting_type: str = "in_person"
    agenda: str = Field(default="", max_length=1000)
