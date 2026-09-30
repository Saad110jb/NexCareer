"""
NexCareer — Import alumni CSV data.

Run via: python scripts/import_alumni.py <path_to_csv>
"""
from __future__ import annotations

import asyncio
import sys


async def main(csv_path: str) -> None:
    print(f"📊 Importing alumni data from {csv_path}")
    print("  Phase 4: implemented with AI engine core")


if __name__ == "__main__":
    path = sys.argv[1] if len(sys.argv) > 1 else "ai-engine/engine/ml/data/seed_alumni.csv"
    asyncio.run(main(path))
