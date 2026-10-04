"""
NexCareer — Event bus (Section 9).

Lightweight event bus backed by Redis Streams. Handlers are registered via
``@event_bus.on("event.name")`` and dispatched idempotently.
"""
from __future__ import annotations

import asyncio
import json
from collections import defaultdict
from collections.abc import Callable, Coroutine
from datetime import UTC, datetime
from typing import Any

import structlog

logger = structlog.get_logger("nexcareer.events")

# Type alias for event handlers
EventHandler = Callable[[dict[str, Any]], Coroutine[Any, Any, None]]


class EventBus:
    """
    In-process event bus with Redis Streams fan-out for multi-replica support.

    Phase 1: in-process dispatch only; Redis integration added in Phase 10.
    """

    def __init__(self) -> None:
        self._handlers: dict[str, list[EventHandler]] = defaultdict(list)
        self._redis = None
        self._local_connections: dict[str, set[Any]] = defaultdict(set)

    def on(self, event_type: str) -> Callable[[EventHandler], EventHandler]:
        """Decorator to register a handler for an event type."""

        def _register(handler: EventHandler) -> EventHandler:
            self._handlers[event_type].append(handler)
            logger.info("event_handler_registered", event_name=event_type, handler=handler.__name__)
            return handler

        return _register

    async def emit(self, event_type: str, data: dict[str, Any]) -> None:
        """Persist a domain event and fan it out locally to registered handlers."""
        envelope = dict(data)
        envelope["_event_type"] = event_type
        envelope["_emitted_at"] = datetime.now(UTC).isoformat()
        dedupe_key = envelope.get("dedupe_key")
        if self._redis is not None:
            if dedupe_key and not await self._redis.set(
                f"event:dedupe:{dedupe_key}", "1", nx=True, ex=7 * 24 * 60 * 60
            ):
                return
            await self._redis.xadd(
                "nexcareer:events",
                {"event_type": event_type, "data": json.dumps(envelope, default=str)},
                maxlen=100_000,
                approximate=True,
            )

        handlers = self._handlers.get(event_type, [])
        if not handlers:
            logger.debug("event_no_handlers", event_name=event_type)
            return

        logger.info("event_emitting", event_name=event_type, handler_count=len(handlers))
        tasks = []
        for handler in handlers:
            tasks.append(self._safe_call(handler, event_type, envelope))
        await asyncio.gather(*tasks)

    async def publish_user(self, user_id: str, event: dict[str, Any]) -> None:
        payload = json.dumps(event, default=str)
        if self._redis is not None:
            await self._redis.publish(f"user:{user_id}", payload)
            return
        for connection in tuple(self._local_connections.get(user_id, set())):
            try:
                await connection.send_text(payload)
            except Exception:
                self._local_connections[user_id].discard(connection)

    def add_local_connection(self, user_id: str, connection: Any) -> None:
        self._local_connections[user_id].add(connection)

    def remove_local_connection(self, user_id: str, connection: Any) -> None:
        self._local_connections[user_id].discard(connection)

    async def _safe_call(
        self, handler: EventHandler, event_type: str, data: dict[str, Any]
    ) -> None:
        """Call a handler, catching and logging exceptions."""
        try:
            await handler(data)
        except Exception:
            logger.error(
                "event_handler_error",
                event_name=event_type,
                handler=handler.__name__,
                exc_info=True,
            )

    def set_redis(self, redis_client: Any) -> None:
        """Attach Redis for cross-replica fan-out (Phase 10)."""
        self._redis = redis_client

    @property
    def registered_events(self) -> list[str]:
        """Return list of event types with handlers."""
        return list(self._handlers.keys())


# Singleton
event_bus = EventBus()
