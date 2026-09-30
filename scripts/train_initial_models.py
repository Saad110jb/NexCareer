"""Train and register the initial career model from synthetic/alumni CSV data."""
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "ai-engine"))
from engine.training.pipeline import train_career_model

if __name__ == "__main__":
    print(json.dumps(train_career_model(), indent=2))
