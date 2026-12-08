from __future__ import annotations

from typing import Any
from fastapi import APIRouter, Depends, Query, status
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.core.deps import get_ai_client, get_current_user, get_db
from app.core.errors import Conflict, NotFound
from app.core.rbac import Permission, Role, require_perm, require_roles
from app.schemas.counselor_collaboration import (
    ActionItemToggleRequest,
    CounselorNoteCreateRequest,
    CounselorNoteUpdateRequest,
    MeetingCreateRequest,
    MeetingStatusUpdateRequest,
    StudentMeetingRequest,
)
from app.services import counselor_collaboration_service
from app.services.ai_client import AIEngineClient

router = APIRouter(tags=["counselor-collaboration"])

counselor_access = [require_roles(Role.COUNSELOR)]
student_access = [require_roles(Role.STUDENT)]


# ── Counselor Endpoints ──────────────────────────────────────────────

@router.get("/counselor/students/{student_id}/notes", dependencies=counselor_access)
async def get_student_notes(
    student_id: str,
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    notes = await counselor_collaboration_service.list_notes_for_student(
        db, student_id, counselor_id=user["id"]
    )
    return {"items": notes}


@router.post("/counselor/students/{student_id}/notes", status_code=status.HTTP_201_CREATED, dependencies=counselor_access)
async def create_student_note(
    student_id: str,
    payload: CounselorNoteCreateRequest,
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    data = payload.model_dump()
    data["student_id"] = student_id
    note = await counselor_collaboration_service.create_note(db, user["id"], data)
    return note


@router.patch("/counselor/notes/{note_id}", dependencies=counselor_access)
async def update_student_note(
    note_id: str,
    payload: CounselorNoteUpdateRequest,
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    updated = await counselor_collaboration_service.update_note(
        db, note_id, user["id"], payload.model_dump(exclude_unset=True)
    )
    return updated


@router.delete("/counselor/notes/{note_id}", dependencies=counselor_access)
async def delete_student_note(
    note_id: str,
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    deleted = await counselor_collaboration_service.delete_note(db, note_id, user["id"])
    return {"deleted": deleted}


@router.post("/counselor/notes/toggle-action", dependencies=counselor_access)
async def toggle_action_item_counselor(
    payload: ActionItemToggleRequest,
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    res = await counselor_collaboration_service.toggle_action_item(
        db, payload.note_id, payload.action_item_id, payload.completed, user["id"]
    )
    return res


@router.get("/counselor/students/{student_id}/ai-briefing", dependencies=counselor_access)
async def get_student_ai_briefing(
    student_id: str,
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
    ai_client: AIEngineClient = Depends(get_ai_client),
):
    briefing = await counselor_collaboration_service.get_counselor_ai_briefing(
        db, ai_client, user["id"], student_id
    )
    return briefing


@router.get("/counselor/meetings", dependencies=counselor_access)
async def get_counselor_meetings(
    student_id: str | None = Query(None),
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    meetings = await counselor_collaboration_service.list_meetings_for_counselor(
        db, user["id"], student_id=student_id
    )
    return {"items": meetings}


@router.post("/counselor/meetings", status_code=status.HTTP_201_CREATED, dependencies=counselor_access)
async def create_counselor_meeting(
    payload: MeetingCreateRequest,
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    meeting = await counselor_collaboration_service.create_meeting(
        db, user["id"], payload.model_dump(), initiated_by="counselor"
    )
    return meeting


@router.patch("/counselor/meetings/{meeting_id}", dependencies=counselor_access)
async def update_counselor_meeting(
    meeting_id: str,
    payload: MeetingStatusUpdateRequest,
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    updated = await counselor_collaboration_service.update_meeting_status(
        db, meeting_id, user["id"], payload.status, payload.outcome_summary
    )
    return updated


@router.post("/counselor/meetings/{meeting_id}/extract-actions", dependencies=counselor_access)
async def extract_meeting_actions(
    meeting_id: str,
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
    ai_client: AIEngineClient = Depends(get_ai_client),
):
    return await counselor_collaboration_service.extract_meeting_action_items(
        db, ai_client, meeting_id, user["id"]
    )


# ── Student Endpoints ────────────────────────────────────────────────

@router.get("/student/counseling/overview", dependencies=student_access)
async def get_student_counseling_overview(
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    overview = await counselor_collaboration_service.get_student_counseling_overview(
        db, user["id"]
    )
    return overview


@router.post("/student/counseling/request-meeting", status_code=status.HTTP_201_CREATED, dependencies=student_access)
async def student_request_meeting(
    payload: StudentMeetingRequest,
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    counselor_id = await counselor_collaboration_service.find_assigned_counselor_id(db, user["id"])
    if not counselor_id:
        raise NotFound("No active counselor is assigned to you yet.")

    meeting_payload = {
        "student_id": user["id"],
        "title": payload.title,
        "scheduled_at": f"{payload.preferred_date}T{payload.preferred_time}:00",
        "duration_min": 30,
        "meeting_type": payload.meeting_type,
        "location_or_url": "Counselor Office" if payload.meeting_type == "in_person" else "Online link to be provided",
        "agenda": payload.agenda,
    }
    meeting = await counselor_collaboration_service.create_meeting(
        db, counselor_id, meeting_payload, initiated_by="student"
    )
    return meeting


@router.post("/student/counseling/toggle-action", dependencies=student_access)
async def student_toggle_action(
    payload: ActionItemToggleRequest,
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    res = await counselor_collaboration_service.toggle_action_item(
        db, payload.note_id, payload.action_item_id, payload.completed, user["id"]
    )
    return res
