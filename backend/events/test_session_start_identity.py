"""A session start is found by what it asks for, never by what is open (#788).

A ride started without coverage is sent later, under the moment it began. Two such rides sent
one after another must stay two rides, in the burst path of the API and in the queued one.
"""

from contextlib import nullcontext
from datetime import UTC, timedelta
from unittest.mock import MagicMock, patch

import pytest
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APIClient

from activities.models import Activity
from events.burst import session_is_this_request, session_request_identity
from events.tasks import start_event_session_async
from users.models import Tenant

User = get_user_model()
URL = "/api/activities/sessions/"


@pytest.fixture
def rider(db):
    tenant = Tenant.objects.create(name="Offline start city")
    return User.objects.create_user(
        username="offline-rider",
        email="offline-rider@example.test",
        password="pass",
        tenant=tenant,
    )


@pytest.fixture
def api(rider):
    client = APIClient()
    client.force_authenticate(rider)
    return client


@pytest.fixture
def burst():
    """The burst path: an event with burst protection, the rider's open ride in its slot."""
    event = MagicMock(id=7)
    state = {"active": None}
    with (
        patch("events.burst.resolve_event_for_session", return_value=event),
        patch("events.burst.is_burst_enabled_for_event", return_value=True),
        patch("events.burst.session_start_rate_limit", return_value=(True, 0, 0)),
        patch(
            "events.burst.get_active_session_activity_id",
            side_effect=lambda *_: state["active"],
        ),
        patch(
            "events.burst.set_active_session",
            side_effect=lambda _e, _u, activity_id, *a, **k: state.update(active=activity_id),
        ),
        patch("events.burst.clear_active_session"),
    ):
        yield state


def _start(offset_minutes: int) -> str:
    return (timezone.now() - timedelta(minutes=offset_minutes)).isoformat()


def test_identity_is_the_one_the_serializer_gives_the_row(rider, api):
    moment = _start(5)
    request_id, start = session_request_identity({"type": "BIKE", "start_time": moment})
    response = api.post(URL, {"type": "BIKE", "start_time": moment}, format="json")
    assert response.status_code == 201
    assert Activity.objects.get(pk=response.data["id"]).client_request_id == request_id
    assert start is not None
    # A client that sends neither moment nor id has no identity.
    assert session_request_identity({"type": "BIKE"}) == (None, None)
    assert session_request_identity({"client_request_id": "x"})[0] == "x"


def test_open_ride_is_given_back_only_to_the_start_that_made_it(rider, api, burst):
    moment = _start(10)
    first = api.post(URL, {"type": "BIKE", "start_time": moment}, format="json")
    assert first.status_code == 201
    # The same start again (a lost answer): the same ride.
    again = api.post(URL, {"type": "BIKE", "start_time": moment}, format="json")
    assert again.data["id"] == first.data["id"]
    assert Activity.objects.filter(user=rider).count() == 1
    # A start that names another moment is another ride: it does not get the open one.
    second = api.post(URL, {"type": "BIKE", "start_time": _start(2)}, format="json")
    assert second.status_code == 201
    assert second.data["id"] != first.data["id"]
    assert Activity.objects.filter(user=rider).count() == 2
    # The first one is untouched, and so is its end.
    assert Activity.objects.get(pk=first.data["id"]).end_time is None


def test_two_rides_without_coverage_stay_two_rides_in_any_order(rider, api, burst):
    older, newer = _start(60), _start(30)
    a = api.post(URL, {"type": "BIKE", "start_time": older}, format="json")
    b = api.post(URL, {"type": "BIKE", "start_time": newer}, format="json")
    assert a.data["id"] != b.data["id"]
    # Each one is found again by its own moment, whichever is open.
    assert (
        api.post(URL, {"type": "BIKE", "start_time": older}, format="json").data["id"]
        == a.data["id"]
    )
    assert (
        api.post(URL, {"type": "BIKE", "start_time": newer}, format="json").data["id"]
        == b.data["id"]
    )
    assert Activity.objects.filter(user=rider).count() == 2


def test_a_client_that_names_no_moment_still_gets_the_open_ride(rider, api, burst):
    first = api.post(URL, {"type": "BIKE", "start_time": _start(3)}, format="json")
    second = api.post(URL, {"type": "BIKE"}, format="json")
    assert second.status_code == 200
    assert second.data["id"] == first.data["id"]


