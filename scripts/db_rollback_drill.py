#!/usr/bin/env python3
"""CI: does the code the home server runs still work after the new migrations?

The way back of a deployment without restoring a backup: the old commit runs, the new one is
deployed over its database and records rides, then the old commit is started again. One
folder switches between the commits, as on the server. At the end the new commit is deployed
again and gets a batch of points a second time. Invented data only; it uses the real
home lab project, so it runs only on a GitHub Actions runner without a home lab of its own.
"""

from __future__ import annotations

import os
import secrets
import subprocess
import sys
import time
import uuid
from datetime import UTC, datetime
from pathlib import Path

import db_restore_drill as drill
import home_lab
import home_lab_ride_e2e as api

# What the server runs today (S). Another commit there needs this drill run again with it.
OLD_CODE = "419e85c6"
MIGRATIONS = ("users.0024_user_tokens_revoked_at", "activities.0043_city_rankings_without_strava")
LAB = home_lab.ROOT.parent / "rollback-lab"
TENANT = "Drill City"
USER = "rider.rollback"
SERVICES = ("4velo_backend", "4velo_telemetry", "4velo_celery_worker", "4velo_celery_beat")
check = drill.check


def lab(*args: str, stdin: str | None = None) -> subprocess.CompletedProcess[str]:
    """A home lab command of whatever commit the lab folder has checked out."""
    return subprocess.run(
        [sys.executable, "scripts/home_lab.py", *args], cwd=LAB, input=stdin, text=True, check=True
    )


def checkout(commit: str) -> None:
    """Deployment steps 7, 9 and 11: stop the services, then the database, then switch."""
    drill.step(f"switch to {commit[:8]}")
    subprocess.run(["docker", "stop", "-t", "60", *SERVICES], check=True)
    subprocess.run(["docker", "stop", "-s", "SIGINT", "-t", "300", home_lab.DB_CONTAINER], check=True)
    subprocess.run(["git", "-C", str(LAB), "checkout", "-q", "--detach", commit], check=True)
    lab("up")
    lab("check")


def rows(script: str) -> list[str]:
    return drill.sql(home_lab.home_env_value("POSTGRES_DB"), script)


def rides() -> list[str]:
    return rows("SELECT id || ' ' || coalesce(end_time::text, 'open') || ' ' || distance "
                "FROM activities_activity ORDER BY id;")


def points() -> dict[int, str]:
    lines = rows(
        "SELECT activity_id || ' ' || count(*) || ' ' || md5(string_agg(concat_ws(',', time, seq, "
        "lat, lon, altitude_m), '|' ORDER BY seq)) FROM gps_points GROUP BY activity_id;"
    )
    return {int(line.split()[0]): line.split(" ", 1)[1] for line in lines}


def applied() -> list[str]:
    names = ", ".join(f"'{name}'" for name in MIGRATIONS)
    return rows(f"SELECT app || '.' || name FROM django_migrations "
                f"WHERE app || '.' || name IN ({names}) ORDER BY 1;")


