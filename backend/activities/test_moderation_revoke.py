"""Rejecting an approved ride takes back what the approval credited (#872)."""

from datetime import timedelta

import pytest
from django.db import DatabaseError
from django.utils import timezone
from rest_framework.test import APIClient

from activities.leaderboards import LeaderboardService
from activities.models import Activity
from events.models import Event, Participation
from users.models import AuditLog, Tenant, User

pytestmark = pytest.mark.django_db


class _Redis:
    """The few commands the credit uses, kept in memory."""

    def __init__(self):
        self.values = {}
        self.boards = {}

    def set(self, key, value, nx=False, xx=False, ex=None):
        if (nx and key in self.values) or (xx and key not in self.values):
            return None
        self.values[key] = value
        return True

    def get(self, key):
        return self.values.get(key)

    def delete(self, *keys):
        return sum(1 for key in keys if self.values.pop(key, None) is not None)

    def zincrby(self, key, amount, member):
        board = self.boards.setdefault(key, {})
        board[member] = board.get(member, 0.0) + amount
        return board[member]

    def zadd(self, key, mapping):
        self.boards.setdefault(key, {}).update(mapping)

    def zscore(self, key, member):
        return self.boards.get(key, {}).get(member)

    def zrem(self, key, member):
        self.boards.get(key, {}).pop(member, None)

    def expire(self, key, seconds):
        return True


@pytest.fixture
def redis(monkeypatch):
    fake = _Redis()
    monkeypatch.setattr("core.redis_cluster.get_redis", lambda: fake)
    monkeypatch.setattr(LeaderboardService, "_redis", fake)
    return fake


@pytest.fixture
def tenant(db):
    return Tenant.objects.create(name="Revoke City", is_active=True)


@pytest.fixture
def rider(tenant):
    return User.objects.create_user(username="rider", password="x", tenant=tenant)


@pytest.fixture
def client(db):
    owner = User.objects.create_user(username="revoke_owner", password="x", role="GLOBAL_OWNER")
    api = APIClient()
    api.force_authenticate(user=owner)
    return api


@pytest.fixture
def event(rider):
    """An event the rider joined before the rides of these tests started."""
    now = timezone.now()
    event = Event.objects.create(
        title="Test",
        slug="revoke-test",
        status="ACTIVE",
        start_date=now - timedelta(days=1),
        end_date=now + timedelta(days=1),
    )
    row = Participation.objects.create(event=event, user=rider)
    Participation.objects.filter(pk=row.pk).update(joined_at=now - timedelta(days=1))
    return event


def _ride(rider, metres=10000.0):
    now = timezone.now()
    return Activity.objects.create(
        user=rider,
        tenant=rider.tenant,
        type="BIKE",
        start_time=now - timedelta(hours=1),
        end_time=now,
        distance=metres,
    )


def _decide(client, action, ride):
    url = f"/api/activities/admin/{action}/{ride.id}/"
    response = client.post(url, {"reason": "OTHER"}, format="json")
    assert response.status_code == 200, response.content


def _result(event, rider):
    row = Participation.objects.get(event=event, user=rider)
    return (row.total_km, row.score, row.activity_count)


def _city(redis, rider):
    return redis.zscore(f"leaderboard:city:{rider.tenant_id}", str(rider.id))


def test_approve_reject_approve_counts_the_ride_once(redis, client, rider, event, monkeypatch):
    heard = []
    monkeypatch.setattr(
        "core.plugin_registry.registry.fire", lambda hook, **kwargs: heard.append(hook) or []
    )
    ride = _ride(rider)

    _decide(client, "approve", ride)
    assert _result(event, rider) == (10.0, 10.0, 1)

    _decide(client, "reject", ride)
    assert _result(event, rider) == (0.0, 0.0, 0)
    assert _city(redis, rider) is None
    assert redis.get(f"leaderboard:credited:{ride.id}") is None

    _decide(client, "approve", ride)
    _decide(client, "approve", ride)
    assert _result(event, rider) == (10.0, 10.0, 1)
    assert _city(redis, rider) == 10.0
    assert heard == ["activity.verified"]


def test_second_reject_takes_nothing_more(redis, client, rider, event):
    kept, rejected = _ride(rider, 7000.0), _ride(rider, 3000.0)
    _decide(client, "approve", kept)
    _decide(client, "approve", rejected)

    _decide(client, "reject", rejected)
    _decide(client, "reject", rejected)

    assert _result(event, rider) == (7.0, 7.0, 1)
    assert _city(redis, rider) == 7.0


