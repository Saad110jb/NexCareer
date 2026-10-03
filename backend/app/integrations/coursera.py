from __future__ import annotations

from typing import Any
from urllib.parse import quote_plus

from app.core.config import settings
from app.integrations.base_provider import CourseProvider, normalize_course


class CourseraProvider(CourseProvider):
    name = "coursera"

    async def _search(self, query: str, limit: int) -> list[dict[str, Any]]:
        if not settings.COURSERA_API_KEY:
            return []
        response = await self.client.get(
            "https://api.coursera.org/api/courses.v1",
            params={
                "q": "search",
                "query": query,
                "limit": limit,
                "fields": "name,description,photoUrl,slug,partnerIds",
            },
            headers={"Authorization": f"Bearer {settings.COURSERA_API_KEY}"},
        )
        response.raise_for_status()
        data = response.json()
        rows = data.get("elements", [])
        if not isinstance(rows, list):
            raise ValueError("Coursera response elements must be a list")
        return [
            normalize_course(
                self.name,
                {
                    "id": row["id"],
                    "title": row["name"],
                    "url": (
                        "https://www.coursera.org/learn/"
                        f"{row.get('slug') or quote_plus(row['name'])}"
                    ),
                    "description": row.get("description", ""),
                },
            )
            for row in rows
            if row.get("id") and row.get("name")
        ]