class Rider:
    """What the phone does, over HTTP."""

    def __init__(self, password: str) -> None:
        code, tokens = api.call("POST", f"{api.BACKEND}/api/auth/token/",
                                {"username": USER, "password": password})
        check("login", code == 200, str(code))
        self.access, self.refresh = tokens.get("access"), tokens.get("refresh")
        self.user_id = api.jwt_user_id(self.access)

    def get(self, path: str):
        return api.call("GET", f"{api.BACKEND}{path}", token=self.access)

    def start(self) -> int:
        code, body = api.call("POST", f"{api.BACKEND}/api/activities/sessions/",
                              {"type": "BIKE", "start_time": datetime.now(UTC).isoformat()},
                              self.access)
        check("start a ride", code == 201, f"{code}")
        return body["id"]

    def send(self, ride: int, first_seq: int) -> dict:
        """Send five new points; returns the batch, so it can be sent once more."""
        now = time.time()
        packets = [
            {"device_id": "drill-phone", "user_id": self.user_id, "lat": 52 + seq * 5e-5,
             "lon": 21 + seq * 5e-5, "speed_ms": 6.0, "accuracy_m": 5.0, "activity_id": ride,
             "timestamp": now + seq, "seq": seq, "altitude_m": 100 + seq}
            for seq in range(first_seq, first_seq + 5)
        ]
        batch = {"packets": packets, "client_batch_id": str(uuid.uuid4()), "point_count": 5,
                 "max_seq": first_seq + 4, "activity_id": ride}
        code, _ = self.post(ride, batch)
        check(f"points of ride {ride} acknowledged", code in (201, 202), f"{code}")
        return batch

    def post(self, ride: int, batch: dict):
        _, issued = api.call(
            "POST", f"{api.BACKEND}/api/activities/sessions/{ride}/telemetry-token/", token=self.access
        )
        return api.call("POST", f"{api.TELEMETRY}/api/telemetry/ingest/batch", batch,
                        issued.get("token"), proxied=False)

    def finish(self, ride: int) -> None:
        code, answer = api.call(
            "POST", f"{api.BACKEND}/api/activities/sessions/{ride}/finalize-durable/",
            {"distance": 120.0}, self.access,
        )
        check(f"finish ride {ride}", code == 200, f"{code} {answer if code != 200 else ''}")


def rankings_refresh() -> str:
    """What the background task does with the view that migration 0043 rebuilds."""
    result = subprocess.run(
        ["docker", "exec", "4velo_celery_worker", "python", "manage.py", "shell", "-c",
         "from activities.tasks import refresh_city_rankings_mv as r; r(); print('refreshed')"],
        capture_output=True, text=True, check=False,
    )
    return "refreshed" if result.returncode == 0 else (result.stderr.strip().splitlines() or ["?"])[-1]


