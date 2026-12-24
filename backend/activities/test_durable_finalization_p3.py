"""P3 durable telemetry reconciliation/finalization contract tests."""

from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from django.contrib.auth import get_user_model
from django.contrib.gis.geos import LineString
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from activities.durable_finalize import elevation_gain
from activities.models import Activity
from activities.route_reconciliation import (
    SEQ_BLOCK,
    RouteReconciliationPending,
    _summarize_receipt_rows,
    reconcile_activity_route,
)

User = get_user_model()


class RouteReconciliationContractTest(TestCase):
    def setUp(self):
        self.activity = SimpleNamespace(id=17, user_id=9, user=SimpleNamespace(id=9))

    @staticmethod
    def at(second):
        return datetime(2026, 12, 20, 8, 0, second, tzinfo=UTC)

    def route_of(self, receipts, rows):
        """The route of stored rows (number, second, thousandth of a degree east)."""
        cursor = MagicMock()
        cursor.__enter__.return_value = cursor
        # As the database gives them: by time, then by number.
        stored = [
            (seq, 21 + east / 1000, 52.0, self.at(second))
            for seq, second, east in sorted(rows, key=lambda row: (row[1], row[0]))
        ]
        cursor.fetchall.side_effect = [receipts, stored]
        with (
            patch("activities.route_reconciliation.connection.cursor", return_value=cursor),
            patch(
                "activities.route_reconciliation.PrivacyService.mask_track",
                side_effect=lambda _user, path: path,
            ),
        ):
            route = reconcile_activity_route(self.activity)
        return [round((lon - 21) * 1000) for lon, _ in route.coords]

    def test_points_stored_again_under_new_numbers_count_once(self):
        new = 1_797_667_300 * SEQ_BLOCK
        seen = [(i, i, i) for i in range(1, 6)]
        # The batch 1-3 arrived without an answer and point 2 was damaged on the phone.
        batch = [(new + 1, 1, 1), (new + 2, 3, 3), (new + 3, 4, 4), (new + 4, 5, 5)]
        self.assertEqual(
            self.route_of([(3, 0, 3, "a"), (4, 0, new + 4, "b")], seen[:3] + batch),
            [1, 2, 3, 4, 5],
        )
        # Everything had arrived, and the phone went back to a state with 4 and 5 unsent.
        back = [(new + 1, 4, 4), (new + 2, 5, 5), (new + 3, 6, 6), (new + 4, 7, 7)]
        self.assertEqual(
            self.route_of([(5, 0, 5, "a"), (4, 0, new + 4, "b")], seen + back),
            [1, 2, 3, 4, 5, 6, 7],
        )

    def test_only_the_same_time_and_place_make_a_copy(self):
        new = 1_797_667_300 * SEQ_BLOCK
        receipts = [(3, 0, 3, "a"), (2, 0, new + 2, "b")]
        rows = [(1, 1, 1), (2, 2, 2), (3, 3, 3)]
        self.assertEqual(  # standing in one place
            self.route_of(receipts, [*rows, (new + 1, 4, 3), (new + 2, 5, 3)]), [1, 2, 3, 3, 3]
        )
        self.assertEqual(  # the same second, another place
            self.route_of(receipts, [*rows, (new + 1, 3, 4), (new + 2, 4, 5)]), [1, 2, 3, 4, 5]
        )

    def test_a_copy_does_not_stand_in_for_a_missing_point(self):
        new = 1_797_667_300 * SEQ_BLOCK
        copies = [(new + 1, 1, 1), (new + 2, 3, 3)]
        for receipts, rows, code in (
            # Number 2 was confirmed, and it is gone.
            (
                [(3, 0, 3, "a"), (2, 0, new + 2, "b")],
                [(1, 1, 1), (3, 3, 3)],
                "persisted_point_count_mismatch",
            ),
            # The original 3 is gone; its copy is not proof of it.
            (
                [(3, 0, 3, "a"), (2, 0, new + 2, "b")],
                [(1, 1, 1), (2, 2, 2)],
                "persisted_point_count_mismatch",
            ),
            # Numbers 2 and 3 never came.
            (
                [(1, 0, 1, "a"), (1, 0, 4, "c"), (2, 0, new + 2, "b")],
                [(1, 1, 1), (4, 4, 4)],
                "sequence_range_incomplete",
            ),
            # The same numbers with other points.
            (
                [(3, 0, 3, "a"), (3, 0, 3, "other"), (2, 0, new + 2, "b")],
                [(1, 1, 1), (2, 2, 2), (3, 3, 3)],
                "receipt_content_conflict",
            ),
        ):
            with self.subTest(code=code), self.assertRaises(RouteReconciliationPending) as ctx:
                self.route_of(receipts, rows + copies)
            self.assertEqual(ctx.exception.reconciliation_code, code)

    def test_receipt_ranges_prove_exact_sequence_including_privacy_drops(self):
        summary = _summarize_receipt_rows(
            [
                (2, 1, 2, "a" * 64),
                (2, 2, 4, "b" * 64),
            ]
        )

        self.assertEqual(summary, [(1, 2, 1, 1, 1), (3, 4, 2, 1, 1)])

    def test_receipt_ranges_reject_overlap_gap_even_when_count_equals_max_seq(self):
        # Aggregate-only validation would see 4 points and max_seq=4 and pass.
        # The actual ranges are [1,2], [2], [4]: seq=2 overlaps and seq=3 is absent.
        with self.assertRaises(RouteReconciliationPending) as ctx:
            _summarize_receipt_rows(
                [
                    (2, 0, 2, "a" * 64),
                    (1, 1, 2, "b" * 64),
                    (1, 1, 4, "c" * 64),
                ]
            )

        self.assertEqual(ctx.exception.reconciliation_code, "sequence_range_incomplete")

    def test_receipt_ranges_fail_closed_without_payload_fingerprint(self):
        with self.assertRaises(RouteReconciliationPending) as ctx:
            _summarize_receipt_rows([(1, 0, 1, None)])

        self.assertEqual(ctx.exception.reconciliation_code, "receipt_identity_unverifiable")

    @patch("activities.route_reconciliation.PrivacyService.mask_track")
    @patch("activities.route_reconciliation._load_durable_points")
    @patch("activities.route_reconciliation._load_receipt_rows")
    def test_rebuilds_route_when_receipts_cover_full_sequence(
        self,
        receipt_rows,
        durable_points,
        mask_track,
    ):
        receipt_rows.return_value = [(2, 0, 2, "a" * 64), (2, 1, 4, "b" * 64)]
        durable_points.return_value = [
            (1, 21.0, 52.0, self.at(1)),
            (2, 21.01, 52.01, self.at(2)),
            (4, 21.03, 52.03, self.at(4)),
        ]
        mask_track.side_effect = lambda _user, path: path

        route = reconcile_activity_route(self.activity)

        self.assertIsNotNone(route)
        self.assertEqual(route.num_coords, 3)
        self.assertEqual(list(route.coords)[-1], (21.03, 52.03))

    @patch("activities.route_reconciliation._load_receipt_rows")
    def test_rejects_missing_sequence_range(self, receipt_rows):
        receipt_rows.return_value = [(2, 0, 2, "a" * 64), (1, 0, 4, "b" * 64)]

        with self.assertRaises(RouteReconciliationPending) as ctx:
            reconcile_activity_route(self.activity)

        self.assertEqual(ctx.exception.status_code, 409)
        self.assertEqual(ctx.exception.reconciliation_code, "sequence_range_incomplete")

    @patch("activities.route_reconciliation._load_durable_points")
    @patch("activities.route_reconciliation._load_receipt_rows")
    def test_rejects_receipt_to_row_count_mismatch(self, receipt_rows, durable_points):
        receipt_rows.return_value = [(4, 1, 4, "a" * 64)]
        durable_points.return_value = [
            (1, 21.0, 52.0, self.at(1)),
            (2, 21.01, 52.01, self.at(2)),
        ]

        with self.assertRaises(RouteReconciliationPending) as ctx:
            reconcile_activity_route(self.activity)

        self.assertEqual(ctx.exception.reconciliation_code, "persisted_point_count_mismatch")

    @patch("activities.route_reconciliation._load_durable_points")
    @patch("activities.route_reconciliation._load_receipt_rows")
    def test_privacy_only_ride_returns_no_route_without_fabrication(
        self,
        receipt_rows,
        durable_points,
    ):
        receipt_rows.return_value = [(3, 3, 3, "a" * 64)]
        durable_points.return_value = []

        self.assertIsNone(reconcile_activity_route(self.activity))


