from __future__ import annotations

import ast
import subprocess
import tomllib
import unittest

from scripts.run_affected_backend_tests import (
    BACKEND_ROOT,
    BACKEND_SUITE_TESTS,
    NOT_TEST_FILES,
    P1_CRITICAL,
    SIMULATOR_LIGHT,
    TEST_FILE_NAMES,
    all_test_files,
    commands_for_plan,
)

# Run by hand against a running backend and telemetry, not a test of this code.
RUN_BY_HAND = {"core/sit_orchestrator.py"}


def has_tests(path) -> bool:
    for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)) and node.name.startswith("test_"):
            return True
    return False


class AffectedBackendRunnerTests(unittest.TestCase):
    def test_full_runs_every_file_with_tests(self):
        """A test file that no command names would be green without running."""
        tracked = subprocess.run(
            ["git", "ls-files", "*.py"], cwd=BACKEND_ROOT, capture_output=True, text=True, check=True
        ).stdout.split()
        with_tests = {path for path in tracked if has_tests(BACKEND_ROOT / path)}
        self.assertGreater(len(with_tests), 90)
        named = {
            part
            for command in commands_for_plan({"backend": {"mode": "full"}})
            if "-m" not in command or "simulator_light" not in command
            for part in command
        }
        self.assertEqual(with_tests - named, RUN_BY_HAND, "name the file test_*.py, *_tests.py or tests.py")

    def test_every_file_named_like_a_test_has_tests(self):
        self.assertEqual([path for path in all_test_files() if not has_tests(BACKEND_ROOT / path)], [])

    def test_files_left_out_by_name_have_no_tests(self):
        for path in NOT_TEST_FILES:
            self.assertFalse(has_tests(BACKEND_ROOT / path), path)

    def test_runner_looks_for_the_same_names_as_pytest(self):
        settings = tomllib.loads((BACKEND_ROOT / "pyproject.toml").read_text(encoding="utf-8"))
        self.assertEqual(
            sorted(settings["tool"]["pytest"]["ini_options"]["python_files"]), sorted(TEST_FILE_NAMES)
        )

    def test_lists_for_narrower_runs_name_existing_files(self):
        listed = {*SIMULATOR_LIGHT, *P1_CRITICAL, *(p for s in BACKEND_SUITE_TESTS.values() for p in s)}
        self.assertEqual(listed - set(all_test_files()), set())

    def test_full_preserves_current_three_blocking_groups(self):
        commands = commands_for_plan({"backend": {"mode": "full"}})
        self.assertEqual(len(commands), 3)
        self.assertTrue(any("simulator_light" in command for command in commands))
        self.assertTrue(any("test_rls.py" in command for command in commands))
        self.assertTrue(any("activities/test_tenant_moderator_scope.py" in command for command in commands))
        self.assertTrue(any("core/test_log_redaction.py" in command for command in commands))
        self.assertTrue(
            any("events/tests.py" in command for command in commands),
            "full backend mode must exercise PluginRegistry compatibility",
        )

    def test_skip_has_no_commands(self):
        self.assertEqual(commands_for_plan({"backend": {"mode": "skip"}}), [])

    def test_domain_gpx_runs_only_gpx_suite(self):
        commands = commands_for_plan(
            {
                "backend": {
                    "mode": "domain",
                    "directTests": [],
                    "mandatorySuites": ["gpx_data"],
                }
            }
        )
        self.assertEqual(len(commands), 1)
        self.assertIn("activities/test_gpx_export.py", commands[0])
        self.assertNotIn("activities/test_simulator_authority.py", commands[0])

    def test_tenant_domain_can_require_real_rls_plus_domain_tests(self):
        commands = commands_for_plan(
            {
                "backend": {
                    "mode": "domain",
                    "directTests": [],
                    "mandatorySuites": ["tenant_security", "rls"],
                }
            }
        )
        self.assertEqual(len(commands), 2)
        self.assertTrue(any("test_rls.py" in command for command in commands))
        self.assertTrue(any("clubs/test_p3_tenant_scope.py" in command for command in commands))

    def test_unknown_suite_fails_safe_to_full(self):
        commands = commands_for_plan(
            {
                "backend": {
                    "mode": "domain",
                    "directTests": [],
                    "mandatorySuites": ["future_unknown_suite"],
                }
            }
        )
        self.assertEqual(len(commands), 3)


if __name__ == "__main__":
    unittest.main()
