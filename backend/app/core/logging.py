"""
NexCareer — Structured JSON logging (Section 16).

Uses structlog with JSON rendering, request-id propagation, and PII redaction.
"""
from __future__ import annotations

import logging
import re
import uuid
from typing import TYPE_CHECKING

import structlog
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint

if TYPE_CHECKING:
    from fastapi import Request, Response

# ── PII patterns to redact ───────────────────────────────────────────────────

_PII_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r'"password"\s*:\s*"[^"]*"', re.IGNORECASE), '"password":"[REDACTED]"'),
    (re.compile(r'"token"\s*:\s*"[^"]*"', re.IGNORECASE), '"token":"[REDACTED]"'),
    (re.compile(r'"refresh_token"\s*:\s*"[^"]*"', re.IGNORECASE), '"refresh_token":"[REDACTED]"'),
    (
        re.compile(r"[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+"),
        "[EMAIL_REDACTED]",
    ),
]


def _redact_pii(_logger: object, _method: str, event_dict: dict) -> dict:  # type: ignore[type-arg]
    """Processor that scrubs known PII patterns from log event strings."""
    msg = event_dict.get("event", "")
    if isinstance(msg, str):
        for pattern, replacement in _PII_PATTERNS:
            msg = pattern.sub(replacement, msg)
        event_dict["event"] = msg
    return event_dict


# ── Configure structlog ──────────────────────────────────────────────────────


def setup_logging(log_level: str = "INFO") -> None:
    """Initialise structlog and stdlib logging for the whole process."""
    structlog.configure(
        processors=[
            structlog.contextvars.merge_contextvars,
            structlog.stdlib.filter_by_level,
            structlog.stdlib.add_logger_name,
            structlog.stdlib.add_log_level,
            structlog.processors.TimeStamper(fmt="iso"),
            structlog.processors.StackInfoRenderer(),
            structlog.processors.format_exc_info,
            _redact_pii,
            structlog.processors.UnicodeDecoder(),
            structlog.processors.JSONRenderer(),
        ],
        context_class=dict,
        logger_factory=structlog.stdlib.LoggerFactory(),
        wrapper_class=structlog.stdlib.BoundLogger,
        cache_logger_on_first_use=True,
    )

    # Route stdlib logging through structlog
    logging.basicConfig(format="%(message)s", level=getattr(logging, log_level.upper(), logging.INFO))

    # Quiet noisy third-party loggers
    for name in ("uvicorn.access", "motor", "httpx", "httpcore"):
        logging.getLogger(name).setLevel(logging.WARNING)


# ── Request-ID middleware ────────────────────────────────────────────────────


class RequestIDMiddleware(BaseHTTPMiddleware):
    """Attach a unique request_id to every request for log correlation."""

    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        request_id = request.headers.get("X-Request-ID", str(uuid.uuid4()))
        request.state.request_id = request_id

        # Bind to structlog context for the duration of the request
        structlog.contextvars.clear_contextvars()
        structlog.contextvars.bind_contextvars(request_id=request_id)

        response = await call_next(request)
        response.headers["X-Request-ID"] = request_id
        return response
