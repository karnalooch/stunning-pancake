"""Contract for the manual-only driving APK workflow (ADAM TEST ONLY)."""

from __future__ import annotations

import os
import re
import shutil
import subprocess
import tempfile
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
    def test_open_source_notices_are_written_before_the_build(self):
        notices = step_index("Open source notices")
        self.assertLess(step_index("Frozen workspace install"), notices)
        self.assertLess(notices, step_index("Compile Android release APK"))
        run = doc()["jobs"]["driving-apk"]["steps"][notices]["run"]
        self.assertEqual(run.strip(), "node scripts/compliance/generate-app-licences.mjs")

    def test_the_native_libraries_are_checked_before_the_apk_is_compiled(self):
        check = step_index("Native libraries of the release are all in the open source notices")
        self.assertLess(step_index("Clean Android prebuild"), check)
        self.assertLess(check, step_index("Compile Android release APK"))
        run = doc()["jobs"]["driving-apk"]["steps"][check]["run"]
        self.assertIn(":app:licenseeAndroidRelease", run)
        self.assertIn("check-native-licences.mjs", run)

    def test_runs_only_on_manual_dispatch(self):
        self.assertEqual(set(doc()["on"]), {"workflow_dispatch"})
        self.assertNotIn("workflow_call", doc()["on"])

    def test_only_revision_guard_endpoints_come_only_from_secrets(self):
        trigger = doc()["on"]["workflow_dispatch"]
        self.assertEqual(set(trigger["inputs"]), {"expected_sha"})
        raw = text()
        # One use of one input in the whole file, as data of the step that compares it.
        self.assertEqual(re.findall(r"\binputs\b\s*[.\[][\w'\]-]*", raw), ["inputs.expected_sha"])
        step = doc()["jobs"]["driving-apk"]["steps"][step_index("Assert exact source checkout")]
        self.assertEqual(step["env"], {"APPROVED_SHA": "${{ inputs.expected_sha }}"})
        self.assertNotIn("${{", step["run"])
        self.assertNotIn("INPUT_API_URL", raw)
        for secret in (
            "DRIVING_APK_API_URL",
            "DRIVING_APK_TELEMETRY_URL",
            "DRIVING_APK_ENCRYPTION_CERT",
        ):
            self.assertIn(f"secrets.{secret}", raw)

    def test_missing_transport_certificate_fails_the_run_before_any_build(self):
        steps = doc()["jobs"]["driving-apk"]["steps"]
        cert = step_index("Validate the public transport certificate")
        self.assertLess(cert, step_index("Frozen workspace install"))
        run = steps[cert]["run"]
        self.assertIn("exit 1", run)
        self.assertIn("PRIVATE KEY", run)
        self.assertIn("-ge 3072", run)

    def test_apk_is_only_ever_uploaded_encrypted(self):
        raw = text()
        self.assertIn("openssl cms -encrypt -binary -aes-256-cbc -outform DER", raw)
        upload = doc()["jobs"]["driving-apk"]["steps"][-1]
        paths = upload["with"]["path"]
        self.assertIn("*.apk.cms", paths)
        self.assertNotRegex(paths.replace("*.apk.cms", ""), r"\.apk")
        self.assertIn("find artifacts -type f -iname '*.apk'", raw)
        # The plain APK path is only ever an input of the encrypt step / hashing.
        self.assertNotRegex(raw, r"cp\s+\"?\$APK\"?\s+\"?\$OUT")
        self.assertLess(raw.index("openssl cms -encrypt"), raw.index("upload-artifact"))

    def test_final_signing_key_never_reaches_github(self):
        raw = text()
        for forbidden in (
            "signing-key",
            "apksigner sign",
            "keystore.jks",
            "STORE_PASSWORD",
            "release.keystore",
        ):
            self.assertNotIn(forbidden, raw)
        self.assertIn("scripts/driving_apk_local.py", raw)

    def test_built_apk_is_checked_for_endpoint_roles_and_merged_manifest(self):
        raw = text()
        self.assertIn("scripts/driving_apk_bundle.py", raw)
        self.assertIn("hermes-compiler", raw)
        self.assertIn("driving_apk_verify.py apk-manifest", raw)
        self.assertIn('driving_apk_verify.py apk-patches "$APK"', raw)
        self.assertLess(raw.index("apk-patches"), raw.index("openssl cms -encrypt"))
        self.assertLess(
            raw.index("python scripts/driving_apk_bundle.py"), raw.index("openssl cms -encrypt")
        )
        self.assertLess(
            raw.index("assembleRelease --no-daemon"),
            raw.index("python scripts/driving_apk_bundle.py"),
        )

    def test_endpoint_validation_precedes_every_install_and_build_step(self):
        validate = step_index("Validate endpoint secrets before any build")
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

    def test_every_apk_gets_the_growing_number_of_its_run(self):
        job = doc()["jobs"]["driving-apk"]
        self.assertEqual(job["env"]["MOBILE_BUILD_NUMBER"], "${{ github.run_number }}")
        self.assertEqual(job["env"]["MOBILE_SOURCE_SHA"], "${{ github.sha }}")
        for step in job["steps"]:  # nothing on the way may change it
            self.assertNotIn("MOBILE_BUILD_NUMBER", step.get("env", {}))
            self.assertNotRegex(step.get("run", ""), r"MOBILE_BUILD_NUMBER=")
        # GitHub counts the runs of a workflow by its file; a new name would start from 1.
        self.assertEqual(WORKFLOW.name, "driving-apk.yml")
        encrypt = step_run("Encrypt the APK")
        self.assertIn('"versionCode": int(os.environ["MOBILE_BUILD_NUMBER"])', encrypt)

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

    def test_signing_identity_is_read_by_tested_parsers_not_inline_sed(self):
        raw = text()
        self.assertEqual(raw.count("driving_apk_verify.py keytool-signer"), 1)
        self.assertEqual(raw.count("driving_apk_verify.py apksigner-signer"), 1)
        self.assertNotIn("sed -n 's/^ *SHA256", raw)  # B1: keytool indents with a TAB
        self.assertNotIn("Signer #1 certificate", raw)  # B2: parsed by driving_apk_verify.py
        self.assertLess(raw.index("keytool -list"), raw.index("assembleRelease --no-daemon"))
        self.assertLess(
            raw.index("driving_apk_verify.py keytool-signer"),
            raw.index("assembleRelease --no-daemon"),
        )
        self.assertLess(
            raw.index("assembleRelease --no-daemon"),
            raw.index("driving_apk_verify.py apksigner-signer"),
        )

    def test_build_tools_are_pinned_and_checked_before_any_expensive_step(self):
        raw = text()
        self.assertNotIn("sort -V | tail", raw)  # never "newest build-tools"
        pin = step_index("Require the pinned Android build-tools 36.0.0")
        self.assertLess(pin, step_index("Frozen workspace install"))
        self.assertLess(pin, step_index("Compile Android release APK"))
        self.assertIn(
            "driving_apk_verify.py build-tools", doc()["jobs"]["driving-apk"]["steps"][pin]["run"]
        )
        self.assertIn('BT="$ANDROID_BUILD_TOOLS"', raw)

    def test_runs_only_from_main_and_checks_client_wiring_early(self):
        first = step_index("Require the main branch")
        self.assertLess(first, step_index("Validate endpoint secrets"))
        self.assertIn("refs/heads/main", doc()["jobs"]["driving-apk"]["steps"][first]["run"])
        self.assertLess(
            step_index("every client reads its endpoint"), step_index("Frozen workspace install")
        )

    def test_artifact_is_exact_sha_short_lived_checksummed_and_clearly_named(self):
        raw = text()
        self.assertIn("ref: ${{ github.sha }}", raw)
        self.assertIn("Assert exact source checkout", raw)
        self.assertIn("sha256sum", raw)
        self.assertIn("SHA256SUMS", raw)
        self.assertIn("ADAM-TEST-ONLY", raw)
        self.assertIn("retention-days: 3", raw)
        self.assertIn("if-no-files-found: error", raw)
        self.assertIn("name: 4velo-ADAM-TEST-ONLY-ENCRYPTED-${{ github.sha }}", raw)
        upload = doc()["jobs"]["driving-apk"]["steps"][-1]
        self.assertTrue(upload["uses"].startswith("actions/upload-artifact@"))

    def test_actions_are_pinned_and_permissions_are_read_only(self):
        self.assertEqual(doc()["permissions"], {"contents": "read"})
        for uses in re.findall(r"uses: (\S+)", text()):
            self.assertRegex(uses, r"@[0-9a-f]{40}$")

    def test_secret_host_forms_are_masked_by_the_workflow_before_validation(self):
        steps = doc()["jobs"]["driving-apk"]["steps"]
        mask = step_index("Mask host forms of the endpoint secrets")
        self.assertLess(mask, step_index("Validate endpoint secrets before any build"))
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


