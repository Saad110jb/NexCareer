"""
NexCareer — Error hierarchy and exception handlers (Section 15).

Every application error extends AppError. Global handlers convert to the uniform
response body ``{error: {code, message, details, request_id}}``.
Stack traces are never leaked to clients.
"""
from __future__ import annotations

from typing import TYPE_CHECKING, Any

from fastapi.responses import JSONResponse

if TYPE_CHECKING:
    from fastapi import Request

# ── Base ─────────────────────────────────────────────────────────────────────


class AppError(Exception):
    """Base application error."""

    code: str = "APP_ERROR"
    http_status: int = 500
    message: str = "An unexpected error occurred."

    def __init__(
        self,
        message: str | None = None,
        details: Any = None,
        *,
        code: str | None = None,
        http_status: int | None = None,
    ) -> None:
        self.message = message or self.__class__.message
        self.details = details
        if code:
            self.code = code
        if http_status:
            self.http_status = http_status
        super().__init__(self.message)


# ── Concrete errors ─────────────────────────────────────────────────────────


class ValidationFailed(AppError):
    code = "VALIDATION_FAILED"
    http_status = 422
    message = "Validation failed."


class Unauthorized(AppError):
    code = "UNAUTHORIZED"
    http_status = 401
    message = "Authentication required."


class Forbidden(AppError):
    code = "FORBIDDEN"
    http_status = 403
    message = "You do not have permission to perform this action."


class NotFound(AppError):
    code = "NOT_FOUND"
    http_status = 404
    message = "Resource not found."


class Conflict(AppError):
    code = "CONFLICT"
    http_status = 409
    message = "Resource conflict."


class ProfileIncomplete(AppError):
    code = "PROFILE_INCOMPLETE"
    http_status = 409
    message = "Profile does not meet minimum completeness requirements."


class RateLimited(AppError):
    code = "RATE_LIMITED"
    http_status = 429
    message = "Too many requests. Please try again later."


class AIUnavailable(AppError):
    code = "AI_UNAVAILABLE"
    http_status = 503
    message = "AI service is temporarily unavailable."


class ExternalProviderError(AppError):
    code = "EXTERNAL_PROVIDER_ERROR"
    http_status = 502
    message = "External provider returned an error."


class DataInsufficient(AppError):
    code = "DATA_INSUFFICIENT"
    http_status = 422
    message = "Insufficient data to perform this operation."


class AccountLocked(AppError):
    code = "ACCOUNT_LOCKED"
    http_status = 423
    message = "Account is temporarily locked due to too many failed attempts."


class UploadInvalid(AppError):
    code = "UPLOAD_INVALID"
    http_status = 400
    message = "Uploaded file is invalid."


# ── Exception handlers (register in main.py lifespan) ───────────────────────


def _get_request_id(request: Request) -> str:
    return getattr(request.state, "request_id", "unknown")


async def app_error_handler(request: Request, exc: AppError) -> JSONResponse:
    """Handle all AppError subclasses."""
    import structlog

    logger = structlog.get_logger("nexcareer.errors")
    logger.warning(
        "app_error",
        code=exc.code,
        status=exc.http_status,
        message=exc.message,
        request_id=_get_request_id(request),
    )
    body: dict[str, Any] = {
        "error": {
            "code": exc.code,
            "message": exc.message,
            "request_id": _get_request_id(request),
        }
    }
    if exc.details is not None:
        body["error"]["details"] = exc.details
    return JSONResponse(status_code=exc.http_status, content=body)


async def unhandled_error_handler(request: Request, exc: Exception) -> JSONResponse:
    """Catch-all for unhandled exceptions. Never leak stack traces."""
    import structlog

    logger = structlog.get_logger("nexcareer.errors")
    request_id = _get_request_id(request)
    logger.error(
        "unhandled_exception",
        exc_type=type(exc).__name__,
        exc_message=str(exc),
        request_id=request_id,
        exc_info=True,
    )
    return JSONResponse(
        status_code=500,
        content={
            "error": {
                "code": "INTERNAL_ERROR",
                "message": "An unexpected error occurred.",
                "request_id": request_id,
            }
        },
    )
