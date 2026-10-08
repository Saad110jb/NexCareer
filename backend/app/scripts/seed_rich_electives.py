import asyncio
from datetime import datetime, timezone
import httpx
from motor.motor_asyncio import AsyncIOMotorClient
from bson import ObjectId

async def main():
    client = AsyncIOMotorClient("mongodb://127.0.0.1:27017")
    db = client.nexcareer

    # Remove duplicates
    await db.courses.delete_many({"code": {"$in": ["CS-4001", "CS-401"]}})
    await db.embeddings.delete_many({"meta.code": {"$in": ["CS-4001", "CS-401"]}})

    # Fetch skills
    all_skills = await db.skills.find().to_list(100)
    skill_map = {}
    for s in all_skills:
        skill_map[s["slug"].lower()] = s["_id"]
        skill_map[s["name"].lower()] = s["_id"]

    def get_sids(*slugs):
        res = []
        for slug in slugs:
            sid = skill_map.get(slug.lower())
            if sid and sid not in res:
                res.append(sid)
        return res

    courses_to_add = [
        {
            "code": "CS-501",
            "title": "Full-Stack Web Development",
            "department": "Computer Science",
            "credit_hours": 3,
            "description": "Modern full-stack web applications using React, Node.js, Express, REST APIs, and database integration.",
            "prerequisites": ["CS-101"],
            "semester_offered": [5, 6, 7, 8],
            "status": "offered",
            "seats_total": 50,
            "seats_taken": 15,
            "market_trend_weight": 0.95,
            "skill_ids": get_sids("react", "node.js", "sql", "mongodb", "typescript"),
        },
        {
            "code": "CS-502",
            "title": "Cloud Computing & DevOps Architecture",
            "department": "Computer Science",
            "credit_hours": 3,
            "description": "Containerization, microservices, continuous integration and delivery using Docker, Kubernetes, and AWS cloud services.",
            "prerequisites": ["CS-101"],
            "semester_offered": [6, 7, 8],
            "status": "offered",
            "seats_total": 45,
            "seats_taken": 18,
            "market_trend_weight": 0.92,
            "skill_ids": get_sids("docker", "kubernetes", "aws", "python"),
        },
        {
            "code": "CS-503",
            "title": "Mobile Application Engineering",
            "department": "Software Engineering",
            "credit_hours": 3,
            "description": "Cross-platform mobile applications engineering using Flutter, React Native, mobile UX patterns, and API synchronization.",
            "prerequisites": ["CS-101"],
            "semester_offered": [5, 6, 7, 8],
            "status": "offered",
            "seats_total": 40,
            "seats_taken": 12,
            "market_trend_weight": 0.88,
            "skill_ids": get_sids("react", "typescript"),
        },
        {
            "code": "CS-504",
            "title": "Cybersecurity & Network Defense",
            "department": "Computer Science",
            "credit_hours": 3,
            "description": "Network security protocols, penetration testing, cryptography, defensive architecture, and threat analysis.",
            "prerequisites": ["CS-101"],
            "semester_offered": [6, 7, 8],
            "status": "offered",
            "seats_total": 35,
            "seats_taken": 10,
            "market_trend_weight": 0.90,
            "skill_ids": get_sids("python", "sql"),
        },
        {
            "code": "CS-505",
            "title": "Human-Computer Interaction & UI/UX Design",
            "department": "Software Engineering",
            "credit_hours": 3,
            "description": "User experience research, wireframing, interactive prototyping in Figma, usability testing, and accessible design systems.",
            "prerequisites": [],
            "semester_offered": [4, 5, 6, 7, 8],
            "status": "offered",
            "seats_total": 40,
            "seats_taken": 14,
            "market_trend_weight": 0.85,
            "skill_ids": get_sids("react"),
        },
        {
            "code": "CS-506",
            "title": "Advanced Database Systems & Backend Architecture",
            "department": "Computer Science",
            "credit_hours": 3,
            "description": "Relational and NoSQL database modeling, query optimization, indexing strategies, PostgreSQL, and scalable RESTful backends with FastAPI.",
            "prerequisites": ["CS-101"],
            "semester_offered": [5, 6, 7, 8],
            "status": "offered",
            "seats_total": 50,
            "seats_taken": 20,
            "market_trend_weight": 0.89,
            "skill_ids": get_sids("sql", "mongodb", "fastapi", "python"),
        },
    ]

    now = datetime.now(timezone.utc)
    for c in courses_to_add:
        c["deleted_at"] = None
        c["created_at"] = now
        c["updated_at"] = now
        existing = await db.courses.find_one({"code": c["code"]})
        if existing:
            await db.courses.update_one({"_id": existing["_id"]}, {"$set": c})
            course_id = existing["_id"]
        else:
            res = await db.courses.insert_one(c)
            course_id = res.inserted_id

        text_for_embed = f"{c['title']}. {c['description']}"
        try:
            async with httpx.AsyncClient(base_url="http://127.0.0.1:8001", headers={"X-Internal-Key": "change-me"}, timeout=10) as ai:
                emb_res = await ai.post("/v1/embed", json={"texts": [text_for_embed]})
                vectors = emb_res.json().get("vectors", [])
                if vectors and len(vectors[0]) == 384:
                    vec = vectors[0]
                    await db.embeddings.update_one(
                        {"owner_type": "course_chunk", "owner_id": str(course_id)},
                        {"$set": {
                            "owner_type": "course_chunk",
                            "owner_id": str(course_id),
                            "chunk_index": 0,
                            "text": text_for_embed,
                            "vector": vec,
                            "meta": {
                                "course_id": str(course_id),
                                "code": c["code"],
                                "title": c["title"],
                                "department": c["department"],
                                "skill_ids": [str(sid) for sid in c["skill_ids"]],
                                "market_trend_weight": c["market_trend_weight"],
                            }
                        }},
                        upsert=True
                    )
                    print(f"Indexed embedding for {c['code']} {c['title']}")
        except Exception as e:
            print(f"Error embedding {c['code']}: {e}")

    # Also make sure existing courses (like CS-202) have proper skills and embeddings
    web_course = await db.courses.find_one({"code": "CS-202"})
    if web_course:
        await db.courses.update_one(
            {"_id": web_course["_id"]},
            {"$set": {
                "title": "Web Development & Engineering",
                "description": "Frontend and backend web fundamentals, HTML5, CSS3, JavaScript, React, and server-side APIs.",
                "skill_ids": get_sids("react", "node.js", "javascript"),
                "status": "offered",
                "market_trend_weight": 0.94,
            }}
        )
        try:
            async with httpx.AsyncClient(base_url="http://127.0.0.1:8001", headers={"X-Internal-Key": "change-me"}, timeout=10) as ai:
                text_wb = "Web Development & Engineering. Frontend and backend web fundamentals, HTML5, CSS3, JavaScript, React, and server-side APIs."
                emb_res = await ai.post("/v1/embed", json={"texts": [text_wb]})
                vec = emb_res.json().get("vectors", [[]])[0]
                if len(vec) == 384:
                    await db.embeddings.update_one(
                        {"owner_type": "course_chunk", "owner_id": str(web_course["_id"])},
                        {"$set": {
                            "owner_type": "course_chunk",
                            "owner_id": str(web_course["_id"]),
                            "chunk_index": 0,
                            "text": text_wb,
                            "vector": vec,
                            "meta": {
                                "course_id": str(web_course["_id"]),
                                "code": "CS-202",
                                "title": "Web Development & Engineering",
                                "department": "Computer Science",
                                "skill_ids": [str(sid) for sid in get_sids("react", "node.js", "javascript")],
                                "market_trend_weight": 0.94,
                            }
                        }},
                        upsert=True
                    )
                    print("Updated CS-202 embedding")
        except Exception as e:
            print(f"Error embedding CS-202: {e}")

    print("Done seeding electives.")

if __name__ == "__main__":
    asyncio.run(main())
