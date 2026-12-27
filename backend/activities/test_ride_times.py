"""Verification of a ride by the recorded times of its points (#522). All places are made up."""

import math
import random
from datetime import UTC, datetime, timedelta
from io import StringIO
from unittest import skipUnless
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.contrib.gis.geos import LineString, Point
from django.core.management import call_command
from django.db import connection, transaction
from django.test import SimpleTestCase, TestCase

from activities.gpx_forensics import scan_activity_forensics
from activities.models import Activity, PrivacyZone
from activities.signal_processing import (
    GpsKalmanSmoother,
    GpsPoint,
    analyze_anomalies,
    fast_rejection_gate,
    haversine_m,
    motion_steps,
    recorded_distance_m,
    split_at_gaps,
)
from activities.tasks import generate_gpx_task, process_activity_async
from users.models import Tenant

User = get_user_model()
REAL_GEOS = LineString.__module__.startswith("django.")

START = datetime(2026, 12, 19, 8, 0, tzinfo=UTC)
LAP_M = 6000


def place(way_m, noise=None):
    """A point on a round lap, ``way_m`` from its start."""
    angle = 2 * math.pi * way_m / LAP_M
    radius = LAP_M / (2 * math.pi)
    x, y = radius * math.sin(angle), radius * (1 - math.cos(angle))
    if noise:
        x, y = x + noise.gauss(0, 2), y + noise.gauss(0, 2)
    return 52 + y / 111_195, 21 + x / (111_195 * math.cos(math.radians(52)))


def track(legs, seed=1, noisy=True):
    """Points of ``legs``: (seconds between points, number of points, speed in m/s)."""
    noise = random.Random(seed) if noisy else None
    second = way = 0.0
    points = [GpsPoint(*place(0, noise), timestamp=0.0)]
    for step, count, speed in legs:
        for _ in range(count):
            now = speed * (1 + 0.2 * math.sin(second / 40))  # nobody keeps one speed
            second += step
            way += now * step
            points.append(GpsPoint(*place(way, noise), timestamp=second))
    return points


# An old first position, nine minutes of standing, then an hour at about 29 km/h.
REAL_RIDE = [(120, 1, 0), (2, 270, 0), (2, 1800, 8)]
SHORT_RIDE = [(120, 1, 0), (2, 100, 0), (2, 450, 8)]


def straight(points):
    """The same movement along a straight road."""
    way = 0.0
    out = [GpsPoint(52.0, 21.0, timestamp=points[0].timestamp)]
    for before, point in zip(points, points[1:], strict=False):
        way += haversine_m(before.lat, before.lon, point.lat, point.lon)
        out.append(GpsPoint(52 + way / 111_195, 21.0, timestamp=point.timestamp))
    return out


def verdict(points, sport="BIKE"):
    """Why the movement is refused, or None."""
    return (
        fast_rejection_gate(points, sport)["reason"]
        or analyze_anomalies(motion_steps(points), sport)["reason"]
    )


