from __future__ import annotations

from datetime import date, datetime, time, timedelta, timezone
from typing import Any
from zoneinfo import ZoneInfo

KARACHI = ZoneInfo("Asia/Karachi")


def _aware_utc(value: datetime | str) -> datetime:
    if isinstance(value, str):
        value = datetime.fromisoformat(value.replace("Z", "+00:00"))
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


async def meeting_slots(db: Any, counselor_id: str, slot_date: date) -> list[dict[str, str]]:
    availability = [
        item async for item in db.counselor_availability.find({
            "counselor_id": counselor_id,
            "weekday": slot_date.weekday(),
        })
    ]
    meetings = [
        item async for item in db.meetings.find({
            "counselor_id": counselor_id,
            "status": "confirmed",
            "start_at": {"$lt": datetime.combine(slot_date + timedelta(days=1), time.min, KARACHI).astimezone(timezone.utc)},
            "end_at": {"$gt": datetime.combine(slot_date, time.min, KARACHI).astimezone(timezone.utc)},
        })
    ]
    busy = [(_aware_utc(item["start_at"]), _aware_utc(item["end_at"])) for item in meetings]
    slots = []
    for rule in availability:
        if slot_date.isoformat() in rule.get("exceptions", []):
            continue
        start_time = time.fromisoformat(rule["start_time"])
        end_time = time.fromisoformat(rule["end_time"])
        current = datetime.combine(slot_date, start_time, KARACHI)
        end_limit = datetime.combine(slot_date, end_time, KARACHI)
        duration = timedelta(minutes=int(rule.get("slot_minutes", 30)))
        while current + duration <= end_limit:
            start_utc = current.astimezone(timezone.utc)
            end_utc = (current + duration).astimezone(timezone.utc)
            if not any(start_utc < busy_end and end_utc > busy_start for busy_start, busy_end in busy):
                slots.append({"start_at": start_utc.isoformat(), "end_at": end_utc.isoformat()})
            current += duration
    return slots


def create_ics(meeting: dict[str, Any], summary: str, organizer: str) -> bytes:
    start = _aware_utc(meeting["start_at"]).strftime("%Y%m%dT%H%M%SZ")
    end = _aware_utc(meeting["end_at"]).strftime("%Y%m%dT%H%M%SZ")
    now = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    description = str(meeting.get("agenda", "")).replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\n", "\\n")
    location = str(meeting.get("location_or_link", "")).replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,")
    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//NexCareer//Meeting//EN",
        "BEGIN:VEVENT",
        f"UID:{meeting['_id']}@nexcareer",
        f"DTSTAMP:{now}",
        f"DTSTART:{start}",
        f"DTEND:{end}",
        f"SUMMARY:{summary}",
        f"DESCRIPTION:{description}",
        f"LOCATION:{location}",
        f"ORGANIZER:mailto:{organizer}",
        "END:VEVENT",
        "END:VCALENDAR",
    ]
    return ("\r\n".join(lines) + "\r\n").encode("utf-8")