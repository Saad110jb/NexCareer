from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from bson import ObjectId


class MongoRepository:
    def __init__(self, db: Any, collection: str):
        self.collection = db[collection]

    async def create(self, data: dict[str, Any]) -> dict[str, Any]:
        now = datetime.now(UTC)
        document = data | {"created_at": now, "updated_at": now}
        result = await self.collection.insert_one(document)
        document["_id"] = result.inserted_id
        return document

    async def get(self, document_id: str) -> dict[str, Any] | None:
        try:
            oid = ObjectId(document_id)
        except Exception:
            return None
        return await self.collection.find_one({"_id": oid})

    async def page(self, query: dict[str, Any], page: int, page_size: int):
        total = await self.collection.count_documents(query)
        cursor = (
            self.collection.find(query)
            .sort("name", 1)
            .skip((page - 1) * page_size)
            .limit(page_size)
        )
        return [item async for item in cursor], total

    async def update(self, document_id: str, values: dict[str, Any]) -> dict[str, Any] | None:
        try:
            oid = ObjectId(document_id)
        except Exception:
            return None
        values["updated_at"] = datetime.now(UTC)
        await self.collection.update_one({"_id": oid}, {"$set": values})
        return await self.collection.find_one({"_id": oid})

    async def delete(self, document_id: str) -> bool:
        try:
            oid = ObjectId(document_id)
        except Exception:
            return False
        result = await self.collection.delete_one({"_id": oid})
        return result.deleted_count == 1


class DomainRepository(MongoRepository):
    def __init__(self, db: Any):
        super().__init__(db, "domains")


class SkillRepository(MongoRepository):
    def __init__(self, db: Any):
        super().__init__(db, "skills")


class TagRepository(MongoRepository):
    def __init__(self, db: Any):
        super().__init__(db, "tags")


class CareerRepository(MongoRepository):
    def __init__(self, db: Any):
        super().__init__(db, "careers")


class CourseRepository(MongoRepository):
    def __init__(self, db: Any):
        super().__init__(db, "courses")
