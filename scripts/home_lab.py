#!/usr/bin/env python3
"""Operate the isolated 4VELO home lab through Docker Compose."""

from __future__ import annotations

import argparse
import getpass
import hashlib
import http.client
import io
import json
import os
import posixpath
import re
import secrets
import shlex
import statistics
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path

from backup_crypto import (
    decode_key,
    decrypt_file_to_stream,
    encrypt_stream,
    generate_key,
    verify_file,
)

ROOT = Path(__file__).resolve().parents[1]
ENV_FILE = ROOT / ".env.home"
ENV_TEMPLATE = ROOT / ".env.home.example"
BACKUP_DIR = ROOT / "backups" / "home-lab"
EVIDENCE_DIR = BACKUP_DIR / "evidence"
PROJECT = "4velo-home"
BASE_COMPOSE_FILE = ROOT / "docker-compose.yml"
HOME_COMPOSE_FILE = ROOT / "docker-compose.home.yml"
BOOTSTRAP_PROFILE = "bootstrap"
RECOVERY_DATABASE = "4velo_restore_check"
DB_CONTAINER = "4velo_db"
# PGDATA of the pinned timescaledb-ha image; the named volume must be mounted exactly here.
DB_DATA_PATH = "/home/postgres/pgdata/data"
BACKUP_RETENTION_DAYS = 30
# The live database drops raw points and receipts after this many days (T72).
RAW_POINTS_DAYS = 30
BACKUP_SUFFIX = ".dump.enc"
# Written after the artifact has been read back: what the database held at the moment of the dump.
MANIFEST_SUFFIX = ".manifest.enc"
PARTIAL_SUFFIX = ".partial"
# So many checked backups stay, however old they are.
CHECKED_BACKUPS_KEPT = 3
# One line per ride and kind of data, so that one ride cannot make up for another.
FINGERPRINT_SQL = """
SELECT 'ride ' || id || ' ' || md5(a::text) FROM activities_activity a ORDER BY id;
SELECT 'points ' || coalesce(activity_id::text, '-') || ' n=' || count(*) || ' ' || min(time)
       || ' ' || max(time) || ' ' || md5(string_agg(p::text, '|' ORDER BY time, seq, device_id))
  FROM gps_points p GROUP BY activity_id ORDER BY activity_id;
SELECT 'receipts ' || activity_id || ' n=' || count(*) || ' max_seq=' || max(max_seq) || ' '
       || md5(string_agg(r::text, '|' ORDER BY client_batch_id))
  FROM telemetry_ingest_receipts r GROUP BY activity_id ORDER BY activity_id;
SELECT 'sequence ' || schemaname || '.' || sequencename || ' ' || coalesce(last_value::text, '-')
  FROM pg_sequences WHERE schemaname IN ('public', 'telemetry') ORDER BY 1;
-- Every table of the application, whole: the lines above only name rides.
SELECT format(
         'SELECT %L || count(*) || '' '' || coalesce(md5(string_agg(md5(t::text), '''' '
         'ORDER BY md5(t::text))), ''-'') FROM %I.%I t',
         'table ' || n.nspname || '.' || c.relname || ' n=', n.nspname, c.relname)
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
 WHERE n.nspname IN ('public', 'telemetry') AND c.relkind IN ('r', 'p') AND NOT c.relispartition
   AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_class'::regclass
                   AND d.objid = c.oid AND d.deptype = 'e')
 ORDER BY n.nspname, c.relname
\\gexec
SELECT 'rls ' || c.oid::regclass || ' ' || c.relrowsecurity || ' ' || c.relforcerowsecurity
  FROM pg_class c WHERE c.relrowsecurity ORDER BY 1;
SELECT 'policy ' || schemaname || '.' || tablename || '.' || policyname || ' '
       || md5(concat_ws('|', cmd, roles::text, qual, with_check))
  FROM pg_policies ORDER BY 1;
"""
CORE_SERVICES = (
    "db",
    "redis",
    "backend",
    "telemetry",
    "global_admin",
    "celery_worker",
    "celery_beat",
)
HEALTH_ENDPOINTS = (
    ("backend", "http://127.0.0.1:8000/health/"),
    ("telemetry", "http://127.0.0.1:8001/api/telemetry/health"),
    ("global_admin", "http://127.0.0.1:3001/"),
)
# The panel reaches the API through its own address (infrastructure/home/admin-nginx.conf.template).
# Without that proxy the same address gives the page of the panel instead of JSON.
PANEL_PORT = 3001
PANEL_HOSTS = (f"127.0.0.1:{PANEL_PORT}", f"localhost:{PANEL_PORT}", "127.0.0.1", "localhost")
PANEL_API_PROBE = "/api/users/tenants/public/"
PANEL_CLOSED_PATHS = ("/api/docs/", "/api/schema/")
# What the app asks for. Switched on, the server never answers it with 404.
UPDATES_MANIFEST = "/api/mobile-updates/proby/manifest/"
UPDATES_HEADERS = {
    "Host": "127.0.0.1",
    "X-Forwarded-Proto": "https",
    "expo-protocol-version": "1",
    "expo-platform": "android",
    "expo-runtime-version": "0.0.1",
}
UPDATES_SETTINGS = ("MOBILE_UPDATES_ENABLED", "MOBILE_UPDATES_HOST_DIR")
STOP_BACKEND = "To stop them now, stop the backend: docker stop -t 60 4velo_backend (HOME_LAB.md)."
T87_REQUIRED_EXACT_ENV = {
    "TELEMETRY_INGEST_JWT_REQUIRED": "1",
    "TELEMETRY_INGEST_AUDIENCE_REQUIRED": "1",
    "TELEMETRY_INGEST_QUEUE": "0",
    "RLS_RUNTIME_ROLE_GUARD": "1",
    "RUN_DEMO_SEED": "0",
}
T87_SECRET_ENV_NAMES = (
    "DB_PASSWORD",
    "ADMIN_PASSWORD",
    "SECRET_KEY",
    "TELEMETRY_INGEST_JWT_SECRET",
    "BACKUP_ENCRYPTION_KEY",
)
P3_RECOVERY_EXPECTED_COUNTS = {
    "tenants": 2,
    "users": 4,
    "departments": 2,
    "memberships": 4,
    "activities": 2,
    "audit_logs": 2,
    "gps_points": 6,
    "telemetry_receipts": 2,
}

P3_RECOVERY_SNAPSHOT_SQL = r"""
SELECT jsonb_build_object(
    'tenants', COALESCE((
        SELECT jsonb_agg(to_jsonb(row_data)) FROM (
            SELECT id::text AS id, name, is_active
            FROM users_tenant
            WHERE id IN (
                '5a7cba35-33d2-4f89-9ca8-621fdd06a001'::uuid,
                '5a7cba35-33d2-4f89-9ca8-621fdd06b002'::uuid
            )
            ORDER BY id
        ) AS row_data
    ), '[]'::jsonb),
    'users', COALESCE((
        SELECT jsonb_agg(to_jsonb(row_data)) FROM (
            SELECT username, role, tenant_id::text AS tenant_id, is_active
            FROM users_user
            WHERE username LIKE 'p3-recovery-%'
            ORDER BY username
        ) AS row_data
    ), '[]'::jsonb),
    'departments', COALESCE((
        SELECT jsonb_agg(to_jsonb(row_data)) FROM (
            SELECT d.name, d.tenant_id::text AS tenant_id, d.department_type,
                   d.is_active, u.username AS moderator
            FROM users_department d
            LEFT JOIN users_user u ON u.id = d.moderator_id
            WHERE d.name IN ('P3 Recovery Department A', 'P3 Recovery Department B')
            ORDER BY d.name
        ) AS row_data
    ), '[]'::jsonb),
    'memberships', COALESCE((
        SELECT jsonb_agg(to_jsonb(row_data)) FROM (
            SELECT u.username, d.name AS department, d.tenant_id::text AS tenant_id
            FROM users_userdepartment ud
            JOIN users_user u ON u.id = ud.user_id
            JOIN users_department d ON d.id = ud.department_id
            WHERE u.username LIKE 'p3-recovery-%'
              AND d.name IN ('P3 Recovery Department A', 'P3 Recovery Department B')
            ORDER BY u.username, d.name
        ) AS row_data
    ), '[]'::jsonb),
    'activities', COALESCE((
        SELECT jsonb_agg(to_jsonb(row_data)) FROM (
            SELECT a.external_id, u.username, a.tenant_id::text AS tenant_id, a.type,
                   extract(epoch FROM a.start_time)::bigint AS start_epoch,
                   extract(epoch FROM a.end_time)::bigint AS end_epoch,
                   a.distance, extract(epoch FROM a.duration)::bigint AS duration_seconds,
                   a.is_verified, a.verification_score,
                   ST_AsEWKT(a.route_path) AS route_path,
                   a.route_fingerprint
            FROM activities_activity a
            JOIN users_user u ON u.id = a.user_id
            WHERE a.external_id IN ('P3-RECOVERY-A', 'P3-RECOVERY-B')
            ORDER BY a.external_id
        ) AS row_data
    ), '[]'::jsonb),
    'audit_logs', COALESCE((
        SELECT jsonb_agg(to_jsonb(row_data)) FROM (
            SELECT al.action, actor.username AS actor, target.username AS target,
                   al.tenant_id, al.details, al.ip_address::text AS ip_address,
                   al.status_code, extract(epoch FROM al.timestamp)::bigint AS timestamp_epoch
            FROM users_auditlog al
            LEFT JOIN users_user actor ON actor.id = al.impersonator_id
            LEFT JOIN users_user target ON target.id = al.target_user_id
            WHERE al.action LIKE 'P3_RECOVERY_%'
            ORDER BY al.action
        ) AS row_data
    ), '[]'::jsonb),
    'gps_points', COALESCE((
        SELECT jsonb_agg(to_jsonb(row_data)) FROM (
            SELECT a.external_id, u.username, g.device_id, g.seq,
                   extract(epoch FROM g.time)::bigint AS time_epoch,
                   g.lat, g.lon, g.speed_ms, g.accuracy_m
            FROM gps_points g
            JOIN activities_activity a ON a.id = g.activity_id
            JOIN users_user u ON u.id = g.user_id
            WHERE g.device_id IN ('p3-recovery-device-a', 'p3-recovery-device-b')
            ORDER BY a.external_id, g.seq, g.time
        ) AS row_data
    ), '[]'::jsonb),
    'telemetry_receipts', COALESCE((
        SELECT jsonb_agg(to_jsonb(row_data)) FROM (
            SELECT r.client_batch_id, a.external_id, u.username,
                   r.point_count, r.persisted_count, r.dropped_privacy,
                   r.max_seq, r.payload_fingerprint,
                   extract(epoch FROM r.acked_at)::bigint AS acked_epoch
            FROM telemetry_ingest_receipts r
            JOIN activities_activity a ON a.id = r.activity_id
            JOIN users_user u ON u.id = r.user_id
            WHERE r.client_batch_id IN ('p3-recovery-batch-a', 'p3-recovery-batch-b')
            ORDER BY r.client_batch_id
        ) AS row_data
    ), '[]'::jsonb),
    'newest_gps_epoch', (
        SELECT extract(epoch FROM max(time))::double precision
        FROM gps_points
        WHERE device_id IN ('p3-recovery-device-a', 'p3-recovery-device-b')
    )
)::text;
"""

