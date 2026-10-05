from __future__ import annotations

import asyncio
import secrets
import time as time_module
from datetime import UTC, date, datetime, time, timedelta
from html import escape
from typing import Any
from zoneinfo import ZoneInfo

from bson import ObjectId
from fastapi import APIRouter, Depends, Query, WebSocket, WebSocketDisconnect
from fastapi.responses import Response
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.core.config import settings
from app.core.deps import get_current_user, get_db, get_redis
from app.core.errors import Conflict, Forbidden, NotFound, ValidationFailed
from app.core.events import event_bus
from app.core.rbac import Permission, require_perm
from app.schemas.realtime import AvailabilitySlot, MeetingCreate, MeetingStatusAction
from app.services import counselor_service
from app.services.realtime_service import create_ics, meeting_slots
from app.workers.tasks.meetings import send_meeting_reminder

router = APIRouter(tags=["realtime"])
message_permission = [require_perm(Permission.MESSAGE_SEND)]
ticket_lifetime_seconds = 60


@router.post("/ws/ticket")
async def create_ws_ticket(
    user=Depends(get_current_user),  # noqa: B008
    redis=Depends(get_redis),  # noqa: B008
):
    ticket = secrets.token_urlsafe(32)
    if redis is not None:
        await redis.set(f"ws-ticket:{ticket}", user["id"], ex=ticket_lifetime_seconds)
    else:
        local = getattr(router, "local_tickets", None)
        if local is None:
            local = {}
            router.local_tickets = local
        local[ticket] = (user["id"], time_module.monotonic() + ticket_lifetime_seconds)
    return {"ticket": ticket, "expires_in": ticket_lifetime_seconds}


@router.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    ticket = websocket.query_params.get("ticket", "")
    redis = getattr(websocket.app.state, "redis", None)
    user_id = None
    if ticket and redis is not None:
        user_id = await redis.getdel(f"ws-ticket:{ticket}")
    elif ticket:
        local = getattr(router, "local_tickets", {})
        value = local.pop(ticket, None)
        if value and value[1] >= time_module.monotonic():
            user_id = value[0]
    if not user_id:
        await websocket.close(code=4401, reason="Invalid or expired WebSocket ticket")
        return

    await websocket.accept()
    pubsub = None
    if redis is None:
        event_bus.add_local_connection(user_id, websocket)
    else:
        pubsub = redis.pubsub()
        await pubsub.subscribe(f"user:{user_id}")
    await websocket.send_json({"type": "connected", "data": {"user_id": user_id}})
    last_heartbeat = time_module.monotonic()
    try:
        while True:
            if pubsub is not None:
                message = await pubsub.get_message(ignore_subscribe_messages=True, timeout=1.0)
                if message and message.get("type") == "message":
                    await websocket.send_text(message["data"])
            try:
                incoming = await asyncio.wait_for(websocket.receive_text(), timeout=0.05)
                if incoming == "ping":
                    await websocket.send_json({"type": "pong", "data": {}})
            except TimeoutError:
                pass
            if time_module.monotonic() - last_heartbeat >= 25:
                await websocket.send_json({"type": "heartbeat", "data": {"at": datetime.now(UTC).isoformat()}})
                last_heartbeat = time_module.monotonic()
    except WebSocketDisconnect:
        pass
    finally:
        if pubsub is not None:
            await pubsub.unsubscribe(f"user:{user_id}")
            await pubsub.aclose()
        else:
            event_bus.remove_local_connection(user_id, websocket)


@router.get("/notifications")
async def list_notifications(
    unread: bool = False,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=100),
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    query: dict[str, Any] = {"user_id": user["id"]}
    if unread:
        query["read_at"] = None
    total = await db.notifications.count_documents(query)
    rows = db.notifications.find(query).sort("created_at", -1).skip((page - 1) * page_size).limit(page_size)
    return {"items": [counselor_service.serialize(item) async for item in rows], "total": total, "page": page, "page_size": page_size}