def test_reject_after_the_event_ended(redis, client, rider, event):
    ride = _ride(rider)
    _decide(client, "approve", ride)
    Event.objects.filter(pk=event.pk).update(
        status="COMPLETED", end_date=timezone.now() - timedelta(minutes=1)
    )

    _decide(client, "reject", ride)

    assert _result(event, rider) == (0.0, 0.0, 0)


def test_reject_leaves_events_the_ride_was_not_counted_in(redis, client, rider, event):
    ride = _ride(rider)
    _decide(client, "approve", ride)
    later = Event.objects.create(
        title="Later",
        slug="revoke-later",
        status="ACTIVE",
        start_date=event.start_date,
        end_date=event.end_date,
    )
    Participation.objects.create(event=later, user=rider, total_km=5.0, score=5.0, activity_count=1)

    _decide(client, "reject", ride)

    assert _result(later, rider) == (5.0, 5.0, 1)


def test_reject_takes_the_km_from_the_city_board_that_was_credited(redis, client, rider):
    ride = _ride(rider)
    _decide(client, "approve", ride)
    credited = f"leaderboard:city:{rider.tenant_id}"
    other = Tenant.objects.create(name="Other City", is_active=True)
    User.objects.filter(pk=rider.pk).update(tenant=other)

    _decide(client, "reject", ride)

    assert redis.zscore(credited, str(rider.id)) is None
    assert f"leaderboard:city:{other.id}" not in redis.boards


def test_reject_does_not_write_to_an_expired_city_board(redis, client, rider):
    ride = _ride(rider)
    _decide(client, "approve", ride)
    redis.boards.clear()

    _decide(client, "reject", ride)

    assert _city(redis, rider) is None


def test_ride_credited_before_the_record_was_kept(redis, client, rider):
    kept, ride = _ride(rider, 7000.0), _ride(rider, 3000.0)
    _decide(client, "approve", kept)
    _decide(client, "approve", ride)
    redis.values[f"leaderboard:credited:{ride.id}"] = "1"

    _decide(client, "reject", ride)

    assert _city(redis, rider) == 7.0


def test_decided_rides_leave_the_queue_and_anomalies(redis, client, rider):
    waiting, rejected = _ride(rider), _ride(rider, 3000.0)
    _decide(client, "reject", rejected)

    queue = client.get("/api/activities/admin/moderation/queue/").json()
    anomalies = client.get("/api/activities/telemetry/anomalies/").json()

    assert [row["activity_id"] for row in queue["results"]] == [waiting.id]
    assert queue["count"] == 1
    assert [row["activity_id"] for row in anomalies] == [waiting.id]


def _approved_before_the_record_was_kept(redis, client, ride):
    """As the server left it before #872: the credit key alone, with no record in it."""
    _decide(client, "approve", ride)
    redis.values[f"leaderboard:credited:{ride.id}"] = "1"
    del redis.values[f"leaderboard:hooked:{ride.id}"]


def test_legacy_reapprove_counts_event_once(redis, client, rider, event):
    ride = _ride(rider)
    _approved_before_the_record_was_kept(redis, client, ride)

    for _ in range(2):
        _decide(client, "reject", ride)
        assert _city(redis, rider) is None
        _decide(client, "approve", ride)

        assert _result(event, rider) == (10.0, 10.0, 1)
        assert _city(redis, rider) == 10.0


def test_legacy_reapprove_gives_no_second_voucher(redis, client, rider, monkeypatch):
    heard = []
    monkeypatch.setattr(
        "core.plugin_registry.registry.fire", lambda hook, **kwargs: heard.append(hook) or []
    )
    ride = _ride(rider)
    _approved_before_the_record_was_kept(redis, client, ride)

    _decide(client, "reject", ride)
    _decide(client, "approve", ride)

    assert heard == ["activity.verified"]


def test_rejection_is_audited_when_the_events_cannot_be_updated(
    redis, client, rider, event, monkeypatch
):
    ride = _ride(rider)
    _decide(client, "approve", ride)

    def _broken(*args, **kwargs):
        raise DatabaseError("down")

    with monkeypatch.context() as broken:
        broken.setattr("events.services.EventProgressService.revoke_activity", _broken)
        with pytest.raises(DatabaseError):
            _decide(client, "reject", ride)

    assert AuditLog.objects.filter(action="MODERATION_REJECT").count() == 1
    _decide(client, "reject", ride)
    assert _result(event, rider) == (0.0, 0.0, 0)
    assert _city(redis, rider) is None
