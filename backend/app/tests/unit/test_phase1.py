"""
Phase 1 tests — health endpoints, config loading, error handling, RBAC matrix.
"""
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.errors import (
    AccountLocked,
    AIUnavailable,
    AppError,
    Conflict,
    DataInsufficient,
    ExternalProviderError,
    Forbidden,
    NotFound,
    ProfileIncomplete,
    RateLimited,
    Unauthorized,
    UploadInvalid,
    ValidationFailed,
)
from app.core.rbac import Permission, Role, role_has_permission


# ── Config Tests ─────────────────────────────────────────────────────────────


class TestConfig:
    def test_default_settings(self):
        s = Settings(
            _env_file=None,
            JWT_SECRET="test",
            SUPER_ADMIN_PASSWORD="test",
            FIELD_ENCRYPTION_KEY="test",
            AI_INTERNAL_KEY="test",
        )
        assert s.MONGO_DB == "nexcareer"
        assert s.JWT_ALG == "HS256"
        assert s.ACCESS_TTL_MIN == 15
        assert s.REFRESH_TTL_DAYS == 7
        assert s.ACCOUNT_LOCK_THRESHOLD == 5
        assert s.SCRAPER_LINKEDIN_ENABLED is False
        assert s.SCRAPER_ROZEE_ENABLED is True

    @pytest.mark.parametrize("redis_available, expected_status", [(True, 200), (False, 503)])
    def test_readiness_checks_redis(self, redis_available, expected_status):
        from app.api.v1.health import router
        from app.core.deps import get_db, get_redis
        from app.main import app

        class FakeDatabase:
            async def command(self, command):
                return {"ok": 1.0}

        class FakeRedis:
            async def ping(self):
                if not redis_available:
                    raise ConnectionError("Redis unavailable")
                return True

        async def fake_database():
            return FakeDatabase()

        async def fake_redis():
            return FakeRedis()

        app.dependency_overrides[get_db] = fake_database
        app.dependency_overrides[get_redis] = fake_redis
        try:
            client = TestClient(app)
            response = client.get("/api/v1/health/ready")
            assert response.status_code == expected_status
            assert response.json()["checks"]["redis"] == (
                "ok" if redis_available else "down"
            )
        finally:
            app.dependency_overrides.pop(get_db, None)
            app.dependency_overrides.pop(get_redis, None)

    def test_local_dev_readiness_skips_redis(self, monkeypatch):
        from app.core import config
        from app.core.deps import get_db, get_redis
        from app.main import app

        monkeypatch.setattr(config.settings, "LOCAL_DEV", True)

        class FakeDatabase:
            async def command(self, command):
                return {"ok": 1.0}

        async def fake_database():
            return FakeDatabase()

        async def no_redis():
            return None

        app.dependency_overrides[get_db] = fake_database
        app.dependency_overrides[get_redis] = no_redis
        try:
            response = TestClient(app).get("/api/v1/health/ready")
            assert response.status_code == 200
            assert response.json()["checks"]["redis"] == "skipped"
        finally:
            app.dependency_overrides.pop(get_db, None)
            app.dependency_overrides.pop(get_redis, None)

    def test_domain_parsing_from_string(self):
        s = Settings(
            _env_file=None,
            ALLOWED_EMAIL_DOMAINS="a.com, b.org, c.edu",
            JWT_SECRET="test",
            SUPER_ADMIN_PASSWORD="test",
            FIELD_ENCRYPTION_KEY="test",
            AI_INTERNAL_KEY="test",
        )
        assert s.allowed_domains == ["a.com", "b.org", "c.edu"]

    def test_cors_parsing_from_string(self):
        s = Settings(
            _env_file=None,
            CORS_ORIGINS="http://a.com, http://b.com",
            JWT_SECRET="test",
            SUPER_ADMIN_PASSWORD="test",
            FIELD_ENCRYPTION_KEY="test",
            AI_INTERNAL_KEY="test",
        )
        assert s.cors_origins == ["http://a.com", "http://b.com"]


# ── Error Hierarchy Tests ────────────────────────────────────────────────────


class TestErrors:
    def test_base_error(self):
        err = AppError("something went wrong")
        assert err.message == "something went wrong"
        assert err.http_status == 500
        assert err.code == "APP_ERROR"

    def test_all_subclasses(self):
        cases = [
            (ValidationFailed, 422, "VALIDATION_FAILED"),
            (Unauthorized, 401, "UNAUTHORIZED"),
            (Forbidden, 403, "FORBIDDEN"),
            (NotFound, 404, "NOT_FOUND"),
            (Conflict, 409, "CONFLICT"),
            (ProfileIncomplete, 409, "PROFILE_INCOMPLETE"),
            (RateLimited, 429, "RATE_LIMITED"),
            (AIUnavailable, 503, "AI_UNAVAILABLE"),
            (ExternalProviderError, 502, "EXTERNAL_PROVIDER_ERROR"),
            (DataInsufficient, 422, "DATA_INSUFFICIENT"),
            (AccountLocked, 423, "ACCOUNT_LOCKED"),
            (UploadInvalid, 400, "UPLOAD_INVALID"),
        ]
        for cls, status, code in cases:
            err = cls()
            assert err.http_status == status, f"{cls.__name__} status mismatch"
            assert err.code == code, f"{cls.__name__} code mismatch"
            assert isinstance(err, AppError)

    def test_error_with_details(self):
        err = ValidationFailed("bad input", details={"field": "email"})
        assert err.details == {"field": "email"}

    def test_error_override_code(self):
        err = AppError("custom", code="CUSTOM", http_status=418)
        assert err.code == "CUSTOM"
        assert err.http_status == 418


