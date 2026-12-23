"""The ranking of an event (#613) and the event the hub shows (#614)."""

from datetime import timedelta
from unittest.mock import patch

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from clubs.models import Club
from events.models import Event, Participation
from users.models import Tenant, User

pytestmark = pytest.mark.django_db

HUB = "/api/events/city-hub/"


def board(event_id):
    return f"/api/activities/leaderboard/{event_id}/"


@pytest.fixture(autouse=True)
def recalculate():
    with patch("activities.tasks.recalculate_city_leaderboard.delay") as delay:
        yield delay


@pytest.fixture
def home(db):
    return Tenant.objects.create(name="Tenant A")


@pytest.fixture
def away(db):
    return Tenant.objects.create(name="Tenant B")


@pytest.fixture
def event(home, away):
    now = timezone.now()
    return Event.objects.create(
        title="Duel",
        slug="duel",
        status="ACTIVE",
        event_type="INTER_TENANT",
        start_date=now - timedelta(days=1),
        end_date=now + timedelta(days=1),
        tenant_id=str(home.id),
        opponent_tenant_id=str(away.id),
    )


def rider(name, tenant, role="ATHLETE"):
    user = User.objects.create_user(username=name, password="x", tenant=tenant, role=role)
    client = APIClient()
    client.force_authenticate(user=user)
    return user, client


def join(event, user, km):
    Participation.objects.create(event=event, user=user).update_score(km)


def names_and_km(rows):
    return [(row["username"], row["score_km"]) for row in rows]


def test_a_stored_result_is_in_both_rankings(event, home, recalculate):
    first, _ = rider("first", home)
    me, client = rider("me", home)
    join(event, first, 12.0)
    join(event, me, 5.0)
    expected = [("first", 12.0), ("me", 5.0)]

    hub = client.get(HUB).data
    assert names_and_km(hub["leaderboard"]) == expected
    assert [row["is_me"] for row in hub["leaderboard"]] == [False, True]
    assert (hub["my_rank"]["rank"], hub["my_rank"]["score_km"]) == (2, 5.0)

    res = client.get(board(event.id), {"scope": "event"})
    assert res.status_code == 200
    assert names_and_km(res.data["leaderboard"]) == expected
    mine = client.get(f"{board(event.id)}me/", {"scope": "event"}).data
    assert (mine["rank"], mine["score_km"]) == (2, 5.0)
    recalculate.assert_not_called()


def test_the_ranking_is_refused_to_somebody_who_has_not_joined(event, home, recalculate):
    other, _ = rider("other", home)
    join(event, other, 12.0)
    _, client = rider("watcher", home)

    hub = client.get(HUB).data
    assert hub["active_event"]["id"] == event.id
    assert hub["leaderboard"] == []
    assert hub["city_wars"] is None
    assert hub["my_rank"]["rank"] is None
    for url in (board(event.id), f"{board(event.id)}me/"):
        assert client.get(url, {"scope": "event"}).status_code == 403
    for path in ("leaderboard", "tenant-standing"):
        assert client.get(f"/api/events/{event.id}/{path}/").status_code == 403
    recalculate.assert_not_called()


def test_whoever_is_removed_from_the_event_leaves_the_ranking_at_once(event, home):
    other, _ = rider("other", home)
    me, client = rider("me", home)
    join(event, other, 12.0)
    join(event, me, 5.0)
    assert len(client.get(HUB).data["leaderboard"]) == 2

    Participation.objects.filter(user=other).delete()

    assert names_and_km(client.get(HUB).data["leaderboard"]) == [("me", 5.0)]


def test_an_empty_club_board_does_not_recalculate_a_city(home, recalculate):
    me, client = rider("me", home)
    club = Club.objects.create(name="Own", slug="own", owner=me, tenant_id=str(home.id))

    res = client.get(board(club.id), {"scope": "club"})

    assert (res.status_code, res.data["leaderboard"]) == (200, [])
    recalculate.assert_not_called()


@pytest.mark.parametrize(
    ("side", "role", "shown"),
    [
        ("home", "ATHLETE", True),
        ("home", "TENANT_ADMIN", True),
        ("away", "ATHLETE", False),
        ("away", "TENANT_MODERATOR", False),
        ("away", "TENANT_ADMIN", True),
    ],
)
def test_the_hub_shows_only_an_event_that_opens(side, role, shown, event, home, away):
    _, client = rider("me", {"home": home, "away": away}[side], role)

    active = client.get(HUB).data["active_event"]

    assert (active is not None) is shown
    assert client.get(f"/api/events/{event.id}/").status_code == (200 if shown else 404)


def test_without_an_active_event_the_hub_names_nobody(home):
    other, _ = rider("other", home)
    _, client = rider("me", home)
    board_rows = [{"user_id": str(other.id), "score_km": 12.0, "rank": 1}]

    with patch("activities.leaderboards.LeaderboardService.get_top_users", return_value=board_rows):
        hub = client.get(HUB).data

    assert hub["active_event"] is None
    assert hub["leaderboard"] == []
