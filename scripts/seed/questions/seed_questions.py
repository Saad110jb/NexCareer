from __future__ import annotations

import asyncio
import sys
from typing import Any
from pathlib import Path

from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorClient


QUESTION_FACTS: dict[str, list[tuple[str, str, str, str, str]]] = {
    "python": [
        (
            "list",
            "an ordered mutable sequence",
            "an immutable mapping",
            "a network socket",
            "a compiled module",
        ),
        (
            "tuple",
            "an ordered immutable sequence",
            "a resizable key-value store",
            "a process lock",
            "a text encoding",
        ),
        (
            "dictionary",
            "a mapping from keys to values",
            "a FIFO queue only",
            "a numeric range",
            "a byte stream",
        ),
        (
            "set",
            "a collection of unique values",
            "an ordered key-value mapping",
            "a file handle",
            "a generator function",
        ),
        (
            "comprehension",
            "a concise way to construct a collection",
            "a database transaction",
            "a package installer",
            "a thread scheduler",
        ),
    ],
    "sql": [
        (
            "SELECT",
            "choosing columns and rows from query results",
            "removing a table permanently",
            "granting server access",
            "starting a transaction",
        ),
        (
            "WHERE",
            "filtering rows before grouping",
            "sorting output rows",
            "renaming a database",
            "creating an index",
        ),
        (
            "JOIN",
            "combining related rows from tables",
            "compressing a database file",
            "converting SQL to JSON",
            "locking a server process",
        ),
        (
            "GROUP BY",
            "aggregating rows that share values",
            "filtering after a window function",
            "deleting duplicate tables",
            "granting a role",
        ),
        (
            "primary key",
            "uniquely identifying each row",
            "storing a query plan",
            "sorting every column",
            "encrypting network traffic",
        ),
    ],
    "javascript": [
        (
            "const",
            "declaring a binding that cannot be reassigned",
            "creating a class instance",
            "waiting for a network response",
            "converting a string to JSON",
        ),
        (
            "Promise",
            "representing the eventual result of asynchronous work",
            "storing a unique collection",
            "declaring a module path",
            "synchronously reading a file",
        ),
        (
            "map",
            "transforming each array element into a new array",
            "removing a property from an object",
            "waiting for an event loop tick",
            "sorting keys in a map",
        ),
        (
            "closure",
            "retaining access to a surrounding lexical scope",
            "copying an array deeply",
            "serializing a request",
            "creating a browser tab",
        ),
        (
            "async function",
            "returning a promise for its result",
            "blocking until every timer ends",
            "creating an immutable object",
            "converting a number to text",
        ),
    ],
    "data-structures": [
        (
            "stack",
            "following last-in first-out ordering",
            "following first-in first-out ordering",
            "mapping keys to disk blocks",
            "keeping values automatically sorted",
        ),
        (
            "queue",
            "following first-in first-out ordering",
            "following last-in first-out ordering",
            "hashing values into buckets",
            "balancing a search tree",
        ),
        (
            "hash table",
            "using a hash to locate key-value entries",
            "storing nodes only in sorted order",
            "processing graph edges by depth",
            "compressing adjacent values",
        ),
        (
            "binary search tree",
            "organizing keys by ordered child relationships",
            "storing values in arrival order",
            "mapping keys to hash digests",
            "representing only weighted edges",
        ),
        (
            "breadth-first search",
            "exploring a graph level by level",
            "following one path to its end first",
            "sorting values by their hash",
            "merging adjacent sorted arrays",
        ),
    ],
    "machine-learning": [
        (
            "training set",
            "fitting model parameters from examples",
            "measuring only final deployment latency",
            "storing user credentials",
            "choosing a network protocol",
        ),
        (
            "overfitting",
            "learning training details that do not generalize",
            "using too few model parameters",
            "normalizing every feature to zero",
            "removing all labels from a dataset",
        ),
        (
            "precision",
            "the fraction of predicted positives that are correct",
            "the fraction of all negatives found",
            "the average feature magnitude",
            "the number of training epochs",
        ),
        (
            "cross-validation",
            "evaluating across multiple train-validation splits",
            "encrypting a model artifact",
            "assigning classes without labels",
            "reducing an image resolution",
        ),
        (
            "feature",
            "an input variable used by a model",
            "a guaranteed prediction outcome",
            "a database primary key",
            "a type of optimizer state",
        ),
    ],
    "docker-devops": [
        (
            "container image",
            "a packaged template used to start containers",
            "a running database connection",
            "a source-control branch",
            "a host firewall rule",
        ),
        (
            "Dockerfile",
            "instructions for building an image",
            "a list of running containers",
            "a Kubernetes secret",
            "a process memory dump",
        ),
        (
            "health check",
            "a command that reports whether a service is healthy",
            "a layer that stores application logs",
            "a network address translation rule",
            "a source package index",
        ),
        (
            "volume",
            "persistent storage mounted into a container",
            "a limit on CPU scheduling",
            "a registry authentication token",
            "a process signal handler",
        ),
        (
            "continuous integration",
            "automatically validating changes in a pipeline",
            "manually copying files to production",
            "increasing a process priority",
            "replicating a database table",
        ),
    ],
    "git": [
        (
            "commit",
            "recording a snapshot of repository changes",
            "downloading a remote branch only",
            "removing every untracked file",
            "rewriting a package manifest",
        ),
        (
            "branch",
            "providing a movable line of development",
            "storing a binary release artifact",
            "locking the repository database",
            "running a merge conflict tool",
        ),
        (
            "merge",
            "combining changes from another branch",
            "discarding the working tree",
            "renaming a commit author",
            "fetching only annotated tags",
        ),
        (
            "rebase",
            "replaying commits onto a different base",
            "creating a remote repository",
            "restoring ignored files",
            "compressing Git objects",
        ),
        (
            ".gitignore",
            "listing paths Git should not track",
            "storing commit metadata",
            "declaring branch protection rules",
            "configuring a remote URL",
        ),
    ],
    "rest-apis": [
        (
            "GET",
            "retrieving a representation of a resource",
            "creating a replacement resource",
            "partially updating a resource",
            "deleting a resource",
        ),
        (
            "POST",
            "submitting data to create or process a resource",
            "retrieving a resource without a body",
            "replacing a resource idempotently",
            "removing a resource",
        ),
        (
            "HTTP 404",
            "indicating that the requested resource was not found",
            "indicating successful creation",
            "indicating authentication succeeded",
            "indicating the server is healthy",
        ),
        (
            "idempotent request",
            "having the same intended effect when repeated",
            "always returning a different resource",
            "requiring a browser session",
            "never accepting a request body",
        ),
        (
            "JSON",
            "a text format for structured data exchange",
            "a transport encryption protocol",
            "a relational index type",
            "a web server process",
        ),
    ],
}

