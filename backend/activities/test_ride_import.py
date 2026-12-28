"""A ride from a FIT or GPX file (#962). Every file and place here is made up."""

import hashlib
import json
import re
import time
import zipfile
from datetime import timedelta
from io import BytesIO
from math import cos, radians, sin
from tempfile import TemporaryDirectory
from threading import Event, Thread
from types import SimpleNamespace
from unittest import skipUnless
from unittest.mock import patch

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.gis.geos import LineString, Point
from django.core.cache import caches
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.files.uploadhandler import TemporaryFileUploadHandler
from django.db import connection
from django.test import TestCase, TransactionTestCase, override_settings
from django.utils import timezone
from rest_framework.parsers import MultiPartParser
from rest_framework.test import APIClient

from activities import ride_import
from activities.admin_stats import (
    _recent_unverified_by_tenant,
    _recent_unverified_for_tenant,
    _recent_unverified_platform,
    build_dashboard_stats,
)
from activities.heatmap import HEATMAP_GLOBAL_SCOPE, _scoped_heatmap_activities
from activities.leaderboard_credit import credit_verified_activity
from activities.leaderboards import LeaderboardService
from activities.models import Activity, PrivacyZone, RideImport
from activities.moderation_views import apply_moderation_approve
from activities.ride_file import MAX_FILE_BYTES
from activities.ride_overlap import overlapping_ride
from activities.services import AntiCheatEngine, PrivacyService
from activities.signal_processing import haversine_m
from activities.tasks import (
    generate_gpx_task,
    process_activity_async,
    recalculate_city_leaderboard,
    reverify_activities_batch,
)
from activities.test_ride_file import fit, gpx, ride_points
from activities.test_ride_overlap import moderator_request, ride_of
from core.throttling import RideImportRateThrottle
from rewards.models import PointsLedger
from users.data_lifecycle import purge_expired_import_points
from users.departments import Department
from users.export_models import UserDataExport
from users.export_tasks import export_user_data_task
from users.models import Tenant
from users.tasks import enforce_data_retention
from users.token_revocation import preview_token

User = get_user_model()

# The stored route needs real GEOS (manage.py test in CI).
REAL_GEOS = LineString.__module__.startswith("django.")
URL = "/api/activities/imports/"


def _fresh_points(**kwargs):
    # The server keeps milliseconds.
    yesterday = timezone.now().replace(microsecond=0) - timedelta(days=1)
    kwargs.setdefault("start", yesterday)
    return ride_points(**kwargs)


@skipUnless(REAL_GEOS, "needs GEOS")
@override_settings(RIDE_FILE_IMPORT_ENABLED=True, SECURE_SSL_REDIRECT=False)
class _ImportTest(TestCase):
    def setUp(self):
        for name in ("limits", "limits_fallback"):
            caches[name].clear()
        self.tenant = Tenant.objects.create(name="Import org", is_active=True)
        self.user = User.objects.create_user(username="importer", password="x", tenant=self.tenant)
        self.owner = User.objects.create_user(
            username="import_owner", password="x", role="GLOBAL_OWNER"
        )
        self.client = self.client_of(self.user)
        self.queue = self.patch("activities.tasks.process_activity_async.apply_async")

    def patch(self, target, **kwargs):
        mocked = patch(target, **kwargs).start()
        self.addCleanup(patch.stopall)
        return mocked

    @staticmethod
    def client_of(user):
        client = APIClient()
        client.force_authenticate(user)
        return client

    def send(self, data=None, *, client=None, **fields):
        data = gpx(_fresh_points()) if data is None else data
        body = {"file": SimpleUploadedFile("morning.gpx", data), **fields}
        return (client or self.client).post(URL, body, format="multipart")

    def imported(self, data=None, **fields):
        response = self.send(data, **fields)
        self.assertEqual(response.status_code, 201, response.data)
        return Activity.objects.get(pk=response.data["id"])

    def assert_refused(self, response, code, status=400):
        self.assertEqual((response.status_code, response.data), (status, {"code": code}))


