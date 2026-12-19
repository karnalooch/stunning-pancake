"""GPX of a completed ride with recorded times (#517)."""

import xml.etree.ElementTree as ET
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest import skipUnless
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.contrib.gis.geos import LineString, Point
from django.db import DatabaseError, connection
from django.test import SimpleTestCase, TestCase, override_settings
from rest_framework.test import APIClient

from activities.gpx_export import (
    GAP_BREAK_S,
    GPX_NS,
    TimedPoint,
    split_segments,
    timed_segments_to_gpx,
)
from activities.models import Activity, PrivacyZone
from activities.services import PrivacyService
from activities.views import ActivityGpxExportView
from users.models import Tenant

User = get_user_model()
REAL_GEOS = LineString.__module__.startswith("django.")

START = datetime(2026, 12, 19, 8, 0, tzinfo=UTC)
NS = {"g": GPX_NS}


def ride(*seconds, seqs=None):
    """Points on one line, at the given seconds from the start."""
    return [
        TimedPoint(seqs[i] if seqs else i + 1, START + timedelta(seconds=s), 21 + i / 1000, 52.0)
        for i, s in enumerate(seconds)
    ]


def split(rows, hidden=()):
    public = [i not in hidden for i in range(len(rows))]
    return [
        [round((p.time - START).total_seconds()) for p in segment]
        for segment in split_segments(rows, public, START)
    ]


class SplitSegmentsTest(SimpleTestCase):
    def test_one_ride_is_one_segment(self):
        self.assertEqual(split(ride(0, 2, 4)), [[0, 2, 4]])

    def test_a_pause_or_a_gap_in_recording_is_not_joined_by_a_line(self):
        gap = 2 + GAP_BREAK_S
        self.assertEqual(split(ride(0, 2, gap, gap + 2)), [[0, 2, gap, gap + 2]])
        self.assertEqual(split(ride(0, 2, gap + 1, gap + 3)), [[0, 2], [gap + 1, gap + 3]])

    def test_a_hidden_place_splits_even_when_it_is_short(self):
        self.assertEqual(split(ride(0, 2, 4, 6, 8), hidden=[2]), [[0, 2], [6, 8]])

    def test_points_dropped_for_privacy_on_arrival_split_too(self):
        self.assertEqual(split(ride(0, 2, 6, 8, seqs=[1, 2, 4, 5])), [[0, 2], [6, 8]])

    def test_points_from_before_the_start_are_left_out(self):
        self.assertEqual(split(ride(-54, -1, 0, 2)), [[0, 2]])

    def test_times_rise_and_do_not_repeat(self):
        self.assertEqual(split(ride(0, 2, 2, 1, 4)), [[0, 1, 4]])

    def test_one_wrong_time_does_not_cost_the_rest_of_the_ride(self):
        self.assertEqual(split(ride(0, 2, 9000, 4, 6)), [[0, 2, 4, 6]])

    def test_a_single_point_is_not_a_segment(self):
        self.assertEqual(split(ride(0, 2, 4, 6, 8), hidden=[1, 3]), [])
        self.assertEqual(split(ride()), [])


