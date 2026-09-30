from __future__ import annotations

from typing import Any

import numpy as np


def evaluate_classifier(model: Any, features: np.ndarray, labels: np.ndarray) -> dict[str, Any]:
    predictions = model.predict(features)
    probabilities = model.predict_proba(features)
    classes = [value.item() if hasattr(value, "item") else value for value in model.classes_]
    accuracy = float(np.mean(predictions == labels))
    f1_scores = []
    for category in classes:
        true_positive = int(np.sum((predictions == category) & (labels == category)))
        false_positive = int(np.sum((predictions == category) & (labels != category)))
        false_negative = int(np.sum((predictions != category) & (labels == category)))
        precision = true_positive / max(1, true_positive + false_positive)
        recall = true_positive / max(1, true_positive + false_negative)
        f1_scores.append(2 * precision * recall / max(1e-12, precision + recall))
    top_k = min(3, probabilities.shape[1])
    top_classes = np.argsort(probabilities, axis=1)[:, -top_k:]
    class_to_index = {category: index for index, category in enumerate(classes)}
    top3 = float(
        np.mean([class_to_index[label] in indexes for label, indexes in zip(labels, top_classes, strict=True)])
    )
    confusion = [
        [int(np.sum((labels == actual) & (predictions == predicted))) for predicted in classes]
        for actual in classes
    ]
    return {
        "accuracy": accuracy,
        "macro_f1": float(np.mean(f1_scores)),
        "top3_acc": top3,
        "classes": classes,
        "confusion_matrix": confusion,
    }