class ImportTest(_ImportTest):
    def test_a_file_becomes_a_ride_of_the_history(self):
        points = _fresh_points()
        data = gpx(points)
        ride = self.imported(data)

        self.assertEqual((ride.user, ride.tenant, ride.type), (self.user, self.tenant, "BIKE"))
        self.assertEqual(ride.external_source, "FILE")
        self.assertIsNone(ride.external_id)
        self.assertIsNone(ride.client_request_id)
        self.assertEqual((ride.start_time, ride.end_time), (points[0][0], points[-1][0]))
        self.assertEqual((ride.recorded_from, ride.recorded_to), (points[0][0], points[-1][0]))
        self.assertEqual(ride.duration, timedelta(seconds=290))
        self.assertAlmostEqual(ride.distance, 29 * 55.6, delta=30)
        self.assertEqual(ride.route_path.num_coords, 30)
        self.assertFalse(ride.is_verified)
        record = ride.file_import
        self.assertEqual((record.user, record.file_format), (self.user, "gpx"))
        self.assertEqual(record.file_sha256, hashlib.sha256(data).hexdigest())
        self.assertEqual(len(record.points), 30)
        self.queue.assert_not_called()

    def test_a_fit_file_too_and_the_asked_sport_wins(self):
        ride = self.imported(fit(_fresh_points()), type="run")
        self.assertEqual((ride.type, ride.file_import.file_format), ("RUN", "fit"))

    def test_the_same_recording_is_one_ride(self):
        points = _fresh_points()
        first = self.send(gpx(points))
        again = self.send(gpx(points))
        saved_anew = self.send(gpx(points, sport="ride", inside="<ele>5</ele>"))  # other bytes
        statuses = [first.status_code, again.status_code, saved_anew.status_code]
        self.assertEqual(statuses, [201, 200, 200])
        self.assertEqual({again.data["id"], saved_anew.data["id"]}, {first.data["id"]})
        self.assertEqual(Activity.objects.count(), 1)
        self.assertEqual(RideImport.objects.count(), 1)

    def test_another_rider_may_import_the_same_recording(self):
        other = User.objects.create_user(username="other", password="x", tenant=self.tenant)
        data = gpx(_fresh_points())
        self.imported(data)
        self.assertEqual(self.send(data, client=self.client_of(other)).status_code, 201)

    def test_a_refused_file_leaves_nothing(self):
        for data, code in (
            (b"hello", "unknown_format"),
            (gpx(_fresh_points(), head="<!DOCTYPE gpx>"), "xml_forbidden"),
            (gpx([(None, 10.0, 20.0)] * 3), "no_timed_track"),
            (gpx(_fresh_points(), sport=None), "sport_unknown"),
            (gpx(_fresh_points(), sport="swimming"), "unsupported_sport"),
            (gpx(_fresh_points(lon=200.0)), "bad_coordinates"),
        ):
            with self.subTest(code=code):
                self.assert_refused(self.send(data), code)
        self.assert_refused(self.send(type="SWIM"), "unsupported_sport")
        self.assert_refused(self.client.post(URL, {}, format="multipart"), "file_missing")
        with patch.object(ride_import, "MAX_DISTANCE_M", 1000):
            self.assert_refused(self.send(), "too_far")
        self.assertFalse(Activity.objects.exists())

    def test_a_rider_of_no_city_imports_nothing(self):
        alone = User.objects.create_user(username="alone", password="x")
        self.assert_refused(self.send(client=self.client_of(alone)), "tenant_context_required")
        self.assertFalse(Activity.objects.exists())

    def test_the_file_is_never_written_to_disk(self):
        large = gpx(_fresh_points()) + b" " * (3 * 1024 * 1024)
        self.assertGreater(len(large), settings.FILE_UPLOAD_MAX_MEMORY_SIZE)
        with patch.object(TemporaryFileUploadHandler, "new_file") as disk:
            self.imported(large)
        disk.assert_not_called()

    def test_a_file_over_the_limit_is_refused(self):
        with (
            patch("activities.import_views.MAX_FILE_BYTES", 1000),
            patch("activities.import_views.MAX_BODY_BYTES", 10**9),
        ):
            self.assert_refused(self.send(), "file_too_large")
        with patch("activities.import_views.MAX_BODY_BYTES", 1000):
            self.assert_refused(self.send(), "file_too_large")
        self.assertFalse(Activity.objects.exists())

    def test_an_unexpected_error_says_and_logs_only_its_kind(self):
        with (
            patch("activities.import_views.import_ride", side_effect=KeyError("10.00000,20.00000")),
            self.assertLogs("activities.import_views", "ERROR") as logs,
        ):
            self.assert_refused(self.send(), "import_failed", 503)
        self.assertEqual(
            logs.output, ["ERROR:activities.import_views:ride_import.failed error_type=KeyError"]
        )
        self.assertIsNone(logs.records[0].exc_info)

    def test_one_import_at_a_time(self):
        if connection.vendor == "postgresql":
            other = connection.copy()
            self.addCleanup(other.close)
            with other.cursor() as cursor:
                cursor.execute("SELECT pg_advisory_lock(hashtext(%s))", [ride_import._LOCK_NAME])
        else:
            ride_import._process_lock.acquire()
            self.addCleanup(ride_import._process_lock.release)
        response = self.send()
        self.assert_refused(response, "import_busy", 429)
        self.assertEqual(response["Retry-After"], "5")
        self.assertFalse(Activity.objects.exists())

    def test_the_place_is_given_back(self):
        self.send(b"hello")  # refused
        self.imported()

    def test_attempts_are_limited(self):
        with patch.object(RideImportRateThrottle, "rate", "2/day", create=True):
            self.assert_refused(self.send(b"hello"), "unknown_format")
            self.imported()
            with patch.object(MultiPartParser, "parse") as read:
                self.assertEqual(self.send().status_code, 429)
            read.assert_not_called()

    def test_somebody_signed_out_imports_nothing(self):
        self.assertEqual(self.send(client=APIClient()).status_code, 401)

    def test_switched_off_the_body_is_not_read(self):
        with (
            override_settings(RIDE_FILE_IMPORT_ENABLED=False),
            patch.object(MultiPartParser, "parse") as read,
        ):
            self.assertEqual(self.send().status_code, 404)
            self.assertEqual(self.send(client=APIClient()).status_code, 404)
        read.assert_not_called()
        self.assertFalse(Activity.objects.exists())

    def test_it_is_off_unless_the_server_says_otherwise(self):
        from pathlib import Path

        text = Path(settings.BASE_DIR, "core", "settings.py").read_text(encoding="utf-8")
        self.assertIn('os.getenv("RIDE_FILE_IMPORT_ENABLED", "false")', text)


