from __future__ import annotations

from datetime import UTC, datetime
from typing import Any
from uuid import uuid4

from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.core.errors import NotFound, ValidationFailed
from app.services.ai_client import AIEngineClient
from app.services.learning_path_service import serialize


def _oid(id_str: str) -> ObjectId:
    try:
        return ObjectId(id_str)
    except Exception as exc:
        raise ValidationFailed(f"Invalid ObjectId: {id_str}") from exc


async def create_note(
    db: AsyncIOMotorDatabase,
    counselor_id: str,
    payload: dict[str, Any],
) -> dict[str, Any]:
    now = datetime.now(UTC)
    action_items = payload.get("action_items", [])
    for item in action_items:
        if not item.get("id"):
            item["id"] = f"act-{uuid4().hex[:6]}"
        if "completed" not in item:
            item["completed"] = False

    content_text = payload.get("content") or payload.get("body", "")
    vis = "shared" if payload.get("visibility") in ("shared", "shared_with_student") else "counselor_only"
    doc = {
        "counselor_id": counselor_id,
        "student_id": payload["student_id"],
        "body": content_text,
        "content": content_text,
        "visibility": vis,
        "tags": payload.get("tags", []),
        "action_items": action_items,
        "created_at": now,
        "updated_at": now,
    }
    res = await db.student_notes.insert_one(doc)
    doc["_id"] = res.inserted_id
    return serialize(doc)


async def list_notes_for_student(
    db: AsyncIOMotorDatabase,
    student_id: str,
    counselor_id: str | None = None,
    is_student: bool = False,
) -> list[dict[str, Any]]:
    match_ids: list[Any] = [str(student_id)]
    if ObjectId.is_valid(student_id):
        match_ids.append(ObjectId(student_id))

    query: dict[str, Any] = {"student_id": {"$in": match_ids}}
    if is_student:
        query["visibility"] = {"$in": ["shared", "shared_with_student"]}
    elif counselor_id:
        query["$or"] = [
            {"counselor_id": counselor_id},
            {"visibility": {"$in": ["shared", "shared_with_student"]}},
        ]

    cursor = db.student_notes.find(query).sort("created_at", -1)
    notes = []
    async for item in cursor:
        item["content"] = item.get("body") or item.get("content", "")
        item["body"] = item["content"]
        notes.append(serialize(item))
    return notes


async def update_note(
    db: AsyncIOMotorDatabase,
    note_id: str,
    counselor_id: str,
    payload: dict[str, Any],
) -> dict[str, Any]:
    now = datetime.now(UTC)
    oid = _oid(note_id)
    existing = await db.student_notes.find_one({"_id": oid, "counselor_id": counselor_id})
    if not existing:
        raise NotFound("Counselor note not found or access denied.")

    updates: dict[str, Any] = {"updated_at": now}
    for field in ("content", "body", "visibility", "tags", "action_items"):
        if field in payload and payload[field] is not None:
            updates[field] = payload[field]
            if field == "content":
                updates["body"] = payload[field]
            elif field == "body":
                updates["content"] = payload[field]
            elif field == "visibility":
                updates["visibility"] = "shared" if payload[field] in ("shared", "shared_with_student") else "counselor_only"

    await db.student_notes.update_one({"_id": oid}, {"$set": updates})
    updated = await db.student_notes.find_one({"_id": oid})
    if updated:
        updated["content"] = updated.get("body") or updated.get("content", "")
        updated["body"] = updated["content"]
    return serialize(updated)


async def delete_note(
    db: AsyncIOMotorDatabase,
    note_id: str,
    counselor_id: str,
) -> bool:
    oid = _oid(note_id)
    res = await db.student_notes.delete_one({"_id": oid, "counselor_id": counselor_id})
    return res.deleted_count > 0


async def toggle_action_item(
    db: AsyncIOMotorDatabase,
    note_id: str,
    action_item_id: str,
    completed: bool,
    user_id: str,
) -> dict[str, Any]:
    oid = _oid(note_id)
    note = await db.student_notes.find_one({"_id": oid})
    if not note:
        raise NotFound("Note containing this action item was not found.")

    # Check permission (must be author counselor or the targeted student)
    if note.get("counselor_id") != user_id and note.get("student_id") != user_id:
        raise NotFound("Access denied to this action item.")

    items = note.get("action_items", [])
    found = False
    for item in items:
        if item.get("id") == action_item_id:
            item["completed"] = completed
            found = True
            break

    if not found:
        raise NotFound("Action item ID not found in note.")

    now = datetime.now(UTC)
    await db.student_notes.update_one(
        {"_id": oid},
        {"$set": {"action_items": items, "updated_at": now}},
    )
    return {"updated": True, "action_item_id": action_item_id, "completed": completed}