def main() -> None:
    drill.refuse_outside_a_throwaway_runner()
    new_code = subprocess.run(["git", "rev-parse", "HEAD"], cwd=home_lab.ROOT, check=True,
                              capture_output=True, text=True).stdout.strip()
    subprocess.run(["git", "worktree", "add", "-q", "--detach", str(LAB), OLD_CODE],
                   cwd=home_lab.ROOT, check=True)

    drill.step(f"old code {OLD_CODE}")
    lab("init")
    environment = (LAB / ".env.home").read_text(encoding="utf-8")
    environment = "\n".join(
        "DEBUG=0" if line.startswith("DEBUG=")
        else f"ALLOWED_HOSTS=localhost,127.0.0.1,backend,{api.HOST}" if line.startswith("ALLOWED_HOSTS=")
        else line
        for line in environment.splitlines()
    ) + "\n"
    for folder in (LAB, home_lab.ROOT):
        (folder / ".env.home").write_text(environment, encoding="utf-8")
    lab("up")
    lab("create-tenant", TENANT)
    password = secrets.token_urlsafe(24)
    lab("create-test-account", USER, "--tenant", TENANT, "--password-stdin", stdin=password + "\n")
    rider = Rider(password)
    first = rider.start()
    rider.send(first, 1)
    rider.finish(first)
    check("old schema: the new migrations are absent", applied() == [], str(applied()))

    checkout(new_code)
    check("new code applied both migrations", len(applied()) == 2, str(applied()))
    rider = Rider(password)
    second = rider.start()
    rider.send(second, 1)
    rider.finish(second)
    open_ride = rider.start()
    rider.send(open_ride, 1)
    rides_before, points_before = rides(), points()
    rankings_new = rankings_refresh()

    checkout(OLD_CODE)
    drill.step("old code on the new schema")
    check("the migrations stay applied", len(applied()) == 2, str(applied()))
    time.sleep(20)
    states = subprocess.run(
        ["docker", "inspect", "-f", "{{.Name}} {{.State.Status}} {{.RestartCount}}", *SERVICES],
        capture_output=True, text=True, check=True,
    ).stdout.split("\n")
    states = [line for line in states if line]
    check("services run without a restart", all(line.endswith(" running 0") for line in states),
          str(states))
    check("rides and points are all there", (rides(), points()) == (rides_before, points_before),
          f"{len(rides())} rides")

    code, renewed = api.call("POST", f"{api.BACKEND}/api/auth/token/refresh/",
                             {"refresh": rider.refresh})
    check("a phone logged in under the new code stays logged in", code == 200, str(code))
    rider.access = renewed.get("access", rider.access)
    code, listed = rider.get("/api/activities/sessions/")
    listed = listed if isinstance(listed, list) else listed.get("results", [])
    seen = {entry.get("id") for entry in listed}
    check("the list of rides holds every ride", code == 200 and seen >= {first, second, open_ride},
          f"{code} {sorted(seen)}")
    for ride in (first, second, open_ride):
        code, _ = rider.get(f"/api/activities/sessions/{ride}/")
        check(f"ride {ride} can be read", code == 200, str(code))

    rider.send(open_ride, 6)
    rider.finish(open_ride)
    last = rider.start()
    rider.send(last, 1)
    rider.finish(last)
    after = points()
    check("one ride more than before", len(rides()) == len(rides_before) + 1, str(len(rides())))
    check("earlier rides keep their points",
          all(after[ride] == points_before[ride] for ride in (first, second)))
    counts = {ride: int(after[ride].split()[0]) for ride in (first, second, open_ride, last)}
    check("number of points per ride", list(counts.values()) == [5, 5, 10, 5], str(counts))
    check("no ride is left open", not any(" open " in line for line in rides()))
    lab("verify-ride", USER)
    check("verify-ride of the old code passes", True)
    lab("create-test-account", "rider.later", "--tenant", TENANT, "--password-stdin",
        stdin=secrets.token_urlsafe(24) + "\n")
    check("old code can create an account", True)
    rankings_old = rankings_refresh()
    check("refresh of the city rankings behaves as under the new code", rankings_old == rankings_new,
          f"new: {rankings_new} | old: {rankings_old}")
    logs = "".join(
        subprocess.run(["docker", "logs", name], capture_output=True, text=True, check=True,
                       errors="replace").stdout
        + subprocess.run(["docker", "logs", name], capture_output=True, text=True, check=True,
                         errors="replace").stderr
        for name in SERVICES
    )
    wrong = [line for line in logs.splitlines()
             if any(sign in line for sign in ("UndefinedColumn", "UndefinedTable", "NotNullViolation",
                                              "UndefinedFunction", "IntegrityError"))]
    check("no schema errors in the logs of the old code", not wrong, str(wrong[:3]))

    # A phone whose acknowledgement got lost sends the same batch again, after the redeployment.
    kept = rider.start()
    batch = rider.send(kept, 1)
    rides_old, points_old = rides(), points()
    checkout(new_code)
    drill.step("new code again")
    check("rides and points survive the second deployment", (rides(), points()) == (rides_old, points_old),
          f"{len(rides())} rides")
    rider = Rider(password)
    code, answer = rider.post(kept, batch)
    check("the same batch is accepted again", code == 202 and answer.get("deduped") is True,
          f"{code} deduped={answer.get('deduped')}")
    check("the repeated batch adds no points", points() == points_old)
    rider.send(kept, 6)
    rider.finish(kept)
    check("the ride goes on under the new code", points()[kept].split()[0] == "10", points()[kept])

    drill.step("summary")
    lines = [f"| {'PASS' if ok else 'FAIL'} | {name} | {detail} |" for name, ok, detail in drill.RESULTS]
    table = "\n".join(["| | check | detail |", "|--|--|--|", *lines])
    print(table)
    if summary := os.environ.get("GITHUB_STEP_SUMMARY"):
        Path(summary).write_text(table + "\n", encoding="utf-8")
    if not all(ok for _, ok, _ in drill.RESULTS):
        sys.exit(1)


if __name__ == "__main__":
    main()
