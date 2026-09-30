"""
NexCareer Sandbox Runner — Isolated code execution (Section 3).

Accepts code + tests via HTTP, executes in a restricted environment.
No network, limited CPU/memory, non-root, read-only filesystem.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
from typing import Any

from http.server import BaseHTTPRequestHandler, HTTPServer

MAX_TIMEOUT = int(os.getenv("SANDBOX_TIMEOUT_S", "5"))
MAX_OUTPUT = 65536  # 64 KB output limit


class RunHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        """Health check."""
        if self.path == "/health":
            self._respond(200, {"status": "ok"})
        else:
            self._respond(404, {"error": "not found"})

    def do_POST(self):
        if self.path != "/run":
            self._respond(404, {"error": "not found"})
            return

        length = int(self.headers.get("Content-Length", 0))
        body = json.loads(self.rfile.read(length)) if length else {}

        language = body.get("language", "python")
        code = body.get("code", "")
        tests = body.get("tests", [])

        results = []
        for i, test in enumerate(tests):
            result = self._execute(language, code, test)
            results.append(result)

        passed = sum(1 for r in results if r["passed"])
        self._respond(200, {
            "results": results,
            "passed": passed,
            "total": len(results),
            "score": round(passed / max(len(results), 1) * 100, 1),
        })

    def _execute(self, language: str, code: str, test: dict[str, Any]) -> dict[str, Any]:
        """Execute code with a test case in a subprocess."""
        stdin_data = test.get("input", "")
        expected = test.get("expected_output", "").strip()

        with tempfile.NamedTemporaryFile(
            mode="w",
            suffix=".py" if language == "python" else ".js",
            delete=False,
        ) as f:
            f.write(code)
            f.flush()
            filepath = f.name

        try:
            if language == "python":
                cmd = [sys.executable, filepath]
            elif language == "javascript":
                cmd = ["node", filepath]
            else:
                return {"passed": False, "error": f"Unsupported language: {language}"}

            proc = subprocess.run(
                cmd,
                input=stdin_data,
                capture_output=True,
                text=True,
                timeout=MAX_TIMEOUT,
            )
            stdout = proc.stdout[:MAX_OUTPUT].strip()
            stderr = proc.stderr[:MAX_OUTPUT].strip()

            return {
                "passed": stdout == expected and proc.returncode == 0,
                "stdout": stdout,
                "stderr": stderr if proc.returncode != 0 else "",
                "exit_code": proc.returncode,
            }
        except subprocess.TimeoutExpired:
            return {"passed": False, "error": "Time limit exceeded"}
        except Exception as e:
            return {"passed": False, "error": str(e)}
        finally:
            os.unlink(filepath)

    def _respond(self, status: int, body: dict) -> None:
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps(body).encode())

    def log_message(self, format, *args):
        """Suppress default logging."""
        pass


def main():
    port = int(os.getenv("PORT", "8080"))
    server = HTTPServer(("0.0.0.0", port), RunHandler)
    print(f"Sandbox runner listening on :{port}")
    server.serve_forever()


if __name__ == "__main__":
    main()
