from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

import yaml

from scripts.mobile_native_fingerprint import (
    NATIVE_PATHS,
    Lockfile,
    changed_inputs,
    installed_problems,
    native_fingerprint,
    native_inputs,
)
from scripts.plan_affected_tests import is_mobile_native_affecting_path
from scripts.test_mobile_runtime_boundary import APP, LOCKFILE, PACKAGE, AppRepository

ROOT = Path(__file__).resolve().parents[1]

# The same number on every system. It changes only together with APP or the rules.
APP_FINGERPRINT = "ee09181431ebbe09f27f8001e4d2ead827c6393d79677968bcbfe0ee9d9f8811"


class FingerprintTests(unittest.TestCase):
    def repository(self, files: dict[str, str] | None = None) -> AppRepository:
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        return AppRepository(Path(directory.name), files)

    def test_is_the_same_on_every_system(self):
        repo = self.repository()
        self.assertEqual(native_fingerprint(repo.base, repo.root), APP_FINGERPRINT)

    def test_checkout_line_endings_and_file_order_do_not_matter(self):
        repo = self.repository({"version.json": APP["version.json"]})
        repo.git("config", "core.autocrlf", "true")
        for name, content in reversed(APP.items()):
            path = repo.root / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(content, encoding="utf-8", newline="\r\n")
            repo.git("-c", "core.autocrlf=true", "add", name)
        repo.git("commit", "-q", "-m", "CRLF checkout")
        self.assertEqual(native_fingerprint("HEAD", repo.root), APP_FINGERPRINT)

    def test_order_in_the_lockfile_does_not_matter(self):
        data = yaml.load(LOCKFILE, Loader=yaml.BaseLoader)
        for section in ("importers", "packages", "snapshots"):
            data[section] = dict(reversed(data[section].items()))
        self.assertEqual(
            Lockfile(yaml.safe_dump(data, sort_keys=False)).native_packages(),
            Lockfile(LOCKFILE).native_packages(),
        )

    def test_covers_everything_the_gate_noticed_before(self):
        cases = {
            "mobile/app.config.js": "changed\n",
            "mobile/plugins/a.js": "x\n",
            "mobile/modules/ride/android/A.kt": "class B\n",
            "mobile/android/a.gradle": "x\n",
            "mobile/ios/Podfile": "x\n",
            "mobile/package.json": PACKAGE.replace("~55.1.15", "^55.1.15"),
        }
        repo = self.repository()
        before = native_inputs(repo.base, repo.root)
        for name, content in cases.items():
            with self.subTest(name):
                repo.git("reset", "-q", "--hard", repo.base)
                after = native_inputs(repo.commit({name: content}), repo.root)
                self.assertEqual(len(changed_inputs(before, after)), 1)

    def test_link_among_native_files_is_refused(self):
        repo = self.repository()
        target = repo.git("rev-parse", "HEAD:mobile/src/App.tsx")
        link = f"120000,{target},mobile/modules/ride/android/B.kt"
        repo.git("update-index", "--add", "--cacheinfo", link)
        repo.git("commit", "-q", "-m", "link")
        with self.assertRaises(ValueError):
            native_fingerprint("HEAD", repo.root)

    def test_every_native_path_asks_for_the_native_proof(self):
        for path in NATIVE_PATHS:
            is_file = "." in path.rpartition("/")[2]
            with self.subTest(path):
                self.assertTrue(
                    is_mobile_native_affecting_path(path if is_file else f"{path}/new.file")
                )

    def test_counts_the_packages_of_this_repository(self):
        lockfile = Lockfile((ROOT / "pnpm-lock.yaml").read_text(encoding="utf-8"))
        native = {package.rpartition("@")[0] for package in lockfile.native_packages()}
        self.assertLessEqual(
            {
                "@maplibre/maplibre-react-native",
                "expo-location",
                "expo-modules-core",
                "hermes-compiler",
                "react-native",
                "react-native-mmkv",
                "unimodules-app-loader",
            },
            native,
        )
        self.assertTrue(native.isdisjoint({"axios", "zustand", "react", "jest", "jest-expo"}))


class InstalledPackagesTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.node_modules = self.root / "node_modules"
        (self.root / "packages" / "api-client").mkdir(parents=True)
        for package_id in yaml.load(LOCKFILE, Loader=yaml.BaseLoader)["packages"]:
            name, _, version = package_id.rpartition("@")
            self.write(name, "package.json", json.dumps({"name": name, "version": version}))

    def write(self, package: str, name: str, content: str = "") -> None:
        path = (
            self.node_modules
            / ".pnpm"
            / package.replace("/", "+")
            / "node_modules"
            / package
            / name
        )
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf-8")

    def problems(self, lockfile: str = LOCKFILE) -> list[str]:
        return installed_problems(Lockfile(lockfile), self.node_modules)

    def test_counted_native_packages_and_js_presets_are_fine(self):
        self.write("expo-location", "expo-module.config.json")
        self.write("jest", "android/jest-preset.js")
        self.write("vite", "android/build.gradle")  # only the admin has it
        self.assertEqual(self.problems(), [])

    def test_native_code_the_rules_do_not_know_is_an_error(self):
        for marker in (
            "expo-module.config.json",
            "react-native.config.ts",
            "Axios.podspec",
            "android/build.gradle.kts",
            "android/src/main/AndroidManifest.xml",
        ):
            with self.subTest(marker):
                self.setUp()
                self.write("axios", marker)
                self.assertEqual(len(self.problems()), 1)
                self.assertIn("axios@1.20.0", self.problems()[0])

    def test_native_code_in_a_js_only_package_a_tool_or_a_workspace_is_an_error(self):
        self.write("@react-navigation/native", "ios/Navigation.podspec")
        self.write("@react-native/metro-config", "app.plugin.js")
        (self.root / "packages" / "api-client" / "react-native.config.js").touch()
        self.assertEqual(len(self.problems()), 3)

    def test_package_that_is_not_installed_is_an_error_unless_optional(self):
        lockfile = LOCKFILE.replace(
            "  axios@1.20.0: {}", "  axios@1.20.0:\n    dependencies:\n      missing: 1.0.0"
        ).replace(
            "  jest@29.7.0:\n",
            "  missing@1.0.0:\n    resolution: {integrity: x}\n\n  jest@29.7.0:\n",
        )
        plain = lockfile.replace("  jest@29.7.0: {}", "  missing@1.0.0: {}\n\n  jest@29.7.0: {}")
        optional = lockfile.replace(
            "  jest@29.7.0: {}", "  missing@1.0.0:\n    optional: true\n\n  jest@29.7.0: {}"
        )
        self.assertEqual(
            self.problems(plain), ["missing@1.0.0 is not installed, so it cannot be checked"]
        )
        self.assertEqual(self.problems(optional), [])


class WorkflowTests(unittest.TestCase):
    def test_mobile_job_runs_the_gate_and_the_check_of_installed_packages(self):
        ci = yaml.safe_load((ROOT / ".github/workflows/ci.yml").read_text(encoding="utf-8"))
        steps = ci["jobs"]["mobile"]["steps"]
        runs = [step.get("run", "") for step in steps]

        def index(command: str) -> int:
            (position,) = [i for i, run in enumerate(runs) if command in run]
            self.assertNotIn("continue-on-error", steps[position])
            return position

        packages = [s.get("uses") for s in steps].index("./.github/actions/pnpm-setup")
        pyyaml = index("PyYAML==")
        installed = index("mobile_native_fingerprint.py --check-installed node_modules")
        gate = index("validate_mobile_runtime_boundary.py")
        self.assertGreater(pyyaml, packages)
        self.assertGreater(installed, pyyaml)
        self.assertGreater(gate, pyyaml)
        self.assertNotIn("if", steps[installed])

    def test_a_change_of_the_rules_runs_the_whole_ci(self):
        ci = yaml.safe_load((ROOT / ".github/workflows/ci.yml").read_text(encoding="utf-8"))
        (step,) = [s for s in ci["jobs"]["changes"]["steps"] if s.get("id") == "filter"]
        core = yaml.safe_load(step["with"]["filters"])["ci_core"]
        self.assertIn("scripts/mobile_native_fingerprint.py", core)
        self.assertIn("scripts/validate_mobile_runtime_boundary.py", core)


if __name__ == "__main__":
    unittest.main()
