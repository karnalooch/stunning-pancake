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
        assert (client.get(f"{URL}{event.id}/leaderboard/").status_code == 200) is visible, title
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
