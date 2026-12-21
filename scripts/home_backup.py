#!/usr/bin/env python3
"""The nightly backup of the home server: ``home_lab.py daily-backup`` (#726).

One run makes one encrypted backup with its manifest, the same as ``home_lab.py backup``, and
keeps a small status file that ``home_lab.py check`` shows. It removes no backup.

It does not start while a ride is being received: an open ride counts when it started, or the
server accepted points for it, in the last 15 minutes. A ride of a phone without a network
cannot be seen; an abandoned open ride does not hold the backup back.
"""

from __future__ import annotations

import json
import shutil
import time
from datetime import UTC, datetime
from pathlib import Path

import home_lab

STATUS_NAME = "daily-backup-status.json"
# Put by a person into the second folder; without it the folder is not the intended drive.
SECOND_MARKER = ".4velo-backup-target"
QUIET_MINUTES = 15
STALE_HOURS = 48
POLL_SECONDS = 300

ACTIVE_RIDES_SQL = f"""
SELECT count(*) FROM activities_activity a
 WHERE a.end_time IS NULL AND (
       a.start_time > now() - interval '{QUIET_MINUTES} minutes'
    OR EXISTS (SELECT 1 FROM telemetry_ingest_receipts r
                WHERE r.activity_id = a.id
                  AND r.acked_at > now() - interval '{QUIET_MINUTES} minutes'));
"""


def status_path() -> Path:
    return home_lab.BACKUP_DIR / STATUS_NAME


def read_status() -> dict:
    try:
        status = json.loads(status_path().read_text(encoding="utf-8"))
    except FileNotFoundError:
        return {}
    except (OSError, ValueError):
        return {"last_error": "the status file cannot be read"}
    return status if isinstance(status, dict) else {"last_error": "the status file cannot be read"}


def write_status(**changes) -> None:
    status = {**read_status(), **changes}
    path = status_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    partial = path.with_name(path.name + home_lab.PARTIAL_SUFFIX)
    partial.write_text(json.dumps(status, indent=2) + "\n", encoding="utf-8")
    partial.replace(path)


def now_text() -> str:
    return datetime.now(UTC).isoformat(timespec="seconds")


def number(name: str, default: int) -> int:
    value = home_lab.home_env_value(name, str(default))
    if not value.isdigit():
        raise SystemExit(f"{name} in .env.home must be a whole number")
    return int(value)


def database_number(sql: str) -> int:
    rows = home_lab._database_rows(home_lab.read_home_environment(), sql, 1)
    return int(rows[0][0])


