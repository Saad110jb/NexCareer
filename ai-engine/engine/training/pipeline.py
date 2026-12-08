from __future__ import annotations

import csv
import json
import os
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import numpy as np

from engine.ml.calibration import calibrate_classifier
from engine.ml.career_model import new_classifier
from engine.ml.evaluate import evaluate_classifier
from engine.ml.features import FEATURE_NAMES, build_training_matrix
from engine.registry.registry import ModelRegistry


class DataInsufficientError(ValueError):
    code = "DATA_INSUFFICIENT"


def load_training_data(seed_path: str | Path, real_path: str | Path | None = None):
    profiles = []
    labels = []
    origins = set()
    for path, default_origin in ((seed_path, "synthetic"), (real_path, "real")):
        if path is None or not Path(path).exists():
            continue
        with Path(path).open(newline="", encoding="utf-8-sig") as source:
            for row in csv.DictReader(source):
                try:
                    profile = json.loads(row["profile_json"])
                    label = row["career_label"].strip()
                except (KeyError, ValueError, AttributeError):
                    continue
                if not label or not isinstance(profile, dict):
                    continue
                profiles.append(profile)
                labels.append(label)
                origins.add(row.get("source") or default_origin)
    trained_on = "mixed" if len(origins) > 1 else next(iter(origins), "synthetic")
    return profiles, np.asarray(labels, dtype=str), trained_on


def train_career_model(
    seed_path: str | Path | None = None,
    real_path: str | Path | None = None,
    registry: ModelRegistry | None = None,
    live_samples: list[dict[str, Any]] | None = None,
    split_seed: int | None = None,
) -> dict[str, Any]:
    data_dir = Path(__file__).parents[1] / "ml" / "data"
    seed_path = Path(seed_path or data_dir / "seed_alumni.csv")
    if real_path is None:
        real_path = os.getenv("REAL_ALUMNI_CSV", str(data_dir / "real_alumni.csv"))
    min_rows = int(os.getenv("MODEL_MIN_TRAIN_ROWS", "500"))
    profiles, labels, trained_on = load_training_data(seed_path, real_path)

    # Blend valid live MongoDB student profiles when available
    known_labels = set(labels.tolist())
    added_live = 0
    for sample in live_samples or []:
        prof = sample.get("profile")
        lbl = str(sample.get("career_label") or "").strip()
        if isinstance(prof, dict) and lbl and (not known_labels or lbl in known_labels):
            profiles.append(prof)
            labels = np.append(labels, lbl)
            added_live += 1
    if added_live > 0:
        trained_on = "mixed" if trained_on == "synthetic" else "real"

    if len(profiles) < min_rows:
        raise DataInsufficientError(f"Training requires at least {min_rows} labeled rows; found {len(profiles)}.")
    unique, counts = np.unique(labels, return_counts=True)
    if len(unique) < 2 or int(counts.min()) < 4:
        raise DataInsufficientError("Training requires at least four examples for each of two careers.")

    from sklearn.model_selection import train_test_split
    from sklearn.preprocessing import LabelEncoder

    base_seed = split_seed if split_seed is not None else int(datetime.now(UTC).timestamp()) % 100000
    features = build_training_matrix(profiles)
    label_encoder = LabelEncoder()
    encoded_labels = label_encoder.fit_transform(labels)
    x_development, x_holdout, y_development, y_holdout = train_test_split(
        features, encoded_labels, test_size=0.2, random_state=base_seed, stratify=encoded_labels
    )
    x_fit, x_early_stop, y_fit, y_early_stop = train_test_split(
        x_development,
        y_development,
        test_size=0.2,
        random_state=base_seed + 1,
        stratify=y_development,
    )
    x_train, x_calibration, y_train, y_calibration = train_test_split(
        x_fit,
        y_fit,
        test_size=0.15,
        random_state=base_seed + 2,
        stratify=y_fit,
    )
    estimator = new_classifier(len(x_train), len(unique))
    estimator.fit(x_train, y_train, eval_set=[(x_early_stop, y_early_stop)], verbose=False)
    calibrated, calibration_method = calibrate_classifier(estimator, len(profiles))
    calibrated.fit(x_calibration, y_calibration)
    metrics = evaluate_classifier(calibrated, x_holdout, y_holdout)
    tree_model = estimator
    artifact = {
        "calibrated": calibrated,
        "tree_model": tree_model,
        "classes": label_encoder.classes_.tolist(),
        "calibration_method": calibration_method,
    }
    registry = registry or ModelRegistry()
    version = datetime.now(UTC).strftime("v%Y%m%d%H%M%S")
    minimum_delta = float(os.getenv("MODEL_MIN_ACCURACY_DELTA", "-0.02"))
    active_version = registry.active_version("career_xgb")
    active_metadata = registry.metadata("career_xgb", active_version) if active_version else None
    accepted = (
        active_metadata is None
        or metrics["macro_f1"] >= active_metadata["metrics"]["macro_f1"] + minimum_delta
    )
    metadata = registry.register(
        "career_xgb",
        version,
        artifact,
        trained_on=trained_on,
        n_rows=len(profiles),
        metrics=metrics | {"calibration_method": calibration_method, "live_rows": added_live, "split_seed": base_seed},
        status="validating" if accepted else "rejected",
        feature_names=list(FEATURE_NAMES),
    )
    if accepted:
        metadata = registry.activate("career_xgb", version)
    return metadata | {"promotion": "active" if accepted else "rejected"}