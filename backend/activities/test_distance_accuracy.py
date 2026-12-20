"""Distances around a zone are metres on the ground, at every latitude."""

import importlib.util
import sys
from datetime import timedelta
from pathlib import Path
from types import SimpleNamespace
from unittest import skipUnless
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.contrib.gis.geos import LineString, Point
from django.db import connection
from django.test import TestCase
from django.utils import timezone

from activities.models import Activity, PrivacyZone
from activities.services import PrivacyService
from activities.tasks import process_activity_async
from users.models import Tenant

User = get_user_model()

# run_pytest.py replaces GEOS with stubs; "manage.py test" runs this on PostGIS.
REAL_GEOS = LineString.__module__.startswith("django.")

RADIUS = 200
LATITUDES = (52.0, 65.0, -40.0)  # made-up places
BEARINGS = (0, 90, 180, 270)
TELEMETRY_PRIVACY = Path(__file__).resolve().parents[2] / "telemetry" / "privacy.py"


def load_telemetry_privacy():
    """The telemetry module itself, without the settings of that service."""
    spec = importlib.util.spec_from_file_location("telemetry_privacy", TELEMETRY_PRIVACY)
    module = importlib.util.module_from_spec(spec)
    config = SimpleNamespace(REDIS_URL="", ZONE_UPDATE_CHANNEL="")
    with patch.dict(sys.modules, {"config": config}):
        spec.loader.exec_module(module)
    return module


@skipUnless(REAL_GEOS, "needs real GEOS/PostGIS geometry")
class DistanceAccuracyTest(TestCase):
    def setUp(self):
        self.tenant = Tenant.objects.create(name="Distance org")
        self.user = self.make_user("distance")

    def make_user(self, name):
        return User.objects.create_user(username=name, password="testpass123", tenant=self.tenant)

    def at(self, centre, metres, bearing):
        """The place ``metres`` away on the ellipsoid, measured by PostGIS itself."""
        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT ST_X(p), ST_Y(p) FROM (SELECT ST_Project("
                "ST_SetSRID(ST_MakePoint(%s, %s), 4326)::geography, %s, radians(%s)"
                ")::geometry AS p) AS projected",
                [*centre, metres, bearing],
            )
            return cursor.fetchone()

    def add_zone(self, centre, user=None):
        return PrivacyZone.objects.create(
            user=user or self.user, center=Point(*centre, srid=4326), radius=RADIUS
        )

    def is_kept(self, centre, metres, bearing):
        place = self.at(centre, metres, bearing)
        route = LineString(
            [self.at(centre, 5000, 10), place, self.at(centre, 6000, 100)], srid=4326
        )
        return place in PrivacyService.mask_track(self.user, route).coords

    def test_radius_is_in_metres_on_the_ground(self):
        for latitude in LATITUDES:
            centre = (21.0, latitude)
            zone = self.add_zone(centre)
            for bearing in BEARINGS:
                for share, kept in (
                    (0.5, False),
                    (0.8, False),
                    (0.9, False),
                    (0.98, False),
                    (1.02, True),
                    (1.1, True),
                ):
                    with self.subTest(latitude=latitude, bearing=bearing, share=share):
                        self.assertIs(self.is_kept(centre, share * RADIUS, bearing), kept)
            zone.delete()

    @skipUnless(TELEMETRY_PRIVACY.exists(), "telemetry is not next to the backend")
    def test_telemetry_gives_the_same_answer(self):
        telemetry = load_telemetry_privacy()
        for latitude in LATITUDES:
            centre = (21.0, latitude)
            zone = self.add_zone(centre)
            telemetry.load_zones_from_rows(
                [{"user_id": 1, "lon": 21.0, "lat": latitude, "radius": RADIUS, "id": zone.pk}]
            )
            for bearing in range(0, 360, 30):
                for share in (0.9, 0.99, 0.995, 0.999, 1.001, 1.005, 1.01, 1.1):
                    lon, lat = self.at(centre, share * RADIUS, bearing)
                    with self.subTest(latitude=latitude, bearing=bearing, share=share):
                        self.assertIs(
                            self.is_kept(centre, share * RADIUS, bearing),
                            not telemetry.is_in_privacy_zone(1, lat, lon),
                        )
            zone.delete()

    def test_larger_radius_among_neighbours_is_in_metres_too(self):
        centre = (21.0, 52.0)
        self.add_zone(centre)
        for number in range(3):
            self.add_zone(self.at(centre, 450, 120 * number), self.make_user(f"near-{number}"))

        self.assertFalse(self.is_kept(centre, 1.45 * RADIUS, 90))
        self.assertTrue(self.is_kept(centre, 1.55 * RADIUS, 90))

    def test_neighbours_further_than_500_metres_do_not_count(self):
        centre = (21.0, 52.0)
        self.add_zone(centre)
        for number in range(3):
            self.add_zone(self.at(centre, 550, 120 * number), self.make_user(f"far-{number}"))

        self.assertTrue(self.is_kept(centre, 1.1 * RADIUS, 90))

    def test_processing_stores_no_route_when_nothing_is_left_of_it(self):
        centre = (21.0, 52.0)
        self.add_zone(centre)
        now = timezone.now()
        activity = Activity.objects.create(
            user=self.user,
            tenant=self.tenant,
            type="BIKE",
            start_time=now - timedelta(hours=1),
            end_time=now,
            route_path=LineString([self.at(centre, 160, b) for b in BEARINGS], srid=4326),
        )

        with patch("core.redis_cluster.get_redis") as redis:
            redis.return_value.get.return_value = None
            result = process_activity_async(activity.id)

        self.assertEqual(result["reason"], "masked_empty")
        activity.refresh_from_db()
        self.assertIsNone(activity.route_path)
