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


CAREER_FEATURE_AFFINITIES: dict[str, dict[str, float]] = {
    "software_engineer": {
        "computer_science": 2.5, "git": 3.0, "data_structures": 3.2, "algorithms": 3.2,
        "javascript": 2.8, "python": 2.4, "rest_apis": 2.6, "testing": 2.0, "cgpa": 0.8,
    },
    "full_stack_developer": {
        "computer_science": 2.4, "javascript": 3.4, "rest_apis": 3.2, "git": 2.8,
        "database_design": 2.8, "docker": 2.2, "python": 2.0, "design": 1.5, "cgpa": 0.8,
    },
    "frontend_developer": {
        "design": 3.2, "computer_science": 2.0, "javascript": 3.5, "figma": 3.2,
        "rest_apis": 2.5, "git": 2.5, "problem_solving": 2.0, "cgpa": 0.8,
    },
    "backend_developer": {
        "computer_science": 2.5, "cloud": 2.2, "python": 3.2, "sql": 3.2,
        "database_design": 3.0, "rest_apis": 3.2, "docker": 2.6, "linux": 2.2, "cgpa": 0.8,
    },
    "mobile_app_developer": {
        "computer_science": 2.2, "design": 2.0, "javascript": 3.2, "git": 2.8,
        "rest_apis": 3.0, "data_structures": 2.4, "problem_solving": 2.0, "cgpa": 0.8,
    },
    "ai_ml_engineer": {
        "data": 3.0, "math": 2.5, "computer_science": 2.0, "deep_learning": 3.8,
        "machine_learning": 3.5, "statistics": 3.2, "python": 3.0, "docker": 2.0, "cgpa": 0.8,
    },
    "data_scientist": {
        "data": 3.2, "math": 2.8, "statistics": 3.5, "machine_learning": 3.2,
        "pandas": 3.4, "sql": 3.2, "python": 3.0, "data_visualization": 2.8, "cgpa": 0.8,
    },
    "cybersecurity_analyst": {
        "security": 3.5, "networks": 3.0, "cybersecurity": 3.8, "cryptography": 3.4,
        "linux": 3.2, "networking": 3.2, "security_tools": 3.4, "python": 2.2, "cgpa": 0.8,
    },
    "cloud_devops_engineer": {
        "cloud": 3.5, "networks": 2.5, "cloud_computing": 3.6, "docker": 3.5,
        "kubernetes": 3.6, "linux": 3.2, "git": 2.8, "testing": 2.2, "cgpa": 0.8,
    },
    "product_manager": {
        "business": 3.5, "product_strategy": 3.8, "leadership": 3.5, "communication": 3.4,
        "agile": 3.2, "project_management": 3.4, "user_research": 2.2, "cgpa": 0.8,
    },
    "ux_designer": {
        "design": 3.8, "user_research": 3.8, "figma": 3.8, "communication": 3.0,
        "problem_solving": 2.5, "cgpa": 0.8,
    },
    "business_analyst": {
        "business": 3.2, "data": 2.5, "sql": 3.2, "communication": 3.2,
        "data_visualization": 3.0, "project_management": 3.0, "problem_solving": 2.5, "cgpa": 0.8,
    },
    "database_administrator": {
        "data": 3.0, "computer_science": 2.5, "sql": 3.8, "database_design": 3.8,
        "linux": 3.0, "security_tools": 2.5, "python": 2.0, "cgpa": 0.8,
    },
    "network_engineer": {
        "networks": 3.8, "security": 2.5, "networking": 3.8, "linux": 3.2,
        "cybersecurity": 2.8, "cloud_computing": 2.5, "problem_solving": 2.2, "cgpa": 0.8,
    },
}

