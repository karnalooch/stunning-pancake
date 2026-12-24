#!/usr/bin/env python3
"""CI: real-stack ride through the home-lab CLI commands (no mocks).

tenant -> test account (tenant_id set) -> login -> create ride -> telemetry token -> ingest a
few points -> upgrade of the points table from before the altitude -> durable finalize -> `verify-ride` PASS; then a newer empty ride must make
`verify-ride` fail; an unfinished ride of 60 days outlives the daily purge and is finished
(CI only: the purge covers the whole database); the daily purge is switched off as in the
rollback of docs/security/T72_DATA_LIFECYCLE_CONTRACT.md. Requests mimic Tailscale Serve (TLS-terminating proxy headers). The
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


def backend_run(*command: str) -> str:
    """Output of a command in the backend container; a failed command fails the proof."""
    return subprocess.run(
        home_lab.compose_command("exec", "-T", "backend", *command),
        text=True, capture_output=True, check=True,
    ).stdout.strip()


def backend_shell(code: str) -> str:
    return backend_run("python", "manage.py", "shell", "-c", code)


def explain_purge() -> str:
    """The plan of the purge, as the backend role with the scope of the job."""
    code = """
from django.db import connection
from django.utils import timezone
from core.rls import global_owner_context
from users import data_lifecycle as d
with global_owner_context(), connection.cursor() as cursor:
    cursor.execute("EXPLAIN " + d.PURGE_SQL, d.purge_cutoffs(timezone.now()))
    print("\\n".join(row[0] for row in cursor.fetchall()))
"""
    return backend_shell(code)


COUNT_UNFINISHED = """
from django.db import connection
from core.rls import global_owner_context
with global_owner_context(), connection.cursor() as cursor:
    cursor.execute('''SELECT count(*) FROM activities_activity a WHERE a.end_time IS NULL AND (
        EXISTS (SELECT 1 FROM gps_points p WHERE p.activity_id = a.id
                AND p.time < now() - make_interval(days => 30))
        OR EXISTS (SELECT 1 FROM telemetry_ingest_receipts r WHERE r.activity_id = a.id
                AND r.acked_at < now() - make_interval(days => 30)))''')
    print(cursor.fetchone()[0])