P3_RECOVERY_APP_SMOKE = """
from activities.models import Activity
from core.rls import global_owner_context
from django.db import connection
from users.models import User

with global_owner_context():
    assert User.objects.filter(username__startswith="p3-recovery-").count() == 4
    assert Activity.objects.filter(
        external_id__in=["P3-RECOVERY-A", "P3-RECOVERY-B"],
        route_path__isnull=False,
    ).count() == 2
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT count(*) FROM gps_points WHERE device_id IN (%s, %s)",
            ["p3-recovery-device-a", "p3-recovery-device-b"],
        )
        assert cursor.fetchone()[0] == 6
        cursor.execute(
            "SELECT count(*) FROM telemetry_ingest_receipts "
            "WHERE client_batch_id IN (%s, %s)",
            ["p3-recovery-batch-a", "p3-recovery-batch-b"],
        )
        assert cursor.fetchone()[0] == 2
print("P3 restored critical ORM/telemetry path OK")
"""


def compose_command(*args: str, profiles: tuple[str, ...] = ()) -> list[str]:
    command = ["docker", "compose", "-p", PROJECT, "--env-file", str(ENV_FILE)]
    # Home lab is an override fragment, so always name the canonical base first
    # and then the loopback/pilot overlay. Passing explicit -f files is intentional:
    # it also prevents Compose from auto-loading docker-compose.override.yml, which
    # belongs to the legacy/default local stack and is not part of the pilot topology.
    command.extend(("-f", str(BASE_COMPOSE_FILE)))
    if HOME_COMPOSE_FILE.is_file():
        command.extend(("-f", str(HOME_COMPOSE_FILE)))
    for profile in profiles:
        command.extend(("--profile", profile))
    return [*command, *args]


def run(command: list[str], *, check: bool = True) -> subprocess.CompletedProcess[str]:
    return subprocess.run(command, cwd=ROOT, check=check, text=True)


def run_capture(command: list[str]) -> str:
    result = subprocess.run(
        command,
        cwd=ROOT,
        check=True,
        text=True,
        capture_output=True,
    )
    return result.stdout


def render_environment(template: str) -> str:
    values = {
        "DB_PASSWORD": secrets.token_urlsafe(32),
        "ADMIN_PASSWORD": secrets.token_urlsafe(32),
        "SECRET_KEY": secrets.token_urlsafe(64),
        "TELEMETRY_INGEST_JWT_SECRET": secrets.token_urlsafe(64),
        "BACKUP_ENCRYPTION_KEY": generate_key(),
    }
    lines = []
    for line in template.splitlines():
        name = line.split("=", 1)[0]
        if name in values:
            line = f"{name}={values[name]}"
        lines.append(line)
    return "\n".join(lines) + "\n"


def initialize() -> None:
    if ENV_FILE.exists():
        raise SystemExit(f"Refusing to overwrite existing {ENV_FILE.name}")

    rendered = render_environment(ENV_TEMPLATE.read_text())
    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL
    try:
        descriptor = os.open(ENV_FILE, flags, 0o600)
    except FileExistsError as exc:
        raise SystemExit(f"Refusing to overwrite existing {ENV_FILE.name}") from exc

    try:
        with os.fdopen(descriptor, "w", encoding="utf-8") as handle:
            handle.write(rendered)
            handle.flush()
            os.fsync(handle.fileno())
        try:
            ENV_FILE.chmod(0o600)
        except OSError:
            # Windows permissions are controlled by the user's filesystem ACL.
            pass
    except Exception:
        ENV_FILE.unlink(missing_ok=True)
        raise

    print(f"Created {ENV_FILE.name} with fresh local-only credentials")


def require_environment() -> None:
    if not ENV_FILE.exists():
        raise SystemExit("Run `python scripts/home_lab.py init` first")


def home_env_value(name: str, default: str | None = None) -> str:
    require_environment()
    prefix = f"{name}="
    for raw_line in ENV_FILE.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if line.startswith(prefix):
            value = line.split("=", 1)[1].strip()
            if value:
                return value.strip('"').strip("'")
    if default is not None:
        return default
    raise SystemExit(f"Missing required {name} in {ENV_FILE.name}")


def read_home_environment() -> dict[str, str]:
    require_environment()
    values: dict[str, str] = {}
    for raw_line in ENV_FILE.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        name, value = line.split("=", 1)
        values[name.strip()] = value.strip().strip('"').strip("'")
    return values


def entry_pattern(name: str) -> re.Pattern[str]:
    """Every form in which Compose reads a setting: NAME=, NAME:, export NAME=, a bare NAME."""
    return re.compile(rf"\s*(export\s+)?{re.escape(name)}\s*([=:]|$)")


def set_home_value(name: str, value: str) -> None:
    """Write one setting to .env.home. The old file stays whole until the new one is ready."""
    require_environment()
    target = ENV_FILE.resolve()
    with target.open(encoding="utf-8", newline="") as handle:
        lines = handle.read().splitlines(keepends=True)
    setting = entry_pattern(name)
    place = next((i for i, line in enumerate(lines) if setting.match(line)), len(lines))
    if lines and not lines[-1].endswith("\n"):
        lines[-1] += "\n"
    # Compose takes the last of repeated lines, so only one may stay.
    kept = [
        *lines[:place],
        f"{name}={value}\n",
        *(line for line in lines[place:] if not setting.match(line)),
    ]

    owner = target.stat()
    descriptor, new = tempfile.mkstemp(dir=target.parent, prefix=".env.home.")  # mode 0600
    try:
        with os.fdopen(descriptor, "w", encoding="utf-8", newline="") as handle:
            handle.writelines(kept)
            handle.flush()
            os.fsync(handle.fileno())
        if os.name == "posix":  # Also when run with sudo.
            os.chown(new, owner.st_uid, owner.st_gid)
        os.replace(new, target)
    except BaseException:
        Path(new).unlink(missing_ok=True)
        raise


def validate_updates_dir(raw: str) -> None:
    """The folder with fixes of the app: unset, or a folder of its own under /srv.

    One allowed place instead of a list of forbidden ones: the backend sees the whole folder, so
    it must never be the system, a home folder or the repository with .env.home.
    """
    if not raw:
        return
    real = posixpath.realpath(raw)  # Also follows links, e.g. to a Windows disk.
    if not re.fullmatch(r"/srv/[A-Za-z0-9._/-]+", raw) or not real.startswith("/srv/"):
        raise SystemExit(
            "MOBILE_UPDATES_HOST_DIR must be a folder of its own under /srv, e.g. "
            "/srv/4velo-updates, on the Linux disk (see HOME_LAB.md)"
        )
    repository = ROOT.as_posix()
    if f"{real}/".startswith(f"{repository}/") or f"{repository}/".startswith(f"{real}/"):
        raise SystemExit(
            "MOBILE_UPDATES_HOST_DIR must lie outside the repository and not above it "
            "(see HOME_LAB.md)"
        )


def validate_updates_settings() -> None:
    """Refuse entries that Compose could read in another way than this script."""
    lines = ENV_FILE.read_text(encoding="utf-8").splitlines()
    for name in UPDATES_SETTINGS:
        entries = [line for line in lines if entry_pattern(name).match(line)]
        if len(entries) > 1 or any(not line.startswith(f"{name}=") for line in entries):
            raise SystemExit(
                f"{name} must stand in {ENV_FILE.name} at most once, as {name}=value, "
                "without export and spaces (see HOME_LAB.md)"
            )
    validate_updates_dir(home_env_value("MOBILE_UPDATES_HOST_DIR", ""))


def validate_pilot_configuration() -> dict[str, object]:
    values = read_home_environment()

    missing = [
        name
        for name in (*T87_REQUIRED_EXACT_ENV, *T87_SECRET_ENV_NAMES, "POSTGRES_USER", "APP_DB_USER")
        if not values.get(name)
    ]
    if missing:
        raise SystemExit(
            "Pilot home-lab configuration is incomplete; missing="
            + ",".join(sorted(missing))
        )

    placeholder = "GENERATE_WITH_HOME_LAB_INIT"
    unresolved = [name for name in T87_SECRET_ENV_NAMES if values[name] == placeholder]
    if unresolved:
        raise SystemExit(
            "Pilot home-lab secrets were not initialized; unresolved="
            + ",".join(sorted(unresolved))
        )

    mismatched = {
        name: values.get(name)
        for name, expected in T87_REQUIRED_EXACT_ENV.items()
        if values.get(name) != expected
    }
    if mismatched:
        names = ",".join(sorted(mismatched))
        raise SystemExit(f"Pilot home-lab fail-closed invariant mismatch: {names}")

    validate_allowed_hosts(values.get("ALLOWED_HOSTS", ""))
    validate_updates_settings()

    if values["POSTGRES_USER"] == values["APP_DB_USER"]:
        raise SystemExit("POSTGRES_USER and APP_DB_USER must remain distinct pilot roles")

    if len(values["ADMIN_PASSWORD"]) < 20:
        raise SystemExit("ADMIN_PASSWORD must contain at least 20 characters for the pilot")

    secret_values = [values[name] for name in T87_SECRET_ENV_NAMES]
    if len(secret_values) != len(set(secret_values)):
        raise SystemExit("Pilot home-lab secrets must be independent values")

    try:
        decode_key(values["BACKUP_ENCRYPTION_KEY"])
    except ValueError as exc:
        raise SystemExit("BACKUP_ENCRYPTION_KEY is not a valid AES-256 key") from exc

    return {
        "telemetry_jwt_required": True,
        "telemetry_audience_required": True,
        "telemetry_ack_mode": "direct-db",
        "rls_runtime_role_guard": True,
        "demo_seed": False,
        "runtime_db_role_separated": True,
        "admin_password_configured": True,
        "backup_encryption_key_valid": True,
    }


def checked_out_commit() -> str:
    commit = run_capture(["git", "rev-parse", "HEAD"]).strip()
    if len(commit) != 40:
        raise SystemExit("Unable to resolve the exact checked-out Git commit")
    dirty = run_capture(["git", "status", "--porcelain"]).strip()
    if dirty:
        raise SystemExit(
            "Operator gate requires a clean Git checkout so evidence maps to one exact commit"
        )
    return commit


def check_migrations() -> None:
    require_environment()
    run(
        compose_command(
            "exec",
            "-T",
            "backend",
            "python",
            "manage.py",
            "migrate",
            "--check",
            "--no-input",
        )
    )
    print("Django migration state is current")


def profiles(args: argparse.Namespace) -> tuple[str, ...]:
    selected = []
    if args.routing:
        selected.append("routing")
    if args.simulation:
        selected.append("simulation")
    if args.tracking:
        selected.append("tracking")
    if args.all_admin:
        selected.append("all-admin")
    return tuple(selected)


def apply_migrations() -> None:
    """Apply Django and telemetry schema changes through one-shot owners."""
    require_environment()
    for service, label in (
        ("backend_migrate", "Django migrations"),
        ("telemetry_migrate", "Telemetry schema bootstrap"),
    ):
        run(
            compose_command(
                "run",
                "--rm",
                "--build",
                service,
                profiles=(BOOTSTRAP_PROFILE,),
            )
        )
        print(f"{label} applied by one-shot {service}")


def is_docker_not_found(stderr: str, kinds: tuple[str, ...]) -> bool:
    """True only for Docker's explicit "No such object/container/volume" answers.

    Anything else (for example "no such file or directory" for a missing daemon socket)
    proves nothing about the resource, so callers must refuse instead of assuming absence.
    """
    text = stderr.lower()
    return any(f"no such {kind}" in text for kind in kinds)