@override_settings(SECURE_SSL_REDIRECT=False)
class DurableFinalizeEndpointTest(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username="durable-finalize-user",
            email="durable@example.com",
            password="testpass123",
        )
        self.other = User.objects.create_user(
            username="durable-finalize-other",
            email="durable-other@example.com",
            password="testpass123",
        )
        self.activity = Activity.objects.create(
            user=self.user,
            type="BIKE",
            start_time=timezone.now(),
        )
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.url = f"/api/activities/sessions/{self.activity.id}/finalize-durable/"

    @patch("activities.durable_finalize.reconcile_activity_route")
    def test_finalizes_only_after_reconciliation_and_is_idempotent(self, reconcile):
        reconcile.return_value = LineString(
            [(21.0, 52.0), (21.01, 52.01), (21.02, 52.02)],
            srid=4326,
        )

        first = self.client.post(self.url, {"distance": 1200}, format="json")
        self.assertEqual(first.status_code, 200)
        self.assertTrue(first.data["telemetry_reconciled"])

        self.activity.refresh_from_db()
        self.assertIsNotNone(self.activity.end_time)
        self.assertEqual(self.activity.route_path.num_coords, 3)

        second = self.client.post(self.url, {"distance": 1200}, format="json")
        self.assertEqual(second.status_code, 200)
        self.assertEqual(reconcile.call_count, 1)

    @patch("activities.durable_finalize.reconcile_activity_route")
    def test_other_user_cannot_finalize_activity(self, reconcile):
        self.client.force_authenticate(self.other)

        response = self.client.post(self.url, {"distance": 1200}, format="json")

        self.assertEqual(response.status_code, 404)
        reconcile.assert_not_called()