def wait_for_quiet(database_wait: int, ride_wait: int, *, sleep=time.sleep, clock=time.monotonic) -> None:
    """Return when the database answers and no ride is being received; both waits are in minutes."""
    started = clock()
    pause = min(POLL_SECONDS, max(5, ride_wait * 60 // 36))
    while True:
        waited = clock() - started
        try:
            riding = database_number(ACTIVE_RIDES_SQL)
        except Exception as exc:
            # After a boot or a power cut the database may still be recovering.
            if waited >= database_wait * 60:
                raise SystemExit(f"The database did not answer within {database_wait} min") from exc
            sleep(min(pause, 30))
            continue
        if not riding:
            return
        if waited >= ride_wait * 60:
            raise SystemExit(f"A ride is still being received after {ride_wait} min; no backup made")
        print(f"A ride is being received; next look in {pause} s", flush=True)
        write_status(waiting="a ride is being received")
        sleep(pause)


def check_space(database_bytes: int, minimum_gb: int, host_disk: str) -> None:
    """Refuse when a folder the backup grows has less than the minimum plus one database."""
    needed = minimum_gb * 1024**3 + database_bytes
    folders = [("the backup folder", home_lab.BACKUP_DIR)]
    if host_disk:
        # An unmounted drive leaves an empty folder on the virtual disk: not the host disk.
        if not Path(host_disk).is_mount():
            raise SystemExit(f"BACKUP_HOST_DISK {host_disk} is not a mounted drive; no backup made")
        folders.append(("the Windows disk", Path(host_disk)))
    for label, folder in folders:
        free = shutil.disk_usage(folder).free
        if free < needed:
            raise SystemExit(
                f"Too little space on {label}: {free / 1024**3:.1f} GB free, "
                f"{needed / 1024**3:.1f} GB needed; no backup made"
            )


def second_copy(artifact: Path, directory: str) -> str:
    """Copy the backup and its manifest and compare the sums. The text of a warning, or ''."""
    if not directory:
        return ""
    target = Path(directory)
    try:
        if not (target / SECOND_MARKER).is_file():
            return f"no second copy: {directory} has no {SECOND_MARKER} file (drive not attached?)"
        for source in (artifact, home_lab.manifest_path(artifact)):
            destination = target / source.name
            partial = destination.with_name(destination.name + home_lab.PARTIAL_SUFFIX)
            if destination.exists():
                return f"no second copy: {destination.name} is already in {directory}"
            try:
                shutil.copyfile(source, partial)
                if home_lab.file_sha256(partial) != home_lab.file_sha256(source):
                    return f"no second copy: {source.name} differs after copying"
                partial.replace(destination)
            finally:
                partial.unlink(missing_ok=True)
    except OSError as exc:
        return f"no second copy: {exc.strerror or type(exc).__name__}"
    return ""


def daily_backup() -> None:
    home_lab.require_environment()
    # The lock first: a second run must not touch the status of the one that is running.
    with home_lab.backup_lock():
        # Stays when the run is killed or the computer goes off: check shows it.
        write_status(running_since=now_text(), waiting="")
        try:
            minimum = number("BACKUP_MIN_FREE_GB", 10)
            host_disk = home_lab.home_env_value("BACKUP_HOST_DISK", "")
            wait_for_quiet(number("BACKUP_DATABASE_WAIT_MINUTES", 45),
                           number("BACKUP_RIDE_WAIT_MINUTES", 180))
            check_space(database_number("SELECT pg_database_size(current_database());"),
                        minimum, host_disk)
            artifact = home_lab.write_backup()
            manifest = home_lab.read_manifest(artifact)
            if manifest is None or manifest["sha256"] != home_lab.file_sha256(artifact):
                raise SystemExit("The new backup does not match its manifest")
            rides = sum(line.startswith("ride ") for line in manifest["lines"])
            warning = second_copy(artifact, home_lab.home_env_value("BACKUP_SECOND_DIR", ""))
        except (Exception, SystemExit) as exc:
            write_status(running_since="", waiting="", last_error_at=now_text(),
                         last_error=f"{exc}"[:300] or type(exc).__name__)
            raise
        write_status(
            last_success_at=now_text(), rides=rides, file=artifact.name, second_copy_warning=warning,
            host_disk_checked=bool(host_disk), running_since="", waiting="",
        )
        print(f"Daily backup done: {artifact.name}, {rides} rides")
        if warning:
            print(f"WARNING: {warning}")


def status_lines(status: dict, now: datetime) -> list[str]:
    """What ``check`` prints about the daily backup."""
    success = status.get("last_success_at")
    if not success:
        lines = ["WARNING: daily backup: no successful run is recorded"]
    else:
        age = (now - datetime.fromisoformat(success)).total_seconds() / 3600
        lines = [f"Daily backup: last success {success} ({age:.0f} h ago), {status.get('rides')} rides"]
        if age > STALE_HOURS:
            lines.append(f"WARNING: the last successful daily backup is older than {STALE_HOURS} hours")
        if not status.get("host_disk_checked"):
            lines.append("Daily backup: the Windows disk is not checked (BACKUP_HOST_DISK is not set)")
        if status.get("second_copy_warning"):
            lines.append(f"WARNING: daily backup: {status['second_copy_warning']}")
    if since := status.get("running_since"):
        waiting = status.get("waiting")
        lines.append(f"WARNING: daily backup: a run started {since} has not finished "
                     f"({waiting or 'in progress or interrupted'})")
    if error := status.get("last_error"):
        when = status.get("last_error_at", "")
        newer = not success or when >= success
        lines.append(f"{'WARNING: ' if newer else ''}daily backup: last error {when}: {error}")
    return lines


def print_status() -> None:
    print("\n".join(status_lines(read_status(), datetime.now(UTC))))