class TimedGpxFormatTest(SimpleTestCase):
    def test_file_that_training_services_take_as_a_ride(self):
        rows = ride(0, 2.5, 4, 6)
        body = timed_segments_to_gpx(
            [rows[:2], rows[2:]], track_name="4VELO 2026-12-19", activity_type="cycling"
        )
        self.assertTrue(body.startswith(b"<?xml version='1.0' encoding='UTF-8'?>"))
        root = ET.fromstring(body)
        self.assertEqual(root.tag, f"{{{GPX_NS}}}gpx")
        self.assertEqual(root.attrib, {"version": "1.1", "creator": "4VELO"})
        self.assertEqual(root.findtext("g:metadata/g:time", None, NS), "2026-12-19T08:00:00.000Z")
        track = root.find("g:trk", NS)
        # The order of elements is part of the GPX 1.1 schema.
        self.assertEqual(
            [child.tag.split("}")[1] for child in track], ["name", "type", "trkseg", "trkseg"]
        )
        self.assertEqual(track.findtext("g:type", None, NS), "cycling")
        points = track.findall("g:trkseg/g:trkpt", NS)
        self.assertEqual(points[0].attrib, {"lat": "52.000000", "lon": "21.000000"})
        self.assertEqual(
            [p.findtext("g:time", None, NS) for p in points],
            [f"2026-12-19T08:00:0{s}Z" for s in ("0.000", "2.500", "4.000", "6.000")],
        )
        # Nothing but position and time: no altitude made up, no device, no accuracy.
        self.assertEqual({child.tag.split("}")[1] for p in points for child in p}, {"time"})

    def test_altitude_only_where_the_phone_knew_it(self):
        rows = ride(0, 2, 4)
        rows = [rows[0]._replace(altitude=112.34), rows[1], rows[2]._replace(altitude=-1.5)]
        body = timed_segments_to_gpx([rows], track_name="x", activity_type="cycling")
        points = ET.fromstring(body).findall(".//g:trkpt", NS)
        self.assertEqual([p.findtext("g:ele", None, NS) for p in points], ["112.3", None, "-1.5"])
        # GPX 1.1 fixes the order, and an import may refuse another one.
        self.assertEqual([child.tag.split("}")[1] for child in points[0]], ["ele", "time"])


class _ExportCase(TestCase):
    def setUp(self):
        self.tenant = Tenant.objects.create(name="GPX org")
        self.user = User.objects.create_user(
            username="gpx-rider", email="gpx@example.com", password="x", tenant=self.tenant
        )
        self.client = APIClient()
        self.client.force_authenticate(self.user)

    def make(self, coords, **extra):
        values = {"end_time": START + timedelta(hours=1), **extra}
        return Activity.objects.create(
            user=self.user,
            tenant=self.tenant,
            type="BIKE",
            start_time=START,
            route_path=LineString(coords, srid=4326) if coords else None,
            **values,
        )

    def get(self, activity, query="?timed=1"):
        return self.client.get(f"/api/activities/sessions/{activity.pk}/gpx/{query}")