STEM_TEMPLATES = (
    "What is the primary purpose of {concept}?",
    "Which statement best describes {concept}?",
    "A developer is working with {concept}. Which description is accurate?",
    "Choose the correct explanation for {concept}.",
)

CODING_SEEDS = [
    (
        "python",
        "Return the sum of integers in a JSON list from stdin.",
        "import json\nprint(sum(json.loads(input())))",
        [("[1,2,3]", "6"), ("[]", "0")],
    ),
    (
        "python",
        "Print the input text in reverse order.",
        "print(input()[::-1])",
        [("hello", "olleh"), ("a", "a")],
    ),
    (
        "python",
        "Print whether the input text is a palindrome.",
        "value = input()\nprint(value == value[::-1])",
        [("level", "True"), ("career", "False")],
    ),
    (
        "javascript",
        "Return the sum of integer values in a JSON array from stdin.",
        "const fs = require('fs'); const values = JSON.parse(fs.readFileSync(0, 'utf8')); console.log(values.reduce((a, b) => a + b, 0));",
        [("[1,2,3]", "6"), ("[]", "0")],
    ),
    (
        "javascript",
        "Print the input text in reverse order.",
        "const fs = require('fs'); const value = fs.readFileSync(0, 'utf8').trim(); console.log([...value].reverse().join(''));",
        [("hello", "olleh"), ("a", "a")],
    ),
    (
        "javascript",
        "Print whether the input text is a palindrome.",
        "const fs = require('fs'); const value = fs.readFileSync(0, 'utf8').trim(); console.log(String(value === [...value].reverse().join('')));",
        [("level", "true"), ("career", "false")],
    ),
]


def build_questions(skill_ids: dict[str, str]) -> list[dict[str, Any]]:
    questions = []
    for skill_key, facts in QUESTION_FACTS.items():
        skill_id = skill_ids.get(skill_key)
        if not skill_id:
            continue
        for fact_index, (concept, correct, *distractors) in enumerate(facts):
            for variation, template in enumerate(STEM_TEMPLATES):
                options = [correct, *distractors[:3]]
                questions.append(
                    {
                        "skill_id": skill_id,
                        "type": "mcq",
                        "difficulty": 1 + (fact_index + variation) % 5,
                        "stem": template.format(concept=concept),
                        "options": options,
                        "correct_index": 0,
                        "explanation": f"{concept.capitalize()} means {correct}.",
                        "topic": concept,
                        "source": "seed",
                        "status": "approved",
                    }
                )
    for language, stem, starter_code, tests in CODING_SEEDS:
        skill_id = skill_ids.get(language)
        if skill_id:
            questions.append(
                {
                    "skill_id": skill_id,
                    "type": "coding",
                    "difficulty": 2,
                    "stem": stem,
                    "options": [],
                    "coding": {
                        "language": language,
                        "starter_code": starter_code,
                        "tests": [
                            {
                                "input": value,
                                "expected_output": expected,
                                "hidden": True,
                            }
                            for value, expected in tests
                        ],
                    },
                    "topic": "functions",
                    "source": "seed",
                    "status": "approved",
                }
            )
    return questions


async def seed_question_bank(db: Any) -> int:
    skill_docs = await db.skills.find({"is_active": True}).to_list(length=1000)
    skills = {str(doc.get("slug", "")).lower(): str(doc["_id"]) for doc in skill_docs}
    for alias, slug in {
        "python": "python",
        "sql": "sql",
        "javascript": "javascript",
        "data-structures": "data-structures",
        "machine-learning": "machine-learning",
        "docker-devops": "docker-devops",
        "git": "git",
        "rest-apis": "rest-apis",
    }.items():
        if alias not in skills:
            match = next(
                (
                    doc
                    for doc in skill_docs
                    if str(doc.get("name", "")).casefold() == alias.replace("-", " ")
                ),
                None,
            )
            if match:
                skills[alias] = str(match["_id"])
    inserted = 0
    for question in build_questions(skills):
        identity = {
            "skill_id": ObjectId(question["skill_id"]),
            "type": question["type"],
            "stem": question["stem"],
        }
        question["skill_id"] = identity["skill_id"]
        result = await db.question_bank.update_one(
            identity, {"$setOnInsert": question}, upsert=True
        )
        inserted += result.upserted_count
    return inserted


async def main() -> None:
    sys.path.insert(0, str(Path(__file__).parents[3] / "backend"))
    from app.core.config import settings

    client: Any = AsyncIOMotorClient(settings.MONGO_URI)
    try:
        count = await seed_question_bank(client[settings.MONGO_DB])
        print(f"Inserted {count} question-bank records.")
    finally:
        client.close()


if __name__ == "__main__":
    asyncio.run(main())
