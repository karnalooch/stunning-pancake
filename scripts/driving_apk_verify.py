"""Fail-closed checks of the resolved Expo config and generated Android project.

Used by the manual driving-APK workflow. Prints only booleans/fingerprints, never the
endpoint values (the repository and Actions logs are public).
"""

from __future__ import annotations

import json
import os
import re
import sys
import zipfile
from pathlib import Path

from driving_apk_inputs import EndpointError, normalize_endpoint

# SHA-256 of the committed Expo template debug keystore (androiddebugkey). The generated
# release build is signed with it, so every build shares one signing identity and can
# update the previous install in place.
EXPECTED_SIGNER_SHA256 = "FAC61745DC0903786FB9EDE62A962B399F7348F0BB6F899B8332667591033B9C"

# Android build-tools pinned for the whole pipeline (Gradle uses the same version). apksigner
# 37 prints a different `verify --print-certs` layout, so the parser below accepts only the
# 36 layout and fails closed on anything else.
BUILD_TOOLS_VERSION = "36.0.0"
BUILD_TOOLS_BINARIES = ("apksigner", "aapt2", "zipalign")

# Android 10, the oldest supported version; set in mobile/app.config.js.
MIN_SDK = "29"

# Every driving APK built before #555 has the default of the Expo template.
LEGACY_VERSION_CODE = 1
MAX_VERSION_CODE = 2100000000

# Texts that only the patched code of a library has. A library taken as a ready file instead of
# compiled (`expo.autolinking` in mobile/package.json) comes without its patch, and without these.
PATCH_MARKERS = {
    "expo-location": ("Old notification channel kept",),
    "expo-modules-core": (
        "Screen counter attached, before any screen",
        "Headless app kept, a screen exists",
    ),
    "expo-task-manager": ("' kept for its screen",),
    "expo-updates": ("could not recover from error, the process is kept",),
}

FORBIDDEN_EXTRA_PREFIXES = ("EXPO_PUBLIC_E2E_",)


def check_expo_public(config: dict, api: str, telemetry: str) -> list[str]:
    errors: list[str] = []
    # Re-validate with the same host rules as the pre-build step (ambiguous hosts such as
    # 127.2 or %31%32%37.0.0.2 are refused, not normalised); messages stay value-free.
    for label, value in (("API", api), ("telemetry", telemetry)):
        try:
            if normalize_endpoint(label, value) != value:
                errors.append(f"{label} endpoint is not in canonical form")
        except EndpointError as exc:
            errors.append(str(exc))
    extra = config.get("extra") or {}
    if extra.get("EXPO_PUBLIC_API_URL") != api:
        errors.append("resolved EXPO_PUBLIC_API_URL differs from the validated input")
    if extra.get("EXPO_PUBLIC_TELEMETRY_URL") != telemetry:
        errors.append("resolved EXPO_PUBLIC_TELEMETRY_URL differs from the validated input")
    if str(extra.get("EXPO_PUBLIC_VISION_FIXTURES", "")).lower() not in ("", "false", "0"):
        errors.append("EXPO_PUBLIC_VISION_FIXTURES must be disabled")
    for key in extra:
        if key.startswith(FORBIDDEN_EXTRA_PREFIXES):
            errors.append(f"{key} (login/onboarding/GPS bypass) must be absent")
    if (config.get("updates") or {}).get("enabled") is not False:
        errors.append("Expo OTA updates must be disabled")
    return errors


def check_build_number(number: str) -> list[str]:
    """The expected build number itself. Builds before #555 all had 1, so 1 never updates them."""
    if not re.fullmatch(r"[1-9][0-9]{0,9}", number) or not (
        LEGACY_VERSION_CODE < int(number) <= MAX_VERSION_CODE
    ):
        return [f"build number must be a whole number above {LEGACY_VERSION_CODE}"]
    return []


