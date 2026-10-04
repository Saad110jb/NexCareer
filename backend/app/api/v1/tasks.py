from __future__ import annotations

from typing import TYPE_CHECKING

from celery.result import AsyncResult
from fastapi import APIRouter, Depends

from app.core.deps import get_current_user, get_db
from app.core.errors import NotFound
from app.core.rbac import Role
from app.workers.celery_app import celery_app

if TYPE_CHECKING:
    from motor.motor_asyncio import AsyncIOMotorDatabase

router = APIRouter(prefix="/tasks", tags=["tasks"])
@router.get("/{task_id}")
async def get_task(
    task_id: str,
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    task = await db["tasks"].find_one({"task_id": task_id})
    if task is None:
        raise NotFound("Task not found.")
    if task.get("owner_id") != user["id"] and user.get("role") not in {Role.ADMIN, Role.SUPER_ADMIN}:
        raise NotFound("Task not found.")
    result = AsyncResult(task_id, app=celery_app)
    return {
        "task_id": task_id,
        "status": result.state.lower() if result.state != "PENDING" else task.get("status", "queued"),
        "result": result.result if result.successful() else None,
    }
