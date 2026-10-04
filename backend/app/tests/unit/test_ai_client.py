from __future__ import annotations

import httpx
import pytest

from app.core.errors import AIUnavailable
from app.services.ai_client import AIEngineClient


@pytest.mark.asyncio
async def test_ai_client_retries_then_succeeds():
    calls = 0

    async def handler(_request):
        nonlocal calls
        calls += 1
        if calls == 1:
            return httpx.Response(503)
        return httpx.Response(200, json={"result": "ready"})

    client = AIEngineClient(retries=1, transport=httpx.MockTransport(handler))
    try:
        assert await client.post("/v1/test", {}, fallback=None) == {"result": "ready"}
        assert calls == 2
    finally:
        await client.close()


@pytest.mark.asyncio
async def test_ai_client_opens_circuit_and_uses_fallback():
    calls = 0

    async def handler(_request):
        nonlocal calls
        calls += 1
        return httpx.Response(503)

    client = AIEngineClient(
        retries=0,
        failure_threshold=1,
        reset_after_seconds=60,
        transport=httpx.MockTransport(handler),
    )
    try:
        first = await client.post("/v1/test", {}, fallback={"stale": True})
        second = await client.post("/v1/test", {}, fallback={"cached": True})
        assert first == {"stale": True}
        assert second == {"cached": True}
        assert calls == 1
    finally:
        await client.close()


@pytest.mark.asyncio
async def test_ai_client_raises_when_no_fallback_exists():
    async def handler(_request):
        return httpx.Response(503)

    client = AIEngineClient(retries=0, transport=httpx.MockTransport(handler))
    try:
        with pytest.raises(AIUnavailable):
            await client.post("/v1/test", {}, fallback=None)
    finally:
        await client.close()