@override_settings(SECURE_SSL_REDIRECT=False)
@patch("activities.durable_finalize.reconcile_activity_route", return_value=None)
class RideTimeWithoutPausesTest(TestCase):
    """The phone knows the pauses: its ride time is the one of the saved ride (#617)."""

    def setUp(self):
        self.user = User.objects.create_user(
            username="ride-time-user", email="ride-time@example.com", password="testpass123"
        )
        self.start = timezone.now() - timedelta(hours=2)
        self.ride = Activity.objects.create(user=self.user, type="BIKE", start_time=self.start)
        self.client = APIClient()
        self.client.force_authenticate(self.user)

    def finalize(self, **body):
        response = self.client.post(
            f"/api/activities/sessions/{self.ride.id}/finalize-durable/",
            {
                "distance": 10000,
                "end_time": (self.start + timedelta(hours=1)).isoformat(),
                **body,
            },
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.ride.refresh_from_db()
        return response.data["duration"], response.data.get("duration_without_pauses")

    def test_ride_time_from_the_phone_is_saved_next_to_start_and_end(self, _route):
        self.assertEqual(self.finalize(ride_seconds=2400), (2400.0, True))
        self.assertEqual(self.ride.start_time, self.start)
        self.assertEqual(self.ride.end_time, self.start + timedelta(hours=1))
        self.assertFalse(self.ride.is_verified)
        for url in ("/api/activities/sessions/", f"/api/activities/sessions/{self.ride.id}/"):
            data = self.client.get(url).data
            rows = data if isinstance(data, list) else data.get("results", [data])
            row = rows[0]
            self.assertEqual((row["duration"], row.get("duration_without_pauses")), (2400.0, True))

    def test_a_repeated_end_changes_nothing(self, _route):
        self.finalize(ride_seconds=2400)
        self.assertEqual(self.finalize(ride_seconds=10), (2400.0, True))

    def test_an_older_app_ends_its_ride_as_before(self, _route):
        self.assertEqual(self.finalize(), (3600.0, False))

    def test_an_empty_ride_closed_without_its_time_has_none(self, _route):
        self.assertEqual(self.finalize(no_points=True, end_time=None), (0.0, True))

    def test_the_whole_time_and_none_are_allowed(self, _route):
        self.assertEqual(self.finalize(ride_seconds=3600), (3600.0, True))

    def test_an_end_before_the_start_is_saved_as_the_start(self, _route):
        # An app whose phone clock was set back during the ride (#772, #875). A ride time above 0
        # does not fit between such a start and end, so it is left out; the ride still ends.
        before = (self.start - timedelta(minutes=30)).isoformat()
        for body, saved in (
            ({"ride_seconds": 0}, (0.0, True)),
            ({}, (0.0, False)),
            ({"ride_seconds": 600}, (0.0, False)),
        ):
            with self.subTest(body=body):
                Activity.objects.filter(pk=self.ride.pk).update(end_time=None, duration=None)
                self.assertEqual(self.finalize(end_time=before, **body), saved)
                self.assertEqual(self.ride.end_time, self.start)
                self.assertEqual(self.ride.start_time, self.start)

    def test_a_repeated_end_does_not_move_the_end(self, _route):
        before = (self.start - timedelta(minutes=30)).isoformat()
        for first, saved in (
            (before, self.start),
            ((self.start + timedelta(hours=1)).isoformat(), self.start + timedelta(hours=1)),
        ):
            with self.subTest(first=first):
                Activity.objects.filter(pk=self.ride.pk).update(end_time=None, duration=None)
                self.finalize(end_time=first)
                self.finalize(end_time=(self.start + timedelta(minutes=90)).isoformat())
                self.assertEqual(self.ride.end_time, saved)

    def test_a_wrong_value_is_left_out_and_the_ride_still_ends(self, _route):
        for wrong in (-1, 3601, 10**400, "2400", "abc", True, None, [2400], {"s": 1}):
            with self.subTest(wrong=str(wrong)[:20]):
                Activity.objects.filter(pk=self.ride.pk).update(end_time=None, duration=None)
                self.assertEqual(self.finalize(ride_seconds=wrong), (3600.0, False))


@override_settings(SECURE_SSL_REDIRECT=False)
@patch("activities.durable_finalize.reconcile_activity_route", return_value=None)
class ElevationGainTest(TestCase):
    """The climb is counted on the phone; the server keeps what it gets with the end (#638)."""

    def setUp(self):
        self.user = User.objects.create_user(
            username="elevation-user", email="elevation@example.com", password="testpass123"
        )
        self.start = timezone.now() - timedelta(hours=2)
        self.ride = Activity.objects.create(user=self.user, type="BIKE", start_time=self.start)
        self.client = APIClient()
        self.client.force_authenticate(self.user)

    def finalize(self, **body):
        response = self.client.post(
            f"/api/activities/sessions/{self.ride.id}/finalize-durable/",
            {
                "distance": 10000,
                "end_time": (self.start + timedelta(hours=1)).isoformat(),
                **body,
            },
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.ride.refresh_from_db()
        self.assertIsNotNone(self.ride.end_time)
        self.assertEqual(self.ride.distance, 10000)
        self.assertEqual(response.data["elevation_gain_m"], self.ride.elevation_gain_m)
        return self.ride.elevation_gain_m

    def test_it_is_saved_and_given_back_with_the_ride(self, _route):
        self.assertEqual(self.finalize(elevation_gain_m=103.4, ride_seconds=2400), 103.4)
        self.assertEqual(self.ride.duration, timedelta(seconds=2400))
        for url in (
            "/api/activities/sessions/",
            f"/api/activities/sessions/{self.ride.id}/",
            f"/api/activities/sessions/{self.ride.id}/detail/",
        ):
            data = self.client.get(url).data
            rows = data if isinstance(data, list) else data.get("results", [data])
            self.assertEqual(rows[0]["elevation_gain_m"], 103.4, url)

    def test_a_flat_ride_is_known_to_be_flat(self, _route):
        self.assertEqual(self.finalize(elevation_gain_m=0), 0)

    def test_an_older_app_ends_its_ride_as_before(self, _route):
        self.assertIsNone(self.finalize())

    def test_a_repeated_end_neither_changes_nor_clears_it(self, _route):
        self.finalize(elevation_gain_m=103.4)
        for again in ({}, {"elevation_gain_m": None}, {"elevation_gain_m": 7}):
            with self.subTest(again=again):
                self.assertEqual(self.finalize(**again), 103.4)

    def test_a_wrong_value_is_left_out_and_the_ride_still_ends(self, _route):
        for wrong in (-1, 50001, 10**400, "103", "abc", True, None, [103], {"m": 1}):
            with self.subTest(wrong=str(wrong)[:20]):
                Activity.objects.filter(pk=self.ride.pk).update(end_time=None)
                self.assertIsNone(self.finalize(elevation_gain_m=wrong))

    def test_nan_and_infinity_are_left_out(self, _route):
        for wrong in ("NaN", "Infinity", "-Infinity", "1e999"):
            self.assertIsNone(elevation_gain(float(wrong)))

    def test_only_the_end_of_the_ride_writes_it(self, _route):
        self.finalize(elevation_gain_m=103.4)
        for send in (self.client.patch, self.client.put):
            send(
                f"/api/activities/sessions/{self.ride.id}/",
                {"elevation_gain_m": 9999, "type": "BIKE", "start_time": self.start.isoformat()},
                format="json",
            )
            self.ride.refresh_from_db()
            self.assertEqual(self.ride.elevation_gain_m, 103.4)
