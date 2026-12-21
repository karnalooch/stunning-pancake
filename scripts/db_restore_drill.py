#!/usr/bin/env python3
"""CI: does an encrypted home lab backup give the rides back?

Invented data only. It uses the real home lab project and removes its volumes, so it runs
only on a GitHub Actions runner that has no ``.env.home`` of its own.
"""

from __future__ import annotations

import os
import subprocess
import sys
import time
from datetime import UTC, datetime
from pathlib import Path

import home_lab

ROLE = "4velo_runtime"
TENANT_A = "5a7cba35-33d2-4f89-9ca8-621fdd06a001"
RESTORED = "drill_restored"
# What the home server ran when its backup was made.
OLD_CODE = "419e85c6"
RESULTS: list[tuple[str, bool, str]] = []


def step(title: str) -> None:
    print(f"\n=== {title}", flush=True)


def check(name: str, ok: bool, detail: str = "") -> bool:
    RESULTS.append((name, ok, detail))
    print(f"{'PASS' if ok else 'FAIL'}: {name} {detail}".rstrip(), flush=True)
    return ok


def compose(*args: str, profiles: tuple[str, ...] = ()) -> None:
    home_lab.run(home_lab.compose_command(*args, profiles=profiles))


def sql(database: str, script: str) -> list[str]:
    shell = 'PGTZ=UTC exec psql -X -q -At -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$1" -f -'
    result = subprocess.run(
        home_lab.compose_command("exec", "-T", "db", "sh", "-c", shell, "sh", database),
        cwd=home_lab.ROOT,
        input=script,
        text=True,
        capture_output=True,
        check=False,
    )
    if result.returncode != 0:
        raise RuntimeError(f"psql on {database} failed: {result.stderr.strip()}")
    return [line for line in result.stdout.splitlines() if line]


# Rows are compared per ride, so that one ride cannot make up for another.
DATA_SQL = """
SELECT 'ride ' || id || ' ' || md5(a::text) FROM activities_activity a ORDER BY id;
SELECT 'points ' || coalesce(activity_id::text, '-') || ' n=' || count(*) || ' ' || min(time)
       || ' ' || max(time) || ' ' || md5(string_agg(p::text, '|' ORDER BY time, seq, device_id))
  FROM gps_points p GROUP BY activity_id ORDER BY activity_id;
SELECT 'receipts ' || activity_id || ' n=' || count(*) || ' max_seq=' || max(max_seq) || ' '
       || md5(string_agg(r::text, '|' ORDER BY client_batch_id))
  FROM telemetry_ingest_receipts r GROUP BY activity_id ORDER BY activity_id;
SELECT 'sequence ' || schemaname || '.' || sequencename || ' ' || coalesce(last_value::text, '-')
  FROM pg_sequences WHERE schemaname IN ('public', 'telemetry') ORDER BY 1;
SELECT 'live n=' || count(*) || ' ' || coalesce(md5(string_agg(e::text, '|' ORDER BY time, device_id)), '-')
  FROM telemetry.live_position_events e;
SELECT 'hypertable ' || hypertable_schema || '.' || hypertable_name || ' chunks=' || num_chunks
       || ' compression=' || compression_enabled
  FROM timescaledb_information.hypertables ORDER BY 1;
SELECT 'job ' || proc_name || ' ' || hypertable_name
  FROM timescaledb_information.jobs WHERE hypertable_name IS NOT NULL ORDER BY 1;
SELECT 'index ' || schemaname || '.' || indexname
  FROM pg_indexes WHERE tablename IN ('gps_points', 'live_position_events') ORDER BY 1;
"""

