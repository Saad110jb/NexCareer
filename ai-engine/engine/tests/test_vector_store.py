from __future__ import annotations

import pytest
from mongomock_motor import AsyncMongoMockClient

from engine.rag.vector_store import AtlasVectorStore, LocalVectorStore, VECTOR_DIMENSIONS


@pytest.mark.asyncio
async def test_local_store_upserts_and_ranks_by_cosine():
    db = AsyncMongoMockClient()["vectors"]
    store = LocalVectorStore(db)
    target = [1.0] + [0.0] * (VECTOR_DIMENSIONS - 1)
    near = [0.9, 0.1] + [0.0] * (VECTOR_DIMENSIONS - 2)
    far = [0.0, 1.0] + [0.0] * (VECTOR_DIMENSIONS - 2)

    await store.upsert(owner_type="course_chunk", owner_id="course-a", vector=near, text="Near")
    await store.upsert(owner_type="course_chunk", owner_id="course-b", vector=far, text="Far")
    await store.upsert(owner_type="course_chunk", owner_id="course-a", vector=near, text="Updated")

    results = await store.search(target, limit=2, filters={"owner_type": "course_chunk"})
    assert [item["owner_id"] for item in results] == ["course-a", "course-b"]
    assert results[0]["text"] == "Updated"
    assert results[0]["score"] > results[1]["score"]
    assert await db["embeddings"].count_documents({}) == 2


@pytest.mark.asyncio
async def test_local_store_rejects_invalid_vectors_and_atlas_requires_index():
    db = AsyncMongoMockClient()["invalid_vectors"]
    store = LocalVectorStore(db)
    with pytest.raises(ValueError, match="384 dimensions"):
        await store.search([1.0, 0.0])
    with pytest.raises(ValueError, match="zero-length"):
        await store.search([0.0] * VECTOR_DIMENSIONS)
    with pytest.raises(ValueError, match="ATLAS_VECTOR_INDEX"):
        AtlasVectorStore(db, "")


@pytest.mark.asyncio
async def test_atlas_store_builds_vector_search_pipeline():
    query = [1.0] + [0.0] * (VECTOR_DIMENSIONS - 1)

    class Cursor:
        def __aiter__(self):
            self.items = iter([{"owner_id": "course-1", "score": 0.9}])
            return self

        async def __anext__(self):
            try:
                return next(self.items)
            except StopIteration as exc:
                raise StopAsyncIteration from exc

    class Collection:
        pipeline = None

        def aggregate(self, value):
            self.pipeline = value
            return Cursor()

    class Database:
        def __init__(self):
            self.collection = Collection()

        def __getitem__(self, _name):
            return self.collection

    database = Database()
    store = AtlasVectorStore(database, "nexcareer_vectors")
    results = await store.search(query, limit=3, filters={"owner_type": "course_chunk"})
    vector_stage = database.collection.pipeline[0]["$vectorSearch"]
    assert vector_stage["index"] == "nexcareer_vectors"
    assert vector_stage["limit"] == 3
    assert vector_stage["filter"] == {"owner_type": "course_chunk"}
    assert results[0]["owner_id"] == "course-1"