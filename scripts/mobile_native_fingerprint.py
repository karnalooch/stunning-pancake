"""Fingerprint of everything in a commit that decides the native part of the mobile app.

Two commits with the same fingerprint give an APK with the same native part, given the same
build settings, so JS built from one may run on an APK built from the other. The one shared implementation: the
appVersion gate (validate_mobile_runtime_boundary.py) uses it, and whatever prepares an
OTA package has to use it too.

Everything is read from git objects of the commit, never from the working tree, so line
endings of a checkout, the order of files and the operating system do not matter.

    python scripts/mobile_native_fingerprint.py --check-installed node_modules

compares the package rules below with the installed packages: a package with native code
that the fingerprint does not count is an error.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import posixpath
import re
import subprocess
import sys
from collections.abc import Iterator
from pathlib import Path

import yaml

LOCKFILE = "pnpm-lock.yaml"
MOBILE = "mobile"

# Files that need not exist: a new one changes the native project.
NATIVE_PATHS = (
    "mobile/app.config.js",
    "mobile/app.config.json",
    "mobile/app.config.ts",
    "mobile/app.json",
    "mobile/app.plugin.js",
    "mobile/react-native.config.js",
    "mobile/react-native.config.ts",
    # expo-font builds these two into the APK.
    "mobile/assets/fonts/InstrumentSans-Bold.ttf",
    "mobile/assets/fonts/InstrumentSans-Regular.ttf",
    "mobile/plugins",
    "mobile/modules",
    "mobile/android",
    "mobile/ios",
    "mobile/patches",
    "patches",
)

NATIVE_EXACT = {
    "expo",
    "hermes-compiler",
    "unimodules-app-loader",
}
NATIVE_PREFIXES = ("expo-", "@expo/", "@react-native/")

# Name React Native or Expo as a peer, but have no native code of their own
# (--check-installed guards that). Their dependencies still count.
JS_ONLY_PREFIXES = ("@firebase/", "@legendapp/state", "@react-navigation/")
# Tools of the JS build and the tests: neither they nor what only they need is in the APK.
JS_TOOLS = {
    "@react-native/metro-config",
    "babel-preset-expo",
    "eslint-config-expo",
    "jest-expo",
}

NATIVE_DIRS = ("android", "apple", "ios")
NATIVE_MARKER_FILES = {
    "AndroidManifest.xml",
    "app.plugin.js",
    "expo-module.config.json",
    "react-native.config.js",
    "react-native.config.ts",
    "unimodule.json",
}
NATIVE_MARKER_SUFFIXES = (".podspec", ".gradle", ".gradle.kts")

PATCH_HASH = re.compile(r"\(patch_hash=([0-9a-f]+)\)")
REGULAR_FILE_MODES = {"100644", "100755"}


def is_native_runtime_dependency(name: str) -> bool:
    return name in NATIVE_EXACT or name.startswith(NATIVE_PREFIXES) or "react-native" in name


def _mapping(value: object, what: str) -> dict:
    if value is None:
        return {}
    if not isinstance(value, dict):
        raise ValueError(f"{what} must be an object")
    return value


class Lockfile:
    """The packages of the mobile app in pnpm-lock.yaml."""

    def __init__(self, text: str) -> None:
        # BaseLoader keeps every scalar a string, so version 1.10 does not become 1.1.
        loader = getattr(yaml, "CBaseLoader", yaml.BaseLoader)
        try:
            data = _mapping(yaml.load(text, Loader=loader), LOCKFILE)
        except yaml.YAMLError as exc:
            raise ValueError(f"{LOCKFILE} is not valid YAML: {exc}") from exc
        if data.get("lockfileVersion") != "9.0":
            raise ValueError(f"{LOCKFILE}: unknown lockfileVersion {data.get('lockfileVersion')!r}")
        self.importers = _mapping(data.get("importers"), "importers")
        self.packages = _mapping(data.get("packages"), "packages")
        self.snapshots = _mapping(data.get("snapshots"), "snapshots")

    def _edges(self, entry: dict, *fields: str) -> Iterator[tuple[str, str]]:
        for field in fields:
            for name, value in _mapping(entry.get(field), field).items():
                version = value.get("version") if isinstance(value, dict) else value
                if not isinstance(version, str):
                    raise ValueError(f"{LOCKFILE}: {name} has no resolved version")
                yield name, version

    def walk(self, skip: frozenset[str] = frozenset()) -> tuple[dict[str, set[str]], set[str]]:
        """Return {snapshot key: names it is installed under} and the workspace directories.

        Autolinking reads the devDependencies of the app as well, so they are walked too.
        """
        found: dict[str, set[str]] = {}
        workspaces: set[str] = set()
        production = ("dependencies", "optionalDependencies")

        def importer(directory: str, *fields: str) -> None:
            if directory not in self.importers:
                raise ValueError(f"{LOCKFILE}: no importer for {directory}")
            for name, version in self._edges(
                _mapping(self.importers[directory], directory), *fields
            ):
                pending.append((directory, name, version))

        pending: list[tuple[str, str, str]] = []
        importer(MOBILE, *production, "devDependencies")
        while pending:
            origin, name, version = pending.pop()
            if name in skip:
                continue
            if version.startswith("link:"):
                directory = posixpath.normpath(posixpath.join(origin, version[len("link:") :]))
                if directory not in workspaces:
                    workspaces.add(directory)
                    importer(directory, *production)
                continue
            # An alias is resolved to the whole key of another package.
            key = version if version in self.snapshots else f"{name}@{version}"
            if key not in self.snapshots:
                raise ValueError(f"{LOCKFILE}: {name} {version} is not in snapshots")
            if key in found:
                found[key].add(name)
                continue
            found[key] = {name}
            for dependency, resolved in self._edges(
                _mapping(self.snapshots[key], key), *production
            ):
                pending.append((origin, dependency, resolved))
        return found, workspaces

    @staticmethod
    def package_id(key: str) -> str:
        """name@version, without the peers pnpm adds in parentheses."""
        return key.partition("(")[0]

    def _package(self, key: str) -> dict:
        package_id = self.package_id(key)
        if package_id not in self.packages:
            raise ValueError(f"{LOCKFILE}: {package_id} is not in packages")
        return _mapping(self.packages[package_id], package_id)

    def native_packages(self) -> dict[str, str]:
        """Return {name@version: content} of the packages that make the native part."""
        native: dict[str, str] = {}
        found, _ = self.walk(skip=frozenset(JS_TOOLS))
        for key, installed_as in found.items():
            package = self._package(key)
            package_id = self.package_id(key)
            names = installed_as | {package_id.rpartition("@")[0]}
            peers = _mapping(package.get("peerDependencies"), "peerDependencies")
            if not any(is_native_runtime_dependency(name) for name in names) and (
                any(name.startswith(JS_ONLY_PREFIXES) for name in names)
                or not any(is_native_runtime_dependency(peer) for peer in peers)
            ):
                continue
            # The peers in the key are left out: a new version of Babel would change them all.
            patch = PATCH_HASH.match(key[len(package_id) :])
            native[package_id] = _canonical(
                {
                    "resolution": package.get("resolution"),
                    "patch": patch.group(1) if patch else None,
                }
            )
        return native


def _canonical(value: object) -> str:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=True)


def _git(*args: str, repo: Path | None) -> bytes:
    return subprocess.run(["git", *args], check=True, capture_output=True, cwd=repo).stdout


def _native_files(commit: str, repo: Path | None) -> dict[str, str]:
    files: dict[str, str] = {}
    listing = _git("ls-tree", "-r", "-z", "--full-tree", commit, "--", *NATIVE_PATHS, repo=repo)
    for record in listing.decode("utf-8", "surrogateescape").split("\0"):
        if not record:
            continue
        meta, _, path = record.partition("\t")
        mode, _, object_id = meta.split(" ")
        if mode not in REGULAR_FILE_MODES:
            # The content of a link or a submodule is somewhere else and could change unseen.
            raise ValueError(f"{path} at {commit} must be a regular file")
        files[path] = f"{mode} {object_id}"
    return files


def native_inputs(commit: str, repo: Path | None = None) -> dict[str, str]:
    """Return every input of the native part of the app at the commit, by name."""
    commit = _git("rev-parse", "--verify", f"{commit}^{{commit}}", repo=repo).decode().strip()
    package = _mapping(
        json.loads(_git("show", f"{commit}:mobile/package.json", repo=repo)), "mobile/package.json"
    )
    declared = _mapping(package.get("dependencies"), "mobile/package.json dependencies")
    expo = _mapping(package.get("expo"), "mobile/package.json expo")
    lockfile = Lockfile(_git("show", f"{commit}:{LOCKFILE}", repo=repo).decode("utf-8"))

    inputs = {f"file {path}": value for path, value in _native_files(commit, repo).items()}
    inputs["mobile/package.json expo.autolinking"] = _canonical(expo.get("autolinking"))
    for name, value in declared.items():
        if is_native_runtime_dependency(name):
            inputs[f"mobile/package.json {name}"] = _canonical(value)
    for package_id, value in lockfile.native_packages().items():
        inputs[f"{LOCKFILE} {package_id}"] = value
    return inputs


def fingerprint_of(inputs: dict[str, str]) -> str:
    return hashlib.sha256(_canonical(inputs).encode("ascii")).hexdigest()


def native_fingerprint(commit: str, repo: Path | None = None) -> str:
    return fingerprint_of(native_inputs(commit, repo))


def changed_inputs(base: dict[str, str], head: dict[str, str]) -> tuple[str, ...]:
    return tuple(
        name for name in sorted(base.keys() | head.keys()) if base.get(name) != head.get(name)
    )


def _has_native_marker(package: Path) -> bool:
    # The name of a directory alone says nothing: jest-expo keeps JS presets in android/.
    directories = [package, *(package / name for name in NATIVE_DIRS)]
    return (package / "android" / "src").is_dir() or any(
        entry.name in NATIVE_MARKER_FILES or entry.name.endswith(NATIVE_MARKER_SUFFIXES)
        for directory in directories
        if directory.is_dir()
        for entry in directory.iterdir()
    )


def _installed_packages(node_modules: Path) -> Iterator[Path]:
    for virtual in (node_modules / ".pnpm").iterdir():
        scope = virtual / "node_modules"
        if not scope.is_dir():
            continue
        for entry in scope.iterdir():
            for package in entry.iterdir() if entry.name.startswith("@") else (entry,):
                # Links lead to other packages of the same directory.
                if not (package.is_symlink() or package.is_junction()):
                    yield package


def installed_problems(lockfile: Lockfile, node_modules: Path) -> list[str]:
    """Compare the package rules with what is installed; an empty list means they agree."""
    found, workspaces = lockfile.walk()
    expected = {lockfile.package_id(key) for key in found}
    optional = {
        lockfile.package_id(key)
        for key in found
        if _mapping(lockfile.snapshots[key], key).get("optional") == "true"
    }
    counted = lockfile.native_packages()
    seen: set[str] = set()
    problems: list[str] = []
    for package in _installed_packages(node_modules):
        manifest = package / "package.json"
        if not manifest.is_file():
            continue
        data = json.loads(manifest.read_text(encoding="utf-8-sig"))
        package_id = f"{data.get('name')}@{data.get('version')}"
        if package_id not in expected or package_id in seen:
            continue
        seen.add(package_id)
        if package_id not in counted and _has_native_marker(package):
            problems.append(f"{package_id} has native code, but the fingerprint does not count it")
    for directory in workspaces:
        if _has_native_marker(node_modules.parent / directory):
            problems.append(f"{directory} has native code, but the fingerprint does not count it")
    problems.extend(
        f"{package_id} is not installed, so it cannot be checked"
        for package_id in expected - optional - seen
    )
    return sorted(problems)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--check-installed", required=True, type=Path, metavar="NODE_MODULES")
    args = parser.parse_args()

    node_modules = args.check_installed.resolve()
    try:
        lockfile = Lockfile((node_modules.parent / LOCKFILE).read_text(encoding="utf-8"))
        problems = installed_problems(lockfile, node_modules)
    except (OSError, ValueError) as exc:
        print(f"mobile-native-fingerprint: ERROR: {exc}", file=sys.stderr)
        return 2
    if problems:
        print("mobile-native-fingerprint: FAIL: see NATIVE_* in this script", file=sys.stderr)
        for problem in problems:
            print(f"  - {problem}", file=sys.stderr)
        return 1
    print("mobile-native-fingerprint: PASS (every installed native package is counted)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
