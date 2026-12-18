"""Fail-closed checks of the resolved Expo config and generated Android project.

Used by the manual driving-APK workflow. Prints only booleans/fingerprints, never the
endpoint values (the repository and Actions logs are public).
"""

from __future__ import annotations

import json
import os
import re
import sys
from pathlib import Path

from driving_apk_inputs import EndpointError, normalize_endpoint

# SHA-256 of the committed Expo template debug keystore (androiddebugkey). The generated
# release build is signed with it, so every build shares one signing identity and can
# update the previous install in place.
EXPECTED_SIGNER_SHA256 = "FAC61745DC0903786FB9EDE62A962B399F7348F0BB6F899B8332667591033B9C"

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


def check_manifest(manifest_text: str) -> list[str]:
    errors: list[str] = []
    for match in re.finditer(r"android:usesCleartextTraffic\s*=\s*\"([^\"]*)\"", manifest_text):
        if match.group(1).lower() != "false":
            errors.append("AndroidManifest enables cleartext traffic")
    if "networkSecurityConfig" in manifest_text:
        errors.append("AndroidManifest declares a custom networkSecurityConfig")
    return errors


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
    return errors


def check_release_signing(gradle_text: str) -> list[str]:
    match = re.search(r"release\s*\{(.*?)\n        \}", gradle_text, re.DOTALL)
    if not match or "signingConfig signingConfigs.debug" not in match.group(1):
        return ["generated release buildType no longer uses the template debug signing config"]
    return []


def normalize_fingerprint(value: str) -> str:
    return re.sub(r"[^0-9A-Fa-f]", "", value).upper()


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
    elif cmd == "manifest":
        errors = check_manifest(Path(argv[2]).read_text(encoding="utf-8"))
        errors += check_release_signing(Path(argv[3]).read_text(encoding="utf-8"))
    elif cmd == "apk-manifest":
        errors = check_apk_manifest_dump(Path(argv[2]).read_text(encoding="utf-8"))
    elif cmd == "signer":
        errors = check_signer(argv[2])
    else:
        print("usage: driving_apk_verify.py expo|manifest|apk-manifest|signer ...", file=sys.stderr)
        return 2
    for error in errors:
        print(f"::error::{error}", file=sys.stderr)
    print(f"driving-apk {cmd}: {'FAIL' if errors else 'PASS'}")
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
