from __future__ import annotations

import json
from pathlib import Path

LABELS_PATH = Path(__file__).with_name("career_labels.json")
CAREER_LABELS: dict[str, str] = json.loads(LABELS_PATH.read_text(encoding="utf-8"))