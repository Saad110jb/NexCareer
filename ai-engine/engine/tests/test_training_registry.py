from __future__ import annotations

import csv
import json
import sys
from pathlib import Path

import pytest

from engine.ml.data.generate_seed_alumni import generate_seed_alumni
from engine.ml.career_model import predict_careers
from engine.registry.registry import ModelRegistry
from engine.training.pipeline import DataInsufficientError, load_training_data, train_career_model

sys.path.insert(0, str(Path(__file__).parents[3]))
from scripts.import_alumni import normalize_alumni_csv


def test_registry_saves_loads_and_atomically_activates_version(tmp_path):
    registry = ModelRegistry(tmp_path)
    metadata = registry.register(
        "career_xgb",
        "v1",
        {"value": 42},
        trained_on="synthetic",
        n_rows=3000,
        metrics={"accuracy": 0.9, "macro_f1": 0.88, "top3_acc": 0.99},
    )
    assert metadata["status"] == "validating"
    registry.activate("career_xgb", "v1")
    artifact, loaded = registry.load("career_xgb")
    assert artifact == {"value": 42}
    assert loaded["version"] == "v1"
    assert registry.active_version("career_xgb") == "v1"
    assert registry.list_versions()[0]["is_current"] is True


def test_registry_serves_last_healthy_model_when_active_artifact_is_missing(tmp_path):
    registry = ModelRegistry(tmp_path)
    registry.register(
        "career_xgb", "v1", {"value": 1}, trained_on="real", n_rows=700,
        metrics={"macro_f1": 0.8},
    )
    registry.activate("career_xgb", "v1")
    registry.load("career_xgb")
    registry.register(
        "career_xgb", "v2", {"value": 2}, trained_on="real", n_rows=800,
        metrics={"macro_f1": 0.82},
    )
    registry.activate("career_xgb", "v2")
    metadata = registry.metadata("career_xgb", "v2")
    Path(metadata["artifact_path"]).unlink()

    artifact, loaded = registry.load("career_xgb")
    assert artifact == {"value": 1}
    assert loaded["version"] == "v1"
    assert loaded["stale"] is True


def test_imported_alumni_are_normalized_and_marked_real(tmp_path):
    source = tmp_path / "alumni.csv"
    output = tmp_path / "normalized.csv"
    source.write_text(
        "career,cgpa,semester,domain_gpa_computer_science,skill_python\n"
        "Software Engineer,3.4,8,3.7,85\n",
        encoding="utf-8",
    )
    assert normalize_alumni_csv(source, output) == 1
    profiles, labels, trained_on = load_training_data(output)
    assert labels.tolist() == ["software_engineer"]
    assert trained_on == "real"
    assert profiles[0]["verified_skills"]["python"] == 85


def test_training_aborts_before_model_import_when_rows_are_insufficient(tmp_path):
    source = tmp_path / "small.csv"
    generate_seed_alumni(source, rows=3000)
    with source.open(newline="", encoding="utf-8") as input_file:
        rows = list(csv.DictReader(input_file))[:10]
    short = tmp_path / "short.csv"
    with short.open("w", newline="", encoding="utf-8") as output_file:
        writer = csv.DictWriter(output_file, fieldnames=["alumni_id", "career_label", "profile_json"])
        writer.writeheader()
        writer.writerows(rows)
    with pytest.raises(DataInsufficientError, match="at least 500"):
        train_career_model(short, registry=ModelRegistry(tmp_path / "registry"))


def test_seed_model_trains_promotes_and_serves_top_three(tmp_path):
    seed = Path(__file__).parents[1] / "ml" / "data" / "seed_alumni.csv"
    registry = ModelRegistry(tmp_path / "registry")
    trained = train_career_model(seed_path=seed, registry=registry)
    with seed.open(newline="", encoding="utf-8") as source:
        profile = json.loads(next(csv.DictReader(source))["profile_json"])
    prediction = predict_careers(profile, registry)
    assert trained["promotion"] == "active"
    assert trained["trained_on"] == "synthetic"
    assert len(prediction["top_paths"]) == 3
    assert sum(item["probability"] for item in prediction["top_paths"]) <= 1.000001
    assert prediction["data_quality_flag"] == "based_on_limited_data"
    assert len(prediction["top_paths"][0]["shap_top_features"]) == 5