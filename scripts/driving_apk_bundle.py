"""Prove the endpoints inside the BUILT APK's Hermes bundle, per client role.

Expo `extra` is not what the clients read: they use `process.env.EXPO_PUBLIC_*`, which
Metro inlines into the JS bundle. `mobile/src/services/apiClient.ts` and
`gpsTelemetryUrl.ts` therefore export a probe constant of the form
`'4velo-endpoint:<role>=' + process.env.EXPO_PUBLIC_<X>`; Hermes folds it into ONE string
of the release bytecode (`4velo-endpoint:api=https://...`). This script disassembles
`assets/index.android.bundle` of the final APK with `hermesc -b -dump-bytecode` (full
strings are listed in the global string table) and requires:

* exactly one api probe, equal to the expected backend origin;
* exactly one telemetry probe, equal to the expected telemetry origin;
* both bare origins present too (the clients' own values).

A swapped build (backend address in the telemetry client or vice versa) fails even when
both addresses are in the bundle. Output never contains an endpoint.
"""

from __future__ import annotations

import os
import re
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

HBC_MAGIC = bytes.fromhex("c61fbc03")
PROBE_PREFIX = "4velo-endpoint:"
ROLES = ("api", "telemetry")
STRING_LINE = re.compile(r"^[si]\d+\[(?:ASCII|UTF-16)[^\]]*\]: (.*)$")


def parse_string_table(dump: str) -> list[str]:
    """Strings of the `Global String Table` section of `hermesc -dump-bytecode`."""
    strings: list[str] = []
    in_table = False
    for line in dump.splitlines():
        if line.startswith("Global String Table"):
            in_table = True
            continue
        if in_table:
            match = STRING_LINE.match(line)
            if match:
                strings.append(match.group(1))
            elif line.startswith(("Array Buffer", "Function<", "Debug filename")):
                break
    return strings


def check_roles(strings: list[str], api: str, telemetry: str) -> list[str]:
    errors: list[str] = []
    expected = {"api": api, "telemetry": telemetry}
    for role in ROLES:
        prefix = f"{PROBE_PREFIX}{role}="
        probes = [s for s in strings if s.startswith(prefix)]
        if len(probes) != 1:
            errors.append(f"expected exactly one {role} probe in the bundle, found {len(probes)}")
        elif probes[0] != prefix + expected[role]:
            errors.append(f"the {role} client in the bundle does not carry the {role} endpoint")
        if expected[role] not in strings:
            errors.append(f"the {role} endpoint is missing from the bundle string table")
    return errors


def extract_bundle(apk: Path, dest: Path) -> Path:
    with zipfile.ZipFile(apk) as archive:
        data = archive.read("assets/index.android.bundle")
    if data[:4] != HBC_MAGIC:
        raise ValueError("APK bundle is not Hermes bytecode")
    dest.write_bytes(data)
    return dest


def disassemble(hermesc: Path, bundle: Path) -> str:
    result = subprocess.run(
        [str(hermesc), "-b", "-dump-bytecode", str(bundle)],
        capture_output=True,
        text=True,
        check=False,
    )
    if result.returncode != 0 or "Global String Table" not in result.stdout:
        raise ValueError("hermesc could not disassemble the APK bundle")
    return result.stdout


def main(argv: list[str]) -> int:
    if len(argv) != 3:
        print("usage: driving_apk_bundle.py <apk> <hermesc>", file=sys.stderr)
        return 2
    api = os.environ.get("EXPO_PUBLIC_API_URL", "")
    telemetry = os.environ.get("EXPO_PUBLIC_TELEMETRY_URL", "")
    try:
        with tempfile.TemporaryDirectory() as tmp:
            bundle = extract_bundle(Path(argv[1]), Path(tmp) / "index.android.bundle")
            strings = parse_string_table(disassemble(Path(argv[2]), bundle))
        errors = check_roles(strings, api, telemetry) if api and telemetry else ["endpoints unset"]
    except (OSError, KeyError, ValueError, zipfile.BadZipFile) as exc:
        errors = [f"cannot inspect APK bundle: {type(exc).__name__}"]
    for error in errors:
        print(f"::error::{error}", file=sys.stderr)
    print(f"driving-apk bundle roles: {'FAIL' if errors else 'PASS'}")
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
