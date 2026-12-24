from __future__ import annotations

import os
import subprocess
import tempfile
import unittest
from pathlib import Path

from scripts.validate_mobile_runtime_boundary import (
    ZERO_SHA,
    _native_path_changes,
    _resolve_base,
    evaluate_boundary,
    is_native_runtime_dependency,
    native_dependency_changes,
    validate,
)

LOCKFILE = """\
lockfileVersion: '9.0'

importers:

  admin:
    dependencies:
      vite:
        specifier: ^6.0.0
        version: 6.4.6

  mobile:
    dependencies:
      '@4velo/api-client':
        specifier: workspace:*
        version: link:../packages/api-client
      '@react-navigation/native':
        specifier: ^7.3.1
        version: 7.3.1(react-native@0.83.10(@babel/core@7.29.7))
      axios:
        specifier: ^1.20.0
        version: 1.20.0
      expo-location:
        specifier: ~55.1.15
        version: 55.1.15(patch_hash=aaaa)(react-native@0.83.10(@babel/core@7.29.7))
      map-view:
        specifier: ^1.0.0
        version: 1.0.0(react-native@0.83.10(@babel/core@7.29.7))
      react-native:
        specifier: 0.83.10
        version: 0.83.10(@babel/core@7.29.7)
    devDependencies:
      '@react-native/metro-config':
        specifier: 0.85.2
        version: 0.85.2
      jest:
        specifier: ^29.7.0
        version: 29.7.0

  packages/api-client:
    dependencies:
      zod:
        specifier: ^4.0.0
        version: 4.6.6

packages:

  '@babel/core@7.29.7':
    resolution: {integrity: sha512-babel}

  '@react-native/metro-config@0.85.2':
    resolution: {integrity: sha512-metro}

  '@react-navigation/native@7.3.1':
    resolution: {integrity: sha512-navigation}
    peerDependencies:
      react-native: '*'

  axios@1.20.0:
    resolution: {integrity: sha512-axios}

  expo-location@55.1.15:
    resolution: {integrity: sha512-location}
    peerDependencies:
      expo: '*'

  expo-modules-core@55.0.27:
    resolution: {integrity: sha512-core}

  jest@29.7.0:
    resolution: {integrity: sha512-jest}

  map-view@1.0.0:
    resolution: {integrity: sha512-map}
    peerDependencies:
      react-native: '*'

  react-native@0.83.10:
    resolution: {integrity: sha512-rn}

  vite@6.4.6:
    resolution: {integrity: sha512-vite}

  zod@4.6.6:
    resolution: {integrity: sha512-zod}

snapshots:

  '@babel/core@7.29.7': {}

  '@react-native/metro-config@0.85.2': {}

  '@react-navigation/native@7.3.1(react-native@0.83.10(@babel/core@7.29.7))':
    dependencies:
      react-native: 0.83.10(@babel/core@7.29.7)

  axios@1.20.0: {}

  expo-location@55.1.15(patch_hash=aaaa)(react-native@0.83.10(@babel/core@7.29.7)):
    dependencies:
      expo-modules-core: 55.0.27
      react-native: 0.83.10(@babel/core@7.29.7)

  expo-modules-core@55.0.27: {}

  jest@29.7.0: {}

  map-view@1.0.0(react-native@0.83.10(@babel/core@7.29.7)):
    dependencies:
      react-native: 0.83.10(@babel/core@7.29.7)

  react-native@0.83.10(@babel/core@7.29.7):
    dependencies:
      '@babel/core': 7.29.7
    optionalDependencies:
      '@react-native/metro-config': 0.85.2

  vite@6.4.6: {}

  zod@4.6.6: {}
"""

PACKAGE = """\
{
  "dependencies": {
    "@4velo/api-client": "workspace:*",
    "@react-navigation/native": "^7.3.1",
    "axios": "^1.20.0",
    "expo-location": "~55.1.15",
    "map-view": "^1.0.0",
    "react-native": "0.83.10"
  },
  "devDependencies": {"@react-native/metro-config": "0.85.2", "jest": "^29.7.0"},
  "expo": {"autolinking": {"android": {"buildFromSource": ["expo-location"]}}}
}
"""

APP = {
    "version.json": '{"version": "0.3.4", "prerelease": "dev"}\n',
    "mobile/package.json": PACKAGE,
    "mobile/app.config.js": "module.exports = {};\n",
    "mobile/modules/ride/android/A.kt": "class A\n",
    "mobile/src/App.tsx": "export {};\n",
    "patches/expo-location@55.1.15.patch": "+a\n",
    "pnpm-lock.yaml": LOCKFILE,
}


