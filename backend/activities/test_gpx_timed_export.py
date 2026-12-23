"""GPX of a completed ride with recorded times (#517)."""

import math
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
    proven_ranges,
    split_segments,
    timed_segments_to_gpx,
)
from activities.models import Activity, PrivacyZone
from activities.route_reconciliation import SEQ_BLOCK, RouteReconciliationPending
from activities.services import PrivacyService
from activities.tasks import process_activity_async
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


def split(rows, hidden=(), **kwargs):
    public = [i not in hidden for i in range(len(rows))]
    return [
        [round((p.time - START).total_seconds()) for p in segment]
        for segment in split_segments(rows, public, START, **kwargs)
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

    def test_the_app_restarted_during_the_ride(self):
        block = 1_797_667_300 * SEQ_BLOCK
        for seqs in ([1, 2, 3, block + 1, block + 2], [1, 2, 3, 2, 3]):  # new app, older app
            with self.subTest(seqs=seqs):
                rows = ride(0, 2, 4, 20, 22, seqs=seqs)
                self.assertEqual(split(rows, none_dropped=True), [[0, 2, 4, 20, 22]])
                # Something was left out, maybe right here: no line.
                self.assertEqual(split(rows), [[0, 2, 4], [20, 22]])
                late = ride(0, 2, 4, 5 + GAP_BREAK_S, 7 + GAP_BREAK_S, seqs=seqs)
                self.assertEqual(
                    split(late, none_dropped=True),
                    [[0, 2, 4], [5 + GAP_BREAK_S, 7 + GAP_BREAK_S]],
                )

    def test_points_from_before_the_start_are_left_out(self):
        self.assertEqual(split(ride(-54, -1, 0, 2)), [[0, 2]])

    def test_times_rise_and_do_not_repeat(self):
        self.assertEqual(split(ride(0, 2, 2, 1, 4)), [[0, 1, 4]])

    def test_one_wrong_time_does_not_cost_the_rest_of_the_ride(self):
        self.assertEqual(split(ride(0, 2, 9000, 4, 6)), [[0, 2, 4, 6]])

    def test_a_single_point_is_not_a_segment(self):
        self.assertEqual(split(ride(0, 2, 4, 6, 8), hidden=[1, 3]), [])
        self.assertEqual(split(ride()), [])


class ProvenRangesTest(SimpleTestCase):
    def check(self, seqs, *receipts):
        """Receipts as points sent, points left out, last number and perhaps other content."""
        rows = [TimedPoint(s, START, 21.0, 52.0) for s in seqs]
        sent = [(*r[:3], f"{r[0]}-{r[2]}{r[3:]}") for r in receipts]
        return proven_ranges(rows, sent) is not None

    def test_every_confirmed_point_is_there(self):
        self.assertTrue(self.check(range(1, 11), (4, 0, 4), (6, 0, 10)))

    def test_batches_sent_again_repeat_or_overlap(self):
        self.assertTrue(self.check(range(1, 11), (10, 0, 10), (10, 0, 10)))
        self.assertTrue(self.check(range(1, 18), (6, 0, 6), (11, 0, 17), (11, 0, 11)))

    def test_points_left_out_on_arrival_are_not_missing(self):
        self.assertTrue(self.check([1, 2, 5, 6], (6, 2, 6)))
        self.assertTrue(self.check([], (6, 6, 6)))
        # Sent twice, and the second time nothing was left out.
        self.assertTrue(self.check(range(1, 7), (6, 2, 6), (6, 0, 6)))

    def test_points_gone_from_any_part_of_the_ride(self):
        for seqs in (range(3, 11), range(1, 9), [1, 2, 3, 7, 8, 9, 10], []):
            with self.subTest(seqs=list(seqs)):
                self.assertFalse(self.check(seqs, (4, 0, 4), (6, 0, 10)))

    def test_numbers_in_blocks_after_restarts(self):
        block = 1_797_667_300 * SEQ_BLOCK
        seqs = [1, 2, 3, block + 1, block + 2]
        self.assertTrue(self.check(seqs, (3, 0, 3), (2, 0, block + 2)))
        self.assertFalse(self.check(seqs[:-1], (3, 0, 3), (2, 0, block + 2)))
        self.assertFalse(self.check(seqs[1:], (3, 0, 3), (2, 0, block + 2)))
        self.assertFalse(self.check([1, 2, 3, block + 2], (3, 0, 3), (1, 0, block + 2)))

    def test_numbers_given_twice_by_an_older_app(self):
        seqs = [1, 2, 3, 4, 5, 6, 4, 5, 6, 7]
        self.assertTrue(self.check(seqs, (6, 0, 6), (4, 0, 7)))
        self.assertTrue(self.check(seqs[:-1], (3, 0, 3), (3, 0, 6), (3, 0, 6, "later")))
        self.assertFalse(self.check(seqs[:-2], (6, 0, 6), (4, 0, 7)))

    def test_without_complete_receipts_nothing_is_proven(self):
        self.assertFalse(self.check(range(1, 11)))
        self.assertFalse(self.check([]))
        self.assertFalse(self.check(range(1, 11), (6, 0, 10)))
        self.assertFalse(self.check(range(1, 11), (4, 0, 4)))
        self.assertFalse(self.check(range(1, 11), (3, 0, 3), (6, 0, 10)))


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
        """What is left in the database of a ride whose three points were confirmed."""
        receipts = patch(
            "activities.gpx_export._load_receipt_rows", return_value=[(3, 0, 3, "one")]
        )
        receipts.start()
        self.addCleanup(receipts.stop)
        return patch("activities.gpx_export.load_timed_points", return_value=rows, **kwargs)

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

    def test_points_stored_again_under_new_numbers_are_written_once(self):
        new = 1_797_667_300 * SEQ_BLOCK
        # Points 2 and 3 came again as the first two of a new block (#577).
        rows = ride(0, 2, 4, 6, 8)
        again = [p._replace(seq=new + i) for i, p in enumerate(rows[1:], start=1)]
        activity = self.make(self.ROUTE)

        def points(stored, receipts):
            with (
                self.stored(stored),
                patch("activities.gpx_export._load_receipt_rows", return_value=receipts),
            ):
                root = ET.fromstring(self.get(activity).content)
            return [
                [(p.attrib["lon"], p.findtext("g:time", None, NS)) for p in segment]
                for segment in root.iterfind(".//g:trkseg", NS)
            ]

        copied = points(rows[:3] + again, [(3, 0, 3, "a"), (4, 0, new + 4, "b")])
        self.assertEqual(copied, points(rows, [(5, 0, 5, "a")]))
        self.assertEqual([len(segment) for segment in copied], [5])
        # Something was left out for privacy, so no line joins the two blocks. The copies must
        # not move that cut, or the first point would stand alone and be lost.
        cut = points(rows[:3] + again, [(3, 0, 3, "a"), (5, 1, new + 5, "b")])
        self.assertEqual([len(segment) for segment in cut], [3, 2])

    def test_the_stored_route_may_differ_from_the_recorded_points(self):
        activity = self.make([(21.0001, 52.0), (21.0019, 52.0)])  # smoothed and simplified
        with self.stored(ride(0, 2, 4)):
            text = self.get(activity).content.decode()
        self.assertEqual((text.count("<trkpt"), text.count("<trkseg>")), (3, 1))

    def test_only_the_rider_gets_the_times(self):
        activity = self.make(self.ROUTE)
        sessions = [(self.user, {"impersonated": True, "impersonator_id": 1})]
        for role in ("TENANT_MODERATOR", "TENANT_ADMIN", "GLOBAL_OWNER"):
            staff = User.objects.create_user(
                username=role, password="x", tenant=self.tenant, role=role
            )
            sessions.append((staff, None))
        for user, token in sessions:
            with self.subTest(user=user.username), self.stored(ride(0, 2, 4)) as load:
                self.client.force_authenticate(user, token)
                timed = self.get(activity)
                self.assertEqual(
                    (timed.status_code, timed.data["code"]), (403, "times_only_for_owner")
                )
                points = ET.fromstring(self.get(activity, "").content).findall(".//g:trkpt", NS)
                self.assertEqual([len(list(p)) for p in points], [0, 0, 0])
                load.assert_not_called()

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

    def test_receipts_cannot_be_read_now(self):
        activity = self.make(self.ROUTE)
        unavailable = RouteReconciliationPending("telemetry_receipts_unavailable", "x")
        with (
            self.stored(ride(0, 2, 4)),
            patch("activities.gpx_export._load_receipt_rows", side_effect=unavailable),
        ):
            response = self.get(activity)
        self.assertEqual(
            (response.status_code, response.data["code"]), (503, "point_times_unavailable")
        )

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
                " user_id bigint, lat float8, lon float8, seq bigint, altitude_m float8,"
                " accuracy_m float8)"
            )
            cursor.execute(
                "CREATE TABLE IF NOT EXISTS telemetry_ingest_receipts (client_batch_id text,"
                " activity_id bigint, user_id bigint, point_count int, persisted_count int,"
                " dropped_privacy int, max_seq bigint, payload_fingerprint text)"
            )

    def store(self, activity, rows, user=None, receipts=None):
        owner = (user or self.user).pk
        last = max(p.seq for p in rows)
        with connection.cursor() as cursor:
            for count, persisted, max_seq, *content in receipts or [(last, len(rows), last)]:
                cursor.execute(
                    "INSERT INTO telemetry_ingest_receipts (activity_id, user_id, point_count,"
                    " persisted_count, dropped_privacy, max_seq, payload_fingerprint)"
                    " VALUES (%s, %s, %s, %s, %s, %s, %s)",
                    [
                        activity.pk,
                        owner,
                        count,
                        persisted,
                        count - persisted,
                        max_seq,
                        f"{count}-{max_seq}{content}",
                    ],
                )
            for p in rows:
                cursor.execute(
                    "INSERT INTO gps_points (time, activity_id, user_id, lat, lon, seq,"
                    " altitude_m) VALUES (%s, %s, %s, %s, %s, %s, %s)",
                    [p.time, activity.pk, owner, p.lat, p.lon, p.seq, p.altitude],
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

    def test_the_radius_of_a_zone_added_after_the_ride_is_in_metres(self):
        radius = 300
        shares = (1.3, 1.1, 0.9, -0.9, -1.1, -1.3)  # north to south through the centre
        degree_m = math.radians(1) * 6_371_000
        rows = [
            TimedPoint(
                i + 1, START + timedelta(seconds=2 * i), 21.03, 52 + s * radius / degree_m, None
            )
            for i, s in enumerate(shares)
        ]
        activity = self.make([(p.lon, p.lat) for p in rows])
        self.store(activity, rows)
        self.zone(21.03, radius=radius)
        for query in ("?timed=1", ""):
            with self.subTest(query=query):
                root = ET.fromstring(self.get(activity, query).content)
                places = [
                    [
                        round((float(p.get("lat")) - 52) * degree_m / radius, 2)
                        for p in segment.findall("g:trkpt", NS)
                    ]
                    for segment in root.iterfind(".//g:trkseg", NS)
                ]
                self.assertEqual(places, [[1.3, 1.1], [-1.1, -1.3]])

    def test_a_zone_from_before_the_ride_also_when_it_is_deleted_later(self):
        """Points left out on arrival are not stored, and the gap is not joined by a line."""
        for lon, places in self.ZONES.items():
            with self.subTest(zone=lon):
                zone = self.zone(lon)
                path = LineString([(p.lon, p.lat) for p in self.ROWS], srid=4326)
                activity = self.make(PrivacyService.mask_track(self.user, path).coords)
                kept = [p for i, p in enumerate(self.ROWS) if any(i in part for part in places)]
                self.store(activity, kept, receipts=[(7, 6, 7)])
                self.assertEqual(self.exported(activity), (places, self.recorded(places)))
                zone.delete()
                self.assertEqual(self.exported(activity), (places, self.recorded(places)))

    LONG = [
        TimedPoint(
            i + 1,
            START + timedelta(seconds=2 * i),
            21 + i * 0.0001,  # about 7 m every 2 s, gently winding
            52 + 0.001 * math.sin(i / 60),
            100.0,
        )
        for i in range(1800)
    ]

    def assert_whole(self, activity):
        segments = ET.fromstring(self.get(activity).content).findall(".//g:trkseg", NS)
        self.assertEqual([len(segment) for segment in segments], [1800])

    def test_a_long_ride_is_exported_whole(self):
        activity = self.make([(p.lon, p.lat) for p in self.LONG], end_time=self.LONG[-1].time)
        activity.refresh_from_db()
        self.assertLess(activity.route_path.num_coords, 1000)  # save() did simplify it
        # Points sent again in other batches, as after an abrupt cut-off.
        self.store(activity, self.LONG, receipts=[(1000,) * 3, (1000,) * 3, (1300, 1300, 1800)])
        self.assert_whole(activity)

    def test_a_ride_after_processing_is_exported_whole(self):
        activity = self.make([(p.lon, p.lat) for p in self.LONG], end_time=self.LONG[-1].time)
        self.store(activity, self.LONG)
        activity.refresh_from_db()
        before = activity.route_path.coords
        road = [[lon, lat + 0.0001] for lon, lat in before]
        passed = {"passed": True, "reason": "", "details": {}}
        calm = {
            "is_suspicious": False,
            "reason": "",
            "anomaly_ratio": 0.0,
            "max_consecutive": 0,
            "flagged_indices": [],
        }
        with (
            patch("core.redis_cluster.get_redis") as redis,
            patch("activities.signal_processing.fast_rejection_gate", return_value=passed),
            patch("activities.signal_processing.analyze_anomalies", return_value=calm),
            patch("activities.ml_anomaly.is_ml_anomaly", return_value=False),
            patch(
                "activities.services.BRouterService.validate_track",
                return_value={
                    "success": True,
                    "brouter_distance": 1,
                    "raw_data": {"features": [{"geometry": {"coordinates": road}}]},
                },
            ),
        ):
            redis.return_value.get.return_value = None
            self.assertEqual(process_activity_async(activity.pk)["status"], "done")
        activity.refresh_from_db()
        self.assertNotEqual(activity.route_path.coords, before)  # moved onto the road
        self.assert_whole(activity)

    def numbered(self, *seqs):
        """The ride of ten points with the numbers the phone gave them."""
        return [
            TimedPoint(
                seq, START + timedelta(seconds=2 * i), round(21 + i / 100, 2), 52.0, 100.0 + i
            )
            for i, seq in enumerate(seqs)
        ]

    def assert_all_in_order(self, rows, receipts):
        activity = self.make([(p.lon, p.lat) for p in rows])
        self.store(activity, rows, receipts=receipts)
        places, details = self.exported(activity)
        self.assertEqual(places, [list(range(len(rows)))])
        self.assertEqual(
            details,
            [[(f"2026-12-19T08:00:{2 * i:02}.000Z", f"{100 + i}.0") for i in range(len(rows))]],
        )

    def test_the_app_restarted_during_the_ride(self):
        block = 1_797_667_208 * SEQ_BLOCK
        rows = self.numbered(1, 2, 3, 4, *(block + n for n in range(1, 7)))
        self.assert_all_in_order(rows, [(4, 4, 4), (2, 2, block + 2), (4, 4, block + 6)])

    def test_numbers_given_twice_by_an_older_app(self):
        rows = self.numbered(1, 2, 3, 4, 5, 6, 3, 4, 5, 6)
        self.assert_all_in_order(rows, [(2, 2, 2), (4, 4, 6), (4, 4, 6, "later")])
        self.assert_all_in_order(rows, [(6, 6, 6), (3, 3, 5), (1, 1, 6)])

    def test_points_missing_after_a_restart_or_among_repeated_numbers(self):
        block = 1_797_667_208 * SEQ_BLOCK
        blocks = self.numbered(1, 2, 3, 4, *(block + n for n in range(1, 7)))
        twice = self.numbered(1, 2, 3, 4, 5, 6, 3, 4, 5, 6)
        for rows, receipts in (
            (blocks[:7] + blocks[8:], [(4, 4, 4), (6, 6, block + 6)]),
            (blocks[:4] + blocks[6:], [(4, 4, 4), (4, 4, block + 6)]),  # never confirmed either
            (blocks[4:], [(4, 4, 4), (6, 6, block + 6)]),
            (twice[:8] + twice[9:], [(6, 6, 6), (4, 4, 6, "later")]),
        ):
            with self.subTest(seqs=[p.seq for p in rows]):
                activity = self.make([(p.lon, p.lat) for p in rows])
                self.store(activity, rows, receipts=receipts)
                response = self.get(activity)
                self.assertEqual(
                    (response.status_code, response.data["code"]), (410, "point_times_gone")
                )

    def test_points_deleted_after_30_days(self):
        activity = self.make([(p.lon, p.lat) for p in self.ROWS])
        self.store(activity, self.ROWS[3:], receipts=[(7, 7, 7)])
        self.assertEqual(self.get(activity).status_code, 410)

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