@override_settings(SECURE_SSL_REDIRECT=False)
class GpxAnswersTest(_ExportCase):
    ROUTE = [(21.0, 52.0), (21.001, 52.0), (21.002, 52.0)]

    def make(self, coords, **extra):
        """run_pytest.py has no real geometry, so the route is put on the loaded ride."""
        activity = super().make(None, **extra)
        self.routes[activity.pk] = coords and SimpleNamespace(coords=coords, num_coords=len(coords))
        return activity

    def setUp(self):
        super().setUp()
        self.routes = {}
        load = ActivityGpxExportView.get_object

        def with_route(view):
            activity = load(view)  # the real access rules
            return SimpleNamespace(
                **{
                    name: getattr(activity, name)
                    for name in ("pk", "id", "type", "user", "user_id")
                },
                start_time=activity.start_time,
                end_time=activity.end_time,
                route_path=self.routes[activity.pk],
            )

        patcher = patch.object(ActivityGpxExportView, "get_object", with_route)
        patcher.start()
        self.addCleanup(patcher.stop)

    def stored(self, rows=None, **kwargs):
        target = "activities.gpx_export.load_timed_points"
        return patch(target, return_value=rows, **kwargs)

    def test_finished_ride(self):
        activity = self.make(self.ROUTE)
        with self.stored(ride(0, 2, 4)):
            response = self.get(activity)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Content-Type"], "application/gpx+xml")
        self.assertEqual(
            response["Content-Disposition"], 'attachment; filename="4velo-2026-12-19.gpx"'
        )
        self.assertIn("no-store", response["Cache-Control"])
        text = response.content.decode()
        self.assertEqual(text.count("<trkpt"), 3)
        self.assertEqual(text.count("Z</time>"), 4)
        for private in ("gpx-rider", "example.com", "GPX org"):
            self.assertNotIn(private, text)

    def test_a_point_that_the_app_does_not_show_is_not_exported(self):
        activity = self.make([self.ROUTE[0], self.ROUTE[1], (21.003, 52.0), (21.004, 52.0)])
        with self.stored(ride(0, 2, 4, 6, 8)):  # 21.002 is stored, but not on the route
            text = self.get(activity).content.decode()
        self.assertNotIn('lon="21.002000"', text)
        self.assertEqual(text.count("<trkseg>"), 2)

    def test_old_ride_without_stored_times(self):
        activity = self.make(self.ROUTE)
        for rows in ([], ride(0, 2, 4)[1:]):  # all gone, or only the beginning
            with self.stored(rows):
                response = self.get(activity)
                route_only = self.get(activity, "")
            self.assertEqual(
                (response.status_code, response.data["code"]), (410, "point_times_gone")
            )
            self.assertEqual(route_only.status_code, 200)
            self.assertEqual(route_only.content.decode().count("<trkpt"), 3)

    def test_ride_hidden_whole_today_gives_no_route_either(self):
        activity = self.make(self.ROUTE)
        hidden = patch(
            "activities.services.PrivacyService.visible_points", return_value=[False] * 3
        )
        # Also when the times are gone and only the stored route is left.
        for rows, query in ((ride(0, 2, 4), "?timed=1"), (ride(0, 2, 4), ""), ([], "")):
            with self.stored(rows), hidden:
                response = self.get(activity, query)
            self.assertEqual((response.status_code, response.data["code"]), (404, "no_route"))

    def test_route_without_times_is_cut_by_the_zones_of_today_too(self):
        activity = self.make([(21 + i / 1000, 52.0) for i in range(5)])
        visible = patch(
            "activities.services.PrivacyService.visible_points",
            return_value=[True, True, False, True, True],
        )
        with self.stored([]), visible:
            text = self.get(activity, "").content.decode()
        self.assertEqual((text.count("<trkseg>"), text.count("<trkpt")), (2, 4))
        self.assertNotIn('lon="21.002000"', text)

    def test_stored_points_cannot_be_read_now(self):
        activity = self.make(self.ROUTE)
        with self.stored(side_effect=DatabaseError("x")):
            response = self.get(activity)
            self.assertEqual(self.get(activity, "").status_code, 200)
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.data["code"], "point_times_unavailable")

    def test_unfinished_ride_and_ride_without_route(self):
        unfinished = self.get(self.make(self.ROUTE, end_time=None))
        self.assertEqual(
            (unfinished.status_code, unfinished.data["code"]), (409, "ride_not_finished")
        )
        empty = self.get(self.make(None))
        self.assertEqual((empty.status_code, empty.data["code"]), (404, "no_route"))

    def test_ride_of_somebody_else(self):
        activity = self.make(self.ROUTE)
        self.client.force_authenticate(
            User.objects.create_user(username="other", password="x", tenant=self.tenant)
        )
        with self.stored(ride(0, 2, 4)) as load:
            self.assertEqual(self.get(activity).status_code, 404)
            self.client.force_authenticate(None)
            self.assertIn(self.get(activity).status_code, (401, 403))
        load.assert_not_called()


