"""Server side of the upload: batches in any order, and finishing that is tried again."""

from datetime import timedelta
from unittest.mock import patch

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from activities.models import Activity
from activities.route_reconciliation import (
    SEQ_BLOCK,
    RouteReconciliationPending,
    _summarize_receipt_rows,
    _verify_points,
)
from users.models import Tenant, User

ROUTE = "activities.durable_finalize.reconcile_activity_route"


def receipt(first, last, fingerprint=None, dropped=0):
    """A row as read from the receipts: count, left out, highest number, content."""
    return (last - first + 1, dropped, last, fingerprint or f"fp-{first}-{last}")


def refused(receipts, seqs):
    with pytest.raises(RouteReconciliationPending) as caught:
        _verify_points(_summarize_receipt_rows(receipts), seqs)
    return caught.value.reconciliation_code


@pytest.mark.parametrize("order", [(0, 1, 2), (2, 1, 0), (1, 2, 0), (2, 0, 1)])
def test_the_order_in_which_batches_arrived_changes_nothing(order):
    batches = [receipt(1, 3), receipt(4, 6), receipt(7, 9)]

    ranges = _summarize_receipt_rows([batches[i] for i in order])

    assert ranges == _summarize_receipt_rows(batches)
    _verify_points(ranges, list(range(1, 10)))


@pytest.mark.parametrize(
    ("arrived", "late"),
    [
        ([receipt(4, 6), receipt(7, 9)], receipt(1, 3)),  # the start
        ([receipt(1, 3), receipt(7, 9)], receipt(4, 6)),  # the middle
    ],
)
def test_a_batch_still_on_the_way_holds_the_ride_open_until_it_comes(arrived, late):
    stored = [seq for count, _, last, _ in arrived for seq in range(last - count + 1, last + 1)]

    assert refused(arrived, stored) == "sequence_range_incomplete"

    _verify_points(_summarize_receipt_rows([*arrived, late]), list(range(1, 10)))


def test_after_a_restart_the_new_block_may_arrive_before_the_old_one():
    block = 3 * SEQ_BLOCK
    old, new = receipt(1, 3), receipt(block + 1, block + 3)
    stored = [1, 2, 3, block + 1, block + 2, block + 3]

    _verify_points(_summarize_receipt_rows([new, old]), stored)
    # A new block has to start at its own first number.
    assert refused([old, receipt(block + 2, block + 3)], stored) == "sequence_range_incomplete"


def test_a_batch_without_a_fingerprint_proves_nothing():
    with pytest.raises(RouteReconciliationPending) as caught:
        _summarize_receipt_rows([(3, 0, 3, "")])

    assert caught.value.reconciliation_code == "receipt_identity_unverifiable"


@pytest.fixture
def ride(db, settings):
    settings.SECURE_SSL_REDIRECT = False
    tenant = Tenant.objects.create(name="Home")
    user = User.objects.create_user(username="rider", password="x", tenant=tenant)
    activity = Activity.objects.create(
        user=user,
        tenant=tenant,
        type="BIKE",
        start_time=timezone.now() - timedelta(hours=1),
    )
    client = APIClient()
    client.force_authenticate(user)
    return activity, client


def finish(ride, client, **body):
    return client.post(f"/api/activities/sessions/{ride.pk}/finalize-durable/", body, format="json")


def test_a_refused_finish_changes_nothing_and_the_same_request_works_later(ride):
    activity, client = ride
    end = (activity.start_time + timedelta(minutes=30)).isoformat()
    body = {"end_time": end, "distance": 5000, "ride_seconds": 1500}
    waiting = RouteReconciliationPending("sequence_range_incomplete", "not yet")

    with patch(ROUTE, side_effect=[waiting, None]):
        first = finish(activity, client, **body)
        activity.refresh_from_db()
        assert (first.status_code, activity.end_time, activity.distance) == (409, None, 0)
        assert first.data["sync_pending"] in (True, "True")

        second = finish(activity, client, **body)

    assert second.status_code == 200, second.data
    activity.refresh_from_db()
    assert (activity.distance, activity.duration) == (5000, timedelta(seconds=1500))


def test_an_answer_lost_on_the_way_can_be_asked_for_any_number_of_times(ride):
    activity, client = ride

    with patch(ROUTE, return_value=None) as reconcile:
        first = finish(activity, client, distance=5000)
        again = [finish(activity, client, distance=9999, no_points=True) for _ in range(3)]

    assert first.status_code == 200
    assert [response.status_code for response in again] == [200, 200, 200]
    assert reconcile.call_count == 1
    assert {response.data["end_time"] for response in again} == {first.data["end_time"]}
    assert {response.data["distance"] for response in again} == {5000}


def test_a_distance_that_is_no_number_leaves_the_ride_open(ride):
    activity, client = ride

    with patch(ROUTE, return_value=None):
        response = finish(activity, client, distance="abc")

    assert response.status_code == 400
    activity.refresh_from_db()
    assert activity.end_time is None
