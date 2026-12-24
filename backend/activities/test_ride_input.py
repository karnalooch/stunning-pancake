"""What the server takes from the phone when a ride starts and ends (#804)."""

from datetime import timedelta
from unittest.mock import patch

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from activities.models import Activity
from events.models import Event
from users.models import Tenant, User

pytestmark = pytest.mark.django_db

SESSIONS = "/api/activities/sessions/"


@pytest.fixture
def rider(db):
    tenant = Tenant.objects.create(name="Tenant A")
    return User.objects.create_user(username="rider", password="x", tenant=tenant)


@pytest.fixture
def client(rider):
    api = APIClient()
    api.force_authenticate(user=rider)
    return api


def test_a_start_ignores_sent_results_and_does_not_refuse_them(client):
    now = timezone.now()
    body = {
        "type": "BIKE",
        "start_time": now.isoformat(),
        "end_time": now.isoformat(),
        "distance": 12345,
        "route_path": "SRID=4326;LINESTRING(21 52, 21.1 52.1)",
    }

    res = client.post(SESSIONS, body, format="json")

    assert res.status_code == 201
    ride = Activity.objects.get(pk=res.data["id"])
    assert (ride.distance, ride.end_time, ride.route_path) == (0.0, None, None)


def finish(client, rider, distance):
    ride = Activity.objects.create(
        user=rider,
        tenant=rider.tenant,
        type="BIKE",
        start_time=timezone.now() - timedelta(hours=1),
    )
    body = {"end_time": timezone.now().isoformat(), "distance": distance}
    with patch("activities.durable_finalize.reconcile_activity_route", return_value=None):
        res = client.post(f"{SESSIONS}{ride.id}/finalize-durable/", body, format="json")
    ride.refresh_from_db()
    return res, ride


# Text, because strict JSON has no NaN or Infinity numbers.
@pytest.mark.parametrize("distance", ["nan", "inf", "-inf", -1, 2_000_001])
def test_a_distance_that_cannot_be_true_is_left_out_and_the_ride_ends(distance, client, rider):
    res, ride = finish(client, rider, distance)

    assert res.status_code == 200
    assert ride.end_time is not None
    assert ride.distance == 0.0


@pytest.mark.parametrize("distance", [0, 1234.5, 2_000_000])
def test_a_possible_distance_is_stored(distance, client, rider):
    res, ride = finish(client, rider, distance)

    assert res.status_code == 200
    assert ride.distance == distance


def test_a_number_too_large_to_read_is_refused_without_an_error_of_the_server(client, rider):
    res, ride = finish(client, rider, 10**400)

    assert res.status_code == 400
    assert ride.end_time is None


def test_a_left_out_distance_is_logged_with_the_ride_number_only(client, rider, caplog):
    _, ride = finish(client, rider, -1)

    warnings = [r.getMessage() for r in caplog.records if r.name == "activities.durable_finalize"]
    assert warnings == [f"finalize: distance left out, activity_id={ride.id}"]


def test_everything_the_app_0_3_18_sends_is_taken_also_when_it_repeats(client, rider, caplog):
    began = timezone.now() - timedelta(hours=1)
    event = Event.objects.create(
        title="Example",
        slug="example",
        status="ACTIVE",
        start_date=began - timedelta(days=1),
        end_date=began + timedelta(days=1),
    )
    start = {"type": "BIKE", "start_time": began.isoformat(), "event_id": event.id}
    first = client.post(SESSIONS, start, format="json")
    again = client.post(SESSIONS, start, format="json")
    assert first.status_code == 201
    assert again.status_code in (200, 201)
    assert again.data["id"] == first.data["id"]

    end = {
        "end_time": (began + timedelta(minutes=50)).isoformat(),
        "distance": 12345.6,
        "ride_seconds": 2700,
        "elevation_gain_m": 87,
    }
    url = f"{SESSIONS}{first.data['id']}/finalize-durable/"
    with patch("activities.durable_finalize.reconcile_activity_route", return_value=None):
        ended = client.post(url, end, format="json")
        repeated = client.post(url, end, format="json")

    assert (ended.status_code, repeated.status_code) == (200, 200)
    ride = Activity.objects.get(pk=first.data["id"])
    assert (ride.distance, ride.elevation_gain_m) == (12345.6, 87)
    assert (ride.duration, ride.duration_without_pauses) == (timedelta(seconds=2700), True)
    assert ride.end_time == began + timedelta(minutes=50)
    assert not [r for r in caplog.records if r.name == "activities.durable_finalize"]
