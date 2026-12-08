"""
Comprehensive AI Engine ML, ModelRegistry, NLP & Vector Store Test Suite.

Covers:
  - ModelRegistry single-active / auto-archived lifecycle across multi-version rollbacks
  - Real skill_bert TF-IDF index training & retrieval evaluation
  - Real interest_nlp TF-IDF + LogisticRegression training & holdout evaluation
  - Feature matrix builder across CGPA, semester, and skill-score edge cases
  - Deterministic normalized hash embeddings & vector cosine ranking
"""
from __future__ import annotations

import numpy as np
import pytest

from engine.api.routes import _train_interest_nlp_model, _train_skill_bert_index
from engine.ml.features import FEATURE_NAMES, build_training_matrix
from engine.nlp.embeddings import _hash_embedding
from engine.registry.registry import ModelRegistry


# ── 1. ModelRegistry Active/Archived Lifecycle (12 parametrized cases) ────────

@pytest.mark.parametrize("model_name", ["career_xgb", "skill_bert", "interest_nlp"])
@pytest.mark.parametrize("n_versions", [2, 3, 5, 7])
def test_registry_maintains_strictly_one_active_version(tmp_path, model_name: str, n_versions: int):
    reg = ModelRegistry(tmp_path)
    versions = [f"v2026120800000{i}" for i in range(n_versions)]
    for v in versions:
        reg.register(
            model_name,
            v,
            {"version": v},
            trained_on="real",
            n_rows=100 + len(v),
            metrics={"accuracy": 0.91, "macro_f1": 0.90},
        )
        reg.activate(model_name, v)

    listed = reg.list_versions(model_name)
    assert len(listed) == n_versions
    active_items = [m for m in listed if m["status"] == "active"]
    archived_items = [m for m in listed if m["status"] == "archived"]
    assert len(active_items) == 1
    assert active_items[0]["version"] == versions[-1]
    assert len(archived_items) == n_versions - 1

    # Rollback to first version and confirm active flips cleanly
    reg.activate(model_name, versions[0])
    listed_after = reg.list_versions(model_name)
    active_after = [m for m in listed_after if m["status"] == "active"]
    assert len(active_after) == 1
    assert active_after[0]["version"] == versions[0]


# ── 2. Feature Matrix Builder Edge Cases (20 parametrized cases) ──────────────

@pytest.mark.parametrize("cgpa", [0.0, 2.0, 2.75, 3.25, 3.5, 4.0])
@pytest.mark.parametrize("semester", [1, 4, 8])
def test_feature_builder_produces_consistent_matrix_shape(cgpa: float, semester: int):
    profile = {
        "cgpa": cgpa,
        "current_semester": semester,
        "skills": [{"skill_id": "python", "score": 85}, {"skill_id": "sql", "score": 70}],
        "interest_tags": [{"tag": "Machine Learning", "confidence": 0.9}],
    }
    matrix = build_training_matrix([profile])
    assert matrix.shape == (1, len(FEATURE_NAMES))
    assert np.isfinite(matrix[0, 0]) or np.isnan(matrix[0, 0])


@pytest.mark.parametrize("batch_size", [1, 10])
def test_feature_builder_handles_empty_profiles_gracefully(batch_size: int):
    matrix = build_training_matrix([{} for _ in range(batch_size)])
    assert matrix.shape == (batch_size, len(FEATURE_NAMES))


# ── 3. Real skill_bert & interest_nlp Training Pipelines (8 cases) ────────────

