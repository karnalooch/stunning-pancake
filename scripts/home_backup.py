#!/usr/bin/env python3
"""The nightly backup of the home server: ``home_lab.py daily-backup`` (#726).

One run makes one encrypted backup with its manifest, the same as ``home_lab.py backup``, and
keeps a small status file that ``home_lab.py check`` shows. It removes no backup.

BACKUP_HOST_DISK names the mounted Windows disk that holds the virtual disk; "none" skips that
check on purpose, and an unset value is a refusal.

It does not start while a ride is being received: an open ride counts when it started, or the
server accepted points for it, in the last 15 minutes. A ride of a phone without a network
cannot be seen; an abandoned open ride does not hold the backup back.
"""

from __future__ import annotations

import json
import os
import re
import shutil
import signal
import subprocess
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
SECRET_NAMES = ("PASSWORD", "SECRET", "KEY", "TOKEN", "URL", "DSN")
UNFINISHED = ("*" + home_lab.PARTIAL_SUFFIX, ".4velo-backup-*.enc")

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


def reason(exc: BaseException) -> str:
    """The cause of a failure in one line, without the secrets of .env.home."""
    text = str(exc) or type(exc).__name__
    if isinstance(exc, subprocess.CalledProcessError):
        said = [line.strip() for line in str(exc.stderr or "").splitlines() if line.strip()]
        text = " | ".join(said[-3:]) or (
            f"a command ended with code {exc.returncode}; see journalctl -u 4velo-backup.service"
        )
    try:
        values = home_lab.read_home_environment()
    except (Exception, SystemExit):
        return type(exc).__name__
    for name, value in values.items():
        if len(value) >= 4 and any(word in name for word in SECRET_NAMES):
            text = text.replace(value, "***")
    return re.sub(r"://[^/\s@]+@", "://***@", text)[:300]


def database_number(sql: str) -> int:
    rows = home_lab._database_rows(home_lab.read_home_environment(), sql, 1)
    return int(rows[0][0])


