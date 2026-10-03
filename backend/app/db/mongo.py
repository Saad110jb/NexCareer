"""
NexCareer — MongoDB connection and index management.

Uses Motor (async driver). Indexes are created on startup via ``create_indexes()``.
"""
from __future__ import annotations

import structlog
from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase

from app.core.config import settings

logger = structlog.get_logger("nexcareer.db")

_client: AsyncIOMotorClient | None = None


async def connect_db() -> AsyncIOMotorDatabase:
    """Create Motor client and return the database. Idempotent."""
    global _client
    if _client is None:
        logger.info("mongo_connecting", uri=settings.MONGO_URI[:30] + "...")
        _client = AsyncIOMotorClient(settings.MONGO_URI)
    db = _client[settings.MONGO_DB]
    logger.info("mongo_connected", db=settings.MONGO_DB)
    return db


async def close_db() -> None:
    """Close Motor client."""
    global _client
    if _client:
        _client.close()
        _client = None
        logger.info("mongo_disconnected")


async def create_indexes(db: AsyncIOMotorDatabase) -> None:
    """
    Create all required indexes from Section 5.

    Idempotent — safe to call on every startup.
    """
    logger.info("mongo_creating_indexes")

    # users.email unique
    await db["users"].create_index("email", unique=True)

    # authorized_users.email unique
    await db["authorized_users"].create_index("email", unique=True)

    # Taxonomy and catalog natural keys
    await db["domains"].create_index("slug", unique=True)
    await db["tags"].create_index("slug", unique=True)
    await db["skills"].create_index("slug", unique=True)
    await db["careers"].create_index("slug", unique=True)
    await db["courses"].create_index("code", unique=True)
    await db["syllabi"].create_index([("course_id", 1), ("updated_at", -1)])
    await db["tasks"].create_index("task_id", unique=True)
    await db["embeddings"].create_index(
        [("owner_type", 1), ("owner_id", 1), ("chunk_index", 1)], unique=True
    )

    # users.roll_no unique when present
    await db["users"].create_index("roll_no", unique=True, sparse=True)

    # signup request review and counselor access lookups
    await db["signup_requests"].create_index([("status", 1), ("created_at", -1)])
    await db["counselor_assignments"].create_index([("counselor_id", 1), ("active", 1)])
    await db["counselor_assignments"].create_index(
        [("scope", 1), ("student_id", 1), ("batch", 1), ("department", 1), ("active", 1)]
    )

    # job_postings.hash unique
    await db["job_postings"].create_index("hash", unique=True)
    await db["job_postings"].create_index([("normalized_role", 1), ("posted_at", -1)])
    await db["market_snapshots"].create_index([("generated_at", -1)])
    await db["scrape_runs"].create_index([("source", 1), ("started_at", -1)])

    # assessments (student_id, skill_id, created_at desc)
    await db["assessments"].create_index(
        [("student_id", 1), ("skill_id", 1), ("created_at", -1)]
    )
    await db["question_bank"].create_index(
        [("skill_id", 1), ("type", 1), ("status", 1), ("difficulty", 1)]
    )

    # career_predictions (student_id, is_current)
    await db["career_predictions"].create_index(
        [("student_id", 1), ("is_current", 1)]
    )
    await db["career_predictions"].create_index(
        "student_id",
        unique=True,
        partialFilterExpression={"is_current": True},
        name="one_current_prediction_per_student",
    )

    # notifications (user_id, read_at, created_at desc)
    await db["notifications"].create_index(
        [("user_id", 1), ("read_at", 1), ("created_at", -1)]
    )
    await db["notifications"].create_index(
        [("user_id", 1), ("dedupe_key", 1)], sparse=True
    )

    # messages (conversation_id, created_at desc)
    await db["messages"].create_index(
        [("conversation_id", 1), ("created_at", -1)]
    )

    # risk_flags (status, severity)
    await db["risk_flags"].create_index(
        [("status", 1), ("severity", 1)]
    )
    await db["risk_flags"].create_index(
        [("student_id", 1), ("status", 1), ("types", 1)]
    )
    await db["student_notes"].create_index(
        [("student_id", 1), ("counselor_id", 1), ("created_at", -1)]
    )
    await db["reports"].create_index(
        [("created_by", 1), ("created_at", -1)]
    )
    await db["enrollments"].create_index(
        [("student_id", 1), ("course_code", 1)]
    )

    # Text index on courses(title, description)
    await db["courses"].create_index(
        [("title", "text"), ("description", "text")]
    )

    # TTL indexes on logs (90 days = 7_776_000 seconds)
    await db["system_logs"].create_index(
        "created_at", expireAfterSeconds=7_776_000
    )
    await db["error_logs"].create_index(
        "created_at", expireAfterSeconds=7_776_000
    )

    # audit_logs TTL (400 days = 34_560_000 seconds)
    await db["audit_logs"].create_index(
        "created_at", expireAfterSeconds=34_560_000
    )

    # skill_gap_reports (student_id, is_current)
    await db["skill_gap_reports"].create_index(
        [("student_id", 1), ("is_current", 1)]
    )
    await db["skill_gap_reports"].create_index(
        [("student_id", 1), ("career_id", 1), ("generated_at", -1)]
    )

    # recommendations (student_id, is_current)
    await db["recommendations"].create_index(
        [("student_id", 1), ("is_current", 1)]
    )
    await db["recommendation_overrides"].create_index(
        [("student_id", 1), ("status", 1), ("version", 1)]
    )
    await db["external_courses"].create_index(
        [("provider", 1), ("external_id", 1)], unique=True
    )
    await db["external_courses"].create_index("expires_at", expireAfterSeconds=0)

    # counselor_assignments (counselor_id, active)
    await db["counselor_assignments"].create_index(
        [("counselor_id", 1), ("active", 1)]
    )

    # conversations (participant_ids)
    await db["conversations"].create_index("participant_ids")
    await db["conversations"].create_index([("participant_ids", 1), ("last_message_at", -1)])
    await db["meetings"].create_index([("student_id", 1), ("start_at", 1), ("status", 1)])
    await db["meetings"].create_index([("counselor_id", 1), ("start_at", 1), ("status", 1)])
    await db["counselor_availability"].create_index([("counselor_id", 1), ("weekday", 1)])

    # embeddings (owner_type, owner_id)
    await db["embeddings"].create_index(
        [("owner_type", 1), ("owner_id", 1)]
    )

    logger.info("mongo_indexes_created")