class LargestFileTest(_ImportTest):
    def test_a_hundred_thousand_points_go_through(self):
        start = timezone.now().replace(microsecond=0) - timedelta(days=2)
        points = [
            (start + timedelta(seconds=i), round(10 + i * 0.00005, 5), 20.0)  # 20 km/h
            for i in range(100_000)
        ]
        data = gpx(points)
        began = time.monotonic()
        ride = self.imported(data)
        # Read from the log of CI; a clock of a runner is no thing to assert on.
        print(
            f"ride_import: {len(points)} points, {len(data) / 2**20:.1f} MiB, "
            f"{time.monotonic() - began:.1f} s"
        )
        self.assertEqual(len(ride.file_import.points), 100_000)


class PrivacyAndAgeTest(_ImportTest):
    def zone(self, lat, lon, radius):
        PrivacyZone.objects.create(user=self.user, center=Point(lon, lat, srid=4326), radius=radius)

    def test_points_in_a_zone_are_left_out_and_none_are_drawn(self):
        points = _fresh_points()
        self.zone(points[0][1], points[0][2], 300)  # the first six points, 55 m apart
        ride = self.imported(gpx(points))
        record = ride.file_import
        self.assertEqual(ride.route_path.num_coords, 24)
        self.assertEqual(len(record.points), 24)
        kept = {(lat, lon) for _, lat, lon in record.points}
        self.assertEqual(kept, {(round(lat, 7), lon) for _, lat, lon in points[6:]})
        # The ride and its digest still speak of the whole recording.
        self.assertEqual(ride.start_time, points[0][0])
        self.assertAlmostEqual(ride.distance, 29 * 55.6, delta=30)
        again = self.send(gpx(points))
        PrivacyZone.objects.all().delete()
        self.assertEqual((again.status_code, self.send(gpx(points)).status_code), (200, 200))

    def test_a_zone_in_the_middle_leaves_no_line_across_it(self):
        points = _fresh_points()
        self.zone(points[15][1], points[15][2], 150)  # points 13 to 17
        ride = self.imported(gpx(points))
        record = ride.file_import
        self.assertEqual(len(record.points), 25)
        inside = {round(lat, 7) for _, lat, _ in points[13:18]}
        self.assertFalse(inside & {lat for _, lat, _ in record.points})
        # One line would run from the point before the zone to the point after it.
        self.assertIsNone(ride.route_path)
        self.assertAlmostEqual(ride.distance, 29 * 55.6, delta=30)

        url = f"/api/activities/sessions/{ride.pk}/"
        self.assertIsNone(self.client.get(f"{url}detail/").data["route_coords"])
        self.assertIsNone(self.client.get(url).data["route_path"])
        answer = self.client.get(f"{url}gpx/")
        self.assertEqual((answer.status_code, answer.data["code"]), (404, "no_route"))

    def midway(self, points, i, lon_offset=0.0):
        """Between point ``i`` and the next, which are 55 m apart."""
        return (points[i][1] + points[i + 1][1]) / 2, points[i][2] + lon_offset

    def test_a_line_through_a_zone_without_a_point_inside_is_no_route(self):
        points = _fresh_points()
        self.zone(*self.midway(points, 15), 20)  # 28 m from both points
        ride = self.imported(gpx(points))
        self.assertEqual(len(ride.file_import.points), 30)  # none is inside
        self.assertIsNone(ride.route_path)
        url = f"/api/activities/sessions/{ride.pk}/"
        self.assertIsNone(self.client.get(f"{url}detail/").data["route_coords"])
        answer = self.client.get(f"{url}gpx/")
        self.assertEqual((answer.status_code, answer.data["code"]), (404, "no_route"))

    def test_a_line_beside_a_zone_stays(self):
        points = _fresh_points()
        self.zone(*self.midway(points, 15, lon_offset=0.0009), 50)  # 99 m to the east
        self.assertEqual(self.imported(gpx(points)).route_path.num_coords, 30)

    def test_two_far_points_around_a_zone(self):
        start = timezone.now().replace(microsecond=0) - timedelta(days=1)
        points = [(start, 10.0, 20.0), (start + timedelta(minutes=3), 10.009, 20.0)]  # 1 km
        self.zone(10.0045, 20.0, 75)
        self.assertIsNone(self.imported(gpx(points)).route_path)

    def test_a_zone_made_later_between_two_points_takes_the_gpx_only(self):
        points = _fresh_points()
        ride = self.imported(gpx(points))
        phone = ride_of(
            self.user,
            start_time=points[0][0] - timedelta(days=1),
            end_time=points[-1][0] - timedelta(days=1),
            route_path=ride.route_path,
        )
        self.zone(*self.midway(points, 15), 20)
        answer = self.client.get(f"/api/activities/sessions/{ride.pk}/gpx/")
        self.assertEqual((answer.status_code, answer.data["code"]), (404, "no_route"))
        # Rides of the phone are treated as before.
        answer = self.client.get(f"/api/activities/sessions/{phone.pk}/gpx/")
        self.assertEqual(answer.status_code, 200)

    def test_a_ride_from_home_and_back_keeps_its_line(self):
        """A point a metre past the zone is cut with it; it is not a crossing of the zone."""
        start = timezone.now().replace(microsecond=0) - timedelta(days=1)
        out = range(1, 402, 5)  # metres from home: ..., 196, 201, 206, ...
        places = [(metres, 0.0) for metres in out]  # north, ...
        places += [(401 * cos(radians(a)), 401 * sin(radians(a))) for a in range(1, 90)]
        places += [(0.0, metres) for metres in reversed(out)]  # ... and home from the east
        points = [
            (
                start + timedelta(seconds=i),
                10.0 + north / 111_195,
                20.0 + east / (111_195 * cos(radians(10.0))),
            )
            for i, (north, east) in enumerate(places)
        ]
        self.zone(10.0, 20.0, 200)

        ride = self.imported(gpx(points))

        self.assertIsNotNone(ride.route_path)
        for lon, lat in (ride.route_path.coords[0], ride.route_path.coords[-1]):
            self.assertAlmostEqual(haversine_m(10.0, 20.0, lat, lon), 206, delta=0.5)
        answer = self.client.get(f"/api/activities/sessions/{ride.pk}/gpx/")
        self.assertEqual(answer.status_code, 200)
        exported = re.findall(rb'<trkpt lat="([-0-9.]+)" lon="([-0-9.]+)"', answer.content)
        self.assertGreater(len(exported), 2)
        for lat, lon in exported:
            self.assertGreater(haversine_m(10.0, 20.0, float(lat), float(lon)), 202)

    def assert_line(self, line, zone, enters, radius=200):
        """``line`` is [(lon, lat), ...]; ``zone`` is (lat, lon)."""
        PrivacyZone.objects.filter(user=self.user).delete()
        self.zone(*zone, radius)
        self.assertIs(PrivacyService.line_enters_zone(self.user, line), enters, zone)

    def test_a_line_over_the_antimeridian_goes_the_short_way(self):
        line = [(179.99, 10.0), (-179.99, 10.0)]  # 2 km, not all around the world
        for far in (0.0, 90.0, -90.0, 179.9, -179.9):
            self.assert_line(line, (10.0, far), False)
            self.assert_line(line[::-1], (10.0, far), False)
        for near in (180.0, -180.0, 179.995, -179.995):
            self.assert_line(line, (10.0, near), True)
        self.assert_line(line, (10.0027, 180.0), False)  # 300 m beside

    def test_a_long_segment_is_straight_in_longitude_and_latitude(self):
        parallel = [(20.0, 52.0), (24.0, 52.0)]  # 274 km
        self.assert_line(parallel, (52.0, 22.0), True)
        # The great circle between the ends passes 1.9 km north; the line does not.
        self.assert_line(parallel, (52.017, 22.0), False)
        self.assert_line(parallel, (52.0027, 22.0), False)  # 300 m beside
        slanted = [(20.0, 50.0), (24.0, 52.0)]
        self.assert_line(slanted, (51.0, 22.0), True)
        self.assert_line(slanted, (51.003521, 21.995555), False)  # 500 m across from it
        self.assert_line(slanted, (52.01, 24.02), False)  # past the end

    def test_a_file_over_the_antimeridian_keeps_its_line(self):
        start = timezone.now().replace(microsecond=0) - timedelta(days=1)
        points = [(start, 10.0, 179.99), (start + timedelta(minutes=3), 10.0, -179.99)]
        self.zone(10.0, 0.0, 200)
        ride = self.imported(gpx(points))
        self.assertEqual(ride.route_path.num_coords, 2)
        answer = self.client.get(f"/api/activities/sessions/{ride.pk}/gpx/")
        self.assertEqual(answer.status_code, 200)

    def test_a_zone_at_the_end_only_trims_the_line(self):
        points = _fresh_points()
        self.zone(points[-1][1], points[-1][2], 150)
        ride = self.imported(gpx(points))
        self.assertEqual(ride.route_path.num_coords, 27)

    def test_a_ride_wholly_in_a_zone_has_no_route(self):
        self.zone(10.007, 20.0, 5000)
        ride = self.imported()
        self.assertIsNone(ride.route_path)
        self.assertEqual(ride.file_import.points, [])

    def test_an_older_ride_keeps_no_timed_points(self):
        old = self.imported(gpx(ride_points(timezone.now() - timedelta(days=15))))
        self.assertIsNone(old.file_import.points)
        self.assertIsNotNone(old.route_path)
        fresh = self.imported(gpx(ride_points(timezone.now() - timedelta(days=13), lat=11.0)))
        self.assertEqual(len(fresh.file_import.points), 30)


