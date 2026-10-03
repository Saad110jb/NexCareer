"""Isolated assessment-code execution service. Child processes fail closed off Linux."""

from __future__ import annotations

import ctypes
import errno
import json
import os
import platform
import shutil
import subprocess
import sys
import tempfile
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from typing import Any

try:
    import resource
except ImportError:
    resource = None

MAX_TIMEOUT_SECONDS = min(5, max(1, int(os.getenv("SANDBOX_TIMEOUT_S", "5"))))
MAX_OUTPUT_BYTES = 65_536
MAX_BODY_BYTES = 1_048_576
MAX_CODE_BYTES = 131_072
MAX_TESTS = 50
MEMORY_LIMIT_BYTES = (
    min(128, max(32, int(os.getenv("SANDBOX_MEM_MB", "128")))) * 1024 * 1024
)


def validate_request(body: Any) -> tuple[str, str, list[dict[str, Any]]]:
    if not isinstance(body, dict):
        raise ValueError("Request body must be a JSON object.")
    language = body.get("language", "python")
    code = body.get("code", "")
    tests = body.get("tests", [])
    if language not in {"python", "javascript"}:
        raise ValueError("Supported languages are python and javascript.")
    if not isinstance(code, str) or len(code.encode("utf-8")) > MAX_CODE_BYTES:
        raise ValueError("Code is missing or exceeds the request limit.")
    if not isinstance(tests, list) or not tests or len(tests) > MAX_TESTS:
        raise ValueError(f"tests must contain between 1 and {MAX_TESTS} cases.")
    for test in tests:
        if not isinstance(test, dict):
            raise ValueError("Each test case must be an object.")
        for field in ("input", "expected_output"):
            value = test.get(field, "")
            if not isinstance(value, (str, int, float)):
                raise ValueError(f"test {field} must be a string or number.")
            if len(str(value).encode("utf-8")) > MAX_OUTPUT_BYTES:
                raise ValueError(f"test {field} exceeds the size limit.")
    return language, code, tests


def _install_child_seccomp() -> None:
    """Deny networking syscalls only in the submitted-code process."""
    library = ctypes.CDLL("libseccomp.so.2", use_errno=True)
    library.seccomp_init.restype = ctypes.c_void_p
    library.seccomp_syscall_resolve_name.argtypes = [ctypes.c_char_p]
    library.seccomp_syscall_resolve_name.restype = ctypes.c_int
    library.seccomp_load.argtypes = [ctypes.c_void_p]
    library.seccomp_load.restype = ctypes.c_int
    library.seccomp_release.argtypes = [ctypes.c_void_p]
    library.seccomp_release.restype = None
    library.seccomp_rule_add.restype = ctypes.c_int

    libc = ctypes.CDLL(None, use_errno=True)
    if libc.prctl(38, 1, 0, 0, 0) != 0:  # PR_SET_NO_NEW_PRIVS
        raise OSError(ctypes.get_errno(), "Unable to set no_new_privs")

    allow = 0x7FFF0000
    deny_network = 0x00050000 | errno.EPERM  # SCMP_ACT_ERRNO(EPERM)
    context = library.seccomp_init(allow)
    if not context:
        raise OSError("Unable to initialize child seccomp filter")
    try:
        profile_path = Path(os.getenv("SANDBOX_SECCOMP_PROFILE", "/etc/seccomp.json"))
        profile = json.loads(profile_path.read_text(encoding="utf-8"))
        if profile.get("defaultAction") != "SCMP_ACT_ALLOW":
            raise OSError("Sandbox seccomp profile default action is invalid")
        for entry in profile.get("syscalls", []):
            if entry.get("action") != "SCMP_ACT_ERRNO":
                continue
            for name in entry.get("names", []):
                syscall_name = name.encode("ascii")
                syscall = library.seccomp_syscall_resolve_name(syscall_name)
                if (
                    syscall >= 0
                    and library.seccomp_rule_add(context, deny_network, syscall, 0) != 0
                ):
                    raise OSError(f"Unable to deny syscall {name}")
        if library.seccomp_load(context) != 0:
            raise OSError(ctypes.get_errno(), "Unable to load child seccomp filter")
    finally:
        library.seccomp_release(context)


