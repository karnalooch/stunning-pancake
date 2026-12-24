"""What the addresses of an event refuse (#713)."""

from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from events.models import Event, Participation
from users.models import Tenant, User

pytestmark = pytest.mark.django_db

HUB = "/api/events/city-hub/"


@pytest.fixture
def home(db):
    return Tenant.objects.create(name="Tenant A")


@pytest.fixture
def away(db):
    return Tenant.objects.create(name="Tenant B")


@pytest.fixture
def event(home):
    now = timezone.now()
    return Event.objects.create(
        title="Ride",
        slug="ride",
        status="ACTIVE",
        start_date=now - timedelta(days=1),
        end_date=now + timedelta(days=1),
        tenant_id=str(home.id),
    )


def client_of(name, tenant):
    client = APIClient()
    client.force_authenticate(user=User.objects.create_user(username=name, tenant=tenant))
    return client


def addresses(event):
    one = f"/api/events/{event.id}/"
    return [
        ("get", HUB),
        ("get", one),
        ("get", f"{one}leaderboard/"),
        ("post", f"{one}join/"),
        ("post", f"{one}leave/"),
    ]


def test_nothing_without_a_login(event):
    for method, url in addresses(event):
        assert getattr(APIClient(), method)(url).status_code == 401, url


def test_another_organisation_does_not_find_the_event(event, away):
    client = client_of("foreign", away)

    for method, url in addresses(event)[1:]:
        assert getattr(client, method)(url).status_code == 404, url
    assert client.get(HUB).data["active_event"] is None
    assert not Participation.objects.exists()


def test_an_ordinary_account_does_not_change_events(event, home):
    client = client_of("rider", home)
    one = f"/api/events/{event.id}/"

    for method, url in (("patch", one), ("put", one), ("delete", one), ("post", "/api/events/")):
        res = getattr(client, method)(url, {"title": "Mine"}, format="json")
        assert res.status_code == 403, (method, url)
    assert list(Event.objects.values_list("title", flat=True)) == ["Ride"]


def test_who_has_not_joined_gets_no_ranking(event, home):
    other = User.objects.create_user(username="other", tenant=home)
    Participation.objects.create(event=event, user=other)
    client = client_of("rider", home)

    assert client.get(f"/api/events/{event.id}/leaderboard/").status_code == 403
    hub = client.get(HUB).data
    assert (hub["participating"], hub["leaderboard"], hub["my_rank"]["rank"]) == (False, [], None)
