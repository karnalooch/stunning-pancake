"""What the server takes from the phone when a ride starts and ends (#804)."""

from datetime import timedelta
from unittest.mock import patch

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from activities.models import Activity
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