def check_expo_build(config: dict, number: str, sha: str) -> list[str]:
    """The number Android compares and the one the app shows are both this run's."""
    errors = check_build_number(number)
    if not re.fullmatch(r"[0-9a-f]{40}", sha):
        errors.append("source SHA must have 40 hexadecimal characters")
    if errors:
        return errors
    if (config.get("android") or {}).get("versionCode") != int(number):
        errors.append("resolved android.versionCode differs from the build number")
    if (config.get("extra") or {}).get("build") != {"number": int(number), "sha": sha[:7]}:
        errors.append("resolved extra.build differs from the build number and source SHA")
    return errors


def check_version_code(dump: str, number: str) -> list[str]:
    """versionCode inside the built APK (``aapt2 dump xmltree`` text)."""
    errors = check_build_number(number)
    found = re.findall(r"android:versionCode\(0x0101021b\)=(\S+)", dump)
    if found != [number]:
        errors.append(f"merged manifest versionCode is {found or 'missing'}, expected {number}")
    return errors


def check_manifest(manifest_text: str) -> list[str]:
    errors: list[str] = []
    for match in re.finditer(r"android:usesCleartextTraffic\s*=\s*\"([^\"]*)\"", manifest_text):
        if match.group(1).lower() != "false":
            errors.append("AndroidManifest enables cleartext traffic")
    if "networkSecurityConfig" in manifest_text:
        errors.append("AndroidManifest declares a custom networkSecurityConfig")
    return errors


def check_min_sdk(dump: str) -> list[str]:
    """The oldest Android the built APK installs on (``aapt2 dump xmltree`` text)."""
    found = re.findall(r"android:minSdkVersion\(0x0101020c\)=(\S+)", dump)
    if found != [MIN_SDK]:
        return [f"merged manifest minSdkVersion is {found or 'missing'}, expected {MIN_SDK}"]
    return []


def check_apk_manifest_dump(dump: str) -> list[str]:
    """Check the MERGED manifest inside the built APK (``aapt2 dump xmltree`` text)."""
    errors: list[str] = []
    for line in dump.splitlines():
        if "usesCleartextTraffic" in line and not re.search(
            r"=\s*(false|\(type 0x12\)0x0)\b", line
        ):
            errors.append("merged manifest enables cleartext traffic")
        if "networkSecurityConfig" in line:
            errors.append("merged manifest declares a networkSecurityConfig (may allow cleartext)")
        if "cleartextTrafficPermitted" in line and not re.search(
            r"=\s*(false|\(type 0x12\)0x0)\b", line
        ):
            errors.append("a network security config permits cleartext traffic")
    if 'package="com.sport.athlete"' not in dump:
        errors.append("merged manifest package is not com.sport.athlete")
    return errors + check_min_sdk(dump)


def check_patches(apk: Path) -> list[str]:
    """The patches of `patches/` are in the compiled code of the APK, not only in the sources."""
    with zipfile.ZipFile(apk) as archive:
        names = [n for n in archive.namelist() if re.fullmatch(r"classes\d*\.dex", n)]
        code = [archive.read(name) for name in names]
    if not code:
        return ["the APK has no compiled code (classes.dex)"]
    return [
        f"the patch of {library} is not in the APK (missing text: {marker})"
        for library, markers in PATCH_MARKERS.items()
        for marker in markers
        if not any(marker.encode() in dex for dex in code)
    ]


def check_release_signing(gradle_text: str) -> list[str]:
    match = re.search(r"release\s*\{(.*?)\n        \}", gradle_text, re.DOTALL)
    if not match or "signingConfig signingConfigs.debug" not in match.group(1):
        return ["generated release buildType no longer uses the template debug signing config"]
    return []


def normalize_fingerprint(value: str) -> str:
    return re.sub(r"[^0-9A-Fa-f]", "", value).upper()


_KEYTOOL_SHA256 = re.compile(
    r"^[ \t]*SHA256:[ \t]*([0-9A-Fa-f]{2}(?::[0-9A-Fa-f]{2}){31})[ \t]*$", re.M
)
_APKSIGNER_SHA256 = re.compile(
    r"^Signer #(\d+) certificate SHA-256 digest:[ \t]*([0-9A-Fa-f]{64})[ \t]*$", re.M
)


