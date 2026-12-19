"""Aggregation threshold of the activity heatmap."""

import math
from types import SimpleNamespace
from unittest import skipUnless
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.contrib.gis.geos import LineString
from django.test import SimpleTestCase, TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from activities import heatmap, scale_config
from activities.models import Activity
from users.models import Tenant

User = get_user_model()

BBOX = (20.9, 51.9, 21.1, 52.1)
SPOT = (21.0005, 52.0005)
OTHER_SPOT = (21.05, 52.05)

# run_pytest.py replaces GEOS with stubs; the PostGIS suite runs these for real.
REAL_GEOS = LineString.__module__.startswith("django.")


class _Rides(list):
    """The few queryset methods the builder uses, over in-memory rides."""

    def filter(self, **_kwargs):
        return self

    def iterator(self, chunk_size=None):
        return iter(self)

    def __getitem__(self, item):
        return _Rides(super().__getitem__(item))


def _payload(tracks, bbox=BBOX):
    rides = _Rides(
        SimpleNamespace(user_id=user_id, route_path=SimpleNamespace(coords=tuple(coords)))
        for user_id, coords in tracks
    )
    with (
        patch.object(heatmap, "_scoped_heatmap_activities", return_value=rides),
        patch("django.contrib.gis.geos.Polygon"),
    ):
        return heatmap._build_heatmap_features(*bbox, "", 12, "org")


def _people(count, spot=SPOT, first=1):
    return [(user_id, [spot]) for user_id in range(first, first + count)]


class HeatmapThresholdTest(SimpleTestCase):
    def test_cell_with_four_people_is_left_out(self):
        payload = _payload(_people(4))
        self.assertEqual(payload["features"], [])
        self.assertEqual(payload["meta"], _payload([])["meta"])

    def test_cell_with_five_people_is_returned(self):
        payload = _payload(_people(5))
        self.assertEqual([f["properties"]["weight"] for f in payload["features"]], [1.0])
        self.assertEqual(payload["meta"]["totalCells"], 1)

    def test_many_points_and_rides_of_one_person_count_once(self):
        tracks = [(1, [SPOT] * 500) for _ in range(20)]
        self.assertEqual(_payload(tracks)["features"], [])
        self.assertEqual(_payload(tracks + _people(3, first=2))["features"], [])
        self.assertEqual(len(_payload(tracks + _people(4, first=2))["features"]), 1)

    def test_weight_comes_from_ranges_of_the_returned_cells(self):
        def cells(busy, quiet):
            tracks = _people(busy) + _people(quiet, OTHER_SPOT) + _people(4, (21.08, 51.95))
            properties = [f["properties"] for f in _payload(tracks)["features"]]
            return [(p["people"], p["weight"]) for p in properties]

        self.assertEqual(cells(10, 5), [("10-19", 1.0), ("5-9", 0.5)])
        self.assertEqual(cells(19, 9), cells(10, 5))
        self.assertEqual(cells(9, 5), [("5-9", 1.0), ("5-9", 1.0)])
        self.assertEqual(cells(250, 5), [("100+", 1.0), ("5-9", 0.2)])

    def test_no_exact_numbers_are_returned(self):
        payload = _payload(_people(7))
        self.assertEqual(
            set(payload["features"][0]["properties"]), {"weight", "people", "activityType"}
        )
        self.assertFalse({"maxCount", "sampled"} & set(payload["meta"]))
        self.assertEqual(payload, _payload(_people(9)))

    def test_cells_do_not_depend_on_the_viewport(self):
        tracks = _people(5)
        (cell,) = _payload(tracks)["features"]
        ring = cell["geometry"]["coordinates"][0]
        (west, south), (east, north) = ring[0], ring[2]
        middle = ((west + east) / 2, (south + north) / 2)
        for bbox in (
            (west - 1, south - 1, *middle),
            (*middle, east + 1, north + 1),
            (*middle, middle[0] + 1e-6, middle[1] + 1e-6),
        ):
            with self.subTest(bbox=bbox):
                self.assertEqual(_payload(tracks, bbox)["features"], [cell])

    def test_cell_side_is_at_least_200_metres(self):
        for lat in (-52.0005, 0.0, 49.0, 54.8):
            with self.subTest(lat=lat):
                bbox = (20.0, lat - 0.1, 22.0, lat + 0.1)
                (cell,) = _payload(_people(5, (21.0, lat)), bbox)["features"]
                ring = cell["geometry"]["coordinates"][0]
                (west, south), (east, north) = ring[0], ring[2]
                self.assertTrue(west <= 21.0 <= east and south <= lat <= north)
                self.assertGreaterEqual((north - south) * 111_000, 199)
                narrow = math.cos(math.radians(max(abs(south), abs(north))))
                self.assertGreaterEqual((east - west) * 111_000 * narrow, 199)


