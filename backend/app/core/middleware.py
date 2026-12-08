"""
NexCareer — Core HTTP Middleware (Phase 12).

Includes SecurityHeadersMiddleware and NoSQLSanitizerMiddleware.
"""
from __future__ import annotations

import json
from typing import TYPE_CHECKING, Any

from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.responses import JSONResponse

if TYPE_CHECKING:
    from fastapi import Request, Response

STRICT_CSP = (
    "default-src 'self'; "
    "script-src 'self'; "
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
    "img-src 'self' data: https:; "
    "font-src 'self' data: https://fonts.gstatic.com; "
    "connect-src 'self' wss: https:; "
    "object-src 'none'; "
    "base-uri 'self'; "
    "frame-ancestors 'none';"
)

DOCS_CSP = (
    "default-src 'self'; "
    "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; "
    "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; "
    "img-src 'self' data: https:; "
    "font-src 'self' data:; "
    "connect-src 'self' wss: https:; "
    "frame-ancestors 'none';"
)

_DOCS_PATHS = {"/docs", "/docs/oauth2-redirect", "/redoc"}


def _find_nosql_operator_key(payload: Any) -> str | None:
    """Recursively scan decoded JSON structures for MongoDB operator keys ($gt, $where, foo.$bar)."""
    if isinstance(payload, dict):
        for key, value in payload.items():
            if isinstance(key, str) and (key.startswith("$") or ".$" in key):
                return key
            nested = _find_nosql_operator_key(value)
            if nested is not None:
                return nested
    elif isinstance(payload, list):
        for item in payload:
            nested = _find_nosql_operator_key(item)
            if nested is not None:
                return nested
    return None


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Enforces essential security headers on all HTTP responses (OWASP recommendations)."""

    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        response = await call_next(request)
        csp = DOCS_CSP if request.url.path in _DOCS_PATHS else STRICT_CSP
        response.headers.setdefault("Content-Security-Policy", csp)
        response.headers.setdefault("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload")
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("X-XSS-Protection", "1; mode=block")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        return response


class NoSQLSanitizerMiddleware(BaseHTTPMiddleware):
    """Rejects query parameters and JSON body keys containing MongoDB operator injection ($where, $gt, etc.)."""

    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        for key in request.query_params:
            if key.startswith("$") or ".$" in key:
                req_id = getattr(request.state, "request_id", "unknown")
                return JSONResponse(
                    status_code=422,
                    content={
                        "error": {
                            "code": "VALIDATION_FAILED",
                            "message": f"Invalid query parameter key '{key}'. Operator injection is rejected.",
                            "request_id": req_id,
                        }
                    },
                )

        content_type = request.headers.get("content-type", "").lower()
        if content_type.startswith("application/json") and request.method in {"POST", "PUT", "PATCH", "DELETE"}:
            raw_body = await request.body()
            if raw_body:
                try:
                    parsed = json.loads(raw_body)
                except (ValueError, TypeError):
                    parsed = None
                bad_key = _find_nosql_operator_key(parsed)
                if bad_key is not None:
                    req_id = getattr(request.state, "request_id", "unknown")
                    return JSONResponse(
                        status_code=422,
                        content={
                            "error": {
                                "code": "VALIDATION_FAILED",
                                "message": f"Invalid JSON key '{bad_key}'. Operator injection is rejected.",
                                "request_id": req_id,
                            }
                        },
                    )

        return await call_next(request)