class OverlapTest(_ImportTest):
    def phone_ride(self, start, **fields):
        end = start + timedelta(seconds=290)
        return ride_of(self.user, start_time=start, end_time=end, **fields)

    def test_a_ride_of_the_same_time_is_marked(self):
        start = timezone.now() - timedelta(days=1)
        for state, marked in (
            ({"is_verified": True}, True),
            ({}, True),  # still waits
            ({"moderated_at": start}, False),  # rejected
        ):
            with self.subTest(state=state):
                Activity.objects.all().delete()
                other = self.phone_ride(start, **state)
                ride = self.imported(gpx(ride_points(start)))
                self.assertEqual(ride.overlaps_activity_id, other.pk if marked else None)

    def test_one_after_another_is_not_marked(self):
        start = timezone.now() - timedelta(days=1)
        self.phone_ride(start - timedelta(seconds=290))
        self.assertIsNone(self.imported(gpx(ride_points(start))).overlaps_activity_id)

    def test_two_files_of_one_time(self):
        start = timezone.now() - timedelta(days=1)
        first = self.imported(gpx(ride_points(start)))
        second = self.imported(gpx(ride_points(start, lat=11.0)))
        self.assertEqual(second.overlaps_activity_id, first.pk)

    def test_an_import_does_not_hold_back_a_phone_ride(self):
        start = timezone.now() - timedelta(days=1)
        ride = self.imported(gpx(ride_points(start)))
        Activity.objects.filter(pk=ride.pk).update(is_verified=True)
        self.assertIsNone(overlapping_ride(self.phone_ride(start)))


