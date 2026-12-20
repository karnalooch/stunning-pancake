#!/usr/bin/env python3
"""CI: real-stack ride through the home-lab CLI commands (no mocks).

tenant -> test account (tenant_id set) -> login -> create ride -> telemetry token -> ingest a
few points -> upgrade of the points table from before the altitude -> durable finalize -> `verify-ride` PASS; then a newer empty ride must make
`verify-ride` fail. Requests mimic Tailscale Serve (TLS-terminating proxy headers). The
password is random, piped on stdin and never written anywhere. Host names are fictional.
"""

from __future__ import annotations

import base64
import json
import os
import secrets
import subprocess
import sys
import time
import urllib.error
import urllib.request
import uuid
from datetime import UTC, datetime

import home_lab

HERE = os.path.dirname(os.path.abspath(__file__))
HOME_LAB = [sys.executable, os.path.join(HERE, "home_lab.py")]
HOST = os.environ.get("HOME_LAB_PROBE_HOST", "lab.example.test")
BACKEND = "http://127.0.0.1:8000"
TELEMETRY = "http://127.0.0.1:8001"
TENANT = "CI Test City"
USER = "rider.ci"
FAILURES: list[str] = []


def check(name: str, ok: bool, detail: str = "") -> bool:
    print(f"{'PASS' if ok else 'FAIL'}: {name} {detail}".rstrip())
    if not ok:
        FAILURES.append(name)
    return ok


def cli(*args: str, stdin: str | None = None) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [*HOME_LAB, *args], input=stdin, text=True, capture_output=True, check=False
    )


