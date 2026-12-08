from __future__ import annotations

import json
import os
import re
import tempfile
from datetime import UTC, datetime
from pathlib import Path
from typing import Any


class ModelRegistry:
    """Small file-backed registry with atomic active-version pointers."""

    def __init__(self, root: str | Path | None = None):
        self.root = Path(root or os.getenv("MODEL_REGISTRY_DIR", Path(__file__).parent / "versions"))
        self.root.mkdir(parents=True, exist_ok=True)
        self._loaded: dict[tuple[str, str], tuple[Any, dict[str, Any]]] = {}
        self._last_healthy: dict[str, tuple[Any, dict[str, Any]]] = {}

    def register(
        self,
        name: str,
        version: str,
        artifact: Any,
        *,
        trained_on: str,
        n_rows: int,
        metrics: dict[str, Any],
        status: str = "validating",
        feature_names: list[str] | None = None,
    ) -> dict[str, Any]:
        if not re.fullmatch(r"[a-z0-9_-]+", name) or not re.fullmatch(r"[a-zA-Z0-9._-]+", version):
            raise ValueError("Model name or version contains unsupported characters.")
        if trained_on not in {"synthetic", "real", "mixed"}:
            raise ValueError("trained_on must be synthetic, real, or mixed.")
        import joblib

        target = self.root / name / version
        target.mkdir(parents=True, exist_ok=False)
        artifact_path = target / "model.joblib"
        joblib.dump(artifact, artifact_path)
        metadata = {
            "model_name": name,
            "version": version,
            "trained_at": datetime.now(UTC).isoformat(),
            "trained_on": trained_on,
            "n_rows": n_rows,
            "metrics": metrics,
            "artifact_path": str(artifact_path),
            "status": status,
            "feature_names": feature_names or [],
        }
        (target / "metadata.json").write_text(json.dumps(metadata, indent=2), encoding="utf-8")
        return metadata

    def activate(self, name: str, version: str) -> dict[str, Any]:
        metadata = self.metadata(name, version)
        if metadata is None:
            raise FileNotFoundError(f"Model version {name}/{version} is not registered.")
        pointer = self.root / name / "current.json"
        pointer.parent.mkdir(parents=True, exist_ok=True)
        handle, temporary = tempfile.mkstemp(dir=pointer.parent, prefix="current-", suffix=".json")
        try:
            with os.fdopen(handle, "w", encoding="utf-8") as output:
                json.dump({"version": version}, output)
                output.flush()
                os.fsync(output.fileno())
            os.replace(temporary, pointer)
        finally:
            if os.path.exists(temporary):
                os.unlink(temporary)
        # Archive any previously active versions of this model so only one version is active
        model_dir = self.root / name
        if model_dir.exists():
            for other_dir in model_dir.iterdir():
                if other_dir.is_dir() and other_dir.name != version:
                    other_meta = self.metadata(name, other_dir.name)
                    if other_meta and other_meta.get("status") == "active":
                        other_meta["status"] = "archived"
                        (other_dir / "metadata.json").write_text(
                            json.dumps(other_meta, indent=2), encoding="utf-8"
                        )
        metadata["status"] = "active"
        (self.root / name / version / "metadata.json").write_text(
            json.dumps(metadata, indent=2), encoding="utf-8"
        )
        return metadata

    def active_version(self, name: str) -> str | None:
        pointer = self.root / name / "current.json"
        if not pointer.exists():
            return None
        return json.loads(pointer.read_text(encoding="utf-8")).get("version")

    def metadata(self, name: str, version: str) -> dict[str, Any] | None:
        path = self.root / name / version / "metadata.json"
        return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None

    def load(self, name: str, version: str | None = None) -> tuple[Any, dict[str, Any]]:
        import joblib

        selected = version or self.active_version(name)
        if selected is None:
            raise FileNotFoundError(f"No active model registered for {name}.")
        metadata = self.metadata(name, selected)
        if metadata is None:
            if version is None and name in self._last_healthy:
                artifact, previous_metadata = self._last_healthy[name]
                return artifact, dict(previous_metadata) | {"stale": True}
            raise FileNotFoundError(f"Model metadata missing for {name}/{selected}.")
        key = (name, selected)
        if key in self._loaded:
            artifact, loaded_metadata = self._loaded[key]
            return artifact, dict(loaded_metadata)
        try:
            artifact = joblib.load(metadata["artifact_path"])
        except Exception:
            if version is None and name in self._last_healthy:
                artifact, previous_metadata = self._last_healthy[name]
                fallback_metadata = dict(previous_metadata) | {"stale": True}
                return artifact, fallback_metadata
            raise
        self._loaded[key] = (artifact, dict(metadata))
        self._last_healthy[name] = (artifact, dict(metadata))
        return artifact, metadata

    def list_versions(self, name: str | None = None) -> list[dict[str, Any]]:
        names = [name] if name else [path.name for path in self.root.iterdir() if path.is_dir()]
        results = []
        for model_name in names:
            model_dir = self.root / model_name
            if not model_dir.exists():
                continue
            active = self.active_version(model_name)
            for version_dir in model_dir.iterdir():
                if version_dir.is_dir():
                    metadata = self.metadata(model_name, version_dir.name)
                    if metadata:
                        is_current = version_dir.name == active
                        metadata["is_current"] = is_current
                        if is_current:
                            metadata["status"] = "active"
                        elif metadata.get("status") == "active":
                            metadata["status"] = "archived"
                        results.append(metadata)
        return sorted(results, key=lambda item: (item["model_name"], item["trained_at"]))