class CountsNowhereTest(_ImportTest):
    """Also after a moderator approved it."""

    def setUp(self):
        super().setUp()
        self.ride = self.imported()

    def approve(self):
        with (
            patch("activities.tasks.generate_gpx_task.delay") as export,
            patch("events.services.EventProgressService.record_activity") as events,
            patch("activities.tasks.refresh_city_rankings_mv.delay"),
        ):
            apply_moderation_approve(moderator_request(self.owner), self.ride)
        export.assert_not_called()
        events.assert_not_called()
        self.ride.refresh_from_db()
        self.assertTrue(self.ride.is_verified)

    def test_it_waits_in_no_queue_and_is_no_anomaly(self):
        response = self.client_of(self.owner).get("/api/activities/admin/moderation/queue/")
        self.assertEqual(response.data["results"], [])
        self.assertEqual(AntiCheatEngine.get_recent_anomalies(tenant_id=self.tenant.pk), [])
        self.assertEqual(_recent_unverified_for_tenant(str(self.tenant.pk)), [])
        self.assertEqual(_recent_unverified_platform(), [])
        self.assertEqual(_recent_unverified_by_tenant([str(self.tenant.pk)]), {})

    def test_the_server_never_judges_it(self):
        before = Activity.objects.values().get(pk=self.ride.pk)
        with patch("activities.services.AntiCheatEngine") as engine:
            process_activity_async(self.ride.pk)
            generate_gpx_task(self.ride.pk)
        engine.assert_not_called()
        self.assertEqual(Activity.objects.values().get(pk=self.ride.pk), before)

    def test_approved_it_gets_no_points_and_no_events(self):
        self.approve()
        with patch("core.redis_cluster.get_redis") as redis:
            self.assertFalse(credit_verified_activity(self.ride))
        redis.assert_not_called()
        self.assertFalse(PointsLedger.objects.exists())
        with patch.object(process_activity_async, "delay") as again:
            reverify_activities_batch()
        again.assert_not_called()
        process_activity_async(self.ride.pk)
        generate_gpx_task(self.ride.pk)
        self.assertFalse(PointsLedger.objects.exists())

    def test_approved_it_is_on_no_leaderboard(self):
        self.approve()
        with (
            patch.object(LeaderboardService, "batch_recalculate") as write,
            patch.object(LeaderboardService, "reset"),
            patch("activities.tasks.refresh_city_rankings_mv.delay"),
        ):
            recalculate_city_leaderboard(str(self.tenant.pk))
        write.assert_not_called()

        department = Department.objects.create(tenant=self.tenant, name="Works")
        department.members.add(self.user)
        response = self.client.get(f"/api/activities/leaderboard/department/{department.pk}/")
        self.assertEqual((response.status_code, response.data), (200, []))

    def test_approved_it_is_in_no_shared_view(self):
        self.approve()
        self.assertFalse(_scoped_heatmap_activities(HEATMAP_GLOBAL_SCOPE).exists())
        self.assertFalse(_scoped_heatmap_activities(str(self.tenant.pk)).exists())

        stats = build_dashboard_stats(self.owner, allow_stale=False, refresh=True)
        self.assertEqual(stats["total_activities"], 0)

        boss = User.objects.create_user(
            username="boss", password="x", tenant=self.tenant, role="TENANT_ADMIN"
        )
        data = self.client_of(boss).get("/api/activities/export/statistics/").json()["data"]
        self.assertEqual((data["total_activities"], data["total_distance_km"]), (0, 0))

    def test_approved_it_is_not_in_ogc(self):
        self.approve()
        client = self.client_of(self.owner)
        event = SimpleNamespace(start_date=timezone.now() - timedelta(days=30))
        with patch("core.ogc_views._get_collection_event", return_value=event):
            items = client.get("/api/ogc/collections/event-1/items/")
            item = client.get(f"/api/ogc/collections/event-1/items/{self.ride.pk}/")
        self.assertEqual((items.status_code, items.data["features"]), (200, []))
        self.assertEqual(item.status_code, 404)

    @skipUnless(connection.vendor == "postgresql", "materialized views exist only on PostgreSQL")
    def test_approved_it_is_not_in_the_materialized_ranking(self):
        self.approve()
        with connection.cursor() as cursor:
            cursor.execute("REFRESH MATERIALIZED VIEW city_rankings_mv")
            cursor.execute("SELECT count(*) FROM city_rankings_mv")
            self.assertEqual(cursor.fetchone()[0], 0)


