from __future__ import annotations

import importlib.util
import json
import logging
import threading
import time
import zipfile
from contextlib import contextmanager, nullcontext
from datetime import timedelta
from io import BytesIO, StringIO
from pathlib import Path

import pytest
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.db import DatabaseError, connection, transaction
from django.utils import timezone
from rest_framework.test import APIClient

from activities.beta_feedback import BetaFeedback
from activities.gpx_storage import read_gpx, store_export
from activities.models import Activity
from users.data_lifecycle import (
    RAW_GPS_RETENTION_DAYS,
    delete_user_telemetry,
    purge_expired_raw_gps,
    retained_gps_rows_for_user,
)
from users.export_models import UserDataExport
from users.export_tasks import export_user_data_task
from users.models import Tenant
from users.tasks import enforce_data_retention

pytestmark = pytest.mark.django_db


def _user(username: str = "privacy-user"):
    tenant = Tenant.objects.create(name=username, is_active=True)
    return get_user_model().objects.create_user(
        username=username,
        email=f"{username}@example.invalid",
        password="x",
        tenant=tenant,
    )


def test_retention_is_scheduled_daily():
    from core.celery import app

    schedule = app.conf.beat_schedule["privacy-data-retention-daily"]
    assert schedule["task"] == "users.tasks.enforce_data_retention"
    assert schedule["schedule"] == 86400.0
    assert schedule["options"] == {"queue": "default"}


def test_user_delete_removes_materialized_export(monkeypatch, tmp_path):
    monkeypatch.setenv("GPX_LOCAL_ROOT", str(tmp_path))
    user = _user("delete-export")
    uri = store_export(f"exports/{user.id}/delete-me.zip", b"private export")
    UserDataExport.objects.create(
        user=user,
        job_id="deleteexp01",
        status=UserDataExport.STATUS_READY,
        storage_uri=uri,
        expires_at=timezone.now() + timedelta(hours=1),
    )

    path = tmp_path / f"exports/{user.id}/delete-me.zip"
    assert path.exists()

    user.delete()

    assert not path.exists()
    assert not get_user_model().objects.filter(username="delete-export").exists()


def test_user_delete_fails_closed_when_export_storage_delete_fails(monkeypatch):
    user = _user("delete-failure")
    UserDataExport.objects.create(
        user=user,
        job_id="deletefail01",
        status=UserDataExport.STATUS_READY,
        storage_uri="s3://private-bucket/export.zip",
        expires_at=timezone.now() + timedelta(hours=1),
    )

    def fail_delete(_uri: str) -> None:
        raise RuntimeError("storage unavailable")

    monkeypatch.setattr("users.data_lifecycle.delete_storage_uri_strict", fail_delete)
    user_pk = user.pk

    with pytest.raises(RuntimeError, match="storage unavailable"):
        with transaction.atomic():
            user.delete()

    assert get_user_model().objects.filter(pk=user_pk).exists()


def test_export_contains_all_activity_metadata_and_retained_raw_gps(monkeypatch, tmp_path):
    monkeypatch.setenv("GPX_LOCAL_ROOT", str(tmp_path))
    user = _user("export-complete")
    activity = Activity.objects.create(
        user=user,
        tenant=user.tenant,
        type="RUN",
        start_time=timezone.now(),
        distance=123.0,
        route_path=None,
    )
    job = UserDataExport.objects.create(
        user=user,
        job_id="complete01",
        status=UserDataExport.STATUS_PENDING,
        expires_at=timezone.now() + timedelta(hours=24),
    )
    raw_rows = [
        {
            "time": timezone.now().isoformat(),
            "device_id": "device-1",
            "activity_id": activity.id,
            "seq": 1,
            "lat": 52.1,
            "lon": 22.2,
            "speed_ms": 7.0,
            "accuracy_m": 3.0,
        }
    ]
    monkeypatch.setattr("users.data_lifecycle.retained_gps_rows_for_user", lambda _uid: raw_rows)

    result = export_user_data_task(user.id, job.job_id)
    job.refresh_from_db()
    archive = read_gpx(job.storage_uri)

    with zipfile.ZipFile(BytesIO(archive), "r") as zf:
        names = set(zf.namelist())
        raw_body = zf.read("raw_gps.json").decode("utf-8")
        activity_body = zf.read(f"activities/{activity.id}.json").decode("utf-8")

    assert result["raw_gps_points"] == 1
    assert "manifest.json" in names
    assert "raw_gps.json" in names
    assert f"activities/{activity.id}.json" in names
    assert "device-1" in raw_body
    assert '"has_canonical_route": false' in activity_body