def wait_for_quiet(database_wait: int, ride_wait: int, *, sleep=time.sleep, clock=time.monotonic) -> None:
    """Return when the database answers and no ride is being received; both waits are in minutes."""
    started = clock()
    failing_since = None
    pause = min(POLL_SECONDS, max(5, ride_wait * 60 // 36))
    while True:
        waited = clock() - started
        try:
            riding = database_number(ACTIVE_RIDES_SQL)
        except Exception as exc:
            # After a boot or a power cut the database may still be recovering.
            # Counted from the first of the errors in a row, not from the start of the run.
            failing_since = clock() if failing_since is None else failing_since
            if clock() - failing_since >= database_wait * 60:
                raise SystemExit(
                    f"The database did not answer within {database_wait} min: {reason(exc)}"
                ) from exc
            sleep(min(pause, 30))
            continue
        failing_since = None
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


def private(path: Path) -> None:
    """Only the owner reads it. A drive without permissions, or another owner, is left as it is."""
    try:
        if not path.is_symlink():
            path.chmod(0o700 if path.is_dir() else 0o600)
    except OSError as exc:
        print(f"WARNING: cannot restrict the permissions of {path.name}: {exc.strerror}")


def copy_checked(source: Path, target: Path) -> str:
    """Copy one file under its name and compare the sums. The text of a problem, or ''."""
    destination = target / source.name
    if destination.exists():
        if home_lab.file_sha256(destination) == home_lab.file_sha256(source):
            return ""
        return f"no second copy: another {destination.name} is already in {target}"
    partial = destination.with_name(destination.name + home_lab.PARTIAL_SUFFIX)
    try:
        shutil.copyfile(source, partial)
        private(partial)
        if home_lab.file_sha256(partial) != home_lab.file_sha256(source):
            return f"no second copy: {source.name} differs after copying"
        partial.replace(destination)
    finally:
        partial.unlink(missing_ok=True)
    return ""


def second_copy(artifact: Path, directory: str) -> str:
    """Copy the backup and its manifest and compare the sums. The text of a warning, or ''."""
    if not directory:
        return ""
    target = Path(directory)
    try:
        if not (target / SECOND_MARKER).is_file():
            return f"no second copy: {directory} has no {SECOND_MARKER} file (drive not attached?)"
        for source in (artifact, home_lab.manifest_path(artifact)):
            if problem := copy_checked(source, target):
                return problem
        # An earlier copy cut off between the two files gets its manifest now.
        for earlier in sorted(target.glob(f"4velo-home-*{home_lab.BACKUP_SUFFIX}")):
            original = home_lab.BACKUP_DIR / earlier.name
            manifest = home_lab.manifest_path(original)
            if (
                not home_lab.manifest_path(earlier).exists()
                and original.is_file() and manifest.is_file()
                and home_lab.file_sha256(earlier) == home_lab.file_sha256(original)
                and (problem := copy_checked(manifest, target))
            ):
                return problem
    except OSError as exc:
        return f"no second copy: {exc.strerror or type(exc).__name__}"
    return ""


def daily_backup() -> None:
    home_lab.require_environment()
    # The lock first: a second run must not touch the status of the one that is running.
    with home_lab.backup_lock():
        # Stays when the run is killed or the computer goes off: check shows it.
        write_status(running_since=now_text(), waiting="")
        for path in (home_lab.BACKUP_DIR, *home_lab.BACKUP_DIR.rglob("*")):
            if os.name != "nt":
                private(path)

        def stop(signum, frame):
            # An exception, so that the unfinished files are removed and the reason is kept.
            signal.signal(signal.SIGTERM, signal.SIG_IGN)
            raise SystemExit("Stopped by SIGTERM (computer going off, systemctl stop or the "
                             "time limit); the run did not finish")

        previous_handler = signal.signal(signal.SIGTERM, stop)
        try:
            minimum = number("BACKUP_MIN_FREE_GB", 10)
            host_disk = home_lab.home_env_value("BACKUP_HOST_DISK", "").strip()
            if not host_disk:
                raise SystemExit("BACKUP_HOST_DISK is not set in .env.home: give the mount point "
                                 "of the disk that holds ext4.vhdx, or none to skip that check")
            if host_disk.lower() == "none":
                host_disk = ""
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
                         last_error=reason(exc))
            raise
        finally:
            signal.signal(signal.SIGTERM, previous_handler)
        before = read_status()
        most = max(before.get("rides_most", before.get("rides", 0)), rides)
        rides_warning = ""
        if not rides:
            rides_warning = "the newest backup holds 0 rides"
        elif rides < most:
            rides_warning = f"the number of rides fell from {most} to {rides}"
        write_status(
            last_success_at=now_text(), rides=rides, rides_most=most, rides_warning=rides_warning,
            file=artifact.name, second_copy_warning=warning,
            host_disk_checked=bool(host_disk), running_since="", waiting="",
        )
        print(f"Daily backup done: {artifact.name}, {rides} rides")
        for text in (rides_warning, warning):
            if text:
                print(f"WARNING: {text}")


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
            lines.append("Daily backup: the Windows disk is not checked (BACKUP_HOST_DISK=none)")
        if status.get("rides_warning"):
            lines.append(f"WARNING: daily backup: {status['rides_warning']}")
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


def unfinished_lines() -> list[str]:
    """Files a killed run or a lost power supply left behind; none while a backup runs."""
    folders = [home_lab.BACKUP_DIR]
    if second := home_lab.home_env_value("BACKUP_SECOND_DIR", ""):
        folders.append(Path(second))
    files = sorted(
        str(path) for folder in folders for pattern in UNFINISHED for path in folder.glob(pattern)
    )
    if not files:
        return []
    try:
        with home_lab.backup_lock():
            pass
    except SystemExit:
        return []
    except OSError:
        pass
    return [f"WARNING: daily backup: {len(files)} unfinished file(s); if no backup or restore is "
            f"running, remove by hand: {', '.join(files[:5])}"]


def print_status() -> None:
    print("\n".join(status_lines(read_status(), datetime.now(UTC)) + unfinished_lines()))