class NothingChangesItTest(_ImportTest):
    def setUp(self):
        super().setUp()
        self.ride = self.imported()
        self.url = f"/api/activities/sessions/{self.ride.pk}/"
        self.before = Activity.objects.values().get(pk=self.ride.pk)

    def assert_unchanged(self):
        self.assertEqual(Activity.objects.values().get(pk=self.ride.pk), self.before)

    def test_it_cannot_be_edited(self):
        for method in ("patch", "put"):
            with self.subTest(method=method):
                body = {"type": "RUN", "start_time": timezone.now().isoformat()}
                response = getattr(self.client, method)(self.url, body, format="json")
                self.assertEqual(response.status_code, 409)
                self.assertEqual(response.data["code"], "imported_ride")
        self.assert_unchanged()

    def test_it_cannot_be_deleted(self):
        for user in (self.user, self.owner):
            self.assertEqual(self.client_of(user).delete(self.url).status_code, 405)
        self.assert_unchanged()
        self.assertTrue(RideImport.objects.exists())

    def test_no_telemetry_token_is_issued(self):
        response = self.client.post(f"{self.url}telemetry-token/")
        self.assertEqual((response.status_code, response.data["code"]), (409, "imported_ride"))

    def test_route_sync_and_finalization_change_nothing(self):
        path = {"type": "LineString", "coordinates": [[20.0, 10.0], [20.1, 10.1]]}
        response = self.client.patch(f"{self.url}sync_path/", {"route_path": path}, format="json")
        self.assertLess(response.status_code, 500)
        self.assert_unchanged()
        response = self.client.post(f"{self.url}finalize-durable/", {}, format="json")
        self.assertLess(response.status_code, 500)
        self.assert_unchanged()

    def test_the_id_of_a_request_is_set_once(self):
        phone = ride_of(self.user, client_request_id=None)
        url = f"/api/activities/sessions/{phone.pk}/"
        response = self.client.patch(
            url, {"client_request_id": "0f0e0d0c-0b0a-4908-8706-050403020100"}, format="json"
        )
        self.assertEqual(response.status_code, 200)
        phone.refresh_from_db()
        self.assertIsNone(phone.client_request_id)


class RetentionExportAndRemovalTest(_ImportTest):
    def age(self, record, days):
        RideImport.objects.filter(pk=record.pk).update(
            imported_at=timezone.now() - timedelta(days=days)
        )

    def test_points_are_kept_thirty_days_from_the_import(self):
        data = gpx(_fresh_points())
        old = self.imported(data).file_import
        fresh = self.imported(gpx(_fresh_points(lat=11.0))).file_import
        self.age(old, 31)
        self.age(fresh, 29)

        self.assertEqual(purge_expired_import_points(), 1)
        old.refresh_from_db()
        fresh.refresh_from_db()
        self.assertIsNone(old.points)
        self.assertEqual(len(fresh.points), 30)
        self.assertEqual(purge_expired_import_points(), 0)
        # The same recording is still known.
        self.assertEqual(self.send(data).status_code, 200)

    def test_the_nightly_task_reports_them(self):
        self.age(self.imported().file_import, 31)
        self.assertEqual(enforce_data_retention()["import_points"], 1)

    def test_the_export_has_what_is_stored(self):
        ride = self.imported()
        job = UserDataExport.objects.create(
            user=self.user,
            job_id="import01",
            status=UserDataExport.STATUS_PENDING,
            expires_at=timezone.now() + timedelta(hours=24),
        )
        with TemporaryDirectory() as root, patch.dict("os.environ", {"GPX_LOCAL_ROOT": root}):
            from activities.gpx_storage import read_gpx

            export_user_data_task(self.user.pk, job.job_id)
            job.refresh_from_db()
            with zipfile.ZipFile(BytesIO(read_gpx(job.storage_uri))) as archive:
                stored = json.loads(archive.read(f"activities/{ride.pk}.json"))["file_import"]
        record = ride.file_import
        self.assertEqual(stored["format"], "gpx")
        self.assertEqual(stored["points_sha256"], record.points_sha256)
        self.assertEqual(stored["file_sha256"], record.file_sha256)
        self.assertEqual(stored["points"], record.points)

    def test_the_account_takes_it_along(self):
        self.imported()
        self.user.delete()
        self.assertFalse(Activity.objects.exists())
        self.assertFalse(RideImport.objects.exists())

    @skipUnless(connection.vendor == "postgresql", "the cascade of the database")
    def test_code_that_knows_nothing_of_the_table_can_still_delete(self):
        ride = self.imported()
        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT confdeltype FROM pg_constraint "
                "WHERE conrelid = 'activities_rideimport'::regclass AND contype = 'f'"
            )
            self.assertEqual([row[0] for row in cursor.fetchall()], ["c", "c"])
            cursor.execute("DELETE FROM activities_activity WHERE id = %s", [ride.pk])
        self.assertFalse(RideImport.objects.exists())


