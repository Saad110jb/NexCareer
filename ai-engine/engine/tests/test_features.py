from __future__ import annotations

import csv
import json
from pathlib import Path

import numpy as np
import pytest

from engine.ml.data.generate_seed_alumni import generate_seed_alumni
from engine.ml.features import FEATURE_NAMES, build_feature_vector, build_training_matrix


def test_generated_seed_has_three_thousand_rows_and_ten_classes(tmp_path):
    path = tmp_path / "seed.csv"
    assert generate_seed_alumni(path, rows=3000) == 3000
    with path.open(newline="", encoding="utf-8") as source:
        rows = list(csv.DictReader(source))
    assert len(rows) == 3000
    assert len({row["career_label"] for row in rows}) == 10


def test_training_and_serving_share_identical_feature_builder():
    seed_path = Path(__file__).parents[1] / "ml" / "data" / "seed_alumni.csv"
    with seed_path.open(newline="", encoding="utf-8") as source:
        row = next(csv.DictReader(source))
    profile = json.loads(row["profile_json"])
    served = build_feature_vector(profile)
    trained = build_training_matrix([profile])[0]
    assert served.shape == (len(FEATURE_NAMES),)
    assert np.array_equal(served, trained, equal_nan=True)


def test_feature_builder_preserves_missing_skills_as_nan():
    profile = {"cgpa": 3.1, "verified_skills": {"python": 80}}
    vector = build_feature_vector(profile)
    python_index = FEATURE_NAMES.index("skill_python")
    sql_index = FEATURE_NAMES.index("skill_sql")
    assert vector[python_index] == pytest.approx(80)
    assert np.isnan(vector[sql_index])


def test_profile_course_and_taxonomy_ids_map_into_training_features():
    profile = {
        "cgpa": 3.2,
        "current_semester": 6,
        "domain_id_to_slug": {"domain-1": "computer_science", "domain-2": "data"},
        "skill_id_to_slug": {"skill-1": "python"},
        "completed_courses": [
            {"course_code": "CS-101", "domain_id": "domain-1", "grade_points": 4.0, "credit_hours": 3},
            {"course_code": "CS-201", "domain_id": "domain-1", "grade_points": 3.0, "credit_hours": 3},
            {"course_code": "DS-101", "domain_id": "domain-2", "grade_points": 3.5, "credit_hours": 3},
        ],
        "interest_tags": [{"domain_id": "domain-2", "confidence": 0.8}],
        "verified_skills": [{"skill_id": "skill-1", "score": 85}],
    }
    vector = build_feature_vector(profile)
    assert vector[FEATURE_NAMES.index("domain_gpa_computer_science")] == pytest.approx(3.5)
    assert vector[FEATURE_NAMES.index("course_count_computer_science")] == 2
    assert vector[FEATURE_NAMES.index("interest_data")] == pytest.approx(0.8)
    assert vector[FEATURE_NAMES.index("skill_python")] == pytest.approx(85)