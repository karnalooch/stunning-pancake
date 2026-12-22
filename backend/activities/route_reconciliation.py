"""Canonical ride-route reconstruction from durably persisted telemetry.

P3 / ADR 015: ``Activity.route_path`` is derived data. A mobile ``sync_path``
request is useful for live/recovery UX, but it is not the durable source of
truth for a completed ride. Finalization rebuilds the route from ``gps_points``
after the mobile outbox has received durable telemetry ACKs.
"""

from __future__ import annotations

import logging
from bisect import bisect_left, bisect_right
from collections.abc import Callable, Hashable, Sequence
from datetime import datetime
from typing import NamedTuple, TypeVar

from django.contrib.gis.geos import LineString
from django.db import DatabaseError, connection
from rest_framework.exceptions import APIException

from .models import Activity
from .services import PrivacyService

logger = logging.getLogger(__name__)

Row = TypeVar("Row")


class RouteReconciliationPending(APIException):
    """Recoverable 409 finalization barrier failure.

    The client must retain its pending-finalization state and retry later. The
    response contains only stable/non-sensitive reason codes; DB and coordinate
    details never leave the server.
    """

    status_code = 409
    default_code = "route_reconciliation_pending"

    def __init__(self, code: str, detail: str) -> None:
        self.reconciliation_code = code
        super().__init__(
            detail={
                "code": code,
                "detail": detail,
                "sync_pending": True,
            }
        )


def _pending(code: str, detail: str) -> RouteReconciliationPending:
    return RouteReconciliationPending(code, detail)


# A phone that came back after its process ended numbers new points in a block of their own,
# 1, 2, 3… above a multiple of this (mobile: SEQ_BLOCK in gpsSyncStorage.ts, #542).
SEQ_BLOCK = 1_000_000


class ReceiptRange(NamedTuple):
    """Sequence numbers ``first``..``last`` confirmed by one or more batches."""

    first: int
    last: int
    dropped: int  # points left out for privacy; the least of the batches
    receipts: int
    contents: int  # different fingerprints


def _summarize_receipt_rows(rows: list[tuple]) -> list[ReceiptRange]:
    """Prove receipts cover every block of sequence numbers from its first one.

    Pilot ingest accepts only contiguous positive ``seq`` values inside each
    activity batch. Therefore a receipt's immutable ``point_count`` and
    ``max_seq`` identify that batch's complete sequence interval, including
    coordinates deliberately omitted from ``gps_points`` by privacy filtering.

    A phone that was switched off abruptly may send the same points again under a
    new ``client_batch_id``, also packed into other batches, so intervals may repeat
    and overlap (#538). They must not leave a gap. Totals of receipts say nothing
    then: points are checked against each interval in ``_verify_points``.
    """

    batches: dict[tuple[int, int], list[tuple[int, str]]] = {}
    for point_count, dropped_privacy, max_seq, payload_fingerprint in rows:
        if not isinstance(payload_fingerprint, str) or not payload_fingerprint:
            raise _pending(
                "receipt_identity_unverifiable",
                "Durable telemetry receipt identity cannot be verified.",
            )
        last = int(max_seq)
        interval = (last - int(point_count) + 1, last)
        batches.setdefault(interval, []).append((int(dropped_privacy), payload_fingerprint))

    covered_to = 0
    for first, last in sorted(batches):
        block = first // SEQ_BLOCK * SEQ_BLOCK
        covered_to = max(covered_to, block)
        if not block < first <= covered_to + 1 or not first <= last < block + SEQ_BLOCK:
            raise _pending(
                "sequence_range_incomplete",
                "Durable telemetry receipts do not cover one complete activity sequence.",
            )
        covered_to = max(covered_to, last)

    return [
        ReceiptRange(
            *interval,
            dropped=min(dropped for dropped, _ in batches[interval]),
            receipts=len(batches[interval]),
            contents=len({content for _, content in batches[interval]}),
        )
        for interval in sorted(batches)
    ]


def _split_runs(seqs: list[int]) -> list[list[int]]:
    """Cut where the numbering starts a new block or goes back."""

    runs: list[list[int]] = []
    for seq in seqs:
        if runs and seq > runs[-1][-1] and seq // SEQ_BLOCK == runs[-1][-1] // SEQ_BLOCK:
            runs[-1].append(seq)
        else:
            runs.append([seq])
    return runs


def _verify_points(ranges: list[ReceiptRange], seqs: list[int]) -> None:
    """Every receipt's public points are stored and nothing is stored beyond receipts.

    ``seqs`` are the stored numbers in the order of the ride. Before the blocks a phone
    switched off abruptly could number new points like the ones it had sent and forgotten
    (#542). All of them belong to the ride and differ in time. Such a ride is accepted when
    it falls into runs of rising numbers, each one proven by receipts of its own.
    """

    runs = _split_runs(seqs)
    went_back = len(set(seqs)) != len(seqs)
    proven_to = [run[0] - 1 for run in runs]
    complete = True
    before = 0
    for index, (first, last, dropped, receipts, contents) in enumerate(ranges):
        expected = last - first + 1 - dropped
        stored = [bisect_right(run, last) - bisect_left(run, first) for run in runs]
        fitting = [i for i, count in enumerate(stored) if count >= expected]
        if contents > 1 and (not went_back or not expected or contents > len(fitting)):
            raise _pending(
                "receipt_content_conflict",
                "Durable telemetry receipts of the same points differ in content.",
            )
        shared = (
            went_back
            or receipts > 1
            or first <= before
            or (index + 1 < len(ranges) and ranges[index + 1].first <= last)
        )
        # A point left out of one batch may be stored by another one sent before or
        # after a zone change, so a shared range may hold more than its own receipt says.
        if (expected and not fitting) or (not shared and sum(stored) != expected):
            complete = False
        for i in fitting:
            if first <= proven_to[i] + 1:
                proven_to[i] = max(proven_to[i], last)
        before = max(before, last)

    if not complete or any(run[-1] > to for run, to in zip(runs, proven_to, strict=True)):
        if went_back:
            raise _pending(
                "sequence_duplicate",
                "Durable GPS sequence metadata is inconsistent.",
            )
        raise _pending(
            "persisted_point_count_mismatch",
            "Durable GPS rows do not match acknowledged telemetry receipts.",
        )


