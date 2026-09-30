from __future__ import annotations

import numpy as np
import pytest

from engine.nlp import embeddings
from engine.nlp.interest_extractor import extract_interests
from engine.nlp.skill_extractor import extract_skills
from engine.nlp.transcript_nlp import parse_transcript_text


def test_hash_embedding_is_deterministic_and_normalized(monkeypatch):
    monkeypatch.setattr(embeddings, "_model_attempted", True)
    monkeypatch.setattr(embeddings, "_model", None)
    first = np.asarray(embeddings.embed_texts(["career machine learning"])[0])
    second = np.asarray(embeddings.embed_texts(["career machine learning"])[0])
    assert first.shape == (384,)
    assert np.allclose(first, second)
    assert np.linalg.norm(first) == pytest.approx(1.0)


def test_interest_extraction_uses_taxonomy_aliases_and_vague_input_fallback(monkeypatch):
    monkeypatch.setattr(embeddings, "_model_attempted", True)
    monkeypatch.setattr(embeddings, "_model", None)
    result = extract_interests(
        "I enjoy machine learning, model evaluation, data science and solving practical problems.",
        [{"id": "domain-1", "domain": "Data", "tag": "Machine Learning", "aliases": ["ML"]}],
    )
    assert result["suggested_tags"]
    assert result["suggested_tags"][0]["tag"] == "Machine Learning"
    assert extract_interests("I like coding", [])["needs_more_detail"] is True


def test_skill_extraction_maps_alias_to_canonical_id():
    result = extract_skills(
        "The candidate uses Python and PyTorch for model training.",
        [{"id": "skill-1", "name": "Python", "aliases": ["Py"]}],
    )
    assert result["skills"][0]["skill_id"] == "skill-1"
    assert "Python" in result["skills"][0]["matched_terms"]


def test_transcript_parser_extracts_course_rows_and_cgpa():
    result = parse_transcript_text("CS-101 Introduction to Programming A\nCGPA: 3.42")
    assert result["completed_courses"][0]["grade_points"] == 4.0
    assert result["cgpa"] == 3.42