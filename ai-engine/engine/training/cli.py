from __future__ import annotations

import json

from engine.training.pipeline import train_career_model


def main() -> None:
    print(json.dumps(train_career_model(), indent=2))


if __name__ == "__main__":
    main()