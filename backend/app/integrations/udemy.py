from __future__ import annotations

import base64
from typing import Any

from app.core.config import settings
from app.integrations.base_provider import CourseProvider, normalize_course


class UdemyProvider(CourseProvider):
    name = "udemy"

    async def _search(self, query: str, limit: int) -> list[dict[str, Any]]:
        if not settings.UDEMY_CLIENT_ID or not settings.UDEMY_CLIENT_SECRET:
            return []
        token = base64.b64encode(
            f"{settings.UDEMY_CLIENT_ID}:{settings.UDEMY_CLIENT_SECRET}".encode()
        ).decode()
        response = await self.client.get(
            "https://www.udemy.com/api-2.0/courses/",
            params={
                "search": query,
                "page_size": limit,
                "fields[course]": "title,url,headline,visible_instructors,rating,duration",
            },
            headers={"Authorization": f"Basic {token}"},
        )
        response.raise_for_status()
        data = response.json()
        rows = data.get("results", [])
        if not isinstance(rows, list):
            raise ValueError("Udemy response results must be a list")
        return [
            normalize_course(
                self.name,
                {
                    "id": row["id"],
                    "title": row["title"],
                    "url": row["url"],
                    "description": row.get("headline", ""),
                    "rating": row.get("rating", 0),
                    "duration": row.get("content_info", ""),
                    "level": row.get("instructional_level", ""),
                    "price": row.get("price"),
                },
            )
            for row in rows
            if row.get("id") and row.get("title") and row.get("url")
        ]