@router.post("/notifications/{notification_id}/read")
async def read_notification(
    notification_id: str,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    oid = _object_id(notification_id)
    result = await db.notifications.update_one(
        {"_id": oid, "user_id": user["id"]}, {"$set": {"read_at": datetime.now(UTC)}}
    )
    if not result.matched_count:
        raise NotFound("Notification not found.")
    return {"id": notification_id, "read": True}


@router.post("/notifications/read-all")
async def read_all_notifications(
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    result = await db.notifications.update_many(
        {"user_id": user["id"], "read_at": None}, {"$set": {"read_at": datetime.now(UTC)}}
    )
    return {"updated": result.modified_count}


@router.get("/notifications/preferences")
async def notification_preferences(user=Depends(get_current_user), db: AsyncIOMotorDatabase = Depends(get_db)):  # noqa: B008
    record = await db.users.find_one({"_id": _object_id(user["id"])}, {"notification_preferences": 1})
    return record.get("notification_preferences", {"in_app": True, "email": True}) if record else {"in_app": True, "email": True}


@router.put("/notifications/preferences")
async def update_notification_preferences(
    payload: dict[str, bool],
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    if set(payload) - {"in_app", "email", "quiet_digest"}:
        raise ValidationFailed("Unknown notification preference.")
    await db.users.update_one({"_id": _object_id(user["id"])}, {"$set": {"notification_preferences": payload}})
    return payload


@router.get("/conversations")
async def list_conversations(
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    if user.get("role") == "student":
        student = await db.users.find_one({"_id": _object_id(user["id"])}) or {}
        assignment_query = {
            "active": True,
            "$or": [
                {"scope": "student", "student_id": user["id"]},
                {"scope": "batch", "batch": student.get("batch")},
                {"scope": "department", "department": student.get("department")},
            ],
        }
        for assignment in [item async for item in db.counselor_assignments.find(assignment_query)]:
            await _ensure_conversation(db, user["id"], assignment["counselor_id"])
    elif user.get("role") == "counselor":
        for student in await counselor_service.assigned_students(db, user["id"]):
            await _ensure_conversation(db, user["id"], str(student["_id"]))
    rows = db.conversations.find({"participant_ids": user["id"]}).sort("last_message_at", -1).limit(100)
    return {"items": [counselor_service.serialize(item) async for item in rows]}


@router.get("/conversations/{conversation_id}/messages", dependencies=message_permission)
async def list_messages(
    conversation_id: str,
    before: datetime | None = None,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    conversation = await _conversation(db, conversation_id, user["id"])
    query: dict[str, Any] = {"conversation_id": str(conversation["_id"])}
    if before:
        query["created_at"] = {"$lt": before}
    rows = db.messages.find(query).sort("created_at", -1).limit(100)
    return {"items": [counselor_service.serialize(item) async for item in rows]}


@router.post("/conversations/{conversation_id}/messages", dependencies=message_permission)
async def send_message(
    conversation_id: str,
    payload: dict[str, str],
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    body = payload.get("body", "").strip()
    if not body or len(body) > 4000 or set(payload) - {"body"}:
        raise ValidationFailed("Message body must contain 1 to 4000 characters.")
    conversation = await _conversation(db, conversation_id, user["id"])
    counterpart = next(item for item in conversation["participant_ids"] if item != user["id"])
    await _assert_assigned_pair(db, user, counterpart)
    now = datetime.now(UTC)
    document = {
        "conversation_id": str(conversation["_id"]),
        "sender_id": user["id"],
        "body": escape(body),
        "attachments": [],
        "read_at": None,
        "created_at": now,
    }
    document["_id"] = (await db.messages.insert_one(document)).inserted_id
    unread = dict(conversation.get("unread_counts", {}))
    unread[counterpart] = int(unread.get(counterpart, 0)) + 1
    await db.conversations.update_one({"_id": conversation["_id"]}, {"$set": {"last_message_at": now, "unread_counts": unread}})
    message = counselor_service.serialize(document)
    event = {"type": "message", "data": message}
    await event_bus.publish_user(counterpart, event)
    await event_bus.emit("message.sent", {"conversation_id": str(conversation["_id"]), "message_id": message["id"], "recipient_id": counterpart})
    return message


@router.post("/conversations/{conversation_id}/read", dependencies=message_permission)
async def mark_conversation_read(
    conversation_id: str,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    conversation = await _conversation(db, conversation_id, user["id"])
    now = datetime.now(UTC)
    await db.messages.update_many({"conversation_id": str(conversation["_id"]), "sender_id": {"$ne": user["id"]}, "read_at": None}, {"$set": {"read_at": now}})
    await db.conversations.update_one({"_id": conversation["_id"]}, {"$set": {f"unread_counts.{user['id']}": 0}})
    return {"read_at": now.isoformat()}


@router.get("/meetings")
async def list_meetings(
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    field = "student_id" if user.get("role") == "student" else "counselor_id"
    rows = db.meetings.find({field: user["id"]}).sort("start_at", 1).limit(100)
    return {"items": [counselor_service.serialize(item) async for item in rows]}


@router.get("/counselor/availability")
async def get_my_availability(
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    if user.get("role") != "counselor":
        raise Forbidden("Counselor role is required.")
    rows = db.counselor_availability.find({"counselor_id": user["id"]}).sort("weekday", 1)
    return {"items": [counselor_service.serialize(item) async for item in rows]}


@router.put("/counselor/availability")
async def set_my_availability(
    payload: list[AvailabilitySlot],
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    if user.get("role") != "counselor":
        raise Forbidden("Counselor role is required.")
    for slot in payload:
        if time.fromisoformat(slot.start_time) >= time.fromisoformat(slot.end_time):
            raise ValidationFailed("Availability end_time must be after start_time.")
    await db.counselor_availability.delete_many({"counselor_id": user["id"]})
    documents = [slot.model_dump() | {"counselor_id": user["id"], "created_at": datetime.now(UTC)} for slot in payload]
    if documents:
        await db.counselor_availability.insert_many(documents)
    return {"items": counselor_service.serialize(documents)}


@router.get("/counselor/availability/{counselor_id}/slots")
async def list_meeting_slots(
    counselor_id: str,
    slot_date: date = Query(alias="date"),  # noqa: B008
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    if user.get("role") == "student":
        await counselor_service.assert_counselor_can_access(db, counselor_id, user["id"])
    elif user.get("id") != counselor_id:
        raise Forbidden("Counselors can view only their own availability.")
    return {"date": slot_date.isoformat(), "slots": await meeting_slots(db, counselor_id, slot_date)}


@router.post("/meetings", status_code=201)
async def create_meeting(
    payload: MeetingCreate,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    if user.get("role") == "student" and user["id"] != payload.student_id:
        raise Forbidden("Students can request only their own meetings.")
    if user.get("role") == "counselor" and user["id"] != payload.counselor_id:
        raise Forbidden("Counselors can propose only their own meetings.")
    await counselor_service.assert_counselor_can_access(db, payload.counselor_id, payload.student_id)
    start = payload.start_at.replace(tzinfo=UTC) if payload.start_at.tzinfo is None else payload.start_at.astimezone(UTC)
    end = payload.end_at.replace(tzinfo=UTC) if payload.end_at.tzinfo is None else payload.end_at.astimezone(UTC)
    slots = await meeting_slots(db, payload.counselor_id, start.astimezone(ZoneInfo("Asia/Karachi")).date())
    if not any(item["start_at"] == start.isoformat() and item["end_at"] == end.isoformat() for item in slots):
        raise Conflict("Requested meeting time is unavailable.")
    overlap = await db.meetings.find_one({
        "counselor_id": payload.counselor_id,
        "status": "confirmed",
        "start_at": {"$lt": end},
        "end_at": {"$gt": start},
    })
    if overlap:
        raise Conflict("Counselor already has a meeting in this time window.")
    now = datetime.now(UTC)
    document = payload.model_dump() | {
        "start_at": start,
        "end_at": end,
        "status": "requested" if user.get("role") == "student" else "proposed",
        "proposed_by": user["id"],
        "reminders_sent": [],
        "created_at": now,
        "updated_at": now,
    }
    document["_id"] = (await db.meetings.insert_one(document)).inserted_id
    recipient = payload.counselor_id if user.get("role") == "student" else payload.student_id
    await notify_user(db, recipient, "meeting_requested", "Meeting request", payload.title, {"meeting_id": str(document["_id"])})
    await event_bus.emit("meeting.changed", {"meeting_id": str(document["_id"]), "status": document["status"]})
    return counselor_service.serialize(document)


@router.post("/meetings/{meeting_id}/{action}")
async def update_meeting(
    meeting_id: str,
    action: str,
    payload: MeetingStatusAction,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    meeting = await db.meetings.find_one({"_id": _object_id(meeting_id)})
    if meeting is None:
        raise NotFound("Meeting not found.")
    if user["id"] not in {meeting.get("student_id"), meeting.get("counselor_id")}:
        raise Forbidden("Meeting is not available to this user.")
    transitions = {
        "confirm": {"requested": "confirmed", "proposed": "confirmed"},
        "decline": {"requested": "declined", "proposed": "declined"},
        "cancel": {"requested": "cancelled", "proposed": "cancelled", "confirmed": "cancelled"},
        "complete": {"confirmed": "completed"},
    }
    if action not in transitions or meeting.get("status") not in transitions[action]:
        raise Conflict("Meeting state transition is not allowed.")
    next_status = transitions[action][meeting["status"]]
    await db.meetings.update_one({"_id": meeting["_id"]}, {"$set": {"status": next_status, "updated_at": datetime.now(UTC), "notes": payload.note}})
    recipient = meeting["student_id"] if user["id"] == meeting["counselor_id"] else meeting["counselor_id"]
    await notify_user(db, recipient, f"meeting_{next_status}", "Meeting updated", meeting.get("title", "Meeting"), {"meeting_id": meeting_id})
    await event_bus.emit("meeting.changed", {"meeting_id": meeting_id, "status": next_status})
    if next_status == "confirmed" and not settings.LOCAL_DEV:
        for hours in (24, 1):
            eta = meeting["start_at"] - timedelta(hours=hours)
            if eta > datetime.now(UTC):
                send_meeting_reminder.apply_async(args=[meeting_id, hours], eta=eta)
    return {"id": meeting_id, "status": next_status}


@router.get("/meetings/{meeting_id}/calendar.ics")
async def meeting_calendar(
    meeting_id: str,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    meeting = await db.meetings.find_one({"_id": _object_id(meeting_id)})
    if meeting is None or user["id"] not in {meeting.get("student_id"), meeting.get("counselor_id")}:
        raise NotFound("Meeting not found.")
    organizer = user.get("email", "noreply@nexcareer.nu.edu.pk")
    content = create_ics(meeting, meeting.get("title", "NexCareer meeting"), organizer)
    return Response(content=content, media_type="text/calendar", headers={"Content-Disposition": f'attachment; filename="meeting-{meeting_id}.ics"'})


async def notify_user(db: Any, user_id: str, kind: str, title: str, body: str, payload: dict[str, Any] | None = None, dedupe_key: str | None = None):
    if dedupe_key and await db.notifications.find_one({"user_id": user_id, "dedupe_key": dedupe_key}):
        return None
    document = {
        "user_id": user_id,
        "type": kind,
        "title": title[:200],
        "body": body[:2000],
        "payload": payload or {},
        "channel": "in_app",
        "read_at": None,
        "created_at": datetime.now(UTC),
        "dedupe_key": dedupe_key,
    }
    document["_id"] = (await db.notifications.insert_one(document)).inserted_id
    await event_bus.publish_user(user_id, {"type": "notification", "data": counselor_service.serialize(document)})
    return counselor_service.serialize(document)


async def _conversation(db: AsyncIOMotorDatabase, conversation_id: str, user_id: str):
    conversation = await db.conversations.find_one({"_id": _object_id(conversation_id), "participant_ids": user_id})
    if conversation is None:
        raise NotFound("Conversation not found.")
    return conversation


async def _ensure_conversation(db: AsyncIOMotorDatabase, first: str, second: str):
    participants = sorted([first, second])
    existing = await db.conversations.find_one({"participant_ids": participants})
    if existing:
        return existing
    document = {"participant_ids": participants, "last_message_at": None, "unread_counts": {first: 0, second: 0}, "created_at": datetime.now(UTC)}
    document["_id"] = (await db.conversations.insert_one(document)).inserted_id
    return document


async def _assert_assigned_pair(db: AsyncIOMotorDatabase, sender: dict[str, Any], counterpart_id: str):
    if sender.get("role") == "student":
        user_id, counselor_id = sender["id"], counterpart_id
    elif sender.get("role") == "counselor":
        user_id, counselor_id = counterpart_id, sender["id"]
    else:
        raise Forbidden("Messaging is limited to students and their assigned counselors.")
    await counselor_service.assert_counselor_can_access(db, counselor_id, user_id)


def _object_id(value: str):
    try:
        return ObjectId(value)
    except Exception as exc:
        raise ValidationFailed("Invalid identifier.") from exc