# ── RBAC Tests ───────────────────────────────────────────────────────────────


class TestRBAC:
    def test_student_permissions(self):
        assert role_has_permission(Role.STUDENT, Permission.PROFILE_READ_OWN)
        assert role_has_permission(Role.STUDENT, Permission.PREDICT_RUN)
        assert role_has_permission(Role.STUDENT, Permission.ASSESS_TAKE)
        assert not role_has_permission(Role.STUDENT, Permission.CATALOG_MANAGE)
        assert not role_has_permission(Role.STUDENT, Permission.SCRAPER_MANAGE)
        assert not role_has_permission(Role.STUDENT, Permission.COUNSELOR_OVERRIDE)

    def test_counselor_permissions(self):
        assert role_has_permission(Role.COUNSELOR, Permission.COUNSELOR_VIEW_ASSIGNED)
        assert role_has_permission(Role.COUNSELOR, Permission.COUNSELOR_OVERRIDE)
        assert role_has_permission(Role.COUNSELOR, Permission.MARKET_READ)
        assert role_has_permission(Role.COUNSELOR, Permission.ANALYTICS_READ)
        assert not role_has_permission(Role.COUNSELOR, Permission.CATALOG_MANAGE)
        assert not role_has_permission(Role.COUNSELOR, Permission.PROFILE_WRITE_OWN)

    def test_admin_permissions(self):
        assert role_has_permission(Role.ADMIN, Permission.CATALOG_MANAGE)
        assert role_has_permission(Role.ADMIN, Permission.SYLLABUS_MANAGE)
        assert role_has_permission(Role.ADMIN, Permission.ACCESS_MANAGE)
        assert not role_has_permission(Role.ADMIN, Permission.COUNSELOR_OVERRIDE)
        assert not role_has_permission(Role.ADMIN, Permission.SCRAPER_MANAGE)

    def test_super_admin_has_all_permissions(self):
        for perm in Permission:
            assert role_has_permission(Role.SUPER_ADMIN, perm), f"Super admin missing {perm}"

    def test_role_enum_values(self):
        assert Role.STUDENT == "student"
        assert Role.COUNSELOR == "counselor"
        assert Role.ADMIN == "admin"
        assert Role.SUPER_ADMIN == "super_admin"


# ── Security Tests ───────────────────────────────────────────────────────────


class TestSecurity:
    def test_password_hashing(self):
        from app.core.security import hash_password, verify_password

        hashed = hash_password("test_password_123")
        assert hashed != "test_password_123"
        assert verify_password("test_password_123", hashed)
        assert not verify_password("wrong_password", hashed)

    def test_access_token_creation_and_decode(self):
        from app.core.security import create_access_token, decode_token

        token = create_access_token("user123", "student")
        payload = decode_token(token, expected_type="access")
        assert payload["sub"] == "user123"
        assert payload["role"] == "student"
        assert payload["type"] == "access"

    def test_refresh_token_creation_and_decode(self):
        from app.core.security import create_refresh_token, decode_token

        token = create_refresh_token("user123", jti="jti-abc", family="fam-1")
        payload = decode_token(token, expected_type="refresh")
        assert payload["sub"] == "user123"
        assert payload["jti"] == "jti-abc"
        assert payload["family"] == "fam-1"

    def test_decode_wrong_type_raises(self):
        from app.core.security import create_access_token, decode_token

        token = create_access_token("user123", "student")
        with pytest.raises(Unauthorized):
            decode_token(token, expected_type="refresh")

    def test_decode_invalid_token_raises(self):
        from app.core.security import decode_token

        with pytest.raises(Unauthorized):
            decode_token("not.a.valid.token")


# ── Event Bus Tests ──────────────────────────────────────────────────────────


class TestEventBus:
    @pytest.mark.asyncio
    async def test_emit_calls_handler(self):
        from app.core.events import EventBus

        bus = EventBus()
        received = []

        @bus.on("test.event")
        async def handler(data):
            received.append(data)

        await bus.emit("test.event", {"key": "value"})
        assert len(received) == 1
        assert received[0]["key"] == "value"

    @pytest.mark.asyncio
    async def test_handler_error_does_not_propagate(self):
        from app.core.events import EventBus

        bus = EventBus()

        @bus.on("bad.event")
        async def bad_handler(data):
            raise ValueError("boom")

        # Should not raise
        await bus.emit("bad.event", {})

    def test_registered_events(self):
        from app.core.events import EventBus

        bus = EventBus()

        @bus.on("a.event")
        async def h1(data):
            pass

        @bus.on("b.event")
        async def h2(data):
            pass

        assert sorted(bus.registered_events) == ["a.event", "b.event"]
