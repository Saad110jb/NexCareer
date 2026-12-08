from __future__ import annotations

from typing import Any

import pytest
from httpx import ASGITransport, AsyncClient
from mongomock_motor import AsyncMongoMockClient

from app.api.v1.auth import CSRF_COOKIE, CSRF_HEADER, REFRESH_COOKIE
from app.core.deps import get_db
from app.core.middleware import STRICT_CSP
from app.core.security import hash_password
from app.main import app


@pytest.fixture
async def security_client():
    client = AsyncMongoMockClient()
    db = client["nexcareer_security_test"]

    async def _override_db():
        return db

    app.dependency_overrides[get_db] = _override_db
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="https://testserver") as ac:
            yield ac, db
    finally:
        app.dependency_overrides.pop(get_db, None)


async def _seed_user(db: Any, email: str = "student@nu.edu.pk", password: str = "StrongPass123!") -> None:
    await db.users.insert_one(
        {
            "email": email,
            "password_hash": hash_password(password),
            "full_name": "Test Student",
            "role": "student",
            "is_active": True,
            "failed_attempts": 0,
            "locked_until": None,
            "refresh_token_family": [],
        }
    )


@pytest.mark.asyncio
async def test_login_sets_hardened_refresh_and_csrf_cookies(security_client):
    ac, db = security_client
    await _seed_user(db)

    res = await ac.post(
        "/api/v1/auth/login",
        json={"email": "student@nu.edu.pk", "password": "StrongPass123!"},
    )
    assert res.status_code == 200

    set_cookies = res.headers.get_list("set-cookie")
    refresh_header = next(c for c in set_cookies if c.startswith(f"{REFRESH_COOKIE}="))
    csrf_header = next(c for c in set_cookies if c.startswith(f"{CSRF_COOKIE}="))

    assert "HttpOnly" in refresh_header
    assert "Secure" in refresh_header
    assert "SameSite=strict" in refresh_header
    assert "Path=/api/v1/auth" in refresh_header

    assert "HttpOnly" not in csrf_header
    assert "Secure" in csrf_header
    assert "SameSite=strict" in csrf_header
    assert "Path=/" in csrf_header


@pytest.mark.asyncio
async def test_refresh_enforces_origin_and_double_submit_csrf(security_client):
    ac, db = security_client
    await _seed_user(db)

    login_res = await ac.post(
        "/api/v1/auth/login",
        json={"email": "student@nu.edu.pk", "password": "StrongPass123!"},
    )
    assert login_res.status_code == 200
    csrf_token = login_res.cookies.get(CSRF_COOKIE)
    assert csrf_token

    # Missing Origin/Referer -> 403
    res_no_origin = await ac.post("/api/v1/auth/refresh", headers={CSRF_HEADER: csrf_token})
    assert res_no_origin.status_code == 403

    # Untrusted Origin -> 403
    res_bad_origin = await ac.post(
        "/api/v1/auth/refresh",
        headers={"Origin": "https://evil.example", CSRF_HEADER: csrf_token},
    )
    assert res_bad_origin.status_code == 403

    # Missing CSRF header -> 403
    res_no_csrf = await ac.post(
        "/api/v1/auth/refresh",
        headers={"Origin": "http://localhost:5173"},
    )
    assert res_no_csrf.status_code == 403

    # Mismatched CSRF header -> 403
    res_wrong_csrf = await ac.post(
        "/api/v1/auth/refresh",
        headers={"Origin": "http://localhost:5173", CSRF_HEADER: "wrong-token"},
    )
    assert res_wrong_csrf.status_code == 403

    # Valid Origin + matching CSRF token -> 200 and rotates CSRF cookie
    res_ok = await ac.post(
        "/api/v1/auth/refresh",
        headers={"Origin": "http://localhost:5173", CSRF_HEADER: csrf_token},
    )
    assert res_ok.status_code == 200
    assert "access_token" in res_ok.json()
    new_csrf = res_ok.cookies.get(CSRF_COOKIE)
    assert new_csrf and new_csrf != csrf_token


@pytest.mark.asyncio
async def test_strict_csp_and_frame_headers_on_api_routes(security_client):
    ac, _ = security_client

    res = await ac.get("/api/v1/health/live")
    assert res.status_code == 200
    csp = res.headers.get("content-security-policy", "")
    assert csp == STRICT_CSP
    assert "script-src 'self';" in csp
    assert "script-src 'self' 'unsafe-inline'" not in csp
    assert res.headers.get("x-frame-options") == "DENY"


@pytest.mark.asyncio
async def test_nosql_sanitizer_blocks_query_and_nested_json_operators(security_client):
    ac, _ = security_client

    # Query param injection
    q_res = await ac.get("/api/v1/health/live?$where=1")
    assert q_res.status_code == 422
    assert q_res.json()["error"]["code"] == "VALIDATION_FAILED"

    # Top-level JSON operator
    top_res = await ac.post("/api/v1/auth/login", json={"$gt": ""})
    assert top_res.status_code == 422
    assert top_res.json()["error"]["code"] == "VALIDATION_FAILED"

    # Nested JSON operator
    nested_res = await ac.post(
        "/api/v1/auth/login",
        json={"email": "student@nu.edu.pk", "password": {"$ne": ""}},
    )
    assert nested_res.status_code == 422
    assert nested_res.json()["error"]["code"] == "VALIDATION_FAILED"

    # List-nested dotted operator
    list_res = await ac.post(
        "/api/v1/auth/login",
        json={"items": [{"profile.$where": "true"}]},
    )
    assert list_res.status_code == 422
    assert list_res.json()["error"]["code"] == "VALIDATION_FAILED"


@pytest.mark.asyncio
async def test_cors_explicit_methods_and_headers(security_client):
    ac, _ = security_client

    preflight = await ac.options(
        "/api/v1/auth/refresh",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "X-CSRF-Token, Content-Type",
        },
    )
    assert preflight.status_code == 200
    assert preflight.headers.get("access-control-allow-origin") == "http://localhost:5173"
    assert preflight.headers.get("access-control-allow-credentials") == "true"
    allowed_methods = preflight.headers.get("access-control-allow-methods", "")
    assert "*" not in allowed_methods
    assert "POST" in allowed_methods
