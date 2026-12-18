"""Contract for the manual-only driving APK workflow (ADAM TEST ONLY)."""

from __future__ import annotations

import re
import unittest
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
WORKFLOW = ROOT / ".github" / "workflows" / "driving-apk.yml"
APP_CONFIG = ROOT / "mobile" / "app.config.js"
EAS = ROOT / "mobile" / "eas.json"


def text() -> str:
    return WORKFLOW.read_text(encoding="utf-8")


def doc() -> dict:
    loaded = yaml.safe_load(text())
    # PyYAML parses the bare key `on` as boolean True.
    loaded["on"] = loaded.pop(True, loaded.get("on"))
    return loaded


def step_index(name_fragment: str) -> int:
    steps = doc()["jobs"]["driving-apk"]["steps"]
    for index, step in enumerate(steps):
        if name_fragment in step.get("name", ""):
            return index
    raise AssertionError(f"missing step {name_fragment!r}")


class DrivingApkWorkflowTests(unittest.TestCase):
    def test_runs_only_on_manual_dispatch(self):
        self.assertEqual(set(doc()["on"]), {"workflow_dispatch"})
        self.assertNotIn("workflow_call", doc()["on"])

    def test_inputs_are_endpoints_only_and_not_required_so_secrets_can_be_used(self):
        inputs = doc()["on"]["workflow_dispatch"]["inputs"]
        self.assertEqual(set(inputs), {"api_url", "telemetry_url"})
        self.assertIn("secrets.DRIVING_APK_API_URL", text())
        self.assertIn("secrets.DRIVING_APK_TELEMETRY_URL", text())

    def test_endpoint_validation_precedes_every_install_and_build_step(self):
        validate = step_index("Validate endpoints before any build")
        for fragment in (
            "setup-node",
            "Frozen workspace install",
            "Clean Android prebuild",
            "Compile Android release APK",
        ):
            steps = doc()["jobs"]["driving-apk"]["steps"]
            idx = next(
                i
                for i, s in enumerate(steps)
                if fragment in s.get("name", "") or fragment in s.get("uses", "")
            )
            self.assertLess(validate, idx, fragment)
        self.assertIn("scripts/driving_apk_inputs.py", text())

    def test_release_flags_are_hardened(self):
        env = doc()["jobs"]["driving-apk"]["env"]
        self.assertEqual(env["EAS_BUILD_PROFILE"], "production")
        self.assertEqual(env["EXPO_PUBLIC_TELEMETRY_WS_INGEST"], "false")
        self.assertEqual(env["EXPO_PUBLIC_ENABLE_FIREBASE"], "false")
        self.assertEqual(env["EXPO_PUBLIC_VISION_FIXTURES"], "false")
        self.assertEqual(env["MOBILE_RUNTIME_ACCEPTANCE"], "true")
        self.assertEqual(env["NODE_ENV"], "production")
        for key in env:
            self.assertFalse(key.startswith("EXPO_PUBLIC_E2E_"), key)
        self.assertNotIn("localhost", text().replace("non-local", ""))
        self.assertNotIn("pilot-local", doc()["jobs"]["driving-apk"]["env"].values())

    def test_production_guard_in_app_config_is_what_the_profile_relies_on(self):
        config = APP_CONFIG.read_text(encoding="utf-8")
        self.assertIn("process.env.EAS_BUILD_PROFILE !== 'production'", config)
        self.assertIn("requires an HTTPS non-local", config)
        self.assertIn("process.env.EAS_BUILD_PROFILE === 'pilot-local'", config)

    def test_existing_variants_are_unchanged_by_this_workflow(self):
        eas = EAS.read_text(encoding="utf-8")
        self.assertIn('"pilot-local"', eas)
        self.assertIn('"EXPO_PUBLIC_API_URL": "http://localhost:8000"', eas)

    def test_no_endpoint_or_secret_values_are_committed_or_echoed(self):
        raw = text()
        self.assertNotRegex(raw, r"https://(?!host\.tailnet\.)[a-z0-9-]+\.[a-z0-9.-]+\.ts\.net")
        self.assertNotIn('echo "$EXPO_PUBLIC_API_URL', raw)
        self.assertNotIn("echo $EXPO_PUBLIC_API_URL", raw)
        self.assertNotIn("EXPO_PUBLIC_API_URL: ${{", raw)

    def test_signing_identity_is_verified_before_and_after_the_build(self):
        raw = text()
        self.assertEqual(raw.count("driving_apk_verify.py signer"), 2)
        self.assertIn("apksigner", raw)
        self.assertLess(raw.index("keytool -list"), raw.index("assembleRelease --no-daemon"))
        self.assertLess(raw.index("assembleRelease --no-daemon"), raw.index("apksigner"))

    def test_artifact_is_exact_sha_short_lived_checksummed_and_clearly_named(self):
        raw = text()
        self.assertIn("ref: ${{ github.sha }}", raw)
        self.assertIn("Assert exact source checkout", raw)
        self.assertIn("sha256sum", raw)
        self.assertIn("SHA256SUMS", raw)
        self.assertIn("ADAM-TEST-ONLY", raw)
        self.assertIn("retention-days: 3", raw)
        self.assertIn("if-no-files-found: error", raw)
        self.assertIn("name: 4velo-ADAM-TEST-ONLY-${{ github.sha }}", raw)
        upload = doc()["jobs"]["driving-apk"]["steps"][-1]
        self.assertTrue(upload["uses"].startswith("actions/upload-artifact@"))

    def test_actions_are_pinned_and_permissions_are_read_only(self):
        self.assertEqual(doc()["permissions"], {"contents": "read"})
        for uses in re.findall(r"uses: (\S+)", text()):
            self.assertRegex(uses, r"@[0-9a-f]{40}$")

    def test_secret_host_forms_are_masked_by_the_workflow_before_validation(self):
        steps = doc()["jobs"]["driving-apk"]["steps"]
        mask = step_index("Mask host forms of the endpoint secrets")
        self.assertLess(mask, step_index("Validate endpoints before any build"))
        self.assertIn("::add-mask::", steps[mask]["run"])

    def test_python_validator_never_writes_endpoint_values_to_logs(self):
        source = (ROOT / "scripts" / "driving_apk_inputs.py").read_text(encoding="utf-8")
        self.assertNotIn("add-mask", source)
        for line in source.splitlines():
            if "print(" in line:
                self.assertNotRegex(line, r"\b(api|telemetry|value|raw|host|secret)\b")

    def test_no_eas_cloud_build(self):
        raw = text()
        self.assertNotIn("eas build", raw)
        self.assertNotIn("expo-github-action", raw)
        self.assertNotIn("EXPO_TOKEN", raw)


if __name__ == "__main__":
    unittest.main()
