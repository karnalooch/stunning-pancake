#!/usr/bin/env python3
"""CI: does the code the home server runs still work after the new migrations?

The way back of a deployment without restoring a backup: the old commit runs, the new one is
deployed over its database and records rides, then the old commit is started again. One
folder switches between the commits, as on the server. At the end the new commit is deployed
again and gets a batch of points a second time. The deployment steps and the rollback with the
volume copy are the blocks of the Polish HOME_LAB page, fed to bash as an operator pastes
them. Invented data only; it uses the real
home lab project, so it runs only on a GitHub Actions runner without a home lab of its own.
"""

from __future__ import annotations

import os
import re
import secrets
import shutil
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
# The clone that step 8 makes next to the server folder.
CLONE = home_lab.ROOT.parent / "4velo-deploy"
PAGE = home_lab.ROOT / "docs" / "pl" / "operations" / "HOME_LAB.md"
# A copy old enough for the old code to remove it: nothing here may touch it.
PLANTED = LAB / "backups" / "home-lab" / "4velo-home-20200101-000000.dump.enc"
BLOCK = re.compile(r"^( *)<!-- drill:([a-z0-9-]+) -->\n\1```sh\n(.*?)^\1```$", re.M | re.S)
TENANT = "Drill City"
USER = "rider.rollback"
SERVICES = ("4velo_backend", "4velo_telemetry", "4velo_celery_worker", "4velo_celery_beat")
check = drill.check


def lab(*args: str, stdin: str | None = None) -> subprocess.CompletedProcess[str]:
    """A home lab command of whatever commit the lab folder has checked out."""
    return subprocess.run(
        [sys.executable, "scripts/home_lab.py", *args], cwd=LAB, input=stdin, text=True, check=True
    )


def doc_blocks(page: str) -> dict[str, str]:
    """The marked command blocks of a HOME_LAB page, without their list indentation."""
    blocks: dict[str, str] = {}
    for pad, name, body in BLOCK.findall(page.replace("\r\n", "\n")):
        if name in blocks:
            raise ValueError(f"two blocks are marked {name}")
        blocks[name] = "".join(line[len(pad):] or "\n" for line in body.splitlines(keepends=True))
    return blocks


def replaced(script: str, old: str, new: str, times: int = 1) -> str:
    """Change a name in a block for a case that has to stop; the block must hold it."""
    if script.count(old) != times:
        raise SystemExit(f"FAIL: {old!r} is in the block {script.count(old)} times, not {times}")
    return script.replace(old, new)


def paste(script: str) -> subprocess.CompletedProcess[str]:
    """Feed blocks to one bash in the server folder, without -e, like a paste into a terminal."""
    result = subprocess.run(["bash"], input=script, cwd=LAB, text=True, capture_output=True,
                            check=False, errors="replace")
    print(result.stdout + result.stderr, flush=True)
    return result


def said(result: subprocess.CompletedProcess[str], line: str) -> bool:
    return line in result.stdout.splitlines()


def stops(name: str, script: str, without: str, reason: str = "") -> None:
    """The block prints STOP, no line starting with `without`, and says why."""
    result = paste(script)
    went_on = any(line.startswith(without) for line in result.stdout.splitlines())
    check(name, said(result, "STOP") and not went_on and reason in result.stderr, result.stdout[-200:])


def backups() -> list[str]:
    return sorted(path.name for path in (CLONE / "backups" / "home-lab").glob("*.dump.enc"))


def container(service: str) -> str:
    return subprocess.run(
        ["docker", "ps", "-aq", "--no-trunc", "--filter", "label=com.docker.compose.project=4velo-home",
         "--filter", f"label=com.docker.compose.service={service}"],
        capture_output=True, text=True, check=True,
    ).stdout.strip()


def volumes() -> list[str]:
    return subprocess.run(["docker", "volume", "ls", "-q"], capture_output=True, text=True,
                          check=True).stdout.split()


def volume_content(volume: str) -> str:
    image = subprocess.run(["docker", "inspect", "-f", "{{.Config.Image}}", home_lab.DB_CONTAINER],
                           capture_output=True, text=True, check=True).stdout.strip()
    return subprocess.run(
        ["docker", "run", "--rm", "--user", "root", "--entrypoint", "sh", "-v", f"{volume}:/v:ro", image,
         "-c", "cd /v && find . -type f -exec sha256sum {} + | sort -k2 | sha256sum"],
        capture_output=True, text=True, check=True,
    ).stdout


