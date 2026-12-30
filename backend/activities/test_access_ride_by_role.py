"""Another person's ride, export job and privacy zone, asked for by each role."""

from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from activities.models import Activity, PrivacyZone
from users.export_models import UserDataExport
from users.models import Tenant, User

pytestmark = pytest.mark.django_db

SESSIONS = "/api/activities/sessions/"

# (role, organisation of the person asking: the rider's, another one, or none)
OTHERS = [
    ("ATHLETE", "home"),
    ("ATHLETE", "away"),
    ("SPONSOR", "home"),
    ("TENANT_MODERATOR", "home"),
    ("TENANT_MODERATOR", "away"),
    ("TENANT_MODERATOR", None),
    ("TENANT_ADMIN", "home"),
    ("TENANT_ADMIN", "away"),
    ("TENANT_ADMIN", None),
    ("GLOBAL_OWNER", None),
]


@pytest.fixture(autouse=True)
def plain_http(settings):
    settings.SECURE_SSL_REDIRECT = False


@pytest.fixture
def tenants():
    return {
        "home": Tenant.objects.create(name="Home"),
        "away": Tenant.objects.create(name="Away"),
        None: None,
    }


def account(name, tenants, role="ATHLETE", side="home"):
    return User.objects.create_user(
        username=name,
        email=f"{name}@example.invalid",
        password="x",
        role=role,
        tenant=tenants[side],
    )


def client_of(user):
    client = APIClient()
    client.force_authenticate(user)
    return client


def ride_of(user, **fields):
    return Activity.objects.create(
        user=user, tenant=user.tenant, type="BIKE", start_time=timezone.now(), **fields
    )


def rows_of(response):
    assert response.status_code == 200, response.data
    data = response.data
    return data["results"] if isinstance(data, dict) else data


def state(ride):
    ride.refresh_from_db()
    return (ride.user_id, ride.tenant_id, ride.type, ride.end_time, ride.distance)


@pytest.mark.parametrize(("role", "side"), OTHERS)
def test_the_session_api_is_for_the_rider_alone(role, side, tenants):
    """Operators read rides elsewhere; this API writes, so it opens for nobody else."""
    ride = ride_of(account("rider", tenants))
    client = client_of(account("other", tenants, role, side))
    url = f"{SESSIONS}{ride.pk}/"
    before = state(ride)

    assert ride.pk not in {row["id"] for row in rows_of(client.get(SESSIONS))}
    for response in (
        client.get(url),
        client.patch(url, {"type": "RUN"}, format="json"),
        client.put(url, {"type": "RUN", "start_time": timezone.now()}, format="json"),
        client.patch(f"{url}sync_path/", {"route_path": [[21, 52], [21.1, 52]]}, format="json"),
        client.post(f"{url}telemetry-token/"),
        client.get(f"{url}share_data/"),
        client.post(f"{url}finalize-durable/", {"no_points": True}, format="json"),
    ):
        assert response.status_code == 404, response.request["PATH_INFO"]
    assert client.delete(url).status_code == 405
    assert state(ride) == before


@pytest.mark.parametrize(
    ("role", "side", "detail"),
    [
        ("SPONSOR", "home", 404),
        ("SPONSOR", None, 404),
        ("TENANT_MODERATOR", "home", 200),
        ("TENANT_MODERATOR", "away", 404),
    ],
)
def test_who_opens_the_detail_and_the_gpx_of_a_ride(role, side, detail, tenants):
    ride = ride_of(account("rider", tenants))
    client = client_of(account("other", tenants, role, side))

    assert client.get(f"{SESSIONS}{ride.pk}/detail/").status_code == detail
    gpx = client.get(f"{SESSIONS}{ride.pk}/gpx/")
    assert gpx.status_code == 404  # the ride has no route
    # An open ride that may be read says so; a foreign one does not say it exists.
    assert (getattr(gpx, "data", {}).get("code") == "no_route") is (detail == 200)


@pytest.mark.parametrize("path", ["/api/activities/admin/all/", "/api/activities/admin/tenant/"])
@pytest.mark.parametrize(
    ("role", "side", "seen"),
    [
        ("ATHLETE", "home", 403),
        ("SPONSOR", "home", 403),
        ("TENANT_MODERATOR", "home", {"home"}),
        ("TENANT_ADMIN", "away", {"away"}),
        ("TENANT_MODERATOR", None, set()),
        ("TENANT_ADMIN", None, set()),
        ("GLOBAL_OWNER", None, {"home", "away"}),
    ],
)
def test_the_operator_lists_stay_inside_the_organisation(path, role, side, seen, tenants):
    rides = {
        name: ride_of(account(f"rider-{name}", tenants, side=name)).pk for name in ("home", "away")
    }
    response = client_of(account("other", tenants, role, side)).get(path)

    if seen == 403:
        assert response.status_code == 403
    else:
        assert {row["id"] for row in rows_of(response)} == {rides[name] for name in seen}


@pytest.mark.parametrize(
    ("role", "side", "seen"),
    [
        ("ATHLETE", "home", 403),
        ("SPONSOR", "home", 403),
        ("TENANT_MODERATOR", "home", 403),
        ("TENANT_ADMIN", "home", {"home"}),
        ("TENANT_ADMIN", "away", {"away"}),
        ("TENANT_ADMIN", None, set()),
        ("GLOBAL_OWNER", None, {"home", "away"}),
    ],
)
def test_the_export_of_rides_and_accounts_holds_one_organisation(role, side, seen, tenants):
    riders = {name: account(f"rider-{name}", tenants, side=name) for name in ("home", "away")}
    rides = {name: ride_of(user).pk for name, user in riders.items()}
    client = client_of(account("other", tenants, role, side))

    activities = client.get("/api/activities/export/activities/")
    users = client.get("/api/activities/export/users/")

    if seen == 403:
        assert (activities.status_code, users.status_code) == (403, 403)
        return
    assert {row["id"] for row in activities.data["data"]} == {rides[name] for name in seen}
    exported = {row["username"] for row in users.data["data"]}
    assert exported & {"rider-home", "rider-away"} == {f"rider-{name}" for name in seen}


@pytest.mark.parametrize(("role", "side"), OTHERS)
def test_a_data_export_job_is_only_of_its_person(role, side, tenants):
    """The archive holds the whole history, so no role may take another one's."""
    job = UserDataExport.objects.create(
        user=account("rider", tenants),
        job_id="ridersjob01",
        status=UserDataExport.STATUS_READY,
        storage_uri="local:never-read.zip",
        expires_at=timezone.now() + timedelta(hours=1),
    )
    client = client_of(account("other", tenants, role, side))

    assert client.get("/api/users/me/export/").data == []
    assert client.get(f"/api/users/me/export/{job.job_id}/download/").status_code == 404


@pytest.mark.parametrize(("role", "side"), OTHERS)
def test_a_privacy_zone_is_hidden_from_every_role(role, side, tenants):
    zone = PrivacyZone.objects.create(
        user=account("rider", tenants), center="POINT(21.0 52.2)", radius=100.0, label="Home"
    )
    client = client_of(account("other", tenants, role, side))
    url = f"/api/activities/privacy-zones/{zone.pk}/"

    assert client.get(url).status_code == 404
    assert client.patch(url, {"properties": {"label": "x"}}, format="json").status_code == 404
    assert client.delete(url).status_code == 404
    assert PrivacyZone.objects.get(pk=zone.pk).label == "Home"
