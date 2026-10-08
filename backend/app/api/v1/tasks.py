from __future__ import annotations

from celery.result import AsyncResult
from fastapi import APIRouter, Depends
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.core.deps import get_current_user, get_db
from app.core.errors import NotFound
from app.core.rbac import Role
from app.workers.celery_app import celery_app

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
    status_val = task.get("status", "queued")
    result_val = task.get("result")
    try:
        result = AsyncResult(task_id, app=celery_app)
        if result.state != "PENDING":
            status_val = result.state.lower()
            if result.successful():
                result_val = result.result
    except Exception:
        pass

    return {
        "task_id": task_id,
        "status": status_val,
        "result": result_val,
        "error": task.get("error"),
    }