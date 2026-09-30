from __future__ import annotations

from fastapi.routing import APIRoute
from fastapi.testclient import TestClient

from engine.main import app
from engine.security import verify_internal_key


client = TestClient(app)
INTERNAL_HEADER = {"X-Internal-Key": "phase4-test-key"}


def test_ai_routes_require_internal_key(monkeypatch):
    monkeypatch.setattr("engine.security.INTERNAL_KEY", "phase4-test-key")
    unauthorized = client.post("/v1/embed", json={"texts": ["career planning"]})
    assert unauthorized.status_code == 422
    forbidden = client.post(
        "/v1/embed",
        json={"texts": ["career planning"]},
        headers={"X-Internal-Key": "wrong"},
    )
    assert forbidden.status_code == 403
    assert client.get("/healthz").status_code == 200


def test_ai_api_routes_have_internal_dependency():
    routes = [route for route in app.routes if isinstance(route, APIRoute) and route.path.startswith("/v1/")]
    assert routes
    assert all(
        any(dependency.call is verify_internal_key for dependency in route.dependant.dependencies)
        for route in routes
    )


def test_embedding_and_transcript_contracts(monkeypatch):
    monkeypatch.setattr("engine.security.INTERNAL_KEY", "phase4-test-key")
    embedded = client.post("/v1/embed", json={"texts": ["python data science"]}, headers=INTERNAL_HEADER)
    assert embedded.status_code == 200
    vector = embedded.json()["vectors"][0]
    assert len(vector) == 384

    parsed = client.post(
        "/v1/transcript/parse-text",
        json={"text": "CS-101 Introduction to Programming A\nCGPA: 3.42"},
        headers=INTERNAL_HEADER,
    )
    assert parsed.status_code == 200
    assert parsed.json()["cgpa"] == 3.42
    assert parsed.json()["completed_courses"][0]["course_code"] == "CS-101"


def test_gap_formula_uses_evidence_priority_and_coverage(monkeypatch):
    monkeypatch.setattr("engine.security.INTERNAL_KEY", "phase4-test-key")
    response = client.post(
        "/v1/gap/compute",
        json={
            "required": [
                {"skill_id": "python", "min_level": 80, "importance": 0.5, "demand_freq": 2},
                {"skill_id": "sql", "min_level": 60, "importance": 1, "demand_freq": 1},
            ],
            "assessment_scores": {"python": 50},
            "course_scores": {"sql": 50},
        },
        headers=INTERNAL_HEADER,
    )
    assert response.status_code == 200
    result = response.json()
    assert result["required"][0]["skill_id"] == "python"
    assert result["required"][0]["priority"] == 30
    assert result["required"][1]["student_level"] == 50
    assert result["coverage_pct"] == 75


def test_elective_recommendation_retrieves_chunks_from_vector_store(monkeypatch):
    monkeypatch.setattr("engine.security.INTERNAL_KEY", "phase4-test-key")
    vector = [1.0] + [0.0] * 383

    class FakeVectorStore:
        async def search(self, query, *, limit, filters):
            assert limit >= 50
            assert filters["owner_type"]["$in"] == ["course_chunk", "syllabus_chunk"]
            return [
                {
                    "vector": vector,
                    "score": 0.9,
                    "meta": {"course_id": "course-1", "skill_ids": ["python"]},
                },
                {
                    "vector": vector,
                    "score": 0.8,
                    "meta": {"course_id": "course-1", "skill_ids": ["python"]},
                },
            ]

    previous_store = getattr(app.state, "vector_store", None)
    app.state.vector_store = FakeVectorStore()
    try:
        response = client.post(
            "/v1/recommend/electives",
            json={"query_vector": vector, "required_skill_ids": ["python"], "limit": 5},
            headers=INTERNAL_HEADER,
        )
        assert response.status_code == 200
        item = response.json()["items"][0]
        assert item["course_id"] == "course-1"
        assert item["similarity"] == 0.875
        assert item["skill_ids_covered"] == ["python"]
    finally:
        if previous_store is None:
            del app.state.vector_store
        else:
            app.state.vector_store = previous_store


def test_model_registry_routes_list_activate_and_surface_data_guard(monkeypatch, tmp_path):
    from engine.api import routes

    monkeypatch.setattr("engine.security.INTERNAL_KEY", "phase4-test-key")
    registry = routes.ModelRegistry(tmp_path)
    registry.register(
        "career_xgb", "v1", {"value": 1}, trained_on="synthetic", n_rows=3000,
        metrics={"accuracy": 0.9, "macro_f1": 0.88, "top3_acc": 0.99},
    )
    monkeypatch.setattr(routes, "registry", registry)

    listed = client.get("/v1/models", headers=INTERNAL_HEADER)
    assert listed.status_code == 200
    assert listed.json()["items"][0]["version"] == "v1"

    activated = client.post(
        "/v1/models/career_xgb/activate",
        json={"version": "v1"},
        headers=INTERNAL_HEADER,
    )
    assert activated.status_code == 200
    assert registry.active_version("career_xgb") == "v1"

    def insufficient_data():
        from engine.training.pipeline import DataInsufficientError

        raise DataInsufficientError("Training requires at least 500 labeled rows; found 10.")

    monkeypatch.setattr(routes, "train_career_model", insufficient_data)
    rejected = client.post("/v1/train/career_xgb", headers=INTERNAL_HEADER)
    assert rejected.status_code == 422
    assert rejected.json()["detail"]["code"] == "DATA_INSUFFICIENT"