class HeatmapThresholdConfigTest(SimpleTestCase):
    def test_settings_can_only_be_raised(self):
        for name, floor in (("SCALE_HEATMAP_MIN_USERS", 5), ("SCALE_HEATMAP_MIN_CELL_M", 200)):
            for raw in (None, "", " ", "abc", "4.5", "-1", "0", "1", str(floor - 1), str(floor)):
                with self.subTest(name=name, raw=raw):
                    env = {} if raw is None else {name: raw}
                    with patch.dict("os.environ", env):
                        if raw is None:
                            scale_config.os.environ.pop(name, None)
                        self.assertEqual(scale_config._int_at_least(name, floor), floor)
            with patch.dict("os.environ", {name: str(floor * 2)}):
                self.assertEqual(scale_config._int_at_least(name, floor), floor * 2)
        self.assertGreaterEqual(scale_config.HEATMAP_MIN_USERS, 5)
        self.assertGreaterEqual(scale_config.HEATMAP_MIN_CELL_M, 200)

    def test_raised_threshold_is_applied_and_changes_the_cache_key(self):
        key = heatmap._cache_key("1,2,3,4", "", 12, "org")
        with patch.object(scale_config, "HEATMAP_MIN_USERS", 8):
            self.assertEqual(_payload(_people(7))["features"], [])
            self.assertEqual(len(_payload(_people(8))["features"]), 1)
            self.assertNotEqual(heatmap._cache_key("1,2,3,4", "", 12, "org"), key)


@override_settings(SECURE_SSL_REDIRECT=False)
class HeatmapRefreshTest(TestCase):
    def test_only_the_platform_owner_can_bypass_the_cache(self):
        org = Tenant.objects.create(name="Org A", has_heatmap_analytics=True)
        fresh = {"type": "FeatureCollection", "features": [], "meta": {}}
        for role, tenant, from_cache in (
            ("GLOBAL_OWNER", None, False),
            ("TENANT_ADMIN", org, True),
            ("TENANT_MODERATOR", org, True),
            ("ATHLETE", org, True),
        ):
            user = User.objects.create_user(
                username=role, password="testpass123", role=role, tenant=tenant
            )
            client = APIClient()
            client.force_authenticate(user)
            with (
                self.subTest(role=role),
                patch.object(heatmap, "_get_cached", return_value=dict(fresh)),
                patch.object(heatmap, "_set_cached"),
                patch.object(heatmap, "_build_heatmap_features", return_value=dict(fresh)),
            ):
                url = "/api/activities/heatmap/?bbox=20.9,51.9,21.1,52.1&refresh=1"
                self.assertIs(client.get(url).json()["meta"]["cached"], from_cache)


@skipUnless(REAL_GEOS, "needs real GEOS/PostGIS geometry")
@override_settings(SECURE_SSL_REDIRECT=False)
class HeatmapThresholdApiTest(TestCase):
    def setUp(self):
        self.org = Tenant.objects.create(name="Org A", has_heatmap_analytics=True)
        self.owner = User.objects.create_user(
            username="owner", password="testpass123", role="GLOBAL_OWNER"
        )
        self.client = APIClient()
        cache = patch.object(heatmap, "_get_cached", return_value=None)
        cache.start()
        self.addCleanup(cache.stop)

    def _ride(self, number, kind="BIKE"):
        rider = User.objects.create_user(
            username=f"rider-{number}", password="testpass123", tenant=self.org
        )
        Activity.objects.create(
            user=rider,
            tenant=self.org,
            type=kind,
            start_time=timezone.now(),
            is_verified=True,
            route_path=LineString([SPOT, SPOT], srid=4326),
        )
        return rider

    def _features(self, user, zoom=12, bbox=BBOX, kind=""):
        self.client.force_authenticate(user)
        response = self.client.get(
            "/api/activities/heatmap/",
            {"bbox": ",".join(map(str, bbox)), "zoom": zoom, "type": kind},
        )
        self.assertEqual(response.status_code, 200)
        return response.json()["features"]

    def test_threshold_applies_to_every_role_and_zoom(self):
        rider = [self._ride(i) for i in range(4)][0]
        for user in (rider, self.owner):
            for zoom in (12, 18):
                self.assertEqual(self._features(user, zoom), [])
        self._ride(4)
        for user in (rider, self.owner):
            self.assertEqual(len(self._features(user, 12)), 1)
            self.assertEqual(self._features(user, 12), self._features(user, 18))

    def test_threshold_applies_to_each_type_filter(self):
        for number, kind in enumerate(("BIKE", "BIKE", "BIKE", "BIKE", "RUN")):
            self._ride(number, kind)
        self.assertEqual(len(self._features(self.owner)), 1)
        self.assertEqual(self._features(self.owner, kind="BIKE"), [])
        self.assertEqual(self._features(self.owner, kind="RUN"), [])
        self._ride(5, "BIKE")
        self.assertEqual(len(self._features(self.owner, kind="BIKE")), 1)

    def test_cell_cut_by_the_viewport_edge_is_counted_whole(self):
        for number in range(5):
            self._ride(number)
        (cell,) = self._features(self.owner)
        west, south = cell["geometry"]["coordinates"][0][0]
        corner = (west - 0.01, south - 0.01, west + 0.0001, south + 0.0001)
        self.assertEqual(self._features(self.owner, bbox=corner), [cell])
