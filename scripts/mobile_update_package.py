"""Makes an unsigned fix of the mobile app out of an exact commit of main (#560).

Used only by .github/workflows/mobile-update.yml, in two steps:

    check   before anything is built: CI of the commit is green, and the native part and the
            build settings are the same as in EVERY APK built for this version, each of them
            listed in mobile/released-code.json
    make    checks the exported code as the code of the APK is checked, and packs it

The package is a zip:

    info.json         what `check` found; scripts/mobile_update_sign.py reads it offline
    manifest.json     exactly the bytes to be signed
    assets/<sha256>   the files of the fix

Whatever cannot be read or compared is refused. Logs are public, so no message holds an
address; the package itself holds them and leaves the workflow only encrypted.
"""

from __future__ import annotations

import argparse
import base64
import datetime
import hashlib
import json
import mimetypes
import os
import posixpath
import re
import subprocess
import sys
import uuid
import zipfile
from collections.abc import Callable, Mapping
from pathlib import Path
from typing import Any

import driving_apk_bundle as bundle
import yaml
from driving_apk_inputs import EndpointError, normalize_endpoint
from driving_apk_verify import check_expo_public
from mobile_native_fingerprint import changed_inputs, fingerprint_of, native_inputs

SCHEMA = 1
MAX_NUMBER = 1_000_000  # As in backend/core/mobile_update_release.py and acceptedPatch.ts.
ALGORITHM = "rsa-v1_5-sha256"
APK_WORKFLOW = "driving-apk.yml"
UPDATE_WORKFLOW = "mobile-update.yml"
# Say which build it is, so they differ by design; everything else has to be the same.
IDENTITY = {"SOURCE_SHA", "MOBILE_BUILD_NUMBER", "MOBILE_SOURCE_SHA"}
SETTING = re.compile(r"\bEXPO_PUBLIC_\w+|\bEAS_BUILD_PROFILE\b")
# The only settings that come from secrets (driving_apk_inputs.py).
ENDPOINTS = ("EXPO_PUBLIC_API_URL", "EXPO_PUBLIC_TELEMETRY_URL")

_SHA = re.compile(r"[0-9a-f]{40}")
_CHANNEL = re.compile(r"[a-z0-9][a-z0-9-]{0,31}")
_KEY_ID = re.compile(r"[A-Za-z0-9_-]{1,64}")

Api = Callable[[str], dict]


class Refused(ValueError):
    """Why there is no package. Never holds an address."""


def _git(*args: str, repo: Path | None) -> bytes:
    done = subprocess.run(["git", *args], capture_output=True, check=False, cwd=repo)
    if done.returncode != 0:
        raise Refused(f"git {args[0]} failed for {args[-1]}")
    return done.stdout


def _json_at(commit: str, path: str, repo: Path | None) -> dict:
    try:
        data = json.loads(_git("show", f"{commit}:{path}", repo=repo))
    except ValueError as error:
        raise Refused(f"{path} at {commit} is not JSON") from error
    if not isinstance(data, dict):
        raise Refused(f"{path} at {commit} is not an object")
    return data


def version_at(commit: str, repo: Path | None = None) -> str:
    version = _json_at(commit, "version.json", repo).get("version")
    if not isinstance(version, str) or not re.fullmatch(r"\d+\.\d+\.\d+", version, re.ASCII):
        raise Refused(f"version.json at {commit} has no version X.Y.Z")
    return version


# --- What GitHub knows ------------------------------------------------------------------------


def github(repository: str) -> Api:
    def get(path: str) -> dict:
        command = ["gh", "api", f"repos/{repository}/{path}"]
        done = subprocess.run(command, capture_output=True, check=False)
        try:
            data = json.loads(done.stdout) if done.returncode == 0 else None
        except ValueError:
            data = None
        if not isinstance(data, dict):
            raise Refused(f"GitHub does not answer: {path.partition('?')[0]}")
        return data

    return get


def _runs(api: Api, workflow: str, query: str = "") -> list[dict]:
    """Every run of a workflow: a list cut short would hide an APK."""
    found: dict[int, dict] = {}
    for page in range(1, 11):  # GitHub gives at most 1000.
        answer = api(f"actions/workflows/{workflow}/runs?per_page=100&page={page}{query}")
        runs, total = answer.get("workflow_runs"), answer.get("total_count")
        if not isinstance(runs, list) or not isinstance(total, int):
            break
        found.update((run["id"], run) for run in runs)
        if len(found) >= total:
            return list(found.values())
        if not runs:
            break
    raise Refused(f"the list of runs of {workflow} is not complete")


