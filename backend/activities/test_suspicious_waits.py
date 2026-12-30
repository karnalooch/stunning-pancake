"""With automatic rejection off a suspicious ride waits for a moderator. All places are made up."""

import json
from types import SimpleNamespace
from unittest import skipUnless
from unittest.mock import patch

from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from activities.moderation_views import record_moderation_audit
from activities.tasks import generate_gpx_task
from activities.test_ride_overlap import REAL_GEOS, _Verification
from users.models import AuditLog, User

QUEUE_URL = "/api/activities/admin/moderation/queue/"

CALM_GATE = {"passed": True}
CALM_SPEEDS = {"is_suspicious": False, "reason": "", "anomaly_ratio": 0.0}
CAUGHT_BY = {
    "gate": ({"passed": False, "reason": "r", "details": {}}, False, CALM_SPEEDS),
    "ml": (CALM_GATE, True, CALM_SPEEDS),
    "speed": (CALM_GATE, False, {"is_suspicious": True, "reason": "r", "anomaly_ratio": 1.0}),
}


@skipUnless(REAL_GEOS, "needs real GEOS/PostGIS geometry")
@override_settings(SECURE_SSL_REDIRECT=False)
class SuspiciousRideWaitsTest(_Verification, TestCase):
    def setUp(self):
        self.set_up_world()
        redis = self.start_patches("core.redis_cluster.get_redis")[0]
        self.redis = redis
        self.store(json.dumps({"autoBan": False}))
        self.credit.return_value = True
        self.moderator = User.objects.create_user(
            username="moderator", password="x", role="TENANT_MODERATOR", tenant=self.tenant
        )
        self.client = APIClient()
        self.client.force_authenticate(self.moderator)

    def store(self, value=None, down=False):
        """The setting as both ways of reading it see it: GET, and the script on the primary."""
        client = self.redis.return_value
        for read in (client.get, client.eval):
            read.return_value = value
            read.side_effect = ConnectionError if down else None

    def queued(self):
        response = self.client.get(QUEUE_URL)
        self.assertEqual(response.status_code, 200)
        return {row["activity_id"]: row for row in response.json()["results"]}

    def assert_waits_and_can_be_decided(self, ride, action="approve"):
        ride.refresh_from_db()
        self.assertFalse(ride.is_verified)
        self.assertIsNone(ride.moderated_at)
        self.assertEqual(ride.rejection_reason, "")
        self.credit.assert_not_called()
        self.assertIn(ride.pk, self.queued())
        response = self.client.post(
            f"/api/activities/admin/{action}/{ride.pk}/", {"reason": "OTHER"}, format="json"
        )
        self.assertEqual(response.status_code, 200)
        row = AuditLog.objects.get(action=f"MODERATION_{action.upper()}")
        self.assertEqual(row.impersonator, self.moderator)
        self.assertEqual(row.impersonator_username_snapshot, "moderator")

    def process_with(self, gate, ml, speeds):
        ride = self.recorded_ride()
        with (
            patch("activities.signal_processing.fast_rejection_gate", return_value=gate),
            patch("activities.ml_anomaly.is_ml_anomaly", return_value=ml),
            patch("activities.signal_processing.analyze_anomalies", return_value=speeds),
        ):
            return ride, self.process(ride)

    def test_a_ride_no_detector_names_is_confirmed_as_before(self):
        _, result = self.process_with(CALM_GATE, False, CALM_SPEEDS)
        self.assertTrue(result["verified"])
        self.credit.assert_called_once()

    def test_a_suspicious_ride_is_neither_confirmed_nor_credited(self):
        for name, caught in CAUGHT_BY.items():
            with self.subTest(detector=name):
                ride, result = self.process_with(*caught)
                self.assertEqual(result, {"status": "done", "verified": False})
                self.assertFalse(ride.is_verified)
                self.assertIsNone(ride.moderated_at)
                self.assertEqual(ride.rejection_reason, "")
                self.assertLessEqual(ride.verification_score, 0.28)
                self.assertIn(f"held_{name}", ride.gpx_forensics_flags)
                self.assertEqual(self.queued()[ride.pk]["hold_reasons"], [f"held_{name}"])
                self.credit.assert_not_called()

    def test_the_reason_stays_after_a_decision(self):
        ride, _ = self.process_with(*CAUGHT_BY["speed"])
        self.assert_waits_and_can_be_decided(ride)
        with patch("activities.gpx_storage.store_gpx", return_value="stored"):
            generate_gpx_task(ride.pk)
        ride.refresh_from_db()
        self.assertIn("held_speed", ride.gpx_forensics_flags)

    def test_with_redis_down_the_ride_waits_for_a_decision(self):
        ride = self.recorded_ride()
        self.store(down=True)
        with self.assertRaises(Exception):  # noqa: B017
            self.process(ride)
        self.assert_waits_and_can_be_decided(ride, "reject")

    def test_with_the_router_down_the_ride_waits_for_a_decision(self):
        self.store()
        self.router.side_effect = None
        self.router.return_value = {"success": False, "classification": {"code": "down"}}
        ride = self.recorded_ride()
        self.assertEqual(self.process(ride), {"status": "done", "verified": False})
        self.assert_waits_and_can_be_decided(ride)

    def test_an_impersonated_decision_names_the_person_behind_it(self):
        ride = self.recorded_ride()
        auth = {"impersonated": True, "impersonator_id": self.owner.pk}
        request = SimpleNamespace(user=self.moderator, auth=auth, META={})
        record_moderation_audit(request, ride, "MODERATION_APPROVE")
        self.assertEqual(AuditLog.objects.get().impersonator, self.owner)
