from __future__ import annotations

from collections import Counter

from scripts.seed.questions.seed_questions import QUESTION_FACTS, build_questions


def test_seed_generates_twenty_approved_mcqs_per_required_skill_and_six_coding_tasks():
    skill_ids = {key: f"{index + 1:024x}" for index, key in enumerate(QUESTION_FACTS)}
    questions = build_questions(skill_ids)

    mcqs = [question for question in questions if question["type"] == "mcq"]
    counts = Counter(question["skill_id"] for question in mcqs)
    assert len(mcqs) == 160
    assert set(counts.values()) == {20}
    assert all(question["status"] == "approved" for question in mcqs)
    assert all(question["options"][question["correct_index"]] for question in mcqs)
    assert len([question for question in questions if question["type"] == "coding"]) == 6
