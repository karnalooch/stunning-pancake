"""Which leaderboards each role may read: the own city, visible events and own clubs."""

from datetime import timedelta
from unittest.mock import patch

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from activities.leaderboards import LeaderboardService
from clubs.models import Club
from events.models import Event, Participation
from users.models import Tenant, User

pytestmark = pytest.mark.django_db

ROW = {"user_id": "1", "score_km": 5.0, "rank": 1}


@pytest.fixture(autouse=True)
def boards():
    """Every board has a row, so only the access rule can make it unavailable."""
    with (
        patch.object(LeaderboardService, "get_top_users", side_effect=lambda *a, **k: [dict(ROW)]),
        patch.object(LeaderboardService, "get_last_recalculated", return_value=None),
        patch.object(LeaderboardService, "get_user_rank", return_value=1),
        patch.object(LeaderboardService, "get_user_score", return_value=5.0),
    ):
        yield


@pytest.fixture
def world(db):
    """(scope, id) of every board: own, general and foreign."""
    own = Tenant.objects.create(name="Tenant A")
    foreign = Tenant.objects.create(name="Tenant B")
    founder = User.objects.create_user(username="founder", password="x")
    now = timezone.now()

    def event(name, tenant, status="ACTIVE"):
        return Event.objects.create(
            title=name,
            slug=name,
            status=status,
            event_type="ACCUMULATIVE",
            start_date=now - timedelta(days=1),
            end_date=now + timedelta(days=1),
            tenant_id=str(tenant.id) if tenant else None,
        ).id

    def club(name, tenant):
        return Club.objects.create(name=name, slug=name, owner=founder, tenant_id=str(tenant.id)).id

    return own, {
        "own city": ("city", own.id),
        "foreign city": ("city", foreign.id),
        "own event": ("event", event("own", own)),
        "own draft": ("event", event("own-draft", own, "DRAFT")),
        "general event": ("event", event("general", None)),
        "foreign event": ("event", event("foreign", foreign)),
        "own club": ("club", club("Own", own)),
        "foreign club": ("club", club("Foreign", foreign)),
    }


def client_for(role, tenant=None):
    user = User.objects.create_user(username=f"u-{role}", password="x", role=role, tenant=tenant)
    # Joined everywhere, so that only the role decides (participation: test_event_ranking.py).
    for event in Event.objects.all():
        Participation.objects.create(event=event, user=user)
    client = APIClient()
    client.force_authenticate(user=user)
    return client


def statuses(client, scope, entity):
    url = f"/api/activities/leaderboard/{entity}/"
    return {client.get(path, {"scope": scope}).status_code for path in (url, f"{url}me/")}


OWN = {"own city", "own event", "own club"}
ALL = OWN | {"own draft", "general event", "foreign city", "foreign event", "foreign club"}


@pytest.mark.parametrize(
    ("role", "has_tenant", "visible"),
    [
        ("ATHLETE", True, OWN | {"general event"}),
        ("SPONSOR", True, OWN | {"general event"}),
        ("TENANT_MODERATOR", True, OWN | {"own draft"}),
        ("TENANT_ADMIN", True, OWN | {"own draft", "general event"}),
        ("ATHLETE", False, {"general event"}),
        ("TENANT_ADMIN", False, {"general event"}),
        ("GLOBAL_OWNER", False, ALL),
    ],
)
def test_a_board_is_open_only_inside_the_scope_of_the_role(role, has_tenant, visible, world):
    own, entities = world
    client = client_for(role, own if has_tenant else None)
    for name, (scope, entity) in entities.items():
        assert statuses(client, scope, entity) == {200 if name in visible else 404}, name


def test_the_city_is_the_default_scope(world):
    own, entities = world
    client = client_for("ATHLETE", own)
    for name, status in (("own city", 200), ("foreign city", 404)):
        assert client.get(f"/api/activities/leaderboard/{entities[name][1]}/").status_code == status


@pytest.mark.parametrize("role", ["ATHLETE", "GLOBAL_OWNER"])
def test_only_a_plain_id_names_a_board(role, world):
    own, entities = world
    client = client_for(role, own if role == "ATHLETE" else None)
    event = entities["foreign event"][1]
    for scope, entity in (
        ("city", f"event:{event}"),
        ("event", "x"),
        ("club", "x"),
        ("city", "None"),
    ):
        assert statuses(client, scope, entity) == {404}, (scope, entity)
    assert statuses(client, "city:event", event) == {400}


def test_a_refused_board_is_neither_read_nor_recalculated(world):
    own, entities = world
    client = client_for("ATHLETE", own)
    with (
        patch.object(LeaderboardService, "reset") as reset,
        patch("activities.tasks.recalculate_city_leaderboard.delay") as recalculate,
    ):
        assert statuses(client, *entities["foreign city"]) == {404}
    reset.assert_not_called()
    recalculate.assert_not_called()
    LeaderboardService.get_top_users.assert_not_called()


def test_moderators_have_no_export(world):
    own, _entities = world
    client = client_for("TENANT_MODERATOR", own)
    for resource in ("users", "activities", "statistics"):
        assert client.get(f"/api/activities/export/{resource}/").status_code == 403, resource
