"""T72 privacy lifecycle for retained GPS, exports and account deletion."""

from __future__ import annotations

import logging
from datetime import timedelta

from django.db import connection, transaction
from django.utils import timezone

from activities.gpx_storage import delete_storage_uri_strict
from core.rls import global_owner_context

logger = logging.getLogger(__name__)

RAW_GPS_RETENTION_DAYS = 30
# From the last batch the server accepted, not from the recording of a point.
UNFINISHED_RIDE_RETENTION_DAYS = 90


def _table_exists(table_name: str) -> bool:
    """Return whether a telemetry-owned table exists in the shared database."""

    if connection.vendor != "postgresql":
        return False
    with connection.cursor() as cursor:
        cursor.execute("SELECT to_regclass(%s)", [f"public.{table_name}"])
        return cursor.fetchone()[0] is not None


def delete_user_telemetry(user_id: int) -> dict[str, int]:
    """Delete raw GPS and durable receipt metadata for one user.

    The telemetry tables are not Django models, so account deletion must remove
    them explicitly before the Django user cascade runs.
    """

    deleted = {"gps_points": 0, "telemetry_ingest_receipts": 0}
    with connection.cursor() as cursor:
        if _table_exists("gps_points"):
            cursor.execute("DELETE FROM gps_points WHERE user_id = %s", [user_id])
            deleted["gps_points"] = cursor.rowcount
        if _table_exists("telemetry_ingest_receipts"):
            cursor.execute(
                "DELETE FROM telemetry_ingest_receipts WHERE user_id = %s",
                [user_id],
            )
            deleted["telemetry_ingest_receipts"] = cursor.rowcount
    return deleted


def delete_user_export_artifacts(user) -> int:
    """Idempotently remove materialized export objects before DB cascade.

    Storage errors are allowed to abort account deletion. Removing the user row
    while a private export archive is still materialized would make deletion
    completeness unverifiable.
    """

    removed = 0
    for export in user.data_exports.exclude(storage_uri="").only("storage_uri"):
        delete_storage_uri_strict(export.storage_uri)
        removed += 1
    return removed


def delete_user_activity_archives(user) -> int:
    """Remove generated/imported GPX archives that live outside Django rows."""

    removed = 0
    for activity in user.activities.exclude(gpx_storage_key="").only("gpx_storage_key"):
        delete_storage_uri_strict(activity.gpx_storage_key)
        removed += 1
    return removed


def delete_user_personal_data(user) -> dict[str, int]:
    """Purge non-Django personal-data stores before deleting the account row."""

    export_count = delete_user_export_artifacts(user)
    activity_archive_count = delete_user_activity_archives(user)
    telemetry = delete_user_telemetry(int(user.id))
    return {
        "exports": export_count,
        "activity_archives": activity_archive_count,
        **telemetry,
    }


