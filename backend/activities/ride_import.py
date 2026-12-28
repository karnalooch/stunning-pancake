"""Turns a file the rider uploaded into a ride of their history (#962).

The ride gets the source ``FILE``: it is in no shared view, is never verified by the server
and is never credited. The file is not kept. Its points stay ``RAW_GPS_RETENTION_DAYS``
days, counted from the import, and only of a ride that is not older than ``MAX_AGE_WITH_POINTS``.
"""

from __future__ import annotations

import hashlib
import logging
from contextlib import contextmanager
from datetime import UTC, datetime, timedelta
from threading import Lock

from django.contrib.gis.geos import LineString
from django.db import IntegrityError, connection, transaction
from django.utils import timezone

from core.sport_scope import (
    ALLOWED_ACTIVITY_TYPES,
    is_allowed_activity_type,
    normalize_activity_type,
)

from .models import Activity, RideImport
from .ride_file import Point, RideFile, RideFileError, parse_ride_file
from .ride_overlap import lock_rider, overlapping_unrejected_ride
from .ride_sources import IMPORTED_FILE
from .services import PrivacyService
from .signal_processing import GpsPoint, recorded_distance_m

logger = logging.getLogger(__name__)

MAX_DISTANCE_M = 2_000_000
# An older file goes into the history without the times of its points.
MAX_AGE_WITH_POINTS = timedelta(days=14)
_LOCK_NAME = "fourvelo.ride_import"
_process_lock = Lock()


@contextmanager
def one_import_at_a_time():
    """True when this request holds the only place; the rest of the server stays free."""
    if connection.vendor != "postgresql":
        held = _process_lock.acquire(blocking=False)
        try:
            yield held
        finally:
            if held:
                _process_lock.release()
        return
    # Held by the database connection, so it goes with a process that dies.
    with connection.cursor() as cursor:
        cursor.execute("SELECT pg_try_advisory_lock(hashtext(%s))", [_LOCK_NAME])
        held = cursor.fetchone()[0]
    try:
        yield held
    finally:
        if held:
            with connection.cursor() as cursor:
                cursor.execute("SELECT pg_advisory_unlock(hashtext(%s))", [_LOCK_NAME])


def _activity_type(ride: RideFile, asked: str | None) -> str:
    """What the rider asked for, else what the file says."""
    if asked:
        kind = normalize_activity_type(asked, default="")
        if not is_allowed_activity_type(kind) or kind not in ALLOWED_ACTIVITY_TYPES:
            raise RideFileError("unsupported_sport")
        return kind
    if ride.sport is None:
        raise RideFileError("sport_unknown")
    return ride.sport


def points_digest(points: list[Point]) -> str:
    """Tells the same track again: the same times and places, also in a file saved anew."""
    digest = hashlib.sha256()
    for point in points:
        digest.update(f"{point.time_ms},{point.lat:.7f},{point.lon:.7f}\n".encode())
    return digest.hexdigest()


def _in_one_piece(visible: list[bool]) -> bool:
    """Is what the zones leave one unbroken stretch? A line over a gap would cross the zone."""
    shown = [i for i, outside in enumerate(visible) if outside]
    return bool(shown) and shown[-1] - shown[0] == len(shown) - 1


def _moment(point: Point) -> datetime:
    return datetime.fromtimestamp(point.time_ms / 1000, tz=UTC)


def _already_imported(user, digest: str) -> Activity | None:
    record = (
        RideImport.objects.filter(user=user, points_sha256=digest)
        .select_related("activity")
        .first()
    )
    return record.activity if record else None


def import_ride(user, data: bytes, asked_type: str | None = None) -> tuple[Activity, bool]:
    """The ride of ``data`` and whether it is new; raises ``RideFileError``."""
    if getattr(user, "tenant_id", None) is None:
        raise RideFileError("tenant_context_required")
    now = timezone.now()
    ride = parse_ride_file(data, now=now)
    kind = _activity_type(ride, asked_type)
    points = ride.points

    distance = recorded_distance_m(
        [GpsPoint(lat=p.lat, lon=p.lon, timestamp=p.time_ms / 1000) for p in points]
    )
    if distance > MAX_DISTANCE_M:
        raise RideFileError("too_far")

    # From all points, before anything is hidden.
    digest = points_digest(points)
    # The rule of the server for privacy zones: what is inside is left out, nothing is added.
    coords = [(p.lon, p.lat) for p in points]
    visible = PrivacyService.visible_points(user, coords)
    shown = [p for p, outside in zip(points, visible, strict=True) if outside]

    start, end = _moment(points[0]), _moment(points[-1])
    # One line is all a ride can hold, so a track cut in the middle gets none at all.
    route = None
    clear = PrivacyService.line_points_outside(user, coords)
    line = [place for place, outside in zip(coords, clear, strict=True) if outside]
    if len(line) > 1 and _in_one_piece(clear):
        route = LineString(line, srid=4326)
    kept = None
    if now - start <= MAX_AGE_WITH_POINTS:
        kept = [[p.time_ms, round(p.lat, 7), round(p.lon, 7)] for p in shown]

    try:
        with transaction.atomic():
            # Also the lock of the verification, so that two rides of one time see each other.
            if not lock_rider(user.pk):
                raise RideFileError("tenant_context_required")
            existing = _already_imported(user, digest)
            if existing:
                return existing, False
            activity = Activity.objects.create(
                user=user,
                tenant_id=user.tenant_id,
                type=kind,
                start_time=start,
                end_time=end,
                duration=end - start,
                distance=distance,
                route_path=route,
                external_source=IMPORTED_FILE,
                recorded_from=start,
                recorded_to=end,
            )
            # Nor does a line which crosses a zone between two points outside it. Asked of the
            # line as save() has stored it, simplified: the GPX asks the same of the same line.
            stored = activity.route_path
            if stored and PrivacyService.line_enters_zone(user, stored.coords):
                activity.route_path = None
                Activity.objects.filter(pk=activity.pk).update(route_path=None)
            overlapped = overlapping_unrejected_ride(activity)
            if overlapped:
                activity.overlaps_activity_id = overlapped
                Activity.objects.filter(pk=activity.pk).update(overlaps_activity_id=overlapped)
            RideImport.objects.create(
                activity=activity,
                user=user,
                file_format=ride.file_format,
                indoor=ride.indoor,
                virtual=ride.virtual,
                e_bike=ride.e_bike,
                file_sha256=hashlib.sha256(data).hexdigest(),
                points_sha256=digest,
                points=kept,
                imported_at=now,
            )
    except IntegrityError:
        existing = _already_imported(user, digest)
        if existing is None:
            raise
        return existing, False
    logger.info("ride_import.done activity_id=%d format=%s", activity.pk, ride.file_format)
    return activity, True
