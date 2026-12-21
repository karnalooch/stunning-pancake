#!/usr/bin/env python3
"""CI: the nightly backup on a real database with invented rides (#726).

A good night, too little space, a failure, two runs at once and a missed night made up by the
systemd timer. It uses the real home lab project, so it runs only on a GitHub Actions runner
without a home lab of its own, and it installs the timer there.
"""

from __future__ import annotations

import getpass
import os
import subprocess
import sys
import time
from pathlib import Path

import db_restore_drill as drill
import home_backup
import home_lab

check = drill.check
UNIT = "4velo-backup"
SYSTEMD = "/etc/systemd/system"
STAMP = f"/var/lib/systemd/timers/stamp-{UNIT}.timer"
QUIET_SQL = """
UPDATE activities_activity SET start_time = now() - interval '2 days' WHERE end_time IS NULL;
UPDATE telemetry_ingest_receipts SET acked_at = now() - interval '1 day';
"""


def settings(**values: str) -> None:
    """Set values in .env.home, as an operator does."""
    lines = [
        line for line in home_lab.ENV_FILE.read_text(encoding="utf-8").splitlines()
        if line.split("=", 1)[0] not in values
    ]
    lines += [f"{name}={value}" for name, value in values.items()]
    home_lab.ENV_FILE.write_text("\n".join(lines) + "\n", encoding="utf-8")


def command(action: str) -> list[str]:
    return [sys.executable, "scripts/home_lab.py", action]


def lab(action: str) -> subprocess.CompletedProcess[str]:
    result = subprocess.run(command(action), cwd=home_lab.ROOT, capture_output=True, text=True,
                            check=False)
    print(result.stdout + result.stderr, flush=True)
    return result


def backups() -> list[Path]:
    return sorted(home_lab.BACKUP_DIR.glob("4velo-home-*.dump.enc"))


def refused(name: str, reason: str) -> None:
    before, success = backups(), home_backup.read_status().get("last_success_at")
    result = lab("daily-backup")
    check(name, result.returncode != 0 and reason in result.stderr, result.stderr.strip()[-200:])
    check(f"{name}: no new backup and the last success stays",
          backups() == before and home_backup.read_status().get("last_success_at") == success)
    # The services are not up in this drill, so check fails; the backup lines still have to show.
    shown = lab("check").stdout
    check(f"{name}: check shows the error", "WARNING: daily backup: last error" in shown
          and reason in shown)


def succeeded(name: str) -> str:
    count = len(backups())
    time.sleep(1.1)  # the file name holds the second
    result = lab("daily-backup")
    check(name, result.returncode == 0 and len(backups()) == count + 1, result.stderr.strip()[-200:])
    return result.stdout


def stopped_while_waiting() -> None:
    drill.step("stopped while waiting")
    settings(BACKUP_RIDE_WAIT_MINUTES="10")
    run = subprocess.Popen(command("daily-backup"), cwd=home_lab.ROOT)
    for _ in range(60):
        if home_backup.read_status().get("waiting"):
            break
        time.sleep(1)
    run.terminate()
    check("SIGTERM ends the run with an error", run.wait(timeout=60) != 0)
    check("check shows the SIGTERM", "Stopped by SIGTERM" in lab("check").stdout)
    settings(BACKUP_RIDE_WAIT_MINUTES="0")


def two_at_once() -> None:
    drill.step("two at once, while a ride is being received")
    settings(BACKUP_RIDE_WAIT_MINUTES="10")
    first = subprocess.Popen(command("daily-backup"), cwd=home_lab.ROOT)
    for _ in range(60):
        if home_backup.read_status().get("waiting"):
            break
        time.sleep(1)
    check("the first run waits for the ride", bool(home_backup.read_status().get("waiting"))
          and backups() == [])
    status = home_backup.read_status()
    second = lab("daily-backup")
    check("a second run is refused", second.returncode != 0
          and "Another backup is running" in second.stderr)
    check("the second run leaves the status of the first", home_backup.read_status() == status)
    manual = lab("backup")
    check("a manual backup is refused too", manual.returncode != 0
          and "Another backup is running" in manual.stderr and backups() == [])
    drill.sql(home_lab.home_env_value("POSTGRES_DB"), QUIET_SQL)
    check("the first run goes on when the ride is over", first.wait(timeout=300) == 0
          and len(backups()) == 1)
    settings(BACKUP_RIDE_WAIT_MINUTES="0")


def sudo(*args: str, stdin: str | None = None) -> None:
    subprocess.run(["sudo", *args], input=stdin, text=True, check=True,
                   stdout=subprocess.DEVNULL if stdin else None)


