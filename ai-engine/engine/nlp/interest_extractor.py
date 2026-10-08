from __future__ import annotations

import re
from typing import Any

import numpy as np

from engine.nlp.embeddings import embed_texts


def extract_interests(
    text: str,
    taxonomy: list[dict[str, Any]],
    *,
    threshold: float = 0.25,
    limit: int = 8,
) -> dict[str, Any]:
    norm_text = re.sub(r"[-_/]+", " ", text.lower()).strip()
    tokens = re.findall(r"[a-z0-9+#.]+", norm_text)
    if len(tokens) < 1 or not taxonomy:
        return {"suggested_tags": [], "needs_more_detail": True}

    source_vector = np.asarray(embed_texts([norm_text])[0], dtype=np.float32)
    terms = set(tokens)
    matches = []
    for item in taxonomy:
        tag = str(item.get("tag") or item.get("name") or "").strip()
        tag_norm = re.sub(r"[-_/]+", " ", tag.lower())
        item_aliases = [str(alias).strip() for alias in item.get("aliases", []) if str(alias).strip()]
        auto_aliases: list[str] = []

        if any(k in tag_norm for k in ["web", "full stack", "frontend", "backend", "software engineering", "react", "node", "next", "express", "django"]):
            auto_aliases.extend(["web", "web developer", "web development", "website", "full stack", "frontend", "backend", "web developer", "software engineer", "developer", "coding"])
        if "react" in tag_norm:
            auto_aliases.extend(["react", "react.js", "reactjs", "frontend"])
        elif "node" in tag_norm:
            auto_aliases.extend(["node", "node.js", "nodejs", "backend"])
        elif "artificial intelligence" in tag_norm or "ai" == tag_norm:
            auto_aliases.extend(["ai", "ai engineer", "artificial intelligence", "intelligent software"])
        elif "machine learning" in tag_norm:
            auto_aliases.extend(["ml", "ml engineer", "machine learning"])
        elif "deep learning" in tag_norm:
            auto_aliases.extend(["dl", "deep learning", "neural network"])
        elif "natural language processing" in tag_norm:
            auto_aliases.extend(["nlp", "language model", "llm"])
        elif "computer vision" in tag_norm:
            auto_aliases.extend(["cv", "vision", "image processing"])
        elif "user experience" in tag_norm or "ux" in tag_norm:
            auto_aliases.extend(["ux", "ux designer", "user experience", "ui ux"])
        elif "user interface" in tag_norm or "ui" in tag_norm:
            auto_aliases.extend(["ui", "ui designer", "user interface", "ui ux"])
        elif "data science" in tag_norm:
            auto_aliases.extend(["data scientist", "data analyst", "data science", "analytics"])
        elif "cybersecurity" in tag_norm:
            auto_aliases.extend(["security", "cyber", "infosec", "ethical hacking", "hacker"])
        elif "cloud" in tag_norm or "devops" in tag_norm:
            auto_aliases.extend(["cloud engineer", "devops", "cloud", "aws", "docker"])
        elif "business analysis" in tag_norm:
            auto_aliases.extend(["business analyst", "ba", "product manager"])
        elif "mobile" in tag_norm or "flutter" in tag_norm:
            auto_aliases.extend(["mobile", "app developer", "flutter", "react native", "android", "ios"])

        all_aliases = list({*item_aliases, *auto_aliases})
        matched_phrases = [
            val for val in [tag, *all_aliases]
            if _contains_phrase(norm_text, re.sub(r"[-_/]+", " ", val.lower()))
        ]
        vector = item.get("embedding")
        if not vector:
            vector = embed_texts([" ".join([tag, *all_aliases])])[0]
        candidate = np.asarray(vector, dtype=np.float32)
        similarity = float(np.dot(source_vector, candidate)) if candidate.shape == source_vector.shape else 0.0

        keyword_matches = [
            word for word in set(re.findall(r"[a-z0-9+#.]+", " ".join(matched_phrases).lower()))
            if word in terms
        ]

        if matched_phrases:
            confidence = min(1.0, 0.60 + 0.15 * min(3, len(matched_phrases)) + 0.05 * len(keyword_matches))
        else:
            confidence = min(1.0, max(0.0, similarity))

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
    seen_tags: set[str] = set()
    deduped = []
    for m in matches:
        if m["tag"] not in seen_tags:
            seen_tags.add(m["tag"])
            deduped.append(m)
    selected = deduped[:limit]
    return {"suggested_tags": selected, "needs_more_detail": not bool(selected)}


def _contains_phrase(text: str, phrase: str) -> bool:
    clean_p = phrase.strip().lower()
    if not clean_p:
        return False
    return re.search(rf"(?<!\w){re.escape(clean_p)}(?!\w)", text.lower()) is not None