def parse_keytool_sha256(text: str) -> str:
    """Fingerprint of `keytool -list -v` output (lines are tab/space indented, CRLF on Windows)."""
    found = _KEYTOOL_SHA256.findall(text.replace("\r\n", "\n"))
    if len(found) != 1:
        raise ValueError("keytool output has no single SHA256 fingerprint line")
    return normalize_fingerprint(found[0])


def parse_apksigner_sha256(text: str) -> str:
    """Single signer digest from build-tools 36 `apksigner verify --print-certs` output."""
    found = _APKSIGNER_SHA256.findall(text.replace("\r\n", "\n"))
    if len(found) != 1 or found[0][0] != "1":
        raise ValueError(
            f"apksigner output is not the build-tools {BUILD_TOOLS_VERSION} single-signer layout"
        )
    return normalize_fingerprint(found[0][1])


def find_build_tools(android_home: str | None) -> Path:
    """Pinned build-tools directory with every required binary, or raise (before any build)."""
    if not android_home:
        raise ValueError("ANDROID_HOME is not set")
    directory = Path(android_home) / "build-tools" / BUILD_TOOLS_VERSION
    missing = [
        name
        for name in BUILD_TOOLS_BINARIES
        if not any((directory / f"{name}{ext}").is_file() for ext in ("", ".exe", ".bat"))
    ]
    if missing:
        raise ValueError(
            f"Android build-tools {BUILD_TOOLS_VERSION} not complete on this machine "
            f"(missing: {', '.join(missing)})"
        )
    return directory


def check_signer(fingerprint: str) -> list[str]:
    if normalize_fingerprint(fingerprint) != EXPECTED_SIGNER_SHA256:
        return ["APK signer SHA-256 differs from the stable Expo template debug key"]
    return []


def main(argv: list[str]) -> int:
    cmd = argv[1] if len(argv) > 1 else ""
    errors: list[str]
    if cmd == "expo":
        config = json.loads(Path(argv[2]).read_text(encoding="utf-8"))
        errors = check_expo_public(
            config, os.environ["EXPO_PUBLIC_API_URL"], os.environ["EXPO_PUBLIC_TELEMETRY_URL"]
        )
        errors += check_expo_build(
            config, os.environ["MOBILE_BUILD_NUMBER"], os.environ["SOURCE_SHA"]
        )
    elif cmd == "manifest":
        errors = check_manifest(Path(argv[2]).read_text(encoding="utf-8"))
        errors += check_release_signing(Path(argv[3]).read_text(encoding="utf-8"))
    elif cmd == "apk-min-sdk":
        errors = check_min_sdk(Path(argv[2]).read_text(encoding="utf-8"))
    elif cmd == "apk-manifest":
        dump = Path(argv[2]).read_text(encoding="utf-8")
        errors = check_apk_manifest_dump(dump)
        errors += check_version_code(dump, os.environ["MOBILE_BUILD_NUMBER"])
    elif cmd == "apk-patches":
        try:
            errors = check_patches(Path(argv[2]))
        except (OSError, zipfile.BadZipFile) as exc:
            errors = [f"the APK cannot be read: {exc}"]
    elif cmd == "signer":
        errors = check_signer(argv[2])
    elif cmd in ("keytool-signer", "apksigner-signer"):
        parse = parse_keytool_sha256 if cmd == "keytool-signer" else parse_apksigner_sha256
        try:
            errors = check_signer(parse(Path(argv[2]).read_text(encoding="utf-8")))
        except ValueError as exc:
            errors = [str(exc)]
    elif cmd == "build-tools":
        try:
            print(find_build_tools(os.environ.get("ANDROID_HOME")))
        except ValueError as exc:
            errors = [str(exc)]
        else:
            return 0
    else:
        print(
            "usage: driving_apk_verify.py expo|manifest|apk-manifest|apk-min-sdk|apk-patches|signer|keytool-signer|apksigner-signer|build-tools ...",
            file=sys.stderr,
        )
        return 2
    for error in errors:
        print(f"::error::{error}", file=sys.stderr)
    print(f"driving-apk {cmd}: {'FAIL' if errors else 'PASS'}")
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