async def create_meeting(
    db: AsyncIOMotorDatabase,
    counselor_id: str,
    payload: dict[str, Any],
    initiated_by: str = "counselor",
) -> dict[str, Any]:
    now = datetime.now(UTC)
    doc = {
        "counselor_id": counselor_id,
        "student_id": payload["student_id"],
        "title": payload["title"],
        "scheduled_at": payload["scheduled_at"],
        "duration_min": payload.get("duration_min", 30),
        "meeting_type": payload.get("meeting_type", "in_person"),
        "location_or_url": payload.get("location_or_url", "Counselor Office"),
        "agenda": payload.get("agenda", ""),
        "status": "scheduled" if initiated_by == "counselor" else "requested",
        "initiated_by": initiated_by,
        "outcome_summary": "",
        "created_at": now,
        "updated_at": now,
    }
    res = await db.counselor_meetings.insert_one(doc)
    doc["_id"] = res.inserted_id
    return serialize(doc)


async def list_meetings_for_counselor(
    db: AsyncIOMotorDatabase,
    counselor_id: str,
    student_id: str | None = None,
) -> list[dict[str, Any]]:
    query: dict[str, Any] = {"counselor_id": counselor_id}
    if student_id:
        query["student_id"] = student_id
    cursor = db.counselor_meetings.find(query).sort("scheduled_at", -1)
    meetings = [serialize(item) async for item in cursor]

    # Enrich with student names
    for m in meetings:
        s_user = await db.users.find_one({"_id": _oid(m["student_id"])}) if ObjectId.is_valid(m["student_id"]) else await db.users.find_one({"id": m["student_id"]})
        if s_user:
            m["student_name"] = s_user.get("full_name") or s_user.get("name") or m["student_id"]
            m["student_email"] = s_user.get("email", "")

    return meetings


async def list_meetings_for_student(
    db: AsyncIOMotorDatabase,
    student_id: str,
) -> list[dict[str, Any]]:
    cursor = db.counselor_meetings.find({"student_id": student_id}).sort("scheduled_at", -1)
    meetings = [serialize(item) async for item in cursor]

    for m in meetings:
        c_user = await db.users.find_one({"_id": _oid(m["counselor_id"])}) if ObjectId.is_valid(m["counselor_id"]) else await db.users.find_one({"id": m["counselor_id"]})
        if c_user:
            m["counselor_name"] = c_user.get("full_name") or c_user.get("name") or "Academic Counselor"
            m["counselor_email"] = c_user.get("email", "")

    return meetings


async def update_meeting_status(
    db: AsyncIOMotorDatabase,
    meeting_id: str,
    counselor_id: str,
    status_val: str,
    outcome_summary: str | None = None,
) -> dict[str, Any]:
    oid = _oid(meeting_id)
    now = datetime.now(UTC)
    updates: dict[str, Any] = {"status": status_val, "updated_at": now}
    if outcome_summary is not None:
        updates["outcome_summary"] = outcome_summary

    res = await db.counselor_meetings.update_one(
        {"_id": oid, "counselor_id": counselor_id},
        {"$set": updates},
    )
    if not res.matched_count:
        raise NotFound("Meeting not found or access denied.")

    updated = await db.counselor_meetings.find_one({"_id": oid})
    return serialize(updated)