def _set_child_limits() -> None:
    if resource is None:
        raise OSError("Per-process resource limits are unavailable")
    resource.setrlimit(
        resource.RLIMIT_CPU, (MAX_TIMEOUT_SECONDS, MAX_TIMEOUT_SECONDS + 1)
    )
    resource.setrlimit(resource.RLIMIT_AS, (MEMORY_LIMIT_BYTES, MEMORY_LIMIT_BYTES))
    resource.setrlimit(resource.RLIMIT_FSIZE, (MAX_OUTPUT_BYTES, MAX_OUTPUT_BYTES))
    resource.setrlimit(resource.RLIMIT_NOFILE, (32, 32))
    resource.setrlimit(resource.RLIMIT_NPROC, (16, 16))
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    _install_child_seccomp()


def execute_case(language: str, code: str, test: dict[str, Any]) -> dict[str, Any]:
    if platform.system() != "Linux":
        return {
            "passed": False,
            "error": "Linux isolation is required for code execution.",
        }
    if resource is None:
        return {
            "passed": False,
            "error": "Per-process resource limits are unavailable.",
        }

    executable = sys.executable if language == "python" else shutil.which("node")
    if not executable:
        return {
            "passed": False,
            "error": "The requested language runtime is unavailable.",
        }
    suffix = ".py" if language == "python" else ".js"
    try:
        with tempfile.TemporaryDirectory(prefix="nexcareer-", dir="/tmp") as workdir:
            root = Path(workdir)
            program = root / f"submission{suffix}"
            program.write_text(code, encoding="utf-8")
            stdout_path = root / "stdout"
            stderr_path = root / "stderr"
            env = {
                "PATH": "/usr/local/bin:/usr/bin:/bin",
                "HOME": workdir,
                "TMPDIR": workdir,
                "LANG": "C.UTF-8",
                "NODE_OPTIONS": "--max-old-space-size=64",
            }
            with (
                stdout_path.open("wb") as stdout_file,
                stderr_path.open("wb") as stderr_file,
            ):
                completed = subprocess.run(
                    [executable, str(program)],
                    input=str(test.get("input", "")),
                    stdout=stdout_file,
                    stderr=stderr_file,
                    text=True,
                    cwd=workdir,
                    env=env,
                    timeout=MAX_TIMEOUT_SECONDS,
                    close_fds=True,
                    preexec_fn=_set_child_limits,
                    check=False,
                )
            stdout = (
                stdout_path.read_bytes()[:MAX_OUTPUT_BYTES]
                .decode("utf-8", errors="replace")
                .strip()
            )
            stderr = (
                stderr_path.read_bytes()[:MAX_OUTPUT_BYTES]
                .decode("utf-8", errors="replace")
                .strip()
            )
            expected = str(test.get("expected_output", "")).strip()
            return {
                "passed": completed.returncode == 0 and stdout == expected,
                "stdout": stdout,
                "stderr": stderr if completed.returncode else "",
                "exit_code": completed.returncode,
            }
    except subprocess.TimeoutExpired:
        return {"passed": False, "error": "Time limit exceeded"}
    except (OSError, ValueError) as exc:
        return {
            "passed": False,
            "error": f"Isolated execution unavailable: {type(exc).__name__}",
        }


class RunHandler(BaseHTTPRequestHandler):
    def do_GET(self) -> None:
        if self.path == "/health":
            self._respond(200, {"status": "ok", "isolation": "linux-rlimit-seccomp"})
        else:
            self._respond(404, {"error": "not found"})

    def do_POST(self) -> None:
        if self.path != "/run":
            self._respond(404, {"error": "not found"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length < 1 or length > MAX_BODY_BYTES:
                raise ValueError("Request body is empty or exceeds 1 MB.")
            body = json.loads(self.rfile.read(length))
            language, code, tests = validate_request(body)
        except (ValueError, json.JSONDecodeError) as exc:
            self._respond(400, {"error": str(exc)})
            return

        results = [execute_case(language, code, test) for test in tests]
        passed = sum(result["passed"] for result in results)
        self._respond(
            200,
            {
                "results": results,
                "passed": passed,
                "total": len(results),
                "score": round(passed / len(results) * 100, 1),
            },
        )

    def _respond(self, status: int, body: dict[str, Any]) -> None:
        payload = json.dumps(body).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def log_message(self, _format: str, *_args: Any) -> None:
        return


def main() -> None:
    port = int(os.getenv("PORT", "8080"))
    HTTPServer(("0.0.0.0", port), RunHandler).serve_forever()


if __name__ == "__main__":
    main()
