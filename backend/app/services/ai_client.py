from __future__ import annotations

import asyncio
import random
import time
from typing import TYPE_CHECKING, Any

import httpx

from app.core.config import settings
from app.core.errors import AIUnavailable

from datetime import date, datetime
from bson import ObjectId

if TYPE_CHECKING:
    from collections.abc import Callable


def _json_safe(value: Any) -> Any:
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if isinstance(value, ObjectId):
        return str(value)
    if isinstance(value, dict):
        return {k: _json_safe(v) for k, v in value.items()}
    if isinstance(value, (list, tuple, set)):
        return [_json_safe(v) for v in value]
    return value


class AIEngineClient:
    def __init__(
        self,
        *,
        base_url: str | None = None,
        api_key: str | None = None,
        timeout: float | None = None,
        retries: int | None = None,
        failure_threshold: int = 3,
        reset_after_seconds: float = 20,
        transport: httpx.AsyncBaseTransport | None = None,
    ):
        self._client = httpx.AsyncClient(
            base_url=base_url or settings.AI_ENGINE_URL,
            timeout=timeout or settings.AI_TIMEOUT_S,
            headers={"X-Internal-Key": api_key or settings.AI_INTERNAL_KEY},
            transport=transport,
        )
        self._retries = settings.AI_RETRIES if retries is None else retries
        self._failure_threshold = failure_threshold
        self._reset_after_seconds = reset_after_seconds
        self._failures = 0
        self._opened_until = 0.0

    async def close(self) -> None:
        await self._client.aclose()

    async def post(
        self,
        path: str,
        payload: dict[str, Any],
        *,
        fallback: Any | Callable[[], Any] | None = None,
    ) -> Any:
        if time.monotonic() < self._opened_until:
            return self._fallback_or_raise(fallback, "AI circuit is open.")

        safe_payload = _json_safe(payload)
        error: Exception | None = None
        for attempt in range(self._retries + 1):
            try:
                response = await self._client.post(path, json=safe_payload)
                response.raise_for_status()
                self._failures = 0
                self._opened_until = 0
                return response.json()
            except (httpx.HTTPError, ValueError, TypeError) as exc:
                error = exc
                if attempt < self._retries:
                    delay = min(0.2 * (2**attempt), 2.0) + random.random() * 0.05
                    await asyncio.sleep(delay)

        self._failures += 1
        if self._failures >= self._failure_threshold:
            self._opened_until = time.monotonic() + self._reset_after_seconds
        return self._fallback_or_raise(fallback, str(error or "AI request failed."))

    async def interests(self, text: str, taxonomy: list[dict[str, Any]] | None = None) -> dict[str, Any]:
        return await self.post(
            "/v1/interests/extract",
            {"text": text, "taxonomy": taxonomy or []},
            fallback={"suggested_tags": [], "needs_more_detail": True, "fallback": "manual_picker"},
        )

    async def prediction(
        self, profile: dict[str, Any], cached: dict[str, Any] | None = None
    ) -> dict[str, Any]:
        fallback = {**cached, "stale": True} if cached else None
        return await self.post("/v1/career/predict", {"profile": profile}, fallback=fallback)

    async def gap(self, payload: dict[str, Any]) -> dict[str, Any]:
        return await self.post(
            "/v1/gap/compute",
            payload,
            fallback={"required": [], "coverage_pct": 0, "confidence_note": "course_title_only"},
        )

    async def recommendations(self, payload: dict[str, Any], cached: dict[str, Any] | None = None):
        return await self.post(
            "/v1/recommend/electives",
            payload,
            fallback=cached or {"items": [], "fallback": "popularity_by_domain"},
        )

    @staticmethod
    def _fallback_or_raise(fallback: Any | Callable[[], Any] | None, message: str):
        if fallback is None:
            raise AIUnavailable(message)
        return fallback() if callable(fallback) else fallback
