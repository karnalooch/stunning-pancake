"""Event actions that reach past one's own role or organisation."""

from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from events.models import Achievement, Event
from users.models import Tenant, User

pytestmark = pytest.mark.django_db

URL = "/api/events/"

OUTSIDERS = [
    ("ATHLETE", True),
    ("ATHLETE", False),
    ("SPONSOR", True),
    ("TENANT_MODERATOR", True),
    ("TENANT_ADMIN", True),
]


@pytest.fixture(autouse=True)
def plain_http(settings):
    settings.SECURE_SSL_REDIRECT = False


@pytest.fixture
def home():
    return Tenant.objects.create(name="Home")


@pytest.fixture
def away():
    return Tenant.objects.create(name="Away")


def event_of(tenant, name, status="ACTIVE", **fields):
    now = timezone.now()
    return Event.objects.create(
        title=name,
        slug=name,
        status=status,
        event_type="ACCUMULATIVE",
        tenant_id=str(tenant.id),
        start_date=now - timedelta(days=1),
        end_date=now + timedelta(days=1),
        **fields,
    )


def client_for(role, tenant=None, name="asker"):
    user = User.objects.create_user(username=name, password="x", role=role, tenant=tenant)
    client = APIClient()
    client.force_authenticate(user=user)
    return user, client


def payload(slug, **fields):
    now = timezone.now()
    return {
        "title": slug,
        "slug": slug,
        "event_type": "ACCUMULATIVE",
        "status": "DRAFT",
        "start_date": now,
        "end_date": now + timedelta(days=1),
        **fields,
    }


@pytest.mark.parametrize(("role", "has_tenant"), OUTSIDERS)
def test_a_foreign_event_answers_nothing(role, has_tenant, home, away):
    event = event_of(away, "foreign")
    _, client = client_for(role, home if has_tenant else None)

    for action in ("", "leaderboard/", "tenant-standing/", "ogc/boundary/"):
        assert client.get(f"{URL}{event.id}/{action}").status_code == 404, action


@pytest.mark.parametrize("role", ["ATHLETE", "SPONSOR"])
def test_a_rider_changes_no_event_even_of_their_own_organisation(role, home):
    event = event_of(home, "own")
    _, client = client_for(role, home)
    url = f"{URL}{event.id}/"

    for response in (
        client.post(URL, payload("new"), format="json"),
        client.put(url, payload("own"), format="json"),
        client.patch(url, {"title": "x"}, format="json"),
        client.delete(url),
    ):
        assert response.status_code == 403
    assert list(Event.objects.values_list("title", flat=True)) == ["own"]


def test_a_moderator_neither_creates_replaces_nor_deletes(home):
    draft = event_of(home, "own-draft", status="DRAFT")
    _, client = client_for("TENANT_MODERATOR", home)
    url = f"{URL}{draft.id}/"

    for response in (
        client.post(URL, payload("new"), format="json"),
        client.put(url, payload("own-draft"), format="json"),
        client.delete(url),
    ):
        assert response.status_code == 403
    assert Event.objects.count() == 1


def test_a_moderator_does_not_change_a_foreign_draft(home, away):
    draft = event_of(away, "foreign-draft", status="DRAFT")
    _, client = client_for("TENANT_MODERATOR", home)

    response = client.patch(f"{URL}{draft.id}/", {"status": "PUBLISHED"}, format="json")

    assert response.status_code == 404
    draft.refresh_from_db()
    assert draft.status == "DRAFT"


def test_an_admin_cannot_create_or_move_an_event_into_another_organisation(home, away):
    _, client = client_for("TENANT_ADMIN", home)

    created = client.post(URL, payload("new", tenant_id=str(away.id)), format="json")
    assert created.status_code == 201, created.data
    event = Event.objects.get(slug="new")
    assert event.tenant_id == str(home.id)

    moved = client.patch(f"{URL}{event.id}/", {"tenant_id": str(away.id)}, format="json")
    assert moved.status_code == 200, moved.data
    event.refresh_from_db()
    assert event.tenant_id == str(home.id)


@pytest.mark.parametrize("role", ["ATHLETE", "TENANT_ADMIN", "GLOBAL_OWNER"])
def test_achievements_are_only_the_own_ones(role, home):
    event = event_of(home, "own")
    other, _ = client_for("ATHLETE", home, name="other")
    awarded = Achievement.objects.create(
        user=other, event=event, achievement_type="PARTICIPATION", title="Theirs"
    )
    _, client = client_for(role, None if role == "GLOBAL_OWNER" else home)

    listing = client.get("/api/achievements/")

    assert listing.status_code == 200
    rows = listing.data["results"] if isinstance(listing.data, dict) else listing.data
    assert rows == []
    assert client.get(f"/api/achievements/{awarded.id}/").status_code == 404
