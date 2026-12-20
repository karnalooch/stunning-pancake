"""Canonical ride-route reconstruction from durably persisted telemetry.

P3 / ADR 015: ``Activity.route_path`` is derived data. A mobile ``sync_path``
request is useful for live/recovery UX, but it is not the durable source of
truth for a completed ride. Finalization rebuilds the route from ``gps_points``
after the mobile outbox has received durable telemetry ACKs.
"""

from __future__ import annotations

import logging
from bisect import bisect_left, bisect_right
from typing import NamedTuple

from django.contrib.gis.geos import LineString
from django.db import DatabaseError, connection
from rest_framework.exceptions import APIException

from .models import Activity
from .services import PrivacyService

logger = logging.getLogger(__name__)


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


class ReceiptRange(NamedTuple):
    """Sequence numbers ``first``..``last`` confirmed by one or more equal batches."""

    first: int
    last: int
    dropped: frozenset[int]  # points left out for privacy; differs after a zone change


def _summarize_receipt_rows(rows: list[tuple]) -> list[ReceiptRange]:
    """Prove receipts cover one exact sequence range beginning at 1.

    Pilot ingest accepts only contiguous positive ``seq`` values inside each
    activity batch. Therefore a receipt's immutable ``point_count`` and
    ``max_seq`` identify that batch's complete sequence interval, including
    coordinates deliberately omitted from ``gps_points`` by privacy filtering.

    A phone that was switched off abruptly may send the same points again under a
    new ``client_batch_id``, also packed into other batches, so intervals may repeat
    and overlap (#538). They must not leave a gap, and the same interval with another
    fingerprint is other content. Totals of receipts say nothing then: points are
    checked against each interval in ``_verify_points``.
    """

    fingerprints: dict[tuple[int, int], str] = {}
    dropped: dict[tuple[int, int], set[int]] = {}
    for point_count, dropped_privacy, max_seq, payload_fingerprint in rows:
        if not isinstance(payload_fingerprint, str) or not payload_fingerprint:
            raise _pending(
                "receipt_identity_unverifiable",
                "Durable telemetry receipt identity cannot be verified.",
            )
        last = int(max_seq)
        interval = (last - int(point_count) + 1, last)
        if fingerprints.setdefault(interval, payload_fingerprint) != payload_fingerprint:
            raise _pending(
                "receipt_content_conflict",
                "Durable telemetry receipts of the same points differ in content.",
            )
        dropped.setdefault(interval, set()).add(int(dropped_privacy))

    covered_to = 0
    for first, last in sorted(dropped):
        if first < 1 or last < first or first > covered_to + 1:
            raise _pending(
                "sequence_range_incomplete",
                "Durable telemetry receipts do not cover one complete activity sequence.",
            )
        covered_to = max(covered_to, last)

    return [ReceiptRange(*interval, frozenset(dropped[interval])) for interval in sorted(dropped)]


def _verify_points(ranges: list[ReceiptRange], seqs: list[int]) -> None:
    """Every receipt's public points are stored and nothing is stored beyond receipts.

    ``seqs`` are the stored sequence numbers, rising and unique.
    """

    covered_to = max(r.last for r in ranges)
    complete = not seqs or (seqs[0] >= 1 and seqs[-1] <= covered_to)
    before = 0
    for index, (first, last, dropped) in enumerate(ranges):
        stored = bisect_right(seqs, last) - bisect_left(seqs, first)
        expected = last - first + 1 - min(dropped)
        following = ranges[index + 1].first if index + 1 < len(ranges) else covered_to + 1
        shared = len(dropped) > 1 or first <= before or following <= last
        # A point left out of one batch may be stored by another one sent before or
        # after a zone change, so a shared range may hold more than its own receipt says.
        complete = complete and (stored >= expected if shared else stored == expected)
        before = max(before, last)
    if not complete:
        raise _pending(
            "persisted_point_count_mismatch",
            "Durable GPS rows do not match acknowledged telemetry receipts.",
        )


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


def _load_durable_points(activity: Activity) -> list[tuple[int, float, float]]:
    """Load one owner's durable public telemetry in deterministic sequence order."""

    try:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT seq, lon, lat
                FROM gps_points
                WHERE activity_id = %s AND user_id = %s
                ORDER BY seq ASC NULLS LAST, time ASC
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

    points: list[tuple[int, float, float]] = []
    seen_seq: set[int] = set()
    for seq, lon, lat in rows:
        if seq is None:
            raise _pending(
                "sequence_missing",
                "Durable GPS sequence metadata is incomplete.",
            )
        seq_int = int(seq)
        if seq_int in seen_seq:
            raise _pending(
                "sequence_duplicate",
                "Durable GPS sequence metadata is inconsistent.",
            )
        seen_seq.add(seq_int)

        lon_float = float(lon)
        lat_float = float(lat)
        if not (-180.0 <= lon_float <= 180.0 and -90.0 <= lat_float <= 90.0):
            raise _pending(
                "coordinate_invalid",
                "Durable GPS coordinates are invalid.",
            )
        points.append((seq_int, lon_float, lat_float))

    return points


def reconcile_activity_route(activity: Activity) -> LineString | None:
    """Build the privacy-safe canonical ``route_path`` for a completed ride.

    ``telemetry_ingest_receipts`` proves that every acknowledged client point
    belongs to one continuous sequence beginning at 1. The official pilot
    client calls finalization only after its local buffer/outbox reaches zero,
    so a complete receipt sequence is the server-side barrier against a missing
    middle batch. Physical Android tests still prove the final trailing batch
    cannot be lost before this request is issued.

    A ride that has fewer than two public coordinates after privacy filtering
    finalizes with ``route_path=None``. This deliberately removes any earlier
    raw mobile ``sync_path`` rather than retaining coordinates that should be
    private.
    """

    ranges = _summarize_receipt_rows(_load_receipt_rows(activity))
    if not ranges:
        raise _pending("telemetry_not_ready", "No durable telemetry receipts exist yet.")

    points = _load_durable_points(activity)
    _verify_points(ranges, [seq for seq, _, _ in points])

    if len(points) < 2:
        return None

    raw_path = LineString([(lon, lat) for _, lon, lat in points], srid=4326)
    masked_path = PrivacyService.mask_track(activity.user, raw_path)
    if masked_path is None or masked_path.num_coords < 2:
        return None
    return masked_path