@pytest.mark.skipif(connection.vendor != "postgresql", reason="raw telemetry tables are PostgreSQL")
@pytest.mark.django_db(transaction=True)
def test_raw_gps_retention_deletes_only_rows_older_than_30_days():
    now = timezone.now()
    old = now - timedelta(days=RAW_GPS_RETENTION_DAYS, seconds=1)
    fresh = now - timedelta(days=RAW_GPS_RETENTION_DAYS) + timedelta(seconds=1)

    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT to_regclass('public.gps_points'), to_regclass('public.telemetry_ingest_receipts')"
        )
        gps_table, receipt_table = cursor.fetchone()
    if gps_table or receipt_table:
        pytest.skip("shared telemetry tables already exist in this test database")

    try:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                CREATE TABLE gps_points (
                    time TIMESTAMPTZ NOT NULL,
                    device_id TEXT NOT NULL,
                    user_id INTEGER,
                    lat DOUBLE PRECISION NOT NULL,
                    lon DOUBLE PRECISION NOT NULL,
                    speed_ms DOUBLE PRECISION DEFAULT 0,
                    accuracy_m DOUBLE PRECISION DEFAULT 5,
                    activity_id INTEGER,
                    seq BIGINT,
                    altitude_m DOUBLE PRECISION
                )
                """
            )
            cursor.execute(
                """
                CREATE TABLE telemetry_ingest_receipts (
                    client_batch_id TEXT PRIMARY KEY,
                    activity_id INTEGER NOT NULL,
                    user_id INTEGER NOT NULL,
                    point_count INTEGER NOT NULL,
                    persisted_count INTEGER NOT NULL,
                    dropped_privacy INTEGER NOT NULL,
                    max_seq BIGINT NOT NULL,
                    payload_fingerprint TEXT,
                    acked_at TIMESTAMPTZ NOT NULL
                )
                """
            )
            cursor.executemany(
                """
                INSERT INTO gps_points (time, device_id, user_id, lat, lon, activity_id, seq,
                                        altitude_m)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                """,
                [
                    (old, "old", 1, 52.0, 22.0, 10, 1, 99.0),
                    (fresh, "fresh", 1, 52.1, 22.1, 11, 1, 123.4),
                    (fresh, "unknown", 1, 52.1, 22.1, 11, 2, None),
                ],
            )
            cursor.executemany(
                """
                INSERT INTO telemetry_ingest_receipts (
                    client_batch_id, activity_id, user_id, point_count, persisted_count,
                    dropped_privacy, max_seq, payload_fingerprint, acked_at
                ) VALUES (%s, %s, %s, 1, 1, 0, 1, %s, %s)
                """,
                [
                    ("old-batch", 10, 1, "old-fingerprint", old),
                    ("fresh-batch", 11, 1, "fresh-fingerprint", fresh),
                ],
            )

        deleted = purge_expired_raw_gps(now=now)

        with connection.cursor() as cursor:
            cursor.execute("SELECT device_id FROM gps_points ORDER BY device_id")
            gps_devices = [row[0] for row in cursor.fetchall()]
            cursor.execute("SELECT client_batch_id FROM telemetry_ingest_receipts ORDER BY 1")
            receipt_ids = [row[0] for row in cursor.fetchall()]

        assert deleted == {"gps_points": 1, "telemetry_ingest_receipts": 1}
        assert gps_devices == ["fresh", "unknown"]
        assert receipt_ids == ["fresh-batch"]

        # The altitude follows the point: exported with it, deleted with it.
        assert [row["altitude_m"] for row in retained_gps_rows_for_user(1)] == [123.4, None]
        assert delete_user_telemetry(1)["gps_points"] == 2
        assert retained_gps_rows_for_user(1) == []
    finally:
        with connection.cursor() as cursor:
            cursor.execute("DROP TABLE IF EXISTS telemetry_ingest_receipts")
            cursor.execute("DROP TABLE IF EXISTS gps_points")


# --- Unfinished rides are kept for 90 days from the last accepted batch (#879) ---

needs_postgres = pytest.mark.skipif(
    connection.vendor != "postgresql", reason="raw telemetry tables are PostgreSQL"
)
TELEMETRY_SCHEMA = Path(__file__).resolve().parents[2] / "telemetry" / "schema.py"
NO_SUCH_RIDE = 2_000_000_000


def _create_telemetry_tables() -> None:
    """The tables as telemetry itself makes them, not a copy of their columns."""
    spec = importlib.util.spec_from_file_location("telemetry_schema", TELEMETRY_SCHEMA)
    schema = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(schema)
    with connection.cursor() as cursor:
        for statement in schema.SCHEMA_DDL:
            cursor.execute(statement)


@pytest.fixture
def telemetry_tables(db):
    """Rolled back with the transaction of the test."""
    _create_telemetry_tables()


@pytest.fixture
def committed_telemetry_tables(transactional_db):
    _create_telemetry_tables()
    yield
    with connection.cursor() as cursor:
        cursor.execute("DROP TABLE telemetry_ingest_receipts, gps_points")
        cursor.execute("DROP FUNCTION IF EXISTS refuse_delete() CASCADE")


@pytest.fixture
def rider(settings, monkeypatch):
    settings.SECURE_SSL_REDIRECT = False
    # Scoring after the end of a ride is a separate worker and not part of this contract.
    monkeypatch.setattr(
        "activities.tasks.process_activity_async.apply_async", lambda *args, **kwargs: None
    )
    return _user("retention-rider")


def _ago(days: float):
    return timezone.now() - timedelta(days=days)


def _ride(user, *, days: float, finished: bool = False) -> Activity:
    start = _ago(days)
    return Activity.objects.create(
        user=user,
        tenant=user.tenant,
        type="BIKE",
        start_time=start,
        end_time=start + timedelta(hours=1) if finished else None,
    )


def _point(activity_id, user_id, seq, recorded) -> None:
    with connection.cursor() as cursor:
        cursor.execute(
            "INSERT INTO gps_points (time, device_id, user_id, lat, lon, activity_id, seq)"
            " VALUES (%s, 'phone', %s, 52.0, %s, %s, %s)",
            [recorded, user_id, 21.0 + seq * 0.001, activity_id, seq],
        )


def _batch(activity_id, user_id, first, last, *, recorded, acked) -> None:
    """One batch as telemetry stores it: its points and its receipt."""
    for seq in range(first, last + 1):
        _point(activity_id, user_id, seq, recorded + timedelta(seconds=seq))
    count = last - first + 1
    with connection.cursor() as cursor:
        cursor.execute(
            "INSERT INTO telemetry_ingest_receipts (client_batch_id, activity_id, user_id,"
            " point_count, persisted_count, dropped_privacy, max_seq, payload_fingerprint,"
            " acked_at) VALUES (%s, %s, %s, %s, %s, 0, %s, 'fp', %s)",
            [
                f"{activity_id}-{user_id}-{first}-{last}",
                activity_id,
                user_id,
                count,
                count,
                last,
                acked,
            ],
        )


def _stored(activity_id, user_id) -> tuple[int, int]:
    """How many points and receipts of the ride and the account are left."""
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT (SELECT count(*) FROM gps_points"
            "         WHERE activity_id IS NOT DISTINCT FROM %s AND user_id IS NOT DISTINCT FROM %s),"
            "       (SELECT count(*) FROM telemetry_ingest_receipts"
            "         WHERE activity_id = %s AND user_id = %s)",
            [activity_id, user_id, activity_id, user_id],
        )
        return cursor.fetchone()


def _finish(ride, **body):
    client = APIClient()
    client.force_authenticate(ride.user)
    return client.post(
        f"/api/activities/sessions/{ride.pk}/finalize-durable/",
        {"distance": 1200, **body},
        format="json",
    )


def _scope() -> tuple[str, str]:
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT coalesce(current_setting('app.tenant_id', true), ''),"
            " coalesce(current_setting('app.is_global_owner', true), '')"
        )
        return cursor.fetchone()


@contextmanager
def _as_runtime_role():
    """The rights of the real worker. A superuser sees every ride and would hide the mistake."""
    with connection.cursor() as cursor:
        cursor.execute("CREATE ROLE retention_runtime_test NOLOGIN NOSUPERUSER NOBYPASSRLS")
        cursor.execute(
            "GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public"
            " TO retention_runtime_test"
        )
        cursor.execute("SET LOCAL ROLE retention_runtime_test")
    assert not Activity.objects.exists()  # the policy hides rides from a session without scope
    try:
        yield
    finally:
        with connection.cursor() as cursor:
            cursor.execute("RESET ROLE")


def _refuse_to_delete_receipts() -> None:
    with connection.cursor() as cursor:
        cursor.execute(
            "CREATE FUNCTION refuse_delete() RETURNS trigger LANGUAGE plpgsql"
            " AS $$ BEGIN RAISE EXCEPTION 'refused'; END $$"
        )
        cursor.execute(
            "CREATE TRIGGER refuse BEFORE DELETE ON telemetry_ingest_receipts"
            " FOR EACH ROW EXECUTE FUNCTION refuse_delete()"
        )


RETENTION_RUNS = {
    "function": purge_expired_raw_gps,
    "task": lambda: enforce_data_retention.apply(throw=True),
    "command": lambda: call_command("enforce_data_retention", stdout=StringIO()),
}


@needs_postgres
@pytest.mark.parametrize("days", [31, 89])
def test_unfinished_ride_is_kept_and_can_still_be_finished(telemetry_tables, rider, days):
    ride = _ride(rider, days=days)
    _batch(ride.pk, rider.pk, 1, 3, recorded=_ago(days), acked=_ago(days))

    purge_expired_raw_gps()

    assert _stored(ride.pk, rider.pk) == (3, 1)
    response = _finish(ride)
    assert response.status_code == 200, response.data
    ride.refresh_from_db()
    assert ride.end_time is not None
    assert ride.route_path.num_coords == 3


@needs_postgres
def test_ride_recorded_long_ago_and_sent_today_can_be_finished(telemetry_tables, rider):
    ride = _ride(rider, days=100)
    _batch(ride.pk, rider.pk, 1, 3, recorded=_ago(100), acked=_ago(0))

    purge_expired_raw_gps()

    assert _stored(ride.pk, rider.pk) == (3, 1)
    assert _finish(ride).status_code == 200


@needs_postgres
def test_batches_on_both_sides_of_the_limit_stay_together(telemetry_tables, rider):
    ride = _ride(rider, days=95)
    _batch(ride.pk, rider.pk, 1, 3, recorded=_ago(95), acked=_ago(95))
    _batch(ride.pk, rider.pk, 4, 6, recorded=_ago(40), acked=_ago(40))
    _batch(ride.pk, rider.pk, 7, 9, recorded=_ago(5), acked=_ago(5))

    purge_expired_raw_gps()

    assert _stored(ride.pk, rider.pk) == (9, 3)
    assert _finish(ride).status_code == 200


@needs_postgres
def test_unfinished_ride_goes_whole_90_days_after_its_last_batch(telemetry_tables, rider):
    now = timezone.now()
    kept, gone = _ride(rider, days=91), _ride(rider, days=91)
    for ride, off in ((kept, 1), (gone, -1)):
        last = now - timedelta(days=90) + timedelta(seconds=off)
        _batch(ride.pk, rider.pk, 1, 3, recorded=_ago(91), acked=_ago(91))
        _batch(ride.pk, rider.pk, 4, 6, recorded=_ago(91), acked=last)

    purge_expired_raw_gps(now=now)

    assert _stored(kept.pk, rider.pk) == (6, 2)
    assert _stored(gone.pk, rider.pk) == (0, 0)


@needs_postgres
def test_after_90_days_the_ride_cannot_be_finished_also_with_a_late_batch(telemetry_tables, rider):
    ride = _ride(rider, days=95)
    _batch(ride.pk, rider.pk, 1, 3, recorded=_ago(95), acked=_ago(95))
    purge_expired_raw_gps()
    assert _stored(ride.pk, rider.pk) == (0, 0)
    response = _finish(ride)
    assert (response.status_code, response.data["code"]) == (409, "telemetry_not_ready")

    # The phone sends what it still had: it is stored for new 90 days, the beginning is gone.
    _batch(ride.pk, rider.pk, 4, 6, recorded=_ago(95), acked=_ago(0))
    purge_expired_raw_gps()
    assert _stored(ride.pk, rider.pk) == (3, 1)
    response = _finish(ride)
    assert (response.status_code, response.data["code"]) == (409, "sequence_range_incomplete")
    ride.refresh_from_db()
    assert ride.end_time is None


@needs_postgres
def test_everything_else_keeps_its_30_days(telemetry_tables, rider):
    finished = _ride(rider, days=31, finished=True)
    for activity_id in (finished.pk, NO_SUCH_RIDE):
        _batch(activity_id, rider.pk, 1, 3, recorded=_ago(31), acked=_ago(31))
        _batch(activity_id, rider.pk, 4, 6, recorded=_ago(29), acked=_ago(29))
    _point(None, rider.pk, 1, _ago(31))
    _point(None, rider.pk, 2, _ago(29))

    assert purge_expired_raw_gps() == {"gps_points": 7, "telemetry_ingest_receipts": 2}

    assert _stored(finished.pk, rider.pk) == (3, 1)
    assert _stored(NO_SUCH_RIDE, rider.pk) == (3, 1)
    assert _stored(None, rider.pk)[0] == 1


@needs_postgres
def test_ride_finished_late_keeps_its_route_and_loses_old_points(telemetry_tables, rider):
    ride = _ride(rider, days=60)
    _batch(ride.pk, rider.pk, 1, 3, recorded=_ago(60), acked=_ago(60))
    assert _finish(ride).status_code == 200

    purge_expired_raw_gps()

    assert _stored(ride.pk, rider.pk) == (0, 0)
    ride.refresh_from_db()
    assert ride.route_path.num_coords == 3


@needs_postgres
def test_unfinished_ride_without_receipts_keeps_30_days(telemetry_tables, rider):
    """Nothing proves such a ride, also when a wrong clock put a point in the future."""
    ride = _ride(rider, days=31)
    _point(ride.pk, rider.pk, 1, _ago(31))
    _point(ride.pk, rider.pk, 2, _ago(-400))

    purge_expired_raw_gps()

    assert _stored(ride.pk, rider.pk)[0] == 1


@needs_postgres
def test_points_of_another_account_are_not_kept_with_the_ride(telemetry_tables, rider):
    ride = _ride(rider, days=31)
    other = _user("retention-other")
    _batch(ride.pk, rider.pk, 1, 3, recorded=_ago(31), acked=_ago(31))
    _batch(ride.pk, other.pk, 4, 6, recorded=_ago(32), acked=_ago(32))
    _point(ride.pk, None, 7, _ago(31))

    purge_expired_raw_gps()

    assert _stored(ride.pk, rider.pk) == (3, 1)
    assert _stored(ride.pk, other.pk) == (0, 0)
    assert _stored(ride.pk, None)[0] == 0


@needs_postgres
def test_fresh_batch_of_another_account_does_not_keep_the_ride(telemetry_tables, rider):
    ride = _ride(rider, days=95)
    other = _user("retention-other")
    _batch(ride.pk, rider.pk, 1, 3, recorded=_ago(95), acked=_ago(95))
    _batch(ride.pk, other.pk, 4, 6, recorded=_ago(1), acked=_ago(1))

    purge_expired_raw_gps()

    assert _stored(ride.pk, rider.pk) == (0, 0)


@needs_postgres
@pytest.mark.parametrize("run", RETENTION_RUNS)
def test_the_worker_role_keeps_unfinished_rides(telemetry_tables, rider, run):
    """The daily job has no RLS scope; without one every ride would look like a deleted one."""
    unfinished, finished = _ride(rider, days=60), _ride(rider, days=60, finished=True)
    for ride in (unfinished, finished):
        _batch(ride.pk, rider.pk, 1, 3, recorded=_ago(60), acked=_ago(60))

    with _as_runtime_role():
        RETENTION_RUNS[run]()
        assert _scope() == ("", "")

    assert _stored(unfinished.pk, rider.pk) == (3, 1)
    assert _stored(finished.pk, rider.pk) == (0, 0)


@needs_postgres
def test_nothing_is_deleted_when_the_rides_cannot_be_seen(telemetry_tables, rider, monkeypatch):
    monkeypatch.setattr("users.data_lifecycle.global_owner_context", nullcontext, raising=False)
    finished = _ride(rider, days=60, finished=True)
    _batch(finished.pk, rider.pk, 1, 3, recorded=_ago(60), acked=_ago(60))

    with _as_runtime_role(), pytest.raises(RuntimeError, match="not visible"):
        purge_expired_raw_gps()

    assert _stored(finished.pk, rider.pk) == (3, 1)


@needs_postgres
@pytest.mark.django_db(transaction=True)
@pytest.mark.parametrize("run", ["task", "command"])
def test_failed_purge_takes_nothing_and_does_not_stop_the_rest(
    committed_telemetry_tables, rider, caplog, run
):
    finished = _ride(rider, days=60, finished=True)
    _batch(finished.pk, rider.pk, 1, 3, recorded=_ago(60), acked=_ago(60))
    BetaFeedback.objects.create(user=rider, message="a", resolved=True, resolved_at=_ago(91))
    _refuse_to_delete_receipts()

    with caplog.at_level(logging.ERROR), pytest.raises(DatabaseError):
        RETENTION_RUNS[run]()

    assert _stored(finished.pk, rider.pk) == (3, 1)
    assert _scope() == ("", "")
    assert not BetaFeedback.objects.exists()
    errors = [r.getMessage() for r in caplog.records if r.name == "users.data_lifecycle"]
    assert errors == ["privacy.retention_purge failed error_type=InternalError"]


@needs_postgres
@pytest.mark.django_db(transaction=True)
def test_ride_finished_during_the_purge_keeps_points_and_receipts_together(
    committed_telemetry_tables, rider
):
    ride = _ride(rider, days=40)
    _batch(ride.pk, rider.pk, 1, 3, recorded=_ago(40), acked=_ago(40))
    _batch(ride.pk, rider.pk, 4, 6, recorded=_ago(1), acked=_ago(1))
    _point(None, rider.pk, 1, _ago(40))
    failures: list[Exception] = []

    def purge() -> None:
        try:
            purge_expired_raw_gps()
        except Exception as exc:
            failures.append(exc)
        finally:
            connection.close()

    worker = threading.Thread(target=purge)
    with transaction.atomic(), connection.cursor() as cursor:
        # The purge stops at this point, after it has decided what may go.
        cursor.execute("SELECT 1 FROM gps_points WHERE activity_id IS NULL FOR UPDATE")
        worker.start()
        for _ in range(200):
            cursor.execute("SELECT count(*) FROM pg_locks WHERE NOT granted")
            if cursor.fetchone()[0]:
                break
            time.sleep(0.05)
        else:
            pytest.fail("the purge did not reach the locked point")
        Activity.objects.filter(pk=ride.pk).update(end_time=timezone.now())
    worker.join(timeout=30)

    assert not worker.is_alive()
    assert failures == []
    assert _stored(None, rider.pk)[0] == 0
    assert _stored(ride.pk, rider.pk) == (6, 2)


@needs_postgres
def test_account_deletion_takes_an_unfinished_ride_of_60_days(telemetry_tables, rider):
    ride = _ride(rider, days=60)
    _batch(ride.pk, rider.pk, 1, 3, recorded=_ago(60), acked=_ago(60))
    purge_expired_raw_gps()
    user_id = rider.pk
    assert _stored(ride.pk, user_id) == (3, 1)

    rider.delete()

    assert _stored(ride.pk, user_id) == (0, 0)


@needs_postgres
def test_export_has_every_stored_point_also_of_an_unfinished_ride(
    telemetry_tables, rider, monkeypatch, tmp_path
):
    monkeypatch.setenv("GPX_LOCAL_ROOT", str(tmp_path))
    ride = _ride(rider, days=60)
    _batch(ride.pk, rider.pk, 1, 3, recorded=_ago(60), acked=_ago(60))
    job = UserDataExport.objects.create(
        user=rider,
        job_id="unfinished01",
        status=UserDataExport.STATUS_PENDING,
        expires_at=timezone.now() + timedelta(hours=24),
    )

    export_user_data_task(rider.pk, job.job_id)

    job.refresh_from_db()
    with zipfile.ZipFile(BytesIO(read_gpx(job.storage_uri))) as zf:
        points = json.loads(zf.read("raw_gps.json"))
        manifest = json.loads(zf.read("manifest.json"))
    assert [point["seq"] for point in points] == [1, 2, 3]
    assert manifest["raw_gps_points"] == 3
    assert manifest["raw_gps_retention_days"] == 30
    assert manifest["raw_gps_unfinished_ride_retention_days"] == 90
