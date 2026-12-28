"""One rider, one ride at a time (#962).

A ride that overlaps a counted ride of the same rider is not counted by the server itself:
it waits for a moderator. The mark stays on the ride (``Activity.overlaps_activity_id``)
until a moderator approves it.

A ride imported from a file is marked when it overlaps any ride of the rider that was not
rejected. It is never counted, so the mark only records it.
"""

from __future__ import annotations

from datetime import datetime, timedelta

from django.contrib.auth import get_user_model
from django.db.models import F
from django.db.models.functions import Coalesce

from .models import Activity
from .ride_sources import shareable_q

# Two rides share more than this: a ride stopped and the next one started stay apart.
OVERLAP_TOLERANCE = timedelta(seconds=60)


def lock_rider(user_id: int) -> bool:
    """Hold the rider's row until the end of the transaction; False when it cannot be seen.

    Whoever counts a ride takes this first, so that two rides of one time cannot both find
    that the other one is not counted yet.
    """
    rider = get_user_model().objects.select_for_update(no_key=True).filter(pk=user_id)
    return rider.values_list("pk", flat=True).first() is not None


def ride_interval(activity: Activity) -> tuple[datetime, datetime] | None:
    """When the ride was ridden: the times of its recorded points, else its start and end."""
    start = activity.recorded_from or activity.start_time
    end = activity.recorded_to or activity.end_time
    if start is None or end is None:
        return None
    return start, end


def overlapping_ride(activity: Activity) -> int | None:
    """The number of a counted ride of the same rider that shares the time of this one."""
    return _sharing_time(activity, Activity.objects.filter(shareable_q(), is_verified=True))


def overlapping_unrejected_ride(activity: Activity) -> int | None:
    """The number of any ride of the same rider, counted or not, that shares the time."""
    # Rejected: a moderator has decided and did not approve.
    rides = Activity.objects.exclude(moderated_at__isnull=False, is_verified=False)
    return _sharing_time(activity, rides)


def _sharing_time(activity: Activity, rides) -> int | None:
    interval = ride_interval(activity)
    if interval is None:
        return None
    start, end = interval
    if end - start <= OVERLAP_TOLERANCE:
        return None
    return (
        rides.filter(user_id=activity.user_id, end_time__isnull=False)
        .exclude(pk=activity.pk)
        .annotate(
            counted_from=Coalesce("recorded_from", "start_time"),
            counted_to=Coalesce("recorded_to", "end_time"),
        )
        .filter(
            counted_from__lt=end - OVERLAP_TOLERANCE,
            counted_to__gt=start + OVERLAP_TOLERANCE,
        )
        .filter(counted_to__gt=F("counted_from") + OVERLAP_TOLERANCE)
        .order_by("pk")
        .values_list("pk", flat=True)
        .first()
    )
