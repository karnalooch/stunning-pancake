"""No device or platform connector is served: Garmin (#954) and Strava (#702) are off.

Rows already stored (connections, imported rides) stay in the database and nothing reads them.
"""

import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from users.models import Tenant

User = get_user_model()

REMOVED_ROUTES = [
    "/api/activities/wearables/garmin/auth/",
    "/api/activities/wearables/garmin/callback/?code=abc&state=def",
    "/api/activities/wearables/sync/",
    "/api/activities/wearables/strava/auth/",
    "/api/activities/wearables/strava/callback/?code=abc&state=def",
]


@pytest.fixture
def user(db):
    tenant = Tenant.objects.create(name="Wearable City", is_active=True)
    return User.objects.create_user(
        username="wearer",
        email="wear@test.com",
        password="pass",
        role="ATHLETE",
        tenant=tenant,
    )


@pytest.mark.django_db
@pytest.mark.parametrize("method", ["get", "post"])
@pytest.mark.parametrize("path", REMOVED_ROUTES)
def test_connector_routes_do_not_exist(user, path, method):
    client = APIClient()
    client.force_authenticate(user)
    assert getattr(client, method)(path).status_code == 404