"""


def check_retention(activity_id: int, user_id: int, finish) -> None:
    """The purge on a hypertable with many chunks: an unfinished ride of 60 days stays whole."""
    if os.environ.get("GITHUB_ACTIONS") != "true":
        check("retention purge runs only on the database of CI", False)
        return
    ride = int(activity_id)
    # A chunk refuses an UPDATE of the time out of its range, so the points are written anew.
    columns = "device_id, user_id, lat, lon, speed_ms, accuracy_m, activity_id, seq, altitude_m"
    points_sql(
        f"INSERT INTO gps_points (time, {columns}) SELECT time - interval '60 days', {columns}"
        f" FROM gps_points WHERE activity_id = {ride};"
        f"DELETE FROM gps_points WHERE activity_id = {ride} AND time > now() - interval '30 days';"
        "UPDATE telemetry_ingest_receipts SET acked_at = acked_at - interval '60 days'"
        f" WHERE activity_id = {ride};"
        "INSERT INTO gps_points (time, device_id, user_id, lat, lon)"
        f" SELECT now() - n * interval '7 days', 'ci-old', {int(user_id)}, 52, 21"
        " FROM generate_series(0, 20) n"
    )
    counted = backend_shell(COUNT_UNFINISHED).splitlines()[-1]
    check("the unfinished ride with old data is counted before a rollback", counted == "1", counted)
    chunks = (
        "SELECT {} FROM timescaledb_information.chunks WHERE hypertable_name = 'gps_points'"
        " AND range_end {} now() - interval '30 days'"
    )
    old = int(points_sql(chunks.format("count(*)", "<")))
    fresh = points_sql(chunks.format("string_agg(chunk_name, ' ')", ">=") + " AND range_start > now() - interval '30 days'").split()
    check("the points lie in many chunks", old > 10 and len(fresh) > 0, f"old={old} fresh={len(fresh)}")
    plan = explain_purge()
    print(plan)
    check("the purge does not read fresh chunks", "Delete on" in plan and not any(f"{name} " in plan for name in fresh))

    done = subprocess.run(
        home_lab.compose_command("exec", "-T", "backend", "python", "manage.py", "enforce_data_retention"),
        text=True, capture_output=True, check=False,
    )
    check("retention command", done.returncode == 0, (done.stdout + done.stderr[-300:]).strip())
    left = points_sql(
        f"SELECT (SELECT count(*) FROM gps_points WHERE activity_id = {ride}),"
        f" (SELECT count(*) FROM telemetry_ingest_receipts WHERE activity_id = {ride}),"
        " (SELECT count(*) FROM gps_points WHERE device_id = 'ci-old')"
    )
    # Of 0, 7, 14, 21, 28, 35... days five are younger than 30.
    check("an unfinished ride of 60 days stays, other old points go", left == "5|1|5", left)
    code, body = finish(ride)
    check("the unfinished ride of 60 days can be finished", code == 200, f"{code} {body if code != 200 else ''}")


def wait_for(read, wanted: str, seconds: int = 120) -> str:
    """The last value of ``read``, as soon as it is the wanted one or the time is over."""
    deadline = time.monotonic() + seconds
    while (value := read()) != wanted and time.monotonic() < deadline:
        time.sleep(2)
    return value


def check_purge_switched_off() -> None:
    """Steps 2-4 of the rollback in T72, with the commands given there (step 1: check_retention)."""
    if os.environ.get("GITHUB_ACTIONS") != "true":
        check("the daily purge is switched off only in CI", False)
        return
    entry = "FROM django_celery_beat_periodictask WHERE name = 'privacy-data-retention-daily'"
    task = "from django_celery_beat.models import PeriodicTask as T; {}"
    get = "T.objects.get(name='privacy-data-retention-daily')"
    enabled = wait_for(lambda: points_sql(f"SELECT enabled {entry}"), "t")
    check("the daily purge is on at first", enabled == "t", enabled)

    backend_shell(task.format(f"t = {get}; t.enabled = False; t.save()"))
    changed = points_sql(f"SELECT date_changed {entry}")
    subprocess.run(
        home_lab.compose_command("restart", "celery_beat"), text=True, capture_output=True, check=True
    )
    # Beat writes its entries at every start: without that the restart would prove nothing.
    written = wait_for(lambda: points_sql(f"SELECT date_changed > '{changed}' {entry}"), "t")
    check("the restarted beat wrote the entry again", written == "t", written)
    after = backend_shell(task.format(f"print({get}.enabled)")).splitlines()[-1]
    check("the daily purge is still off after the restart", after == "False", after)

    check_purge_nowhere_but_unacked("before", "0")
    leave_purge_of_a_dead_worker()
    check_purge_nowhere_but_unacked("after the worker died", "1")


def inspect_workers(state: str) -> str:
    """What the workers answer; nothing when none of them runs."""
    return subprocess.run(
        home_lab.compose_command("exec", "-T", "backend", "celery", "-A", "core", "inspect", state),
        text=True, capture_output=True, check=False,
    ).stdout.strip()


def unacked_purges() -> str:
    return backend_shell(
        "from core.celery import app; c = app.connection_for_read().default_channel.client; "
        "print(sum(b'enforce_data_retention' in v for v in c.hvals('unacked')))"
    ).splitlines()[-1]


def check_purge_nowhere_but_unacked(when: str, unacked: str) -> None:
    count = (
        "from core.celery import app; "
        "print(app.connection_for_read().default_channel.queue_declare('default').message_count)"
    )
    left = wait_for(lambda: backend_shell(count).splitlines()[-1], "0")
    check(f"{when}: no task waits in the default queue", left == "0", left)
    # In the order a task goes through them, so that it cannot slip by between two reads.
    for state in ("reserved", "active"):
        shown = inspect_workers(state)
        check(
            f"{when}: the purge is not {state} in a worker that answers",
            ": OK" in shown and "enforce_data_retention" not in shown,
            shown[-300:],
        )
    found = unacked_purges()
    check(f"{when}: purges not confirmed: {unacked}", found == unacked, found)


def leave_purge_of_a_dead_worker() -> None:
    """A worker is killed in the middle of the purge, which a lock on the points holds up."""
    values = home_lab.read_home_environment()
    lock = subprocess.Popen(
        home_lab.compose_command(
            "exec", "-T", "db", "psql", "-U", values["POSTGRES_USER"], "-d", values["POSTGRES_DB"],
            "-c", "BEGIN; LOCK TABLE gps_points IN EXCLUSIVE MODE; SELECT pg_sleep(600)",
        ),
        stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    locked = (
        "SELECT count(*) FROM pg_locks WHERE relation = 'gps_points'::regclass"
        " AND mode = 'ExclusiveLock' AND granted"
    )
    try:
        check("the points are locked", wait_for(lambda: points_sql(locked), "1") == "1")
        backend_shell("from users.tasks import enforce_data_retention as t; t.apply_async()")
        running = wait_for(lambda: str("enforce_data_retention" in inspect_workers("active")), "True")
        check("a running purge is active", running == "True", running)
        found = unacked_purges()
        check("a running purge is not confirmed", found == "1", found)
        for action in ("kill", "start"):
            subprocess.run(
                home_lab.compose_command(action, "celery_worker"),
                text=True, capture_output=True, check=True,
            )
    finally:
        points_sql(
            "SELECT pg_terminate_backend(pid) FROM pg_stat_activity"
            " WHERE query LIKE '%pg_sleep(600)%' AND pid <> pg_backend_pid()"
        )
        lock.wait(timeout=30)
    answers = wait_for(lambda: str(": OK" in inspect_workers("active")), "True")
    check("the worker answers again", answers == "True", answers)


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

    def telemetry_token(ride: int) -> str | None:
        code, issued = call("POST", f"{BACKEND}/api/activities/sessions/{ride}/telemetry-token/", token=access)
        check("telemetry token", code == 200 and bool(issued.get("token")), str(code))
        return issued.get("token")

    def send_points(ride: int, token: str | None) -> None:
        now = time.time()
        packets = [
            {
                "device_id": "ci-device", "user_id": user_id, "lat": 52.0 + i * 0.0005,
                "lon": 21.0 + i * 0.0005, "speed_ms": 5.0, "accuracy_m": 5.0,
                "activity_id": ride, "timestamp": now + i, "seq": i + 1,
                "altitude_m": altitude,
            }
            for i, altitude in enumerate((120.5, 0, None, 121, 122))
        ]
        code, ack = call(
            "POST",
            f"{TELEMETRY}/api/telemetry/ingest/batch",
            {"packets": packets, "client_batch_id": str(uuid.uuid4()), "point_count": 5,
             "max_seq": 5, "activity_id": ride},
            token,
            proxied=False,
        )
        check("telemetry batch acknowledged", code in (201, 202), f"{code} {ack}")

    def finish(ride: int):
        return call(
            "POST", f"{BACKEND}/api/activities/sessions/{ride}/finalize-durable/",
            {"distance": 220.0}, access,
        )

    activity_id = new_ride()
    if not activity_id:
        return 1
    ingest_token = telemetry_token(activity_id)

    send_points(activity_id, ingest_token)
    check_altitude(activity_id, user_id)
    code, done = finish(activity_id)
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

    waiting = new_ride()
    if not waiting:
        return 1
    send_points(waiting, telemetry_token(waiting))
    check_retention(waiting, user_id, finish)
    check_purge_switched_off()

    # Last: the points, and the altitude in them, go away with the account.
    backend_value(f"d.delete_user_telemetry({int(user_id)})")
    left = points_sql(
        f"SELECT (SELECT count(*) FROM gps_points WHERE user_id = {int(user_id)}),"
        f" (SELECT count(*) FROM telemetry_ingest_receipts WHERE user_id = {int(user_id)})"
    )
    check("account deletion removes the points and receipts", left == "0|0", left)

    print("ALL RIDE E2E CHECKS PASSED" if not FAILURES else f"FAILED: {', '.join(FAILURES)}")
    return 1 if FAILURES else 0


if __name__ == "__main__":
    raise SystemExit(main())
