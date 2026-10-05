"""
NexCareer — Security utilities (Section 14).

Password hashing (Argon2id), JWT creation/verification, and refresh-token rotation.
"""
from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any

from jose import JWTError, jwt  # type: ignore[import-untyped]
from passlib.context import CryptContext  # type: ignore[import-untyped]

from app.core.config import settings
from app.core.errors import Unauthorized

# ── Password hashing ────────────────────────────────────────────────────────

pwd_context = CryptContext(schemes=["argon2"], deprecated="auto")


def hash_password(password: str) -> str:
    """Hash a plaintext password with Argon2id."""
    return pwd_context.hash(password)


def verify_password(plain: str, hashed: str) -> bool:
    """Verify a plaintext password against an Argon2id hash."""
    return pwd_context.verify(plain, hashed)


# ── JWT ──────────────────────────────────────────────────────────────────────


def create_access_token(
    subject: str,
    role: str,
    extra: dict[str, Any] | None = None,
) -> str:
    """Create a short-lived access token."""
    now = datetime.now(UTC)
    payload: dict[str, Any] = {
        "sub": subject,
        "role": role,
        "type": "access",
        "iat": now,
        "exp": now + timedelta(minutes=settings.ACCESS_TTL_MIN),
    }
    if extra:
        payload.update(extra)
    return jwt.encode(payload, settings.JWT_SECRET, algorithm=settings.JWT_ALG)


def create_refresh_token(
    subject: str,
    jti: str,
    family: str | None = None,
) -> str:
    """Create a long-lived refresh token with a unique jti for reuse detection."""
    now = datetime.now(UTC)
    payload: dict[str, Any] = {
        "sub": subject,
        "jti": jti,
        "type": "refresh",
        "iat": now,
        "exp": now + timedelta(days=settings.REFRESH_TTL_DAYS),
    }
    if family:
        payload["family"] = family
    return jwt.encode(payload, settings.JWT_SECRET, algorithm=settings.JWT_ALG)


def decode_token(token: str, *, expected_type: str = "access") -> dict[str, Any]:
    """Decode and validate a JWT. Raises Unauthorized on any failure."""
    try:
        payload = jwt.decode(token, settings.JWT_SECRET, algorithms=[settings.JWT_ALG])
    except JWTError as exc:
        raise Unauthorized("Invalid or expired token.") from exc

    if payload.get("type") != expected_type:
        raise Unauthorized(f"Expected token type '{expected_type}'.")

    return payload


# ── Field encryption (Fernet) ────────────────────────────────────────────────


def _get_fernet() -> Any:
    import base64
    import hashlib

    from cryptography.fernet import Fernet

    key = base64.urlsafe_b64encode(hashlib.sha256(settings.JWT_SECRET.encode()).digest())
    return Fernet(key)


def encrypt_field(plaintext: str) -> str:
    """Encrypt a sensitive field using Fernet."""
    if not plaintext:
        return ""
    try:
        return _get_fernet().encrypt(plaintext.encode("utf-8")).decode("utf-8")
    except Exception:
        return plaintext


def decrypt_field(ciphertext: str) -> str:
    """Decrypt a sensitive field using Fernet, fallback to raw string if unencrypted."""
    if not ciphertext:
        return ""
    try:
        return _get_fernet().decrypt(ciphertext.encode("utf-8")).decode("utf-8")
    except Exception:
        return ciphertext

