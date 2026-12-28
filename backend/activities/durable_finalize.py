"""Pilot-safe activity finalization guarded by durable telemetry evidence."""

from __future__ import annotations

import logging
from datetime import timedelta

from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework import permissions, status, views
from rest_framework.response import Response

from .models import Activity
from .ride_sources import viewable_q
from .route_reconciliation import reconcile_activity_route
from .serializers import ActivitySerializer

logger = logging.getLogger(__name__)


def ride_time(value, total: timedelta) -> timedelta | None:
    """The ride time the phone showed, without the pauses; None when it cannot be true.

    An older app sends none. A wrong one is left out, not refused: the phone would repeat
    the same request and the ride could never end.
    """
    if type(value) not in (int, float) or not 0 <= value <= total.total_seconds():
        return None
    return timedelta(seconds=value)


# More than any ride in one go: the longest races over mountains have less.
MAX_ELEVATION_GAIN_M = 50_000


def elevation_gain(value) -> float | None:
    """The climb the phone counted; None when there is none or it cannot be true.

    Left out and not refused, for the same reason as the ride time.
    """
    if type(value) not in (int, float) or not 0 <= value <= MAX_ELEVATION_GAIN_M:
        return None
    return float(value)


# More than any ride in one go.
MAX_DISTANCE_M = 2_000_000


class DurableActivityFinalizeView(views.APIView):
    """Finalize only after the complete ACKed telemetry sequence is provable.

    ADR 015 treats finalization as a critical-data acknowledgement boundary.
    Durable telemetry receipts must cover one continuous activity sequence;
    the canonical privacy-safe route is then rebuilt from persisted
    ``gps_points`` before ``end_time`` is set. A retryable 409 from route
    reconciliation keeps the mobile pending-finalization record intact.
    """

    permission_classes = (permissions.IsAuthenticated,)

    def post(self, request, pk: int):
        activity = get_object_or_404(
            Activity.objects.select_related("user").filter(viewable_q(request)),
            pk=pk,
            user=request.user,
        )
        if activity.end_time:
            return Response(ActivitySerializer(activity).data, status=status.HTTP_200_OK)

        # Only a plain true: a ride whose points were lost on the way must stay open.
        no_points = request.data.get("no_points") is True
        canonical_route = reconcile_activity_route(activity, no_points=no_points)

        end_raw = request.data.get("end_time")
        end_time = parse_datetime(end_raw) if end_raw else timezone.now()
        if end_time and timezone.is_naive(end_time):
            end_time = timezone.make_aware(end_time, timezone.get_current_timezone())
        resolved_end = end_time or timezone.now()

        # Nothing was recorded, so whatever else the request says, there is no way and no climb.
        distance_raw = 0 if no_points else request.data.get("distance")
        try:
            distance = float(distance_raw) if distance_raw is not None else None
        except (TypeError, ValueError, OverflowError):
            return Response(
                {"detail": "Invalid distance."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        # NaN, infinite, negative or too long is left out and not refused: the phone would
        # repeat the same request and the ride could never end.
        if distance is not None and not 0 <= distance <= MAX_DISTANCE_M:
            distance = None
            # Only the number of the ride: nothing about the rider or the way.
            logger.warning("finalize: distance left out, activity_id=%s", activity.pk)

        with transaction.atomic():
            locked = Activity.objects.select_for_update().get(pk=activity.pk, user=request.user)
            if locked.end_time:
                return Response(ActivitySerializer(locked).data, status=status.HTTP_200_OK)

            locked.route_path = canonical_route
            locked.end_time = resolved_end
            if distance is not None:
                locked.distance = distance
            locked.elevation_gain_m = (
                None if no_points else elevation_gain(request.data.get("elevation_gain_m"))
            )
            if locked.start_time:
                # A phone clock set back during the ride may give an end before the start (#772, #875).
                locked.end_time = max(resolved_end, locked.start_time)
                total = locked.end_time - locked.start_time
                without_pauses = ride_time(request.data.get("ride_seconds"), total)
                # A ride that was never recorded and is closed later by the app, without its
                # ride time: it is not as long as the days it waited.
                if no_points and without_pauses is None:
                    without_pauses = timedelta(0)
                locked.duration = total if without_pauses is None else without_pauses
                locked.duration_without_pauses = without_pauses is not None
            locked.save()

        payload = dict(ActivitySerializer(locked).data)
        payload["telemetry_reconciled"] = True
        return Response(payload, status=status.HTTP_200_OK)
