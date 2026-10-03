from __future__ import annotations

import json
import importlib.util
import platform
from pathlib import Path
import sys

import pytest

RUNNER_PATH = Path(__file__).parents[1] / "runner.py"
SPEC = importlib.util.spec_from_file_location("sandbox_runner", RUNNER_PATH)
assert SPEC is not None and SPEC.loader is not None
runner = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = runner
SPEC.loader.exec_module(runner)


def test_request_validation_accepts_bounded_supported_payload():
    language, code, tests = runner.validate_request(
        {
            "language": "python",
            "code": "print(input())",
            "tests": [{"input": "hello\n", "expected_output": "hello"}],
        }
    )
    assert language == "python"
    assert code == "print(input())"
    assert len(tests) == 1


@pytest.mark.parametrize(
    "payload",
    [
        [],
        {
            "language": "ruby",
            "code": "",
            "tests": [{"input": "", "expected_output": ""}],
        },
        {"language": "python", "code": "", "tests": []},
        {"language": "python", "code": "x", "tests": [{"input": object()}]},
    ],
)
def test_request_validation_rejects_bad_payloads(payload):
    with pytest.raises(ValueError):
        runner.validate_request(payload)


def test_execution_fails_closed_off_linux(monkeypatch):
    monkeypatch.setattr(runner.platform, "system", lambda: "Windows")
    result = runner.execute_case(
        "python", "print('unsafe')", {"expected_output": "unsafe"}
    )
    assert result["passed"] is False
    assert "Linux isolation is required" in result["error"]


@pytest.mark.skipif(
    platform.system() != "Linux", reason="Per-process rlimits/seccomp require Linux"
)
def test_linux_child_cannot_open_network_socket(monkeypatch, tmp_path):
    profile = tmp_path / "seccomp.json"
    profile.write_text(
        json.dumps(
            {
                "defaultAction": "SCMP_ACT_ALLOW",
                "syscalls": [
                    {
                        "names": [
                            "socket",
                            "socketpair",
                            "connect",
                            "accept",
                            "accept4",
                            "bind",
                            "listen",
                            "sendto",
                            "sendmsg",
                            "recvfrom",
                            "recvmsg",
                        ],
                        "action": "SCMP_ACT_ERRNO",
                    }
                ],
            }
        ),
        encoding="utf-8",
    )
    monkeypatch.setenv("SANDBOX_SECCOMP_PROFILE", str(profile))
    result = runner.execute_case(
        "python",
        "import socket\nsocket.socket()\nprint('network allowed')",
        {"expected_output": "network allowed"},
    )
    assert result["passed"] is False
    assert result["exit_code"] != 0
