"""
NexCareer — Core HTTP Middleware (Phase 12).

Includes SecurityHeadersMiddleware and NoSQLSanitizerMiddleware.
"""
from __future__ import annotations

from typing import TYPE_CHECKING

from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.responses import JSONResponse

if TYPE_CHECKING:
    from fastapi import Request, Response


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Enforces essential security headers on all HTTP responses (OWASP recommendations)."""

    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        response = await call_next(request)
        response.headers.setdefault(
            "Content-Security-Policy",
            "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; "
            "img-src 'self' data: https:; font-src 'self' data:; connect-src 'self' wss: https:; "
            "frame-ancestors 'none';",
        )
        response.headers.setdefault("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload")
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("X-XSS-Protection", "1; mode=block")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        return response


class NoSQLSanitizerMiddleware(BaseHTTPMiddleware):
    """Rejects request query parameters that contain MongoDB operator injection keys ($where, $gt, etc.)."""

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
        return await call_next(request)