RIGHTS_SQL = f"""
SELECT 'rls ' || c.relname || ' ' || c.relrowsecurity || ' forced=' || c.relforcerowsecurity
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
 WHERE n.nspname = 'public' AND c.relrowsecurity ORDER BY 1;
SELECT 'policy ' || tablename || ' ' || policyname || ' ' || cmd || ' ' || roles::text || ' '
       || coalesce(qual, '-') || ' / ' || coalesce(with_check, '-')
  FROM pg_policies ORDER BY tablename, policyname;
SELECT 'role super=' || rolsuper || ' bypassrls=' || rolbypassrls || ' createrole=' || rolcreaterole
       || ' createdb=' || rolcreatedb || ' login=' || rolcanlogin
  FROM pg_roles WHERE rolname = '{ROLE}';
SELECT 'may ' || c.relname || ' ' || concat_ws(',',
         CASE WHEN has_table_privilege(r.oid, c.oid, 'SELECT') THEN 'r' END,
         CASE WHEN has_table_privilege(r.oid, c.oid, 'INSERT') THEN 'a' END,
         CASE WHEN has_table_privilege(r.oid, c.oid, 'UPDATE') THEN 'w' END,
         CASE WHEN has_table_privilege(r.oid, c.oid, 'DELETE') THEN 'd' END)
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace CROSS JOIN pg_roles r
 WHERE r.rolname = '{ROLE}' AND n.nspname = 'public' AND c.relkind IN ('r', 'p', 'v', 'm')
 ORDER BY 1;
"""

ISOLATION_SQL = f"""
SET ROLE "{ROLE}";
SELECT 'no context ' || count(*) FROM activities_activity;
SET app.tenant_id = '{TENANT_A}';
SELECT 'tenant A ' || count(*) FROM activities_activity;
SET app.tenant_id = '';
SET app.is_global_owner = 'true';
SELECT 'global owner ' || count(*) FROM activities_activity;
"""


def seed(database: str) -> None:
    anchor = datetime.now(UTC).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    compose(
        "run", "--rm", "backend_migrate", "python", "manage.py", "seed_p3_recovery_fixture",
        "--anchor", anchor, profiles=(home_lab.BOOTSTRAP_PROFILE,),
    )
    # More rides (some not finished), points across many weekly parts, many receipts.
    sql(database, """
INSERT INTO activities_activity
SELECT (jsonb_populate_record(a, jsonb_build_object(
          'id', nextval(pg_get_serial_sequence('activities_activity', 'id')),
          'external_id', 'DRILL-' || g, 'route_fingerprint', md5(g::text),
          'end_time', CASE WHEN g > 3 THEN NULL ELSE a.end_time END))).*
  FROM activities_activity a, generate_series(1, 5) g
 WHERE a.external_id = 'P3-RECOVERY-A';
INSERT INTO gps_points (time, device_id, user_id, lat, lon, speed_ms, accuracy_m, activity_id,
                        seq, altitude_m)
SELECT a.start_time - (g % 70) * interval '1 day' + g * interval '1 second', 'drill-device',
       a.user_id, 52 + g * 1e-6, 21 + g / 3e6, g % 9 + 0.1, 3, a.id, 1000 + g,
       CASE WHEN g % 3 = 0 THEN NULL ELSE 100 + g % 50 + 0.25 END
  FROM activities_activity a, generate_series(1, 1500) g;
INSERT INTO telemetry_ingest_receipts (client_batch_id, activity_id, user_id, point_count,
       persisted_count, dropped_privacy, max_seq, payload_fingerprint)
SELECT 'drill-' || a.id || '-' || g, a.id, a.user_id, 50, 49, 1, g * 50, md5(g::text)
  FROM activities_activity a, generate_series(1, 30) g;
""")


def add_live_positions(database: str) -> None:
    sql(database, """
INSERT INTO telemetry.live_position_events (time, device_id, lat, lng, city_slug)
SELECT now() - interval '12 days' + g * interval '1 minute', 'drill-' || (g % 3), 52, 21, 'drill'
  FROM generate_series(1, 3000) g;
SELECT compress_chunk(c, if_not_compressed => TRUE)
  FROM show_chunks('telemetry.live_position_events', older_than => INTERVAL '8 days') c;
""")


def differences(expected: list[str], actual: list[str]) -> str:
    lost = [line for line in expected if line not in actual]
    new = [line for line in actual if line not in expected]
    for line in lost[:8]:
        print(f"  expected: {line}")
    for line in new[:8]:
        print(f"  got:      {line}")
    return f"{len(lost)} of {len(expected)} lines differ" if lost or new else ""


