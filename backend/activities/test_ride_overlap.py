"""One rider, one ride at a time, and no way to delete a ride (#962). All places are made up."""

import time
from dataclasses import replace
from datetime import timedelta
from threading import Thread
from types import SimpleNamespace
from unittest import skipUnless
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.contrib.gis.geos import LineString
from django.db import connection, transaction
from django.test import TestCase, TransactionTestCase, override_settings
from rest_framework.test import APIClient

from activities.models import Activity
from activities.moderation_views import apply_moderation_approve
from activities.ride_overlap import lock_rider, overlapping_ride
from activities.services import AntiCheatEngine
from activities.signal_processing import recorded_distance_m
from activities.tasks import process_activity_async
from activities.test_ride_times import SHORT_RIDE, START, router, track
from users.models import AuditLog, Tenant

User = get_user_model()

# Row locks need PostgreSQL and the stored route needs real GEOS (manage.py test).
REAL_GEOS = LineString.__module__.startswith("django.")
REAL_POSTGIS = REAL_GEOS and connection.vendor == "postgresql"


def ride_of(user, start_s=0, end_s=3600, **fields):
    """A finished ride of ``user`` from ``start_s`` to ``end_s`` after ``START``."""
    values = {
        "type": "BIKE",
        "start_time": START + timedelta(seconds=start_s),
        "end_time": None if end_s is None else START + timedelta(seconds=end_s),
        "distance": 1000.0,
        **fields,
    }
    return Activity.objects.create(user=user, tenant=user.tenant, **values)


def moderator_request(user):
    return SimpleNamespace(user=user, META={})


class _Rider:
    def set_up_rider(self):
        self.tenant = Tenant.objects.create(name="Overlap org")
        self.user = User.objects.create_user(username="rider", password="x", tenant=self.tenant)
        self.owner = User.objects.create_user(
            username="overlap_owner", password="x", role="GLOBAL_OWNER"
        )

    def start_patches(self, *targets):
        mocks = [patch(target).start() for target in targets]
        self.addCleanup(patch.stopall)
        return mocks


class OverlappingRideTest(_Rider, TestCase):
    def setUp(self):
        self.set_up_rider()

    def counted(self, start_s=0, end_s=3600, **fields):
        return ride_of(self.user, start_s, end_s, is_verified=True, **fields)

    def test_the_same_time_is_found(self):
        other = self.counted()
        self.assertEqual(overlapping_ride(ride_of(self.user)), other.pk)
        self.assertEqual(overlapping_ride(ride_of(self.user, 600, 1200)), other.pk)
        self.assertEqual(overlapping_ride(ride_of(self.user, -600, 7200)), other.pk)

    def test_more_than_a_minute_has_to_be_shared(self):
        other = self.counted(0, 3600)
        for start_s, end_s, found in (
            (3600, 7200, None),  # one after the other
            (3540, 7200, None),  # exactly a minute
            (3539, 7200, other.pk),
            (-3600, 60, None),
            (-3600, 61, other.pk),
        ):
            with self.subTest(start_s=start_s, end_s=end_s):
                self.assertEqual(overlapping_ride(ride_of(self.user, start_s, end_s)), found)

    def test_a_ride_of_a_minute_shares_no_more_than_that(self):
        self.counted(0, 3600)
        self.assertIsNone(overlapping_ride(ride_of(self.user, 100, 160)))
        short = self.counted(10_000, 10_030)
        self.assertNotEqual(overlapping_ride(ride_of(self.user, 9_000, 11_000)), short.pk)

    def test_only_a_counted_and_finished_ride_of_the_same_rider_counts(self):
        other = User.objects.create_user(username="other", password="x", tenant=self.tenant)
        ride_of(other, is_verified=True)
        ride_of(self.user)  # waits itself
        ride_of(self.user, moderated_at=START)  # rejected
        ride_of(self.user, end_s=None, is_verified=True)
        self.counted(external_source="STRAVA", external_id="1")  # in no shared view
        self.assertIsNone(overlapping_ride(ride_of(self.user)))

    def test_the_recorded_times_count_before_the_start_and_end(self):
        points = self.counted(
            0,
            0,
            recorded_from=START,
            recorded_to=START + timedelta(hours=1),
        )
        self.assertEqual(overlapping_ride(ride_of(self.user, 600, 1200)), points.pk)
        later = ride_of(
            self.user,
            600,
            1200,
            recorded_from=START + timedelta(hours=2),
            recorded_to=START + timedelta(hours=3),
        )
        self.assertIsNone(overlapping_ride(later))