class HonestRideTest(SimpleTestCase):
    def test_one_second_between_points_is_what_refused_the_ride(self):
        ride = track([(120, 1, 0), (2, 270, 0), (2, 900, 8), (6, 100, 11), (2, 900, 8)])
        guessed = [GpsPoint(p.lat, p.lon, timestamp=float(i)) for i, p in enumerate(ride)]
        self.assertIsNotNone(verdict(guessed))
        self.assertIsNone(verdict(ride))

    def test_rides_with_standing_and_noise_pass(self):
        for seed in range(20):
            with self.subTest(seed=seed):
                self.assertIsNone(verdict(track(REAL_RIDE, seed)))

    def test_points_from_2_to_58_seconds_apart_pass(self):
        for sport, speed in (("BIKE", 8), ("BIKE", 11), ("RUN", 3), ("WALK", 1.4)):
            for step in (2, 5, 15, 30, 58):
                with self.subTest(sport=sport, speed=speed, step=step):
                    self.assertIsNone(verdict(track([(step, 3600 // step, speed)]), sport))

    def test_a_fast_descent_passes(self):
        self.assertIsNone(verdict(track([(2, 600, 7), (2, 60, 19), (2, 600, 7)])))

    def test_a_few_wrong_positions_do_not_refuse_the_ride(self):
        ride = track(REAL_RIDE)
        for index in range(500, 2000, 300):
            ride[index].lat += 60 / 111_195
        self.assertIsNone(verdict(ride))

    def test_a_pause_with_a_train_is_not_a_part_of_the_ride(self):
        before = track([(2, 900, 7)], noisy=False)
        after = [
            GpsPoint(p.lat + 0.2, p.lon, timestamp=p.timestamp + 1800 + 1500)
            for p in track([(2, 900, 7)], noisy=False)
        ]
        ride = before + after  # 22 km away after 25 minutes
        self.assertIsNone(verdict(ride))
        self.assertEqual([len(part) for part in split_at_gaps(ride)], [901, 901])
        self.assertAlmostEqual(recorded_distance_m(ride), 2 * recorded_distance_m(before), delta=50)

    def test_a_straight_road_is_for_a_moderator(self):
        gate = fast_rejection_gate(straight(track([(2, 350, 7)], noisy=False)), "BIKE")
        self.assertTrue(gate["passed"])
        self.assertIn("STRAIGHT_LINE", gate["review"])
        self.assertIsNone(fast_rejection_gate(track(SHORT_RIDE), "BIKE")["review"])

    def test_standing_in_silence_is_not_a_gap(self):
        ride = track([(2, 300, 7), (600, 1, 0), (2, 300, 7)])
        self.assertEqual(len(split_at_gaps(ride)), 1)


class CheatedRideTest(SimpleTestCase):
    def refused(self, points, sport, reason):
        self.assertIn(reason, verdict(points, sport) or "passed")

    def test_a_jump_to_another_place(self):
        ride = track([(2, 600, 7)])
        for point in ride[300:]:
            point.lat += 0.01  # 1.1 km in 2 seconds
        self.refused(ride, "BIKE", "TELEPORT")

    def test_a_jump_hidden_in_a_gap(self):
        ride = track([(2, 600, 7)])
        for point in ride[300:]:
            point.lat += 1  # 111 km in 100 seconds
            point.timestamp += 100
        self.refused(ride, "BIKE", "TELEPORT")

    def test_a_way_made_of_short_jumps(self):
        for jump_m, every in ((300, 30), (150, 30), (70, 15)):
            with self.subTest(jump_m=jump_m):
                way, ride = 0.0, []
                for i in range(900):
                    way += jump_m if i % every == 0 else 2.8
                    ride.append(GpsPoint(*place(way), timestamp=2.0 * i))
                self.refused(ride, "WALK", "ACCEL")

    def test_a_car_instead_of_a_run_or_a_walk(self):
        for sport, speed in (("RUN", 20), ("WALK", 8), ("BIKE", 36)):
            for step in (2, 15, 30):
                with self.subTest(sport=sport, step=step):
                    self.assertIsNotNone(verdict(track([(step, 1800 // step, speed)]), sport))

    def test_a_short_ride_by_car_within_a_walk(self):
        self.assertIsNotNone(verdict(track([(2, 900, 1.4), (2, 60, 12), (2, 900, 1.4)]), "WALK"))

    def test_a_generated_track_of_one_speed(self):
        ride = [GpsPoint(*place(7 * 2 * i), timestamp=2.0 * i) for i in range(600)]
        self.refused(ride, "BIKE", "MOTOR_FINGERPRINT")
        self.refused(straight(ride), "BIKE", "MOTOR_FINGERPRINT")


class SmootherTest(SimpleTestCase):
    def test_the_route_begins_where_the_ride_did(self):
        ride = track([(2, 100, 7)])
        smoothed = GpsKalmanSmoother().smooth(ride)
        self.assertLess(
            haversine_m(ride[0].lat, ride[0].lon, smoothed[0].lat, smoothed[0].lon), 0.1
        )

    def test_after_a_long_time_the_new_place_counts_more(self):
        def lag(step):
            ride = track([(step, 100, 7)], noisy=False)
            last = GpsKalmanSmoother().smooth(ride)[-1]
            return haversine_m(ride[-1].lat, ride[-1].lon, last.lat, last.lon) / step

        self.assertLess(lag(30), lag(1) / 5)


def router(_sport, coords, **_):
    """A straight road between any two places."""
    length = sum(
        haversine_m(a[1], a[0], b[1], b[0]) for a, b in zip(coords, coords[1:], strict=False)
    )
    return {
        "success": True,
        "brouter_distance": length,
        "coordinates": [(lat, lon) for lon, lat in coords],
    }


@skipUnless(REAL_GEOS, "needs real GEOS/PostGIS geometry")
class VerificationTest(TestCase):
    """The whole worker task against stored points and receipts."""

    def setUp(self):
        self.tenant = Tenant.objects.create(name="Ride times org")
        self.user = User.objects.create_user(username="times", password="x", tenant=self.tenant)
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
        redis = patch("core.redis_cluster.get_redis")
        redis.start().return_value.get.return_value = None
        self.addCleanup(redis.stop)
        self.router = patch(
            "activities.services.BRouterService.validate_track", side_effect=router
        ).start()
        self.credit = patch("activities.leaderboard_credit.credit_verified_activity").start()
        self.queue = patch("activities.tasks.process_activity_async.apply_async").start()
        patch("activities.tasks.generate_gpx_task.delay").start()
        self.addCleanup(patch.stopall)

    def ride(self, points, *, stored=True, distance=None, **fields):
        activity = Activity.objects.create(
            user=self.user,
            tenant=self.tenant,
            type="BIKE",
            start_time=START,
            end_time=START + timedelta(seconds=points[-1].timestamp),
            distance=recorded_distance_m(points) if distance is None else distance,
            route_path=LineString([(p.lon, p.lat) for p in points], srid=4326),
            **fields,
        )
        if stored:
            with connection.cursor() as cursor:
                cursor.executemany(
                    "INSERT INTO gps_points (time, activity_id, user_id, lat, lon, seq)"
                    " VALUES (%s, %s, %s, %s, %s, %s)",
                    [
                        (
                            START + timedelta(seconds=p.timestamp),
                            activity.pk,
                            self.user.pk,
                            p.lat,
                            p.lon,
                            i,
                        )
                        for i, p in enumerate(points, start=1)
                    ],
                )
                cursor.execute(
                    "INSERT INTO telemetry_ingest_receipts (client_batch_id, activity_id, user_id,"
                    " point_count, persisted_count, dropped_privacy, max_seq, payload_fingerprint)"
                    " VALUES (%s, %s, %s, %s, %s, 0, %s, 'fp')",
                    [f"b{activity.pk}", activity.pk, self.user.pk, *[len(points)] * 3],
                )
        return activity

    def process(self, activity):
        result = process_activity_async(activity.pk)
        activity.refresh_from_db()
        return result

    def test_an_honest_ride_is_verified_and_credited(self):
        activity = self.ride(track(SHORT_RIDE))
        activity.refresh_from_db()
        before = activity.route_path.coords
        self.assertEqual(self.process(activity), {"status": "done", "verified": True})
        self.assertTrue(activity.is_verified)
        self.assertEqual(activity.route_path.coords, before)
        self.credit.assert_called_once()
        self.assertEqual(scan_activity_forensics(activity), [])

    def test_a_straight_ride_waits_for_a_moderator(self):
        activity = self.ride(straight(track([(2, 350, 7)], noisy=False)))  # 5 km one way
        self.assertEqual(self.process(activity), {"status": "done", "verified": False})
        self.assertGreater(activity.verification_score, 0.9)  # not a refusal, which gives 0
        self.assertIsNone(activity.moderated_at)
        self.credit.assert_not_called()

    def test_a_straight_generated_ride_is_refused(self):
        points = straight([GpsPoint(*place(14 * i), timestamp=2.0 * i) for i in range(400)])
        activity = self.ride(points)
        self.assertEqual(self.process(activity)["status"], "rejected_gate")
        self.assertEqual(activity.verification_score, 0)
        self.credit.assert_not_called()

    def test_a_copied_ride_is_not_credited(self):
        self.assertTrue(self.process(self.ride(track(SHORT_RIDE)))["verified"])
        self.credit.reset_mock()
        self.user = User.objects.create_user(username="copy", password="x", tenant=self.tenant)
        copy = self.ride(track(SHORT_RIDE))
        self.assertEqual(self.process(copy), {"status": "done", "verified": False})
        self.assertEqual(copy.gpx_forensics_flags, ["duplicate_route_fingerprint"])
        self.credit.assert_not_called()

    def archive(self, activity):
        with patch("activities.gpx_storage.store_gpx", return_value="local://ride.gpx"):
            self.assertEqual(generate_gpx_task(activity.pk)["status"], "ok")
        activity.refresh_from_db()

    def test_the_archive_does_not_undo_the_moderator(self):
        points = track(SHORT_RIDE)
        activity = self.ride(points, distance=recorded_distance_m(points) * 1.4)
        self.assertEqual(self.process(activity), {"status": "done", "verified": False})
        Activity.objects.filter(pk=activity.pk).update(
            is_verified=True, verification_score=1.0, moderated_at=START, moderated_by=self.user
        )
        self.archive(activity)
        self.assertTrue(activity.is_verified)
        self.assertEqual(activity.verification_score, 1)
        self.assertIn("metadata_distance_mismatch", activity.gpx_forensics_flags[0])

    def test_the_archive_does_not_undo_a_credited_ride(self):
        activity = self.ride(track(SHORT_RIDE))
        self.assertTrue(self.process(activity)["verified"])
        with patch("activities.gpx_forensics.scan_activity_forensics", return_value=["late"]):
            self.archive(activity)
        self.assertTrue(activity.is_verified)
        self.assertEqual(activity.gpx_forensics_flags, ["late"])
        self.credit.assert_called_once()

    def test_each_side_of_a_gap_is_checked_apart(self):
        points = track([(2, 900, 7)])
        points += [
            GpsPoint(p.lat + 0.2, p.lon, timestamp=p.timestamp + 3300)
            for p in track([(2, 900, 7)], 2)
        ]
        activity = self.ride(points)
        self.assertEqual(self.process(activity), {"status": "done", "verified": True})
        legs = [call.args[1] for call in self.router.call_args_list]
        self.assertTrue(all(len(leg) == 2 for leg in legs))
        self.assertLess(max(haversine_m(a[1], a[0], b[1], b[0]) for a, b in legs), 1100)
        self.assertEqual(scan_activity_forensics(activity), [])

    def test_the_way_of_a_gap_may_not_be_claimed(self):
        points = track([(2, 900, 7)])
        points += [
            GpsPoint(p.lat + 0.2, p.lon, timestamp=p.timestamp + 3300)
            for p in track([(2, 900, 7)], 2)
        ]
        activity = self.ride(points, distance=recorded_distance_m(points) + 22_000)
        self.assertEqual(self.process(activity), {"status": "done", "verified": False})
        self.credit.assert_not_called()

    def test_points_so_rare_that_nothing_is_recorded(self):
        points = track([(100, 60, 7)])
        activity = self.ride(points, distance=40_000)
        self.assertFalse(self.process(activity).get("verified"))
        self.assertFalse(activity.is_verified)

    def test_a_cheated_ride_is_refused(self):
        points = track([(2, 900, 36)])
        self.assertIn("rejected", self.process(self.ride(points))["status"])
        self.router.assert_not_called()

    def test_without_the_times_nothing_is_decided(self):
        activity = self.ride(track(SHORT_RIDE), stored=False)
        self.assertEqual(self.process(activity)["reason"], "no_point_times")
        self.assertFalse(activity.is_verified)

    def test_without_the_router_the_route_stays_as_recorded(self):
        self.router.side_effect = None
        self.router.return_value = {"success": False, "error": "off"}
        activity = self.ride(track(SHORT_RIDE))
        activity.refresh_from_db()
        before = activity.route_path.coords
        self.assertEqual(self.process(activity), {"status": "done", "verified": False})
        self.assertEqual(activity.route_path.coords, before)

    def test_a_ride_the_road_does_not_confirm_keeps_its_route(self):
        def longer(sport, coords, **kwargs):
            answer = router(sport, coords, **kwargs)
            return {**answer, "brouter_distance": answer["brouter_distance"] * 1.5}

        self.router.side_effect = longer
        activity = self.ride(track(SHORT_RIDE))
        activity.refresh_from_db()
        before = activity.route_path.coords
        self.assertEqual(self.process(activity), {"status": "done", "verified": False})
        self.assertGreater(activity.verification_score, 0)
        self.assertEqual(activity.route_path.coords, before)
        self.credit.assert_not_called()

    def test_a_hidden_place_does_not_come_back(self):
        points = track(SHORT_RIDE)
        for answer in (router, lambda *_, **__: {"success": False, "error": "off"}):
            with self.subTest(answer), transaction.atomic():
                self.router.side_effect = answer
                activity = self.ride(points)
                hidden = points[300]
                PrivacyZone.objects.create(
                    user=self.user,
                    center=Point(hidden.lon, hidden.lat, srid=4326),
                    radius=300,
                )
                self.assertEqual(self.process(activity)["status"], "done")
                inside = [
                    place
                    for place in activity.route_path.coords
                    if haversine_m(hidden.lat, hidden.lon, place[1], place[0]) < 250
                ]
                self.assertLessEqual(len(inside), 1)  # the middle of the line that joins the ends
                transaction.set_rollback(True)

    def test_a_moderator_has_the_last_word(self):
        activity = self.ride(track(SHORT_RIDE), moderated_at=START, rejection_reason="OTHER")
        activity.save()
        self.queue.assert_not_called()
        self.assertEqual(self.process(activity)["reason"], "moderated")
        self.assertFalse(activity.is_verified)

    def test_a_moderator_decides_while_the_task_runs(self):
        activity = self.ride(track(SHORT_RIDE))

        def decide(*args, **kwargs):
            Activity.objects.filter(pk=activity.pk).update(moderated_at=START)
            return router(*args, **kwargs)

        self.router.side_effect = decide
        self.assertEqual(self.process(activity)["reason"], "decided_meanwhile")
        self.assertFalse(activity.is_verified)
        self.credit.assert_not_called()

    def test_a_slower_check_does_not_undo_a_faster_one(self):
        activity = self.ride(track(SHORT_RIDE))

        def slower(*args, **kwargs):
            self.router.side_effect = router
            self.assertTrue(process_activity_async(activity.pk)["verified"])
            return {"success": False, "error": "timeout"}

        self.router.side_effect = slower
        self.assertEqual(self.process(activity)["reason"], "decided_meanwhile")
        self.assertTrue(activity.is_verified)
        self.credit.assert_called_once()

    def test_two_copies_checked_at_once_are_credited_at_most_once(self):
        # The second copy is checked while the first one waits for the road, or for the last checks.
        for name in (
            "activities.services.BRouterService.validate_track",
            "activities.gpx_forensics.scan_activity_forensics",
        ):
            with self.subTest(name), transaction.atomic():
                self.credit.reset_mock()
                first = self.ride(track(SHORT_RIDE))
                owner = self.user
                self.user = User.objects.create_user(
                    username="copy", password="x", tenant=self.tenant
                )
                second = self.ride(track(SHORT_RIDE))
                self.user = owner
                checked = []

                def meanwhile(*args, **kwargs):
                    if not checked:
                        checked.append(True)
                        self.process(second)
                    return real(*args, **kwargs)

                real = router if "BRouter" in name else scan_activity_forensics
                with patch(name, side_effect=meanwhile):
                    self.process(first)
                self.assertTrue(checked)
                self.assertFalse(first.is_verified and second.is_verified)
                self.assertLessEqual(self.credit.call_count, 1)
                transaction.set_rollback(True)

    def test_refused_rides_are_checked_again_only_on_request(self):
        honest = self.ride(track(SHORT_RIDE))
        cheated = self.ride(track([(2, 900, 36)]))
        old = self.ride(track(SHORT_RIDE), stored=False)
        self.ride(track(SHORT_RIDE), moderated_at=START)
        self.queue.reset_mock()

        out = StringIO()
        call_command("reverify_rides", stdout=out)
        self.assertIn(f"{honest.pk}: the movement is fine", out.getvalue())
        self.assertIn(f"{cheated.pk}: ", out.getvalue())
        self.assertIn(f"{old.pk}: the times of the points are not stored", out.getvalue())
        self.assertEqual(len(out.getvalue().splitlines()), 4)
        self.queue.assert_not_called()

        call_command("reverify_rides", "--apply", stdout=StringIO())
        self.assertEqual([c.kwargs["args"] for c in self.queue.call_args_list], [[honest.pk]])