def in_volume(volume: str, script: str) -> None:
    """Change a volume to set up a case."""
    image = subprocess.run(["docker", "inspect", "-f", "{{.Config.Image}}", home_lab.DB_CONTAINER],
                           capture_output=True, text=True, check=True).stdout.strip()
    subprocess.run(["docker", "run", "--rm", "--user", "root", "--entrypoint", "sh", "-v", f"{volume}:/v",
                    image, "-c", script], check=True)


def start_database() -> None:
    subprocess.run(["docker", "start", home_lab.DB_CONTAINER], check=True)
    for _ in range(150):
        ready = subprocess.run(["docker", "exec", home_lab.DB_CONTAINER, "sh", "-c",
                                'pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB"'], check=False)
        if ready.returncode == 0:
            return
        time.sleep(2)
    raise SystemExit("FAIL: the database did not start")


def stop_services() -> None:
    subprocess.run(["docker", "stop", "-t", "60", *SERVICES], check=True)


def switch(commit: str) -> None:
    drill.step(f"switch to {commit[:8]}")
    subprocess.run(["git", "-C", str(LAB), "checkout", "-q", "--detach", commit], check=True)
    lab("up")
    lab("check")


def checkout(commit: str) -> None:
    """Deployment steps 7, 9 and 11: stop the services, then the database, then switch."""
    stop_services()
    subprocess.run(["docker", "stop", "-s", "SIGINT", "-t", "300", home_lab.DB_CONTAINER], check=True)
    switch(commit)


def deploy(commit: str, blocks: dict[str, str]) -> None:
    """Steps 7 to 11 of the page, with the cases of steps 8 and 10 that have to stop."""
    PLANTED.parent.mkdir(parents=True, exist_ok=True)
    PLANTED.write_bytes(b"an old backup")
    # The old code removes by the time of the file, not by the date in its name.
    old = time.time() - 40 * 86400
    os.utime(PLANTED, (old, old))
    stop_services()

    drill.step("step 8")
    stops("step 8 stops for a shortened T", blocks["step8"].replace("<T>", commit[:8]),
          "Encrypted backup")
    check("no backup is made for a shortened T", backups() == [], str(backups()))
    shutil.rmtree(CLONE)
    before = (container("db"), container("redis"))
    result = paste(
        blocks["step8"].replace("<T>", commit)
        + blocks["step8-verify"].replace("<plik>", '"$(ls backups/home-lab/*.dump.enc)"')
        + blocks["step8-back"] + "pwd\n"
    )
    check("step 8 runs from the page", "STOP" not in result.stdout.splitlines()
          and "Backup verified" in result.stdout, result.stderr[-300:])
    check("step 8 leaves the backup in the clone", len(backups()) == 1, str(backups()))
    check("step 8 recreates no container", before == (container("db"), container("redis")) and all(before))
    check("step 8 ends in the server folder without .env.home in the clone",
          said(result, str(LAB.resolve())) and not (CLONE / ".env.home").exists())
    check("no backup is made or removed in the server folder", list(PLANTED.parent.iterdir()) == [PLANTED])

    drill.step("steps 9 and 10")
    check("step 9 stops the database cleanly", said(paste(blocks["step9"]), "DB STOP OK"))
    check("step 10 copies the volume", said(paste(blocks["step10"]), "COPY OK"))
    # A file the source does not have: a second copy over the first one would show.
    in_volume("4velo_pgdata_before_deploy", "echo kept > /v/drill-mark")
    copy = volume_content("4velo_pgdata_before_deploy")
    stops("step 10 refuses a target that is not empty", blocks["step10"], "COPY OK", "not empty")
    check("the refused copy stays as it was", volume_content("4velo_pgdata_before_deploy") == copy)
    in_volume("4velo_pgdata_before_deploy", "rm /v/drill-mark")
    stops("step 10 stops for a volume the database does not use",
          replaced(blocks["step10"], "4velo-home_pgdata_ha", "drill_no_such_volume", 2), "COPY OK")
    check("no empty volume appears under the wrong name", "drill_no_such_volume" not in volumes())
    empty = replaced(blocks["step10"], "-v 4velo-home_pgdata_ha:/from", "-v drill_empty:/from")
    stops("step 10 stops for an empty source",
          replaced(empty, "4velo_pgdata_before_deploy", "drill_empty_copy", 2), "COPY OK")
    switch(commit)