@override_settings(SECURE_SSL_REDIRECT=False)
class NoDeleteTest(_Rider, TestCase):
    def setUp(self):
        self.set_up_rider()
        self.ride = ride_of(self.user, is_verified=True)
        self.url = f"/api/activities/sessions/{self.ride.pk}/"

    def test_no_role_can_delete_a_ride(self):
        others = [
            User.objects.create_user(username=role, password="x", tenant=self.tenant, role=role)
            for role in ("TENANT_ADMIN", "TENANT_MODERATOR")
        ]
        for user in (self.user, self.owner, *others):
            with self.subTest(role=user.role):
                client = APIClient()
                client.force_authenticate(user)
                self.assertEqual(client.delete(self.url).status_code, 405)
        self.assertTrue(Activity.objects.filter(pk=self.ride.pk).exists())

    def test_nobody_signed_out_can_either(self):
        self.assertEqual(APIClient().delete(self.url).status_code, 401)
        self.assertTrue(Activity.objects.filter(pk=self.ride.pk).exists())


@override_settings(SECURE_SSL_REDIRECT=False)
class MarkedRideTest(_Rider, TestCase):
    def setUp(self):
        self.set_up_rider()
        self.other = ride_of(self.user, is_verified=True)
        self.ride = ride_of(self.user, overlaps_activity_id=self.other.pk, verification_score=0.28)
        self.queue, self.credit = self.start_patches(
            "activities.tasks.process_activity_async.apply_async",
            "activities.leaderboard_credit.credit_verified_activity",
        )
        self.credit.return_value = True
        self.client = APIClient()

    def test_a_finished_ride_keeps_its_sport_and_start(self):
        self.client.force_authenticate(self.user)
        url = f"/api/activities/sessions/{self.ride.pk}/"
        later = (START + timedelta(days=1)).isoformat()
        for method, body in (
            ("patch", {"type": "RUN"}),
            ("patch", {"start_time": later}),
            ("put", {"type": "RUN", "start_time": later}),
            ("patch", {}),
        ):
            with self.subTest(method=method, body=body):
                response = getattr(self.client, method)(url, body, format="json")
                self.assertEqual(response.status_code, 200)
                self.ride.refresh_from_db()
                self.assertEqual((self.ride.type, self.ride.start_time), ("BIKE", START))
                self.assertEqual(self.ride.overlaps_activity_id, self.other.pk)
                self.assertFalse(self.ride.is_verified)
        self.queue.assert_not_called()

    def test_the_queue_says_why_it_waits(self):
        self.client.force_authenticate(self.owner)
        response = self.client.get("/api/activities/admin/moderation/queue/")
        rows = {row["activity_id"]: row for row in response.data["results"]}
        row = rows[self.ride.pk]
        self.assertEqual(row["reason"], "overlaps_own_ride")
        self.assertEqual(row["overlaps_activity_id"], self.other.pk)

    def test_the_list_of_anomalies_names_the_other_ride(self):
        rows = AntiCheatEngine.get_recent_anomalies(tenant_id=self.tenant.pk)
        self.assertIn(f"same time as ride #{self.other.pk}", rows[0]["description"])

    def test_a_moderator_may_count_it(self):
        self.client.force_authenticate(self.owner)
        response = self.client.post(f"/api/activities/admin/approve/{self.ride.pk}/")
        self.assertEqual(response.status_code, 200)
        self.ride.refresh_from_db()
        self.assertTrue(self.ride.is_verified)
        self.assertIsNone(self.ride.overlaps_activity_id)
        self.credit.assert_called_once()
        audit = AuditLog.objects.get(action="MODERATION_APPROVE")
        self.assertEqual(audit.details["overlaps_activity_id"], self.other.pk)

    def test_nothing_is_counted_when_the_rider_cannot_be_seen(self):
        self.client.force_authenticate(self.owner)
        with patch("activities.moderation_views.lock_rider", return_value=False):
            response = self.client.post(f"/api/activities/admin/approve/{self.ride.pk}/")
        self.assertEqual(response.status_code, 403)
        self.ride.refresh_from_db()
        self.assertFalse(self.ride.is_verified)
        self.credit.assert_not_called()


class _Verification(_Rider):
    """The worker task with the recorded points given to it."""

    def set_up_world(self):
        self.set_up_rider()
        self.points = {}
        redis, self.router, self.credit, self.queue, _, recorded = self.start_patches(
            "core.redis_cluster.get_redis",
            "activities.services.BRouterService.validate_track",
            "activities.leaderboard_credit.credit_verified_activity",
            "activities.tasks.process_activity_async.apply_async",
            "activities.tasks.generate_gpx_task.delay",
            "activities.ride_points.recorded_points",
        )
        redis.return_value.get.return_value = None
        self.router.side_effect = router
        recorded.side_effect = lambda activity: self.points.get(activity.pk)

    def recorded_ride(self, start_s=0, **fields):
        begin = START.timestamp() + start_s
        points = [replace(p, timestamp=begin + p.timestamp) for p in track(SHORT_RIDE)]
        values = {
            "end_s": start_s + points[-1].timestamp - begin,
            "distance": recorded_distance_m(points),
            "route_path": LineString([(p.lon, p.lat) for p in points], srid=4326),
            **fields,
        }
        activity = ride_of(self.user, start_s, **values)
        self.points[activity.pk] = points
        return activity

    def process(self, activity):
        result = process_activity_async(activity.pk)
        activity.refresh_from_db()
        return result


