"""Static wiring check: every mobile client reads each endpoint from ONE shared value.

The release-bundle probe (driving_apk_bundle.py) can only prove that the address bound to a
role is in the bundle. It cannot see a client that quietly reads the OTHER variable. So the
sources must satisfy a structural contract that is cheap to verify before the 30 minute
build:

* `process.env.EXPO_PUBLIC_API_URL` is read only in mobile/src/services/apiBaseUrl.ts
  (value + probe), `process.env.EXPO_PUBLIC_TELEMETRY_URL` only in gpsTelemetryUrl.ts;
* the probe and the exported value of a module use the SAME variable;
* every backend client (apiClient, socialAuth, LlmCoachService) imports API_BASE_URL from
  apiBaseUrl, and nothing else in mobile/src reads either variable.

Prints only module names, never endpoint values.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

SERVICES = "mobile/src/services"
API_MODULE = f"{SERVICES}/apiBaseUrl.ts"
TELEMETRY_MODULE = f"{SERVICES}/gpsTelemetryUrl.ts"
API_CLIENTS = (
    f"{SERVICES}/apiClient.ts",
    f"{SERVICES}/socialAuth.ts",
    f"{SERVICES}/LlmCoachService.ts",
)
API_ENV = "EXPO_PUBLIC_API_URL"
TELEMETRY_ENV = "EXPO_PUBLIC_TELEMETRY_URL"
SOURCE_SUFFIXES = {".ts", ".tsx", ".js", ".jsx"}


def env_reads(text: str, name: str) -> int:
    return len(re.findall(rf"process\.env\.{name}\b|process\.env\[\s*['\"]{name}['\"]\s*\]", text))


def check_sources(files: dict[str, str]) -> list[str]:
    """`files` maps repo-relative posix paths under mobile/src to their text."""
    errors: list[str] = []
    for env, owner in ((API_ENV, API_MODULE), (TELEMETRY_ENV, TELEMETRY_MODULE)):
        for path, text in sorted(files.items()):
            reads = env_reads(text, env)
            if path == owner:
                if reads != 2:
                    errors.append(f"{owner}: must read the endpoint exactly twice (value + probe)")
            elif reads:
                errors.append(f"{path}: reads the endpoint directly; use the shared module")
    api = files.get(API_MODULE, "")
    if not re.search(rf"API_BASE_URL\s*=\s*process\.env\.{API_ENV}\b", api):
        errors.append(f"{API_MODULE}: API_BASE_URL must come from the API endpoint variable")
    if not re.search(
        rf"API_ENDPOINT_ROLE_PROBE\s*=\s*'4velo-endpoint:api='\s*\+\s*process\.env\.{API_ENV}\b",
        api,
    ):
        errors.append(f"{API_MODULE}: the API probe must use the same endpoint variable")
    tel = files.get(TELEMETRY_MODULE, "")
    if not re.search(rf"TELEMETRY_URL\s*=\s*process\.env\.{TELEMETRY_ENV}\b", tel):
        errors.append(f"{TELEMETRY_MODULE}: TELEMETRY_URL must come from the telemetry variable")
    if not re.search(
        rf"TELEMETRY_ENDPOINT_ROLE_PROBE\s*=\s*'4velo-endpoint:telemetry='\s*\+\s*"
        rf"process\.env\.{TELEMETRY_ENV}\b",
        tel,
    ):
        errors.append(f"{TELEMETRY_MODULE}: the telemetry probe must use the same variable")
    for client in API_CLIENTS:
        text = files.get(client)
        if text is None:
            errors.append(f"{client}: missing")
        elif not re.search(
            r"import\s*\{[^}]*\bAPI_BASE_URL\b[^}]*\}\s*from\s*'\./apiBaseUrl'", text
        ):
            errors.append(f"{client}: must import API_BASE_URL from ./apiBaseUrl")
    return errors


def load_sources(repo: Path) -> dict[str, str]:
    root = repo / "mobile" / "src"
    files: dict[str, str] = {}
    for path in sorted(root.rglob("*")):
        if path.suffix in SOURCE_SUFFIXES and path.is_file():
            files[path.relative_to(repo).as_posix()] = path.read_text(encoding="utf-8")
    return files


def main(argv: list[str]) -> int:
    repo = Path(argv[1]) if len(argv) > 1 else Path(__file__).resolve().parent.parent
    errors = check_sources(load_sources(repo))
    for error in errors:
        print(f"::error::{error}", file=sys.stderr)
    print(f"driving-apk sources: {'FAIL' if errors else 'PASS'}")
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
