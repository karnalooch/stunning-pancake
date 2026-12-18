#!/usr/bin/env python3
"""Operate the isolated 4VELO home lab through Docker Compose."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import secrets
import subprocess
import time
import urllib.request
from datetime import UTC, datetime
from pathlib import Path

from backup_crypto import decode_key, decrypt_file_to_stream, encrypt_stream, generate_key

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
BACKUP_SUFFIX = ".dump.enc"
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
        if "no such" in result.stderr.lower():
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
        if "no such" in inspected.stderr.lower():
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
    print("Home lab core services and HTTP health endpoints are ready")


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


def prune_backups(retention_days: int = BACKUP_RETENTION_DAYS) -> list[Path]:
    """Delete only canonical encrypted artifacts older than the retention policy."""
    if retention_days < 1:
        raise ValueError("backup retention must be at least one day")
    if not BACKUP_DIR.exists():
        return []

    cutoff = time.time() - retention_days * 24 * 60 * 60
    removed: list[Path] = []
    for artifact in BACKUP_DIR.glob("4velo-home-*.dump.enc"):
        if artifact.is_file() and artifact.stat().st_mtime < cutoff:
            artifact.unlink()
            removed.append(artifact)
    return removed


def backup() -> Path:
    """Stream pg_dump directly into AES-256-GCM without plaintext staging."""
    require_environment()
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    stamp = time.strftime("%Y%m%d-%H%M%S", time.gmtime())
    destination = BACKUP_DIR / f"4velo-home-{stamp}{BACKUP_SUFFIX}"
    key = home_env_value("BACKUP_ENCRYPTION_KEY")
    dump = (
        'exec pg_dump --format=custom --no-owner --no-acl '
        '--username="$POSTGRES_USER" "$POSTGRES_DB"'
    )
    command = compose_command("exec", "-T", "db", "sh", "-c", dump)
    process = subprocess.Popen(command, cwd=ROOT, stdout=subprocess.PIPE)
    if process.stdout is None:
        process.kill()
        process.wait()
        raise RuntimeError("pg_dump stdout pipe was not created")

    try:
        encrypt_stream(process.stdout, destination, key)
    except Exception:
        destination.unlink(missing_ok=True)
        if process.poll() is None:
            process.terminate()
        process.wait()
        raise
    finally:
        process.stdout.close()

    return_code = process.wait()
    if return_code != 0:
        destination.unlink(missing_ok=True)
        raise subprocess.CalledProcessError(return_code, command)

    removed = prune_backups()
    print(f"Encrypted backup created: {destination}")
    if removed:
        print(f"Pruned {len(removed)} encrypted backup(s) older than {BACKUP_RETENTION_DAYS} days")
    return destination


def grant_runtime_role(database: str) -> None:
    """Reapply application-role grants omitted intentionally from ACL-free backups."""
    app_user = home_env_value("APP_DB_USER", "4velo_runtime")
    grants = r'''psql --username="$POSTGRES_USER" --dbname="$1" --set=ON_ERROR_STOP=1 --set=app_user="$2" <<'SQL'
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


def restore_backup(path: Path, database: str = RECOVERY_DATABASE) -> None:
    """Authenticate and stream-decrypt an encrypted artifact into isolated pg_restore."""
    require_environment()
    source = validate_backup(path)
    key = home_env_value("BACKUP_ENCRYPTION_KEY")
    restore = '''dropdb --if-exists --force --username="$POSTGRES_USER" "$1"
createdb --username="$POSTGRES_USER" "$1"
exec pg_restore --exit-on-error --no-owner --no-acl --username="$POSTGRES_USER" --dbname="$1"'''
    command = compose_command("exec", "-T", "db", "sh", "-c", restore, "sh", database)
    process = subprocess.Popen(command, cwd=ROOT, stdin=subprocess.PIPE)
    if process.stdin is None:
        process.kill()
        process.wait()
        raise RuntimeError("pg_restore stdin pipe was not created")

    try:
        decrypt_file_to_stream(source, process.stdin, key)
        process.stdin.close()
        return_code = process.wait()
        if return_code != 0:
            raise subprocess.CalledProcessError(return_code, command)
        grant_runtime_role(database)
    except Exception:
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
    cleanup = 'dropdb --if-exists --force --username="$POSTGRES_USER" "$1"'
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
    source = validate_backup(path)
    restore_backup(source, RECOVERY_DATABASE)
    check = 'psql --username="$POSTGRES_USER" --dbname="$1" --tuples-only --command="SELECT count(*) FROM django_migrations;"'
    try:
        run(
            compose_command(
                "exec", "-T", "db", "sh", "-c", check, "sh", RECOVERY_DATABASE
            )
        )
        print("Backup restored successfully into an isolated verification database")
    finally:
        drop_database(RECOVERY_DATABASE)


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
        "backup_retention_days": BACKUP_RETENTION_DAYS,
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
    prune = sub.add_parser("prune-backups")
    prune.add_argument("--days", type=int, default=BACKUP_RETENTION_DAYS)
    restore = sub.add_parser("verify-restore")
    restore.add_argument("path", type=Path)
    sub.add_parser("operator-gate")
    sub.add_parser("p3-recovery-drill")
    sub.add_parser("cold-start-smoke")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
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
        check_health()
    elif args.action == "status":
        require_environment()
        run(compose_command("ps"))
    elif args.action == "down":
        require_environment()
        guard_legacy_database()
        run(compose_command("down"))
    elif args.action == "backup":
        backup()
    elif args.action == "prune-backups":
        removed = prune_backups(args.days)
        print(f"Pruned {len(removed)} encrypted backup(s)")
    elif args.action == "verify-restore":
        verify_restore(args.path)
    elif args.action == "operator-gate":
        operator_gate()
    elif args.action == "p3-recovery-drill":
        p3_recovery_drill()
    elif args.action == "cold-start-smoke":
        cold_start_smoke()


if __name__ == "__main__":
    main()