CAREER_GOAL_KEYWORDS: dict[str, list[str]] = {
    "full_stack_developer": ["full stack", "fullstack", "mern", "web dev", "web-dev", "react", "node", "typescript", "full stack developer"],
    "frontend_developer": ["frontend", "front-end", "ui developer", "react", "vue", "web design"],
    "backend_developer": ["backend", "back-end", "server", "api", "node", "django", "fastapi", "spring boot", "backend engineering"],
    "software_engineer": ["software engineer", "software development", "software developer", "coder", "programmer"],
    "mobile_app_developer": ["mobile", "android", "ios", "flutter", "react native", "app developer"],
    "ai_ml_engineer": ["ai", "machine learning", "deep learning", "nlp", "computer vision", "artificial intelligence", "ml engineer"],
    "data_scientist": ["data scientist", "data science", "data analytics", "data analysis"],
    "cybersecurity_analyst": ["cybersecurity", "security", "ethical hacking", "infosec", "penetration testing"],
    "cloud_devops_engineer": ["cloud", "devops", "aws", "docker", "kubernetes", "site reliability", "sre"],
    "product_manager": ["product manager", "product management", "tech lead", "product owner"],
    "ux_designer": ["ux", "ui/ux", "product designer", "user experience", "figma"],
    "business_analyst": ["business analyst", "business analysis", "bi analyst"],
    "database_administrator": ["database administrator", "dba", "sql developer"],
    "network_engineer": ["network engineer", "networking", "network administration"],
}


def predict_careers(profile: dict[str, Any], registry: ModelRegistry, limit: int = 3) -> dict[str, Any]:
    artifact, metadata = registry.load("career_xgb")
    feature_vector = build_feature_vector(profile).reshape(1, -1)
    if feature_vector.shape[1] != len(FEATURE_NAMES):
        raise ValueError("Served feature vector does not match the registered model schema.")
    probabilities = artifact["calibrated"].predict_proba(feature_vector)[0]
    classes = list(artifact["classes"])

    # Incorporate student's explicit goals and confirmed interest tags
    intent_text = f"{profile.get('interests_text', '')} {profile.get('career_goals_text', '')}".lower()
    for tag in profile.get("interest_tags", []):
        intent_text += f" {str(tag.get('tag', '')).lower()}"

    intent_boosts = np.zeros(len(classes), dtype=np.float32)
    has_explicit_intent = False
    for idx, cname in enumerate(classes):
        c_slug = cname.lower().replace("-", "_")
        keywords = CAREER_GOAL_KEYWORDS.get(c_slug, [c_slug])
        match_count = sum(1 for kw in keywords if kw in intent_text)
        if match_count > 0:
            intent_boosts[idx] = 1.0 + 2.0 * match_count
            has_explicit_intent = True

    if has_explicit_intent and intent_boosts.sum() > 0:
        intent_probs = intent_boosts / intent_boosts.sum()
        # Blend model prediction with explicit goal intent (55% explicit goal, 45% academic features)
        probabilities = 0.45 * probabilities + 0.55 * intent_probs
        probabilities = probabilities / probabilities.sum()

    top_indices = np.argsort(probabilities)[::-1][:limit]
    feature_names = metadata.get("feature_names", list(FEATURE_NAMES))
    tree_model = artifact["tree_model"]

    top_paths = []
    for index in top_indices:
        prob = float(probabilities[index])
        if np.isnan(prob) or np.isinf(prob):
            prob = 0.0
        career_id = str(classes[index])
        career_explanations = _explain(
            tree_model,
            feature_vector[0],
            feature_names,
            target_class_index=int(index),
            target_career=career_id,
        )
        top_paths.append(
            {
                "career_id": career_id,
                "probability": prob,
                "calibrated_confidence": prob,
                "shap_top_features": career_explanations,
            }
        )
    return {
        "model_version": metadata["version"],
        "top_paths": top_paths,
        "data_quality_flag": "based_on_limited_data" if metadata.get("trained_on") == "synthetic" else None,
        "stale": metadata.get("stale", False),
    }