def step_run(name_fragment: str) -> str:
    return doc()["jobs"]["driving-apk"]["steps"][step_index(name_fragment)]["run"]


def find_bash() -> str | None:
    """A POSIX bash (not the WSL launcher in System32 that Windows puts on PATH)."""
    found = shutil.which("bash")
    if found and "system32" not in found.lower():
        return found
    for candidate in (
        r"C:\Program Files\Git\bin\bash.exe",
        r"C:\Program Files\Git\usr\bin\bash.exe",
    ):
        if Path(candidate).is_file():
            return candidate
    return None


BASH = find_bash()


@unittest.skipUnless(BASH, "bash not available")
class LiteralShellStepTests(unittest.TestCase):
    """Run the workflow's own mask + validate steps, not a copy of them (B3)."""

    SCRIPTS = Path(__file__).resolve().parent

    def run_steps(self, api: str, tel: str):
        with tempfile.TemporaryDirectory() as tmp:
            env_file = Path(tmp) / "github_env"
            env_file.write_text("")
            env = {
                **os.environ,
                "ENDPOINT_API_ORIGIN": api,
                "ENDPOINT_TELEMETRY_ORIGIN": tel,
                "GITHUB_ENV": str(env_file),
                "PYTHONDONTWRITEBYTECODE": "1",
            }
            mask = subprocess.run(
                [BASH, "-c", step_run("Mask host forms")],
                capture_output=True, text=True, env=env, cwd=ROOT,
            )  # fmt: skip
            validate = subprocess.run(
                [BASH, "-c", step_run("Validate endpoint secrets")],
                capture_output=True, text=True, env=env, cwd=ROOT,
            )  # fmt: skip
            written = env_file.read_text()
        masks = {
            line.split("::add-mask::", 1)[1]
            for line in mask.stdout.splitlines()
            if "::add-mask::" in line
        }
        return mask, validate, masks, written

    def test_written_values_are_always_among_the_masked_values(self):
        api, tel = "https://box.tail12.ts.net", "https://box.tail12.ts.net:8443"
        mask, validate, masks, written = self.run_steps(api, tel)
        self.assertEqual(mask.returncode, 0)
        self.assertEqual(validate.returncode, 0, validate.stderr)
        values = dict(line.split("=", 1) for line in written.splitlines())
        self.assertEqual(values["EXPO_PUBLIC_API_URL"], api)
        self.assertEqual(values["EXPO_PUBLIC_TELEMETRY_URL"], tel)
        for value in values.values():
            self.assertIn(value, masks)
        for host in ("box.tail12.ts.net", "box.tail12.ts.net:8443"):
            self.assertIn(host, masks)
        self.assertNotIn("box.tail12", validate.stdout + validate.stderr)

    def test_trailing_dot_secret_is_rejected_and_nothing_is_written(self):
        for api in ("https://box.tail12.ts.net.", "https://box.tail12.ts.net.:8443"):
            mask, validate, masks, written = self.run_steps(api, "https://t.tail12.ts.net:8443")
            self.assertNotEqual(validate.returncode, 0)
            self.assertEqual(written, "")
            self.assertNotIn("tail12", validate.stdout + validate.stderr)
            self.assertIn("box.tail12.ts.net", masks)  # the dotted form is still masked

    def test_only_the_approved_revision_is_built(self):
        head = subprocess.run(
            ["git", "rev-parse", "HEAD"], capture_output=True, text=True, cwd=ROOT, check=True
        ).stdout.strip()
        for approved, source, passes in (
            ("", head, True),  # A run started by hand on GitHub approves nothing.
            (head, head, True),
            ("0" * 40, head, False),
            (head[:12], head, False),
            ("0" * 40, "0" * 40, False),  # Approved, but not what was checked out.
        ):
            env = {**os.environ, "APPROVED_SHA": approved, "SOURCE_SHA": source}
            result = subprocess.run(
                [BASH, "-c", step_run("Assert exact source checkout")],
                capture_output=True, text=True, env=env, cwd=ROOT,
            )  # fmt: skip
            self.assertEqual(result.returncode == 0, passes, (approved[:8], source[:8]))

    def run_build_tools_step(self, versions: tuple[str, ...]):
        with tempfile.TemporaryDirectory() as tmp:
            home = Path(tmp) / "sdk"
            for version in versions:
                directory = home / "build-tools" / version
                directory.mkdir(parents=True)
                for name in ("apksigner", "aapt2", "zipalign"):
                    (directory / name).write_text("")
            env_file = Path(tmp) / "github_env"
            env_file.write_text("")
            env = {**os.environ, "ANDROID_HOME": str(home), "GITHUB_ENV": str(env_file)}
            result = subprocess.run(
                [BASH, "-c", step_run("Require the pinned Android build-tools")],
                capture_output=True, text=True, env=env, cwd=ROOT,
            )  # fmt: skip
            return result, env_file.read_text()

    def test_missing_pinned_build_tools_fail_the_literal_step(self):
        result, written = self.run_build_tools_step(("37.0.0", "35.0.0"))  # newer is not enough
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(written, "")
        result, written = self.run_build_tools_step(("37.0.0", "36.0.0"))
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("ANDROID_BUILD_TOOLS=", written)
        self.assertIn("36.0.0", written)
        self.assertNotIn("37.0.0", written)


if __name__ == "__main__":
    unittest.main()