def retained_gps_rows_for_user(user_id: int) -> list[dict[str, object]]:
    """Return every stored privacy-filtered point, also of a ride kept longer than 30 days."""

    if not _table_exists("gps_points"):
        return []

    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT time, device_id, activity_id, seq, lat, lon, speed_ms, accuracy_m,
                   altitude_m
            FROM gps_points
            WHERE user_id = %s
            ORDER BY time ASC, activity_id ASC NULLS LAST, seq ASC NULLS LAST
            """,
            [user_id],
        )
        rows = cursor.fetchall()

    return [
        {
            "time": row[0].isoformat(),
            "device_id": row[1],
            "activity_id": row[2],
            "seq": row[3],
            "lat": row[4],
            "lon": row[5],
            "speed_ms": row[6],
            "accuracy_m": row[7],
            "altitude_m": row[8],
        }
        for row in rows
    ]


# Points and receipts of a ride stay or go together, so both are deleted by one statement:
# it sees one state of the database, also when a ride ends or a batch comes in the meantime.
PURGE_SQL = """
WITH kept AS MATERIALIZED (
    SELECT DISTINCT r.activity_id, r.user_id
    FROM telemetry_ingest_receipts r
    JOIN activities_activity a ON a.id = r.activity_id AND a.user_id = r.user_id
    WHERE a.end_time IS NULL AND r.acked_at >= %(unfinished_cutoff)s
),
points AS (
    DELETE FROM gps_points p
    WHERE p.time < %(cutoff)s
      AND NOT EXISTS (
          SELECT 1 FROM kept k WHERE k.activity_id = p.activity_id AND k.user_id = p.user_id
      )
    RETURNING 1
),
receipts AS (
    DELETE FROM telemetry_ingest_receipts r
    WHERE r.acked_at < %(cutoff)s
      AND NOT EXISTS (
          SELECT 1 FROM kept k WHERE k.activity_id = r.activity_id AND k.user_id = r.user_id
      )
    RETURNING 1
)
SELECT (SELECT count(*) FROM points), (SELECT count(*) FROM receipts)
"""


def purge_cutoffs(now) -> dict[str, object]:
    return {
        "cutoff": now - timedelta(days=RAW_GPS_RETENTION_DAYS),
        "unfinished_cutoff": now - timedelta(days=UNFINISHED_RIDE_RETENTION_DAYS),
    }


def _assert_rides_visible(cursor, table: str = "activities_activity") -> None:
    """Without the scope RLS hides every ride, and an unfinished one looks like a deleted one."""

    cursor.execute(
        "SELECT row_security_active(%s), current_setting('app.is_global_owner', true)", [table]
    )
    hidden_by_policy, global_owner = cursor.fetchone()
    if hidden_by_policy and global_owner != "true":
        raise RuntimeError("rides are not visible to the retention job; nothing was deleted")


def purge_expired_import_points(*, now=None) -> int:
    """Drop the points of imported rides 30 days after the import (#962).

    Apart from the telemetry tables, which may not exist. The record and the digests stay,
    so that the same file is still known.
    """

    from activities.models import RideImport

    cutoff = (now or timezone.now()) - timedelta(days=RAW_GPS_RETENTION_DAYS)
    try:
        with global_owner_context(), transaction.atomic():
            if connection.vendor == "postgresql":
                with connection.cursor() as cursor:
                    _assert_rides_visible(cursor, "activities_rideimport")
            purged = RideImport.objects.filter(imported_at__lt=cutoff, points__isnull=False).update(
                points=None
            )
    except Exception as exc:
        logger.error("privacy.import_purge failed error_type=%s", type(exc).__name__)
        raise

    logger.info("privacy.import_purge imports=%d cutoff=%s", purged, cutoff.isoformat())
    return purged


def purge_expired_raw_gps(*, now=None) -> dict[str, int]:
    """Delete raw GPS points and receipts that are past their time.

    They are kept for 30 days: a point from its own time, a receipt from its acceptance.
    A ride that is not finished keeps all of them until 90 days after the server accepted its
    last batch, because the phone has already deleted what was accepted. A ride without
    receipts, and rows of another account, have no such protection.

    ``Activity.route_path`` is intentionally retained as the derived canonical
    ride record. Audit-log and backup retention are governed by their own
    contracts and are not silently shortened here.
    """

    tables = [_table_exists("gps_points"), _table_exists("telemetry_ingest_receipts")]
    if not any(tables):
        return {"gps_points": 0, "telemetry_ingest_receipts": 0}

    cutoffs = purge_cutoffs(now or timezone.now())
    try:
        if not all(tables):
            raise RuntimeError("only one of the telemetry tables exists; nothing was deleted")
        # The scope is outside, so that it can be cleared also after a failed statement.
        with global_owner_context(), transaction.atomic(), connection.cursor() as cursor:
            _assert_rides_visible(cursor)
            cursor.execute(PURGE_SQL, cutoffs)
            points, receipts = cursor.fetchone()
    except Exception as exc:
        logger.error("privacy.retention_purge failed error_type=%s", type(exc).__name__)
        raise

    logger.info(
        "privacy.retention_purge gps_points=%d receipts=%d cutoff=%s unfinished_cutoff=%s",
        points,
        receipts,
        cutoffs["cutoff"].isoformat(),
        cutoffs["unfinished_cutoff"].isoformat(),
    )
    return {"gps_points": points, "telemetry_ingest_receipts": receipts}
