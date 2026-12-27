"""With automatic rejection off a suspicious ride waits for a moderator. All places are made up."""

import json
from unittest import skipUnless
from unittest.mock import patch

from django.test import TestCase

from activities.test_ride_overlap import REAL_GEOS, _Verification

CALM_GATE = {"passed": True}
CALM_SPEEDS = {"is_suspicious": False, "reason": "", "anomaly_ratio": 0.0}
CAUGHT_BY = {
    "gate": ({"passed": False, "reason": "r", "details": {}}, False, CALM_SPEEDS),
    "ml": (CALM_GATE, True, CALM_SPEEDS),
    "speeds": (CALM_GATE, False, {"is_suspicious": True, "reason": "r", "anomaly_ratio": 1.0}),
}


@skipUnless(REAL_GEOS, "needs real GEOS/PostGIS geometry")
class SuspiciousRideWaitsTest(_Verification, TestCase):
    def setUp(self):
        self.set_up_world()
        redis = self.start_patches("core.redis_cluster.get_redis")[0]
        redis.return_value.get.return_value = json.dumps({"autoBan": False})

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
                self.credit.assert_not_called()
