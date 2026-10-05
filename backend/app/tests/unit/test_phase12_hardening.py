"""
NexCareer — Phase 12 Hardening unit tests.

Tests security headers, NoSQL query sanitizer, Fernet field encryption,
counselor note confidentiality at rest, student privacy export, and
profile deletion/anonymization with audit logging.
"""
from __future__ import annotations

import asyncio
from datetime import UTC, datetime

from bson import ObjectId
from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

from app.core.deps import get_current_user, get_db
from app.core.security import decrypt_field, encrypt_field
from app.main import app


def test_security_headers_present() -> None:
    client = TestClient(app)
    response = client.get("/api/v1/health/live")
    assert response.status_code == 200

    headers = response.headers
    assert headers.get("x-content-type-options") == "nosniff"
    assert headers.get("x-frame-options") == "DENY"
    assert headers.get("strict-transport-security") == "max-age=63072000; includeSubDomains; preload"
    assert "default-src 'self'" in (headers.get("content-security-policy") or "")
    assert headers.get("x-xss-protection") == "1; mode=block"
    assert headers.get("referrer-policy") == "strict-origin-when-cross-origin"


def test_nosql_sanitizer_rejects_query_injection() -> None:
    client = TestClient(app)

    # Operator injection in query params
    res_where = client.get("/api/v1/health/live?$where=sleep(1000)")
    assert res_where.status_code == 422
    assert res_where.json()["error"]["code"] == "VALIDATION_FAILED"

    res_gt = client.get("/api/v1/health/live?$gt=0")
    assert res_gt.status_code == 422
    assert res_gt.json()["error"]["code"] == "VALIDATION_FAILED"

    # Benign query params pass through
    res_ok = client.get("/api/v1/health/live?check=all")
    assert res_ok.status_code == 200


def test_fernet_encryption_roundtrip() -> None:
    plaintext = "Sensitive medical and psychological evaluation"
    ciphertext = encrypt_field(plaintext)

    assert ciphertext != plaintext
    assert ciphertext.startswith("gAAAAA")
    assert decrypt_field(ciphertext) == plaintext

    # Fallbacks and blanks
    assert encrypt_field("") == ""
    assert decrypt_field("") == ""
    assert decrypt_field("unencrypted-legacy-string") == "unencrypted-legacy-string"


def test_counselor_notes_encryption_and_confidentiality() -> None:
    database = AsyncMongoMockClient()["hardening_counselor"]
    student_id = ObjectId()
    counselor_id = "counselor-secure-1"

    async def seed():
        await database.users.insert_one(
            {
                "_id": student_id,
                "role": "student",
                "is_active": True,
                "full_name": "Hardened Student",
                "department": "Computer Science",
            }
        )
        await database.counselor_assignments.insert_one(
            {
                "counselor_id": counselor_id,
                "scope": "student",
                "student_id": str(student_id),
                "active": True,
            }
        )

    asyncio.run(seed())

    async def fake_db():
        return database

    async def fake_counselor():
        return {"id": counselor_id, "role": "counselor"}

    app.dependency_overrides[get_db] = fake_db
    app.dependency_overrides[get_current_user] = fake_counselor

    try:
        client = TestClient(app)
        raw_body = "Confidential observation regarding student academic distress."

        # 1. Counselor posts counselor_only note
        create_res = client.post(
            f"/api/v1/counselor/students/{student_id}/notes",
            json={"body": raw_body, "visibility": "counselor_only", "tags": ["confidential"]},
        )
        assert create_res.status_code == 200
        assert create_res.json()["body"] == raw_body

        # 2. Check MongoDB raw storage directly: must be encrypted at rest!
        async def check_raw():
            note_doc = await database.student_notes.find_one({"student_id": str(student_id)})
            assert note_doc is not None
            assert note_doc["body"] != raw_body
            assert note_doc["body"].startswith("gAAAAA")
            return note_doc

        asyncio.run(check_raw())

        # 3. Counselor lists notes: decrypted in response
        list_res = client.get(f"/api/v1/counselor/students/{student_id}/notes")
        assert list_res.status_code == 200
        assert list_res.json()["items"][0]["body"] == raw_body

        # 4. Counselor overview: decrypted in response
        overview_res = client.get(f"/api/v1/counselor/students/{student_id}/overview")
        assert overview_res.status_code == 200
        assert overview_res.json()["notes"][0]["body"] == raw_body

        # 5. Student cannot access counselor note endpoints
        async def fake_student():
            return {"id": str(student_id), "role": "student"}

        app.dependency_overrides[get_current_user] = fake_student
        denied = client.get(f"/api/v1/counselor/students/{student_id}/notes")
        assert denied.status_code == 403

    finally:
        app.dependency_overrides.pop(get_db, None)
        app.dependency_overrides.pop(get_current_user, None)


