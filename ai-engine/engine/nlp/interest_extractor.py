from __future__ import annotations

import re
from typing import Any

import numpy as np

from engine.nlp.embeddings import embed_texts


def extract_interests(
    text: str,
    taxonomy: list[dict[str, Any]],
    *,
    threshold: float = 0.35,
    limit: int = 8,
) -> dict[str, Any]:
    tokens = re.findall(r"[a-z0-9+#.]+", text.lower())
    if len(tokens) < 6 or not taxonomy:
        return {"suggested_tags": [], "needs_more_detail": True}

    source_vector = np.asarray(embed_texts([text])[0], dtype=np.float32)
    terms = set(tokens)
    matches = []
    for item in taxonomy:
        tag = str(item.get("tag") or item.get("name") or "").strip()
        aliases = [str(alias).strip() for alias in item.get("aliases", []) if str(alias).strip()]
        if not tag:
            continue
        matched = [value for value in [tag, *aliases] if _contains_phrase(text, value)]
        vector = item.get("embedding")
        if not vector:
            vector = embed_texts([" ".join([tag, *aliases])])[0]
        candidate = np.asarray(vector, dtype=np.float32)
        if candidate.shape != source_vector.shape:
            continue
        similarity = float(np.dot(source_vector, candidate))
        keyword_matches = [word for word in set(re.findall(r"[a-z0-9+#.]+", " ".join(matched).lower())) if word in terms]
        confidence = min(1.0, similarity + (0.15 if matched else 0.0) + 0.03 * len(keyword_matches))
        if confidence >= threshold:
            matches.append(
                {
                    "domain": item.get("domain") or item.get("domain_name") or item.get("domain_id"),
                    "domain_id": item.get("domain_id"),
                    "tag": tag,
                    "confidence": round(confidence, 4),
                    "keywords": sorted(set(keyword_matches)),
                }
            )
    matches.sort(key=lambda value: value["confidence"], reverse=True)
    selected = matches[:limit]
    return {"suggested_tags": selected, "needs_more_detail": not bool(selected)}


def _contains_phrase(text: str, phrase: str) -> bool:
    return re.search(rf"(?<!\w){re.escape(phrase.lower())}(?!\w)", text.lower()) is not None