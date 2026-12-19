"""Session PUT/PATCH contract: ride results are not client-editable."""

from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from activities.models import Activity
from users.models import Tenant

User = get_user_model()


@override_settings(SECURE_SSL_REDIRECT=False)
class ActivityUpdateContractTest(TestCase):
    def setUp(self):
        tenant = Tenant.objects.create(name="Update contract org")
        self.user = User.objects.create_user(
            username="update-contract", password="testpass123", tenant=tenant
        )
        self.activity = Activity.objects.create(
            user=self.user,
            tenant=tenant,
            type="BIKE",
            start_time=timezone.now() - timedelta(hours=1),
            distance=1200,
        )
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.url = f"/api/activities/sessions/{self.activity.id}/"
        worker = patch("activities.tasks.process_activity_async.apply_async")
        worker.start()
        self.addCleanup(worker.stop)
        self.results = {
            "end_time": timezone.now().isoformat(),
            "distance": 99999,
            "route_path": "SRID=4326;LINESTRING (21 52, 21.1 52.1)",
        }

    def assert_results_unchanged(self):
        self.activity.refresh_from_db()
        self.assertIsNone(self.activity.end_time)
        self.assertIsNone(self.activity.route_path)
        self.assertEqual(self.activity.distance, 1200)

    def test_patch_keeps_ride_results(self):
        for field, value in self.results.items():
            with self.subTest(field=field):
                response = self.client.patch(self.url, {field: value}, format="json")
                self.assertEqual(response.status_code, 200)
                self.assert_results_unchanged()

    def test_put_keeps_ride_results_and_updates_the_rest(self):
        body = {"type": "RUN", "start_time": self.activity.start_time.isoformat(), **self.results}
        response = self.client.put(self.url, body, format="json")
        self.assertEqual(response.status_code, 200)
        self.assert_results_unchanged()
        self.assertEqual(self.activity.type, "RUN")