def writes_after_restore(database: str) -> None:
    try:
        lines = sql(database, """
SELECT 'restoring ' || current_setting('timescaledb.restoring');
SET ROLE "4velo_runtime";
SET app.is_global_owner = 'true';
INSERT INTO gps_points (time, device_id, user_id, lat, lon, activity_id, seq)
SELECT start_time, 'after-restore-old', user_id, 52, 21, id, 999998
  FROM activities_activity ORDER BY id LIMIT 1;
INSERT INTO gps_points (time, device_id, user_id, lat, lon, activity_id, seq)
SELECT now() + interval '30 days', 'after-restore', user_id, 52, 21, id, 999999
  FROM activities_activity ORDER BY id LIMIT 1;
SELECT 'new point ' || count(*) FROM gps_points WHERE device_id = 'after-restore';
INSERT INTO telemetry_ingest_receipts (client_batch_id, activity_id, user_id, point_count,
       persisted_count, dropped_privacy, max_seq, payload_fingerprint)
SELECT 'after-restore', id, user_id, 1, 1, 0, 999999, 'x' FROM activities_activity ORDER BY id LIMIT 1;
INSERT INTO activities_activity
SELECT (jsonb_populate_record(a, jsonb_build_object(
          'id', nextval(pg_get_serial_sequence('activities_activity', 'id')),
          'external_id', 'after-restore', 'route_fingerprint', md5('after-restore')))).*
  FROM activities_activity a ORDER BY id LIMIT 1;
SELECT 'new ride ' || (max(id) = (SELECT id FROM activities_activity WHERE external_id = 'after-restore'))
  FROM activities_activity;
""")
        ok = lines[-3:] == ["restoring off", "new point 1", "new ride true"]
        check("new point, receipt and ride can be written", ok, "" if ok else str(lines))
    except RuntimeError as exc:
        check("new point, receipt and ride can be written", False, str(exc)[:300])


def restore(label: str, artifact: Path, source: list[str], rights: list[str], seen: list[str]) -> None:
    step(label)
    try:
        home_lab.restore_backup(artifact, RESTORED)
    except (subprocess.CalledProcessError, RuntimeError, SystemExit) as exc:
        check(f"{label}: restore_backup", False, type(exc).__name__)
        return
    check(f"{label}: restore_backup", True)
    try:
        found = differences(source, sql(RESTORED, DATA_SQL))
        check(f"{label}: every ride, point and receipt", not found, found)
        found = differences(rights, sql(RESTORED, RIGHTS_SQL))
        check(f"{label}: row security and rights", not found, found)
        found = differences(seen, sql(RESTORED, ISOLATION_SQL))
        check(f"{label}: what the application role sees", not found, found)
    except RuntimeError as exc:
        check(f"{label}: the restored database can be read", False, str(exc)[:300])
        return
    writes_after_restore(RESTORED)
    home_lab.drop_database(RESTORED)


def verify_fails(name: str, artifact: Path, *wanted: str) -> None:
    try:
        home_lab.verify_restore(artifact)
    except SystemExit as exc:
        message = str(exc)
        check(name, all(part in message for part in wanted), message[:200])
    else:
        check(name, False, "verify-restore passed")


def rejects_spoiled(database: str, name: str, script: str, *wanted: str) -> None:
    """Back up spoiled data with the record of the data just before, expect these differences."""
    with home_lab.held_snapshot("") as (_, good):
        pass
    sql(database, script)
    time.sleep(1.1)
    spoiled = home_lab.backup()
    home_lab.write_manifest(home_lab.manifest_path(spoiled), spoiled, good)
    verify_fails(f"verify-restore rejects {name}", spoiled, *wanted)
    spoiled.unlink()
    home_lab.manifest_path(spoiled).unlink()


