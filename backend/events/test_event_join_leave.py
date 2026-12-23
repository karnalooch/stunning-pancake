"""Only joining takes a user into an event, and leaving takes them out (#713)."""

from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from events.models import Event, Participation
from events.services import EventProgressService
from users.models import Tenant, User

pytestmark = pytest.mark.django_db


@pytest.fixture
def home(db):
    return Tenant.objects.create(name="Tenant A")


def rider(name, tenant):
    user = User.objects.create_user(username=name, password="x", tenant=tenant)
    client = APIClient()
    client.force_authenticate(user=user)
    return user, client


def make_event(slug="ride", status="ACTIVE", event_type="ACCUMULATIVE", tenant=None):
    now = timezone.now()
    return Event.objects.create(
        title=slug,
        slug=slug,
        status=status,
        event_type=event_type,
        start_date=now - timedelta(days=5),
        end_date=now + timedelta(days=5),
        tenant_id=str(tenant.id) if tenant else None,
    )


def ride(user, hours_from_now=1, km=10.0):
    EventProgressService.record_activity(
        user=user,
        km=km,
        ridden_at=timezone.now() + timedelta(hours=hours_from_now),
        tenant_id=user.tenant_id,
    )


def km_of(event, user):
    row = Participation.objects.filter(event=event, user=user).first()
    return row.total_km if row else None


@pytest.mark.parametrize(
    ("event_type", "of_tenant"),
    [("ACCUMULATIVE", False), ("ACCUMULATIVE", True), ("CLUB_BATTLE", False)],
)
def test_a_ride_joins_nobody(event_type, of_tenant, home):
    event = make_event(event_type=event_type, tenant=home if of_tenant else None)
    user, _ = rider("me", home)

    ride(user)

    assert km_of(event, user) is None


@pytest.mark.parametrize("event_type", ["ACCUMULATIVE", "INTER_TENANT"])
def test_a_ride_counts_for_who_joined_an_event_of_their_organisation(event_type, home):
    event = make_event(event_type=event_type, tenant=home)
    user, client = rider("me", home)
    assert client.post(f"/api/events/{event.id}/join/").status_code == 201

    ride(user)

    assert km_of(event, user) == 10.0


def test_a_ride_does_not_count_after_moving_to_another_organisation(home):
    event = make_event(tenant=home)
    user, client = rider("me", home)
    client.post(f"/api/events/{event.id}/join/")
    user.tenant = Tenant.objects.create(name="Tenant B")

    ride(user)

    assert km_of(event, user) == 0.0


def test_a_ride_started_before_joining_does_not_count(home):
    event = make_event()
    user, client = rider("me", home)
    client.post(f"/api/events/{event.id}/join/")

    ride(user, hours_from_now=-1)

    assert km_of(event, user) == 0.0


def test_leaving_removes_only_the_own_participation_and_can_be_repeated(home):
    event, other_event = make_event(), make_event("other")
    me, client = rider("me", home)
    other, _ = rider("other", home)
    for row in ((event, me), (other_event, me), (event, other)):
        Participation.objects.create(event=row[0], user=row[1])

    url = f"/api/events/{event.id}/leave/"
    assert client.post(url).status_code == 204
    assert client.post(url).status_code == 204

    left = set(Participation.objects.values_list("event_id", "user_id"))
    assert left == {(other_event.id, me.id), (event.id, other.id)}


def test_joining_again_starts_from_zero(home):
    event = make_event()
    user, client = rider("me", home)
    client.post(f"/api/events/{event.id}/join/")
    ride(user)

    client.post(f"/api/events/{event.id}/leave/")
    ride(user)  # while outside of the event
    assert km_of(event, user) is None
    assert client.post(f"/api/events/{event.id}/join/").status_code == 201

    assert km_of(event, user) == 0.0


def test_an_event_that_is_no_longer_visible_can_still_be_left(home):
    event = make_event()
    user, client = rider("me", home)
    client.post(f"/api/events/{event.id}/join/")
    Event.objects.filter(pk=event.pk).update(status="CANCELLED")

    assert client.post(f"/api/events/{event.id}/leave/").status_code == 204
    assert km_of(event, user) is None


def test_leaving_needs_a_login_and_an_event_the_user_knows(home):
    foreign = make_event(tenant=Tenant.objects.create(name="Tenant B"))
    _, client = rider("me", home)

    for pk in (foreign.id, 999_999, "x", "²"):  # "²" is a digit that int() refuses
        assert client.post(f"/api/events/{pk}/leave/").status_code == 404, pk
    assert APIClient().post(f"/api/events/{foreign.id}/leave/").status_code == 401


def test_the_hub_says_whether_the_user_takes_part(home):
    # The hub shows the events of the rider's city, not the general ones.
    event = make_event(tenant=home)
    _, client = rider("me", home)
    hub = "/api/events/city-hub/"

    assert client.get(hub).data["participating"] is False
    assert client.post(f"/api/events/{event.id}/join/").status_code == 201
    joined = client.get(hub).data
    assert joined["participating"] is True
    assert [row["activity_count"] for row in joined["leaderboard"]] == [0]
    client.post(f"/api/events/{event.id}/leave/")
    assert client.get(hub).data["participating"] is False
