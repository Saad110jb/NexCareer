"""Global quick-jump entity search for Command Palette (Cmd/Ctrl+K)."""
from __future__ import annotations

import re
from typing import Any

from fastapi import APIRouter, Depends, Query
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.core.deps import get_current_user, get_db

router = APIRouter(prefix="/search", tags=["search"])


@router.get("/quick")
async def quick_search(
    q: str = Query(default="", max_length=80),
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
) -> dict[str, Any]:
    term = q.strip()
    if len(term) < 2:
        return {"students": [], "courses": [], "skills": [], "careers": []}

    regex = {"$regex": re.escape(term), "$options": "i"}
    role = str(user.get("role", "")).lower()

    students: list[dict[str, Any]] = []
    if role in {"counselor", "admin", "super_admin"}:
        s_query: dict[str, Any] = {
            "role": "student",
            "$or": [{"full_name": regex}, {"email": regex}, {"department": regex}, {"batch": regex}],
        }
        async for stu in db.users.find(s_query).limit(6):
            sid = str(stu["_id"])
            students.append(
                {
                    "id": sid,
                    "type": "student",
                    "label": stu.get("full_name") or stu.get("email", ""),
                    "sublabel": f"{stu.get('email', '')} · {stu.get('department', '')}".strip(" ·"),
                    "route": "/counselor" if role == "counselor" else "/admin/access",
                }
            )

    courses: list[dict[str, Any]] = []
    async for c in db.courses.find({"is_active": True, "$or": [{"code": regex}, {"title": regex}]}).limit(5):
        courses.append(
            {
                "id": str(c["_id"]),
                "type": "course",
                "label": f"{c.get('code', '')} · {c.get('title', '')}",
                "sublabel": f"{c.get('credit_hours', 3)} cr · {c.get('status', 'offered')}",
                "route": "/recommendations" if role == "student" else "/admin/catalog",
            }
        )

    skills: list[dict[str, Any]] = []
    async for sk in db.skills.find({"is_active": True, "$or": [{"name": regex}, {"category": regex}]}).limit(5):
        skills.append(
            {
                "id": str(sk["_id"]),
                "type": "skill",
                "label": sk.get("name", ""),
                "sublabel": sk.get("category", "skill"),
                "route": "/assessments" if role == "student" else "/admin/catalog",
            }
        )

    careers: list[dict[str, Any]] = []
    async for ca in db.careers.find({"is_active": True, "title": regex}).limit(4):
        careers.append(
            {
                "id": str(ca["_id"]),
                "type": "career",
                "label": ca.get("title", ""),
                "sublabel": "Career path",
                "route": "/career" if role == "student" else "/admin/catalog",
            }
        )

    return {"students": students, "courses": courses, "skills": skills, "careers": careers}
