from __future__ import annotations

import asyncio
import time
from abc import ABC, abstractmethod
from typing import Any

import httpx


class CourseProvider(ABC):
    name: str

    def __init__(self, *, transport: httpx.AsyncBaseTransport | None = None) -> None:
        self.client = httpx.AsyncClient(timeout=6.0, transport=transport)
        self.failures: list[float] = []
        self.open_until = 0.0
        self.last_request = 0.0

    async def close(self) -> None:
        await self.client.aclose()

    async def search(
        self, skills: list[str], domain_tags: list[str], limit: int = 10
    ) -> list[dict[str, Any]]:
        if time.monotonic() < self.open_until:
            raise RuntimeError(f"{self.name} circuit is open")
        query = " ".join(dict.fromkeys(skills or domain_tags))
        if not query:
            return []
        await asyncio.sleep(max(0.0, 1.0 - (time.monotonic() - self.last_request)))
        self.last_request = time.monotonic()
        error: Exception | None = None
        for attempt in range(3):
            try:
                results = await self._search(query, limit)
                self.failures.clear()
                return results
            except (httpx.HTTPError, ValueError, KeyError, TypeError) as exc:
                error = exc
                if attempt < 2:
                    await asyncio.sleep(0.15 * (attempt + 1))
        now = time.monotonic()
        self.failures = [stamp for stamp in self.failures if now - stamp < 60]
        self.failures.append(now)
        if len(self.failures) >= 5:
            self.open_until = now + 120
        raise RuntimeError(f"{self.name} search failed") from error

    @abstractmethod
    async def _search(self, query: str, limit: int) -> list[dict[str, Any]]:
        raise NotImplementedError


def normalize_course(provider: str, item: dict[str, Any]) -> dict[str, Any]:
    return {
        "provider": provider,
        "external_id": str(item["id"]),
        "title": str(item["title"]).strip(),
        "url": str(item["url"]),
        "description": str(item.get("description") or "")[:4000],
        "skills": list(item.get("skills") or []),
        "rating": max(0.0, min(5.0, float(item.get("rating") or 0))),
        "duration": str(item.get("duration") or ""),
        "level": str(item.get("level") or ""),
        "price": item.get("price"),
    }
