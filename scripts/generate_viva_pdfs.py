"""
NexCareer — Easy-Wording FYP Viva Study Guide PDF Generator.

Generates two easy-to-read, viva-ready PDF guides in simple English:
  1. docs/NexCareer_AI_Engine_Viva_Guide.pdf
  2. docs/NexCareer_Backend_Controllers_Security_Viva_Guide.pdf
"""
from __future__ import annotations

from datetime import datetime
from pathlib import Path


def _pdf_escape(text: str) -> str:
    safe = (
        text.replace("—", "-")
        .replace("–", "-")
        .replace("→", "->")
        .replace("↔", "<->")
        .replace("·", "|")
        .replace("…", "...")
        .replace("≤", "<=")
        .replace("≥", ">=")
        .replace("’", "'")
        .replace("“", '"')
        .replace("”", '"')
    )
    safe = safe.encode("latin-1", errors="replace").decode("latin-1")
    return safe.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


class VivaPDF:
    """Clean, dependency-free multi-page PDF 1.4 generator."""

    PAGE_W = 595.28
    PAGE_H = 841.89
    MARGIN_X = 40.0
    TOP_Y = 795.0
    BOTTOM_Y = 52.0

    def __init__(self, title: str, subtitle: str, accent: tuple[float, float, float]) -> None:
        self.title = title
        self.subtitle = subtitle
        self.accent = accent
        self.pages: list[list[str]] = []
        self.y = self.TOP_Y
        self._new_page(first=True)

    def _cur(self) -> list[str]:
        return self.pages[-1]

    def _new_page(self, *, first: bool = False) -> None:
        cmds: list[str] = []
        r, g, b = self.accent
        if first:
            cmds.append("0.043 0.122 0.200 rg")
            cmds.append(f"0 {self.PAGE_H - 98:.2f} {self.PAGE_W:.2f} 98 re f")
            cmds.append(f"{r:.3f} {g:.3f} {b:.3f} rg")
            cmds.append(f"0 {self.PAGE_H - 102:.2f} {self.PAGE_W:.2f} 4 re f")
            cmds.append("1 1 1 rg")
            cmds.append("BT /F2 18.5 Tf")
            cmds.append(f"{self.MARGIN_X:.2f} {self.PAGE_H - 44:.2f} Td ({_pdf_escape(self.title)}) Tj ET")
            cmds.append("0.84 0.89 0.95 rg")
            cmds.append("BT /F1 9.8 Tf")
            cmds.append(f"{self.MARGIN_X:.2f} {self.PAGE_H - 65:.2f} Td ({_pdf_escape(self.subtitle)}) Tj ET")
            cmds.append("0.65 0.75 0.86 rg")
            cmds.append("BT /F1 8.4 Tf")
            ts = datetime.now().strftime("%Y-%m-%d")
            cmds.append(
                f"{self.MARGIN_X:.2f} {self.PAGE_H - 83:.2f} Td "
                f"({_pdf_escape(f'NexCareer Easy Viva Guide  |  FAST-NUCES FYP  |  Updated: {ts}')}) Tj ET"
            )
            self.y = self.PAGE_H - 122.0
        else:
            cmds.append("0.043 0.122 0.200 rg")
            cmds.append(f"0 {self.PAGE_H - 32:.2f} {self.PAGE_W:.2f} 32 re f")
            cmds.append(f"{r:.3f} {g:.3f} {b:.3f} rg")
            cmds.append(f"0 {self.PAGE_H - 34:.2f} {self.PAGE_W:.2f} 2 re f")
            cmds.append("1 1 1 rg")
            cmds.append("BT /F2 9 Tf")
            cmds.append(f"{self.MARGIN_X:.2f} {self.PAGE_H - 21:.2f} Td ({_pdf_escape(self.title)}) Tj ET")
            self.y = self.PAGE_H - 52.0
        self.pages.append(cmds)

    def _ensure_space(self, needed: float) -> None:
        if self.y - needed < self.BOTTOM_Y:
            self._new_page(first=False)

    def _wrap(self, text: str, max_chars: int) -> list[str]:
        words = text.split()
        lines: list[str] = []
        current = ""
        for word in words:
            candidate = f"{current} {word}".strip()
            if len(candidate) <= max_chars:
                current = candidate
            else:
                if current:
                    lines.append(current)
                current = word
        if current:
            lines.append(current)
        return lines or [""]

    def add_section(self, heading: str) -> None:
        self._ensure_space(90)
        self.y -= 5.0
        r, g, b = self.accent
        self._cur().append("0.043 0.122 0.200 rg")
        self._cur().append(f"BT /F2 12.2 Tf {self.MARGIN_X:.2f} {self.y:.2f} Td ({_pdf_escape(heading)}) Tj ET")
        self.y -= 5.0
        self._cur().append(f"{r:.3f} {g:.3f} {b:.3f} RG 1.1 w")
        self._cur().append(
            f"{self.MARGIN_X:.2f} {self.y:.2f} m {self.PAGE_W - self.MARGIN_X:.2f} {self.y:.2f} l S"
        )
        self.y -= 13.0

    def add_intro(self, text: str) -> None:
        lines = self._wrap(text, 102)
        for line in lines:
            self._ensure_space(14)
            self._cur().append("0.18 0.22 0.28 rg")
            self._cur().append(f"BT /F1 9.0 Tf {self.MARGIN_X:.2f} {self.y:.2f} Td ({_pdf_escape(line)}) Tj ET")
            self.y -= 12.8
        self.y -= 4.0

    def add_file_card(
        self,
        filepath: str,
        role_tag: str,
        what_it_does: str,
        key_parts: str,
        how_to_say: str,
    ) -> None:
        usable_w = self.PAGE_W - 2 * self.MARGIN_X
        purpose_lines = self._wrap(f"What it does: {what_it_does}", 98)
        symbol_lines = self._wrap(f"Important parts: {key_parts}", 98)
        viva_lines = self._wrap(f"Easy Viva Answer: {how_to_say}", 98)

        line_h = 11.4
        header_h = 18.5
        body_lines = len(purpose_lines) + len(symbol_lines) + len(viva_lines)
        box_h = header_h + body_lines * line_h + 12.0
        self._ensure_space(box_h + 6.0)

        y_top = self.y
        y_bottom = y_top - box_h
        r, g, b = self.accent

        self._cur().append("0.98 0.985 0.992 rg")
        self._cur().append(f"{self.MARGIN_X:.2f} {y_bottom:.2f} {usable_w:.2f} {box_h:.2f} re f")
        self._cur().append("0.83 0.87 0.92 RG 0.55 w")
        self._cur().append(f"{self.MARGIN_X:.2f} {y_bottom:.2f} {usable_w:.2f} {box_h:.2f} re S")

        self._cur().append(f"{r:.3f} {g:.3f} {b:.3f} rg")
        self._cur().append(f"{self.MARGIN_X:.2f} {y_bottom:.2f} 3.2 {box_h:.2f} re f")

        self._cur().append("0.92 0.945 0.975 rg")
        self._cur().append(f"{self.MARGIN_X + 3.2:.2f} {y_top - header_h:.2f} {usable_w - 3.2:.2f} {header_h:.2f} re f")

        self._cur().append("0.043 0.122 0.200 rg")
        self._cur().append(
            f"BT /F2 9.2 Tf {self.MARGIN_X + 9:.2f} {y_top - 12.8:.2f} Td ({_pdf_escape(filepath)}) Tj ET"
        )
        tag_x = self.PAGE_W - self.MARGIN_X - max(74.0, len(role_tag) * 5.0 + 12)
        self._cur().append(f"{r:.3f} {g:.3f} {b:.3f} rg")
        self._cur().append(f"BT /F2 7.8 Tf {tag_x:.2f} {y_top - 12.6:.2f} Td ({_pdf_escape(role_tag)}) Tj ET")

        cy = y_top - header_h - 10.5
        for line in purpose_lines:
            self._cur().append("0.14 0.18 0.24 rg")
            self._cur().append(f"BT /F1 8.5 Tf {self.MARGIN_X + 9:.2f} {cy:.2f} Td ({_pdf_escape(line)}) Tj ET")
            cy -= line_h
        for line in symbol_lines:
            self._cur().append("0.26 0.33 0.42 rg")
            self._cur().append(f"BT /F1 8.2 Tf {self.MARGIN_X + 9:.2f} {cy:.2f} Td ({_pdf_escape(line)}) Tj ET")
            cy -= line_h
        for line in viva_lines:
            self._cur().append("0.07 0.36 0.22 rg")
            self._cur().append(f"BT /F2 8.2 Tf {self.MARGIN_X + 9:.2f} {cy:.2f} Td ({_pdf_escape(line)}) Tj ET")
            cy -= line_h

        self.y = y_bottom - 6.8

    def add_qa(self, q_num: int, question: str, answer: str) -> None:
        q_lines = self._wrap(f"Q{q_num}. {question}", 98)
        a_lines = self._wrap(f"Simple Answer: {answer}", 100)
        needed = len(q_lines) * 12.0 + len(a_lines) * 11.4 + 8.0
        self._ensure_space(needed)
        for line in q_lines:
            self._cur().append("0.043 0.122 0.200 rg")
            self._cur().append(f"BT /F2 9.0 Tf {self.MARGIN_X:.2f} {self.y:.2f} Td ({_pdf_escape(line)}) Tj ET")
            self.y -= 11.8
        for line in a_lines:
            self._cur().append("0.18 0.22 0.28 rg")
            self._cur().append(f"BT /F1 8.6 Tf {self.MARGIN_X + 8:.2f} {self.y:.2f} Td ({_pdf_escape(line)}) Tj ET")
            self.y -= 11.3
        self.y -= 4.0

    def save(self, out_path: Path) -> None:
        total_pages = len(self.pages)
        for idx, cmds in enumerate(self.pages, start=1):
            cmds.append("0.82 0.86 0.91 RG 0.5 w")
            cmds.append(f"{self.MARGIN_X:.2f} 34 m {self.PAGE_W - self.MARGIN_X:.2f} 34 l S")
            cmds.append("0.45 0.50 0.56 rg")
            cmds.append(
                f"BT /F1 8 Tf {self.MARGIN_X:.2f} 22 Td "
                f"({_pdf_escape('NexCareer FYP Viva Guide - Easy Wording Edition')}) Tj ET"
            )
            cmds.append(
                f"BT /F1 8 Tf {self.PAGE_W - self.MARGIN_X - 52:.2f} 22 Td "
                f"({_pdf_escape(f'Page {idx} of {total_pages}')}) Tj ET"
            )

        objects: list[bytes] = []
        page_ids: list[int] = []
        content_ids: list[int] = []
        next_id = 5
        for _ in self.pages:
            page_ids.append(next_id)
            content_ids.append(next_id + 1)
            next_id += 2

        kids_ref = " ".join(f"{pid} 0 R" for pid in page_ids)
        objects.append(b"<< /Type /Catalog /Pages 2 0 R >>")
        objects.append(f"<< /Type /Pages /Kids [{kids_ref}] /Count {total_pages} >>".encode("ascii"))
        objects.append(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
        objects.append(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>")

        for pid, cid, cmds in zip(page_ids, content_ids, self.pages):
            stream_bytes = ("\n".join(cmds) + "\n").encode("latin-1", errors="replace")
            page_dict = (
                f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {self.PAGE_W:.2f} {self.PAGE_H:.2f}] "
                f"/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents {cid} 0 R >>"
            ).encode("ascii")
            content_obj = (
                f"<< /Length {len(stream_bytes)} >>\nstream\n".encode("ascii")
                + stream_bytes
                + b"endstream"
            )
            objects.append(page_dict)
            objects.append(content_obj)

        out = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
        offsets: list[int] = [0]
        for obj_id, obj_bytes in enumerate(objects, start=1):
            offsets.append(len(out))
            out.extend(f"{obj_id} 0 obj\n".encode("ascii"))
            out.extend(obj_bytes)
            out.extend(b"\nendobj\n")

        xref_pos = len(out)
        out.extend(f"xref\n0 {len(objects) + 1}\n".encode("ascii"))
        out.extend(b"0000000000 65535 f \n")
        for off in offsets[1:]:
            out.extend(f"{off:010d} 00000 n \n".encode("ascii"))
        out.extend(
            f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("ascii")
        )
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_bytes(bytes(out))


def build_ai_engine_pdf(out_path: Path) -> None:
    pdf = VivaPDF(
        title="NexCareer - AI Engine Viva Guide (Easy Wording)",
        subtitle="Simple File-by-File Explanation of ai-engine/ for Your FYP Defense",
        accent=(0.145, 0.388, 0.922),
    )

    pdf.add_intro(
        "The AI Engine (ai-engine/) is a separate private Python service that does all the smart work in NexCareer "
        "(career prediction, skill matching, text reading, course recommendation, and model training). Keeping it "
        "separate from the main website backend means heavy AI math never slows down normal pages. Everything runs "
        "locally on our own server - no paid OpenAI or Gemini API is needed."
    )

    pdf.add_section("1. Main App, Security & API Routes (4 Files)")
    pdf.add_file_card(
        "ai-engine/engine/main.py",
        "STARTER FILE",
        "Starts the AI Engine server, connects the vector search database when the server turns on, provides a /healthz check to confirm the AI is alive, and connects all /v1 AI routes.",
        "lifespan(), create_app(), GET /healthz",
        "We kept the AI in its own microservice so it stays private, easy to scale, and cannot be accessed directly from the internet.",
    )
    pdf.add_file_card(
        "ai-engine/engine/security.py",
        "SECRET KEY CHECK",
        "Checks a secret password header (X-Internal-Key) on every AI request. Only our own backend knows this key; anyone else is blocked.",
        "verify_internal_key()",
        "Even inside the server network, nobody can call our AI endpoints or retrain models without this secret internal key.",
    )
    pdf.add_file_card(
        "ai-engine/engine/api/routes.py",
        "ALL AI ROUTES",
        "Contains all the AI endpoints: turning text into numbers (embeddings), extracting interests/skills/transcripts, predicting careers, calculating skill gaps, ranking electives, creating counselor briefings, and retraining models. Runs heavy AI work in background threads so the server stays fast.",
        "POST /v1/embed, /career/predict, /gap/compute, /recommend/electives, /counselor/briefing, /train/{model_name}",
        "Electives are ranked using a clear score: 60% syllabus match + 25% missing skills covered + 15% job market demand.",
    )
    pdf.add_file_card(
        "ai-engine/engine/api/schemas.py",
        "INPUT CHECKER",
        "Defines the exact format of data sent to and from the AI Engine (like student profiles, vectors, and course lists) so broken or missing data is caught immediately.",
        "EmbedRequest, CareerPredictRequest, GapRequest, RecommendationRequest",
        "Acts like a strict form validator between the backend and the AI so bad input never crashes the ML models.",
    )

    pdf.add_section("2. Machine Learning - Career Prediction & Testing (7 Files)")
    pdf.add_file_card(
        "ai-engine/engine/ml/features.py",
        "DATA PREP",
        "Turns a student's profile (CGPA, semester, courses, interests, verified skills) into a clean row of numbers for XGBoost. The exact same function is used for both training and live predictions.",
        "build_feature_vector(), build_training_matrix()",
        "Using one shared function for training and live prediction guarantees there is never a mismatch between how the model learned and how it predicts.",
    )
    pdf.add_file_card(
        "ai-engine/engine/ml/career_model.py",
        "XGBOOST + SHAP",
        "Runs the XGBoost model to predict the student's Top 3 best careers with percentage scores. Also runs SHAP to explain the top 5 reasons WHY the AI chose that career.",
        "CompatibleXGBClassifier, predict_careers()",
        "SHAP makes our AI explainable instead of a black box - students see exact reasons like '+0.40 Python skill' or 'High CS grades'.",
    )
    pdf.add_file_card(
        "ai-engine/engine/ml/calibration.py",
        "SCORE TUNING",
        "Adjusts the raw probability scores from XGBoost so the percentages are realistic and trustworthy (uses sigmoid for small data and isotonic for larger data).",
        "calibrate_classifier()",
        "Without calibration, tree models can be overconfident. Calibration makes sure a 70% score really means a 70% match.",
    )
    pdf.add_file_card(
        "ai-engine/engine/ml/evaluate.py",
        "MODEL GRADING",
        "Tests every newly trained model on unseen holdout data and measures accuracy, macro-F1 (fair score across all careers), and top-3 accuracy.",
        "evaluate_classifier()",
        "We check macro-F1 so the AI must perform well on ALL 10 careers, not just the most popular one.",
    )
    pdf.add_file_card(
        "ai-engine/engine/ml/drift.py",
        "DRIFT CHECK",
        "Checks if new students' data has changed significantly compared to the old training data using PSI (Population Stability Index).",
        "population_stability_index()",
        "If student trends or job skills change over time, drift detection warns the Super Admin that it is time to retrain the model.",
    )
    pdf.add_file_card(
        "ai-engine/engine/ml/data/career_labels.py",
        "CAREER LIST",
        "Loads the fixed list of 10 career names from career_labels.json so every model version uses the exact same career IDs.",
        "career_labels.json loader",
        "Keeps career names and numbers 100% consistent across all versions of the AI.",
    )
    pdf.add_file_card(
        "ai-engine/engine/ml/data/generate_seed_alumni.py",
        "STARTER DATA",
        "Creates a starter dataset of 3,000 realistic synthetic alumni records across 10 careers so the system works from day one before real university alumni data is uploaded.",
        "generate_seed_alumni(), main()",
        "Be honest in viva: we show a clear warning banner on the dashboard saying synthetic data is used until real alumni CSVs are imported.",
    )

    pdf.add_section("3. Text Reading (NLP) & Counselor AI Helper (5 Files)")
    pdf.add_file_card(
        "ai-engine/engine/nlp/embeddings.py",
        "TEXT TO NUMBERS",
        "Uses the SBERT model (all-MiniLM-L6-v2) to turn sentences (like a course syllabus or student skills) into a 384-number vector so we can measure meaning similarity. Has a fast offline backup if needed.",
        "embed_texts()",
        "Allows semantic search - even if a syllabus says 'Neural Networks' and a job says 'Deep Learning', SBERT knows they are related.",
    )
    pdf.add_file_card(
        "ai-engine/engine/nlp/interest_extractor.py",
        "INTEREST READER",
        "Reads what a student writes about their interests (e.g., 'I like building web apps') and suggests matching technical domains. If the text is too short or unclear, it asks for more detail.",
        "extract_interests()",
        "Powers UC-02 and automatically turns plain English into clean domain tags for the AI.",
    )
    pdf.add_file_card(
        "ai-engine/engine/nlp/skill_extractor.py",
        "SKILL FINDER",
        "Scans job descriptions and course syllabi to find technical skills and convert nicknames (like 'k8s' or 'py') into official skill names (Kubernetes, Python).",
        "extract_skills()",
        "Cleans messy real-world job postings into standard skill IDs so skill-gap math is accurate.",
    )
    pdf.add_file_card(
        "ai-engine/engine/nlp/transcript_nlp.py",
        "TRANSCRIPT READER",
        "Reads text extracted from a student's PDF transcript and pulls out course codes, course titles, grades, credit hours, semesters, and CGPA.",
        "parse_transcript_text()",
        "Saves students from typing every course manually, and students always review and confirm the courses before saving.",
    )
    pdf.add_file_card(
        "ai-engine/engine/nlp/counselor_ai.py",
        "COUNSELOR COPILOT",
        "Uses a local Qwen2.5-1.5B AI model with LoRA (plus a fast built-in smart fallback) to write a 3-point summary for counselors before meeting a student, generate action plans, and check if enrolled courses match the student's career.",
        "generate_counselor_briefing(), generate_action_plan(), compute_sbert_alignment()",
        "Helps busy faculty advisors prepare for a student meeting in seconds, 100% locally without any cloud API cost.",
    )

    pdf.add_section("4. Vector Search (RAG), Model Versions & Training (4 Files)")
    pdf.add_file_card(
        "ai-engine/engine/rag/vector_store.py",
        "SYLLABUS SEARCH",
        "Stores and searches syllabus vectors to find the best matching electives. Supports two modes: LocalVectorStore (for local laptop dev) and AtlasVectorStore (for MongoDB Atlas cloud).",
        "LocalVectorStore, AtlasVectorStore, create_vector_store()",
        "We can switch from local testing to MongoDB Atlas cloud search just by changing one setting (VECTOR_BACKEND).",
    )
    pdf.add_file_card(
        "ai-engine/engine/registry/registry.py",
        "VERSION MANAGER",
        "Saves every trained model in its own version folder, switches the active version safely, lets Super Admin roll back to an older version in 1 click, and falls back to the last working model if a file breaks.",
        "ModelRegistry (save, load, activate, list_versions)",
        "Like Git for AI models - if a newly trained model performs badly, we roll back safely with zero downtime.",
    )
    pdf.add_file_card(
        "ai-engine/engine/training/pipeline.py",
        "RETRAIN ENGINE",
        "Runs the full career_xgb retraining process: checks that there are at least 500 rows, splits train/test data, trains XGBoost, calibrates scores, checks holdout accuracy, and promotes the new version.",
        "DataInsufficientError, train_career_model()",
        "Has built-in safety guards so a tiny or bad dataset can never ruin the live AI model.",
    )
    pdf.add_file_card(
        "ai-engine/engine/training/cli.py",
        "COMMAND RUNNER",
        "Simple command-line script to train the initial AI model from the terminal or during server setup.",
        "main()",
        "Lets us build a fresh model automatically during deployment.",
    )

    pdf.add_section("5. Top 6 Viva Questions - Easy Answers (AI Engine)")
    pdf.add_qa(
        1,
        "Why did you use XGBoost instead of a Deep Neural Network for career prediction?",
        "Because student data (CGPA, grades, skill scores) is table-style data with some missing values. XGBoost is faster, more accurate on this type of data, handles missing values automatically, and works cleanly with SHAP to explain every prediction.",
    )
    pdf.add_qa(
        2,
        "How does your RAG elective recommendation work in simple steps?",
        "First, when an Admin uploads a course syllabus PDF, we split it into chunks and turn them into 384-number SBERT vectors. Second, when a student has missing skills, we turn those missing skills into a vector and find the closest syllabus vectors. Finally, we rank courses by 60% syllabus match + 25% skill coverage + 15% market demand.",
    )
    pdf.add_qa(
        3,
        "How do students know WHY the AI recommended a specific career?",
        "We use SHAP explainability. Along with the top 3 careers and percentage scores, the AI shows the top 5 factors (like strong Python skills or high database grades) that pushed the score up or down.",
    )
    pdf.add_qa(
        4,
        "What happens if the AI Engine goes down during use?",
        "The backend has automatic retries, a circuit breaker, and safe fallbacks (cached predictions, skill-based course ranking, and rule-based counselor briefings) so the app stays up and never crashes.",
    )
    pdf.add_qa(
        5,
        "Are you paying for OpenAI or Gemini APIs?",
        "No. Our main v2 platform runs 100% locally using XGBoost, SBERT, and local Qwen2.5 + LoRA. This keeps student data private inside the university and costs zero API fees.",
    )
    pdf.add_qa(
        6,
        "Where did the training data come from?",
        "To solve the cold-start problem, we start with 3,000 synthetic alumni records and show a clear notice banner in the UI. Once the university imports real alumni CSV data, the Super Admin clicks Retrain and the model switches to real data.",
    )

    pdf.save(out_path)


def build_backend_security_pdf(out_path: Path) -> None:
    pdf = VivaPDF(
        title="NexCareer - Backend & Security Viva Guide (Easy Wording)",
        subtitle="Simple File-by-File Explanation of Security (core/) & API Controllers (api/v1/)",
        accent=(0.082, 0.502, 0.239),
    )

    pdf.add_intro(
        "The Backend (backend/) is built with Python FastAPI and connects to MongoDB, Redis, Celery workers, and the "
        "AI Engine. Think of it like a secure building: every request passes through security checkpoints first "
        "(CORS -> Request ID -> Security Headers -> NoSQL Injection Filter -> Rate Limiter -> Login/Role/CSRF Check) "
        "before reaching any controller."
    )

    pdf.add_section("1. Main App & Security Files (11 Files)")
    pdf.add_file_card(
        "backend/app/main.py",
        "MAIN SERVER",
        "Starts the FastAPI app, connects MongoDB, Redis, and the AI Engine, turns on all security middlewares in the right order, sets strict CORS rules (only approved websites, methods, and headers allowed), and hides /metrics from the public internet.",
        "lifespan(), create_app(), CORSMiddleware",
        "We removed wildcard '*' from CORS methods and headers because credentials/cookies are enabled.",
    )
    pdf.add_file_card(
        "backend/app/core/security.py",
        "PASSWORDS & TOKENS",
        "Handles all cryptography: scrambles passwords with Argon2id (strongest modern password hash), creates 15-minute login tokens (JWT), creates 7-day refresh tokens that rotate on every use, and encrypts private counselor notes with Fernet.",
        "hash_password(), create_access_token(), create_refresh_token(), encrypt_field()",
        "If someone steals an old refresh token and tries to reuse it, our token-family check detects it and cancels the whole session.",
    )
    pdf.add_file_card(
        "backend/app/core/rbac.py",
        "ROLES & PERMISSIONS",
        "Defines the 4 user roles (Student, Counselor, Admin, Super Admin) and 23 exact permissions. Every API route checks if the user has the right permission before running.",
        "Role, Permission, require_roles(), require_perm()",
        "A student can never call an Admin or Super Admin route, even if they guess the URL.",
    )
    pdf.add_file_card(
        "backend/app/core/middleware.py",
        "SECURITY GUARDS",
        "Runs two automatic safety checks on every request: (1) adds browser security headers (Strict CSP with no inline scripts, X-Frame-Options: DENY against clickjacking, HSTS); (2) scans URL query params AND JSON bodies to block MongoDB hacking operators like $gt or $where.",
        "SecurityHeadersMiddleware, NoSQLSanitizerMiddleware",
        "Protects against XSS, clickjacking, and NoSQL injection automatically across the entire API.",
    )
    pdf.add_file_card(
        "backend/app/core/deps.py",
        "LOGIN CHECKER",
        "Reads the user's JWT token on protected routes and checks MongoDB to confirm the user still exists and is active (not banned or revoked).",
        "get_current_user(), get_db(), get_ai_client()",
        "Because we verify against the database, disabling a user blocks them immediately instead of waiting for their token to expire.",
    )
    pdf.add_file_card(
        "backend/app/core/rate_limit.py",
        "SPAM BLOCKER",
        "Limits how many times someone can hit sensitive routes (e.g., max 5 login/register tries per minute, max 10 AI predictions per hour) to stop hackers from guessing passwords or overloading the server.",
        "limiter (Redis-backed in prod, in-memory locally)",
        "Stops brute-force password attacks and protects CPU-heavy AI endpoints from abuse.",
    )
    pdf.add_file_card(
        "backend/app/core/internal.py",
        "PRIVATE GUARD",
        "Blocks public internet users from viewing /metrics (Prometheus stats); only internal server IPs are allowed.",
        "require_internal_network()",
        "Keeps internal server performance numbers hidden from outsiders.",
    )
    pdf.add_file_card(
        "backend/app/core/config.py",
        "SETTINGS",
        "Loads all secrets and settings (database URLs, JWT secret, allowed @nu.edu.pk domains, lockout limits) safely from the .env file.",
        "Settings, settings",
        "Zero passwords or secrets are hardcoded inside the Python code.",
    )
    pdf.add_file_card(
        "backend/app/core/errors.py",
        "CLEAN ERRORS",
        "Catches all errors and sends back a clean, consistent JSON message with a request_id, without ever leaking internal code or stack traces to the user.",
        "AppError, app_error_handler(), unhandled_error_handler()",
        "Hackers cannot learn about our internal database or code structure from error messages.",
    )
    pdf.add_file_card(
        "backend/app/core/events.py",
        "EVENT MESSENGER",
        "Uses Redis Streams (or local memory in dev) to broadcast events like 'assessment graded' or 'risk flag created' to notifications and background tasks without duplicating them.",
        "EventBus (emit, subscribe)",
        "Keeps modules loosely coupled so notifications and alerts happen automatically in the background.",
    )
    pdf.add_file_card(
        "backend/app/core/logging.py",
        "ACTIVITY LOGS",
        "Writes clean JSON logs and gives every single HTTP request a unique X-Request-ID badge so we can trace any bug or security event from start to finish.",
        "setup_logging(), RequestIDMiddleware",
        "Makes debugging and security auditing fast and reliable.",
    )

    pdf.add_section("2. Login, Access & Student Controllers (10 Files)")
    pdf.add_file_card(
        "backend/app/api/v1/auth.py",
        "LOGIN + CSRF",
        "Handles register, login, token refresh, logout, and password reset. Stores the refresh token inside an HttpOnly + Secure + SameSite=strict cookie and checks BOTH the request Origin/Referer AND a matching X-CSRF-Token header on refresh/logout.",
        "POST /register, /login, /refresh, /logout, /forgot-password, /reset-password",
        "Our strongest security file: combines Argon2id, 5-try account lock, refresh rotation, and double-submit CSRF protection.",
    )
    pdf.add_file_card(
        "backend/app/api/v1/access.py",
        "WHITELIST (UC-17)",
        "Lets Admins manage allowed university email domains (@nu.edu.pk), add/edit/revoke/delete whitelisted emails (one by one or bulk CSV), and approve or reject pending student signup requests.",
        "GET/POST/PUT/DELETE /access/authorized, /access/domains, /access/requests",
        "Blocks random outsiders (like Gmail accounts) from entering the university platform.",
    )
    pdf.add_file_card(
        "backend/app/api/v1/profiles.py",
        "PROFILE (UC-01/02)",
        "Lets students save CGPA, semester, and courses, upload PDF transcripts (checks real PDF file bytes + size limit), confirm parsed courses, extract interests with AI, and export or delete their data.",
        "GET/PUT /profile/me, POST /transcript, /transcript/confirm, /interests/extract, /export, DELETE /me",
        "Checks PDF magic bytes so attackers cannot rename a virus .exe file to .pdf and upload it.",
    )
    pdf.add_file_card(
        "backend/app/api/v1/predictions.py",
        "CAREERS (UC-03)",
        "Calls the AI Engine to predict the student's top 3 careers. Requires at least 60% profile completeness, limits requests to 10/hour, and caches results until the profile changes.",
        "POST /predictions/run, GET /predictions/current, /predictions/history",
        "Smart caching saves server CPU when the student has not updated their profile.",
    )
    pdf.add_file_card(
        "backend/app/api/v1/skill_gap.py",
        "SKILL GAP (UC-04)",
        "Compares the student's skills against live job-market demand. Trusts verified assessment scores most, then completed courses, then self-reported skills.",
        "POST /skill-gap/run, GET /skill-gap/current",
        "If market data is old, it warns the student and triggers a fresh scrape automatically.",
    )
    pdf.add_file_card(
        "backend/app/api/v1/recommendations.py",
        "ELECTIVES (UC-05/07)",
        "Recommends the best university electives using AI syllabus matching, merges any counselor overrides, and automatically shows Coursera/Udemy alternatives if a university class is full or not offered.",
        "POST /recommendations/generate, GET /current, /electives/{id}/availability, /online-courses",
        "Shows both AI elective ranking (UC-05) and our Remedial Safety Net (UC-07).",
    )
    pdf.add_file_card(
        "backend/app/api/v1/enrollments.py",
        "ENROLLMENTS",
        "Lets students enroll in or drop electives while checking seat limits and semester caps, and lets Admins download enrolled student rosters as CSV.",
        "GET/POST/DELETE /enrollments, GET /admin/courses/{id}/enrollments",
        "Keeps seat counts accurate and lets counselors check if a student enrolled in the right electives.",
    )
    pdf.add_file_card(
        "backend/app/api/v1/assessments.py",
        "SKILL TESTS (UC-06)",
        "Runs timed MCQ and coding tests: allows only 1 active test at a time, enforces the timer on the server, autosaves answers, grades automatically, requires reviewing feedback before retaking, and updates the student's skill score.",
        "GET /available, POST /start, /{id}/answer, /{id}/submit, GET /{id}/result",
        "Correct answers are never sent to the browser, and the timer is checked on the server to prevent cheating.",
    )
    pdf.add_file_card(
        "backend/app/api/v1/external_courses.py",
        "ONLINE COURSES (UC-15)",
        "Fetches cached Coursera & Udemy courses with timeout protection and falls back to direct search links if API keys are not set.",
        "GET /external-courses",
        "Students always get helpful external learning links even if Coursera/Udemy APIs are offline.",
    )
    pdf.add_file_card(
        "backend/app/api/v1/market.py",
        "JOB MARKET (UC-08)",
        "Shows students the latest job market snapshot: trending skills, top skills per career, and PKR salary ranges.",
        "GET /market/snapshots/latest, /market/skills, /market/trends",
        "Gives students real-time visibility into what Pakistani and remote tech employers are hiring for.",
    )

    pdf.add_section("3. Counselor, Live Chat & Helper Controllers (7 Files)")
    pdf.add_file_card(
        "backend/app/api/v1/counselor.py",
        "COUNSELOR (UC-09)",
        "Lets faculty counselors view their assigned students, scan for at-risk students, override AI course recommendations, write encrypted private notes, and export CSV/PDF progress reports.",
        "GET /counselor/students, /{id}/overview, POST /risk-scan, /overrides, /notes, /reports",
        "Strict privacy check: a counselor can ONLY open students officially assigned to them (prevents IDOR attacks).",
    )
    pdf.add_file_card(
        "backend/app/api/v1/counselor_collaboration.py",
        "COPILOT & MEETINGS",
        "Generates AI pre-meeting briefings for counselors, manages shared student action items, and handles student meeting requests.",
        "POST /counselor/briefing, /action-items, /student/counseling/request-meeting",
        "Combines AI summaries with real human advising.",
    )
    pdf.add_file_card(
        "backend/app/api/v1/realtime.py",
        "LIVE CHAT & CAL",
        "Issues single-use WebSocket tickets for live notifications, handles HTML-cleaned direct messages between counselors and students, manages meeting bookings with conflict checks, and exports .ics calendar files.",
        "POST /ws/ticket, WS /ws, /notifications, /conversations, /meetings, /ics",
        "Uses a one-time ticket instead of putting the JWT in the WebSocket URL, and cleans HTML to stop XSS in chat.",
    )
    pdf.add_file_card(
        "backend/app/api/v1/search.py",
        "QUICK SEARCH",
        "Powers the Ctrl+K search bar, returning only items the logged-in user's role is allowed to see.",
        "GET /search/quick",
        "Students only see public courses/skills; counselors also see their assigned students.",
    )
    pdf.add_file_card(
        "backend/app/api/v1/tasks.py",
        "JOB STATUS",
        "Checks the progress of background Celery tasks (transcript parsing, syllabus indexing, PDF reports) and verifies the caller owns that task.",
        "GET /tasks/{task_id}",
        "One student can never peek at another student's background transcript job.",
    )
    pdf.add_file_card(
        "backend/app/api/v1/health.py",
        "HEALTH CHECK",
        "Checks if the API is alive (/health/live) and if MongoDB and Redis are ready (/health/ready), returning 503 if a database is down.",
        "GET /health/live, GET /health/ready",
        "Used by Docker and monitoring tools to confirm the system is healthy.",
    )
    pdf.add_file_card(
        "backend/app/api/v1/router.py",
        "ROUTE CONNECTOR",
        "Combines all 23 controller files into one main /api/v1 router so app/main.py stays clean.",
        "api_router",
        "Central directory of every API route in the project.",
    )

    pdf.add_section("4. Admin & Super Admin Controllers (7 Files)")
    pdf.add_file_card(
        "backend/app/api/v1/admin_catalog.py",
        "CATALOG (UC-10)",
        "Lets Admins add, edit, or safely delete domains, skills, careers, and courses, plus bulk-upload courses using CSV or Excel files.",
        "CRUD /admin/domains, /skills, /careers, /courses, /courses/bulk",
        "Keeps university courses and skill tags clean and organized.",
    )
    pdf.add_file_card(
        "backend/app/api/v1/admin_syllabus.py",
        "SYLLABUS (UC-11)",
        "Lets Admins upload course syllabus PDFs into MongoDB GridFS, triggers background text reading + SBERT vector indexing, and allows adding manual keywords.",
        "POST /admin/courses/{id}/syllabus, GET /status, PUT /keywords",
        "Feeds the syllabus search engine that recommends electives to students.",
    )
    pdf.add_file_card(
        "backend/app/api/v1/admin_questions.py",
        "QUIZ BANK",
        "Lets Admins create and approve MCQ and coding questions before students are allowed to take them.",
        "GET/POST /admin/questions, POST /{id}/approve",
        "Human approval ensures no bad or wrong quiz question reaches students.",
    )
    pdf.add_file_card(
        "backend/app/api/v1/admin_users.py",
        "ASSIGNMENTS",
        "Lets Admins assign counselors to specific students, batches, or departments.",
        "GET /counselors, POST/GET/DELETE /counselor-assignments",
        "Controls exactly which students each counselor is allowed to access.",
    )
    pdf.add_file_card(
        "backend/app/api/v1/superadmin_ai.py",
        "AI OPS (UC-12/14)",
        "Lets Super Admin see AI accuracy metrics, trigger model retraining, watch live progress (SSE), roll back to an older version, and set retraining schedules.",
        "GET /models, POST /retrain, GET /stream, POST /rollback/{ver}",
        "Every AI governance action is automatically recorded in the audit log.",
    )
    pdf.add_file_card(
        "backend/app/api/v1/superadmin_scraper.py",
        "SCRAPER (UC-13)",
        "Lets Super Admin schedule scrapers (hourly, daily, weekly, monthly), enable/disable sources (Rozee, Pakistan ATS Motive/Careem, Remotive, Arbeitnow, Coursera, Udemy), trigger Run Now, and inspect harvested data.",
        "GET/PUT /schedules, POST /run, GET /runs, GET /data, POST /toggle",
        "Uses zero-block public JSON ATS/API feeds so live harvesting works reliably without CAPTCHA blocks.",
    )
    pdf.add_file_card(
        "backend/app/api/v1/superadmin_system.py",
        "SYSTEM & AUDIT",
        "Shows system health, immutable audit logs, error logs, feature flags, Head Admin account creation, and role-based announcement broadcasts.",
        "GET /system/health, /audit-logs, /error-logs, GET/PUT /settings, POST /broadcast",
        "Gives full institutional control and an unchangeable history of who did what.",
    )

    pdf.add_section("5. Top 6 Viva Questions - Easy Answers (Backend & Security)")
    pdf.add_qa(
        1,
        "How do you protect user logins against both XSS and CSRF attacks?",
        "We use two tokens: a 15-minute access token kept in memory (sent in the Authorization header, so CSRF cannot use it) and a 7-day refresh token stored in an HttpOnly + Secure + SameSite=strict cookie (so JavaScript/XSS cannot steal it). When refreshing a token, we also check the request Origin AND a matching X-CSRF-Token header.",
    )
    pdf.add_qa(
        2,
        "How do you stop NoSQL Injection attacks on MongoDB?",
        "Our NoSQLSanitizerMiddleware checks every query parameter and every JSON body (even nested objects) and immediately rejects any key starting with '$' or containing '.$' with HTTP 422. On top of that, Pydantic strictly validates all input types.",
    )
    pdf.add_qa(
        3,
        "Can Student A view Student B's profile, or can a Counselor view unassigned students?",
        "No. Every student route filters data using the logged-in user's own ID, task status checks ownership, and every counselor route verifies an active assignment linking that counselor to the student.",
    )
    pdf.add_qa(
        4,
        "How are passwords and private counselor notes protected in the database?",
        "Passwords are hashed with Argon2id so even an admin cannot read them. Private counselor_only notes are encrypted with Fernet before being saved to MongoDB and are never sent on student APIs.",
    )
    pdf.add_qa(
        5,
        "Why do you use a one-time ticket for WebSockets instead of a normal JWT?",
        "Browsers do not let you put an Authorization header on WebSockets, and putting a JWT in the URL exposes it in server logs and browser history. So we request a short-lived, single-use ticket via POST /ws/ticket first.",
    )
    pdf.add_qa(
        6,
        "How do you make sure you didn't accidentally leave an API route unprotected?",
        "We wrote an automated test (test_phase2.py) that scans every single route in FastAPI and fails immediately if any non-public route is missing the login check (get_current_user).",
    )

    pdf.save(out_path)


if __name__ == "__main__":
    docs_dir = Path(__file__).resolve().parent.parent / "docs"
    ai_pdf = docs_dir / "NexCareer_AI_Engine_Viva_Guide.pdf"
    be_pdf = docs_dir / "NexCareer_Backend_Controllers_Security_Viva_Guide.pdf"
    build_ai_engine_pdf(ai_pdf)
    build_backend_security_pdf(be_pdf)
    print(f"Generated: {ai_pdf} ({ai_pdf.stat().st_size} bytes)")
    print(f"Generated: {be_pdf} ({be_pdf.stat().st_size} bytes)")