def missed_night() -> None:
    drill.step("the timer makes up a missed night")
    source = home_lab.ROOT / "infrastructure" / "home"
    service = (source / f"{UNIT}.service").read_text(encoding="utf-8")
    for place, value in (("@USER@", getpass.getuser()), ("@REPO@", str(home_lab.ROOT)),
                         ("@PYTHON@", sys.executable)):
        service = service.replace(place, value)
    sudo("tee", f"{SYSTEMD}/{UNIT}.service", stdin=service)
    sudo("install", "-m", "644", str(source / f"{UNIT}.timer"), f"{SYSTEMD}/")
    # The Python of this runner is not the system one and needs its library path.
    if libraries := os.environ.get("LD_LIBRARY_PATH"):
        sudo("mkdir", "-p", f"{SYSTEMD}/{UNIT}.service.d")
        sudo("tee", f"{SYSTEMD}/{UNIT}.service.d/runner.conf",
             stdin=f"[Service]\nEnvironment=LD_LIBRARY_PATH={libraries}\n")
    sudo("systemctl", "daemon-reload")
    try:
        count = len(backups())
        # A timer that never ran has nothing to make up.
        sudo("rm", "-f", STAMP)
        sudo("systemctl", "start", f"{UNIT}.timer")
        time.sleep(30)
        check("a newly installed timer waits for the night", len(backups()) == count)
        sudo("systemctl", "stop", f"{UNIT}.timer")
        # The last time it ran is three days ago: the computer was off since.
        sudo("touch", "-d", "3 days ago", STAMP)
        sudo("systemctl", "start", f"{UNIT}.timer")
        for _ in range(150):
            if len(backups()) > count and not home_backup.read_status().get("running_since"):
                break
            time.sleep(2)
        check("the missed night is made up at once", len(backups()) == count + 1,
              f"{len(backups())} backups")
        modes = {path.stat().st_mode & 0o777 for path in home_lab.BACKUP_DIR.glob("4velo-home-*")}
        check("the backups are readable by their owner only",
              modes == {0o600} and home_lab.BACKUP_DIR.stat().st_mode & 0o777 == 0o700, str(modes))
    finally:
        subprocess.run(["sudo", "systemctl", "stop", f"{UNIT}.timer"], check=False)
        subprocess.run(["sudo", "journalctl", "-u", f"{UNIT}.service", "--no-pager"], check=False)
        subprocess.run(["sudo", "rm", "-rf", f"{SYSTEMD}/{UNIT}.service", f"{SYSTEMD}/{UNIT}.timer",
                        f"{SYSTEMD}/{UNIT}.service.d", STAMP], check=False)
        subprocess.run(["sudo", "systemctl", "daemon-reload"], check=False)


def main() -> None:
    drill.refuse_outside_a_throwaway_runner()
    home_lab.initialize()
    database = home_lab.home_env_value("POSTGRES_DB")
    home_lab.apply_migrations()
    drill.seed(database)
    settings(BACKUP_MIN_FREE_GB="1", BACKUP_DATABASE_WAIT_MINUTES="0", BACKUP_RIDE_WAIT_MINUTES="0",
             BACKUP_HOST_DISK="none")

    drill.step("a ride is being received")
    result = lab("daily-backup")
    check("no backup during a ride", result.returncode != 0
          and "A ride is still being received" in result.stderr and backups() == [])

    stopped_while_waiting()
    two_at_once()

    drill.step("a good night")
    rides = int(drill.sql(database, "SELECT count(*) FROM activities_activity;")[0])
    status = home_backup.read_status()
    check("the status holds the time and the rides",
          bool(status.get("last_success_at")) and status.get("rides") == rides, str(status))
    shown = lab("check").stdout
    check("check shows the last success", f"{rides} rides" in shown
          and "older than" not in shown)
    check("the Windows disk is named as not checked", "BACKUP_HOST_DISK is not set" in shown)
    check("the backup restores", "Backup verified" in subprocess.run(
        [*command("verify-restore"), str(backups()[-1])], cwd=home_lab.ROOT, capture_output=True,
        text=True, check=False).stdout)

    page = (home_lab.ROOT / "docs" / "pl" / "operations" / "HOME_LAB.md").read_text("utf-8")
    probe = next(line for line in page.splitlines() if line.startswith("processes=$(docker top"))
    check("the documented look for pg_dump finds none after the backup", subprocess.run(
        ["bash", "-c", probe], capture_output=True, text=True, check=False
    ).stdout.strip() == "NO PG_DUMP")

    drill.step("too little space")
    settings(BACKUP_MIN_FREE_GB="1000000")
    refused("a full disk is refused", "Too little space")
    settings(BACKUP_MIN_FREE_GB="1", BACKUP_HOST_DISK="/mnt/no-such-drive")
    refused("a host disk that is not mounted is refused", "not a mounted drive")
    settings(BACKUP_HOST_DISK="/")
    succeeded("a mounted host disk with room is accepted")
    settings(BACKUP_HOST_DISK="")
    refused("an unset host disk is refused", "BACKUP_HOST_DISK is not set")
    settings(BACKUP_HOST_DISK="none")

    drill.step("unfinished files")
    half = home_lab.BACKUP_DIR / "4velo-home-half.dump.enc.partial"
    half.touch()
    check("check shows an unfinished file", "unfinished file(s)" in lab("check").stdout)
    half.unlink()

    drill.step("a failure")
    subprocess.run(["docker", "stop", "-s", "SIGINT", home_lab.DB_CONTAINER], check=True)
    refused("a stopped database is an error", "did not answer")
    drill.compose("up", "-d", "--wait", "db")

    drill.step("a second folder")
    second = home_lab.ROOT.parent / "second-copy"
    second.mkdir()
    settings(BACKUP_SECOND_DIR=str(second))
    check("a folder without its marker is a warning",
          "WARNING: no second copy" in succeeded("the backup is made without the second folder")
          and list(second.iterdir()) == [])
    check("check shows the warning", "WARNING: daily backup: no second copy" in lab("check").stdout)
    (second / home_backup.SECOND_MARKER).touch()
    succeeded("a backup with a second folder")
    newest = backups()[-1]
    check("the second copy has the same sums", all(
        home_lab.file_sha256(second / path.name) == home_lab.file_sha256(path)
        for path in (newest, home_lab.manifest_path(newest))
    ))

    before = backups()
    missed_night()
    check("no backup was ever removed", set(before) <= set(backups()) and len(before) == 4,
          str(len(backups())))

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
