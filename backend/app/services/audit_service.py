"""
NexCareer — Audit logging service (Phase 11).

Writes structured audit records to ``audit_logs`` collection.
Every sensitive action (role changes, overrides, catalog changes,
access grants, model promotions, scraper schedule changes, login failures,
and data exports) must call ``audit_service.log()``.
"""
from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

import structlog

logger = structlog.get_logger("nexcareer.audit")


async def log(
    db: Any,
    actor_id: str,
    role: str,
    action: str,
    resource_type: str,
    resource_id: str = "",
    before: dict[str, Any] | None = None,
    after: dict[str, Any] | None = None,
    ip: str = "",
    user_agent: str = "",
) -> None:
    """Insert a single audit log row."""
    doc = {
        "actor_id": actor_id,
        "role": role,
        "action": action,
        "resource_type": resource_type,
        "resource_id": resource_id,
        "before": before,
        "after": after,
        "ip": ip,
        "user_agent": user_agent,
        "created_at": datetime.now(UTC),
    }
    try:
        await db.audit_logs.insert_one(doc)
    except Exception:  # noqa: BLE001
        # Audit failures must never break the primary flow
        logger.error("audit_log_write_failed", action=action, actor_id=actor_id, exc_info=True)
