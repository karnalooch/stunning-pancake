"""Which server addresses the mobile app uses and which of them Tailscale Serve publishes.

Read from the sources, without importing home_lab (it needs packages the mobile CI job lacks).
Checked in both places where the two can drift apart: `test_mobile_platform_contract.py` runs
with every change of the app, `test_home_lab.py` with every change of the home lab.
"""

from __future__ import annotations

import ast
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PATHS_FILE = ROOT / "packages" / "api-client" / "src" / "paths.ts"
APP_SOURCES = ROOT / "mobile" / "src"

# Used by the app, but not published. Every entry says who needs it. An address that gets
# published, or that the app no longer uses, has to leave this list (a test checks that).
NOT_PUBLISHED: dict[str, str] = {
    "/api/users/register/": "Registration. Test accounts are created on the server.",
    "/api/auth/google/login/": "Sign-in with Google, switched off in the test builds.",
    "/api/auth/facebook/login/": "Sign-in with Facebook, switched off in the test builds.",
    "/api/users/push/register/": "Push token after signing in, no screen; a failure is silent.",
    "/api/users/departments/tree/": "First start: choosing a department.",
    "/api/users/departments/{}/self-join/": "First start: joining a department.",
    "/api/events/": "First start: joining the current event.",
    "/api/events/{}/join/": "First start: joining the current event.",
    "/core/notices/active/": (
        "Today: platform notices. The address lacks /api, so it is wrong on every server; "
        "/api/core/notices/active/ is published."
    ),
    "/api/events/city-hub/": "Old screens only: city hub, global leaderboard.",
    "/api/activities/leaderboard/{}/": "No screen calls it.",
    "/api/activities/leaderboard/{}/me/": "No screen calls it.",
    "/api/rewards/balance/": "Old screens only: marketplace.",
    "/api/rewards/pools/": "Old screens only: marketplace.",
    "/api/rewards/redeem/{}/": "Old screens only: marketplace.",
    "/api/activities/pois/": "Old screens only: map.",
    "/api/activities/wearables/sync/": "Old screens only: settings.",
    "/api/activities/wearables/strava/auth/": "Old screens only: settings.",
    "/api/activities/wearables/garmin/auth/": "Old screens only: settings.",
    "/api/llm/proxy/": "Voice coach; no screen starts it.",
    "/chat/completions": "Not our server: direct coach call, only with a key given in tests.",
}

_CATALOGUES = ("API_PATHS_FULL", "API_PATHS", "mobileActivityPaths")


def _template(path: str) -> str:
    """One form for an address with a variable part, without the query."""
    return re.sub(r"\$\{[^}]*\}", "{}", path).split("?")[0]


def catalogue() -> dict[tuple[str, str], str]:
    """(object, name) -> address, from packages/api-client."""
    text = PATHS_FILE.read_text(encoding="utf-8")
    found: dict[tuple[str, str], str] = {}
    for name in _CATALOGUES:
        block = re.search(rf"export const {name} = \{{(.*?)\n\}}", text, re.S)
        if block is None:
            raise ValueError(f"{name} not found in {PATHS_FILE.name}")
        entries = re.findall(r"^  (\w+):\s*(?:\([^)]*\)\s*=>\s*)?['`]([^'`]+)['`]", block[1], re.M)
        if len(entries) != len(re.findall(r"^  \w+:", block[1], re.M)):
            raise ValueError(f"{name}: an entry in a form this check cannot read")
        found.update({(name, key): _template(path) for key, path in entries})
    return found


def addresses_in(code: str, known: dict[tuple[str, str], str]) -> set[str]:
    """Server addresses one source file uses: from the catalogue or written out."""
    used: set[str] = set()
    for name, key in re.findall(r"\b(API_PATHS_FULL|API_PATHS|mobileActivityPaths)\s*\??\.\s*(\w+)", code):
        used.add(known[name, key])
    # Any other way of reading the catalogue would hide an address.
    if re.search(r"\b(?:API_PATHS_FULL|API_PATHS|mobileActivityPaths)\s*(?:\[|\)|;|=)", code):
        raise ValueError("read the address as API_PATHS_FULL.name, so that it can be checked")
    call = r"\.(?:get|post|put|patch|delete)\s*(?:<[^()]*>)?\(\s*['\"`](/[^'\"`]+)['\"`]"
    used.update(_template(path) for path in re.findall(call, code))
    whole = r"['\"`](?:\$\{\w+\})?(/(?:api|ws)/\w[^'\"`]*)['\"`]"
    used.update(_template(path) for path in re.findall(whole, code))
    return used


def app_addresses() -> dict[str, list[str]]:
    """Address -> files of the app that use it."""
    known = catalogue()
    used: dict[str, list[str]] = {}
    for file in sorted(APP_SOURCES.rglob("*.ts*")):
        for address in addresses_in(file.read_text(encoding="utf-8"), known):
            used.setdefault(address, []).append(file.relative_to(ROOT).as_posix())
    return used


def serve_routes() -> dict[int, tuple[str, tuple[str, ...]]]:
    tree = ast.parse((ROOT / "scripts" / "home_lab.py").read_text(encoding="utf-8"))
    for node in tree.body:
        if isinstance(node, ast.AnnAssign) and getattr(node.target, "id", "") == "SERVE_ROUTES":
            return ast.literal_eval(node.value)
    raise ValueError("SERVE_ROUTES not found in home_lab.py")


def is_published(address: str, routes: dict[int, tuple[str, tuple[str, ...]]]) -> bool:
    port = 8443 if address.startswith(("/api/telemetry/", "/ws/")) else 443
    return any(
        address == path or address.startswith(path.rstrip("/") + "/") for path in routes[port][1]
    )


def problems(
    used: dict[str, list[str]] | None = None,
    routes: dict[int, tuple[str, tuple[str, ...]]] | None = None,
) -> list[str]:
    used = app_addresses() if used is None else used
    routes = serve_routes() if routes is None else routes
    found = []
    for address, files in sorted(used.items()):
        if is_published(address, routes):
            if address in NOT_PUBLISHED:
                found.append(f"{address} is published: remove it from NOT_PUBLISHED")
        elif address not in NOT_PUBLISHED:
            found.append(
                f"{address} ({', '.join(files)}) would answer 404 in the home lab: add it to "
                "SERVE_ROUTES or, with a reason, to NOT_PUBLISHED"
            )
    found += [f"{a} is no longer used: remove it" for a in sorted(set(NOT_PUBLISHED) - set(used))]
    return found
