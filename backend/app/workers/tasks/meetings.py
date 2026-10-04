from __future__ import annotations

import asyncio
from datetime import UTC, datetime
from typing import Any

from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorClient

from app.core.config import settings
from app.core.events import event_bus
from app.workers.celery_app import celery_app


async def _send_meeting_reminder(db: Any, meeting_id: str, hours: int) -> dict[str, str]:
    meeting = await db.meetings.find_one({"_id": ObjectId(meeting_id), "status": "confirmed"})
    if meeting is None:
        return {"status": "ignored"}
    if hours in meeting.get("reminders_sent", []):
        return {"status": "duplicate"}
    for recipient in (meeting["student_id"], meeting["counselor_id"]):
        notification = {
            "user_id": recipient,
            "type": "meeting_reminder",
            "title": f"Meeting reminder: {hours} hour(s)",
            "body": meeting.get("title", "NexCareer meeting"),
            "payload": {"meeting_id": meeting_id},
            "channel": "in_app",
            "read_at": None,
            "created_at": datetime.now(UTC),
            "dedupe_key": f"meeting:{meeting_id}:reminder:{hours}:{recipient}",
        }
        await db.notifications.update_one(
            {"user_id": recipient, "dedupe_key": notification["dedupe_key"]},
            {"$setOnInsert": notification},
            upsert=True,
        )
        await event_bus.publish_user(recipient, {"type": "meeting", "data": {"meeting_id": meeting_id, "reminder_hours": hours}})
    await db.meetings.update_one({"_id": meeting["_id"]}, {"$addToSet": {"reminders_sent": hours}})
    return {"status": "sent"}


@celery_app.task(bind=True, max_retries=3, acks_late=True)
def send_meeting_reminder(self, meeting_id: str, hours: int):
    client: Any = AsyncIOMotorClient(settings.MONGO_URI)
    try:
        return asyncio.run(_send_meeting_reminder(client[settings.MONGO_DB], meeting_id, hours))
    except Exception as exc:
        raise self.retry(exc=exc, countdown=5 * (2**self.request.retries)) from exc
    finally:
        client.close()
