"""Create the configured super-admin account idempotently."""
from __future__ import annotations

import asyncio
from datetime import UTC, datetime

from motor.motor_asyncio import AsyncIOMotorClient

from app.core.config import settings
from app.core.security import hash_password
from app.db.mongo import create_indexes


async def seed_super_admin(db) -> None:
    email = settings.SUPER_ADMIN_EMAIL.strip().lower()
    if not email or "@" not in email:
        raise ValueError("SUPER_ADMIN_EMAIL must be a valid email address")
    if len(settings.SUPER_ADMIN_PASSWORD) < 12:
        raise ValueError("SUPER_ADMIN_PASSWORD must contain at least 12 characters")
    now = datetime.now(UTC)
    document = {
        "email": email,
        "password_hash": hash_password(settings.SUPER_ADMIN_PASSWORD),
        "role": "super_admin",
        "full_name": "NexCareer Super Admin",
        "roll_no": None,
        "department": None,
        "batch": None,
        "is_active": True,
        "failed_attempts": 0,
        "locked_until": None,
        "last_login_at": None,
        "refresh_token_family": [],
        "created_at": now,
        "updated_at": now,
    }
    await db["users"].update_one({"email": email}, {"$setOnInsert": document}, upsert=True)


async def main() -> None:
    client = AsyncIOMotorClient(settings.MONGO_URI)
    try:
        db = client[settings.MONGO_DB]
        await db.command("ping")
        await create_indexes(db)
        await seed_super_admin(db)
        print(f"Super-admin is ready: {settings.SUPER_ADMIN_EMAIL}")
    finally:
        client.close()


if __name__ == "__main__":
    asyncio.run(main())