@skipUnless(REAL_GEOS, "needs real GEOS/PostGIS geometry")
@override_settings(SECURE_SSL_REDIRECT=False)
class OverlapVerificationTest(_Verification, TestCase):
    def setUp(self):
        self.set_up_world()

    def test_a_second_ride_of_the_same_time_waits_for_a_moderator(self):
        first, second = self.recorded_ride(), self.recorded_ride()
        self.assertTrue(self.process(first)["verified"])
        self.assertEqual(self.process(second), {"status": "done", "verified": False})
        self.assertEqual(second.overlaps_activity_id, first.pk)
        self.assertLessEqual(second.verification_score, 0.28)
        self.assertIsNone(second.moderated_at)
        self.credit.assert_called_once()

    def test_rides_one_after_the_other_are_both_counted(self):
        first = self.recorded_ride()
        second = self.recorded_ride(start_s=int((first.end_time - START).total_seconds()))
        self.assertTrue(self.process(first)["verified"])
        self.assertTrue(self.process(second)["verified"])
        self.assertIsNone(second.overlaps_activity_id)
        self.assertEqual(self.credit.call_count, 2)

    def test_the_time_of_a_ride_is_told_by_its_points(self):
        first = self.recorded_ride(end_s=0)
        self.assertTrue(self.process(first)["verified"])
        points = self.points[first.pk]
        self.assertEqual(first.recorded_from.timestamp(), points[0].timestamp)
        self.assertEqual(first.recorded_to.timestamp(), points[-1].timestamp)
        second = self.recorded_ride()
        self.assertFalse(self.process(second)["verified"])
        self.assertEqual(second.overlaps_activity_id, first.pk)

    def test_the_mark_stays_until_a_moderator_clears_it(self):
        first, second = self.recorded_ride(), self.recorded_ride()
        self.process(first)
        self.process(second)
        client = APIClient()
        client.force_authenticate(self.owner)
        response = client.post(
            f"/api/activities/admin/reject/{first.pk}/", {"reason": "OTHER"}, format="json"
        )
        self.assertEqual(response.status_code, 200)

        client.force_authenticate(self.user)
        response = client.patch(f"/api/activities/sessions/{second.pk}/", {}, format="json")
        self.assertEqual(response.status_code, 200)
        self.queue.assert_not_called()
        self.assertEqual(self.process(second)["reason"], "overlaps_own_ride")
        self.assertFalse(second.is_verified)
        self.credit.assert_called_once()

    def test_a_marked_ride_is_not_counted_by_a_run_that_started_before_the_mark(self):
        first, second = self.recorded_ride(), self.recorded_ride()

        def meanwhile(*args, **kwargs):
            Activity.objects.filter(pk=second.pk).update(overlaps_activity_id=first.pk)
            return router(*args, **kwargs)

        self.router.side_effect = meanwhile
        self.assertEqual(self.process(second)["reason"], "decided_meanwhile")
        self.assertFalse(second.is_verified)
        self.credit.assert_not_called()


@skipUnless(REAL_POSTGIS, "needs two real PostgreSQL connections")
class OverlapRaceTest(_Verification, TransactionTestCase):
    def setUp(self):
        self.set_up_world()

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
        self.fail("the second connection never waited for the rider's lock")

    def _while_held(self, decide, meanwhile):
        """Run ``meanwhile`` on a second connection while ``decide`` is not committed."""
        result = {}

        def run():
            try:
                result["value"] = meanwhile()
            except Exception as exc:  # surfaced in the main thread below
                result["error"] = exc
            finally:
                connection.close()

        worker = Thread(target=run, daemon=True)
        with transaction.atomic():
            decide()
            worker.start()
            self._wait_for_blocked_backend()
            self.assertNotIn("value", result)
        worker.join(20)
        self.assertNotIn("error", result)
        return result["value"]

    def test_the_verification_waits_for_an_approval_and_sees_it(self):
        first, second = self.recorded_ride(), self.recorded_ride()
        outcome = self._while_held(
            lambda: apply_moderation_approve(moderator_request(self.owner), first),
            lambda: process_activity_async(second.pk),
        )
        self.assertEqual(outcome, {"status": "done", "verified": False})
        second.refresh_from_db()
        self.assertEqual(second.overlaps_activity_id, first.pk)

    def test_an_approval_waits_for_the_rider(self):
        first, second = self.recorded_ride(), self.recorded_ride()

        def count_first():
            self.assertTrue(lock_rider(self.user.pk))
            Activity.objects.filter(pk=first.pk).update(is_verified=True)

        outcome = self._while_held(
            count_first,
            lambda: apply_moderation_approve(moderator_request(self.owner), second),
        )
        self.assertEqual(outcome["status"], "approved")