async def get_counselor_ai_briefing(
    db: AsyncIOMotorDatabase,
    ai_client: AIEngineClient,
    counselor_id: str,
    student_id: str,
) -> dict[str, Any]:
    """Generates an AI pre-meeting briefing using local Qwen LoRA model & student metrics."""
    profile = await db.student_profiles.find_one({"user_id": student_id}) or {}
    pred = await db.career_predictions.find_one({"student_id": student_id}, sort=[("created_at", -1)]) or {}
    raw_career_id = (pred.get("top_paths") or [{}])[0].get("career_id", "full_stack_developer")

    # Resolve human-readable career name
    career_name = None
    if ObjectId.is_valid(raw_career_id):
        c_doc = await db.careers.find_one({"_id": ObjectId(raw_career_id)})
        if c_doc:
            career_name = c_doc.get("title")
    if not career_name:
        career_name = str(raw_career_id).replace("_", " ").replace("-", " ").title()

    enrolled = [
        e.get("course_title", e.get("course_code", ""))
        async for e in db.enrollments.find({"student_id": student_id, "status": "active"})
    ]

    skill_gaps = []
    coverage_pct = 20.0
    gap_rep = await db.skill_gap_reports.find_one({"student_id": student_id}, sort=[("created_at", -1)])
    if gap_rep:
        coverage_pct = float(gap_rep.get("coverage_pct", 15.0))
        required_items = gap_rep.get("required", [])
        sorted_gaps = sorted(
            [item for item in required_items if float(item.get("gap", 0)) > 20],
            key=lambda x: float(x.get("gap", 0)),
            reverse=True,
        )
        resolved_skills = []
        for item in sorted_gaps:
            s_name = item.get("name") or item.get("skill_name") or item.get("title")
            sid = item.get("skill_id")
            if not s_name and sid and ObjectId.is_valid(sid):
                try:
                    s_doc = await db.skills.find_one({"_id": ObjectId(sid)})
                    if s_doc:
                        s_name = s_doc.get("name")
                except Exception:
                    pass
            if s_name:
                resolved_skills.append(s_name)
            elif sid and not ObjectId.is_valid(sid):
                resolved_skills.append(sid.replace("_", " ").title())
        skill_gaps = resolved_skills

    if not skill_gaps:
        skill_gaps = ["JavaScript", "React", "Node.js", "Database Systems"]

    s_user = await db.users.find_one({"_id": _oid(student_id)}) if ObjectId.is_valid(student_id) else await db.users.find_one({"id": student_id})
    student_name = s_user.get("full_name") if s_user else "Student"

    # Call AI Engine
    ai_payload = {
        "student_id": student_id,
        "name": student_name,
        "cgpa": float(profile.get("cgpa", 2.2)),
        "semester": int(profile.get("semester", 8)),
        "department": profile.get("department", "Computer Science"),
        "career_goal": career_name,
        "coverage_pct": coverage_pct,
        "skill_gaps": skill_gaps[:6],
        "enrolled_electives": enrolled,
    }

    try:
        res = await ai_client.post("/v1/counselor/briefing", json=ai_payload)
        return res
    except Exception:
        # Fallback to deterministic heuristic briefing
        risk_level = "CRITICAL" if ai_payload["cgpa"] < 2.2 and ai_payload["semester"] >= 7 else "MODERATE" if ai_payload["cgpa"] < 2.8 or ai_payload["coverage_pct"] < 30 else "LOW"
        gap_summary = ", ".join(ai_payload["skill_gaps"][:4]) if ai_payload["skill_gaps"] else "fundamental domain skills"
        elective_summary = ai_payload["enrolled_electives"][0] if ai_payload["enrolled_electives"] else "unselected electives"

        point_1 = (
            f"**Academic & Graduation State [{risk_level} RISK]**: "
            f"Student {student_name} is in Semester {ai_payload['semester']} with CGPA {ai_payload['cgpa']:.2f}. "
            f"Skill coverage for '{ai_payload['career_goal']}' is currently {ai_payload['coverage_pct']:.0f}%, indicating a substantial readiness gap before graduation."
        )
        point_2 = (
            f"**Core Skill Bottlenecks**: "
            f"Primary missing competencies are {gap_summary}. "
            f"Student requires verifiable portfolio projects or standardized skill assessments in these areas."
        )
        point_3 = (
            f"**Strategic Recommendation**: "
            f"Prioritize alignment with {elective_summary}. Recommend enrolling in targeted CS electives and scheduling a follow-up check after midterms."
        )
        return {
            "status": "success",
            "source": "NexCareer-Heuristics",
            "model": "Deterministic-Advisor-v2",
            "student_id": student_id,
            "briefing_bullets": [point_1, point_2, point_3],
            "generated_at": datetime.now(UTC).isoformat(),
        }


async def get_student_counseling_overview(
    db: AsyncIOMotorDatabase,
    student_id: str,
) -> dict[str, Any]:
    """Overview for student portal: assigned counselor, shared advice notes with action items, and upcoming meetings."""
    assign = await db.counselor_assignments.find_one({"student_id": student_id, "active": True})
    counselor_info = None
    counselor_id = None
    if assign:
        counselor_id = assign.get("counselor_id")
        c_user = await db.users.find_one({"_id": _oid(counselor_id)}) if ObjectId.is_valid(counselor_id) else await db.users.find_one({"id": counselor_id})
        if c_user:
            counselor_info = {
                "id": counselor_id,
                "name": c_user.get("full_name") or c_user.get("name") or "Assigned Counselor",
                "email": c_user.get("email", ""),
            }

    # Fetch shared notes
    notes = await list_notes_for_student(db, student_id, is_student=True)

    # Collect all action items across shared notes
    all_action_items = []
    for n in notes:
        for item in n.get("action_items", []):
            all_action_items.append({
                "note_id": n["id"],
                "note_tag": (n.get("tags") or ["General"])[0],
                **item,
            })

    # Fetch meetings
    meetings = await list_meetings_for_student(db, student_id)

    return {
        "student_id": student_id,
        "counselor": counselor_info,
        "notes": notes,
        "action_items": all_action_items,
        "meetings": meetings,
    }