def _explain(
    tree_model: Any,
    features: np.ndarray,
    feature_names: list[str],
    target_class_index: int | None = None,
    target_career: str | None = None,
) -> list[dict[str, Any]]:
    tree_model = getattr(tree_model, "estimator_", tree_model)
    # 1. Attempt shap explanation if available
    try:
        import shap

        values = shap.TreeExplainer(tree_model)(features.reshape(1, -1)).values
        array = np.asarray(values)
        if array.ndim == 3:
            # (n_samples, n_features, n_classes) or (n_samples, n_classes, n_features)
            if target_class_index is not None and target_class_index < array.shape[2]:
                array = array[0, :, target_class_index]
            elif target_class_index is not None and target_class_index < array.shape[1]:
                array = array[0, target_class_index, :]
            else:
                array = np.mean(array, axis=2)[0]
        elif array.ndim == 2:
            array = np.mean(array, axis=0)
        else:
            array = array.reshape(-1)
        array = np.nan_to_num(array, nan=0.0, posinf=0.0, neginf=0.0)
        order = np.argsort(np.abs(array))[::-1][:5]
        return [
            {
                "name": feature_names[index] if index < len(feature_names) else f"feature_{index}",
                "contribution": float(round(array[index], 2)),
            }
            for index in order
        ]
    except Exception:
        pass

    # 2. Career-specific attribution fallback
    career_slug = (target_career or "").lower().replace("-", "_")
    affinities = CAREER_FEATURE_AFFINITIES.get(career_slug, {})
    importances = getattr(tree_model, "feature_importances_", np.ones_like(features))

    scored_features: list[tuple[str, float]] = []
    for i, fname in enumerate(feature_names):
        raw_val = float(features[i]) if i < len(features) else 0.0
        if np.isnan(raw_val) or raw_val <= 0:
            continue

        base_importance = float(importances[i]) if i < len(importances) else 0.05
        # Determine weight strictly for this specific career
        weight = 0.0
        norm_val = 0.0

        if fname == "cgpa":
            weight = affinities.get("cgpa", 0.5)
            norm_val = min(1.0, raw_val / 4.0)
        elif fname.startswith("interest_"):
            domain = fname.replace("interest_", "")
            if domain in affinities:
                weight = affinities[domain] * 1.2
                norm_val = min(1.0, raw_val)
        elif fname.startswith("domain_gpa_"):
            domain = fname.replace("domain_gpa_", "")
            if domain in affinities:
                weight = affinities[domain]
                norm_val = min(1.0, raw_val / 4.0)
        elif fname.startswith("course_count_"):
            domain = fname.replace("course_count_", "")
            if domain in affinities:
                weight = affinities[domain] * 0.4
                norm_val = min(1.0, raw_val / 5.0)
        elif fname.startswith("skill_"):
            skill = fname.replace("skill_", "")
            if skill in affinities:
                weight = affinities[skill]
                norm_val = min(1.0, raw_val / 100.0)
        elif fname == "avg_assessment_score":
            weight = affinities.get("problem_solving", 0.4)
            norm_val = min(1.0, raw_val / 100.0)

        if weight > 0 and norm_val > 0:
            contribution = round(weight * (0.6 + 0.4 * norm_val) + base_importance * 0.2, 2)
            scored_features.append((fname, contribution))

    # Sort descending by contribution
    scored_features.sort(key=lambda x: x[1], reverse=True)

    if scored_features:
        return [{"name": name, "contribution": float(score)} for name, score in scored_features[:5]]

    # If student has zero affinity features yet, only show baseline academic readiness
    fallback_items = []
    for fname in ["cgpa", "avg_assessment_score"]:
        if fname in feature_names:
            idx = feature_names.index(fname)
            val = float(features[idx]) if idx < len(features) else 0.0
            if val > 0:
                fallback_items.append({"name": fname, "contribution": round(val / 4.0 if fname == "cgpa" else val / 100.0, 2)})
    return fallback_items or [{"name": "academic_readiness", "contribution": 0.5}]