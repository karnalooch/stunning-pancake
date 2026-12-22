"""Recorded points of a finished ride for its verification (#522).

``Activity.route_path`` has no times and is simplified when saved, so the speed of a ride
cannot be told from it. The times are in ``gps_points``, kept for 30 days.
"""

from __future__ import annotations

import logging
from datetime import timedelta
from typing import TYPE_CHECKING

from django.contrib.gis.geos import LineString
from django.db import DatabaseError

from .gpx_export import timed_track
from .signal_processing import GpsPoint

if TYPE_CHECKING:
    from .models import Activity

logger = logging.getLogger(__name__)

# How far the distance sent by the phone may be from the recorded way.
MAX_DISTANCE_MISMATCH = 0.15


def recorded_points(activity: Activity) -> list[GpsPoint] | None:
    """Points with their own times, or None when not all of them are stored (any more).

    The same points as in the exported file: of this ride and its owner, confirmed by the
    receipts, from the start of the ride on and outside the privacy zones of today.
    """
    try:
        segments = timed_track(activity)
    except DatabaseError as exc:
        logger.warning(
            "ride_points.unavailable activity_id=%s error_type=%s", activity.pk, type(exc).__name__
        )
        return None
    if segments is None:
        return None
    return [
        GpsPoint(lat=p.lat, lon=p.lon, timestamp=p.time.timestamp())
        for segment in segments
        for p in segment
    ]


def distance_mismatch(claimed_m: float | None, recorded_m: float) -> float | None:
    """The share by which the sent distance differs from the recorded one, when too large."""
    if not claimed_m or claimed_m <= 0:
        return None
    ratio = abs(recorded_m - claimed_m) / claimed_m
    return ratio if ratio > MAX_DISTANCE_MISMATCH else None


def average_speed(distance_m: float, duration: timedelta | None) -> float | None:
    seconds = duration.total_seconds() if duration else 0
    return distance_m / seconds if seconds > 0 else None


def thin(points: list[GpsPoint]) -> list[GpsPoint]:
    """The points that make the shape, as ``Activity.save`` leaves them, with their times."""
    if len(points) <= 100:
        return points
    line = LineString([(p.lon, p.lat) for p in points], srid=4326).simplify(
        tolerance=0.00001, preserve_topology=True
    )
    kept: list[GpsPoint] = []
    rest = iter(points)
    for place in line.coords:  # some of the points, in their order
        for point in rest:
            if (point.lon, point.lat) == place[:2]:
                kept.append(point)
                break
    return kept
