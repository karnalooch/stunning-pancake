"""sync_path against a finished ride: the stored route no longer changes (#475)."""

from datetime import timedelta
from unittest import skipUnless
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.contrib.gis.geos import LineString, Point
from django.db import connection
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from activities.models import Activity, PrivacyZone
from activities.views import ActivityViewSet
from users.models import Tenant

User = get_user_model()

# run_pytest.py replaces GEOS with stubs that cannot round-trip a route; the
# PostGIS suite (manage.py test) runs the geometry cases for real.
REAL_GEOS = LineString.__module__.startswith("django.")

HOME = (21.0, 52.0)
PUBLIC = [(21.02, 52.02), (21.03, 52.02), (21.04, 52.03)]


class _RideTestCase(TestCase):
    def setUp(self):
        tenant = Tenant.objects.create(name="Route sync org")
        self.user = User.objects.create_user(
            username="late-route", password="testpass123", tenant=tenant
        )
        self.activity = Activity.objects.create(
            user=self.user,
            tenant=tenant,
            type="BIKE",
            start_time=timezone.now() - timedelta(hours=1),
        )
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        # Post-finish scoring is a separate worker and not part of this contract.
        worker = patch("activities.tasks.process_activity_async.apply_async")
        worker.start()
        self.addCleanup(worker.stop)

    def sync(self, coords, path_hash=None):
        body = {"route_path": [list(c) for c in coords]}
        if path_hash:
            body["path_hash"] = path_hash
        return self.client.patch(
            f"/api/activities/sessions/{self.activity.id}/sync_path/", body, format="json"
        )

    def finish(self, **body):
        return self.client.post(
            f"/api/activities/sessions/{self.activity.id}/finalize-durable/",
            {"distance": 1200, **body},
            format="json",
        )

    def stored_coords(self):
        self.activity.refresh_from_db()
        route = self.activity.route_path
        return None if route is None else [tuple(c) for c in route.coords]


@override_settings(SECURE_SSL_REDIRECT=False)
class SyncPathFinishedRideTest(_RideTestCase):
    def test_finished_ride_without_public_route_stays_without_route(self):
        self.activity.end_time = timezone.now()
        self.activity.save()

        # Every retry is a final success, also with a new or repeated hash.
        for path_hash in ("h1", "h1", "h2", None):
            response = self.sync([HOME, PUBLIC[0]], path_hash)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.data["status"], "path unchanged")

        self.assertIsNone(self.stored_coords())

    def test_ride_finished_after_it_was_loaded_is_not_changed(self):
        stale = Activity.objects.get(pk=self.activity.pk)
        Activity.objects.filter(pk=self.activity.pk).update(end_time=timezone.now())

        with patch.object(ActivityViewSet, "get_object", return_value=stale):
            response = self.sync([HOME, PUBLIC[0]])

        self.assertEqual(response.status_code, 200)
        self.assertIsNone(self.stored_coords())


@skipUnless(REAL_GEOS, "needs real GEOS/PostGIS geometry")
@override_settings(SECURE_SSL_REDIRECT=False)
class SyncPathDurableFinishTest(_RideTestCase):
    """The whole STOP sequence against durable telemetry rows and receipts."""

    def setUp(self):
        super().setUp()
        PrivacyZone.objects.create(user=self.user, center=Point(*HOME, srid=4326), radius=200)
        # Telemetry owns these tables (telemetry/schema.py); the columns read by
        # finalization are enough here and the test transaction drops them.
        with connection.cursor() as cursor:
            cursor.execute(
                "CREATE TABLE IF NOT EXISTS gps_points (time timestamptz, activity_id bigint,"
                " user_id bigint, lat float8, lon float8, seq bigint)"
            )
            cursor.execute(
                "CREATE TABLE IF NOT EXISTS telemetry_ingest_receipts (activity_id bigint,"
                " client_batch_id text, user_id bigint, point_count int, dropped_privacy int,"
                " max_seq bigint, payload_fingerprint text)"
            )

    def deliver(self, coords, dropped=0):
        """One acknowledged batch; ingest has already dropped private points."""
        total = len(coords) + dropped
        with connection.cursor() as cursor:
            for seq, (lon, lat) in enumerate(coords, start=dropped + 1):
                cursor.execute(
                    "INSERT INTO gps_points (time, activity_id, user_id, lat, lon, seq)"
                    " VALUES (now(), %s, %s, %s, %s, %s)",
                    [self.activity.id, self.user.id, lat, lon, seq],
                )
            cursor.execute(
                "INSERT INTO telemetry_ingest_receipts (activity_id, client_batch_id, user_id,"
                " point_count, dropped_privacy, max_seq, payload_fingerprint)"
                " VALUES (%s, 'b1', %s, %s, %s, %s, 'fp')",
                [self.activity.id, self.user.id, total, dropped, total],
            )

    def test_route_sent_before_finish_is_stored_and_survives(self):
        self.assertEqual(self.sync(PUBLIC).data["status"], "path updated")
        self.assertEqual(self.stored_coords(), PUBLIC)

        self.deliver(PUBLIC)
        self.assertEqual(self.finish().status_code, 200)
        self.assertEqual(self.stored_coords(), PUBLIC)

    def test_late_route_keeps_the_finished_route_and_finish_stays_idempotent(self):
        self.deliver(PUBLIC, dropped=1)
        first = self.finish()
        self.assertEqual(first.status_code, 200)
        end_time = first.data["end_time"]

        for path_hash in ("late", "late", "late-2"):
            response = self.sync([HOME, *PUBLIC], path_hash)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(self.stored_coords(), PUBLIC)

        again = self.finish()
        self.assertEqual(again.status_code, 200)
        self.assertEqual(again.data["end_time"], end_time)
        self.assertEqual(self.stored_coords(), PUBLIC)

    def test_rejected_finish_leaves_the_ride_open_for_a_later_route(self):
        self.assertEqual(self.finish().status_code, 409)

        self.assertEqual(self.sync(PUBLIC).data["status"], "path updated")
        self.deliver(PUBLIC)
        self.assertEqual(self.finish().status_code, 200)
        self.assertEqual(self.stored_coords(), PUBLIC)
