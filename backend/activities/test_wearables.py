"""
P1 Tests — GarminService, and Strava switched off
===========================================
RC v0.2: OAuth token exchange, activity sync, status, token refresh.
"""

from datetime import timedelta
from unittest.mock import patch
from urllib.parse import urlparse

import pytest
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APIClient

from activities import wearables
from activities.models import Activity, WearableIntegration
from activities.wearables import GarminService
from users.models import Tenant

User = get_user_model()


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


@pytest.fixture
def strava_integration(db, user):
    return WearableIntegration.objects.create(
        user=user,
        service="STRAVA",
        access_token="access_123",
        refresh_token="refresh_456",
        expires_at=timezone.now() + timedelta(hours=6),
        external_id="strava_athlete_42",
        is_active=True,
    )


@pytest.fixture
def garmin_integration(db, user):
    return WearableIntegration.objects.create(
        user=user,
        service="GARMIN",
        access_token="garmin_access_789",
        refresh_token="garmin_refresh_012",
        expires_at=timezone.now() + timedelta(hours=6),
        is_active=True,
    )


# ---------------------------------------------------------------------------
# Strava is switched off
# ---------------------------------------------------------------------------


@pytest.mark.django_db
class TestStravaIsOff:
    """No way to connect or import, even with the old settings in the environment."""

    @pytest.fixture(autouse=True)
    def _old_settings(self, monkeypatch):
        monkeypatch.setenv("STRAVA_CLIENT_ID", "client_123")
        monkeypatch.setenv("STRAVA_CLIENT_SECRET", "secret_123")
        monkeypatch.setenv("STRAVA_REDIRECT_URI", "https://example.test/callback/")

    @pytest.mark.parametrize(
        "path",
        [
            "/api/activities/wearables/strava/auth/",
            "/api/activities/wearables/strava/callback/?code=abc&state=def",
        ],
    )
    def test_oauth_routes_do_not_exist(self, user, path):
        client = APIClient()
        client.force_authenticate(user)
        assert client.get(path).status_code == 404

    def test_no_strava_client_in_the_code(self):
        assert not hasattr(wearables, "StravaService")

    def test_sync_leaves_a_stored_connection_alone(self, user, strava_integration):
        """An expired token is neither refreshed nor used, and it is not deleted."""
        strava_integration.expires_at = timezone.now() - timedelta(hours=1)
        strava_integration.save()
        before = WearableIntegration.objects.values().get(pk=strava_integration.pk)
        client = APIClient()
        client.force_authenticate(user)

        with patch("requests.get") as mock_get, patch("requests.post") as mock_post:
            response = client.post("/api/activities/wearables/sync/")

        assert response.status_code == 200
        assert response.json()["results"] == {}
        mock_get.assert_not_called()
        mock_post.assert_not_called()
        assert WearableIntegration.objects.values().get(pk=strava_integration.pk) == before
        assert not Activity.objects.filter(user=user).exists()

    def test_status_does_not_offer_strava(self, user, strava_integration):
        client = APIClient()
        client.force_authenticate(user)
        assert set(client.get("/api/activities/wearables/sync/").json()) == {"garmin"}


# ---------------------------------------------------------------------------
# GarminService
# ---------------------------------------------------------------------------


@pytest.mark.django_db
class TestGarminService:
    def test_get_auth_url(self):
        with (
            patch("activities.wearables.GARMIN_CLIENT_ID", "garmin_client_456"),
            patch("activities.wearables._store_oauth_state", return_value="mock_nonce_xyz"),
        ):
            url = GarminService.get_auth_url(user_id=7)
            assert urlparse(url).hostname == "connect.garmin.com"
            assert "client_id=garmin_client_456" in url
            assert "state=mock_nonce_xyz" in url

    def test_exchange_code_mock_fallback(self, user):
        with patch("activities.wearables.GARMIN_CLIENT_ID", "mock"):
            with patch("activities.wearables.GARMIN_CLIENT_SECRET", "mock"):
                integration = GarminService.exchange_code(user, "code")
                assert integration is not None
                assert integration.decrypted_access_token == "mock_garmin_token"
                assert integration.is_active is True

    def test_get_status_connected(self, user, garmin_integration):
        status = GarminService.get_status(user)
        assert status["connected"] is True

    def test_get_status_not_connected(self, user):
        status = GarminService.get_status(user)
        assert status["connected"] is False

    def test_sync_activities_no_api_key_returns_zero(self, garmin_integration):
        with patch("activities.wearables.GARMIN_CLIENT_ID", "mock"):
            count = GarminService.sync_activities(garmin_integration)
            assert count == 0  # mock mode, no actual API call

    def test_sync_activities_maps_types_correctly(self, user, garmin_integration):
        with (
            patch.object(GarminService, "refresh_token", return_value="valid"),
            patch("activities.wearables._finalize_imported_activity"),
        ):
            with patch("requests.get") as mock_get:
                mock_get.return_value.status_code = 200
                mock_get.return_value.json.return_value = [
                    {
                        "activityId": 2001,
                        "activityType": {"typeKey": "running"},
                        "startTimeInSeconds": 1714000000,
                        "distance": 5000,
                        "duration": 1800,
                    },
                    {
                        "activityId": 2002,
                        "activityType": {"typeKey": "road_biking"},
                        "startTimeInSeconds": 1714002000,
                        "distance": 15000,
                        "duration": 2700,
                    },
                ]
                # We need GARMIN_CLIENT_ID to be set for the real API to be called
                with patch("activities.wearables.GARMIN_CLIENT_ID", "real_client"):
                    with patch("activities.wearables.GARMIN_CLIENT_SECRET", "real_secret"):
                        count = GarminService.sync_activities(garmin_integration)
                        assert count == 2
                        assert Activity.objects.filter(user=user, type="RUN").exists()
                        assert Activity.objects.filter(user=user, type="BIKE").exists()

    def test_map_activity_type(self):
        assert GarminService._map_activity_type("running") == "RUN"
        assert GarminService._map_activity_type("road_biking") == "BIKE"
        assert GarminService._map_activity_type("walking") == "WALK"
        assert GarminService._map_activity_type("trail_running") == "RUN"
        assert GarminService._map_activity_type("unknown_sport") is None