@skipUnless(REAL_GEOS, "needs real GEOS/PostGIS geometry")
@override_settings(SECURE_SSL_REDIRECT=False)
class GpxFromStoredPointsTest(_ExportCase):
    """The query and the privacy zones against a real database."""

    def setUp(self):
        super().setUp()
        with connection.cursor() as cursor:
            cursor.execute(
                "CREATE TABLE IF NOT EXISTS gps_points (time timestamptz, activity_id bigint,"
                " user_id bigint, lat float8, lon float8, seq bigint, altitude_m float8)"
            )

    def store(self, activity, rows, user=None):
        with connection.cursor() as cursor:
            for p in rows:
                cursor.execute(
                    "INSERT INTO gps_points (time, activity_id, user_id, lat, lon, seq,"
                    " altitude_m) VALUES (%s, %s, %s, %s, %s, %s, %s)",
                    [p.time, activity.pk, (user or self.user).pk, p.lat, p.lon, p.seq, p.altitude],
                )

    # Point 3 lies off the line, so it is not the middle that masking puts in its place.
    ROWS = [
        TimedPoint(
            i + 1,
            START + timedelta(seconds=2 * i),
            round(21 + i / 100, 2),
            52.0005 if i == 3 else 52.0,
            None if i == 1 else 100.0 + i,
        )
        for i in range(7)
    ]
    # Zone in the middle, at the start and at the end: how the exported points are grouped.
    ZONES = {
        21.03: [[0, 1, 2], [4, 5, 6]],
        21.0: [[1, 2, 3, 4, 5, 6]],
        21.06: [[0, 1, 2, 3, 4, 5]],
    }

    def zone(self, lon, radius=300):
        return PrivacyZone.objects.create(
            user=self.user, center=Point(lon, 52.0, srid=4326), radius=radius
        )

    def exported(self, activity, query="?timed=1"):
        """Numbers of the exported points, their times and altitudes, by segment."""
        root = ET.fromstring(self.get(activity, query).content)
        places, details = [], []
        for segment in root.iterfind(".//g:trkseg", NS):
            points = segment.findall("g:trkpt", NS)
            places.append([round((float(p.get("lon")) - 21) * 100, 4) for p in points])
            details.append(
                [(p.findtext("g:time", None, NS), p.findtext("g:ele", None, NS)) for p in points]
            )
        return places, details

    def recorded(self, places):
        """Every point keeps its own time and altitude; point 1 had no altitude."""
        return [
            [
                (f"2026-12-19T08:00:{2 * i:02}.000Z", None if i == 1 else f"{100 + i}.0")
                for i in part
            ]
            for part in places
        ]

    def test_a_zone_added_after_the_ride(self):
        activity = self.make([(p.lon, p.lat) for p in self.ROWS])
        self.store(activity, self.ROWS)
        whole = [[0, 1, 2, 3, 4, 5, 6]]
        self.assertEqual(self.exported(activity), (whole, self.recorded(whole)))
        for lon, places in self.ZONES.items():
            with self.subTest(zone=lon):
                zone = self.zone(lon)
                self.assertEqual(self.exported(activity), (places, self.recorded(places)))
                zone.delete()

    def test_a_zone_from_before_the_ride_also_when_it_is_deleted_later(self):
        """The route was masked at its end; a point added to bridge the gap is not exported."""
        for lon, places in self.ZONES.items():
            with self.subTest(zone=lon):
                zone = self.zone(lon)
                path = LineString([(p.lon, p.lat) for p in self.ROWS], srid=4326)
                activity = self.make(PrivacyService.mask_track(self.user, path).coords)
                self.store(activity, self.ROWS)
                self.assertEqual(self.exported(activity), (places, self.recorded(places)))
                zone.delete()
                self.assertEqual(self.exported(activity), (places, self.recorded(places)))

    def test_route_without_times_gets_the_zones_of_today(self):
        activity = self.make([(p.lon, p.lat) for p in self.ROWS])
        for lon, places in self.ZONES.items():
            with self.subTest(zone=lon):
                zone = self.zone(lon)
                self.assertEqual(self.exported(activity, "")[0], places)
                zone.delete()

    def test_whole_ride_in_a_zone(self):
        activity = self.make([(p.lon, p.lat) for p in self.ROWS])
        self.store(activity, self.ROWS)
        self.zone(21.03, radius=20_000)
        for query in ("?timed=1", ""):
            response = self.get(activity, query)
            self.assertEqual((response.status_code, response.data["code"]), (404, "no_route"))

    def test_only_points_of_the_owner_of_the_ride(self):
        rows = ride(0, 2, 4)
        activity = self.make([(p.lon, p.lat) for p in rows])
        other = User.objects.create_user(username="other", password="x", tenant=self.tenant)
        self.store(activity, rows, user=other)
        self.assertEqual(self.get(activity).status_code, 410)
