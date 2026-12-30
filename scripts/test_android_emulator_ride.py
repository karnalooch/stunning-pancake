"""Contract of the emulator proof: when it may run, what it may publish, and its helpers."""

import re
import unittest
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path

HERE = Path(__file__).resolve().parent
WORKFLOW = (HERE.parent / ".github" / "workflows" / "android-emulator-ride.yml").read_text(
    encoding="utf-8"
)
SPEC = spec_from_file_location("android_emulator_ride", HERE / "android_emulator_ride.py")
ride = module_from_spec(SPEC)
SPEC.loader.exec_module(ride)


def block(start: str, end: str) -> str:
    return WORKFLOW[WORKFLOW.index(start) : WORKFLOW.index(end)]


class TriggerTests(unittest.TestCase):
    def test_runs_by_hand_or_for_changes_of_the_proof_itself_only(self):
        triggers = block("\non:\n", "\npermissions:")
        self.assertEqual(
            re.findall(r"(?m)^  (\w+):", triggers), ["workflow_dispatch", "pull_request"]
        )
        # RUN: each file of the proof. DEFER: every other path, as nothing else is listed.
        self.assertEqual(
            re.findall(r'(?m)^      - "([^"]+)"', triggers),
            [
                ".github/workflows/android-emulator-ride.yml",
                "scripts/android_emulator_ride.py",
                "scripts/test_android_emulator_ride.py",
            ],
        )


class PublicRepositoryTests(unittest.TestCase):
    def test_no_secrets_and_read_only(self):
        self.assertNotIn("secrets.", WORKFLOW)
        self.assertNotIn("pull_request_target", WORKFLOW)
        self.assertIn("permissions:\n  contents: read\n", WORKFLOW)
        self.assertIn("persist-credentials: false", WORKFLOW)

    def test_only_screenshots_and_the_report_are_published(self):
        self.assertEqual(WORKFLOW.count("actions/upload-artifact@"), 1)
        published = block("          path: |", "          if-no-files-found:")
        self.assertEqual(
            published.split("\n")[1:-1],
            [
                "            artifacts/emulator-ride/*.png",
                "            artifacts/emulator-ride/report.md",
            ],
        )

    def test_actions_are_pinned(self):
        for used in re.findall(r"uses: (\S+)", WORKFLOW):
            self.assertRegex(used, r"@[0-9a-f]{40}$")


class HelperTests(unittest.TestCase):
    XML = (
        '<hierarchy><node resource-id="a" text="" content-desc="" bounds="[0,0][0,0]" />'
        '<node resource-id="start-ride-primary" text="Start" content-desc="" '
        'bounds="[100,200][300,400]" /></hierarchy>'
    )

    def test_find_node(self):
        self.assertEqual(ride.find_node(self.XML, testid="start-ride-primary"), (200, 300))
        self.assertEqual(ride.find_node(self.XML, text="Start"), (200, 300))
        self.assertIsNone(ride.find_node(self.XML, testid="a"))
        self.assertIsNone(ride.find_node(self.XML, testid="absent"))
        self.assertIsNone(ride.find_node("", testid="a"))

    def test_field_length(self):
        self.assertEqual(ride.field_length(self.XML, "start-ride-primary"), 5)
        self.assertEqual(ride.field_length(self.XML, "absent"), 0)
        self.assertEqual(ride.field_length("", "a"), 0)

    def test_redact(self):
        text = ride.redact("Bearer abc.def eyJa.eyJb.c_d {'password': 'x1'} pw=s3cret", "s3cret")
        for hidden in ("abc.def", "eyJa", "x1", "s3cret"):
            self.assertNotIn(hidden, text)

    def test_latest_ride(self):
        output = "header\n-> LATEST: 7 | BIKE | s | e | 412.5 | t | 88 | 88 | 0\n"
        self.assertEqual(ride.latest_ride(output), {"distance_m": 412.5, "points": 88})
        with self.assertRaises(ride.Failed):
            ride.latest_ride("header only")


if __name__ == "__main__":
    unittest.main()
