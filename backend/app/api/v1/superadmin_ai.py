"""
NexCareer — Super Admin AI ops routes (Phase 11).

Covers model management, retraining pipeline, drift detection, rollback,
training schedules, and metrics (Section 7 /superadmin/models/*).
"""
from __future__ import annotations

import asyncio
import json
from datetime import UTC, datetime
from typing import Any

import httpx
from bson import ObjectId
from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.core.config import settings
from app.core.deps import get_current_user, get_db
from app.core.errors import Conflict, NotFound, ValidationFailed
from app.core.rbac import Permission, require_perm
from app.services import audit_service

router = APIRouter(
    prefix="/superadmin",
    tags=["superadmin-ai"],
    dependencies=[require_perm(Permission.MODEL_MANAGE)],
)


def _oid(value: str) -> ObjectId:
    try:
        return ObjectId(value)
    except Exception as exc:
        raise ValidationFailed("Invalid identifier.") from exc


def _ser(doc: dict[str, Any]) -> dict[str, Any]:
    """Serialize a MongoDB document to JSON-safe dict."""
    out = {}
    for key, value in doc.items():
        if key == "_id":
            out["id"] = str(value)
        elif isinstance(value, ObjectId):
            out[key] = str(value)
        elif isinstance(value, datetime):
            dt = value if value.tzinfo is not None else value.replace(tzinfo=UTC)
            out[key] = dt.isoformat().replace("+00:00", "Z")
        else:
            out[key] = value
    return out


# ── Model versions ────────────────────────────────────────────────────────────

@router.get("/models")
async def list_models(db: AsyncIOMotorDatabase = Depends(get_db)):  # noqa: B008
    """List all model versions grouped by model_name."""
    try:
        async with httpx.AsyncClient(timeout=3.0) as client:
            resp = await client.get(
                f"{settings.AI_ENGINE_URL}/v1/models",
                headers={"X-Internal-Key": settings.AI_INTERNAL_KEY},
            )
        if resp.status_code == 200:
            data = resp.json()
            for item in data.get("items", []):
                trained_at = datetime.now(UTC)
                if "trained_at" in item:
                    try:
                        trained_at = datetime.fromisoformat(item["trained_at"])
                    except Exception:
                        pass
                version_doc = {
                    "model_name": item.get("model_name", "career_xgb"),
                    "version": item.get("version"),
                    "trained_at": trained_at,
                    "trained_on": item.get("trained_on", "synthetic"),
                    "n_rows": item.get("n_rows", 3000),
                    "metrics": item.get("metrics", {}),
                    "status": "active" if item.get("is_current") else ("archived" if item.get("status") == "active" else item.get("status", "archived")),
                    "artifact_path": item.get("artifact_path"),
                    "feature_names": item.get("feature_names", []),
                }
                await db.model_versions.update_one(
                    {"model_name": version_doc["model_name"], "version": version_doc["version"]},
                    {"$set": version_doc, "$setOnInsert": {"promoted_by": "system"}},
                    upsert=True,
                )
    except Exception:
        pass

    rows = db.model_versions.find({}).sort("trained_at", -1).limit(200)
    items = [_ser(doc) async for doc in rows]
    return {"items": items, "total": len(items)}


