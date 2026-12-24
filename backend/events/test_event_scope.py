"""Which events each role may see, open, join and read the leaderboard of."""

from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from events.models import Event, Participation
from users.models import Tenant, User

pytestmark = pytest.mark.django_db

URL = "/api/events/"


@pytest.fixture
def tenant(db):
    return Tenant.objects.create(name="Tenant A")


@pytest.fixture
def events(tenant):
    """own / general / as opponent / foreign, each active and as a draft."""
    other = str(Tenant.objects.create(name="Tenant B").id)
    third = str(Tenant.objects.create(name="Tenant C").id)
    now = timezone.now()
    scopes = {
        "own": {"tenant_id": str(tenant.id)},
        "general": {},
        "opponent": {"tenant_id": other, "opponent_tenant_id": str(tenant.id)},
        "foreign": {"tenant_id": other, "opponent_tenant_id": third},
    }
    return {
        f"{name}-{status}".lower(): Event.objects.create(
            title=f"{name}-{status}".lower(),
            slug=f"{name}-{status}".lower(),
            status=status,
            event_type="INTER_TENANT" if "opponent_tenant_id" in scope else "ACCUMULATIVE",
            start_date=now - timedelta(days=1),
            end_date=now + timedelta(days=1),
            **scope,
        )
        for name, scope in scopes.items()
        for status in ("ACTIVE", "DRAFT")
    }


def client_for(role, tenant=None):
    user = User.objects.create_user(username=f"u-{role}", password="x", role=role, tenant=tenant)
    client = APIClient()
    client.force_authenticate(user=user)
    return client


def titles(client):
    res = client.get(URL)
    assert res.status_code == 200
    rows = res.data.get("results", res.data) if isinstance(res.data, dict) else res.data
    return {row["title"] for row in rows}


OWN_AND_GENERAL = {"own-active", "general-active"}
OPERATOR_OWN = {"own-active", "own-draft"}


@pytest.mark.parametrize(
    ("role", "has_tenant", "expected"),
    [
        ("ATHLETE", False, {"general-active"}),
        ("SPONSOR", False, {"general-active"}),
        ("TENANT_MODERATOR", False, {"general-active"}),
        ("TENANT_ADMIN", False, {"general-active"}),
        ("ATHLETE", True, OWN_AND_GENERAL),
        ("SPONSOR", True, OWN_AND_GENERAL),
        ("TENANT_MODERATOR", True, OPERATOR_OWN),
        ("TENANT_ADMIN", True, OPERATOR_OWN | {"general-active", "opponent-active"}),
    ],
)
def test_the_list_details_joining_and_leaderboard_have_one_scope(
    role, has_tenant, expected, tenant, events
):
    client = client_for(role, tenant if has_tenant else None)
    assert titles(client) == expected
    for title, event in events.items():
        visible = title in expected
        assert (client.get(f"{URL}{event.id}/").status_code == 200) is visible, title
        # Not joined yet: a visible event refuses its ranking, the others do not exist.
        ranking = client.get(f"{URL}{event.id}/leaderboard/").status_code
        assert ranking == (403 if visible else 404), title
        joined = client.post(f"{URL}{event.id}/join/")
        wanted = 404 if not visible else 400 if event.status == "DRAFT" else 201
        assert joined.status_code == wanted, title
        assert Participation.objects.filter(event=event).exists() is (wanted == 201), title


def test_global_owner_sees_everything(events):
    assert titles(client_for("GLOBAL_OWNER")) == set(events)


def test_tenant_admin_does_not_change_events_of_others(tenant, events):
    client = client_for("TENANT_ADMIN", tenant)
    for name in ("general-active", "opponent-active"):
        url = f"{URL}{events[name].id}/"
        assert client.patch(url, {"title": "x"}, format="json").status_code == 403
        assert client.delete(url).status_code == 403
    assert Event.objects.filter(title__in=events).count() == len(events)


@pytest.mark.parametrize("name", ["own-draft", "own-active"])
def test_tenant_admin_changes_and_deletes_an_own_event(name, tenant, events):
    client = client_for("TENANT_ADMIN", tenant)
    url = f"{URL}{events[name].id}/"
    assert client.patch(url, {"title": "Changed"}, format="json").status_code == 200
    events[name].refresh_from_db()
    assert (events[name].title, events[name].tenant_id) == ("Changed", str(tenant.id))
    assert client.delete(url).status_code == 204
    assert not Event.objects.filter(pk=events[name].pk).exists()


def test_tenant_moderator_publishes_an_own_draft_only(tenant, events):
    client = client_for("TENANT_MODERATOR", tenant)
    changes = {"own-draft": 200, "own-active": 403, "general-active": 404}
    for name, status in changes.items():
        res = client.patch(f"{URL}{events[name].id}/", {"status": "PUBLISHED"}, format="json")
        assert res.status_code == status, name


def test_admin_without_a_tenant_does_not_manage_general_events(events):
    client = client_for("TENANT_ADMIN")
    event = events["general-active"]
    url = f"{URL}{event.id}/"
    assert client.patch(url, {"title": "x"}, format="json").status_code == 403
    assert client.delete(url).status_code == 403
    now = timezone.now()
    new = {
        "title": "New",
        "slug": "new",
        "event_type": "ACCUMULATIVE",
        "start_date": now.isoformat(),
        "end_date": (now + timedelta(days=1)).isoformat(),
    }
    assert client.post(URL, new, format="json").status_code == 403
    assert set(Event.objects.values_list("title", flat=True)) == set(events)


def test_global_owner_manages_general_events(events):
    client = client_for("GLOBAL_OWNER")
    url = f"{URL}{events['general-active'].id}/"
    assert client.patch(url, {"title": "Changed"}, format="json").status_code == 200
    assert client.delete(url).status_code == 204
