"""Contract of the manual workflow that makes a fix of the mobile app."""

from __future__ import annotations

import re
import sys
import unittest
from pathlib import Path

import yaml

sys.path.insert(0, str(Path(__file__).resolve().parent))
from mobile_update_package import IDENTITY

WORKFLOWS = Path(__file__).resolve().parents[1] / ".github" / "workflows"
TEXT = (WORKFLOWS / "mobile-update.yml").read_text(encoding="utf-8")


def load(name: str) -> dict:
    return yaml.load((WORKFLOWS / name).read_text(encoding="utf-8"), Loader=yaml.BaseLoader)


FIX, APK = load("mobile-update.yml"), load("driving-apk.yml")
JOB, APK_JOB = FIX["jobs"]["mobile-update"], APK["jobs"]["driving-apk"]


def position(text: str) -> int:
    found = [n for n, step in enumerate(JOB["steps"]) if text in step.get("run", "")]
    if len(found) != 1:
        raise AssertionError(f"{text!r} is in {len(found)} steps")
    return found[0]


class MobileUpdateWorkflowTests(unittest.TestCase):
    def test_runs_only_by_hand_and_only_from_main(self):
        self.assertEqual(set(FIX["on"]), {"workflow_dispatch"})
        self.assertEqual(set(FIX["on"]["workflow_dispatch"]["inputs"]), {"number", "expected_sha"})
        self.assertLess(position('"$GITHUB_REF" != "refs/heads/main"'), position("make --export"))

    def test_can_only_read(self):
        self.assertEqual(FIX["permissions"], {"contents": "read", "actions": "read"})
        self.assertNotIn("permissions", JOB)

    def test_settings_are_the_ones_of_the_apk(self):
        def settings(job: dict) -> dict:
            return {name: value for name, value in job["env"].items() if name not in IDENTITY}

        self.assertEqual(settings(JOB), settings(APK_JOB))
        # The number of an APK would make the fix pass for that APK.
        self.assertNotIn("MOBILE_BUILD_NUMBER", TEXT)

    def test_steps_shared_with_the_apk_are_the_same(self):
        apk = {step["name"]: step for step in APK_JOB["steps"] if "name" in step}
        mine = {step["name"]: step for step in JOB["steps"] if "name" in step}
        for name in (
            "Assert exact source checkout",
            "Install pinned PyYAML (workflow contract test)",
            "Check that every client reads its endpoint from the shared module",
            "Mask host forms of the endpoint secrets (GitHub masks the exact secret itself)",
            "Validate endpoint secrets before any build (https, DNS name, unambiguous, non-local)",
            "Validate the public transport certificate (secret DRIVING_APK_ENCRYPTION_CERT)",
            "Activate canonical pnpm",
            "Frozen workspace install",
        ):
            with self.subTest(name):
                self.assertEqual(mine[name], apk[name])

    def test_actions_are_pinned_as_in_the_apk(self):
        apk = {step["uses"] for step in APK_JOB["steps"] if "uses" in step}
        for step in JOB["steps"]:
            if "uses" in step:
                self.assertIn(step["uses"], apk)

    def test_compares_before_it_builds(self):
        self.assertLess(position("mobile_update_package.py check"), position("pnpm install"))
        self.assertLess(position("expo export"), position("mobile_update_package.py make"))
        self.assertLess(position("mobile_update_package.py make"), position("openssl cms"))
        # Everything else needs all commits, also of the earlier APKs.
        self.assertEqual(JOB["steps"][0]["with"]["fetch-depth"], "0")

    def test_input_never_becomes_a_part_of_a_script(self):
        for step in JOB["steps"]:
            self.assertNotIn("${{", step.get("run", ""))

    def test_no_step_may_fail_unnoticed(self):
        self.assertNotIn("continue-on-error", TEXT)
        self.assertNotRegex(TEXT, r"\|\|\s*(true|:)")
        self.assertNotIn("if", JOB)
        self.assertFalse(any("if" in step for step in JOB["steps"]))

    def test_does_not_build_an_apk(self):
        self.assertIsNone(re.search(r"gradlew|expo prebuild|setup-java", TEXT))

    def test_only_the_encrypted_package_leaves(self):
        uploads = [step for step in JOB["steps"] if "upload-artifact" in step.get("uses", "")]
        self.assertEqual(uploads, [JOB["steps"][-1]])
        self.assertEqual(
            uploads[0]["with"]["path"].split(),
            ["artifacts/mobile-update/*.zip.cms", "artifacts/mobile-update/SHA256SUMS",
             "artifacts/mobile-update/manifest.json"],
        )
        run = JOB["steps"][position("openssl cms")]["run"]
        self.assertIn("openssl cms -encrypt -binary -aes-256-cbc -outform DER", run)

    def test_summary_gives_what_the_signing_tool_asks_for(self):
        run = JOB["steps"][position("openssl cms")]["run"]
        for field in ("plainPackageSha256", "encryptedFileSha256", "sourceSha", "workflowRunId", "versionName"):
            self.assertIn(field, run)
        summary = run[run.index("### Fix of") :]
        self.assertIn("$SOURCE_SHA\\`", summary)
        self.assertIn("$PACKAGE_SHA256\\`", summary)

    def test_no_signing_key_on_github(self):
        secrets = set(re.findall(r"secrets\.(\w+)", TEXT))
        self.assertEqual(
            secrets,
            {"DRIVING_APK_API_URL", "DRIVING_APK_TELEMETRY_URL", "DRIVING_APK_ENCRYPTION_CERT"},
        )


if __name__ == "__main__":
    unittest.main()
