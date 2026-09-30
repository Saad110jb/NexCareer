from __future__ import annotations

import hashlib
import logging
import re
from typing import Sequence

import numpy as np

from engine.rag.vector_store import VECTOR_DIMENSIONS

logger = logging.getLogger("nexcareer.ai.embeddings")
_model = None
_model_attempted = False


def embed_texts(texts: Sequence[str]) -> list[list[float]]:
    cleaned = [" ".join(str(text).split()) for text in texts]
    if not cleaned:
        return []
    model = _load_model()
    if model is not None:
        try:
            vectors = model.encode(cleaned, normalize_embeddings=True, convert_to_numpy=True)
            if vectors.shape[1] == VECTOR_DIMENSIONS:
                return vectors.astype(np.float32).tolist()
        except Exception:
            logger.exception("sentence_transformer_embedding_failed")
    return [_hash_embedding(text) for text in cleaned]


def _load_model():
    global _model, _model_attempted
    if _model_attempted:
        return _model
    _model_attempted = True
    try:
        from sentence_transformers import SentenceTransformer

        _model = SentenceTransformer("all-MiniLM-L6-v2")
    except Exception as exc:
        logger.warning("sentence_transformer_unavailable_using_hash_fallback: %s", exc)
    return _model


def _hash_embedding(text: str) -> list[float]:
    vector = np.zeros(VECTOR_DIMENSIONS, dtype=np.float32)
    tokens = re.findall(r"[a-z0-9+#.]+", text.lower())
    features = tokens + [f"{left}_{right}" for left, right in zip(tokens, tokens[1:])]
    for feature in features:
        digest = hashlib.blake2b(feature.encode(), digest_size=8).digest()
        index = int.from_bytes(digest[:4], "big") % VECTOR_DIMENSIONS
        sign = 1.0 if digest[4] & 1 else -1.0
        vector[index] += sign
    norm = float(np.linalg.norm(vector))
    if norm:
        vector /= norm
    return vector.tolist()