def test_student_data_export_and_audit() -> None:
    database = AsyncMongoMockClient()["hardening_export"]
    student_id = ObjectId()
    sid_str = str(student_id)

    async def seed():
        now = datetime.now(UTC)
        await database.users.insert_one(
            {
                "_id": student_id,
                "role": "student",
                "is_active": True,
                "email": "exportee@nexcareer.internal",
                "full_name": "Export Candidate",
                "department": "Software Engineering",
                "batch": "2023",
                "created_at": now,
            }
        )
        await database.student_profiles.insert_one(
            {
                "user_id": sid_str,
                "cgpa": 3.75,
                "current_semester": 6,
                "profile_completeness": 80,
            }
        )
        await database.career_predictions.insert_one(
            {
                "student_id": sid_str,
                "domain_name": "Cloud Architecture",
                "confidence_score": 0.88,
                "is_current": True,
            }
        )
        await database.skill_gap_reports.insert_one(
            {
                "student_id": sid_str,
                "target_role": "Cloud Architect",
                "coverage_pct": 75.0,
                "is_current": True,
            }
        )
        await database.assessments.insert_one(
            {
                "student_id": sid_str,
                "skill_name": "Kubernetes",
                "score": 85,
                "status": "graded",
            }
        )
        await database.notifications.insert_one(
            {
                "user_id": sid_str,
                "title": "Welcome to NexCareer",
                "read": True,
            }
        )
        await database.meetings.insert_one(
            {
                "student_id": sid_str,
                "counselor_id": "counselor-99",
                "status": "confirmed",
            }
        )

    asyncio.run(seed())

    async def fake_db():
        return database

    async def fake_user():
        return {"id": sid_str, "role": "student"}

    app.dependency_overrides[get_db] = fake_db
    app.dependency_overrides[get_current_user] = fake_user

    try:
        client = TestClient(app)
        res = client.get("/api/v1/profile/me/export")
        assert res.status_code == 200, res.text
        data = res.json()

        assert "export_date" in data
        assert data["user"]["email"] == "exportee@nexcareer.internal"
        assert data["profile"]["cgpa"] == 3.75
        assert len(data["predictions"]) == 1
        assert len(data["gap_reports"]) == 1
        assert len(data["assessments"]) == 1
        assert len(data["notifications"]) == 1
        assert len(data["meetings"]) == 1

        # Verify audit log entry
        async def verify_audit():
            audit = await database.audit_logs.find_one({"action": "data.exported"})
            assert audit is not None
            assert audit["actor_id"] == sid_str
            assert audit["resource_type"] == "profile"

        asyncio.run(verify_audit())

    finally:
        app.dependency_overrides.pop(get_db, None)
        app.dependency_overrides.pop(get_current_user, None)


def test_student_profile_deletion_anonymization_and_audit() -> None:
    database = AsyncMongoMockClient()["hardening_delete"]
    student_id = ObjectId()
    sid_str = str(student_id)

    async def seed():
        await database.users.insert_one(
            {
                "_id": student_id,
                "role": "student",
                "is_active": True,
                "email": "delete-me@nexcareer.internal",
                "full_name": "Soon Anonymous",
            }
        )
        await database.student_profiles.insert_one(
            {
                "user_id": sid_str,
                "cgpa": 3.2,
                "current_semester": 4,
            }
        )
        await database.career_predictions.insert_one(
            {
                "student_id": sid_str,
                "domain_name": "Data Science",
            }
        )

    asyncio.run(seed())

    async def fake_db():
        return database

    async def fake_user():
        return {"id": sid_str, "role": "student"}

    app.dependency_overrides[get_db] = fake_db
    app.dependency_overrides[get_current_user] = fake_user

    try:
        client = TestClient(app)
        res = client.delete("/api/v1/profile/me")
        assert res.status_code == 200
        assert res.json()["status"] == "deleted"

        # Verify user anonymized and profile purged in DB
        async def verify_db():
            user = await database.users.find_one({"_id": student_id})
            assert user is not None
            assert user["full_name"] == "Deleted User"
            assert user["email"] == f"deleted-{sid_str}@nexcareer.internal"
            assert user["is_active"] is False
            assert "anonymized_at" in user

            prof = await database.student_profiles.find_one({"user_id": sid_str})
            assert prof is None

            preds = await database.career_predictions.find_one({"student_id": sid_str})
            assert preds is None

            audit = await database.audit_logs.find_one({"action": "profile.deleted_and_anonymized"})
            assert audit is not None
            assert audit["actor_id"] == sid_str

        asyncio.run(verify_db())

    finally:
        app.dependency_overrides.pop(get_db, None)
        app.dependency_overrides.pop(get_current_user, None)
