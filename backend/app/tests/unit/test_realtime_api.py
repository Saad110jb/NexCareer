from __future__ import annotations

import asyncio
from datetime import UTC, date, datetime, time
from zoneinfo import ZoneInfo

import pytest
from bson import ObjectId
from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient
from starlette.websockets import WebSocketDisconnect

from app.core.deps import get_current_user, get_db, get_redis
from app.core.events import EventBus
from app.main import app
from app.services.realtime_service import create_ics, meeting_slots


def test_ws_ticket_is_single_use_and_opens_authenticated_socket():
    database = AsyncMongoMockClient()["ws_ticket"]

    async def fake_db():
        return database

    async def fake_user():
        return {"id": "student-1", "role": "student"}

    async def fake_redis():
        return None

    app.dependency_overrides.update({
        get_db: fake_db,
        get_current_user: fake_user,
        get_redis: fake_redis,
    })
    try:
        client = TestClient(app)
        ticket = client.post("/api/v1/ws/ticket").json()["ticket"]
        with client.websocket_connect(f"/api/v1/ws?ticket={ticket}") as websocket:
            assert websocket.receive_json()["type"] == "connected"
        with pytest.raises(WebSocketDisconnect):
            with client.websocket_connect(f"/api/v1/ws?ticket={ticket}") as websocket:
                websocket.receive_json()
    finally:
        for dependency in (get_db, get_current_user, get_redis):
            app.dependency_overrides.pop(dependency, None)


def test_event_bus_persists_once_with_dedupe_key_and_publishes_user_event():
    class FakeRedis:
        def __init__(self):
            self.keys = set()
            self.stream = []
            self.published = []

        async def set(self, key, _value, nx=False, ex=None):
            if nx and key in self.keys:
                return False
            self.keys.add(key)
            return True

        async def xadd(self, _stream, values, **_kwargs):
            self.stream.append(values)

        async def publish(self, channel, value):
            self.published.append((channel, value))

    bus = EventBus()
    redis = FakeRedis()
    bus.set_redis(redis)

    async def run():
        await bus.emit("message.sent", {"message_id": "m1", "dedupe_key": "message:m1"})
        await bus.emit("message.sent", {"message_id": "m1", "dedupe_key": "message:m1"})
        await bus.publish_user("student-1", {"type": "message", "data": {"id": "m1"}})

    asyncio.run(run())
    assert len(redis.stream) == 1
    assert redis.published[0][0] == "user:student-1"


def test_meeting_slots_remove_confirmed_conflicts_and_ics_has_calendar_envelope():
    database = AsyncMongoMockClient()["meeting_slots"]
    slot_date = date(2026, 10, 5)
    zone = ZoneInfo("Asia/Karachi")

    async def seed():
        await database.counselor_availability.insert_one({
            "counselor_id": "counselor-1",
            "weekday": slot_date.weekday(),
            "start_time": "09:00",
            "end_time": "10:00",
            "slot_minutes": 30,
            "exceptions": [],
        })
        await database.meetings.insert_one({
            "counselor_id": "counselor-1",
            "status": "confirmed",
            "start_at": datetime.combine(slot_date, time(9, 30), zone).astimezone(ZoneInfo("UTC")),
            "end_at": datetime.combine(slot_date, time(10, 0), zone).astimezone(ZoneInfo("UTC")),
        })

    asyncio.run(seed())

    async def slots():
        return await meeting_slots(database, "counselor-1", slot_date)

    available = asyncio.run(slots())
    assert len(available) == 1
    assert datetime.fromisoformat(available[0]["start_at"]).astimezone(zone).time() == time(9, 0)

    calendar = create_ics({
        "_id": "meeting-1",
        "start_at": available[0]["start_at"],
        "end_at": available[0]["end_at"],
        "agenda": "Career review",
        "location_or_link": "Room A",
    }, "Career meeting", "counselor@example.edu")
    assert calendar.startswith(b"BEGIN:VCALENDAR\r\n")
    assert b"SUMMARY:Career meeting\r\n" in calendar
    assert calendar.endswith(b"END:VCALENDAR\r\n")


def test_notifications_are_user_scoped_and_messages_are_escaped_and_assignment_checked():
    database = AsyncMongoMockClient()["realtime_messages"]
    student_id, counselor_id, conversation_id = ObjectId(), ObjectId(), ObjectId()

    async def seed():
        await database.users.insert_many([
            {"_id": student_id, "role": "student", "is_active": True},
            {"_id": counselor_id, "role": "counselor", "is_active": True},
        ])
        await database.counselor_assignments.insert_one({
            "counselor_id": str(counselor_id),
            "scope": "student",
            "student_id": str(student_id),
            "active": True,
        })
        await database.conversations.insert_one({
            "_id": conversation_id,
            "participant_ids": [str(student_id), str(counselor_id)],
            "unread_counts": {str(student_id): 0, str(counselor_id): 0},
        })
        await database.notifications.insert_many([
            {"user_id": str(student_id), "title": "Mine", "body": "Personal", "created_at": datetime.now(UTC), "read_at": None},
            {"user_id": "another-student", "title": "Not mine", "body": "Private", "created_at": datetime.now(UTC), "read_at": None},
        ])

    asyncio.run(seed())

    async def fake_db():
        return database

    async def fake_user():
        return {"id": str(student_id), "role": "student"}

    app.dependency_overrides.update({get_db: fake_db, get_current_user: fake_user})
    try:
        client = TestClient(app)
        notifications = client.get("/api/v1/notifications?unread=true")
        assert [item["title"] for item in notifications.json()["items"]] == ["Mine"]
        sent = client.post(
            f"/api/v1/conversations/{conversation_id}/messages",
            json={"body": "<script>alert(1)</script>"},
        )
        assert sent.status_code == 200, sent.text
        assert sent.json()["body"] == "&lt;script&gt;alert(1)&lt;/script&gt;"

        async def other_student():
            return {"id": "other-student", "role": "student"}

        app.dependency_overrides[get_current_user] = other_student
        denied = client.get("/api/v1/conversations/" + str(conversation_id) + "/messages")
        assert denied.status_code == 404
    finally:
        app.dependency_overrides.pop(get_db, None)
        app.dependency_overrides.pop(get_current_user, None)
