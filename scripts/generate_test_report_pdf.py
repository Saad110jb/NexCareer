"""
NexCareer — Automated End-to-End Test Results PDF Report Generator.

Generates a clean, multi-page PDF report at docs/NexCareer_Test_Report.pdf
using pure Python (standard library only, PDF 1.4, Helvetica / Helvetica-Bold).
"""
from __future__ import annotations

from datetime import datetime
from pathlib import Path


def _pdf_escape(text: str) -> str:
    safe = (
        text.replace("—", "-")
        .replace("–", "-")
        .replace("→", "->")
        .replace("·", "|")
        .replace("…", "...")
        .replace("≤", "<=")
        .replace("≥", ">=")
        .replace("✓", "PASS")
    )
    safe = safe.encode("latin-1", errors="replace").decode("latin-1")
    return safe.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


class SimplePDF:
    """Minimal, dependency-free multi-page PDF 1.4 builder."""

    PAGE_W = 595.28  # A4 width (pt)
    PAGE_H = 841.89  # A4 height (pt)
    MARGIN_X = 42.0
    TOP_Y = 795.0
    BOTTOM_Y = 54.0

    def __init__(self, title: str, subtitle: str) -> None:
        self.title = title
        self.subtitle = subtitle
        self.pages: list[list[str]] = []
        self.y = self.TOP_Y
        self._new_page(first=True)

    def _new_page(self, *, first: bool = False) -> None:
        cmds: list[str] = []
        if first:
            # Navy header banner
            cmds.append("0.043 0.122 0.200 rg")
            cmds.append(f"0 {self.PAGE_H - 96:.2f} {self.PAGE_W:.2f} 96 re f")
            # Accent bar
            cmds.append("0.145 0.388 0.922 rg")
            cmds.append(f"0 {self.PAGE_H - 100:.2f} {self.PAGE_W:.2f} 4 re f")
            # Title text
            cmds.append("1 1 1 rg")
            cmds.append("BT /F2 20 Tf")
            cmds.append(f"{self.MARGIN_X:.2f} {self.PAGE_H - 44:.2f} Td ({_pdf_escape(self.title)}) Tj ET")
            cmds.append("0.82 0.88 0.95 rg")
            cmds.append("BT /F1 10 Tf")
            cmds.append(f"{self.MARGIN_X:.2f} {self.PAGE_H - 66:.2f} Td ({_pdf_escape(self.subtitle)}) Tj ET")
            cmds.append("0.65 0.75 0.86 rg")
            cmds.append("BT /F1 8.5 Tf")
            ts = datetime.now().strftime("%Y-%m-%d %H:%M")
            cmds.append(
                f"{self.MARGIN_X:.2f} {self.PAGE_H - 82:.2f} Td "
                f"({_pdf_escape(f'Generated: {ts}  |  Platform: NexCareer v2.0 (FastAPI + React TS + AI Engine)')}) Tj ET"
            )
            self.y = self.PAGE_H - 122.0
        else:
            # Slim running header
            cmds.append("0.043 0.122 0.200 rg")
            cmds.append(f"0 {self.PAGE_H - 34:.2f} {self.PAGE_W:.2f} 34 re f")
            cmds.append("1 1 1 rg")
            cmds.append("BT /F2 9.5 Tf")
            cmds.append(f"{self.MARGIN_X:.2f} {self.PAGE_H - 22:.2f} Td ({_pdf_escape(self.title)}) Tj ET")
            self.y = self.PAGE_H - 56.0
        self.pages.append(cmds)

    def _ensure_space(self, needed: float) -> None:
        if self.y - needed < self.BOTTOM_Y:
            self._new_page(first=False)

    def _cur(self) -> list[str]:
        return self.pages[-1]

    def add_kpi_row(self, items: list[tuple[str, str, tuple[float, float, float]]]) -> None:
        self._ensure_space(64)
        usable_w = self.PAGE_W - 2 * self.MARGIN_X
        gap = 10.0
        box_w = (usable_w - gap * (len(items) - 1)) / len(items)
        box_h = 52.0
        y_bottom = self.y - box_h
        for idx, (label, value, color) in enumerate(items):
            x = self.MARGIN_X + idx * (box_w + gap)
            # Card background & border
            self._cur().append("0.965 0.975 0.988 rg")
            self._cur().append(f"{x:.2f} {y_bottom:.2f} {box_w:.2f} {box_h:.2f} re f")
            self._cur().append("0.82 0.86 0.91 RG 0.6 w")
            self._cur().append(f"{x:.2f} {y_bottom:.2f} {box_w:.2f} {box_h:.2f} re S")
            # Top color accent strip
            r, g, b = color
            self._cur().append(f"{r:.3f} {g:.3f} {b:.3f} rg")
            self._cur().append(f"{x:.2f} {y_bottom + box_h - 3.5:.2f} {box_w:.2f} 3.5 re f")
            # Value
            self._cur().append(f"BT /F2 15 Tf {x + 10:.2f} {y_bottom + 24:.2f} Td ({_pdf_escape(value)}) Tj ET")
            # Label
            self._cur().append("0.32 0.38 0.45 rg")
            self._cur().append(f"BT /F1 8 Tf {x + 10:.2f} {y_bottom + 10:.2f} Td ({_pdf_escape(label)}) Tj ET")
        self.y = y_bottom - 14.0

    def add_section(self, heading: str) -> None:
        self._ensure_space(95)
        self.y -= 6.0
        self._cur().append("0.043 0.122 0.200 rg")
        self._cur().append(f"BT /F2 12.5 Tf {self.MARGIN_X:.2f} {self.y:.2f} Td ({_pdf_escape(heading)}) Tj ET")
        self.y -= 5.0
        self._cur().append("0.145 0.388 0.922 RG 1.0 w")
        self._cur().append(
            f"{self.MARGIN_X:.2f} {self.y:.2f} m {self.PAGE_W - self.MARGIN_X:.2f} {self.y:.2f} l S"
        )
        self.y -= 13.0

    def add_paragraph(self, text: str, font_size: float = 9.2, indent: float = 0.0) -> None:
        max_chars = int((self.PAGE_W - 2 * self.MARGIN_X - indent) / (font_size * 0.50))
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
        line_h = font_size + 4.0
        for line in lines:
            self._ensure_space(line_h + 2)
            self._cur().append("0.16 0.20 0.26 rg")
            self._cur().append(
                f"BT /F1 {font_size:.1f} Tf {self.MARGIN_X + indent:.2f} {self.y:.2f} Td ({_pdf_escape(line)}) Tj ET"
            )
            self.y -= line_h
        self.y -= 3.0

    def add_bullet(self, text: str) -> None:
        self.add_paragraph(f"-  {text}", font_size=9.0, indent=8.0)

    def add_table(self, headers: list[str], rows: list[list[str]], col_widths: list[float]) -> None:
        row_h = 19.0
        header_h = 21.0
        self._ensure_space(header_h + row_h * min(len(rows), 3) + 10)

        def draw_header() -> None:
            y_b = self.y - header_h
            self._cur().append("0.08 0.17 0.28 rg")
            self._cur().append(f"{self.MARGIN_X:.2f} {y_b:.2f} {sum(col_widths):.2f} {header_h:.2f} re f")
            x = self.MARGIN_X
            self._cur().append("1 1 1 rg")
            for h, w in zip(headers, col_widths):
                self._cur().append(f"BT /F2 8.5 Tf {x + 6:.2f} {y_b + 6.5:.2f} Td ({_pdf_escape(h)}) Tj ET")
                x += w
            self.y = y_b

        draw_header()
        for r_idx, row in enumerate(rows):
            if self.y - row_h < self.BOTTOM_Y:
                self._new_page(first=False)
                draw_header()
            y_b = self.y - row_h
            if r_idx % 2 == 1:
                self._cur().append("0.965 0.975 0.988 rg")
                self._cur().append(f"{self.MARGIN_X:.2f} {y_b:.2f} {sum(col_widths):.2f} {row_h:.2f} re f")
            self._cur().append("0.85 0.88 0.92 RG 0.4 w")
            self._cur().append(
                f"{self.MARGIN_X:.2f} {y_b:.2f} m {self.MARGIN_X + sum(col_widths):.2f} {y_b:.2f} l S"
            )
            x = self.MARGIN_X
            for cell, w in zip(row, col_widths):
                max_c = max(6, int((w - 10) / 4.35))
                clipped = cell if len(cell) <= max_c else cell[: max_c - 3] + "..."
                upper = cell.strip().upper()
                if upper.startswith("PASS"):
                    self._cur().append("0.082 0.502 0.239 rg")
                    font = "/F2"
                elif upper.startswith("PARTIAL") or upper.startswith("PENDING") or upper.startswith("SKIP"):
                    self._cur().append("0.706 0.325 0.035 rg")
                    font = "/F2"
                elif upper.startswith("FAIL"):
                    self._cur().append("0.725 0.110 0.110 rg")
                    font = "/F2"
                else:
                    self._cur().append("0.15 0.19 0.25 rg")
                    font = "/F1"
                self._cur().append(f"BT {font} 8.2 Tf {x + 6:.2f} {y_b + 6.0:.2f} Td ({_pdf_escape(clipped)}) Tj ET")
                x += w
            self.y = y_b
        self.y -= 10.0

    def save(self, out_path: Path) -> None:
        total_pages = len(self.pages)
        # Add page footers
        for idx, cmds in enumerate(self.pages, start=1):
            cmds.append("0.82 0.86 0.91 RG 0.5 w")
            cmds.append(f"{self.MARGIN_X:.2f} 36 m {self.PAGE_W - self.MARGIN_X:.2f} 36 l S")
            cmds.append("0.45 0.50 0.56 rg")
            cmds.append(
                f"BT /F1 8 Tf {self.MARGIN_X:.2f} 24 Td "
                f"({_pdf_escape('NexCareer End-to-End QA & Security Verification Report')}) Tj ET"
            )
            cmds.append(
                f"BT /F1 8 Tf {self.PAGE_W - self.MARGIN_X - 52:.2f} 24 Td "
                f"({_pdf_escape(f'Page {idx} of {total_pages}')}) Tj ET"
            )

        # Assemble PDF objects
        # Obj 1: Catalog, Obj 2: Pages, Obj 3: Font F1 (Helvetica), Obj 4: Font F2 (Helvetica-Bold)
        objects: list[bytes] = []
        page_obj_ids: list[int] = []
        content_obj_ids: list[int] = []

        next_id = 5
        for _ in self.pages:
            page_obj_ids.append(next_id)
            content_obj_ids.append(next_id + 1)
            next_id += 2

        kids_ref = " ".join(f"{pid} 0 R" for pid in page_obj_ids)
        objects.append(b"<< /Type /Catalog /Pages 2 0 R >>")
        objects.append(f"<< /Type /Pages /Kids [{kids_ref}] /Count {total_pages} >>".encode("ascii"))
        objects.append(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
        objects.append(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>")

        for pid, cid, cmds in zip(page_obj_ids, content_obj_ids, self.pages):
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
            (
                f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\n"
                f"startxref\n{xref_pos}\n%%EOF\n"
            ).encode("ascii")
        )
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_bytes(bytes(out))


def build_report(output_path: Path) -> None:
    pdf = SimplePDF(
        title="NexCareer - Complete Test Results Report",
        subtitle="End-to-End Verification: AI Engine, Scraper, Backend APIs, Sandbox, Frontend & Security",
    )

    # Executive Summary KPI Cards
    pdf.add_kpi_row(
        [
            ("Automated Tests Passed", "159 / 159", (0.082, 0.502, 0.239)),
            ("Linux-Only Skipped", "1 (Win Host)", (0.706, 0.325, 0.035)),
            ("Frontend Lint & Build", "0 Errors", (0.082, 0.502, 0.239)),
            ("Security Suite", "5 / 5 PASS", (0.145, 0.388, 0.922)),
        ]
    )

    pdf.add_section("1. Executive Summary")
    pdf.add_paragraph(
        "This report summarizes the automated testing and security verification executed across all layers of the "
        "NexCareer platform on Windows 11 (Python 3.13.7, Pytest 9.1.1, Node 20, Vitest 2.1.9, ESLint 9, Vite 6.4.3). "
        "All 159 executable automated tests across AI Engine, Job Market Scraper, Backend APIs, Code Sandbox, "
        "Security Hardening, and Frontend UI passed with zero failures. One Linux-specific seccomp socket-isolation "
        "test was cleanly skipped on Windows and is configured to run in Linux CI."
    )

    pdf.add_section("2. Master Test Results Matrix")
    pdf.add_table(
        headers=["Layer / Component", "Runner", "Passed", "Failed", "Skipped", "Status"],
        rows=[
            ["AI Engine (ML, NLP, RAG, Registry)", "Pytest", "23", "0", "0", "PASS"],
            ["Job Market Scraper Pipeline", "Pytest", "2", "0", "0", "PASS"],
            ["Backend APIs & Services (24 suites)", "Pytest", "98", "0", "0", "PASS"],
            ["Backend Security Hardening Suite", "Pytest", "5", "0", "0", "PASS"],
            ["Code Sandbox Runner", "Pytest", "6", "0", "1*", "PASS*"],
            ["Frontend UI & CSRF Client (7 suites)", "Vitest", "25", "0", "0", "PASS"],
            ["Frontend Static Analysis (ESLint)", "ESLint 9", "Clean", "0", "0", "PASS"],
            ["Frontend TypeScript & Prod Bundle", "tsc + Vite", "Built", "0", "0", "PASS"],
            ["CI/CD Blocking Gates (.github/ci.yml)", "Workflow", "Wired", "0", "0", "PASS"],
        ],
        col_widths=[185, 65, 55, 50, 55, 101],
    )
    pdf.add_paragraph(
        "* Sandbox Runner skipped 1 Linux-only test (test_linux_child_cannot_open_network_socket) because seccomp/rlimits "
        "require a Linux kernel. Off-Linux fail-closed behavior was verified and passed."
    )

    pdf.add_section("3. AI Engine Verification (23 / 23 Passed)")
    pdf.add_table(
        headers=["Test Suite", "Tests", "Verified Capabilities", "Status"],
        rows=[
            ["test_api.py", "6", "Internal key auth, embed/transcript, gap math, RAG, registry", "PASS"],
            ["test_features.py", "4", "3,000-row/10-class seed, train-serve parity, NaN handling", "PASS"],
            ["test_health.py", "1", "Public /healthz endpoint availability", "PASS"],
            ["test_nlp.py", "4", "384-D hash embeddings, interest/skill/transcript NLP", "PASS"],
            ["test_training_registry.py", "5", "Atomic activation, fallback, alumni CSV, row guard, top-3", "PASS"],
            ["test_vector_store.py", "3", "Local cosine ranking, vector validation, Atlas pipeline", "PASS"],
        ],
        col_widths=[140, 42, 265, 64],
    )

    pdf.add_section("4. Job Market Scraper & Code Sandbox Verification")
    pdf.add_table(
        headers=["Component & Suite", "Tests", "Verified Capabilities", "Status"],
        rows=[
            ["scraper/tests/test_pipeline.py", "2", "HTML strip, PKR salary parser, stable dedup hash, CSV filter", "PASS"],
            ["sandbox-runner/tests/test_runner.py", "6+1*", "Bounded payload validation, bad payload reject, fail-closed", "PASS*"],
        ],
        col_widths=[175, 48, 224, 64],
    )

    pdf.add_section("5. Backend APIs & Security Hardening (103 / 103 Passed)")
    pdf.add_paragraph(
        "All 24 backend test suites passed against mongomock-motor and in-memory Redis fakes, covering authentication, "
        "RBAC route scanning, student profiles/transcripts, catalog & GridFS syllabi, skill-gap & elective ranking, "
        "timed assessments, counselor workspace & encrypted notes, real-time WebSockets/meetings, and Super Admin ops."
    )
    pdf.add_table(
        headers=["Security Control Implemented & Verified", "Target Files", "Status"],
        rows=[
            ["Double-submit CSRF cookie + Origin/Referer check on /refresh & /logout", "auth.py, client.ts", "PASS"],
            ["Hardened cookies: HttpOnly, Secure, SameSite=strict, scoped Path", "auth.py", "PASS"],
            ["Strict CSP (removed unsafe-inline from script-src on API routes)", "middleware.py", "PASS"],
            ["Aligned X-Frame-Options: DENY across FastAPI and Nginx", "middleware.py, nginx.conf", "PASS"],
            ["Explicit CORS allow_methods & allow_headers allowlists", "main.py", "PASS"],
            ["Recursive JSON body + query param NoSQL operator sanitization", "middleware.py", "PASS"],
        ],
        col_widths=[275, 172, 64],
    )

    pdf.add_section("6. Frontend Verification (25 / 25 Vitest + 0 ESLint Errors + Build)")
    pdf.add_table(
        headers=["Frontend Suite / Check", "Tests", "Verified Flows", "Status"],
        rows=[
            ["src/api/client.test.ts (NEW)", "2", "Bearer JWT + X-CSRF-Token on POST/PUT/PATCH/DELETE only", "PASS"],
            ["src/pages/StudentPages.test.tsx (FIXED)", "9", "Dashboard, career SHAP, profile, transcript, gap, recs, quiz", "PASS"],
            ["src/pages/AdminAccessPage.test.tsx", "4", "Whitelist listing, edit modal, revoke, restore, delete", "PASS"],
            ["src/pages/AdminCatalogPage.test.tsx", "2", "Course catalog & canonical taxonomy management", "PASS"],
            ["src/pages/CounselorPages.test.tsx", "1", "Caseload overview, risk flags, notes, overrides", "PASS"],
            ["src/pages/RealtimePages.test.tsx", "3", "Notifications, sanitized messages, meeting scheduler", "PASS"],
            ["src/pages/SuperAdminPages.test.tsx", "4", "Model ops, scraper governance, health/audit, head admins", "PASS"],
            ["ESLint + TypeScript + Vite Build", "-", "0 ESLint errors (9 fixed); dist/ built cleanly in ~9.5s", "PASS"],
        ],
        col_widths=[185, 42, 220, 64],
    )

    pdf.add_section("7. CI/CD Gates & Environment-Gated Next Steps")
    pdf.add_bullet(
        "CI Workflow (.github/workflows/ci.yml) updated with blocking jobs: lint (Ruff, Mypy, ESLint, Vite build), "
        "test-backend (with 75% coverage floor), test-ai-engine, test-scraper-and-sandbox (on Ubuntu Linux), "
        "test-frontend, and build-images."
    )
    pdf.add_bullet(
        "Docker / Linux Runtime Verification (Pending Docker Host): Run 'docker compose up --build', verify Linux "
        "seccomp socket-deny inside sandbox-runner, and run live MongoDB GridFS + Redis Streams + Celery workers."
    )
    pdf.add_bullet(
        "Playwright E2E & k6 Load Testing (Pending Live Stack): Execute role-based browser E2E journeys and "
        "'k6 run infra/k6/load_test.js' (200 VUs, target p95 < 500ms CRUD / < 2000ms AI, error rate < 1%)."
    )
    pdf.add_bullet(
        "Security Hygiene Reminder: Rotate any exposed GEMINI_API_KEY in legacy server-node/src/.env, replace all "
        "default secrets in .env / docker-compose.yml, and enable MongoDB + Redis authentication before deployment."
    )

    pdf.save(output_path)


if __name__ == "__main__":
    target = Path(__file__).resolve().parent.parent / "docs" / "NexCareer_Test_Report.pdf"
    build_report(target)
    print(f"Generated PDF report: {target} ({target.stat().st_size} bytes)")
