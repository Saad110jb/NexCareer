from __future__ import annotations

import pytest
from mongomock_motor import AsyncMongoMockClient

from app.core.errors import AccountLocked, Unauthorized
from app.core.security import decode_token
from app.services import auth_service


@pytest.fixture
def database():
    client = AsyncMongoMockClient()
    return client["auth_test"]


@pytest.mark.asyncio
async def test_unlisted_registration_creates_pending_request(database):
    result = await auth_service.register(
        database,
        email="new.student@nu.edu.pk",
        password="correct-horse-battery",
        full_name="New Student",
        roll_no="26F-1001",
    )

    assert result == {"status": "pending_approval"}
    request = await database["signup_requests"].find_one({"email": "new.student@nu.edu.pk"})
    assert request["status"] == "pending"
    assert request["requested_role"] == "student"


@pytest.mark.asyncio
async def test_authorized_registration_login_lockout_and_refresh_reuse(database):
    await database["authorized_users"].insert_one(
        {
            "email": "authorized.student@nu.edu.pk",
            "role": "student",
            "status": "authorized",
            "batch": "26F",
            "department": "CS",
        }
    )
    result = await auth_service.register(
        database,
        email="authorized.student@nu.edu.pk",
        password="correct-horse-battery",
        full_name="Authorized Student",
        roll_no="26F-1002",
    )
    assert result["status"] == "registered"

    user = await auth_service.authenticate(
        database, "authorized.student@nu.edu.pk", "correct-horse-battery"
    )
    access, old_refresh = await auth_service.issue_tokens(database, user)
    assert decode_token(access)["role"] == "student"

    rotated_user, _, new_refresh = await auth_service.rotate_refresh(database, old_refresh)
    assert str(rotated_user["_id"]) == result["user"]["id"]

    with pytest.raises(Unauthorized, match="reuse detected"):
        await auth_service.rotate_refresh(database, old_refresh)
    persisted = await database["users"].find_one({"_id": user["_id"]})
    assert persisted["refresh_token_family"] == []


@pytest.mark.asyncio
async def test_login_locks_account_after_configured_failures(database):
    await database["authorized_users"].insert_one(
        {
            "email": "lock.student@nu.edu.pk",
            "role": "student",
            "status": "authorized",
        }
    )
    await auth_service.register(
        database,
        email="lock.student@nu.edu.pk",
        password="correct-horse-battery",
        full_name="Lock Student",
        roll_no="26F-1003",
    )

    for attempt in range(5):
        error = AccountLocked if attempt == 4 else Unauthorized
        with pytest.raises(error):
            await auth_service.authenticate(database, "lock.student@nu.edu.pk", "wrong-password")
    with pytest.raises(AccountLocked):
        await auth_service.authenticate(
            database, "lock.student@nu.edu.pk", "correct-horse-battery"
        )


def test_email_domain_allowlist():
    assert auth_service.email_domain_allowed("a@nu.edu.pk")
    assert auth_service.email_domain_allowed("a@cfd.nu.edu.pk")
    assert not auth_service.email_domain_allowed("a@example.com")