def test_session_is_this_request_rules():
    moment = timezone.now()
    activity = MagicMock(client_request_id="start:2026-01-01T10:00:00+01:00", start_time=moment)
    assert session_is_this_request(activity, None, None)
    assert session_is_this_request(activity, "start:2026-01-01T10:00:00+01:00", None)
    assert session_is_this_request(activity, None, moment)
    assert not session_is_this_request(activity, "start:other", moment + timedelta(hours=1))


@pytest.fixture
def queued(burst):
    with patch("events.tasks.tenant_context", lambda *_: nullcontext()):
        yield burst


def test_queued_start_after_429_has_the_identity_of_the_api(rider, queued):
    moment = _start(20)
    activity_id = start_event_session_async(rider.id, 7, {"type": "BIKE", "start_time": moment})
    request_id, _ = session_request_identity({"start_time": moment})
    assert Activity.objects.get(pk=activity_id).client_request_id == request_id
    # The same payload again (the queue ran twice): the same ride, none new.
    assert (
        start_event_session_async(rider.id, 7, {"type": "BIKE", "start_time": moment})
        == activity_id
    )
    assert Activity.objects.filter(user=rider).count() == 1


def test_queued_start_does_not_take_the_open_ride_of_another_start(rider, queued):
    first = start_event_session_async(rider.id, 7, {"type": "BIKE", "start_time": _start(40)})
    second = start_event_session_async(rider.id, 7, {"type": "BIKE", "start_time": _start(5)})
    assert second != first
    assert Activity.objects.filter(user=rider).count() == 2


# The last Sunday of October: Warsaw goes from +02:00 to +01:00 and 02:00-03:00 happens twice,
# which is 00:00-02:00 UTC. Two starts an hour apart have the same wall clock there.
FIRST_PASS = "2027-10-31T00:30:00Z"
SECOND_PASS = "2027-10-31T01:30:00Z"


def test_the_hour_that_repeats_gives_two_rides_and_each_is_replayed(rider, api, burst):
    first = api.post(URL, {"type": "BIKE", "start_time": FIRST_PASS}, format="json")
    second = api.post(URL, {"type": "BIKE", "start_time": SECOND_PASS}, format="json")
    assert first.status_code == 201 and second.status_code == 201
    assert first.data["id"] != second.data["id"]
    for moment, expected in ((FIRST_PASS, first), (SECOND_PASS, second)):
        again = api.post(URL, {"type": "BIKE", "start_time": moment}, format="json")
        assert again.status_code in (200, 201), again.data
        assert again.data["id"] == expected.data["id"]
    assert Activity.objects.filter(user=rider).count() == 2


def test_moments_are_compared_as_instants():
    from datetime import datetime
    from zoneinfo import ZoneInfo

    from core.moments import same_moment

    warsaw = ZoneInfo("Europe/Warsaw")
    early = datetime(2027, 10, 31, 2, 30, tzinfo=warsaw, fold=0)
    late = datetime(2027, 10, 31, 2, 30, tzinfo=warsaw, fold=1)
    # Python itself calls these equal; they are an hour apart.
    assert early == late
    assert not same_moment(early, late)
    assert same_moment(early, early.astimezone(UTC))
    assert same_moment(None, None) and not same_moment(None, early)
    activity = MagicMock(client_request_id=None, start_time=early)
    assert not session_is_this_request(activity, None, late)
    assert session_is_this_request(activity, None, early.astimezone(UTC))


def test_queued_start_takes_the_canonical_type(rider, queued):
    activity_id = start_event_session_async(
        rider.id, 7, {"type": ["cycling"], "start_time": _start(9)}
    )
    assert Activity.objects.get(pk=activity_id).type == "BIKE"


def test_queued_replay_of_a_ride_that_ended_does_not_take_the_slot(rider, queued):
    moment = _start(30)
    ended = start_event_session_async(rider.id, 7, {"type": "BIKE", "start_time": moment})
    Activity.objects.filter(pk=ended).update(end_time=timezone.now())
    queued["active"] = None
    assert start_event_session_async(rider.id, 7, {"type": "BIKE", "start_time": moment}) == ended
    assert queued["active"] is None


def test_api_replay_of_a_ride_that_ended_does_not_take_the_slot(rider, api, burst):
    moment = _start(30)
    ended = api.post(URL, {"type": "BIKE", "start_time": moment}, format="json").data["id"]
    Activity.objects.filter(pk=ended).update(end_time=timezone.now())
    burst["active"] = None
    again = api.post(URL, {"type": "BIKE", "start_time": moment}, format="json")
    assert again.data["id"] == ended
    assert burst["active"] is None