class AppRepository:
    """A small copy of the layout of this repository, with one commit."""

    def __init__(self, root: Path, files: dict[str, str] | None = None) -> None:
        self.root = root
        self.git("init", "-q")
        self.base = self.commit(APP if files is None else files)

    def git(self, *args: str) -> str:
        identity = ("-c", "user.name=t", "-c", "user.email=t@example.com")
        return subprocess.run(
            ["git", *identity, "-c", "core.autocrlf=false", *args],
            check=True,
            text=True,
            capture_output=True,
            cwd=self.root,
        ).stdout.strip()

    def commit(self, files: dict[str, str]) -> str:
        for name, content in files.items():
            path = self.root / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(content, encoding="utf-8", newline="")
        self.git("add", ".")
        self.git("commit", "-q", "--allow-empty", "-m", "change")
        return self.git("rev-parse", "HEAD")


class MobileRuntimeBoundaryTests(unittest.TestCase):

    def test_missing_or_zero_base_fails_closed(self):
        for base in ("", ZERO_SHA):
            with self.subTest(base=base), self.assertRaises(ValueError):
                _resolve_base(base, "a" * 40)

    def test_trusted_base_is_used_verbatim(self):
        base = "b" * 40
        self.assertEqual(_resolve_base(base, "a" * 40), base)

    def test_classifies_native_runtime_dependencies(self):
        for name in (
            "expo",
            "expo-location",
            "react-native",
            "react-native-mmkv",
            "@react-native/community-cli",
            "@react-native-community/netinfo",
            "@react-native-firebase/app",
            "@maplibre/maplibre-react-native",
            "@shopify/react-native-skia",
        ):
            with self.subTest(name=name):
                self.assertTrue(is_native_runtime_dependency(name))

        for name in ("axios", "zustand", "@babel/runtime", "@4velo/api-client"):
            with self.subTest(name=name):
                self.assertFalse(is_native_runtime_dependency(name))

    def test_detects_native_dependency_version_change(self):
        base = {"dependencies": {"expo-location": "~55.1.14", "axios": "^1.20.0"}}
        head = {"dependencies": {"expo-location": "~55.1.15", "axios": "^1.21.0"}}

        self.assertEqual(native_dependency_changes(base, head), ["expo-location"])

    def test_js_only_dependency_change_does_not_require_boundary_bump(self):
        result = evaluate_boundary(
            base_version="0.3.4",
            head_version="0.3.4",
            base_package={"dependencies": {"axios": "^1.20.0"}},
            head_package={"dependencies": {"axios": "^1.21.0"}},
            app_config_changed=False,
        )
        self.assertFalse(result.requires_bump)
        self.assertFalse(result.bumped)

    def test_native_dependency_change_requires_numeric_app_version_bump(self):
        base = {"dependencies": {"react-native-mmkv": "4.3.2"}}
        head = {"dependencies": {"react-native-mmkv": "4.3.3"}}

        unchanged = evaluate_boundary(
            base_version="0.3.4",
            head_version="0.3.4",
            base_package=base,
            head_package=head,
            app_config_changed=False,
        )
        self.assertTrue(unchanged.requires_bump)
        self.assertFalse(unchanged.bumped)

        bumped = evaluate_boundary(
            base_version="0.3.4",
            head_version="0.3.5",
            base_package=base,
            head_package=head,
            app_config_changed=False,
        )
        self.assertTrue(bumped.requires_bump)
        self.assertTrue(bumped.bumped)

    def test_app_config_change_requires_boundary_bump(self):
        result = evaluate_boundary(
            base_version="0.3.4",
            head_version="0.3.4",
            base_package={"dependencies": {}},
            head_package={"dependencies": {}},
            app_config_changed=True,
        )
        self.assertEqual(result.reasons, ("mobile/app.config.js changed",))
        self.assertFalse(result.bumped)

    def test_committed_native_or_plugin_path_requires_boundary_bump(self):
        result = evaluate_boundary(
            base_version="0.3.4",
            head_version="0.3.5",
            base_package={"dependencies": {}},
            head_package={"dependencies": {}},
            app_config_changed=False,
            native_paths_changed=("mobile/plugins/example.js",),
        )
        self.assertTrue(result.requires_bump)
        self.assertTrue(result.bumped)

    def test_change_in_own_native_module_is_noticed(self):
        kotlin = "mobile/modules/ride-notification/android/src/main/java/A.kt"
        plugin = "mobile/plugins/example.js"

        def git(*args: str) -> str:
            return subprocess.run(
                ["git", "-c", "user.name=t", "-c", "user.email=t@example.com", *args],
                check=True,
                text=True,
                capture_output=True,
            ).stdout.strip()

        before = os.getcwd()
        with tempfile.TemporaryDirectory() as repo:
            os.chdir(repo)
            try:
                git("init", "-q")
                git("commit", "-q", "--allow-empty", "-m", "base")
                base = git("rev-parse", "HEAD")
                for name in (kotlin, plugin, "mobile/src/App.tsx"):
                    Path(name).parent.mkdir(parents=True, exist_ok=True)
                    Path(name).write_text("x", encoding="utf-8")
                git("add", ".")
                git("commit", "-q", "-m", "head")
                changed = _native_path_changes(base, git("rev-parse", "HEAD"))
            finally:
                os.chdir(before)
        self.assertEqual(changed, (kotlin, plugin))