def copy_from_the_existing_clone(commit: str, blocks: dict[str, str]) -> None:
    """A backup after the rollback: the server folder holds the old code, the clone exists."""
    drill.step("backup from the existing clone")
    had = backups()
    result = paste(
        blocks["existing-clone"].replace("<T>", commit) + blocks["existing-clone-backup"]
        + blocks["step8-verify"].replace("<plik>", '"$(ls -t backups/home-lab/*.dump.enc | head -n1)"')
        + blocks["step8-back"]
    )
    check("the existing clone makes and verifies a backup", "STOP" not in result.stdout.splitlines()
          and "Backup verified" in result.stdout and len(backups()) == len(had) + 1, result.stderr[-300:])
    check("still no backup is made or removed in the server folder",
          list(PLANTED.parent.iterdir()) == [PLANTED])


def volume_rollback(blocks: dict[str, str]) -> None:
    """The second way back: the volume of before the deployment."""
    drill.step("rollback with the volume copy")
    stop_services()
    check("the database stops cleanly again", said(paste(blocks["step9"]), "DB STOP OK"))
    check("the current state is saved", said(paste(blocks["volume-save"]), "COPY OK"))
    restore = blocks["volume-restore"]

    def refuses(name: str, script: str, reason: str) -> None:
        current = volume_content("4velo-home_pgdata_ha")
        stops(name, script, "RESTORE OK", reason)
        check(f"{name}: nothing is deleted", volume_content("4velo-home_pgdata_ha") == current)

    in_volume("4velo_pgdata_after_deploy", "mv /v/.copy_ok /v/.copy_off")
    refuses("the restore refuses a copy without its mark", restore, "missing or incomplete")
    in_volume("4velo_pgdata_after_deploy", "mv /v/.copy_off /v/.copy_ok")

    start_database()
    before = rides()
    stops("the restore refuses a running database", restore, "RESTORE OK")
    check("the running database keeps its rides", rides() == before)
    check("the database stops after running", said(paste(blocks["step9"]), "DB STOP OK"))
    refuses("the restore refuses a copy older than the database", restore, "older than the database")

    subprocess.run(["docker", "volume", "rm", "4velo_pgdata_after_deploy"], check=True)
    check("the current state is saved again", said(paste(blocks["volume-save"]), "COPY OK"))
    refuses("the restore refuses a missing copy",
            replaced(restore, "4velo_pgdata_before_deploy:/from", "drill_missing:/from"),
            "missing or incomplete")
    check("the volume of before the deployment is restored", said(paste(restore), "RESTORE OK"))
    check("the restore can be repeated", said(paste(restore), "RESTORE OK"))
    in_volume("4velo-home_pgdata_ha", "rm /v/global/pg_control")
    check("an interrupted restore can be finished", said(paste(restore), "RESTORE OK"))
    switch(OLD_CODE)


def schema_errors() -> list[str]:
    logs = ""
    for name in SERVICES:
        result = subprocess.run(["docker", "logs", name], capture_output=True, text=True, check=True,
                                errors="replace")
        logs += result.stdout + result.stderr
    signs = ("UndefinedColumn", "UndefinedTable", "NotNullViolation", "UndefinedFunction", "IntegrityError")
    return [line for line in logs.splitlines() if any(sign in line for sign in signs)]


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
    blocks = doc_blocks(PAGE.read_text(encoding="utf-8"))
    # The server folder is an ordinary clone, as on the server.
    subprocess.run(["git", "clone", "-q", str(home_lab.ROOT), str(LAB)], check=True)
    subprocess.run(["git", "-C", str(LAB), "checkout", "-q", "--detach", OLD_CODE], check=True)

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

    rides_start, points_start = rides(), points()
    deploy(new_code, blocks)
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
    wrong = schema_errors()
    check("no schema errors in the logs of the old code", not wrong, str(wrong[:3]))
    copy_from_the_existing_clone(new_code, blocks)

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
    signal = subprocess.run(["docker", "inspect", "-f", "{{.Config.StopSignal}}", home_lab.DB_CONTAINER],
                            capture_output=True, text=True, check=True).stdout.strip()
    check("the database container is the one of the new code", signal == "SIGINT", signal)
    wrong = schema_errors()
    check("no schema errors in the logs of the new code", not wrong, str(wrong[:3]))

    volume_rollback(blocks)
    check("rides and points are those of before the deployment",
          (rides(), points()) == (rides_start, points_start), f"{len(rides())} rides")
    check("the restored database has the schema of before", applied() == [], str(applied()))
    rider = Rider(password)
    code, _ = rider.get(f"/api/activities/sessions/{first}/")
    check("the old code reads the restored database", code == 200, str(code))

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
