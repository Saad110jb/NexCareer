from __future__ import annotations

import asyncio
from types import SimpleNamespace

from bson import ObjectId
from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

from app.api.v1 import admin_syllabus
from app.api.v1 import tasks as tasks_api
from app.core.deps import get_current_user, get_db
from app.main import app
from app.services.syllabus_service import split_text


def test_syllabus_upload_validates_pdf_and_queues_owned_task(tmp_path, monkeypatch):
    database = AsyncMongoMockClient()["syllabus_api"]
    course_id = ObjectId()
    asyncio.run(
        database["courses"].insert_one(
            {"_id": course_id, "code": "CS-401", "deleted_at": None}
        )
    )
    monkeypatch.setattr(admin_syllabus.settings, "UPLOAD_DIR", str(tmp_path))
    queued = []

    class FakeGridFSBucket:
        async def upload_from_stream(self, filename, content, metadata):
            file_id = ObjectId()
            await database["fs.files"].insert_one(
                {"_id": file_id, "filename": filename, "metadata": metadata}
            )
            return file_id

    monkeypatch.setattr(admin_syllabus, "gridfs_bucket", lambda _db: FakeGridFSBucket())
    monkeypatch.setattr(
        admin_syllabus,
        "parse_syllabus",
        SimpleNamespace(apply_async=lambda **kwargs: queued.append(kwargs)),
    )

    async def fake_db():
        return database

    async def fake_user():
        return {"id": "admin-id", "role": "super_admin"}

    app.dependency_overrides[get_db] = fake_db
    app.dependency_overrides[get_current_user] = fake_user
    client = TestClient(app)
    try:
        response = client.post(
            f"/api/v1/admin/courses/{course_id}/syllabus",
            files={"file": ("syllabus.pdf", b"%PDF-1.7\ntext", "application/pdf")},
        )
        assert response.status_code == 202, response.text
        assert queued and queued[0]["args"][0] == response.json()["syllabus_id"]
        assert response.json()["task_id"] == queued[0]["task_id"]

        invalid = client.post(
            f"/api/v1/admin/courses/{course_id}/syllabus",
            files={"file": ("fake.pdf", b"not a PDF", "application/pdf")},
        )
        assert invalid.status_code == 400
    finally:
        app.dependency_overrides.pop(get_db, None)
        app.dependency_overrides.pop(get_current_user, None)


def test_syllabus_text_chunker_overlaps_and_handles_empty_text():
    assert split_text("") == []
    assert split_text("one two three four five", words_per_chunk=3, overlap=1) == [
        "one two three",
        "three four five",
    ]


def test_task_status_is_hidden_from_other_users(monkeypatch):
    database = AsyncMongoMockClient()["task_owner"]
    task_id = "task-owned"
    asyncio.run(
        database["tasks"].insert_one(
            {"task_id": task_id, "owner_id": "owner-id", "status": "queued"}
        )
    )

    class PendingTask:
        state = "PENDING"
        result = None

        @staticmethod
        def successful():
            return False

    monkeypatch.setattr(tasks_api, "AsyncResult", lambda *args, **kwargs: PendingTask())

    async def fake_db():
        return database

    async def fake_user():
        return {"id": "other-user", "role": "student"}

    app.dependency_overrides[get_db] = fake_db
    app.dependency_overrides[get_current_user] = fake_user
    client = TestClient(app)
    try:
        response = client.get(f"/api/v1/tasks/{task_id}")
        assert response.status_code == 404
    finally:
        app.dependency_overrides.pop(get_db, None)
        app.dependency_overrides.pop(get_current_user, None)