def check_ci(api: Api, commit: str) -> None:
    runs = _runs(api, "ci.yml", f"&head_sha={commit}&event=push&branch=main")
    if not runs:
        raise Refused("CI has not run for this commit of main")
    newest = max(runs, key=lambda run: run["created_at"])
    if newest["status"] != "completed" or newest["conclusion"] != "success":
        raise Refused("CI of this commit is not green")


def built_apks(api: Api, version: str, repo: Path | None = None) -> list[dict]:
    """Every APK of the version that was ever built, also by a run repeated later."""
    apks = []
    for run in _runs(api, APK_WORKFLOW):
        attempts = [run] + [
            api(f"actions/runs/{run['id']}/attempts/{number}")
            for number in range(1, run["run_attempt"])
        ]
        done = [each["updated_at"] for each in attempts if each["conclusion"] == "success"]
        running = run["status"] != "completed"
        if not done and not running:
            continue
        commit = run["head_sha"]
        _have(commit, repo)
        if version_at(commit, repo) != version:
            continue
        if running:
            raise Refused(f"an APK of version {version} is being built now")
        apks.append({"commit": commit, "number": run["run_number"], "builtAt": max(done)})
    if not apks:
        raise Refused(f"no APK of version {version} was built")
    return sorted(apks, key=lambda apk: apk["number"])


def _have(commit: str, repo: Path | None) -> None:
    if not isinstance(commit, str) or not _SHA.fullmatch(commit):
        raise Refused("a commit is not 40 hexadecimal characters")
    known = subprocess.run(
        ["git", "cat-file", "-e", f"{commit}^{{commit}}"], capture_output=True, cwd=repo
    )
    if known.returncode != 0:
        _git("fetch", "--quiet", "--no-tags", "origin", commit, repo=repo)


# --- Is it the same app? ----------------------------------------------------------------------


def released_commits(commit: str, repo: Path | None = None) -> list[str]:
    listed = _json_at(commit, "mobile/released-code.json", repo).get("released")
    if not isinstance(listed, list) or not all(isinstance(each, dict) for each in listed):
        raise Refused("released-code.json has another shape")
    commits = [each.get("commit") for each in listed]
    for each in commits:
        _have(each, repo)
    return commits


def build_settings(commit: str, workflow: str, repo: Path | None = None) -> dict[str, str]:
    """The settings of a build, as its workflow had them at the commit."""
    path = f".github/workflows/{workflow}"
    try:
        # BaseLoader: "false" and false are the same text for the build.
        data = yaml.load(_git("show", f"{commit}:{path}", repo=repo), Loader=yaml.BaseLoader)
        (job,) = data["jobs"].values()  # Exactly one.
        settings = {**data.get("env", {}), **job.get("env", {})}
        steps = [(step.get("env", {}), step.get("run", "")) for step in job["steps"]]
    except (yaml.YAMLError, AttributeError, KeyError, TypeError, ValueError) as error:
        raise Refused(f"{path} at {commit} has another shape") from error
    names = settings.keys() - IDENTITY
    texts = [" ".join([*env, run]) for env, run in steps]
    if any(SETTING.search(text) or any(name in text for name in names) for text in texts):
        raise Refused(f"{path} at {commit} changes a build setting in a step")
    return {name: value for name, value in settings.items() if name not in IDENTITY}


def check_env_files(commit: str, repo: Path | None = None) -> None:
    """Expo reads settings from mobile/.env* too, and the workflow does not show them."""
    names = _git("ls-tree", "-z", "--name-only", f"{commit}:mobile", repo=repo).decode().split("\0")
    found = [name for name in names if name.startswith(".env") and not name.endswith(".example")]
    if found:
        raise Refused(f"{commit} has settings in mobile/{found[0]}")


def check_same_app(commit: str, others: Mapping[str, str], repo: Path | None = None) -> str:
    """The fingerprint shared with every other commit ({commit: what it is}), or Refused."""
    inputs = native_inputs(commit, repo)
    settings = build_settings(commit, UPDATE_WORKFLOW, repo)
    for each in (commit, *others):
        check_env_files(each, repo)
    for other, name in others.items():
        changed = changed_inputs(native_inputs(other, repo), inputs)
        if changed:
            raise Refused(f"{name} has another native part: {', '.join(changed)}")
        there = build_settings(other, APK_WORKFLOW, repo)
        different = changed_inputs(there, settings)
        if different:
            raise Refused(f"{name} was built with other settings: {', '.join(different)}")
    return fingerprint_of(inputs)


