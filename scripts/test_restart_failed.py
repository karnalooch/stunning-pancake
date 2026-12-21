"""The home server timer script against a stub Docker."""
import os
import subprocess
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "infrastructure/home/4velo-restart-failed.sh"

STUB = """#!/bin/sh
case "$1" in
    ps) [ "${FAIL_PS:-0}" = 1 ] && exit 1; echo failed; echo stopped ;;
    inspect) for id; do :; done
        [ "$id" = failed ] && echo "always|failed|/failed" || echo "always||/stopped" ;;
    start) echo "$2" >> "$STARTED" ;;
esac
"""


class RestartFailedTests(unittest.TestCase):
    def run_script(self, fail_ps="0"):
        with tempfile.TemporaryDirectory() as directory:
            stub = Path(directory) / "docker"
            stub.write_text(STUB, newline="\n")
            stub.chmod(0o755)
            started = Path(directory) / "started"
            env = {**os.environ, "PATH": directory + os.pathsep + os.environ["PATH"],
                   "STARTED": started.as_posix(), "FAIL_PS": fail_ps}
            result = subprocess.run(["sh", str(SCRIPT)], env=env, capture_output=True)
            return result.returncode, started.read_text().split() if started.exists() else []

    def test_starts_only_what_docker_failed_to_start(self):
        self.assertEqual(self.run_script(), (0, ["failed"]))

    def test_a_failing_docker_ps_fails_the_script(self):
        code, started = self.run_script(fail_ps="1")
        self.assertNotEqual(code, 0)
        self.assertEqual(started, [])


if __name__ == "__main__":
    unittest.main()