class NativeFingerprintGateTests(unittest.TestCase):
    """The gate on whole commits."""

    def setUp(self):
        before = os.getcwd()
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.repo = AppRepository(Path(directory.name))
        os.chdir(directory.name)
        self.addCleanup(os.chdir, before)

    def result(self, files: dict[str, str]):
        self.repo.git("reset", "-q", "--hard", self.repo.base)
        return validate(self.repo.base, self.repo.commit(files))

    def lock(self, *replacements: tuple[str, str]) -> dict[str, str]:
        text = LOCKFILE
        for old, new in replacements:
            self.assertIn(old, text)
            text = text.replace(old, new)
        return {"pnpm-lock.yaml": text}

    def native_changes(self) -> dict[str, dict[str, str]]:
        dev_module = "    devDependencies:\n      expo-dev-menu:\n        version: 55.0.35\n"
        return {
            "only the patch": {"patches/expo-location@55.1.15.patch": "+b\n"},
            "a new patch": {"patches/other.patch": "+b\n"},
            "only the patch hash": self.lock(("patch_hash=aaaa", "patch_hash=bbbb")),
            "a direct package": self.lock(("0.83.10", "0.83.11")),
            "a package of a package": self.lock(
                ("expo-modules-core: 55.0.27", "expo-modules-core: 55.0.28"),
                ("expo-modules-core@55.0.27", "expo-modules-core@55.0.28"),
            ),
            "another file of the same version": self.lock(("sha512-core", "sha512-other")),
            "a package known only by its peer": self.lock(
                ("map-view@1.0.0", "map-view@1.0.1"), ("version: 1.0.0(", "version: 1.0.1(")
            ),
            "a native module among devDependencies": self.lock(
                ("    devDependencies:\n", dev_module),
                (
                    "  jest@29.7.0:\n",
                    "  expo-dev-menu@55.0.35:\n    resolution: {integrity: x}\n\n  jest@29.7.0:\n",
                ),
                ("  jest@29.7.0: {}", "  expo-dev-menu@55.0.35: {}\n\n  jest@29.7.0: {}"),
            ),
            "expo.autolinking": {"mobile/package.json": PACKAGE.replace('["expo-location"]', "[]")},
            "a new native config": {"mobile/react-native.config.js": "module.exports = {};\n"},
            "a new native config in TS": {"mobile/react-native.config.ts": "export default {};\n"},
            "a new Expo config in JSON": {"mobile/app.config.json": "{}\n"},
            "the regular font": {"mobile/assets/fonts/InstrumentSans-Regular.ttf": "x"},
            "the bold font": {"mobile/assets/fonts/InstrumentSans-Bold.ttf": "x"},
        }

    def test_every_native_change_needs_a_version(self):
        for name, files in self.native_changes().items():
            with self.subTest(name):
                result = self.result(files)
                self.assertTrue(result.requires_bump)
                self.assertFalse(result.bumped)

    def test_the_same_changes_pass_with_a_higher_version(self):
        version = {"version.json": '{"version": "0.3.10"}\n'}
        for name, files in self.native_changes().items():
            with self.subTest(name):
                result = self.result(files | version)
                self.assertTrue(result.requires_bump)
                self.assertTrue(result.bumped)

    def test_a_lower_version_is_not_a_bump(self):
        result = self.result(
            {"mobile/app.config.js": "\n", "version.json": '{"version": "0.3.3"}\n'}
        )
        self.assertTrue(result.requires_bump)
        self.assertFalse(result.bumped)

    def test_js_and_development_changes_need_no_version(self):
        cases = {
            "JS": {"mobile/src/App.tsx": "export const a = 1;\n"},
            "a note next to the fonts": {"mobile/assets/fonts/README.md": "x\n"},
            "a JS package": self.lock(("1.20.0", "1.21.0")),
            "a JS package that needs React Native": self.lock(("7.3.1", "7.3.2")),
            "a package of the API client": self.lock(("4.6.6", "4.6.7")),
            "a package of the admin": self.lock(("6.4.6", "6.4.7")),
            "a test tool": self.lock(("29.7.0", "29.7.1")),
            "a tool of the JS build": self.lock(("0.85.2", "0.85.3")),
            "a peer in the name of a native package": self.lock(("7.29.7", "7.29.8")),
            "only prerelease": {"version.json": '{"version": "0.3.4", "prerelease": "rc"}\n'},
        }
        for name, files in cases.items():
            with self.subTest(name):
                self.assertEqual(self.result(files).reasons, ())

    def test_what_cannot_be_read_is_refused(self):
        cases = {
            "not YAML": {"pnpm-lock.yaml": "a: [\n"},
            "another format": self.lock(("'9.0'", "'10.0'")),
            "a package without an entry": self.lock(("axios@1.20.0: {}", "other@1.0.0: {}")),
            "a version of another form": {"version.json": '{"version": "0.4"}\n'},
        }
        for name, files in cases.items():
            with self.subTest(name), self.assertRaises(ValueError):
                self.result(files)


if __name__ == "__main__":
    unittest.main()
