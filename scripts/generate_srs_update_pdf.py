"""
NexCareer - SRS Document Update Guide PDF Generator.

Generates a clean, easy-to-follow PDF checklist showing every difference between
the uploaded NexCareer_SRS.pdf (79 pages) and the actual NexCareer v2 codebase:
  docs/NexCareer_SRS_Update_Guide.pdf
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
        .replace("•", "-")
    )
    safe = safe.encode("latin-1", errors="replace").decode("latin-1")
    return safe.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


class SRSUpdatePDF:
    """Clean, dependency-free multi-page PDF 1.4 generator."""

    PAGE_W = 595.28
    PAGE_H = 841.89
    MARGIN_X = 38.0
    TOP_Y = 795.0
    BOTTOM_Y = 50.0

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
            cmds.append(f"0 {self.PAGE_H - 102:.2f} {self.PAGE_W:.2f} 102 re f")
            cmds.append(f"{r:.3f} {g:.3f} {b:.3f} rg")
            cmds.append(f"0 {self.PAGE_H - 106:.2f} {self.PAGE_W:.2f} 4 re f")
            cmds.append("1 1 1 rg")
            cmds.append("BT /F2 18.5 Tf")
            cmds.append(f"{self.MARGIN_X:.2f} {self.PAGE_H - 42:.2f} Td ({_pdf_escape(self.title)}) Tj ET")
            cmds.append("0.85 0.90 0.96 rg")
            cmds.append("BT /F1 9.8 Tf")
            cmds.append(f"{self.MARGIN_X:.2f} {self.PAGE_H - 63:.2f} Td ({_pdf_escape(self.subtitle)}) Tj ET")
            cmds.append("0.65 0.76 0.88 rg")
            cmds.append("BT /F1 8.4 Tf")
            ts = datetime.now().strftime("%Y-%m-%d")
            meta = (
                f"FAST-NUCES FYP  |  Team: M. Saad (22F-3411), M. Saood (22F-0504), "
                f"Sohaib Ahmad (22F-3805)  |  Date: {ts}"
            )
            cmds.append(f"{self.MARGIN_X:.2f} {self.PAGE_H - 84:.2f} Td ({_pdf_escape(meta)}) Tj ET")
            self.y = self.PAGE_H - 126.0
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
        self._ensure_space(80)
        self.y -= 4.0
        r, g, b = self.accent
        self._cur().append("0.043 0.122 0.200 rg")
        self._cur().append(f"BT /F2 12.0 Tf {self.MARGIN_X:.2f} {self.y:.2f} Td ({_pdf_escape(heading)}) Tj ET")
        self.y -= 5.0
        self._cur().append(f"{r:.3f} {g:.3f} {b:.3f} RG 1.1 w")
        self._cur().append(
            f"{self.MARGIN_X:.2f} {self.y:.2f} m {self.PAGE_W - self.MARGIN_X:.2f} {self.y:.2f} l S"
        )
        self.y -= 13.0

    def add_intro(self, text: str) -> None:
        lines = self._wrap(text, 104)
        for line in lines:
            self._ensure_space(14)
            self._cur().append("0.18 0.22 0.28 rg")
            self._cur().append(f"BT /F1 9.0 Tf {self.MARGIN_X:.2f} {self.y:.2f} Td ({_pdf_escape(line)}) Tj ET")
            self.y -= 12.6
        self.y -= 4.0

    def add_change_card(
        self,
        title: str,
        where_in_srs: str,
        old_srs: str,
        new_bullets: list[str],
        tag: str = "UPDATE",
    ) -> None:
        usable_w = self.PAGE_W - 2 * self.MARGIN_X
        where_lines = self._wrap(f"Where in SRS: {where_in_srs}", 98)
        old_lines = self._wrap(f"Old SRS says: {old_srs}", 98)

        wrapped_bullets: list[list[str]] = []
        total_new_lines = 1  # "Update to (Actual Code):" header line
        for b in new_bullets:
            bl = self._wrap(f"- {b}", 96)
            wrapped_bullets.append(bl)
            total_new_lines += len(bl)

        line_h = 11.4
        header_h = 19.5
        body_lines = len(where_lines) + len(old_lines) + total_new_lines
        box_h = header_h + body_lines * line_h + 16.0
        self._ensure_space(box_h + 7.0)

        y_top = self.y
        y_bottom = y_top - box_h
        r, g, b = self.accent

        # Card background & border
        self._cur().append("0.982 0.987 0.994 rg")
        self._cur().append(f"{self.MARGIN_X:.2f} {y_bottom:.2f} {usable_w:.2f} {box_h:.2f} re f")
        self._cur().append("0.83 0.87 0.92 RG 0.55 w")
        self._cur().append(f"{self.MARGIN_X:.2f} {y_bottom:.2f} {usable_w:.2f} {box_h:.2f} re S")

        # Left accent bar
        self._cur().append(f"{r:.3f} {g:.3f} {b:.3f} rg")
        self._cur().append(f"{self.MARGIN_X:.2f} {y_bottom:.2f} 3.4 {box_h:.2f} re f")

        # Card header strip
        self._cur().append("0.92 0.945 0.978 rg")
        self._cur().append(f"{self.MARGIN_X + 3.4:.2f} {y_top - header_h:.2f} {usable_w - 3.4:.2f} {header_h:.2f} re f")

        self._cur().append("0.043 0.122 0.200 rg")
        self._cur().append(
            f"BT /F2 9.4 Tf {self.MARGIN_X + 9:.2f} {y_top - 13.2:.2f} Td ({_pdf_escape(title)}) Tj ET"
        )
        tag_x = self.PAGE_W - self.MARGIN_X - max(66.0, len(tag) * 5.2 + 12)
        self._cur().append(f"{r:.3f} {g:.3f} {b:.3f} rg")
        self._cur().append(f"BT /F2 7.8 Tf {tag_x:.2f} {y_top - 13.0:.2f} Td ({_pdf_escape(tag)}) Tj ET")

        cy = y_top - header_h - 11.0
        # Where in SRS (navy/slate bold)
        for line in where_lines:
            self._cur().append("0.18 0.28 0.42 rg")
            self._cur().append(f"BT /F2 8.2 Tf {self.MARGIN_X + 9:.2f} {cy:.2f} Td ({_pdf_escape(line)}) Tj ET")
            cy -= line_h

        # Old SRS (muted dark red/brown)
        for line in old_lines:
            self._cur().append("0.58 0.16 0.16 rg")
            self._cur().append(f"BT /F1 8.3 Tf {self.MARGIN_X + 9:.2f} {cy:.2f} Td ({_pdf_escape(line)}) Tj ET")
            cy -= line_h

        cy -= 2.0
        # New code header (forest green bold)
        self._cur().append("0.06 0.38 0.22 rg")
        self._cur().append(
            f"BT /F2 8.4 Tf {self.MARGIN_X + 9:.2f} {cy:.2f} Td "
            f"({_pdf_escape('Update to (Matches Actual Code):')}) Tj ET"
        )
        cy -= line_h

        # New bullets
        for bl in wrapped_bullets:
            for idx, line in enumerate(bl):
                x_off = self.MARGIN_X + 12 if idx == 0 else self.MARGIN_X + 18
                self._cur().append("0.12 0.16 0.22 rg")
                self._cur().append(f"BT /F1 8.4 Tf {x_off:.2f} {cy:.2f} Td ({_pdf_escape(line)}) Tj ET")
                cy -= line_h

        self.y = y_bottom - 7.5

    def add_typo_card(self, items: list[tuple[str, str, str]]) -> None:
        usable_w = self.PAGE_W - 2 * self.MARGIN_X
        line_h = 11.6
        wrapped_rows: list[tuple[str, list[str]]] = []
        total_lines = 0
        for loc, wrong, fix in items:
            row_lines = self._wrap(f"[{loc}]  Found: {wrong}  ->  Fix: {fix}", 96)
            wrapped_rows.append((loc, row_lines))
            total_lines += len(row_lines)

        header_h = 19.5
        box_h = header_h + total_lines * line_h + 14.0
        self._ensure_space(box_h + 6.0)

        y_top = self.y
        y_bottom = y_top - box_h

        self._cur().append("0.996 0.985 0.965 rg")
        self._cur().append(f"{self.MARGIN_X:.2f} {y_bottom:.2f} {usable_w:.2f} {box_h:.2f} re f")
        self._cur().append("0.88 0.78 0.62 RG 0.6 w")
        self._cur().append(f"{self.MARGIN_X:.2f} {y_bottom:.2f} {usable_w:.2f} {box_h:.2f} re S")
        self._cur().append("0.78 0.42 0.08 rg")
        self._cur().append(f"{self.MARGIN_X:.2f} {y_bottom:.2f} 3.4 {box_h:.2f} re f")
        self._cur().append("0.97 0.93 0.87 rg")
        self._cur().append(f"{self.MARGIN_X + 3.4:.2f} {y_top - header_h:.2f} {usable_w - 3.4:.2f} {header_h:.2f} re f")

        self._cur().append("0.42 0.20 0.03 rg")
        self._cur().append(
            f"BT /F2 9.4 Tf {self.MARGIN_X + 9:.2f} {y_top - 13.2:.2f} Td "
            f"({_pdf_escape('Quick Formatting & Typo Fixes Spotted in NexCareer_SRS.pdf')}) Tj ET"
        )

        cy = y_top - header_h - 11.5
        for _, row_lines in wrapped_rows:
            for idx, line in enumerate(row_lines):
                x_off = self.MARGIN_X + 10 if idx == 0 else self.MARGIN_X + 18
                self._cur().append("0.20 0.16 0.12 rg")
                self._cur().append(f"BT /F1 8.4 Tf {x_off:.2f} {cy:.2f} Td ({_pdf_escape(line)}) Tj ET")
                cy -= line_h

        self.y = y_bottom - 8.0

    def save(self, out_path: Path) -> None:
        total_pages = len(self.pages)
        for idx, cmds in enumerate(self.pages, start=1):
            cmds.append("0.82 0.86 0.91 RG 0.5 w")
            cmds.append(f"{self.MARGIN_X:.2f} 34 m {self.PAGE_W - self.MARGIN_X:.2f} 34 l S")
            cmds.append("0.45 0.50 0.56 rg")
            cmds.append(
                f"BT /F1 8 Tf {self.MARGIN_X:.2f} 22 Td "
                f"({_pdf_escape('NexCareer SRS Document Update Checklist - Code vs. Document Diff')}) Tj ET"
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
        for i, obj in enumerate(objects, start=1):
            offsets.append(len(out))
            out.extend(f"{i} 0 obj\n".encode("ascii"))
            out.extend(obj)
            out.extend(b"\nendobj\n")

        xref_offset = len(out)
        out.extend(f"xref\n0 {len(objects) + 1}\n".encode("ascii"))
        out.extend(b"0000000000 65535 f \n")
        for off in offsets[1:]:
            out.extend(f"{off:010d} 00000 n \n".encode("ascii"))

        out.extend(
            (
                f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\n"
                f"startxref\n{xref_offset}\n%%EOF\n"
            ).encode("ascii")
        )
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_bytes(bytes(out))


def build_pdf() -> Path:
    pdf = SRSUpdatePDF(
        title="NexCareer - SRS Document Update Guide",
        subtitle="Exact Code-to-Document Changes Needed in Your 79-Page NexCareer_SRS.pdf",
        accent=(0.08, 0.45, 0.72),
    )

    pdf.add_intro(
        "Use this checklist while editing your Word/SRS document before final FYP submission. "
        "Every item below lists the exact SRS section, page, figure, or table number, what the old "
        "document currently says, and what to write instead so your report matches your real NexCareer v2 code 100%."
    )

    pdf.add_section("Part 1: Architecture, Tech Stack & AI Engine Changes")

    pdf.add_change_card(
        title="1. System Architecture & Backend Stack",
        where_in_srs="Section 4.2 (p. 11-12), Fig. 3 Activity Diagram (p. 47), Fig. 21 Component Diagram (p. 65)",
        old_srs="Dual backend (FastAPI + Node.js), where Node.js handles API gateway, middleware, and notifications.",
        new_bullets=[
            "Replace the dual backend with a single Python FastAPI backend (backend/) + a private FastAPI AI Engine (ai-engine/). Node.js (server-node/) was retired in v2.",
            "Add Redis 7 for real-time Streams, Pub/Sub notifications, WebSocket fan-out, and rate limiting.",
            "Add Celery + Celery Beat for background tasks, scheduled scrapers, and 24h/1h meeting reminders.",
            "Add Nginx (infra/nginx/nginx.conf) as the reverse proxy and security header layer.",
            "Add the isolated Linux Sandbox Runner (sandbox-runner/) for safe auto-graded coding tests.",
        ],
        tag="ARCHITECTURE",
    )

    pdf.add_change_card(
        title="2. Frontend Technology Stack",
        where_in_srs="Section 2.7.2 (p. 4), Section 4.1 (p. 11), Section 5.2 (p. 13)",
        old_srs="Lists only 'React.js & Tailwind CSS'.",
        new_bullets=[
            "Update to React 18 + TypeScript + Vite + Tailwind CSS.",
            "Add Zustand for storing the short-lived JWT access token safely in memory (not localStorage).",
            "Add Axios (frontend/src/api/client.ts) with single-flight token refresh and automatic X-CSRF-Token header attachment.",
            "Add Vitest + ESLint for automated frontend unit testing and strict code quality checks.",
        ],
        tag="FRONTEND",
    )

    pdf.add_change_card(
        title="3. AI & Machine Learning Engine Models",
        where_in_srs="Abstract (p. iii), Section 2.7.2 (p. 4), Section 4.4 (p. 12), UC-03 / UC-05 / UC-12 / UC-14",
        old_srs="Lists 'XGBoost, BERT, and SBERT' without explainability, local LLM briefings, or drift monitoring.",
        new_bullets=[
            "Highlight 100% Local AI: all models run locally inside ai-engine/ with zero paid external AI APIs.",
            "Career Prediction: XGBoost (multi:softprob) + SHAP TreeExplainer (top-5 feature attributions) + Probability Calibration + PSI Drift Detection + ModelRegistry (atomic promotion & 1-click rollback).",
            "Data Transparency: Mention that XGBoost bootstraps on a 3,000-row synthetic alumni seed (seed_alumni.csv) with a UI notice until real university alumni CSV records are uploaded.",
            "Course & Syllabus RAG: SBERT (all-MiniLM-L6-v2, 384-D embeddings) with deterministic hash fallback + LocalVectorStore / AtlasVectorStore.",
            "Skill & Interest Extraction: Canonical skill taxonomy/alias matching + SBERT semantic similarity fallback (clarify that live GPU fine-tuned BERT weights are not used).",
            "NEW AI Feature: Local Qwen2.5-1.5B-Instruct + PEFT LoRA (with deterministic fallback in counselor_ai.py) powering Counselor Pre-Meeting AI Briefings and student action plans.",
        ],
        tag="AI ENGINE",
    )

    pdf.add_section("Part 2: Job Market Scraper & Use Case Changes")

    pdf.add_change_card(
        title="4. Job Market Scraping Sources & Cron Frequencies",
        where_in_srs="Sec 2.2, 2.4, 2.5, 4.5; UC-08 (p. 18, 31-33); UC-13 (p. 20, 39-40); Fig. 1 (p. 14), Fig. 11 (p. 55), Fig. 16 (p. 60)",
        old_srs="Selenium + BeautifulSoup scraping LinkedIn, Rozee.pk, and Upwork on a 'weekly' schedule (Fig. 1 also lists Indeed & Skilljar).",
        new_bullets=[
            "Update to a Zero-Block Pluggable Multi-Source Architecture (scraper/sources/public_boards.py):",
            "1) Rozee.pk (Selenium + YAML selectors, optional/lazy-loaded).",
            "2) Pakistan ATS Public JSON Boards (pakistan_ats): live Greenhouse JSON feeds of top Pakistani tech employers (Motive, Careem; configurable via PAKISTAN_ATS_BOARDS).",
            "3) Remotive (remotive) & Arbeitnow (arbeitnow): free public tech/remote JSON job APIs.",
            "4) Aggregator API (aggregator): optional JSearch (RapidAPI) / SerpApi Google Jobs filtered for Pakistan.",
            "5) CSV Folder (csv) & Generic REST API (api) adapters for offline/custom imports.",
            "Explain LinkedIn & Upwork honestly: direct HTML scraping is intentionally disabled for ToS/anti-bot/Cloudflare compliance, replaced by legal public ATS JSON feeds and aggregator APIs.",
            "UC-13 Schedules: Update from 'weekly' to Hourly, Every 6h, Every 12h, Daily, Weekly, Twice a Month (1st & 15th), Monthly, Quarterly (3 Months), and Per Semester (6 Months) with SCRAPER_MIN_INTERVAL_MIN guard.",
        ],
        tag="SCRAPER",
    )

    pdf.add_change_card(
        title="5. UC-02 (Goals & Interests) and UC-06 (Assessments & Sandbox)",
        where_in_srs="UC-02 (p. 23-24, Fig. 5 p. 49) and UC-06 (p. 29-30, Fig. 9 p. 53)",
        old_srs="UC-02 Step 2 mentions 'descriptive text or voice command'. UC-06 does not mention Linux sandbox isolation or exam guards.",
        new_bullets=[
            "UC-02 Fix: Remove 'or voice command' from Step 2 and SSD Fig. 5. Keep text input, NLP skill/interest extraction, vague-input detection, and manual searchable domain selection.",
            "UC-06 Additions: Document the isolated Linux coding sandbox (sandbox-runner/) using seccomp socket-deny, 128MB RAM limit, 5s timeout, read-only rootfs, cap_drop: ALL, pids_limit: 50, and fail-closed safety off Linux.",
            "UC-06 Exam Controls: Add server-side expiry timer, autosave, single-active-attempt guard, feedback-before-retake gate, and Admin question-approval workflow (admin_questions.py).",
        ],
        tag="USE CASES",
    )

    pdf.add_section("Part 3: Security Hardening, New Features & Database Schema")

    pdf.add_change_card(
        title="6. Security Architecture & OWASP Hardening (Strong Viva Point)",
        where_in_srs="Section 3.3.2 & 3.3.4 (p. 11), UC-16 (p. 43-44), UC-17 (p. 45-46)",
        old_srs="Basic JWT/bcrypt mention without CSRF defense, NoSQL body sanitization, CSP, or encryption details.",
        new_bullets=[
            "Password Hashing: Argon2id (update any mention of bcrypt).",
            "Session Security: 15-minute in-memory JWT + 7-day rotating refresh tokens in HttpOnly; Secure; SameSite=strict cookies with token-family reuse detection.",
            "CSRF Protection: Double-Submit CSRF cookie (nexcareer_csrf) + X-CSRF-Token header + Origin/Referer allowlist on /auth/refresh and /auth/logout.",
            "OWASP Middleware & Headers: Strict CSP (script-src 'self', no 'unsafe-inline' on APIs, object-src 'none', base-uri 'self'), HSTS, X-Frame-Options: DENY (aligned in FastAPI & Nginx), explicit CORS method/header allowlists.",
            "NoSQL Injection Defense: Recursive NoSQLSanitizerMiddleware blocking $ and .$ operators in both query parameters and JSON request bodies.",
            "Data & Endpoint Controls: Fernet encryption for private counselor_only notes, IDOR/assignment-scoped ownership checks, SlowAPI rate limiting, internal-network guard on /metrics, X-Internal-Key on ai-engine, PDF magic-byte validation, single-use WebSocket tickets (/ws/ticket), and GDPR export/delete (/profile/me/export, DELETE /profile/me).",
        ],
        tag="SECURITY",
    )

    pdf.add_change_card(
        title="7. New Implemented Features Missing from Your SRS (Add to Scope)",
        where_in_srs="Section 2.2 (Product Scope) & Section 3.1 (System Features)",
        old_srs="These completed v2 modules are not yet listed in the SRS document.",
        new_bullets=[
            "Real-Time Communication & Scheduling (realtime.py): WebSocket live notifications, HTML-sanitized Counselor <-> Student messaging, availability rules, conflict-checked meeting booking, 24h/1h Celery reminders, and .ics calendar downloads.",
            "Elective Enrollment & Rosters (enrollments.py): Student elective enrollment/withdrawal, live seat capacity tracking, and Admin CSV roster export.",
            "Counselor Collaboration (counselor_collaboration.py): AI pre-meeting briefings, shared student action items, CSV/PDF progress reports, automated risk-flag scanning, and versioned recommendation overrides.",
            "Super Admin Governance & Observability (superadmin_system.py, search.py): Feature flags, Head Admin provisioning, role-targeted broadcasts, immutable audit logs, error logs, Prometheus + Grafana metrics, and global Command Palette quick search.",
        ],
        tag="NEW SCOPE",
    )

    pdf.add_change_card(
        title="8. Database Schema (Normalized MongoDB + GridFS)",
        where_in_srs="Section 6.10, Fig. 28 Database Schema (p. 70-71)",
        old_srs="Shows one monolithic nested nex_career_data JSON document with bcrypt hash ($2b$12$...) and 'LinkedIn Learning'.",
        new_bullets=[
            "Replace with the actual normalized multi-collection MongoDB design: users, authorized_users, signup_requests, student_profiles, career_predictions, skill_gap_reports, recommendations, recommendation_overrides, enrollments, assessments, questions, student_notes, risk_flags, meetings, conversations, notifications, domains, skills, careers, courses, syllabi, job_postings, market_snapshots, scrape_runs, scraper_schedules, external_courses, audit_logs.",
            "Add MongoDB GridFS buckets used to store uploaded PDF transcripts and course syllabi.",
            "Change the sample password hash from $2b$12$... (bcrypt) to $argon2id$... (Argon2id).",
        ],
        tag="DATABASE",
    )

    pdf.add_change_card(
        title="9. Add Testing & CI/CD Quality Assurance Section",
        where_in_srs="Recommended new subsection at end of Section 3 or Testing Chapter",
        old_srs="No automated test counts, security tests, or CI/CD pipeline documented yet.",
        new_bullets=[
            "Automated Test Suite (164+ passing tests): Backend (103 tests incl. 5 security hardening & automated route-scan tests), AI Engine (23), Scraper (7), Sandbox (6 + 1 Linux seccomp test), Frontend Vitest (25) with 0 ESLint errors and clean Vite build.",
            "CI/CD Pipeline (.github/workflows/ci.yml): Blocking GitHub Actions gates for mypy type checking, pytest with >= 75% coverage gate, ESLint, Vite production build, and Ubuntu Linux sandbox verification.",
            "Performance Testing: Include reference to the k6 load test script (infra/k6/load_test.js) and NexCareer_Test_Report.pdf.",
        ],
        tag="TESTING / CI",
    )

    pdf.add_section("Part 4: Quick Typo & Formatting Fixes in NexCareer_SRS.pdf")

    pdf.add_typo_card(
        [
            ("Cover Page, p. 1", "Year '2025' and 'Sohaib Ahmad(22F-3805)'", "Update year to '2026' (if submitting in 2026) and add space: 'Sohaib Ahmad (22F-3805)'"),
            ("Table of Contents, p. iv", "Jumps from 2.7.4 straight to 4. Tools and Technologies", "Add missing Section '3. System Requirements Specification (p. 7-11)' to the TOC"),
            ("List of Tables, p. vii", "Table 30 says 'Attempt Auto-Graded Assessment (UC-06 - RAG Role)'", "Fix title to 'Recommend University Electives (UC-05 - RAG Role)' to match p. 27"),
            ("Table 30, p. 27", "Copy-paste typo says 'Clinical RAG'", "Change 'Clinical RAG' to 'Educational / Curriculum RAG'"),
            ("Fig. 2 Use Case Diagram, p. 15", "Typos: 'Counsler', 'Catalouge', 'Scrap Job Data'", "Fix spelling to 'Counselor', 'Catalog', and 'Scrape Job Data'"),
        ]
    )

    out_path = Path(__file__).resolve().parents[1] / "docs" / "NexCareer_SRS_Update_Guide.pdf"
    pdf.save(out_path)
    return out_path


if __name__ == "__main__":
    path = build_pdf()
    print(f"Generated: {path} ({path.stat().st_size:,} bytes)")
