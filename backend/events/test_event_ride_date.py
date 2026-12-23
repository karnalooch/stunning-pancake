"""A ride counts for the event that was on when it was ridden, not when it is verified."""

from datetime import timedelta
from unittest.mock import patch

import pytest
from django.utils import timezone

from activities.leaderboard_credit import credit_verified_activity
from activities.models import Activity
from events.models import Event, Participation
from users.models import Tenant, User

pytestmark = pytest.mark.django_db


@pytest.fixture
def rider(db):
    tenant = Tenant.objects.create(name="Tenant A")
    return User.objects.create_user(username="rider", password="x", tenant=tenant)


def general_event(status, starts_days_ago, ends_days_ago):
    now = timezone.now()
    return Event.objects.create(
        title=status,
        slug=status.lower(),
        status=status,
        event_type="ACCUMULATIVE",
        start_date=now - timedelta(days=starts_days_ago),
        end_date=now - timedelta(days=ends_days_ago),
    )


def join(event, user, days_ago=10):
    row = Participation.objects.create(event=event, user=user)
    joined_at = timezone.now() - timedelta(days=days_ago)
    Participation.objects.filter(pk=row.pk).update(joined_at=joined_at)


def verify_ride(user, days_ago):
    ride = Activity.objects.create(
        user=user,
        tenant=user.tenant,
        type="BIKE",
        start_time=timezone.now() - timedelta(days=days_ago),
        distance=10000.0,
        is_verified=True,
    )
    # The "already credited" lock is keyed by the ride id, which tests may reuse.
    with (
        patch("core.redis_cluster.get_redis"),
        patch("activities.leaderboards.LeaderboardService.update_score"),
    ):
        assert credit_verified_activity(ride) is True


def km_in(event, user):
    row = Participation.objects.filter(event=event, user=user).first()
    return row.total_km if row else None


def test_a_ride_from_before_the_event_does_not_count(rider):
    event = general_event("ACTIVE", starts_days_ago=2, ends_days_ago=-2)
    join(event, rider)

    verify_ride(rider, days_ago=3)

    assert km_in(event, rider) == 0.0


@pytest.mark.parametrize("status", ["ACTIVE", "COMPLETED"])
def test_a_ride_from_the_event_counts_when_verified_after_its_end(status, rider):
    event = general_event(status, starts_days_ago=5, ends_days_ago=2)
    join(event, rider)

    verify_ride(rider, days_ago=3)

    assert km_in(event, rider) == 10.0


def test_a_completed_event_takes_in_nobody_new(rider):
    event = general_event("COMPLETED", starts_days_ago=5, ends_days_ago=2)

    verify_ride(rider, days_ago=3)

    assert km_in(event, rider) is None