class OnlyTheRiderSeesItTest(_ImportTest):
    """Whatever the role of anybody else; other rides are seen as before."""

    def setUp(self):
        super().setUp()
        self.ride = self.imported()
        self.url = f"/api/activities/sessions/{self.ride.pk}/"
        # A ride of the phone beside it, to show that those are seen as before.
        start = timezone.now() - timedelta(days=3)
        self.phone = ride_of(
            self.user,
            start_time=start,
            end_time=start + timedelta(hours=1),
            route_path=LineString((20.0, 10.0), (20.0, 10.01), srid=4326),
        )
        other = Tenant.objects.create(name="Other org", is_active=True)

        def user(name, role, tenant):
            return User.objects.create_user(username=name, password="x", role=role, tenant=tenant)

        self.peer = user("peer", "ATHLETE", self.tenant)
        self.admin = user("admin", "TENANT_ADMIN", self.tenant)
        self.moderator = user("moderator", "TENANT_MODERATOR", self.tenant)
        self.others = [
            self.peer,
            self.admin,
            self.moderator,
            user("far_peer", "ATHLETE", other),
            user("far_admin", "TENANT_ADMIN", other),
            user("far_moderator", "TENANT_MODERATOR", other),
            self.owner,
        ]

    def listed(self, client, url):
        """The ids of the rides a list shows; empty when it is refused."""
        response = client.get(url)
        if response.status_code != 200:
            return set()
        rows = response.data
        if isinstance(rows, dict):
            rows = rows.get("results", rows.get("data"))
        return {row["id"] for row in rows}

    def test_the_rider_gets_route_and_gpx(self):
        detail = self.client.get(f"{self.url}detail/")
        self.assertEqual((detail.status_code, len(detail.data["route_coords"])), (200, 30))
        export = self.client.get(f"{self.url}gpx/")
        self.assertEqual(export.status_code, 200)
        self.assertEqual(export.content.decode().count("<trkpt"), 30)
        self.assertEqual(self.client.get(self.url).status_code, 200)
        self.assertIn(self.ride.pk, self.listed(self.client, "/api/activities/sessions/"))

    def test_nobody_else_gets_route_or_gpx(self):
        for user in self.others:
            client = self.client_of(user)
            for url in (f"{self.url}detail/", f"{self.url}gpx/", self.url):
                with self.subTest(user=user.username, url=url):
                    response = client.get(url)
                    self.assertEqual(response.status_code, 404)
                    self.assertNotIn(b"trkpt", response.content)

    def test_admin_lists_and_exports_leave_it_out(self):
        urls = (
            "/api/activities/admin/all/",
            "/api/activities/admin/tenant/",
            "/api/activities/export/activities/",
        )
        for user in self.others:
            client = self.client_of(user)
            for url in urls:
                with self.subTest(user=user.username, url=url):
                    self.assertNotIn(self.ride.pk, self.listed(client, url))
        # The other rides of the rider stay where they were.
        for user in (self.admin, self.owner):
            for url in urls:
                with self.subTest(user=user.username, url=url):
                    self.assertIn(self.phone.pk, self.listed(self.client_of(user), url))
        for user in (self.admin, self.moderator, self.owner):
            url = f"/api/activities/sessions/{self.phone.pk}/detail/"
            self.assertEqual(self.client_of(user).get(url).status_code, 200)

    def test_an_admin_sees_their_own_import(self):
        User.objects.filter(pk=self.user.pk).update(role="TENANT_ADMIN")
        self.user.refresh_from_db()
        client = self.client_of(self.user)
        self.assertIn(self.ride.pk, self.listed(client, "/api/activities/admin/all/"))
        self.assertEqual(client.get(f"{self.url}detail/").status_code, 200)

    def test_moderation_does_not_reach_it(self):
        for user in (self.admin, self.owner):
            client = self.client_of(user)
            with self.subTest(user=user.username):
                for path, body in (
                    (f"approve/{self.ride.pk}/", {}),
                    (f"reject/{self.ride.pk}/", {"reason": "OTHER"}),
                ):
                    response = client.post(f"/api/activities/admin/{path}", body, format="json")
                    self.assertEqual(response.status_code, 404)
                response = client.patch(
                    f"/api/activities/admin/moderation/assign/{self.ride.pk}/", {}, format="json"
                )
                self.assertEqual(response.status_code, 404)
                rides = Activity.objects.filter(pk=self.ride.pk)
                rides.update(moderated_by=user, moderated_at=timezone.now())
                history = client.get("/api/activities/admin/moderation/history/")
                self.assertEqual(history.data["results"], [])
                rides.update(moderated_by=None, moderated_at=None)

    def viewer(self):
        """The platform owner looking at the account of the rider."""
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {preview_token(self.owner, self.user)}")
        return client

    def test_somebody_acting_on_the_account_gets_none_of_it(self):
        client = self.viewer()
        for url in (f"{self.url}detail/", f"{self.url}gpx/", self.url):
            with self.subTest(url=url):
                self.assertEqual(client.get(url).status_code, 404)
        self.assertEqual(self.listed(client, "/api/activities/sessions/"), {self.phone.pk})
        done = client.post(f"{self.url}finalize-durable/", {}, format="json")
        self.assertEqual(done.status_code, 404)
        phone = f"/api/activities/sessions/{self.phone.pk}/detail/"
        self.assertEqual(client.get(phone).status_code, 200)

        with patch.object(MultiPartParser, "parse") as read:
            self.assertEqual(self.send(client=client).status_code, 403)
        read.assert_not_called()


