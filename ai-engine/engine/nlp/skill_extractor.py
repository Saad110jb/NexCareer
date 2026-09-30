from __future__ import annotations

import re
from typing import Any

from engine.nlp.embeddings import embed_texts


def extract_skills(text: str, taxonomy: list[dict[str, Any]]) -> dict[str, Any]:
    text_lower = text.lower()
    phrase_matches = _spacy_matches(text, taxonomy)
    found: dict[str, dict[str, Any]] = {}
    for skill in taxonomy:
        name = str(skill.get("name", "")).strip()
        aliases = [str(item).strip() for item in skill.get("aliases", []) if str(item).strip()]
        phrases = [name, *aliases]
        skill_id = str(skill.get("id") or skill.get("skill_id"))
        matched = phrase_matches.get(skill_id, [])
        if not matched:
            matched = [phrase for phrase in phrases if phrase and _contains_phrase(text_lower, phrase)]
        if matched:
            found[skill_id] = {
                "skill_id": skill_id,
                "name": name,
                "confidence": 0.98 if name.lower() in [value.lower() for value in matched] else 0.9,
                "matched_terms": matched,
            }
    if found:
        return {"skills": list(found.values()), "skill_candidates": []}

    text_vector = embed_texts([text])[0]
    candidates = []
    for skill in taxonomy:
        vector = skill.get("embedding")
        if not vector:
            continue
        if len(vector) != len(text_vector):
            continue
        similarity = sum(left * right for left, right in zip(text_vector, vector, strict=True))
        if similarity >= 0.6:
            candidates.append(
                {"skill_id": str(skill.get("id")), "name": skill.get("name"), "confidence": round(similarity, 4)}
            )
    candidates.sort(key=lambda value: value["confidence"], reverse=True)
    return {"skills": candidates[:20], "skill_candidates": []}


def _contains_phrase(text: str, phrase: str) -> bool:
    return re.search(rf"(?<!\w){re.escape(phrase.lower())}(?!\w)", text) is not None


def _spacy_matches(text: str, taxonomy: list[dict[str, Any]]) -> dict[str, list[str]]:
    try:
        import spacy
        from spacy.matcher import PhraseMatcher
    except ImportError:
        return {}

    language = spacy.blank("en")
    matcher = PhraseMatcher(language.vocab, attr="LOWER")
    for skill in taxonomy:
        skill_id = str(skill.get("id") or skill.get("skill_id"))
        phrases = [skill.get("name", ""), *skill.get("aliases", [])]
        patterns = [language.make_doc(str(phrase)) for phrase in phrases if str(phrase).strip()]
        if patterns:
            matcher.add(skill_id, patterns)
    document = language(text)
    matches: dict[str, list[str]] = {}
    for match_id, start, end in matcher(document):
        skill_id = language.vocab.strings[match_id]
        matches.setdefault(skill_id, []).append(document[start:end].text)
    return matches