def call(method: str, url: str, body=None, token: str | None = None, proxied: bool = True):
    headers = {"Content-Type": "application/json"}
    if proxied:
        headers |= {"Host": HOST, "X-Forwarded-Proto": "https"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    data = json.dumps(body).encode() if body is not None else None
    request = urllib.request.Request(url, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            raw = response.read()
            return response.status, json.loads(raw) if raw else {}
    except urllib.error.HTTPError as error:
        raw = error.read()
        try:
            return error.code, json.loads(raw)
        except ValueError:
            return error.code, {"raw": raw[:200].decode(errors="replace")}


def jwt_user_id(token: str | None) -> int | None:
    """`user_id` claim of a SimpleJWT access token (fallback when the profile omits the id)."""
    try:
        payload = token.split(".")[1]
        payload += "=" * (-len(payload) % 4)
        return int(json.loads(base64.urlsafe_b64decode(payload))["user_id"])
    except (AttributeError, IndexError, KeyError, ValueError):
        return None


def points_sql(sql: str) -> str:
    """Run SQL as the owner of the tables in the database of the Home Lab."""
    values = home_lab.read_home_environment()
    return subprocess.run(
        home_lab.compose_command(
            "exec", "-T", "db", "psql", "-U", values["POSTGRES_USER"], "-d", values["POSTGRES_DB"],
            "-v", "ON_ERROR_STOP=1", "-qAtc", sql,
        ),
        text=True, capture_output=True, check=True,
    ).stdout.strip()


def backend_value(expression: str) -> str:
    """Value of an expression on users.data_lifecycle, in the running backend and its database role."""
    result = subprocess.run(
        home_lab.compose_command(
            "exec", "-T", "backend", "python", "manage.py", "shell", "-c",
            f"from users import data_lifecycle as d; print({expression})",
        ),
        text=True, capture_output=True, check=False,
    )
    return (result.stdout.strip().splitlines() or [result.stderr[-200:]])[-1]


def check_altitude(activity_id: int, user_id: int) -> None:
    """The altitude is stored, and TimescaleDB gets the column without losing points."""
    where = f"FROM gps_points WHERE activity_id = {int(activity_id)}"
    altitudes = f"SELECT string_agg(coalesce(altitude_m::text, '-'), ' ' ORDER BY seq) {where}"
    stored = points_sql(altitudes)
    check("altitude stored, 0 and no value stay unknown", stored == "120.5 - - 121 122", stored)
    rows = f"d.retained_gps_rows_for_user({int(user_id)})"
    exported = backend_value(f"[r['altitude_m'] for r in {rows}]")
    check("altitude in the data export", exported == "[120.5, None, None, 121.0, 122.0]", exported)
    hypertable = points_sql(
        "SELECT count(*) FROM timescaledb_information.hypertables WHERE hypertable_name = 'gps_points'"
    )
    check("gps_points is a hypertable", hypertable == "1", hypertable)

    points_sql("ALTER TABLE gps_points DROP COLUMN altitude_m")
    digest = f"SELECT count(*), md5(string_agg(p::text, '|' ORDER BY seq)) FROM (SELECT * {where}) p"
    before = points_sql(digest)
    migrated = subprocess.run(
        home_lab.compose_command(
            "run", "--rm", "telemetry_migrate", profiles=(home_lab.BOOTSTRAP_PROFILE,)
        ),
        text=True, capture_output=True, check=False,
    )
    check("telemetry migration on a table with points", migrated.returncode == 0, migrated.stderr[-200:])
    columns = "time, device_id, user_id, lat, lon, speed_ms, accuracy_m, activity_id, seq"
    after = points_sql(digest.replace("SELECT * ", f"SELECT {columns} "))
    check("points unchanged by the migration", before.startswith("5|") and before == after, after)
    empty = points_sql(altitudes)
    check("old points have no altitude", empty == "- - - - -", empty)


def main() -> int:
    first = cli("create-tenant", TENANT)
    second = cli("create-tenant", TENANT)
    check("create-tenant", first.returncode == 0, first.stdout.strip())
    check(
        "create-tenant is safe to repeat",
        second.returncode == 0 and "already exists" in second.stdout,
        second.stdout.strip(),
    )

    missing = cli("create-test-account", "rider.notenant", "--password-stdin", stdin="x\n")
    check("create-test-account without --tenant is refused", missing.returncode != 0)
    unknown = cli(
        "create-test-account", "rider.ghost", "--tenant", "No Such City", "--password-stdin",
        stdin=secrets.token_urlsafe(24) + "\n",
    )
    check("create-test-account with an unknown tenant is refused", unknown.returncode != 0)

    password = secrets.token_urlsafe(24)
    created = cli(
        "create-test-account", USER, "--tenant", TENANT, "--password-stdin", stdin=password + "\n"
    )
    check("create-test-account", created.returncode == 0, created.stdout.strip())

    status, tokens = call("POST", f"{BACKEND}/api/auth/token/", {"username": USER, "password": password})
    access = tokens.get("access")
    check("login", status == 200 and bool(access), str(status))
    status, tenants = call("GET", f"{BACKEND}/api/users/tenants/public/")
    names = [t.get("name") for t in (tenants if isinstance(tenants, list) else tenants.get("results", []))]
    check("onboarding tenant list is not empty", TENANT in names, str(status))
    status, profile = call("GET", f"{BACKEND}/api/users/profile/", token=access)
    user_id = profile.get("id") or jwt_user_id(access)
    check("profile has tenant and id", status == 200 and bool(user_id), str(status))

    def new_ride() -> int | None:
        code, body = call(
            "POST",
            f"{BACKEND}/api/activities/sessions/",
            {"type": "BIKE", "start_time": datetime.now(UTC).isoformat()},
            access,
        )
        check("create ride (tenant context accepted)", code == 201 and "id" in body, f"{code} {body}")
        return body.get("id")

    activity_id = new_ride()
    if not activity_id:
        return 1
    code, issued = call("POST", f"{BACKEND}/api/activities/sessions/{activity_id}/telemetry-token/", token=access)
    ingest_token = issued.get("token")
    check("telemetry token", code == 200 and bool(ingest_token), str(code))

    now = time.time()
    packets = [
        {
            "device_id": "ci-device", "user_id": user_id, "lat": 52.0 + i * 0.0005,
            "lon": 21.0 + i * 0.0005, "speed_ms": 5.0, "accuracy_m": 5.0,
            "activity_id": activity_id, "timestamp": now + i, "seq": i + 1,
            "altitude_m": altitude,
        }
        for i, altitude in enumerate((120.5, 0, None, 121, 122))
    ]
    code, ack = call(
        "POST",
        f"{TELEMETRY}/api/telemetry/ingest/batch",
        {"packets": packets, "client_batch_id": str(uuid.uuid4()), "point_count": 5,
         "max_seq": 5, "activity_id": activity_id},
        ingest_token,
        proxied=False,
    )
    check("telemetry batch acknowledged", code in (201, 202), f"{code} {ack}")
    check_altitude(activity_id, user_id)
    code, done = call(
        "POST", f"{BACKEND}/api/activities/sessions/{activity_id}/finalize-durable/",
        {"distance": 220.0}, access,
    )
    check("durable finalize", code == 200, f"{code} {done if code != 200 else ''}")

    good = cli("verify-ride", USER)
    print(good.stdout.strip())
    check("verify-ride PASS for the finalized ride", good.returncode == 0, good.stderr.strip()[-200:])

    ride_line = f"{activity_id} | "
    for choice, listed in (((), True), (("--user", USER), True), (("--skip-user", USER), False)):
        delivery = cli("ride-delivery", *choice)
        print(delivery.stdout.strip())
        found = any(line.startswith(ride_line) for line in delivery.stdout.splitlines())
        check(
            f"ride-delivery {' '.join(choice[:1])}",
            delivery.returncode == 0 and found == listed and USER not in delivery.stdout,
            delivery.stderr.strip()[-200:],
        )
    typo = cli("ride-delivery", "--skip-user", "no.such.account")
    check("ride-delivery refuses an unknown account", typo.returncode != 0)

    # A newer ride with no points must not be rescued by the older good one.
    new_ride()
    bad = cli("verify-ride", USER)
    print(bad.stdout.strip())
    check("verify-ride FAILS when the latest ride is empty/unfinalized", bad.returncode != 0)

    # Last: the points, and the altitude in them, go away with the account.
    backend_value(f"d.delete_user_telemetry({int(user_id)})")
    left = points_sql(f"SELECT count(*) FROM gps_points WHERE user_id = {int(user_id)}")
    check("account deletion removes the points", left == "0", left)

    print("ALL RIDE E2E CHECKS PASSED" if not FAILURES else f"FAILED: {', '.join(FAILURES)}")
    return 1 if FAILURES else 0


if __name__ == "__main__":
    raise SystemExit(main())
