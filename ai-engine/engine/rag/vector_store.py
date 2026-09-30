from __future__ import annotations

import math
import os
from abc import ABC, abstractmethod
from typing import Any

import numpy as np


VECTOR_DIMENSIONS = 384


class VectorStore(ABC):
    @abstractmethod
    async def upsert(
        self,
        *,
        owner_type: str,
        owner_id: str,
        vector: list[float],
        text: str,
        chunk_index: int = 0,
        meta: dict[str, Any] | None = None,
    ) -> str:
        raise NotImplementedError

    @abstractmethod
    async def search(
        self,
        vector: list[float],
        *,
        limit: int = 10,
        filters: dict[str, Any] | None = None,
    ) -> list[dict[str, Any]]:
        raise NotImplementedError


def _validated_vector(vector: list[float]) -> np.ndarray:
    array = np.asarray(vector, dtype=np.float32)
    if array.shape != (VECTOR_DIMENSIONS,):
        raise ValueError(f"Vectors must contain exactly {VECTOR_DIMENSIONS} dimensions.")
    if not np.isfinite(array).all():
        raise ValueError("Vectors must contain only finite values.")
    norm = float(np.linalg.norm(array))
    if norm == 0 or not math.isfinite(norm):
        raise ValueError("A zero-length vector cannot be indexed or searched.")
    return array


class LocalVectorStore(VectorStore):
    def __init__(self, db: Any):
        self.collection = db["embeddings"]

    async def upsert(
        self,
        *,
        owner_type: str,
        owner_id: str,
        vector: list[float],
        text: str,
        chunk_index: int = 0,
        meta: dict[str, Any] | None = None,
    ) -> str:
        values = _validated_vector(vector).tolist()
        identity = {"owner_type": owner_type, "owner_id": owner_id, "chunk_index": chunk_index}
        await self.collection.update_one(
            identity,
            {"$set": identity | {"vector": values, "text": text, "meta": meta or {} }},
            upsert=True,
        )
        document = await self.collection.find_one(identity)
        return str(document["_id"])

    async def search(
        self,
        vector: list[float],
        *,
        limit: int = 10,
        filters: dict[str, Any] | None = None,
    ) -> list[dict[str, Any]]:
        if limit < 1 or limit > 100:
            raise ValueError("Search limit must be between 1 and 100.")
        query = _validated_vector(vector)
        query_norm = float(np.linalg.norm(query))
        candidates = self.collection.find(filters or {})
        scored = []
        async for document in candidates:
            try:
                candidate = _validated_vector(document["vector"])
            except (ValueError, KeyError, TypeError):
                continue
            cosine = float(np.dot(query, candidate) / (query_norm * np.linalg.norm(candidate)))
            scored.append({**document, "score": cosine})
        scored.sort(key=lambda item: item["score"], reverse=True)
        return scored[:limit]

    async def delete_owner(self, owner_type: str, owner_id: str) -> int:
        result = await self.collection.delete_many({"owner_type": owner_type, "owner_id": owner_id})
        return result.deleted_count


class AtlasVectorStore(VectorStore):
    def __init__(self, db: Any, index_name: str):
        if not index_name:
            raise ValueError("ATLAS_VECTOR_INDEX is required for the Atlas vector backend.")
        self.collection = db["embeddings"]
        self.index_name = index_name

    async def upsert(
        self,
        *,
        owner_type: str,
        owner_id: str,
        vector: list[float],
        text: str,
        chunk_index: int = 0,
        meta: dict[str, Any] | None = None,
    ) -> str:
        values = _validated_vector(vector).tolist()
        identity = {"owner_type": owner_type, "owner_id": owner_id, "chunk_index": chunk_index}
        await self.collection.update_one(
            identity,
            {"$set": identity | {"vector": values, "text": text, "meta": meta or {} }},
            upsert=True,
        )
        document = await self.collection.find_one(identity)
        return str(document["_id"])

    async def search(
        self,
        vector: list[float],
        *,
        limit: int = 10,
        filters: dict[str, Any] | None = None,
    ) -> list[dict[str, Any]]:
        values = _validated_vector(vector).tolist()
        if limit < 1 or limit > 100:
            raise ValueError("Search limit must be between 1 and 100.")
        vector_search = {
            "index": self.index_name,
            "path": "vector",
            "queryVector": values,
            "numCandidates": max(limit * 10, 100),
            "limit": limit,
        }
        if filters:
            vector_search["filter"] = filters
        pipeline = [
            {"$vectorSearch": vector_search},
            {"$set": {"score": {"$meta": "vectorSearchScore"}}},
        ]
        cursor = self.collection.aggregate(pipeline)
        return [document async for document in cursor]

    async def delete_owner(self, owner_type: str, owner_id: str) -> int:
        result = await self.collection.delete_many({"owner_type": owner_type, "owner_id": owner_id})
        return result.deleted_count


def create_vector_store(db: Any) -> VectorStore:
    backend = os.getenv("VECTOR_BACKEND", "local").lower()
    if backend == "local":
        return LocalVectorStore(db)
    if backend == "atlas":
        return AtlasVectorStore(db, os.getenv("ATLAS_VECTOR_INDEX", ""))
    raise ValueError("VECTOR_BACKEND must be either 'local' or 'atlas'.")