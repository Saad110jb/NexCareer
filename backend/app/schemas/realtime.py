from __future__ import annotations

from datetime import datetime, timedelta
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class MeetingCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    student_id: str = Field(min_length=1, max_length=64)
    counselor_id: str = Field(min_length=1, max_length=64)
    title: str = Field(min_length=2, max_length=160)
    agenda: str = Field(default="", max_length=2000)
    start_at: datetime
    end_at: datetime
    mode: Literal["in_person", "online"] = "online"
    location_or_link: str = Field(default="", max_length=500)

    @model_validator(mode="after")
    def validate_window(self):
        if self.start_at >= self.end_at:
            raise ValueError("Meeting end_at must be after start_at.")
        if self.end_at - self.start_at > timedelta(hours=3):
            raise ValueError("Meeting duration cannot exceed three hours.")
        return self


class MeetingStatusAction(BaseModel):
    model_config = ConfigDict(extra="forbid")
    note: str = Field(default="", max_length=1000)


class AvailabilitySlot(BaseModel):
    model_config = ConfigDict(extra="forbid")
    weekday: int = Field(ge=0, le=6)
    start_time: str = Field(pattern=r"^\d{2}:\d{2}$")
    end_time: str = Field(pattern=r"^\d{2}:\d{2}$")
    slot_minutes: int = Field(ge=15, le=180)
    exceptions: list[str] = Field(default_factory=list, max_length=100)