def _without_copies(rows: Sequence[Row], recording: Callable[[Row], Hashable]) -> list[Row]:
    """One recording, stored under two numbers, counts once: the first time it comes.

    The phone cannot always know whether a batch arrived. After it lost part of its queue it
    sends what is left under new numbers, also points stored here before (#577).
    ``recording`` gives the time and the place of a row. A point of the same time elsewhere,
    or of the same place at another time, is no copy.

    Only after ``_verify_points``: the receipts count the copies too.
    """

    first: dict[Hashable, Row] = {}
    for row in rows:
        first.setdefault(recording(row), row)
    return list(first.values())


def _load_receipt_rows(activity: Activity) -> list[tuple]:
    """Load the receipts of every durable batch of one user's activity."""

    try:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT point_count, dropped_privacy, max_seq, payload_fingerprint
                FROM telemetry_ingest_receipts
                WHERE activity_id = %s AND user_id = %s
                ORDER BY max_seq ASC, client_batch_id ASC
                """,
                [activity.id, activity.user_id],
            )
            return list(cursor.fetchall())
    except DatabaseError as exc:
        logger.warning(
            "route_reconciliation.receipts_unavailable activity_id=%s error_type=%s",
            activity.id,
            type(exc).__name__,
        )
        raise _pending(
            "telemetry_receipts_unavailable",
            "Durable telemetry receipts are not available for finalization yet.",
        ) from exc


def _load_durable_points(activity: Activity) -> list[tuple[int, float, float, datetime]]:
    """Load one owner's durable public telemetry in the order of the ride.

    That is the order of the numbers; when some of them repeat, it is the time.
    """

    try:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT seq, lon, lat, time
                FROM gps_points
                WHERE activity_id = %s AND user_id = %s
                ORDER BY time ASC, seq ASC
                """,
                [activity.id, activity.user_id],
            )
            rows = cursor.fetchall()
    except DatabaseError as exc:
        logger.warning(
            "route_reconciliation.source_unavailable activity_id=%s error_type=%s",
            activity.id,
            type(exc).__name__,
        )
        raise _pending(
            "telemetry_source_unavailable",
            "Durable telemetry is not available for route reconciliation yet.",
        ) from exc

    points: list[tuple[int, float, float, datetime]] = []
    for seq, lon, lat, moment in rows:
        if seq is None:
            raise _pending(
                "sequence_missing",
                "Durable GPS sequence metadata is incomplete.",
            )
        seq_int = int(seq)

        lon_float = float(lon)
        lat_float = float(lat)
        if not (-180.0 <= lon_float <= 180.0 and -90.0 <= lat_float <= 90.0):
            raise _pending(
                "coordinate_invalid",
                "Durable GPS coordinates are invalid.",
            )
        points.append((seq_int, lon_float, lat_float, moment))

    if len({point[0] for point in points}) == len(points):
        points.sort(key=lambda point: point[0])
    return points


def reconcile_activity_route(activity: Activity, *, no_points: bool = False) -> LineString | None:
    """Build the privacy-safe canonical ``route_path`` for a completed ride.

    ``telemetry_ingest_receipts`` proves that every acknowledged client point
    belongs to one continuous sequence beginning at 1, or to several when the app was
    restarted during the ride. The official pilot
    client calls finalization only after its local buffer/outbox reaches zero,
    so a complete receipt sequence is the server-side barrier against a missing
    middle batch. Physical Android tests still prove the final trailing batch
    cannot be lost before this request is issued.

    A ride that has fewer than two public coordinates after privacy filtering
    finalizes with ``route_path=None``. This deliberately removes any earlier
    raw mobile ``sync_path`` rather than retaining coordinates that should be
    private.

    ``no_points``: the phone says that it recorded no point at all (#443). Only then may a
    ride without receipts end, and only when nothing of it is stored here either; with
    anything stored the phone is wrong, and points may still be on their way.
    """

    ranges = _summarize_receipt_rows(_load_receipt_rows(activity))
    if no_points:
        if ranges or _load_durable_points(activity):
            raise _pending("points_exist", "Telemetry of this ride exists.")
        return None
    if not ranges:
        raise _pending("telemetry_not_ready", "No durable telemetry receipts exist yet.")

    points = _load_durable_points(activity)
    _verify_points(ranges, [point[0] for point in points])
    points = _without_copies(points, lambda point: point[1:])

    if len(points) < 2:
        return None

    raw_path = LineString([(lon, lat) for _, lon, lat, _ in points], srid=4326)
    masked_path = PrivacyService.mask_track(activity.user, raw_path)
    if masked_path is None or masked_path.num_coords < 2:
        return None
    return masked_path
