"""Contract of the emulator proof: when it may run, what it may publish, and its helpers."""

import re
import subprocess
import tempfile
import unittest
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
from unittest.mock import patch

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

    def test_field_and_holds(self):
        self.assertIsNone(ride.field("", "a"))
        self.assertIsNone(ride.field(self.XML, "absent"))
        self.assertTrue(ride.holds(ride.field(self.XML, "start-ride-primary"), "Start"))
        self.assertFalse(ride.holds(ride.field(self.XML, "start-ride-primary"), "Other"))
        self.assertTrue(ride.holds({"password": "true", "text": "\u2022\u2022\u2022"}, "abc"))
        self.assertFalse(ride.holds({"password": "true", "text": ""}, "abc"))
        self.assertFalse(ride.holds(None, ""))

    def test_redact(self):
        text = ride.redact("Bearer abc.def eyJa.eyJb.c_d {'password': 'x1'} pw=s3cret", "s3cret")
        for hidden in ("abc.def", "eyJa", "x1", "s3cret"):
            self.assertNotIn(hidden, text)

    def test_latest_ride(self):
        output = "header\n-> LATEST: 7 | BIKE | s | e | 412.5 | t | 88 | 88 | 0\n"
        self.assertEqual(ride.latest_ride(output), {"distance_m": 412.5, "points": 88})
        with self.assertRaises(ride.Failed):
            ride.latest_ride("header only")


class TypingTests(unittest.TestCase):
    SECRET = "Secret123Value"

    def typed(self, **node):
        """What `type` sent to the phone for a field with these attributes, and its error."""
        attrs = {"resource-id": "f", "bounds": "[0,0][10,10]", "text": "", **node}
        xml = "<h><node {} /></h>".format(" ".join(f'{k}="{v}"' for k, v in attrs.items()))
        sent = []
        with tempfile.TemporaryDirectory() as out:
            app = ride.App(Path(out))
            with (
                patch.object(app, "dump", return_value=xml),
                patch.object(ride, "adb", side_effect=lambda *a, **k: sent.append(a) or ""),
                patch.object(ride.time, "sleep"),
                self.assertRaises(ride.Failed) as failed,
            ):
                app.type("f", self.SECRET, secret=True)
        return [a for a in sent if a[:3] == ("shell", "input", "text")], str(failed.exception)

    def test_a_secret_goes_only_into_a_focused_masked_field(self):
        for node in ({"focused": "false", "password": "true"}, {"focused": "true"}):
            self.assertEqual(self.typed(**node)[0], [], node)

    def test_text_that_did_not_arrive_fails_without_the_secret(self):
        sent, message = self.typed(focused="true", password="true")
        self.assertEqual(len(sent), 5)
        self.assertNotIn(self.SECRET, message)

    def test_a_timeout_does_not_carry_the_command(self):
        def hang(*args, **_):
            if args[:3] == ("shell", "input", "text"):
                raise subprocess.TimeoutExpired(["adb", *args], 60)
            return ""

        node = {"focused": "true", "password": "true"}
        with (
            patch.object(ride, "field", return_value=node),
            patch.object(ride, "adb", side_effect=hang),
            patch.object(ride.time, "sleep"),
            patch.object(ride.App, "tap"),
            patch.object(ride.App, "dump", return_value=""),
            self.assertRaises(ride.Failed) as failed,
        ):
            ride.App(HERE).type("f", self.SECRET, secret=True)
        self.assertNotIn(self.SECRET, str(failed.exception))
        self.assertTrue(failed.exception.__suppress_context__)


class BusyEmulatorTests(unittest.TestCase):
    ANR = '<h><node resource-id="android:id/aerr_wait" bounds="[0,0][10,10]" /></h>'
    APP = '<h><node resource-id="auth-email" bounds="[0,0][10,10]" /></h>'

    def test_every_look_at_the_screen_answers_a_not_responding_dialog(self):
        sent = []
        with (
            patch.object(ride.App, "_dump", side_effect=[self.ANR, self.APP]),
            patch.object(ride, "adb", side_effect=lambda *a, **k: sent.append(a) or ""),
            patch.object(ride.time, "sleep"),
        ):
            self.assertEqual(ride.App(HERE).dump(), self.APP)
        self.assertEqual(sent, [("shell", "input", "tap", "5", "5")])

    def test_settle_waits_for_a_low_load_that_lasts(self):
        loads = ["9.1", "3.0", "8.0", "3.0", "2.0", "1.0"]
        with (
            patch.object(ride.App, "dump", return_value=""),
            patch.object(ride, "adb", side_effect=lambda *a, **k: loads.pop(0) + " 0 0"),
            patch.object(ride.time, "sleep"),
        ):
            ride.App(HERE).settle()
        self.assertEqual(loads, [])


if __name__ == "__main__":
    unittest.main()
