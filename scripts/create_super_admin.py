"""
NexCareer — Create super admin from env variables.

Run via: make seed (calls this as part of the pipeline)
"""
from __future__ import annotations

import asyncio


async def main() -> None:
    print("🔑 Super admin creation script")
    print("  Phase 2: implemented with auth module")


if __name__ == "__main__":
    asyncio.run(main())