def check(api: Api, commit: str, number: int, repo: Path | None = None) -> dict:
    """What the package will say about itself, or Refused."""
    if not 1 <= number <= MAX_NUMBER:
        raise Refused(f"the number of the fix must be from 1 to {MAX_NUMBER}")
    check_ci(api, commit)
    version = version_at(commit, repo)
    apks = built_apks(api, version, repo)
    released = released_commits(commit, repo)
    for apk in apks:
        if apk["commit"] not in released:
            raise Refused(f"released-code.json does not list {apk['commit']}, an APK {version}")
    others = {
        each: f"released code {each}" for each in released if version_at(each, repo) == version
    }
    return {
        "schema": SCHEMA,
        "sourceSha": commit,
        "version": version,
        "number": number,
        "nativeFingerprint": check_same_app(commit, others, repo),
        "apks": apks,
        "released": released,
        "sameVersion": sorted(others),
    }


# --- The package ------------------------------------------------------------------------------


def check_environment(settings: Mapping[str, str], env: Mapping[str, str]) -> None:
    """The settings compared above are the ones this process really has."""
    wrong = [
        name for name, value in settings.items() if "${{" not in value and env.get(name) != value
    ]
    wrong += [
        name for name in env if SETTING.fullmatch(name) and name not in {*settings, *ENDPOINTS}
    ]
    if wrong:
        raise Refused(f"settings of this run differ from the workflow: {', '.join(sorted(wrong))}")


def read_update_settings(public: dict, full: dict) -> dict[str, Any]:
    """Channel, server and signing key that the app of this commit expects."""
    updates = public.get("updates") or {}
    if updates.get("enabled") is not True:
        raise Refused("fixes are switched off in mobile/app.config.js")
    channel = (updates.get("requestHeaders") or {}).get("expo-channel-name")
    if not isinstance(channel, str) or not _CHANNEL.fullmatch(channel):
        raise Refused("the app has no channel")
    route = f"/api/mobile-updates/{channel}/manifest/"
    url = updates.get("url")
    if not isinstance(url, str) or not url.endswith(route):
        raise Refused("the app does not take fixes from our server")
    origin = url.removesuffix(route)
    try:
        normalize_endpoint("the server of fixes", origin)
    except EndpointError as error:
        raise Refused(str(error)) from error
    signing = full.get("updates") or {}
    metadata = signing.get("codeSigningMetadata")
    if (
        not isinstance(metadata, dict)
        or metadata.keys() != {"keyid", "alg"}
        or metadata["alg"] != ALGORITHM
        or not _KEY_ID.fullmatch(str(metadata["keyid"]))
    ):
        raise Refused("the app does not name the signing key")
    certificate = signing.get("codeSigningCertificate")
    if not isinstance(certificate, str):
        raise Refused("the app has no public certificate")
    return {"channel": channel, "origin": origin, "metadata": metadata, "certificate": certificate}


def check_certificate(info: dict, certificate: str, repo: Path | None = None) -> None:
    """The file is not a part of the native fingerprint, so it is compared by itself."""
    path = posixpath.normpath(posixpath.join("mobile", certificate))
    mine = _git("show", f"{info['sourceSha']}:{path}", repo=repo)
    for commit in info["sameVersion"]:
        if _git("show", f"{commit}:{path}", repo=repo) != mine:
            raise Refused(f"released code {commit} has another public certificate")


def check_config(public: dict, info: dict, api: str, telemetry: str) -> None:
    # The APK is checked by the same function, which there also wants fixes switched off.
    errors = check_expo_public({**public, "updates": {"enabled": False}}, api, telemetry)
    if public.get("version") != info["version"]:
        errors.append("the resolved version differs from version.json")
    if public.get("runtimeVersion") != {"policy": "appVersion"}:
        errors.append("runtimeVersion is not the version of the app")
    if (public.get("extra") or {}).get("build") != {"sha": info["sourceSha"][:7]}:
        errors.append("extra.build does not name just the source commit")
    if errors:
        raise Refused("; ".join(errors))


def exported_files(export: Path) -> list[tuple[Path, str | None]]:
    """The code, then every other file with its extension."""
    try:
        metadata = json.loads((export / "metadata.json").read_text(encoding="utf-8"))
        android = metadata["fileMetadata"]["android"]
        files = [(android["bundle"], None), *((a["path"], a["ext"]) for a in android["assets"])]
    except (OSError, KeyError, TypeError, ValueError) as error:
        raise Refused("the export has another shape") from error
    root = export.resolve()
    paths = [((root / name).resolve(), extension) for name, extension in files]
    if not all(path.is_relative_to(root) and path.is_file() for path, _ in paths):
        raise Refused("the export lacks a file it names")
    return paths


def check_code(code: Path, hermesc: Path, api: str, telemetry: str) -> None:
    """As the code in the APK (driving_apk_bundle.py): Hermes, each address in its role."""
    if code.read_bytes()[:4] != bundle.HBC_MAGIC:
        raise Refused("the exported code is not Hermes bytecode")
    try:
        strings = bundle.parse_string_table(bundle.disassemble(hermesc, code))
    except ValueError as error:
        raise Refused(str(error)) from error
    errors = bundle.check_roles(strings, api, telemetry)
    if errors:
        raise Refused("; ".join(errors))


