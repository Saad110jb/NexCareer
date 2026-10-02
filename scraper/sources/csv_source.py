from __future__ import annotations

import asyncio
import csv
import os
from pathlib import Path

from scraper.sources.base import JobSource, RawJob, raw_job_from_mapping


class CsvJobSource(JobSource):
    name = "csv"
    rate_limit = 0

    def __init__(self, directory: str | None = None) -> None:
        self.directory = Path(directory or os.getenv("JOBS_CSV_DIR", "/data/jobs"))

    async def fetch_listings(self, query: str = "", page: int = 1) -> list[RawJob]:
        return await asyncio.to_thread(self._read_csv_files, query)

    def _read_csv_files(self, query: str) -> list[RawJob]:
        if not self.directory.exists():
            return []
        jobs: list[RawJob] = []
        for path in sorted(self.directory.glob("*.csv")):
            with path.open(encoding="utf-8-sig", newline="") as stream:
                for row in csv.DictReader(stream):
                    raw = raw_job_from_mapping(row, self.name)
                    raw.raw_data["file"] = path.name
                    if not query or query.casefold() in f"{raw.title} {raw.description}".casefold():
                        jobs.append(raw)
        return jobs