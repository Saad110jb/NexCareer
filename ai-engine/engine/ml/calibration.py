from __future__ import annotations


def calibrate_classifier(estimator, row_count: int, folds: int = 3):
    from sklearn.calibration import CalibratedClassifierCV
    from sklearn.frozen import FrozenEstimator

    method = "isotonic" if row_count >= 1000 else "sigmoid"
    calibrated = CalibratedClassifierCV(
        estimator=FrozenEstimator(estimator),
        method=method,
    )
    return calibrated, method