@router.post("/models/{model_name}/retrain", status_code=202)
async def retrain_model(
    model_name: str,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    """Trigger a training run via the AI engine."""
    valid_models = {"career_xgb", "skill_bert", "interest_nlp"}
    if model_name not in valid_models:
        raise ValidationFailed(f"Unknown model '{model_name}'. Valid: {sorted(valid_models)}")

    now = datetime.now(UTC)
    run_doc = {
        "model_name": model_name,
        "triggered_by": user["id"],
        "trigger_type": "manual",
        "status": "queued",
        "progress_pct": 0,
        "logs": [],
        "started_at": now,
        "finished_at": None,
        "result_version": None,
    }
    result = await db.training_runs.insert_one(run_doc)
    run_id = str(result.inserted_id)

    await audit_service.log(
        db,
        actor_id=user["id"],
        role=user.get("role", ""),
        action="model.retrain_triggered",
        resource_type="training_run",
        resource_id=run_id,
    )

    # Enqueue in background (fire-and-forget with AI engine)
    actor_label = user.get("email") or user.get("full_name") or user["id"]
    asyncio.create_task(_trigger_training(db, model_name, run_id, actor_label))  # noqa: RUF006

    return {"training_run_id": run_id, "status": "queued"}


async def _trigger_training(
    db: AsyncIOMotorDatabase, model_name: str, run_id: str, promoted_by: str = "system"
) -> None:
    """Send retrain request to AI engine and update run document."""
    await db.training_runs.update_one(
        {"_id": ObjectId(run_id)},
        {"$set": {"status": "running", "progress_pct": 10}},
    )
    try:
        # Gather live MongoDB context so AI engine trains/evaluates on current platform data
        payload: dict[str, Any] = {}
        if model_name == "skill_bert":
            skills = await db.skills.find({"is_active": True}).limit(500).to_list(length=500)
            courses = await db.courses.find({"deleted_at": None}).limit(500).to_list(length=500)
            payload = {
                "skills": [
                    {"name": s.get("name", ""), "aliases": s.get("aliases") or [], "category": s.get("category", "")}
                    for s in skills
                    if s.get("name")
                ],
                "courses": [
                    {"code": c.get("code", ""), "title": c.get("title", ""), "description": c.get("description", "")}
                    for c in courses
                    if c.get("title")
                ],
            }
        elif model_name == "interest_nlp":
            domains = await db.domains.find({}).limit(200).to_list(length=200)
            profiles = await db.student_profiles.find({"interest_tags.0": {"$exists": True}}).limit(500).to_list(length=500)
            payload = {
                "domains": [
                    {"name": d.get("name", ""), "tags": d.get("tags") or [], "description": d.get("description", "")}
                    for d in domains
                    if d.get("name")
                ],
                "student_interests": [
                    {"tags": [t.get("tag", "") for t in (p.get("interest_tags") or []) if t.get("tag")]}
                    for p in profiles
                ],
            }
        elif model_name == "career_xgb":
            preds = await db.career_predictions.find({}).sort("generated_at", -1).limit(300).to_list(length=300)
            live_samples: list[dict[str, Any]] = []
            for pred in preds:
                top_paths = pred.get("top_paths") or []
                if not top_paths:
                    continue
                prof = await db.student_profiles.find_one({"student_id": pred.get("student_id")})
                if not prof or prof.get("cgpa") is None:
                    continue
                live_samples.append(
                    {
                        "profile": {
                            "cgpa": float(prof.get("cgpa", 3.0)),
                            "semester": int(prof.get("current_semester") or 6),
                            "skills": [s.get("skill_id", "") for s in (prof.get("verified_skills") or [])],
                            "interests": [t.get("tag", "") for t in (prof.get("interest_tags") or [])],
                        },
                        "career_label": str(top_paths[0].get("career_id") or ""),
                    }
                )
            payload = {"live_samples": live_samples}

        async with httpx.AsyncClient(timeout=settings.AI_TIMEOUT_S * 10) as client:
            resp = await client.post(
                f"{settings.AI_ENGINE_URL}/v1/train/{model_name}",
                headers={"X-Internal-Key": settings.AI_INTERNAL_KEY},
                json=payload,
            )
        if resp.status_code == 200:
            data = resp.json()
            version = data.get("version", "unknown")
            status = data.get("status", "active")
            if status == "active":
                await db.model_versions.update_many(
                    {"model_name": model_name, "status": "active"},
                    {"$set": {"status": "archived"}},
                )
            await db.model_versions.update_one(
                {"model_name": model_name, "version": version},
                {
                    "$set": {
                        "model_name": model_name,
                        "version": version,
                        "trained_at": datetime.now(UTC),
                        "trained_on": data.get("trained_on", "synthetic"),
                        "n_rows": data.get("n_rows", 0),
                        "metrics": data.get("metrics", {}),
                        "status": status,
                        "artifact_path": data.get("artifact_path"),
                        "feature_names": data.get("feature_names", []),
                        "promoted_by": promoted_by,
                    }
                },
                upsert=True,
            )
            await db.training_runs.update_one(
                {"_id": ObjectId(run_id)},
                {"$set": {"status": "completed", "progress_pct": 100, "finished_at": datetime.now(UTC), "result_version": version}},
            )
            await db.training_runs.update_one(
                {"_id": ObjectId(run_id)},
                {"$push": {"logs": f"Completed: version {version} (status={status}, rows={data.get('n_rows', 0)}, acc={data.get('metrics', {}).get('accuracy', '-')})"}},
            )
        else:
            error = resp.text[:500]
            await db.training_runs.update_one(
                {"_id": ObjectId(run_id)},
                {"$set": {"status": "failed", "finished_at": datetime.now(UTC)}, "$push": {"logs": f"Error: {error}"}},
            )
    except Exception as exc:  # noqa: BLE001
        await db.training_runs.update_one(
            {"_id": ObjectId(run_id)},
            {"$set": {"status": "failed", "finished_at": datetime.now(UTC)}, "$push": {"logs": f"Exception: {exc}"}},
        )


@router.get("/training-runs/{run_id}")
async def get_training_run(
    run_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    run = await db.training_runs.find_one({"_id": _oid(run_id)})
    if run is None:
        raise NotFound("Training run not found.")
    return _ser(run)


@router.get("/training-runs/{run_id}/stream")
async def stream_training_run(
    run_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    """SSE stream for live training run progress."""
    async def generate():
        for _ in range(60):  # max 60 seconds of polling
            run = await db.training_runs.find_one({"_id": _oid(run_id)})
            if run is None:
                yield "event: error\ndata: {\"message\": \"Not found\"}\n\n"
                return
            data = json.dumps({"status": run.get("status"), "progress_pct": run.get("progress_pct", 0), "logs": run.get("logs", [])}, default=str)
            yield f"data: {data}\n\n"
            if run.get("status") in ("completed", "failed", "rejected"):
                return
            await asyncio.sleep(2)

    return StreamingResponse(generate(), media_type="text/event-stream")


@router.get("/training-runs")
async def list_training_runs(
    model_name: str | None = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    query: dict[str, Any] = {}
    if model_name:
        query["model_name"] = model_name
    total = await db.training_runs.count_documents(query)
    rows = db.training_runs.find(query).sort("started_at", -1).skip((page - 1) * page_size).limit(page_size)
    return {"items": [_ser(doc) async for doc in rows], "total": total, "page": page, "page_size": page_size}


@router.post("/models/{model_name}/rollback/{version}", status_code=200)
async def rollback_model(
    model_name: str,
    version: str,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    """Rollback to a previous model version via AI engine."""
    target = await db.model_versions.find_one({"model_name": model_name, "version": version})
    if target is None:
        raise NotFound(f"Model version '{version}' for '{model_name}' not found.")

    try:
        async with httpx.AsyncClient(timeout=settings.AI_TIMEOUT_S) as client:
            resp = await client.post(
                f"{settings.AI_ENGINE_URL}/v1/models/{model_name}/activate",
                headers={"X-Internal-Key": settings.AI_INTERNAL_KEY},
                json={"version": version},
            )
        if resp.status_code != 200:
            raise Conflict(f"AI engine rejected rollback: {resp.text[:200]}")
    except httpx.RequestError as exc:
        raise Conflict(f"Could not reach AI engine: {exc}") from exc

    now = datetime.now(UTC)
    await db.model_versions.update_many(
        {"model_name": model_name, "status": "active"},
        {"$set": {"status": "archived"}},
    )
    await db.model_versions.update_one(
        {"model_name": model_name, "version": version},
        {"$set": {"status": "active", "promoted_by": user["id"], "updated_at": now}},
    )

    await audit_service.log(
        db,
        actor_id=user["id"],
        role=user.get("role", ""),
        action="model.rollback",
        resource_type="model_version",
        resource_id=str(target.get("_id")),
        after={"version": version, "model_name": model_name},
    )
    return {"model_name": model_name, "rolled_back_to": version, "status": "active"}


# ── Training schedules ────────────────────────────────────────────────────────

@router.get("/training-schedules")
async def list_training_schedules(db: AsyncIOMotorDatabase = Depends(get_db)):  # noqa: B008
    rows = db.training_schedules.find({})
    return {"items": [_ser(doc) async for doc in rows]}


@router.put("/training-schedules/{model_name}")
async def update_training_schedule(
    model_name: str,
    payload: dict[str, Any],
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    cron = payload.get("cron", "")
    enabled = bool(payload.get("enabled", True))
    if not cron:
        raise ValidationFailed("cron is required.")
    now = datetime.now(UTC)
    await db.training_schedules.update_one(
        {"model_name": model_name},
        {"$set": {"cron": cron, "enabled": enabled, "updated_at": now}},
        upsert=True,
    )
    await audit_service.log(db, actor_id=user["id"], role=user.get("role", ""), action="training_schedule.updated", resource_type="training_schedule", resource_id=model_name)
    return {"model_name": model_name, "cron": cron, "enabled": enabled}


# ── Model metrics & drift ─────────────────────────────────────────────────────

@router.get("/models/{model_name}/metrics")
async def get_model_metrics(
    model_name: str,
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    """Return metrics for the active model and recent versions."""
    versions = [
        _ser(doc) async for doc in db.model_versions.find({"model_name": model_name}).sort("trained_at", -1).limit(10)
    ]
    if not versions:
        raise NotFound(f"No versions found for model '{model_name}'.")

    # Try to get drift data from AI engine
    drift_data: dict[str, Any] = {}
    try:
        async with httpx.AsyncClient(timeout=settings.AI_TIMEOUT_S) as client:
            resp = await client.get(
                f"{settings.AI_ENGINE_URL}/v1/models",
                headers={"X-Internal-Key": settings.AI_INTERNAL_KEY},
            )
        if resp.status_code == 200:
            models_data = resp.json()
            drift_data = models_data.get("drift", {})
    except Exception:  # noqa: BLE001
        pass

    return {
        "model_name": model_name,
        "versions": versions,
        "drift": drift_data,
    }
