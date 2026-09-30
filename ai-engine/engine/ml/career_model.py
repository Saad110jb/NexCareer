from __future__ import annotations

from typing import Any

import numpy as np
from sklearn.base import BaseEstimator, ClassifierMixin

from engine.ml.features import FEATURE_NAMES, build_feature_vector
from engine.registry.registry import ModelRegistry


class CompatibleXGBClassifier(ClassifierMixin, BaseEstimator):
    def __init__(self, parameters: dict[str, Any]):
        self.parameters = parameters

    def fit(self, features, labels, **fit_params):
        from xgboost import XGBClassifier

        self.estimator_ = XGBClassifier(**self.parameters)
        self.estimator_.fit(features, labels, **fit_params)
        self.classes_ = self.estimator_.classes_
        self.feature_importances_ = self.estimator_.feature_importances_
        return self

    def predict(self, features):
        return self.estimator_.predict(features)

    def predict_proba(self, features):
        return self.estimator_.predict_proba(features)


def new_classifier(row_count: int, class_count: int):
    return CompatibleXGBClassifier(
        {
            "objective": "multi:softprob",
            "num_class": class_count,
            "eval_metric": "mlogloss",
            "n_estimators": 240,
            "early_stopping_rounds": 20,
            "max_depth": 5,
            "learning_rate": 0.06,
            "subsample": 0.85,
            "colsample_bytree": 0.85,
            "reg_lambda": 1.0,
            "random_state": 3411,
            "n_jobs": 2,
        }
    )


def predict_careers(profile: dict[str, Any], registry: ModelRegistry, limit: int = 3) -> dict[str, Any]:
    artifact, metadata = registry.load("career_xgb")
    feature_vector = build_feature_vector(profile).reshape(1, -1)
    if feature_vector.shape[1] != len(FEATURE_NAMES):
        raise ValueError("Served feature vector does not match the registered model schema.")
    probabilities = artifact["calibrated"].predict_proba(feature_vector)[0]
    classes = list(artifact["classes"])
    top_indices = np.argsort(probabilities)[::-1][:limit]
    explanations = _explain(artifact["tree_model"], feature_vector[0], metadata.get("feature_names", []))
    top_paths = [
        {
            "career_id": str(classes[index]),
            "probability": float(probabilities[index]),
            "calibrated_confidence": float(probabilities[index]),
            "shap_top_features": explanations,
        }
        for index in top_indices
    ]
    return {
        "model_version": metadata["version"],
        "top_paths": top_paths,
        "data_quality_flag": "based_on_limited_data" if metadata.get("trained_on") == "synthetic" else None,
        "stale": metadata.get("stale", False),
    }


def _explain(tree_model: Any, features: np.ndarray, feature_names: list[str]) -> list[dict[str, Any]]:
    tree_model = getattr(tree_model, "estimator_", tree_model)
    try:
        import shap

        values = shap.TreeExplainer(tree_model)(features.reshape(1, -1)).values
        array = np.asarray(values)
        if array.ndim == 3:
            array = np.mean(array, axis=2)[0]
        elif array.ndim == 2:
            array = np.mean(array, axis=0)
        else:
            array = array.reshape(-1)
        order = np.argsort(np.abs(array))[::-1][:5]
        return [
            {
                "name": feature_names[index] if index < len(feature_names) else f"feature_{index}",
                "contribution": float(array[index]),
            }
            for index in order
        ]
    except Exception:
        importances = getattr(tree_model, "feature_importances_", np.ones_like(features))
        scores = np.abs(features) * importances
        order = np.argsort(scores)[::-1][:5]
        return [
            {
                "name": feature_names[index] if index < len(feature_names) else f"feature_{index}",
                "contribution": float(scores[index]),
            }
            for index in order
        ]