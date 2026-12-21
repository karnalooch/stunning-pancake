"""A privacy zone is visible and editable only by the rider who owns it."""

from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from activities.models import PrivacyZone
from activities.serializers import PrivacyZoneSerializer

User = get_user_model()

BASE = "/api/activities/privacy-zones/"


def _feature(label="Mine", radius=150.0, **extra):
    return {
        "type": "Feature",
        "geometry": {"type": "Point", "coordinates": [21.0, 52.2]},
        "properties": {"label": label, "radius": radius, **extra},
    }


@override_settings(SECURE_SSL_REDIRECT=False)
class PrivacyZoneIsolationTest(TestCase):
    def setUp(self):
        self.owner = User.objects.create_user(username="zone-owner", password="testpass123")
        self.other = User.objects.create_user(username="zone-other", password="testpass123")
        self.zone = PrivacyZone.objects.create(
            user=self.owner, center="POINT(21.0 52.2)", radius=100.0, label="Home"
        )
        self.url = f"{BASE}{self.zone.id}/"
        self.client = APIClient()

    def _assert_zone_untouched(self):
        self.zone.refresh_from_db()
        self.assertEqual(
            (self.zone.user_id, self.zone.label, self.zone.radius), (self.owner.id, "Home", 100.0)
        )

    def test_anonymous_has_no_access(self):
        calls = (
            self.client.get(BASE),
            self.client.get(self.url),
            self.client.post(BASE, _feature(), format="json"),
            self.client.put(self.url, _feature(), format="json"),
            self.client.patch(self.url, {"properties": {"label": "x"}}, format="json"),
            self.client.delete(self.url),
        )
        for response in calls:
            self.assertIn(response.status_code, (401, 403))
        self._assert_zone_untouched()
        self.assertEqual(PrivacyZone.objects.count(), 1)

    def test_other_user_does_not_see_the_zone(self):
        self.client.force_authenticate(self.other)
        listing = self.client.get(BASE)
        self.assertEqual(listing.status_code, 200)
        self.assertNotIn(str(self.zone.id), listing.content.decode())
        self.assertEqual(PrivacyZone.objects.filter(user=self.other).count(), 0)
        self.assertEqual(self.client.get(self.url).status_code, 404)

    def test_other_user_cannot_change_or_delete_the_zone(self):
        self.client.force_authenticate(self.other)
        self.assertEqual(
            self.client.put(self.url, _feature("Hacked"), format="json").status_code, 404
        )
        patch = self.client.patch(self.url, {"properties": {"label": "Hacked"}}, format="json")
        self.assertEqual(patch.status_code, 404)
        self.assertEqual(self.client.delete(self.url).status_code, 404)
        self._assert_zone_untouched()

    def test_owner_still_has_access(self):
        self.client.force_authenticate(self.owner)
        self.assertEqual(self.client.get(self.url).status_code, 200)
        self.assertIn(str(self.zone.id), self.client.get(BASE).content.decode())

    def test_create_ignores_a_foreign_owner(self):
        # CI has no GEOS, so a GeoJSON point cannot be parsed there. The point is
        # replaced; what is checked is who ends up owning the saved zone.
        def create(_serializer, validated_data):
            fields = {k: v for k, v in validated_data.items() if k != "center"}
            return PrivacyZone.objects.create(center="POINT(21.0 52.2)", **fields)

        self.client.force_authenticate(self.other)
        for payload in (
            _feature(user=self.owner.id),
            {**_feature(), "user": self.owner.id},
            {**_feature(), "id": self.zone.id},
        ):
            with (
                patch.object(PrivacyZoneSerializer, "create", create),
                patch.object(PrivacyZoneSerializer, "data", {}),
            ):
                response = self.client.post(BASE, payload, format="json")
            self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(PrivacyZone.objects.filter(user=self.other).count(), 3)
        self.assertEqual(PrivacyZone.objects.filter(user=self.owner).count(), 1)
        self._assert_zone_untouched()
