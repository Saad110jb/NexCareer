from __future__ import annotations

import numpy as np


def population_stability_index(expected, actual, bins: int = 10) -> float:
    reference = np.asarray(expected, dtype=float)
    current = np.asarray(actual, dtype=float)
    reference = reference[np.isfinite(reference)]
    current = current[np.isfinite(current)]
    if not len(reference) or not len(current):
        raise ValueError("PSI requires non-empty finite reference and current values.")
    edges = np.unique(np.quantile(reference, np.linspace(0, 1, bins + 1)))
    if len(edges) < 2:
        return 0.0
    expected_counts = np.histogram(reference, bins=edges)[0].astype(float)
    actual_counts = np.histogram(current, bins=edges)[0].astype(float)
    expected_share = np.clip(expected_counts / len(reference), 1e-6, None)
    actual_share = np.clip(actual_counts / len(current), 1e-6, None)
    return float(np.sum((actual_share - expected_share) * np.log(actual_share / expected_share)))