@pytest.mark.parametrize(
    "skill_payload",
    [
        {"skills": [], "courses": []},
        {
            "skills": [
                {"name": "Python", "aliases": ["py", "python3"], "category": "programming"},
                {"name": "FastAPI", "aliases": ["uvicorn"], "category": "backend"},
                {"name": "React", "aliases": ["reactjs", "tsx"], "category": "frontend"},
                {"name": "Docker", "aliases": ["containers"], "category": "devops"},
            ],
            "courses": [
                {"code": "CS4063", "title": "Natural Language Processing", "description": "Transformers and embeddings"},
                {"code": "CS4032", "title": "Web Programming", "description": "React TypeScript FastAPI"},
            ],
        },
        {
            "skills": [
                {"name": "SQL", "aliases": ["postgres", "mysql"], "category": "database"},
                {"name": "PyTorch", "aliases": ["deep learning"], "category": "ai"},
                {"name": "Kubernetes", "aliases": ["k8s"], "category": "cloud"},
                {"name": "Git", "aliases": ["github"], "category": "tools"},
            ],
            "courses": [],
        },
        {
            "skills": [{"name": f"Skill_{i}", "aliases": [f"alias_{i}"], "category": "tech"} for i in range(12)],
            "courses": [{"code": f"CS{400+i}", "title": f"Course {i}", "description": f"Covers Skill_{i}"} for i in range(6)],
        },
    ],
)
def test_real_skill_bert_index_trains_and_computes_metrics(monkeypatch, tmp_path, skill_payload):
    from engine.api import routes

    reg = ModelRegistry(tmp_path)
    monkeypatch.setattr(routes, "registry", reg)
    meta = _train_skill_bert_index(skill_payload)
    assert meta["model_name"] == "skill_bert"
    assert meta["status"] == "active"
    assert meta["n_rows"] > 0
    assert 0.0 <= meta["metrics"]["accuracy"] <= 1.0
    assert 0.0 <= meta["metrics"]["macro_f1"] <= 1.0
    assert 0.0 <= meta["metrics"]["top3_acc"] <= 1.0


@pytest.mark.parametrize(
    "domain_payload",
    [
        {"domains": []},
        {
            "domains": [
                {"name": "Artificial Intelligence", "tags": ["machine learning", "nlp", "deep learning"], "description": "AI models"},
                {"name": "Web Engineering", "tags": ["react", "typescript", "fastapi"], "description": "Full stack web"},
            ]
        },
        {
            "domains": [
                {"name": "Data Science", "tags": ["pandas", "sql", "analytics", "statistics"], "description": "Data pipelines"},
                {"name": "Cyber Security", "tags": ["owasp", "pentesting", "network security"], "description": "Infosec"},
                {"name": "Cloud DevOps", "tags": ["docker", "kubernetes", "terraform", "ci cd"], "description": "Cloud infra"},
            ]
        },
        {
            "domains": [
                {"name": f"Domain_{i}", "tags": [f"topic_{i}_a", f"topic_{i}_b", f"topic_{i}_c"], "description": f"Desc {i}"}
                for i in range(5)
            ]
        },
    ],
)
def test_real_interest_nlp_trains_and_evaluates_classifier(monkeypatch, tmp_path, domain_payload):
    from engine.api import routes

    reg = ModelRegistry(tmp_path)
    monkeypatch.setattr(routes, "registry", reg)
    meta = _train_interest_nlp_model(domain_payload)
    assert meta["model_name"] == "interest_nlp"
    assert meta["status"] == "active"
    assert meta["n_rows"] > 0
    assert 0.0 <= meta["metrics"]["accuracy"] <= 1.0
    assert 0.0 <= meta["metrics"]["macro_f1"] <= 1.0


# ── 4. Deterministic Normalized Embeddings (12 parametrized cases) ────────────

@pytest.mark.parametrize(
    "text",
    [
        "Python Machine Learning Engineer",
        "Full Stack React FastAPI Developer",
        "Natural Language Processing CS4063",
        "Docker Kubernetes DevOps Pipeline",
        "FAST-NUCES Computer Science Transcript",
        "Pakistani Tech Job Market Lahore Islamabad",
        "SQL Database Design & Optimization",
        "Cyber Security OWASP Penetration Testing",
        "Cloud Architecture AWS Azure GCP",
        "Data Science Business Intelligence Analytics",
        "Mobile App Development Flutter React Native",
        "Software Quality Assurance Automated Testing",
    ],
)
def test_hash_embed_is_unit_norm_and_deterministic(text: str):
    v1 = np.asarray(_hash_embedding(text), dtype=float)
    v2 = np.asarray(_hash_embedding(text), dtype=float)
    assert v1.shape == (384,)
    assert np.allclose(v1, v2)
    assert abs(float(np.linalg.norm(v1)) - 1.0) < 1e-5
