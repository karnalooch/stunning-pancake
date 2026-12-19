"""sync_path and finalization on two real PostgreSQL connections."""

import time
from datetime import timedelta
from threading import Thread
from unittest import skipUnless
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.contrib.gis.geos import LineString
from django.db import connection, transaction
from django.test import TransactionTestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from activities.models import Activity
from users.models import Tenant

User = get_user_model()

# Row locks need PostgreSQL and the stored route needs real GEOS (manage.py test).
REAL_POSTGIS = connection.vendor == "postgresql" and LineString.__module__.startswith("django.")

FINAL = [(21.02, 52.02), (21.03, 52.02), (21.04, 52.03)]
CLIENT = [(21.0, 52.0), (21.02, 52.02)]


@skipUnless(REAL_POSTGIS, "needs two real PostgreSQL connections")
@override_settings(SECURE_SSL_REDIRECT=False)
class RouteSyncRaceTest(TransactionTestCase):
    def setUp(self):
        tenant = Tenant.objects.create(name="Race org")
        self.user = User.objects.create_user(
            username="route-race", password="testpass123", tenant=tenant
        )
        self.activity = Activity.objects.create(
            user=self.user,
            tenant=tenant,
            type="BIKE",
            start_time=timezone.now() - timedelta(hours=1),
        )
        for target, options in (
            ("activities.tasks.process_activity_async.apply_async", {}),
            (
                "activities.durable_finalize.reconcile_activity_route",
                {"return_value": LineString(FINAL, srid=4326)},
            ),
        ):
            mock = patch(target, **options)
            mock.start()
            self.addCleanup(mock.stop)

    def _wait_for_blocked_backend(self):
        """Return once another backend waits for a lock held by this connection."""
        deadline = time.monotonic() + 20
        while time.monotonic() < deadline:
            with connection.cursor() as cursor:
                cursor.execute(
                    "SELECT count(*) FROM pg_locks WHERE NOT granted"
                    " AND pg_backend_pid() = ANY(pg_blocking_pids(pid))"
                )
                if cursor.fetchone()[0]:
                    return
            time.sleep(0.05)
        self.fail("the second connection never waited for the row lock")

    def _race(self, method, action, body, **first_write):
        """Hold the row with ``first_write`` uncommitted while a request arrives."""
        result = {}

        def request():
            try:
                client = APIClient()
                client.force_authenticate(User.objects.get(pk=self.user.pk))
                url = f"/api/activities/sessions/{self.activity.id}/{action}/"
                result["response"] = getattr(client, method)(url, body, format="json")
            except Exception as exc:  # surfaced in the main thread below
                result["error"] = exc
            finally:
                connection.close()

        worker = Thread(target=request, daemon=True)
        with transaction.atomic():
            row = Activity.objects.select_for_update().filter(pk=self.activity.pk)
            self.assertTrue(row.exists())
            list(row)
            Activity.objects.filter(pk=self.activity.pk).update(**first_write)
            worker.start()
            self._wait_for_blocked_backend()
            self.assertNotIn("response", result)
        worker.join(20)

        self.assertNotIn("error", result)
        self.activity.refresh_from_db()
        return result["response"]

    def test_route_waiting_for_finalization_does_not_replace_its_route(self):
        end_time = timezone.now()
        response = self._race(
            "patch",
            "sync_path",
            {"route_path": CLIENT},
            end_time=end_time,
            route_path=LineString(FINAL, srid=4326),
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["status"], "path unchanged")
        self.assertEqual(list(self.activity.route_path.coords), FINAL)
        self.assertEqual(self.activity.end_time, end_time)

    def test_finalization_waiting_for_a_route_still_stores_the_final_route(self):
        response = self._race(
            "post",
            "finalize-durable",
            {"distance": 1200},
            route_path=LineString(CLIENT, srid=4326),
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(list(self.activity.route_path.coords), FINAL)
        self.assertIsNotNone(self.activity.end_time)
