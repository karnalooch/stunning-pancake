"""The phone counts a ride from its first accurate position (#701).

The same rule is in ``mobile/src/services/rideStartFix.ts``: change both together.
"""

from __future__ import annotations

import logging
from collections.abc import Sequence
from datetime import datetime
from typing import TYPE_CHECKING

from django.db import DatabaseError

from .gpx_export import TimedPoint, load_timed_points
from .ride_points import distance_mismatch
from .signal_processing import GpsPoint, recorded_distance_m

if TYPE_CHECKING:
    from .models import Activity

logger = logging.getLogger(__name__)

# A position this accurate, or better, may be the one the ride is counted from.
START_FIX_ACCURACY_M = 20
# After this long without one the ride is counted from its first position after all, unless
# the very next position is accurate: with none in between nothing is known of the way to it.
START_FIX_WAIT_S = 60


def counted_from(points: Sequence[TimedPoint]) -> datetime | None:
    """The time of the position the ride is counted from, of all its points in their order."""
    if not points:
        return None
    first = points[0].time
    for index, point in enumerate(points):
        waited = (point.time - first).total_seconds()
        if waited > START_FIX_WAIT_S and index > 1:
            break
        if point.accuracy is not None and point.accuracy <= START_FIX_ACCURACY_M:
            return point.time
    return first


def start_fix_mismatch(activity: Activity, points: list[GpsPoint]) -> float | None:
    """``distance_mismatch`` for a phone of either kind.

    An older app counts the whole recorded way, a newer one from the first accurate
    position. The distance is wrong only when it agrees with neither.
    """
    mismatch = distance_mismatch(activity.distance, recorded_distance_m(points))
    if mismatch is None:
        return None
    try:
        start = counted_from(load_timed_points(activity))
    except DatabaseError as exc:
        logger.warning(
            "start_fix.unavailable activity_id=%s error_type=%s", activity.pk, type(exc).__name__
        )
        return mismatch
    if start is None:
        return mismatch
    counted = [p for p in points if p.timestamp >= start.timestamp()]
    return distance_mismatch(activity.distance, recorded_distance_m(counted))