def comparison(database: str) -> None:
    """verify-restore passes a good backup and rejects deliberately spoiled data."""
    step("verify-restore")
    before = home_lab.backup()
    try:
        home_lab.verify_restore(before)
        check("verify-restore accepts a good backup", True)
    except SystemExit as exc:
        check("verify-restore accepts a good backup", False, str(exc)[:200])

    ride = sql(database, "SELECT min(id) FROM activities_activity;")[0]
    open_ride = sql(database, "SELECT max(id) FROM activities_activity WHERE end_time IS NULL;")[0]
    one_point = f"(SELECT time, seq FROM gps_points WHERE activity_id = {ride} ORDER BY time, seq LIMIT 1)"
    rejects_spoiled(database, "a moved point",
        f"UPDATE gps_points SET lat = lat + 0.0001 WHERE activity_id = {ride} AND (time, seq) = {one_point};",
        f"points {ride}")
    rejects_spoiled(database, "a lost point",
        f"DELETE FROM gps_points WHERE activity_id = {ride} AND (time, seq) = {one_point};",
        f"points {ride}")
    rejects_spoiled(database, "a lost receipt",
        f"""DELETE FROM telemetry_ingest_receipts WHERE client_batch_id =
            (SELECT min(client_batch_id) FROM telemetry_ingest_receipts WHERE activity_id = {ride});""",
        f"receipts {ride}")
    rejects_spoiled(database, "a changed ride",
        f"UPDATE activities_activity SET external_id = 'spoiled' WHERE id = {ride};", f"ride {ride}")
    rejects_spoiled(database, "a whole lost ride",
        f"""DELETE FROM gps_points WHERE activity_id = {open_ride};
            DELETE FROM telemetry_ingest_receipts WHERE activity_id = {open_ride};
            DELETE FROM activities_activity WHERE id = {open_ride};""",
        f"ride {open_ride}", f"points {open_ride}")
    sequence = "public.activities_activity_id_seq"
    last = sql(database, f"SELECT last_value FROM {sequence};")[0]
    rejects_spoiled(database, "a sequence set back",
        f"SELECT setval('{sequence}', 1);", f"sequence {sequence}")
    sql(database, f"SELECT setval('{sequence}', {last});")
    table, policy = sql(database,
        "SELECT tablename || ' ' || policyname FROM pg_policies ORDER BY 1 LIMIT 1;")[0].split()
    rejects_spoiled(database, "a missing policy",
        f'ALTER POLICY "{policy}" ON public."{table}" RENAME TO drill_gone;', f"policy public.{table}.{policy}")
    sql(database, f'ALTER POLICY drill_gone ON public."{table}" RENAME TO "{policy}";')
    rejects_spoiled(database, "a lost row of another table",
        "DELETE FROM django_migrations WHERE id = (SELECT max(id) FROM django_migrations);",
        "table public.django_migrations")

    time.sleep(1.1)
    other = home_lab.backup()
    home_lab.manifest_path(other).write_bytes(home_lab.manifest_path(before).read_bytes())
    verify_fails("verify-restore rejects the record of another file", other, "another file")
    other.unlink()
    home_lab.manifest_path(other).unlink()


