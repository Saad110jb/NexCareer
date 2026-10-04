from __future__ import annotations

from email.message import EmailMessage
from typing import TYPE_CHECKING

import aiosmtplib
import structlog
from fastapi import APIRouter, Depends, Request, Response, status

from app.core.config import settings
from app.core.deps import get_current_user, get_db
from app.core.errors import Unauthorized
from app.core.rate_limit import limiter
from app.services import auth_service

if TYPE_CHECKING:
    from motor.motor_asyncio import AsyncIOMotorDatabase

    from app.schemas.auth import (
        EmailRequest,
        LoginRequest,
        PasswordRequest,
        RegisterRequest,
        ResetPasswordRequest,
    )

logger = structlog.get_logger("nexcareer.auth")
router = APIRouter(prefix="/auth", tags=["auth"])
REFRESH_COOKIE = "nexcareer_refresh"


def _set_refresh_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        REFRESH_COOKIE,
        token,
        max_age=settings.REFRESH_TTL_DAYS * 24 * 60 * 60,
        httponly=True,
        secure=True,
        samesite="strict",
        path="/api/v1/auth",
    )


@router.post("/register", status_code=status.HTTP_201_CREATED)
@limiter.limit("5/minute")
async def register(
    request: Request,
    payload: RegisterRequest,
    response: Response,
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    result = await auth_service.register(
        db,
        email=payload.email,
        password=payload.password,
        full_name=payload.full_name,
        roll_no=payload.roll_no,
    )
    if result["status"] == "pending_approval":
        response.status_code = status.HTTP_202_ACCEPTED
        return {"status": "pending_approval"}
    return {"status": "registered", "user": result["user"]}


@router.post("/login")
@limiter.limit("5/minute")
async def login(
    request: Request,
    payload: LoginRequest,
    response: Response,
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    user = await auth_service.authenticate(db, payload.email, payload.password)
    access, refresh = await auth_service.issue_tokens(db, user)
    _set_refresh_cookie(response, refresh)
    return {"access_token": access, "token_type": "bearer", "user": auth_service.public_user(user)}


@router.post("/refresh")
async def refresh(request: Request, response: Response, db=Depends(get_db)):
    token = request.cookies.get(REFRESH_COOKIE)
    if not token:
        raise Unauthorized("Refresh cookie is missing.")
    user, access, new_refresh = await auth_service.rotate_refresh(db, token)
    _set_refresh_cookie(response, new_refresh)
    return {"access_token": access, "token_type": "bearer", "user": auth_service.public_user(user)}


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(
    request: Request,
    response: Response,
    user=Depends(get_current_user),
    db=Depends(get_db),
):
    token = request.cookies.get(REFRESH_COOKIE)
    if token:
        await auth_service.revoke_refresh(db, token)
    response.delete_cookie(REFRESH_COOKIE, path="/api/v1/auth", secure=True, httponly=True, samesite="strict")


@router.get("/me")
async def me(user=Depends(get_current_user)):
    return auth_service.public_user(user)


@router.post("/change-password", status_code=status.HTTP_204_NO_CONTENT)
async def change_password(
    payload: PasswordRequest,
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    await auth_service.change_password(db, user, payload.current_password, payload.new_password)


@router.post("/forgot-password", status_code=status.HTTP_202_ACCEPTED)
@limiter.limit("5/minute")
async def forgot_password(request: Request, payload: EmailRequest, db=Depends(get_db)):
    token = await auth_service.create_password_reset(db, payload.email)
    if token:
        message = EmailMessage()
        message["From"] = settings.SMTP_FROM
        message["To"] = payload.email
        message["Subject"] = "NexCareer password reset"
        message.set_content(f"Use this single-use reset token within 30 minutes: {token}")
        try:
            await aiosmtplib.send(
                message,
                hostname=settings.SMTP_HOST,
                port=settings.SMTP_PORT,
                username=settings.SMTP_USER or None,
                password=settings.SMTP_PASS or None,
                start_tls=False,
                use_tls=False,
            )
        except Exception:
            logger.exception("password_reset_email_failed")
    return {"message": "If the account exists, password reset instructions were sent."}


@router.post("/reset-password", status_code=status.HTTP_204_NO_CONTENT)
async def reset_password(
    payload: ResetPasswordRequest,
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    await auth_service.reset_password(db, payload.token, payload.new_password)