def database_container_state() -> dict | None:
    """Inspect the fixed-name `4velo_db` container.

    Returns None when it does not exist, else {"legacy": bool, "image": str}. `legacy` means
    its PGDATA is not on a mount: before the persistence fix the cluster lives only in that
    container's writable layer, so removing/recreating it (`down`, `up` with changed config)
    would silently replace it with an empty database.
    """
    try:
        result = subprocess.run(
            ["docker", "inspect", "--format", "{{json .}}", DB_CONTAINER],
            cwd=ROOT,
            check=False,
            text=True,
            capture_output=True,
        )
    except OSError as exc:
        raise SystemExit(f"Cannot inspect {DB_CONTAINER}: Docker CLI unavailable ({exc})") from exc
    if result.returncode != 0:
        if is_docker_not_found(result.stderr, ("object", "container")):
            return None  # the container really does not exist: nothing to lose
        # Daemon down, permissions, ...: absence is NOT proven, so fail closed.
        raise SystemExit(
            f"Cannot determine whether {DB_CONTAINER} exists (docker inspect exit "
            f"{result.returncode}): {result.stderr.strip() or 'no error output'}"
        )
    try:
        document = json.loads(result.stdout)
        mounts = document.get("Mounts") or []
        image = str(document.get("Image") or "")
    except (json.JSONDecodeError, AttributeError):
        return {"legacy": True, "image": ""}  # cannot prove the data is on a volume: fail closed
    return {
        "legacy": not any(m.get("Destination") == DB_DATA_PATH for m in mounts),
        "image": image,
    }


def legacy_database_container() -> bool:
    state = database_container_state()
    return bool(state and state["legacy"])


def pgdata_volume_populated(image: str) -> bool:
    """True only when `<project>_pgdata_ha` exists and holds a PostgreSQL cluster (PG_VERSION).

    Any inability to check (no image, Docker error) raises: the caller must then refuse.
    """
    volume = f"{PROJECT}_pgdata_ha"
    inspected = subprocess.run(
        ["docker", "volume", "inspect", volume],
        cwd=ROOT,
        check=False,
        text=True,
        capture_output=True,
    )
    if inspected.returncode != 0:
        if is_docker_not_found(inspected.stderr, ("volume",)):
            return False
        raise SystemExit(f"Cannot inspect volume {volume}: {inspected.stderr.strip()}")
    if not image:
        raise SystemExit(f"Cannot check volume {volume}: no image reference to probe it with")
    probe = subprocess.run(
        [
            "docker", "run", "--rm", "--user", "root", "--entrypoint", "sh",
            "-v", f"{volume}:/dst:ro", image, "-c", "test -f /dst/PG_VERSION",
        ],
        cwd=ROOT,
        check=False,
        text=True,
        capture_output=True,
    )
    if probe.returncode == 0:
        return True
    if probe.returncode == 1:
        return False  # volume exists but holds no cluster (empty or foreign)
    raise SystemExit(f"Cannot check volume {volume} (exit {probe.returncode}): {probe.stderr.strip()}")


def pgdata_migration_acknowledged() -> bool:
    """`DB_PGDATA_MIGRATED` is required by docker-compose.yml (see HOME_LAB.md)."""
    if os.environ.get("DB_PGDATA_MIGRATED"):
        return True
    return bool(home_env_value("DB_PGDATA_MIGRATED", ""))


def guard_legacy_database() -> None:
    """Refuse before Compose could recreate a pre-fix database container as an empty one.

    The container is ALWAYS inspected: the variable alone proves nothing (a fresh `.env.home`
    always contains it). A pre-fix container is only passed through when the variable is set
    AND `<project>_pgdata_ha` already holds a cluster, i.e. after a real migration (step 5).
    """
    acknowledged = pgdata_migration_acknowledged()
    state = database_container_state()
    if state is not None and state["legacy"]:
        if acknowledged and pgdata_volume_populated(state["image"]):
            return
        raise SystemExit(
            f"Refusing to continue: container {DB_CONTAINER} keeps its PostgreSQL data outside a "
            f"volume ({DB_DATA_PATH} is not a mount) and volume {PROJECT}_pgdata_ha does not hold "
            "a migrated cluster. Recreating the container would start an EMPTY database. "
            "Back up and migrate first: docs/en/operations/HOME_LAB.md, section "
            "'Migrating a pre-fix database' (DB_PGDATA_MIGRATED=1 alone is not enough). "
            f"If the data is disposable, remove it explicitly with `docker rm -f {DB_CONTAINER}`."
        )
    if acknowledged:
        return
    raise SystemExit(
        "DB_PGDATA_MIGRATED is not set in .env.home (required by docker-compose.yml). No legacy "
        f"{DB_CONTAINER} container was found, so add `DB_PGDATA_MIGRATED=1`; see "
        "docs/en/operations/HOME_LAB.md, section 'Migrating a pre-fix database'."
    )


def up(args: argparse.Namespace) -> None:
    require_environment()
    guard_legacy_database()
    validate_allowed_hosts(home_env_value("ALLOWED_HOSTS", ""))
    validate_updates_settings()
    selected_profiles = profiles(args)
    run(compose_command("config", "--quiet", profiles=selected_profiles))
    apply_migrations()
    run(compose_command("up", "-d", "--build", "--wait", profiles=selected_profiles))
    check_health()


def parse_compose_ps(output: str) -> list[dict]:
    """Accept both JSON-array and newline-delimited Compose `ps` output."""
    output = output.strip()
    if not output:
        return []
    if output.startswith("["):
        decoded = json.loads(output)
        if not isinstance(decoded, list):
            raise ValueError("Docker Compose JSON array expected")
        return decoded
    if "\n" not in output:
        return [json.loads(output)]
    return [json.loads(line) for line in output.splitlines() if line.strip()]


def check_health() -> None:
    require_environment()
    result = subprocess.run(
        compose_command("ps", "--format", "json"),
        cwd=ROOT,
        check=True,
        text=True,
        capture_output=True,
    )
    records = parse_compose_ps(result.stdout)
    states = {
        record.get("Service"): (record.get("State"), record.get("Health")) for record in records
    }
    missing = [service for service in CORE_SERVICES if service not in states]
    unhealthy = [
        name
        for name, (state, health) in states.items()
        if state != "running" or health == "unhealthy"
    ]
    if missing or unhealthy:
        raise SystemExit(f"Home lab is not healthy; missing={missing}, unhealthy={unhealthy}")
    for _service, url in HEALTH_ENDPOINTS:
        with urllib.request.urlopen(url, timeout=5) as response:
            if response.status != 200:
                raise SystemExit(f"Health endpoint failed: {url} returned {response.status}")
    check_panel_api()
    print("Home lab core services and HTTP health endpoints are ready")


def ask_panel(path: str, host: str) -> tuple[int, str, str] | None:
    """Status, content type and redirect of the panel for this Host; None without an answer."""
    connection = http.client.HTTPConnection("127.0.0.1", PANEL_PORT, timeout=5)
    try:
        connection.request("GET", path, headers={"Host": host})
        response = connection.getresponse()
        return (
            response.status,
            response.headers.get("Content-Type", ""),
            response.headers.get("Location", ""),
        )
    except ConnectionResetError:  # also http.client.RemoteDisconnected
        return None
    finally:
        connection.close()


def check_panel_api() -> None:
    """The panel passes the API on, and only the API, and only for this computer's names."""
    for host in PANEL_HOSTS:
        answer = ask_panel(PANEL_API_PROBE, host)
        if answer is None or answer[0] != 200 or not answer[1].startswith("application/json"):
            raise SystemExit(f"The panel does not reach the API as {host}: {answer}")
    # Django adds the slash and sends back the path and the query it was given.
    asked = f"{PANEL_API_PROBE.rstrip('/')}?probe=a%2Fb&x=1"
    answer = ask_panel(asked, PANEL_HOSTS[0])
    if answer is None or answer[2] != f"{PANEL_API_PROBE}?probe=a%2Fb&x=1":
        raise SystemExit(f"The panel changes the address of an API request: {answer}")
    for path in PANEL_CLOSED_PATHS:
        answer = ask_panel(path, PANEL_HOSTS[0])
        if answer is None or answer[0] != 404:
            raise SystemExit(f"The panel must answer 404 at {path}: {answer}")
    answer = ask_panel("/", "panel.example.invalid")
    if answer is not None:
        raise SystemExit(f"The panel answers a foreign host name: {answer}")


def recreate_backend() -> None:
    """A new backend container: a running one, also restarted, keeps its old settings."""
    run(
        compose_command(
            "up", "-d", "--no-deps", "--no-build", "--force-recreate", "--wait", "backend"
        )
    )


def ask_updates(path: str = UPDATES_MANIFEST) -> tuple[int, bytes]:
    """Status and body the app would get, asked directly, not through Serve."""
    connection = http.client.HTTPConnection("127.0.0.1", 8000, timeout=15)
    try:
        connection.request("GET", path, headers=UPDATES_HEADERS)
        response = connection.getresponse()
        return response.status, response.read()
    finally:
        connection.close()


def updates_off() -> None:
    """Stop handing out fixes of the app; success only after the server has answered 404."""
    try:
        set_home_value("MOBILE_UPDATES_ENABLED", "false")
    except (OSError, ValueError) as exc:  # ValueError: the file is not UTF-8.
        raise SystemExit(
            f"MOBILE_UPDATES_ENABLED=false is NOT saved in .env.home ({exc}). Nothing has changed: "
            f"if fixes were on, they still go out. {STOP_BACKEND}"
        ) from exc
    try:
        recreate_backend()
        status = ask_updates()[0]
    except (subprocess.CalledProcessError, http.client.HTTPException, OSError) as exc:
        raise SystemExit(
            "MOBILE_UPDATES_ENABLED=false is saved, but the backend did not come back "
            f"({exc.__class__.__name__}): NOT confirmed that fixes are off. {STOP_BACKEND}"
        ) from exc
    if status != 404:
        raise SystemExit(
            f"Fixes of the app are NOT confirmed off: {UPDATES_MANIFEST} answered {status}, "
            f"expected 404. {STOP_BACKEND}"
        )
    print(f"Fixes of the app are off: {UPDATES_MANIFEST} answers 404")


def print_startup_diagnostics() -> None:
    """Print bounded local diagnostics when Compose cannot reach healthy state."""
    print("Home Lab startup failed; bounded telemetry diagnostics follow")
    run(compose_command("ps"), check=False)
    run(
        compose_command(
            "logs",
            "--no-color",
            "--tail",
            "120",
            "telemetry",
        ),
        check=False,
    )


def check_runtime_dependencies() -> dict[str, str]:
    """Prove the core stateful services and worker path are actually responsive."""
    require_environment()
    postgres = run_capture(
        compose_command(
            "exec",
            "-T",
            "db",
            "sh",
            "-c",
            'pg_isready --username="$POSTGRES_USER" --dbname="$POSTGRES_DB"',
        )
    ).strip()
    if "accepting connections" not in postgres.lower():
        raise SystemExit(f"PostgreSQL readiness check failed: {postgres or 'no output'}")

    redis = run_capture(
        compose_command("exec", "-T", "redis", "redis-cli", "ping")
    ).strip()
    if redis.upper() != "PONG":
        raise SystemExit(f"Redis readiness check failed: {redis or 'no output'}")

    celery = run_capture(
        compose_command(
            "exec",
            "-T",
            "celery_worker",
            "celery",
            "-A",
            "core",
            "inspect",
            "ping",
            "--timeout",
            "5",
        )
    ).strip()
    if "pong" not in celery.lower():
        raise SystemExit("Celery worker ping failed: no pong response")

    print("PostgreSQL, Redis and Celery worker runtime dependencies are ready")
    return {
        "postgres": "accepting_connections",
        "redis": "PONG",
        "celery_worker": "pong",
    }