def refusals(database: str, artifact: Path) -> None:
    """A bad file or an existing database: an error, and nothing created or removed."""
    step("refusals")
    databases = "SELECT datname FROM pg_database ORDER BY 1;"
    existing = sql(database, databases)
    content = artifact.read_bytes()
    changed = bytearray(content)
    changed[len(changed) // 2] ^= 1
    key = home_lab.home_env_value("BACKUP_ENCRYPTION_KEY")
    cases = [("a changed file", bytes(changed), key), ("a truncated file", content[:-100], key),
             ("a wrong key", content, home_lab.generate_key())]
    original = home_lab.home_env_value
    damaged = artifact.with_name("damaged.dump.enc")
    for name, data, used in cases:
        damaged.write_bytes(data)
        home_lab.home_env_value = (
            lambda n, d=None, used=used: used if n == "BACKUP_ENCRYPTION_KEY" else original(n, d))
        try:
            home_lab.restore_backup(damaged, "drill_refused")
            check(f"restore refuses {name}", False, "restored")
        except Exception as exc:
            check(f"restore refuses {name}", sql(database, databases) == existing, type(exc).__name__)
        finally:
            home_lab.home_env_value = original
    damaged.unlink()

    sql(database, "CREATE DATABASE drill_kept;")
    existing = sql(database, databases)
    for target in ("drill_kept", database):
        try:
            home_lab.restore_backup(artifact, target)
            check(f"restore refuses the existing database {target}", False, "restored")
        except SystemExit:
            check(f"restore refuses the existing database {target}", sql(database, databases) == existing)
    sql(database, "DROP DATABASE drill_kept;")
    existing = sql(database, databases)
    home_lab.drop_database(database)
    check("cleanup never drops the live database", sql(database, databases) == existing)


def old_code_backup(database: str) -> None:
    """A backup made by the code the home server runs: it must open, but proves nothing."""
    step("backup made by the old code")
    old = home_lab.ROOT.parent / "drill-old-code"
    subprocess.run(["git", "worktree", "add", "--detach", str(old), OLD_CODE], cwd=home_lab.ROOT, check=True)
    (old / ".env.home").write_bytes(home_lab.ENV_FILE.read_bytes())
    subprocess.run([sys.executable, "scripts/home_lab.py", "backup"], cwd=old, check=True)
    artifact = next((old / "backups" / "home-lab").glob("*.dump.enc"))
    expected = sql(database, DATA_SQL)
    opened = open_with_command(artifact)
    found = differences(expected, sql(RESTORED, DATA_SQL)) if opened else "restore failed"
    check("a backup of the old code opens with 'home_lab.py restore' and holds every ride",
          not found, found)
    home_lab.drop_database(RESTORED)
    verify_fails("verify-restore does not pass a backup of the old code", artifact, "NOT VERIFIED")


def open_with_command(artifact: Path) -> bool:
    return subprocess.run(
        [sys.executable, str(home_lab.ROOT / "scripts" / "home_lab.py"), "restore", str(artifact),
         "--database", RESTORED],
        cwd=home_lab.ROOT, check=False,
    ).returncode == 0


def fresh_server() -> None:
    compose("down", "-v", "--remove-orphans", profiles=(home_lab.BOOTSTRAP_PROFILE,))
    compose("up", "-d", "--wait", "db")


def refuse_outside_a_throwaway_runner() -> None:
    if os.environ.get("GITHUB_ACTIONS") != "true" or home_lab.ENV_FILE.exists():
        raise SystemExit("Only for a GitHub Actions runner without a home lab of its own")
    # "down -v" below removes the data: never where a home lab of any checkout exists.
    for probe in (["docker", "ps", "-aq", "--filter", f"name=^{home_lab.DB_CONTAINER}$"],
                  ["docker", "volume", "ls", "-q", "--filter", "name=^4velo-home_pgdata_ha$"]):
        if subprocess.run(probe, capture_output=True, text=True, check=True).stdout.strip():
            raise SystemExit("A home lab database exists on this machine; the drill refuses to run")


def main() -> None:
    refuse_outside_a_throwaway_runner()
    home_lab.initialize()
    database = home_lab.home_env_value("POSTGRES_DB")
    home_lab.apply_migrations()
    seed(database)

    source = sql(database, DATA_SQL)
    rights = sql(database, RIGHTS_SQL)
    seen = sql(database, ISOLATION_SQL)
    print("\n".join(line for line in source if line.startswith(("hypertable", "job", "live"))))
    print("\n".join(seen))
    chunks = [line for line in source if line.startswith("hypertable public.gps_points")]
    check("source: points lie in several parts", bool(chunks) and "chunks=1 " not in chunks[0], str(chunks))
    check("source: the application role is isolated", seen[0] == "no context 0", str(seen))
    first = home_lab.backup()
    restore("A same server, no live positions", first, source, rights, seen)

    add_live_positions(database)
    packed = sql(database, "SELECT count(*) FROM timescaledb_information.chunks WHERE is_compressed;")
    check("source: live positions are compressed", packed != ["0"], str(packed))
    source_live = sql(database, DATA_SQL)
    second = home_lab.backup()
    restore("B same server, compressed live positions", second, source_live, rights, seen)
    comparison(database)
    old_code_backup(database)
    # The spoiled rows are part of the data from here on.
    source_live = sql(database, DATA_SQL)
    rights = sql(database, RIGHTS_SQL)
    seen = sql(database, ISOLATION_SQL)
    time.sleep(1.1)
    second = home_lab.backup()
    refusals(database, second)

    fresh_server()
    absent = sql("postgres", f"SELECT count(*) FROM pg_roles WHERE rolname = '{ROLE}';")
    check("new server: the application role does not exist yet", absent == ["0"], str(absent))
    restore("C new server without the application role", second, source_live, rights, seen)

    fresh_server()
    compose("run", "--rm", "db_runtime_role_init")
    restore("D new server with the application role", second, source_live, rights, seen)

    step("summary")
    lines = [f"| {'PASS' if ok else 'FAIL'} | {name} | {detail} |" for name, ok, detail in RESULTS]
    table = "\n".join(["| | check | detail |", "|--|--|--|", *lines])
    print(table)
    if summary := os.environ.get("GITHUB_STEP_SUMMARY"):
        Path(summary).write_text(table + "\n", encoding="utf-8")
    if not all(ok for _, ok, _ in RESULTS):
        sys.exit(1)


if __name__ == "__main__":
    main()