def make_manifest(
    exported: list[tuple[Path, str | None]], public: dict, info: dict, now: datetime.datetime
) -> tuple[bytes, dict[str, bytes]]:
    """(bytes to be signed, {sha256: content})."""
    now = now.replace(microsecond=0)
    if any(now <= datetime.datetime.fromisoformat(apk["builtAt"]) for apk in info["apks"]):
        raise Refused("the clock of this run is behind an APK")
    files: dict[str, bytes] = {}
    entries = []
    for path, extension in exported:
        content = path.read_bytes()
        digest = hashlib.sha256(content)
        files[digest.hexdigest()] = content
        kind = "application/javascript"
        if extension is not None:
            kind = mimetypes.guess_type(f"x.{extension}")[0] or "application/octet-stream"
        entry = {
            "hash": base64.urlsafe_b64encode(digest.digest()).decode().rstrip("="),
            # Under this key the build keeps the same file inside the APK.
            "key": hashlib.md5(content, usedforsecurity=False).hexdigest(),
            "contentType": kind,
            "url": f"{info['origin']}/api/mobile-updates/{info['channel']}"
            f"/assets/{digest.hexdigest()}/",
        }
        if extension is not None:
            entry["fileExtension"] = f".{extension}"
        entries.append(entry)
    client = json.loads(json.dumps(public))
    client["extra"]["build"].update(patch=info["number"], channel=info["channel"])
    manifest = {
        "id": str(uuid.uuid4()),
        # Milliseconds and Z: the only form the server takes.
        "createdAt": now.astimezone(datetime.UTC).strftime("%Y-%m-%dT%H:%M:%S.000Z"),
        "runtimeVersion": info["version"],
        "launchAsset": entries[0],
        "assets": entries[1:],
        "metadata": {},
        "extra": {"expoClient": client},
    }
    return json.dumps(manifest, ensure_ascii=False).encode(), files


def make(
    export: Path,
    public: dict,
    full: dict,
    info: dict,
    hermesc: Path,
    out: Path,
    env: Mapping[str, str],
    repo: Path | None = None,
) -> None:
    check_environment(build_settings(info["sourceSha"], UPDATE_WORKFLOW, repo), env)
    api, telemetry = (env.get(name, "") for name in ENDPOINTS)
    settings = read_update_settings(public, full)
    check_config(public, info, api, telemetry)
    check_certificate(info, settings.pop("certificate"), repo)
    info = {**info, **settings}
    exported = exported_files(export)
    check_code(exported[0][0], hermesc, api, telemetry)
    manifest, files = make_manifest(exported, public, info, datetime.datetime.now(datetime.UTC))
    with zipfile.ZipFile(out, "x", zipfile.ZIP_DEFLATED) as package:
        package.writestr("info.json", json.dumps(info, indent=2))
        package.writestr("manifest.json", manifest)
        for digest, content in sorted(files.items()):
            package.writestr(f"assets/{digest}", content)


def _load(path: Path) -> dict:
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise Refused(f"{path.name} is not an object")
    return data


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    sub = parser.add_subparsers(dest="command", required=True)
    before = sub.add_parser("check")
    before.add_argument("--commit", required=True)
    before.add_argument("--number", type=int, required=True)
    before.add_argument("--info", type=Path, required=True)
    after = sub.add_parser("make")
    for name in ("--export", "--public-config", "--full-config", "--info", "--hermesc", "--out"):
        after.add_argument(name, type=Path, required=True)
    asked = parser.parse_args(argv)
    try:
        if asked.command == "check":
            info = check(github(os.environ["GITHUB_REPOSITORY"]), asked.commit, asked.number)
            asked.info.write_text(json.dumps(info), encoding="utf-8")
            print(f"version {info['version']}, native fingerprint {info['nativeFingerprint']}")
            for apk in info["apks"]:
                print(f"the same as in APK {apk['number']}, {apk['commit']}")
        else:
            make(
                asked.export,
                _load(asked.public_config),
                _load(asked.full_config),
                _load(asked.info),
                asked.hermesc,
                asked.out,
                os.environ,
            )
    except Refused as error:
        print(f"::error::{error}", file=sys.stderr)
    except Exception as error:  # Its text may hold an address.
        print(f"::error::cannot {asked.command}: {type(error).__name__}", file=sys.stderr)
    else:
        print(f"mobile update {asked.command}: PASS")
        return 0
    print(f"mobile update {asked.command}: FAIL")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