def cold_start_smoke() -> Path:
    """Restart the canonical Home Lab and prove the complete DX0 runtime contract."""
    require_environment()
    commit = checked_out_commit()
    configuration = validate_pilot_configuration()
    started_at = datetime.now(UTC)
    guard_legacy_database()

    # Preserve persistent volumes, but remove stale containers/orphans so every
    # retry proves the same canonical startup path from a known process state.
    run(compose_command("down", "--remove-orphans"))
    run(compose_command("config", "--quiet"))
    apply_migrations()
    try:
        run(compose_command("up", "-d", "--build", "--wait"))
    except subprocess.CalledProcessError:
        print_startup_diagnostics()
        raise

    check_health()
    check_migrations()
    dependencies = check_runtime_dependencies()
    completed_at = datetime.now(UTC)

    report = {
        "schema_version": 1,
        "gate": "t90-dev-env-ready",
        "overall_status": "PASS",
        "git_commit": commit,
        "git_checkout_clean": True,
        "started_at_utc": started_at.isoformat(),
        "completed_at_utc": completed_at.isoformat(),
        "configuration": configuration,
        "compose_files": [
            str(BASE_COMPOSE_FILE.relative_to(ROOT)),
            str(HOME_COMPOSE_FILE.relative_to(ROOT)),
        ],
        "core_services": list(CORE_SERVICES),
        "health_endpoints": [url for _service, url in HEALTH_ENDPOINTS],
        "migrations": "no_pending",
        "runtime_dependencies": dependencies,
        "persistent_volumes_deleted": False,
    }
    EVIDENCE_DIR.mkdir(parents=True, exist_ok=True)
    stamp = time.strftime("%Y%m%d-%H%M%S", time.gmtime())
    report_path = EVIDENCE_DIR / f"t90-dev-env-ready-{stamp}.json"
    report_path.write_text(
        json.dumps(report, indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
    )
    print(f"T90 cold-start smoke PASS: commit={commit[:12]}…")
    print(f"Evidence written: {report_path}")
    print("DEV ENV READY")
    return report_path


def validate_backup(path: Path) -> Path:
    resolved = path.expanduser().resolve()
    if not resolved.is_file() or not resolved.name.endswith(BACKUP_SUFFIX):
        raise SystemExit("Backup must be an existing .dump.enc encrypted artifact")
    return resolved


def manifest_path(artifact: Path) -> Path:
    return artifact.with_name(artifact.name + MANIFEST_SUFFIX)


def manifest_records(artifact: Path) -> set[str] | None:
    """Rides and their points recorded for a checked backup; None when it cannot be checked."""
    try:
        manifest = read_manifest(artifact)
        if manifest is None or manifest["sha256"] != file_sha256(artifact):
            return None
        return {line for line in manifest["lines"] if line.startswith(("ride ", "points "))}
    except Exception:  # unreadable, another key or format: never a reason to delete
        return None


def artifact_time(artifact: Path) -> float | None:
    """When the backup was made, from its name: a copied file gets a new file date."""
    stamp = artifact.name.removeprefix("4velo-home-").removesuffix(BACKUP_SUFFIX)
    try:
        return datetime.strptime(stamp, "%Y%m%d-%H%M%S").replace(tzinfo=UTC).timestamp()
    except ValueError:
        return None


def prune_backups(
    retention_days: int = BACKUP_RETENTION_DAYS, *, delete: bool = False
) -> list[Path]:
    """List the old checked backups that may be removed; remove them only with ``delete``.

    A backup that cannot be checked (no readable manifest of this file) is never listed. The
    newest checked backups stay however old they are, and nothing is listed when the newest
    one has no rides or fewer rides than the one before it. A copy holding a ride the newest
    one does not hold as it is stays too, with a warning. The rules for how long a copy may
    be kept are in T75 and are for a person to apply.
    """
    if retention_days < 1:
        raise ValueError("backup retention must be at least one day")
    if not BACKUP_DIR.exists():
        return []

    artifacts = sorted(
        (path for path in BACKUP_DIR.glob("4velo-home-*.dump.enc")
         if path.is_file() and artifact_time(path) is not None),
        key=lambda path: path.name,
        reverse=True,
    )
    now = time.time()
    cutoff = now - retention_days * 24 * 60 * 60
    if not any(artifact_time(path) < cutoff for path in artifacts):
        return []
    checked = [(path, held) for path in artifacts if (held := manifest_records(path)) is not None]
    if not checked:
        return []

    def rides(records: set[str]) -> int:
        return sum(line.startswith("ride ") for line in records)

    newest_copy, latest = checked[0]
    newest = rides(latest)
    if newest == 0 or (len(checked) > 1 and newest < rides(checked[1][1])):
        print(
            f"Nothing to prune: the newest checked backup has {newest} rides. "
            "Find out why before removing any older copy."
        )
        return []

    due: list[Path] = []
    for artifact, records in checked[CHECKED_BACKUPS_KEPT:]:
        taken = artifact_time(artifact)
        if taken >= cutoff:
            continue
        # Older points are gone from the live database anyway; younger ones must match too.
        young = taken > now - RAW_POINTS_DAYS * 24 * 60 * 60
        only_here = {
            line.split()[1] for line in records - latest if young or line.startswith("ride ")
        }
        if only_here:
            print(
                f"WARNING, not removed: {artifact.name} holds {len(only_here)} of {rides(records)} "
                f"rides that {newest_copy.name} does not hold as they are. Review it by hand."
            )
            continue
        print(f"{'Removing' if delete else 'Old backup'}: {artifact.name}, {rides(records)} rides")
        if delete:
            artifact.unlink()
            manifest_path(artifact).unlink(missing_ok=True)
        due.append(artifact)
    return due


@contextmanager
def held_snapshot(database: str) -> Iterator[tuple[str, list[str]]]:
    """Yield a snapshot id and the fingerprint of the data as that snapshot sees it.

    The transaction stays open inside the block, so ``pg_dump --snapshot`` reads exactly the
    fingerprinted rows even while points keep arriving.
    """
    shell = 'PGTZ=UTC exec psql -X -q -At -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "${1:-$POSTGRES_DB}" -f -'
    command = compose_command("exec", "-T", "db", "sh", "-c", shell, "sh", database)
    process = subprocess.Popen(
        command, cwd=ROOT, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
        text=True, encoding="utf-8",
    )
    try:
        process.stdin.write(
            "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;\n"
            "SELECT pg_export_snapshot();\n"
            f"{FINGERPRINT_SQL}SELECT 'end';\n"
        )
        process.stdin.flush()
        lines: list[str] = []
        while (line := process.stdout.readline().rstrip("\n")) != "end":
            if not line:
                raise RuntimeError("Could not read the data of the database; see the error above")
            lines.append(line)
        yield lines[0], lines[1:]
    finally:
        process.stdin.close()
        process.stdout.close()
        process.wait()


def data_differences(expected: list[str], actual: list[str]) -> list[str]:
    """Names (kind and ride id) of what the restored database does not hold as recorded."""

    def keyed(lines: list[str]) -> dict[str, str]:
        return {" ".join(line.split()[:2]): " ".join(line.split()[2:]) for line in lines}

    before, after = keyed(expected), keyed(actual)
    differences = []
    for name in sorted(before.keys() | after.keys()):
        old, new = before.get(name), after.get(name)
        if old == new:
            continue
        # A sequence may move while pg_dump runs; only falling behind loses anything.
        if name.startswith("sequence ") and old is not None and new is not None:
            if old == "-" or (new != "-" and int(new) >= int(old)):
                continue
        differences.append(name)
    return differences


def read_manifest(artifact: Path) -> dict | None:
    """``{"sha256": of the artifact, "lines": fingerprint}``, or None without a manifest."""
    manifest = manifest_path(artifact)
    if not manifest.is_file():
        return None
    content = io.BytesIO()
    decrypt_file_to_stream(manifest, content, home_env_value("BACKUP_ENCRYPTION_KEY"))
    return json.loads(content.getvalue().decode("utf-8"))


def write_manifest(destination: Path, artifact: Path, lines: list[str]) -> None:
    content = json.dumps({"sha256": file_sha256(artifact), "lines": lines})
    encrypt_stream(
        io.BytesIO(content.encode("utf-8")), destination, home_env_value("BACKUP_ENCRYPTION_KEY")
    )


def check_artifact(artifact: Path) -> None:
    """Read the whole new artifact back: authentication, then every data block of the archive."""
    shell = "exec pg_restore --exit-on-error --file=/dev/null"
    command = compose_command("exec", "-T", "db", "sh", "-c", shell)
    process = subprocess.Popen(command, cwd=ROOT, stdin=subprocess.PIPE)
    try:
        decrypt_file_to_stream(artifact, process.stdin, home_env_value("BACKUP_ENCRYPTION_KEY"))
        process.stdin.close()
    except Exception:
        process.kill()
        process.wait()
        raise
    if (return_code := process.wait()) != 0:
        raise subprocess.CalledProcessError(return_code, command)


def dump_database(destination: Path, snapshot: str) -> None:
    """Stream pg_dump directly into AES-256-GCM without plaintext staging."""
    key = home_env_value("BACKUP_ENCRYPTION_KEY")
    dump = (
        'exec pg_dump --format=custom --no-owner --no-acl --snapshot="$1" '
        '--username="$POSTGRES_USER" "$POSTGRES_DB"'
    )
    command = compose_command("exec", "-T", "db", "sh", "-c", dump, "sh", snapshot)
    process = subprocess.Popen(command, cwd=ROOT, stdout=subprocess.PIPE)
    if process.stdout is None:
        process.kill()
        process.wait()
        raise RuntimeError("pg_dump stdout pipe was not created")

    try:
        encrypt_stream(process.stdout, destination, key)
    except Exception:
        if process.poll() is None:
            process.terminate()
        process.wait()
        raise
    finally:
        process.stdout.close()

    return_code = process.wait()
    if return_code != 0:
        raise subprocess.CalledProcessError(return_code, command)


@contextmanager
def backup_lock() -> Iterator[None]:
    """One backup of this folder at a time; the system frees the lock when the process ends."""
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    with open(BACKUP_DIR / ".backup.lock", "a", encoding="ascii") as handle:
        try:
            if os.name == "nt":
                import msvcrt

                handle.seek(0)
                msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl

                fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError as exc:
            raise SystemExit("Another backup is running; nothing was done") from exc
        yield


def backup() -> Path:
    with backup_lock():
        return write_backup()


def write_backup() -> Path:
    """Write an encrypted backup and its manifest. A backup never removes another one.

    Both are written under temporary names and renamed when complete, so a lost power
    supply never leaves a half file under the name of a backup.
    """
    require_environment()
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    stamp = time.strftime("%Y%m%d-%H%M%S", time.gmtime())
    destination = BACKUP_DIR / f"4velo-home-{stamp}{BACKUP_SUFFIX}"
    partial = destination.with_name(destination.name + PARTIAL_SUFFIX)
    manifest_partial = manifest_path(destination).with_name(
        manifest_path(destination).name + PARTIAL_SUFFIX
    )
    taken = f"{destination.name} is already being written or exists; run the backup again"
    if destination.exists():
        raise SystemExit(taken)
    try:
        partial.touch(exist_ok=False)
    except FileExistsError as exc:
        raise SystemExit(taken) from exc
    try:
        # An empty name means the database the container was started with.
        with held_snapshot("") as (snapshot, fingerprint):
            dump_database(partial, snapshot)
        check_artifact(partial)
        write_manifest(manifest_partial, partial, fingerprint)
        partial.replace(destination)
        manifest_partial.replace(manifest_path(destination))
    except BaseException:
        partial.unlink(missing_ok=True)
        manifest_partial.unlink(missing_ok=True)
        raise

    print(f"Encrypted backup created and read back: {destination}")
    if prune_backups():  # lists only
        print("Nothing was removed. Check the list, then: home_lab.py prune-backups --yes")
    return destination


def grant_runtime_role(database: str) -> None:
    """Create the application role if missing and reapply the grants ACL-free backups omit.

    The password is the database password the container already holds (DB_PASSWORD in Compose).
    """
    app_user = home_env_value("APP_DB_USER", "4velo_runtime")
    grants = r'''psql --username="$POSTGRES_USER" --dbname="$1" --set=ON_ERROR_STOP=1 --set=app_user="$2" <<'SQL'
-- The password is read inside psql (no process arguments) and kept out of the server log.
\getenv app_password POSTGRES_PASSWORD
SET log_statement = 'none';
SET log_min_error_statement = 'panic';
SELECT format(
  'CREATE ROLE %I LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS',
  :'app_user', :'app_password'
)
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'app_user') \gexec
SELECT format('GRANT CONNECT ON DATABASE %I TO %I', current_database(), :'app_user') \gexec
SELECT format('GRANT USAGE, CREATE ON SCHEMA public TO %I', :'app_user') \gexec
SELECT format(
  'GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO %I',
  :'app_user'
) \gexec
SELECT format(
  'GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO %I',
  :'app_user'
) \gexec
SELECT format(
  'GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO %I',
  :'app_user'
) \gexec
SELECT format(
  'ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public '
  'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO %I',
  current_user, :'app_user'
) \gexec
SELECT format(
  'ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public '
  'GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO %I',
  current_user, :'app_user'
) \gexec
SELECT format(
  'ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public '
  'GRANT EXECUTE ON FUNCTIONS TO %I',
  current_user, :'app_user'
) \gexec
SQL'''
    run(
        compose_command(
            "exec",
            "-T",
            "db",
            "sh",
            "-c",
            grants,
            "sh",
            database,
            app_user,
        )
    )


def create_restore_database(database: str) -> None:
    """Create the target inside the container, which knows the name of the live database.

    An existing database is refused. Only the throwaway verification database is replaced,
    and not while another run is connected to it.
    """
    create = '''[ "$1" != "$POSTGRES_DB" ] || { echo "$1 is the live database" >&2; exit 1; }
if [ "$2" = replace ]; then
  busy=$(psql -X -At -U "$POSTGRES_USER" -d postgres -c "SELECT count(*) FROM pg_stat_activity WHERE datname = '$1' AND backend_type = 'client backend'")
  [ "$busy" = 0 ] || { echo "$1 is in use by another restore" >&2; exit 1; }
  dropdb --if-exists --force --username="$POSTGRES_USER" "$1"
fi
createdb --username="$POSTGRES_USER" "$1"'''
    mode = "replace" if database == RECOVERY_DATABASE else "new"
    try:
        run(compose_command("exec", "-T", "db", "sh", "-ec", create, "sh", database, mode))
    except subprocess.CalledProcessError as exc:
        raise SystemExit(
            f"Nothing restored or removed: {database} exists, is the live database, or could "
            "not be created (see above). Choose a new name."
        ) from exc


def restore_backup(path: Path, database: str = RECOVERY_DATABASE, *, jobs: bool = True) -> None:
    """Restore an encrypted artifact into a database of its own.

    The whole file is authenticated before anything is created, and after a failure only the
    database created by this call is removed. TimescaleDB needs its restore mode around
    pg_restore (no parallel jobs): without it the extension's own workers write catalog rows
    that collide with the ones in the dump. ``jobs=False`` also keeps retention and
    compression from touching the restored rows.
    """
    require_environment()
    if not re.fullmatch(r"[a-z0-9_]+", database) or database in (
        "postgres", "template0", "template1",
    ):
        raise SystemExit("Restore only into a separate database (letters, digits, underscore)")
    source = validate_backup(path)
    key = home_env_value("BACKUP_ENCRYPTION_KEY")
    verify_file(source, key)
    create_restore_database(database)

    restore = '''sql() { psql -X -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$1" -c "$2" >/dev/null; }
sql "$1" "CREATE EXTENSION IF NOT EXISTS timescaledb"
sql "$1" "SELECT timescaledb_pre_restore()"
# A worker may have written this before pre_restore; the dump brings its own.
sql "$1" "DELETE FROM _timescaledb_catalog.metadata WHERE key = 'exported_uuid'"
pg_restore --exit-on-error --no-owner --no-acl --username="$POSTGRES_USER" --dbname="$1"
sql "$1" "SELECT timescaledb_post_restore()"'''
    if not jobs:
        restore += (
            '\nsql "$1" "SELECT alter_job(job_id, scheduled => false) '
            'FROM timescaledb_information.jobs"'
        )
    command = compose_command("exec", "-T", "db", "sh", "-ec", restore, "sh", database)
    process = None
    try:
        process = subprocess.Popen(command, cwd=ROOT, stdin=subprocess.PIPE)
        decrypt_file_to_stream(source, process.stdin, key)
        process.stdin.close()
        return_code = process.wait()
        if return_code != 0:
            raise subprocess.CalledProcessError(return_code, command)
        grant_runtime_role(database)
    except BaseException:  # also Ctrl-C: a half restored database must not stay
        if process is not None:
            try:
                process.stdin.close()
            except (BrokenPipeError, OSError):
                pass
            if process.poll() is None:
                process.terminate()
            process.wait()
        drop_database(database)
        raise


def drop_database(database: str = RECOVERY_DATABASE) -> None:
    cleanup = (
        '[ "$1" != "$POSTGRES_DB" ] || { echo "$1 is the live database" >&2; exit 1; }; '
        'dropdb --if-exists --force --username="$POSTGRES_USER" "$1"'
    )
    run(
        compose_command("exec", "-T", "db", "sh", "-c", cleanup, "sh", database),
        check=False,
    )


def psql_json(database: str, sql: str) -> dict:
    command = compose_command(
        "exec",
        "-T",
        "db",
        "sh",
        "-c",
        'psql --username="$POSTGRES_USER" --dbname="$1" --set=ON_ERROR_STOP=1 '
        '--no-align --tuples-only --command="$2"',
        "sh",
        database,
        sql,
    )
    output = run_capture(command).strip()
    if not output:
        raise SystemExit(f"P3 recovery snapshot returned no data for {database}")
    try:
        decoded = json.loads(output)
    except json.JSONDecodeError as exc:
        raise SystemExit(f"P3 recovery snapshot is not valid JSON for {database}") from exc
    if not isinstance(decoded, dict):
        raise SystemExit(f"P3 recovery snapshot must be an object for {database}")
    return decoded


def recovery_snapshot(database: str) -> dict:
    return psql_json(database, P3_RECOVERY_SNAPSHOT_SQL)


def recovery_snapshot_counts(snapshot: dict) -> dict[str, int]:
    return {key: len(snapshot.get(key, [])) for key in P3_RECOVERY_EXPECTED_COUNTS}


def validate_recovery_snapshot(snapshot: dict) -> dict[str, int]:
    counts = recovery_snapshot_counts(snapshot)
    if counts != P3_RECOVERY_EXPECTED_COUNTS:
        raise SystemExit(
            f"P3 recovery fixture invariant mismatch: expected={P3_RECOVERY_EXPECTED_COUNTS}, actual={counts}"
        )
    newest = snapshot.get("newest_gps_epoch")
    if not isinstance(newest, (int, float)):
        raise SystemExit("P3 recovery fixture has no recoverable GPS timestamp")

    roles = sorted(row.get("role") for row in snapshot["users"])
    if roles != ["ATHLETE", "ATHLETE", "TENANT_ADMIN", "TENANT_ADMIN"]:
        raise SystemExit(f"P3 recovery role invariant mismatch: {roles}")

    for activity in snapshot["activities"]:
        if not activity.get("route_path") or len(activity.get("route_fingerprint", "")) != 64:
            raise SystemExit("P3 recovery activity route/fingerprint invariant failed")

    gps_by_activity: dict[str, list[int]] = {}
    for point in snapshot["gps_points"]:
        gps_by_activity.setdefault(point["external_id"], []).append(point["seq"])
    if gps_by_activity != {"P3-RECOVERY-A": [1, 2, 3], "P3-RECOVERY-B": [1, 2, 3]}:
        raise SystemExit(f"P3 recovery GPS sequence invariant mismatch: {gps_by_activity}")

    for receipt in snapshot["telemetry_receipts"]:
        if (
            receipt.get("point_count") != 3
            or receipt.get("persisted_count") != 3
            or receipt.get("dropped_privacy") != 0
            or receipt.get("max_seq") != 3
            or len(receipt.get("payload_fingerprint", "")) != 64
        ):
            raise SystemExit("P3 recovery telemetry receipt invariant failed")
    return counts


def canonical_snapshot_digest(snapshot: dict) -> str:
    payload = json.dumps(snapshot, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(payload).hexdigest()


def file_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def verify_restored_critical_path(database: str) -> None:
    shell = 'export DATABASE_URL="${DATABASE_URL%/*}/$1"; python manage.py shell -c "$2"'
    run(
        compose_command(
            "exec",
            "-T",
            "backend",
            "sh",
            "-c",
            shell,
            "sh",
            database,
            P3_RECOVERY_APP_SMOKE,
        )
    )


def verify_restore(path: Path) -> None:
    """Restore into a throwaway database and compare the data with the manifest."""
    source = validate_backup(path)
    require_environment()
    manifest = read_manifest(source)
    if manifest is not None and manifest["sha256"] != file_sha256(source):
        raise SystemExit("NOT VERIFIED: the manifest belongs to another file")
    restore_backup(source, RECOVERY_DATABASE, jobs=False)
    try:
        with held_snapshot(RECOVERY_DATABASE) as (_, actual):
            pass
    finally:
        drop_database(RECOVERY_DATABASE)

    rides, points, receipts = (
        sum(line.startswith(kind + " ") for line in actual)
        for kind in ("ride", "points", "receipts")
    )
    counts = f"{rides} rides, {points} sets of points, {receipts} sets of receipts"
    if manifest is None:
        raise SystemExit(
            f"Restored ({counts}), but NOT VERIFIED: this backup has no {MANIFEST_SUFFIX} "
            "file to compare with"
        )
    if differences := data_differences(manifest["lines"], actual):
        shown = "; ".join(differences[:20])
        raise SystemExit(f"Restored data differs from the backup in {len(differences)} place(s): {shown}")
    if rides == 0:
        raise SystemExit("NOT VERIFIED: the backup holds 0 rides")
    print(f"Backup verified in an isolated database: {counts} match")


def operator_gate() -> Path:
    require_environment()
    commit = checked_out_commit()
    configuration = validate_pilot_configuration()
    run(compose_command("config", "--quiet"))
    check_health()
    check_migrations()

    started_at = datetime.now(UTC)
    backup_path = backup()
    backup_digest = file_sha256(backup_path)
    verify_restore(backup_path)
    completed_at = datetime.now(UTC)

    report = {
        "schema_version": 1,
        "gate": "t87-pilot-operator",
        "overall_status": "PASS",
        "git_commit": commit,
        "git_checkout_clean": True,
        "started_at_utc": started_at.isoformat(),
        "completed_at_utc": completed_at.isoformat(),
        "configuration": configuration,
        "health_endpoints": [url for _service, url in HEALTH_ENDPOINTS],
        "migrations": "no_pending",
        "backup_file": backup_path.name,
        "backup_sha256": backup_digest,
        "backup_encryption": "AES-256-GCM",
        "backup_plaintext_staged": False,
        "restore_database": RECOVERY_DATABASE,
        "isolated_restore_verified": True,
    }
    EVIDENCE_DIR.mkdir(parents=True, exist_ok=True)
    stamp = time.strftime("%Y%m%d-%H%M%S", time.gmtime())
    report_path = EVIDENCE_DIR / f"t87-operator-{stamp}.json"
    report_path.write_text(
        json.dumps(report, indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
    )
    print(
        "T87 pilot operator gate PASS: "
        f"commit={commit[:12]}…, backup={backup_path.name}"
    )
    print(f"Evidence written: {report_path}")
    return report_path


def p3_recovery_drill() -> Path:
    require_environment()
    check_health()
    primary_database = home_env_value("POSTGRES_DB")
    anchor = datetime.now(UTC).replace(microsecond=0)
    anchor_iso = anchor.isoformat().replace("+00:00", "Z")

    run(
        compose_command(
            "exec",
            "-T",
            "backend",
            "python",
            "manage.py",
            "seed_p3_recovery_fixture",
            "--anchor",
            anchor_iso,
        )
    )
    before = recovery_snapshot(primary_database)
    counts = validate_recovery_snapshot(before)
    before_digest = canonical_snapshot_digest(before)

    backup_started_at = datetime.now(UTC)
    backup_path = backup()
    backup_completed_at = datetime.now(UTC)
    backup_digest = file_sha256(backup_path)

    newest_gps_epoch = float(before["newest_gps_epoch"])
    rpo_seconds = max(0.0, backup_completed_at.timestamp() - newest_gps_epoch)

    restore_started_at = datetime.now(UTC)
    restore_timer = time.monotonic()
    try:
        restore_backup(backup_path, RECOVERY_DATABASE)
        after = recovery_snapshot(RECOVERY_DATABASE)
        restored_counts = validate_recovery_snapshot(after)
        after_digest = canonical_snapshot_digest(after)
        if before_digest != after_digest:
            raise SystemExit(
                "P3 recovery integrity mismatch: restored business-data digest differs from source"
            )
        if counts != restored_counts:
            raise SystemExit("P3 recovery integrity mismatch: restored counts differ from source")
        verify_restored_critical_path(RECOVERY_DATABASE)
        restore_completed_at = datetime.now(UTC)
        rto_seconds = time.monotonic() - restore_timer
    finally:
        drop_database(RECOVERY_DATABASE)

    report = {
        "schema_version": 1,
        "drill": "p3-business-integrity-recovery",
        "synthetic_data_only": True,
        "source_database": primary_database,
        "restore_database": RECOVERY_DATABASE,
        "fixture_anchor_utc": anchor_iso,
        "counts": counts,
        "snapshot_sha256": before_digest,
        "restored_snapshot_sha256": after_digest,
        "backup_file": backup_path.name,
        "backup_sha256": backup_digest,
        "backup_encryption": "AES-256-GCM",
        "backup_plaintext_staged": False,
        "backup_removal": "by hand, after confirmation",
        "backup_started_at_utc": backup_started_at.isoformat(),
        "backup_completed_at_utc": backup_completed_at.isoformat(),
        "newest_recoverable_gps_epoch": newest_gps_epoch,
        "measured_rpo_seconds": round(rpo_seconds, 3),
        "restore_started_at_utc": restore_started_at.isoformat(),
        "restore_completed_at_utc": restore_completed_at.isoformat(),
        "measured_rto_seconds": round(rto_seconds, 3),
        "integrity_match": True,
        "critical_app_path_verified": True,
    }
    EVIDENCE_DIR.mkdir(parents=True, exist_ok=True)
    stamp = time.strftime("%Y%m%d-%H%M%S", time.gmtime())
    report_path = EVIDENCE_DIR / f"p3-recovery-{stamp}.json"
    report_path.write_text(json.dumps(report, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print(
        "P3 business-integrity recovery PASS: "
        f"snapshot={before_digest[:12]}…, RPO={rpo_seconds:.3f}s, RTO={rto_seconds:.3f}s"
    )
    print(f"Evidence written: {report_path}")
    return report_path


# ---------------------------------------------------------------------------
# Tailscale Serve hardening (private HTTPS inside the tailnet; Funnel is never used)
# ---------------------------------------------------------------------------
# Only the paths the mobile app needs are published; everything else (Django admin, API
# docs/schema, telemetry docs/queue endpoints, health internals) gets no Serve handler and
# therefore a 404. Targets are loopback only; the DB, Redis and the admin panel are never
# published. Every Serve mount is a PREFIX mount (with or without a trailing "/"): each path
# below also exposes everything under it. The list therefore only contains prefixes whose
# whole subtree is app traffic; tests assert no other telemetry route shares a prefix.
# One deliberate exception: /api/activities/beta-feedback/ also exposes list/ and
# <id>/resolve/, which are for operators. Both require signing in and the administrator or
# moderator role (has_live_map_access). This holds only inside the private tailnet: cut both
# off before any public address or Funnel. A test stops any further route under this prefix.
SERVE_PORTS = (443, 8443)
SERVE_ROUTES: dict[int, tuple[str, tuple[str, ...]]] = {
    443: (
        "http://127.0.0.1:8000",
        (
            "/api/auth/token/",  # login, refresh, verify
            "/api/users/profile/",
            "/api/users/tenants/public/",
            "/api/users/branding/",
            "/api/users/preferences/",
            # Only the tree of departments for the first start, not the whole viewset.
            "/api/users/departments/tree/",
            "/api/core/notices/active/",  # app start
            "/api/activities/sessions/",  # route create/sync, finalize, telemetry-token, detail
            "/api/activities/privacy-zones/",
            "/api/activities/beta-feedback/",  # "Send feedback"; see the exception above
            "/api/mobile-updates/",  # signed fixes of the app; 404 while switched off
        ),
    ),
    8443: (
        "http://127.0.0.1:8001",
        (
            "/api/telemetry/ingest/batch",
            "/ws/telemetry/ingest",
            "/api/telemetry/health",
        ),
    ),
}
# Paths that must answer with a denial (no 2xx/3xx) on both Serve ports.
SERVE_FORBIDDEN_PATHS = (
    "/",
    "/admin/",
    "/admin/login/",
    "/api/docs/",
    "/api/schema/",
    "/api/telemetry/docs",
    "/api/telemetry/openapi.json",
    "/api/telemetry/ingest/queue/stats",
    "/health/",
    # Published with the feedback prefix, for operators only: denied without signing in.
    "/api/activities/beta-feedback/list/",
    "/api/activities/beta-feedback/1/resolve/",
    # Path-traversal / normalisation attempts from inside an allowlisted prefix.
    "/api/auth/token/../../admin/",
    "/api/auth/token/%2e%2e/%2e%2e/admin/",
    "/api/auth/token/..%2f..%2fadmin/",
    "/api/activities/beta-feedback/../../../admin/",
    "/api/activities/beta-feedback/%2e%2e/%2e%2e/%2e%2e/admin/",
    "/api/mobile-updates/../../admin/",
    "/api/mobile-updates/proby/assets/..%2f..%2f..%2f..%2fadmin/",
    "/api/mobile-updates/proby/%2e%2e/%2e%2e/%2e%2e/admin/",
    "//admin/",
    "/api/telemetry/health/../docs",
    "/api/telemetry/health/%2e%2e/%2e%2e/api/telemetry/ingest/queue/stats",
)
TEST_ACCOUNT_PATTERN = re.compile(r"^[a-z0-9][a-z0-9_.-]{2,29}$")


def tailscale_command() -> list[str]:
    """`tailscale` CLI prefix; override with HOME_LAB_TAILSCALE (e.g. "sudo tailscale")."""
    return shlex.split(os.environ.get("HOME_LAB_TAILSCALE", "tailscale"))


def run_tailscale(*args: str, check: bool = True) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [*tailscale_command(), *args], cwd=ROOT, check=check, text=True, capture_output=True
    )


def validate_allowed_hosts(raw: str) -> list[str]:
    """Home-lab ALLOWED_HOSTS: non-empty, exact names only, loopback for the health probes."""
    hosts = [item.strip() for item in raw.split(",") if item.strip()]
    if not hosts:
        raise SystemExit("ALLOWED_HOSTS is empty in .env.home: refusing to start (see HOME_LAB.md)")
    wildcard = [host for host in hosts if "*" in host or host.startswith(".")]
    if wildcard:
        raise SystemExit("ALLOWED_HOSTS must list exact host names, no '*' or leading-dot wildcards")
    if "127.0.0.1" not in hosts:
        raise SystemExit("ALLOWED_HOSTS must include 127.0.0.1 (container and CLI health probes)")
    return hosts


def serve_expected(dns_name: str) -> dict[str, dict[str, str]]:
    """host:port -> {mount path: proxy target} that Serve must expose, nothing more."""
    expected: dict[str, dict[str, str]] = {}
    for port, (target, paths) in SERVE_ROUTES.items():
        expected[f"{dns_name}:{port}"] = {path: f"{target}{path}" for path in paths}
    return expected


def serve_on_commands(prefix: list[str] | None = None) -> list[list[str]]:
    """One `tailscale serve` call per mount; HTTPS only on 443/8443, never funnel."""
    prefix = prefix if prefix is not None else tailscale_command()
    commands = []
    for port, (target, paths) in SERVE_ROUTES.items():
        for path in paths:
            commands.append(
                [*prefix, "serve", "--bg", f"--https={port}", f"--set-path={path}", f"{target}{path}"]
            )
    return commands


def serve_off_commands(prefix: list[str] | None = None) -> list[list[str]]:
    prefix = prefix if prefix is not None else tailscale_command()
    return [[*prefix, "serve", f"--https={port}", "off"] for port in SERVE_PORTS]


def verify_serve_config(config: dict, dns_name: str, *, require_all: bool = True) -> list[str]:
    """Violations of the Serve allowlist in `tailscale serve status --json` (host masked)."""
    mask = "<node>"
    expected = serve_expected(dns_name)
    problems: list[str] = []
    for port in (config.get("TCP") or {}):
        if str(port) not in {str(item) for item in SERVE_PORTS}:
            problems.append(f"Serve listens on unexpected port {port}")
    funnel = config.get("AllowFunnel") or {}
    for hostport, enabled in funnel.items():
        if enabled:
            problems.append(f"Funnel is enabled for {str(hostport).replace(dns_name, mask)}")
    web = config.get("Web") or {}
    for hostport, spec in web.items():
        shown = str(hostport).replace(dns_name, mask)
        if hostport not in expected:
            problems.append(f"unexpected Serve listener {shown}")
            continue
        handlers = (spec or {}).get("Handlers") or {}
        for path, handler in handlers.items():
            want = expected[hostport].get(path)
            if want is None:
                problems.append(f"{shown}: unexpected published path {path}")
                continue
            if set(handler) != {"Proxy"} or handler.get("Proxy") != want:
                problems.append(f"{shown}{path}: handler must be a Proxy to {want}")
        if require_all:
            for path in sorted(set(expected[hostport]) - set(handlers)):
                problems.append(f"{shown}: missing published path {path}")
    if require_all:
        for hostport in expected:
            if hostport not in web:
                problems.append(f"{hostport.replace(dns_name, mask)}: Serve listener missing")
    return problems


def loopback_violations(rows: list[dict]) -> list[str]:
    """Published container ports that are not bound to loopback."""
    bad = []
    for row in rows:
        for publisher in row.get("Publishers") or []:
            if publisher.get("PublishedPort") and publisher.get("URL") not in ("127.0.0.1", "::1"):
                bad.append(
                    f"{row.get('Service') or row.get('Name')}: port {publisher['PublishedPort']} "
                    f"bound to {publisher.get('URL') or 'all interfaces'}"
                )
    return bad


def probe_status(url: str) -> int:
    """Final HTTP status of a GET sent with the path EXACTLY as given (like curl --path-as-is).

    Same-host redirects (e.g. a proxy cleaning `..`) are followed up to 3 hops so the verdict is
    about where the request really ends up. Raises OSError if unreachable.
    """
    parts = urllib.parse.urlsplit(url)
    host, port = parts.hostname or "", parts.port or 443
    target = parts.path + (f"?{parts.query}" if parts.query else "")
    for _hop in range(4):
        connection = http.client.HTTPSConnection(host, port, timeout=10)
        try:
            connection.request("GET", target)
            response = connection.getresponse()
            response.read()
            location = response.getheader("Location") or ""
            status = response.status
        finally:
            connection.close()
        if 300 <= status < 400 and location:
            redirected = urllib.parse.urlsplit(location)
            if redirected.hostname not in (None, host):
                return status  # off-host redirect: report it, never follow
            target = redirected.path + (f"?{redirected.query}" if redirected.query else "")
            continue
        return status
    return 599  # redirect loop counts as a failure


def forbidden_path_problems(dns_name: str, probe=probe_status) -> list[str]:
    problems = []
    for port in SERVE_PORTS:
        for path in SERVE_FORBIDDEN_PATHS:
            try:
                status = probe(f"https://{dns_name}:{port}{path}")
            except (urllib.error.URLError, http.client.HTTPException, OSError) as exc:
                problems.append(f"port {port} {path}: unreachable ({exc.__class__.__name__})")
                continue
            if status < 400:
                problems.append(f"port {port} {path}: answered {status}, expected a denial")
    return problems


def tailscale_dns_name() -> str:
    status = json.loads(run_tailscale("status", "--json").stdout)
    name = str(((status.get("Self") or {}).get("DNSName")) or "").rstrip(".")
    if not name:
        raise SystemExit("Tailscale is not connected: no DNS name for this node")
    return name


def tailscale_serve_config() -> dict:
    result = run_tailscale("serve", "status", "--json", check=False)
    if result.returncode != 0:
        raise SystemExit(f"tailscale serve status failed: {result.stderr.strip()}")
    return json.loads(result.stdout or "{}")


def validate_serve_environment(values: dict[str, str], dns_name: str) -> None:
    if values.get("DEBUG") != "0":
        raise SystemExit("Refusing Serve: set DEBUG=0 in .env.home first (HOME_LAB.md)")
    hosts = validate_allowed_hosts(values.get("ALLOWED_HOSTS", ""))
    if dns_name.lower() not in {host.lower() for host in hosts}:
        raise SystemExit(
            "Refusing Serve: ALLOWED_HOSTS must contain this node's exact Tailscale DNS name "
            "(see `tailscale status`); add it to .env.home and run `up` again"
        )


def serve_on() -> None:
    require_environment()
    dns_name = tailscale_dns_name()
    validate_serve_environment(read_home_environment(), dns_name)
    foreign = verify_serve_config(tailscale_serve_config(), dns_name, require_all=False)
    if foreign:
        raise SystemExit(
            "Existing Serve configuration is not the hardened allowlist; run `serve-off` first:\n  "
            + "\n  ".join(foreign)
        )
    for command in serve_on_commands():
        run(command)
    serve_check()


def serve_off() -> None:
    for command in serve_off_commands():
        run(command, check=False)
    leftover = tailscale_serve_config()
    if leftover.get("Web") or leftover.get("TCP"):
        raise SystemExit("Serve still has handlers after `off`; inspect `tailscale serve status`")
    print("Tailscale Serve is off on 443 and 8443")


def serve_check() -> None:
    require_environment()
    dns_name = tailscale_dns_name()
    validate_serve_environment(read_home_environment(), dns_name)  # DEBUG=0 + exact ALLOWED_HOSTS
    problems = verify_serve_config(tailscale_serve_config(), dns_name)
    rows = parse_compose_ps(run_capture(compose_command("ps", "--format", "json")))
    problems += loopback_violations(rows)
    problems += forbidden_path_problems(dns_name)
    if problems:
        raise SystemExit("Serve check FAILED:\n  " + "\n  ".join(problems))
    print("Serve check PASS: allowlisted paths only, no Funnel, forbidden paths denied, loopback binds")


def _backend_shell(code: str, *, env: dict[str, str], stdin: str | None = None) -> None:
    command = compose_command("exec", "-T")
    for name, value in env.items():
        command += ["-e", f"{name}={value}"]
    command += ["backend", "python", "manage.py", "shell", "-c", code]
    subprocess.run(command, cwd=ROOT, check=True, text=True, input=stdin)


TENANT_NAME_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9 ._-]{1,99}$")


def create_tenant(name: str) -> None:
    """Idempotently create an ACTIVE test tenant (no demo data, no extra permissions)."""
    require_environment()
    if not TENANT_NAME_PATTERN.fullmatch(name):
        raise SystemExit("Tenant name must be 2-100 chars of letters, digits, space, '.', '_', '-'")
    code = (
        "import os\n"
        "from users.models import Tenant\n"
        "name = os.environ['HOME_LAB_TENANT']\n"
        "tenant = Tenant.objects.filter(name=name).order_by('created_at').first()\n"
        "if tenant is None:\n"
        "    tenant = Tenant.objects.create(name=name, is_active=True)\n"
        "    print('created tenant ' + str(tenant.id))\n"
        "elif not tenant.is_active:\n"
        "    raise SystemExit('tenant exists but is inactive: ' + str(tenant.id))\n"
        "else:\n"
        "    print('tenant already exists ' + str(tenant.id))\n"
    )
    _backend_shell(code, env={"HOME_LAB_TENANT": name})


def create_test_account(username: str, tenant: str, *, password_stdin: bool = False) -> None:
    """Create an ATHLETE account in an existing ACTIVE tenant; the password is never stored.

    Without a tenant the backend rejects every ride (`tenant_context_required`) and the app's
    onboarding city list stays empty, so the tenant is mandatory and must already exist.
    """
    require_environment()
    if not TEST_ACCOUNT_PATTERN.fullmatch(username):
        raise SystemExit("Username must be 3-30 chars of a-z, 0-9, '_', '.', '-'")
    if not TENANT_NAME_PATTERN.fullmatch(tenant or ""):
        raise SystemExit("A tenant is required: create one with `create-tenant` and pass --tenant")
    if password_stdin:
        password = sys.stdin.readline().rstrip("\r\n")
    else:
        password = getpass.getpass("Test account password (not echoed, not stored): ")
        if password != getpass.getpass("Repeat password: "):
            raise SystemExit("Passwords differ")
    code = (
        "import os, sys\n"
        "from django.contrib.auth import get_user_model\n"
        "from django.contrib.auth.password_validation import validate_password\n"
        "from users.models import Tenant\n"
        "User = get_user_model()\n"
        "name = os.environ['HOME_LAB_TEST_USER']\n"
        "tenant = Tenant.objects.filter(name=os.environ['HOME_LAB_TEST_TENANT'], is_active=True)"
        ".order_by('created_at').first()\n"
        "if tenant is None:\n"
        "    raise SystemExit('active tenant not found: create it with create-tenant first')\n"
        "password = sys.stdin.readline().rstrip('\\n')\n"
        "if User.objects.filter(username=name).exists(): raise SystemExit('account already exists')\n"
        "validate_password(password)\n"
        "user = User.objects.create_user(username=name, email=name + '@example.invalid',"
        " password=password, role='ATHLETE', tenant=tenant)\n"
        "assert user.tenant_id == tenant.id\n"
        "print('created ' + name + ' in tenant ' + str(tenant.id))\n"
    )
    _backend_shell(
        code,
        env={"HOME_LAB_TEST_USER": username, "HOME_LAB_TEST_TENANT": tenant},
        stdin=password + "\n",
    )


RIDE_SQL = """\
SET default_transaction_read_only = on;
SELECT a.id, a.type, a.start_time, coalesce(a.end_time::text, ''), round(a.distance::numeric, 1),
       a.is_verified,
       (SELECT count(*) FROM gps_points g WHERE g.activity_id = a.id) AS gps_points,
       -- Receipts may repeat and overlap after points were sent again, so no sums here.
       (SELECT count(*) FROM gps_points g WHERE g.activity_id = a.id AND EXISTS (
            SELECT 1 FROM telemetry_ingest_receipts r WHERE r.activity_id = a.id
            AND g.seq BETWEEN r.max_seq - r.point_count + 1 AND r.max_seq)) AS confirmed_points,
       (SELECT count(*) FROM telemetry_ingest_receipts r WHERE r.activity_id = a.id
            AND r.persisted_count > (SELECT count(*) FROM gps_points g WHERE g.activity_id = a.id
            AND g.seq BETWEEN r.max_seq - r.point_count + 1 AND r.max_seq)) AS short_batches
FROM activities_activity a JOIN users_user u ON u.id = a.user_id
WHERE u.username = :'uname' ORDER BY a.id DESC LIMIT 5;
"""


def evaluate_latest_ride(rows: list[list[str]]) -> list[str]:
    """Reasons the NEWEST ride (rows[0], id DESC) is not a verified one; [] means PASS.

    Older rides never rescue a bad newest ride: they are only listed.
    """
    if not rows:
        return ["no activity found for this account"]
    ride = rows[0]
    problems = []
    if not ride[3].strip():
        problems.append("latest ride has no end_time (not finalized)")
    gps_points = int(ride[6] or 0)
    confirmed_points = int(ride[7] or 0)
    short_batches = int(ride[8] or 0)
    if gps_points <= 0:
        problems.append("latest ride has no stored GPS points")
    if gps_points != confirmed_points:
        problems.append(f"stored points ({gps_points}) != confirmed points ({confirmed_points})")
    if short_batches:
        problems.append(f"{short_batches} confirmed batches have points that are not stored")
    return problems


def _database_rows(values: dict[str, str], sql: str, columns: int, **variables) -> list[list[str]]:
    """Rows with at least ``columns`` cells; ``variables`` are quoted by psql (``:'name'``)."""
    settings = [part for key, value in variables.items() for part in ("-v", f"{key}={value}")]
    command = compose_command(
        "exec", "-T", "db", "psql", "-U", values["POSTGRES_USER"], "-d", values["POSTGRES_DB"],
        "-v", "ON_ERROR_STOP=1", *settings, "-At", "-F", "|",
    )
    result = subprocess.run(command, cwd=ROOT, check=True, text=True, capture_output=True, input=sql)
    return [
        [cell.strip() for cell in line.split("|")]
        for line in result.stdout.splitlines()
        if line.count("|") >= columns - 1
    ]


def verify_ride(username: str) -> None:
    """Read-only check that the latest ride (activity + telemetry points) reached the database."""
    require_environment()
    if not TEST_ACCOUNT_PATTERN.fullmatch(username):
        raise SystemExit("Invalid username")
    values = read_home_environment()
    rows = _database_rows(values, RIDE_SQL, 9, uname=username)
    print("id | type | start | end | distance_m | verified | gps_points | confirmed_points | short_batches")
    for index, row in enumerate(rows):
        print(("-> LATEST: " if index == 0 else "   older:  ") + " | ".join(row))
    problems = evaluate_latest_ride(rows)
    if problems:
        raise SystemExit("Ride verification FAILED: " + "; ".join(problems))
    print("Ride verification PASS: the latest ride is finalized and all points are stored")


ACCOUNT_NAME_PATTERN = re.compile(r"^[\w.@+-]{1,150}$")
DELIVERY_HELP = """\
How long the points of the latest rides took to reach the server after STOP.

STOP is the time of the phone, the last batch the time of the server, so a wrong phone
clock changes the result. The time includes any lack of coverage: the server cannot tell
it from slow sending. The end of the ride has no time of arrival of its own, so the table
only says whether the server has it; it takes the end only once all points are there.
Receipts are kept for 30 days. Accounts are named only to choose rides, never shown.
"""
DELIVERY_SQL = """\
SET default_transaction_read_only = on;
WITH chosen AS (SELECT string_to_array(:'only', ',') AS only_names,
                       string_to_array(:'skip', ',') AS skip_names)
SELECT 'unknown', name, '', '' FROM chosen, unnest(only_names || skip_names) AS name
WHERE NOT EXISTS (SELECT 1 FROM users_user u WHERE u.username = name);
WITH chosen AS (SELECT string_to_array(:'only', ',') AS only_names,
                       string_to_array(:'skip', ',') AS skip_names)
SELECT 'ride', a.id,
       coalesce(to_char(a.end_time AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS'), ''),
       coalesce(round(extract(epoch FROM (SELECT max(r.acked_at) FROM telemetry_ingest_receipts r
                                          WHERE r.activity_id = a.id) - a.end_time))::text, '')
FROM activities_activity a JOIN users_user u ON u.id = a.user_id CROSS JOIN chosen
WHERE (cardinality(only_names) = 0 OR u.username = ANY (only_names))
  AND NOT u.username = ANY (skip_names)
  AND coalesce(a.external_id, '') = ''  -- not from Strava or Garmin
  AND a.start_time > now() - interval '30 days'
ORDER BY a.start_time DESC, a.id DESC LIMIT :'last'::int;
"""


def _spoken_time(seconds: float) -> str:
    minutes, rest = divmod(round(seconds), 60)
    hours, minutes = divmod(minutes, 60)
    if hours:
        return f"{hours} h {minutes} min"
    return f"{minutes} min {rest} s" if minutes else f"{rest} s"


def delivery_report(rides: list[list[str]]) -> list[str]:
    """Lines to print for rows of ride number, STOP and seconds to the last batch."""
    lines = ["ride | STOP (UTC, clock of the phone) | last batch after STOP | end of the ride"]
    counted = []
    for number, stop, seconds in rides:
        if not stop:
            wait = "-"
        elif not seconds:
            wait = "no batch"
        elif float(seconds) < 0:
            wait = f"{_spoken_time(-float(seconds))} BEFORE STOP, not counted"
        else:
            counted.append(float(seconds))
            wait = _spoken_time(counted[-1])
        lines.append(f"{number} | {stop or '-'} | {wait} | {'received' if stop else 'NOT received'}")
    if counted:
        lines.append(
            f"Counted {len(counted)} of {len(rides)} rides: "
            f"median {_spoken_time(statistics.median(counted))}, longest {_spoken_time(max(counted))}"
        )
    else:
        lines.append(f"Counted 0 of {len(rides)} rides")
    if any("BEFORE STOP" in line for line in lines):
        lines.append("BEFORE STOP: everything had already arrived, or the phone clock is ahead.")
    return lines


def ride_delivery(last: int, only: str | None, skip: list[str]) -> None:
    """Read-only; see ``DELIVERY_HELP``."""
    require_environment()
    names = [*([only] if only else []), *skip]
    if not all(ACCOUNT_NAME_PATTERN.fullmatch(name) for name in names):
        raise SystemExit("Invalid username")
    if not 1 <= last <= 500:
        raise SystemExit("--last takes a number from 1 to 500")
    rows = _database_rows(
        read_home_environment(), DELIVERY_SQL, 4, only=only or "", skip=",".join(skip), last=last
    )
    if any(row[0] == "unknown" for row in rows):
        # Otherwise a typing error would quietly mix test rides with the others.
        raise SystemExit("No such account; check the names after --user and --skip-user")
    print("\n".join(delivery_report([row[1:] for row in rows if row[0] == "ride"])))


# Raw GPS points are removed after 30 days, also those of a ride that was never ended.
OPEN_RIDE_WARNING_DAYS = 20
OPEN_RIDES_SQL = f"""\
SET default_transaction_read_only = on;
SELECT 'open', floor(extract(epoch FROM now() - start_time) / 86400)::int
FROM activities_activity
WHERE end_time IS NULL AND start_time < now() - interval '{OPEN_RIDE_WARNING_DAYS} days'
ORDER BY start_time;
"""


def print_open_rides() -> None:
    """Warn about rides left open for long; reads only, shows no account and no ride number."""
    try:
        require_environment()
        rows = _database_rows(read_home_environment(), OPEN_RIDES_SQL, 2)
    except (Exception, SystemExit) as error:
        # A warning of its own must not hide why the check above failed.
        print(f"Open rides: not checked ({type(error).__name__})")
        return
    ages = [age for kind, age in rows if kind == "open"]
    if ages:
        print(
            f"WARNING: {len(ages)} rides open for more than {OPEN_RIDE_WARNING_DAYS} days; "
            f"age in days: {', '.join(ages)}. GPS points are removed after 30 days."
        )


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="action", required=True)
    sub.add_parser("init")
    for name in ("up", "config"):
        item = sub.add_parser(name)
        item.add_argument("--routing", action="store_true")
        item.add_argument("--simulation", action="store_true")
        item.add_argument("--tracking", action="store_true")
        item.add_argument("--all-admin", action="store_true")
    sub.add_parser("migrate")
    sub.add_parser("check")
    sub.add_parser("status")
    sub.add_parser("down")
    sub.add_parser("backup")
    sub.add_parser("daily-backup", help="the backup of the nightly timer")
    prune = sub.add_parser("prune-backups")
    prune.add_argument("--days", type=int, default=BACKUP_RETENTION_DAYS)
    prune.add_argument("--yes", action="store_true", help="delete; without it only list")
    sub.add_parser("verify-restore").add_argument("path", type=Path)
    restore = sub.add_parser("restore", help="open a backup in a separate database and keep it")
    restore.add_argument("path", type=Path)
    restore.add_argument("--database", required=True, help="new database; never the live one")
    sub.add_parser("operator-gate")
    sub.add_parser("p3-recovery-drill")
    sub.add_parser("cold-start-smoke")
    sub.add_parser("updates-off", help="stop handing out fixes of the app and check it")
    for name in ("serve-on", "serve-off", "serve-check"):
        sub.add_parser(name)
    sub.add_parser("create-tenant").add_argument("name")
    account = sub.add_parser("create-test-account")
    account.add_argument("username")
    account.add_argument("--tenant", required=True, help="existing ACTIVE tenant (create-tenant)")
    account.add_argument(
        "--password-stdin", action="store_true", help="read the password from stdin (CI)"
    )
    sub.add_parser("verify-ride").add_argument("username")
    delivery = sub.add_parser(
        "ride-delivery",
        description=DELIVERY_HELP,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    delivery.add_argument("--last", type=int, default=20, help="how many rides (default 20)")
    whose = delivery.add_mutually_exclusive_group()
    whose.add_argument("--user", help="only the rides of this account")
    whose.add_argument(
        "--skip-user", action="append", default=[], help="leave an account out; may be repeated"
    )
    return parser.parse_args()


def ignore_shell_updates_settings() -> None:
    """Compose puts a variable of the shell before .env.home; for fixes only the file counts."""
    for name in UPDATES_SETTINGS:
        if os.environ.pop(name, None) is not None:
            print(f"Ignored {name} set in the shell: only .env.home counts")


def main() -> None:
    args = parse_args()
    ignore_shell_updates_settings()
    if args.action == "init":
        initialize()
    elif args.action == "up":
        up(args)
    elif args.action == "config":
        require_environment()
        run(compose_command("config", "--quiet", profiles=profiles(args)))
    elif args.action == "migrate":
        require_environment()
        guard_legacy_database()
        apply_migrations()
    elif args.action == "check":
        import home_backup

        try:
            check_health()
        finally:
            # Also when the server is not healthy: that is when it matters.
            home_backup.print_status()
            print_open_rides()
    elif args.action == "status":
        require_environment()
        run(compose_command("ps"))
    elif args.action == "down":
        require_environment()
        guard_legacy_database()
        run(compose_command("down"))
    elif args.action == "backup":
        backup()
    elif args.action == "daily-backup":
        import home_backup

        home_backup.daily_backup()
    elif args.action == "prune-backups":
        removed = prune_backups(args.days, delete=args.yes)
        print(f"{'Pruned' if args.yes else 'Would prune'} {len(removed)} encrypted backup(s)")
    elif args.action == "verify-restore":
        verify_restore(args.path)
    elif args.action == "restore":
        if args.database == RECOVERY_DATABASE:
            # The next verify-restore would replace it without a word.
            raise SystemExit(f"{RECOVERY_DATABASE} is for verify-restore only; choose another name")
        restore_backup(args.path, args.database)
        print(f"Restored into database {args.database}")
    elif args.action == "operator-gate":
        operator_gate()
    elif args.action == "p3-recovery-drill":
        p3_recovery_drill()
    elif args.action == "cold-start-smoke":
        cold_start_smoke()
    elif args.action == "updates-off":
        updates_off()
    elif args.action == "serve-on":
        serve_on()
    elif args.action == "serve-off":
        serve_off()
    elif args.action == "serve-check":
        serve_check()
    elif args.action == "create-tenant":
        create_tenant(args.name)
    elif args.action == "create-test-account":
        create_test_account(args.username, args.tenant, password_stdin=args.password_stdin)
    elif args.action == "verify-ride":
        verify_ride(args.username)
    elif args.action == "ride-delivery":
        ride_delivery(args.last, args.user, args.skip_user)


if __name__ == "__main__":
    main()
