from __future__ import annotations

import os
from typing import Any

import httpx

from scraper.sources.base import JobSource, RawJob, raw_job_from_mapping


class ApiJobSource(JobSource):
    name = "api"
    rate_limit = 1.0

    def __init__(self, url: str | None = None, api_key: str | None = None) -> None:
        self.url = url or os.getenv("JOBS_API_URL", "")
        self.api_key = api_key or os.getenv("JOBS_API_KEY", "")

    async def fetch_listings(self, query: str, page: int = 1) -> list[RawJob]:
        if not self.url:
            return []
        headers = {"Authorization": f"Bearer {self.api_key}"} if self.api_key else {}
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.get(self.url, params={"q": query, "page": page}, headers=headers)
            response.raise_for_status()
        payload: Any = response.json()
        rows = payload.get("results", payload.get("data", [])) if isinstance(payload, dict) else payload
        if not isinstance(rows, list):
            raise ValueError("Job API must return a list or an object with results/data list.")
        return [raw_job_from_mapping(row, self.name) for row in rows if isinstance(row, dict)]