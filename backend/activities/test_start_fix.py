"""The phone and the server count a ride from the same position (#701). All places are made up.

The cases are those of ``mobile/__tests__/services/rideStartFix.test.ts``.
"""

from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import patch

from django.db import DatabaseError
from django.test import SimpleTestCase

from activities.gpx_export import TimedPoint
from activities.signal_processing import GpsPoint
from activities.start_fix import counted_from, start_fix_mismatch

START = datetime(2026, 12, 22, 18, 0, tzinfo=UTC)
M = 1 / 111_195  # one metre to the north, in degrees


def rows(*points):
    """Stored points of ``(seconds, metres to the north, accuracy)``."""
    return [
        TimedPoint(i + 1, START + timedelta(seconds=s), 21.0, 52.0 + north * M, None, accuracy)
        for i, (s, north, accuracy) in enumerate(points)
    ]


class CountedFromTests(SimpleTestCase):
    def assert_from(self, points, second):
        self.assertEqual(counted_from(rows(*points)), START + timedelta(seconds=second))

    def test_the_first_accurate_position(self):
        self.assert_from([(2, 0, 37), (50, 12, 5), (58, 22, 5)], 50)
        self.assert_from([(3, 0, 20), (11, 10, 5)], 3)

    def test_the_first_position_when_none_comes_in_time(self):
        self.assert_from([(2, 0, 30), (62, 70, 30), (70, 80, 30), (78, 90, 5)], 2)
        self.assert_from([(2, 0, 30), (10, 10, 30)], 2)
        self.assert_from([(2, 0, None), (63, 10, 5)], 2)

    def test_exactly_60_seconds_is_in_time(self):
        self.assert_from([(2, 0, 30), (62, 70, 20)], 62)

    def test_no_points(self):
        self.assertIsNone(counted_from([]))


class MismatchTests(SimpleTestCase):
    # 100 m between the rough first position and the next one, then 300 m of the ride.
    POINTS = [(0, 0, 37), (30, 100, 5), (60, 250, 5), (90, 400, 5)]

    def mismatch(self, claimed_m, **load):
        stored = rows(*self.POINTS)
        recorded = [GpsPoint(p.lat, p.lon, timestamp=p.time.timestamp()) for p in stored]
        load.setdefault("return_value", stored)
        with patch("activities.start_fix.load_timed_points", **load):
            return start_fix_mismatch(SimpleNamespace(pk=1, distance=claimed_m), recorded)

    def test_an_older_and_a_newer_phone_both_agree(self):
        self.assertIsNone(self.mismatch(400))
        self.assertIsNone(self.mismatch(300))

    def test_a_distance_that_agrees_with_neither_is_still_told(self):
        self.assertIsNotNone(self.mismatch(600))
        self.assertIsNotNone(self.mismatch(100))

    def test_without_the_stored_points_the_whole_way_decides(self):
        self.assertIsNotNone(self.mismatch(300, side_effect=DatabaseError("gone")))
