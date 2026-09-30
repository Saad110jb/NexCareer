"""
NexCareer — Seed database script.

Creates demo data for all four roles. Run via: make seed
Implemented in Phase 2+ as collections are added.
"""
from __future__ import annotations

import asyncio
import sys


async def main() -> None:
    print("🌱 NexCareer database seeder")
    print("  Phase 1: skeleton only — full seeding in Phase 2+")
    # Phase 2: seed super admin, whitelist, demo users
    # Phase 3: seed domains, skills, careers, courses
    # Phase 4: seed alumni CSV
    # etc.


if __name__ == "__main__":
    asyncio.run(main())