class ExportOnlyForTheRiderTest(_ImportTest):
    """The export of the account, on all three of its paths."""

    def setUp(self):
        super().setUp()
        root = TemporaryDirectory()
        self.addCleanup(root.cleanup)
        environment = patch.dict("os.environ", {"GPX_LOCAL_ROOT": root.name})
        environment.start()
        self.addCleanup(environment.stop)
        self.ride = self.imported()
        self.ride_id = self.ride.pk  # a delete clears it
        answer = self.client.post("/api/users/me/export/")
        self.assertEqual(answer.status_code, 202)
        self.job = answer.data["job_id"]
        export_user_data_task(self.user.pk, self.job)
        self.download = f"/api/users/me/export/{self.job}/download/"
        self.viewer = APIClient()
        self.viewer.credentials(HTTP_AUTHORIZATION=f"Bearer {preview_token(self.owner, self.user)}")

    def assert_viewer_gets_nothing(self):
        for method, url in (
            ("get", "/api/users/me/export/"),
            ("post", "/api/users/me/export/"),
            ("get", self.download),
        ):
            with self.subTest(method=method, url=url):
                answer = getattr(self.viewer, method)(url)
                self.assertEqual(answer.status_code, 403)
                self.assertNotIn(self.job.encode(), answer.content)

    def assert_rider_downloads(self):
        listed = self.client.get("/api/users/me/export/")
        self.assertEqual([row["job_id"] for row in listed.data], [self.job])
        answer = self.client.get(self.download)
        self.assertEqual(answer.status_code, 200)
        with zipfile.ZipFile(BytesIO(answer.content)) as archive:
            self.assertIn(f"activities/{self.ride_id}.json", archive.namelist())

    def test_with_an_imported_ride(self):
        self.assert_viewer_gets_nothing()
        self.assert_rider_downloads()

    def test_after_the_imported_ride_is_removed(self):
        self.ride.delete()
        self.assertFalse(RideImport.objects.exists())
        self.assert_viewer_gets_nothing()
        # The archive made before is still the rider's.
        self.assert_rider_downloads()


class UploadEdgesTest(_ImportTest):
    """Against the application; the proxy of a server is not part of this."""

    def test_the_largest_size_and_one_byte_more(self):
        data = gpx(_fresh_points())
        largest = data + b" " * (MAX_FILE_BYTES - len(data))
        self.assert_refused(self.send(largest + b" "), "file_too_large")
        self.assertFalse(Activity.objects.exists())
        self.imported(largest)

    def test_a_missing_or_short_length_makes_no_ride(self):
        for length in ("", "200", "x"):
            with self.subTest(length=length):
                body = {"file": SimpleUploadedFile("morning.gpx", gpx(_fresh_points()))}
                response = self.client.post(URL, body, format="multipart", CONTENT_LENGTH=length)
                self.assertEqual(response.status_code, 400, response.data)
        self.assertFalse(Activity.objects.exists())


@skipUnless(REAL_GEOS and connection.vendor == "postgresql", "two connections of PostgreSQL")
@override_settings(RIDE_FILE_IMPORT_ENABLED=True, SECURE_SSL_REDIRECT=False)
class ParallelImportTest(TransactionTestCase):
    def setUp(self):
        for name in ("limits", "limits_fallback"):
            caches[name].clear()
        tenant = Tenant.objects.create(name="Parallel org", is_active=True)
        self.user = User.objects.create_user(username="twice", password="x", tenant=tenant)

    def send(self, data):
        client = APIClient()
        client.force_authenticate(self.user)
        body = {"file": SimpleUploadedFile("morning.gpx", data)}
        return client.post(URL, body, format="multipart")

    def test_two_at_once_make_one_ride(self):
        data = gpx(_fresh_points())
        inside, go_on = Event(), Event()
        first = {}
        real = ride_import.import_ride

        def slow(*args):
            inside.set()
            go_on.wait(20)
            return real(*args)

        def run():
            try:
                first["response"] = self.send(data)
            finally:
                connection.close()

        with patch("activities.import_views.import_ride", side_effect=slow):
            worker = Thread(target=run, daemon=True)
            worker.start()
            self.assertTrue(inside.wait(20))
            second = self.send(data)  # while the first still holds its place
            go_on.set()
            worker.join(30)

        self.assertEqual((second.status_code, second.data), (429, {"code": "import_busy"}))
        self.assertEqual(first["response"].status_code, 201)
        retry = self.send(data)
        self.assertEqual((retry.status_code, retry.data["id"]), (200, first["response"].data["id"]))
        self.assertEqual(Activity.objects.count(), 1)
        self.assertEqual(RideImport.objects.count(), 1)
