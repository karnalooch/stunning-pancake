#!/usr/bin/env python3
"""CI probe: the running home-lab stack behaves correctly behind a TLS-terminating proxy.

Simulates what Tailscale Serve does (TLS termination + `X-Forwarded-Proto: https` + the
original `Host`) against the real containers started with DEBUG=0 and an exact ALLOWED_HOSTS.
All host names are fictional. Exit code 0 only if every check passes.
"""

from __future__ import annotations

import http.client
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import home_lab  # noqa: E402

LAB_HOST = os.environ.get("HOME_LAB_PROBE_HOST", "lab.example.test")
BACKEND = ("127.0.0.1", 8000)
TELEMETRY = ("127.0.0.1", 8001)
FAILURES: list[str] = []


def request(address, method, path, headers=None, body=None):
    connection = http.client.HTTPConnection(*address, timeout=15)
    connection.request(method, path, body=body, headers=headers or {})
    response = connection.getresponse()
    response.read()
    result = (response.status, response.getheader("Location") or "")
    connection.close()
    return result


def check(name: str, ok: bool, detail: str) -> None:
    print(f"{'PASS' if ok else 'FAIL'}: {name} ({detail})")
    if not ok:
        FAILURES.append(name)


def main() -> int:
    proxied = {"Host": LAB_HOST, "X-Forwarded-Proto": "https"}
    login = json.dumps({"username": "nobody", "password": "wrong"})
    json_headers = {"Content-Type": "application/json"}

    status, _ = request(BACKEND, "GET", "/health/", {"Host": "127.0.0.1"})
    check("container/CLI health probe over plain HTTP, DEBUG=0", status == 200, str(status))

    status, _ = request(BACKEND, "GET", "/health/", {"Host": LAB_HOST})
    check("health path exempt from the https redirect", status == 200, str(status))

    status, _ = request(
        BACKEND, "POST", "/api/auth/token/", {**proxied, **json_headers}, login
    )
    check("login behind the proxy reaches the app (no redirect loop)", status == 401, str(status))

    status, location = request(
        BACKEND, "POST", "/api/auth/token/", {"Host": LAB_HOST, **json_headers}, login
    )
    check(
        "without X-Forwarded-Proto the redirect is still active (DEBUG=0)",
        status == 301 and location.startswith(f"https://{LAB_HOST}/"),
        f"{status} {location.split('/')[2] if location.count('/') > 2 else location}",
    )

    status, _ = request(
        BACKEND,
        "POST",
        "/api/auth/token/",
        {"Host": "evil.example.test", "X-Forwarded-Proto": "https", **json_headers},
        login,
    )
    check("a host outside ALLOWED_HOSTS is refused", status == 400, str(status))

    status, _ = request(TELEMETRY, "GET", "/api/telemetry/health")
    check("telemetry health", status == 200, str(status))

    rows = home_lab.parse_compose_ps(
        home_lab.run_capture(home_lab.compose_command("ps", "--format", "json"))
    )
    problems = home_lab.loopback_violations(rows)
    check("db, redis, panel and apps are published on loopback only", not problems, "; ".join(problems))

    print("ALL SERVE PROBES PASSED" if not FAILURES else f"FAILED: {', '.join(FAILURES)}")
    return 1 if FAILURES else 0


if __name__ == "__main__":
    raise SystemExit(main())
