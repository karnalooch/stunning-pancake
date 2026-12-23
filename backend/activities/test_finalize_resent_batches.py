"""Finishing a ride whose points arrived again under new batch ids (#538)."""

from datetime import timedelta
from unittest import skipUnless

from django.db import connection
from django.test import override_settings
from django.utils import timezone

from activities.route_reconciliation import SEQ_BLOCK
from activities.test_route_sync_after_finish import REAL_GEOS, _RideTestCase


def place(seq):
    return (round(21.0 + seq % SEQ_BLOCK * 0.001, 6), 52.0)


@skipUnless(REAL_GEOS, "needs real PostgreSQL/PostGIS")
@override_settings(SECURE_SSL_REDIRECT=False)
class FinalizeResentBatchesTest(_RideTestCase):
    def setUp(self):
        super().setUp()
        self.started = timezone.now()
        # The columns and the unique index of telemetry/schema.py that matter here.
        with connection.cursor() as cursor:
            cursor.execute(
                "CREATE TABLE IF NOT EXISTS gps_points (time timestamptz, activity_id bigint,"
                " user_id bigint, lat float8, lon float8, seq bigint)"
            )
            cursor.execute(
                "CREATE UNIQUE INDEX IF NOT EXISTS gps_points_activity_time_seq_uidx"
                " ON gps_points (activity_id, time, seq)"
            )
            cursor.execute(
                "CREATE TABLE IF NOT EXISTS telemetry_ingest_receipts (activity_id bigint,"
                " client_batch_id text, user_id bigint, point_count int, dropped_privacy int,"
                " max_seq bigint, payload_fingerprint text)"
            )
        self.batches = 0

    def send(self, first, last, *, dropped=(), fingerprint=None, late_s=0, points=None):
        """One batch as telemetry stores it: every point once, a receipt every time.

        ``points``: which points of the ride it holds, when the numbers are not theirs.
        """
        self.batches += 1
        with connection.cursor() as cursor:
            for seq in range(first, last + 1):
                if seq in dropped:
                    continue
                point = points[seq - first] if points else seq
                lon, lat = place(point)
                cursor.execute(
                    "INSERT INTO gps_points (time, activity_id, user_id, lat, lon, seq)"
                    " VALUES (%s, %s, %s, %s, %s, %s) ON CONFLICT DO NOTHING",
                    [
                        self.started + timedelta(seconds=point + late_s),
                        self.activity.id,
                        self.user.id,
                        lat,
                        lon,
                        seq,
                    ],
                )
            cursor.execute(
                "INSERT INTO telemetry_ingest_receipts (activity_id, client_batch_id, user_id,"
                " point_count, dropped_privacy, max_seq, payload_fingerprint)"
                " VALUES (%s, %s, %s, %s, %s, %s, %s)",
                [
                    self.activity.id,
                    f"batch-{self.batches}",
                    self.user.id,
                    last - first + 1,
                    len([seq for seq in dropped if first <= seq <= last]),
                    last,
                    fingerprint or f"fp-{first}-{last}",
                ],
            )

    def assert_finished_with(self, seqs):
        response = self.finish()
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["distance"], 1200)
        self.assertEqual(self.stored_coords(), [place(seq) for seq in seqs])

    def assert_refused(self, code, **body):
        response = self.finish(**body)
        self.assertEqual(response.status_code, 409, response.data)
        self.assertEqual(response.data["code"], code)
        self.activity.refresh_from_db()
        self.assertIsNone(self.activity.end_time)

    def test_middle_batch_sent_again(self):
        self.send(1, 2)
        self.send(3, 13)
        self.send(3, 13)
        self.send(14, 17)
        self.assert_finished_with(range(1, 18))

    def test_first_batch_sent_again(self):
        self.send(1, 4)
        self.send(1, 4)
        self.send(5, 8)
        self.assert_finished_with(range(1, 9))

    def test_last_batch_sent_again_twice(self):
        self.send(1, 4)
        self.send(5, 8)
        self.send(5, 8)
        self.send(5, 8)
        self.assert_finished_with(range(1, 9))

    def test_points_packed_into_other_batches(self):
        self.send(1, 5)
        self.send(3, 9)
        self.send(6, 12)
        self.assert_finished_with(range(1, 13))

    def test_small_batch_inside_a_large_one(self):
        self.send(1, 12)
        self.send(4, 6)
        self.send(13, 14)
        self.assert_finished_with(range(1, 15))

    def test_points_left_out_on_arrival_are_counted_once(self):
        self.send(1, 5, dropped=(4, 5))
        self.send(3, 8, dropped=(4, 5))
        self.send(3, 8, dropped=(4, 5))
        self.assert_finished_with((1, 2, 3, 6, 7, 8))

    def test_more_points_left_out_the_second_time(self):
        self.send(1, 6)
        self.send(1, 6, dropped=(2, 3))
        self.assert_finished_with(range(1, 7))

    def test_more_points_left_out_the_first_time(self):
        self.send(1, 6, dropped=(2, 3))
        self.send(1, 6)
        self.assert_finished_with(range(1, 7))

    def test_gap_is_refused_although_the_receipts_add_up(self):
        self.send(1, 3)
        self.send(1, 3)
        self.send(7, 9)
        self.assert_refused("sequence_range_incomplete")

        # The missing batch arrives: the same ride can be finished.
        self.send(4, 6)
        self.assert_finished_with(range(1, 10))

    def test_gap_after_overlapping_batches_is_refused(self):
        self.send(1, 10)
        self.send(2, 4)
        self.send(12, 14)
        self.assert_refused("sequence_range_incomplete")

    def test_start_of_the_ride_missing_is_refused(self):
        self.send(2, 5)
        self.send(2, 5)
        self.assert_refused("sequence_range_incomplete")

    def test_other_content_of_the_same_range_is_refused(self):
        self.send(1, 4)
        self.send(5, 8, fingerprint="one")
        self.send(5, 8, fingerprint="other")
        self.assert_refused("receipt_content_conflict")

    def test_other_points_are_left_out_the_second_time(self):
        self.send(1, 6, dropped=(2,))
        self.send(1, 6, dropped=(3,))
        self.assert_finished_with(range(1, 7))

    def test_numbers_used_again_for_later_points(self):
        # The phone forgot that it had sent 4-7 and gave the numbers to new points (#542).
        self.send(1, 3)
        self.send(4, 7)
        self.send(4, 6, late_s=60)
        self.send(7, 9, late_s=60)
        self.assert_finished_with((*range(1, 8), *range(4, 10)))

    def test_numbers_of_the_same_range_used_again(self):
        self.send(1, 3)
        self.send(4, 7)
        self.send(4, 7, late_s=60, fingerprint="later")
        self.send(4, 5, late_s=120)
        self.assert_finished_with((*range(1, 8), *range(4, 8), 4, 5))

    def test_batch_missing_after_numbers_were_used_again_is_refused(self):
        self.send(1, 3)
        self.send(4, 9)
        self.send(4, 5, late_s=60)
        self.send(8, 9, late_s=60)
        self.assert_refused("sequence_duplicate")

    def test_points_of_two_phones_at_once_are_refused(self):
        self.send(1, 4)
        self.send(1, 4, late_s=0.5, fingerprint="other phone")
        self.assert_refused("receipt_content_conflict")

    def test_blocks_of_numbers_after_restarts(self):
        first, second = 1_780_315_200 * SEQ_BLOCK, 1_780_315_900 * SEQ_BLOCK
        self.send(1, 5)
        self.send(first + 1, first + 4, dropped=(first + 1,), late_s=-first + 5)
        self.send(second + 1, second + 2, late_s=-second + 9)
        self.send(4, 5)
        response = self.finish()
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(len(self.stored_coords()), 10)

    NEW = 1_780_315_200 * SEQ_BLOCK

    def test_rest_of_a_batch_that_had_arrived_comes_under_new_numbers(self):
        # No answer came for 1-3, then point 2 was damaged on the phone (#577).
        self.send(1, 3)
        self.send(self.NEW + 1, self.NEW + 4, points=(1, 3, 4, 5))
        self.assert_finished_with(range(1, 6))

    def test_phone_goes_back_to_points_that_had_arrived(self):
        # A power loss took the note that 4 and 5 were sent, and the queue with it (#577).
        self.send(1, 3)
        self.send(4, 5)
        self.send(self.NEW + 1, self.NEW + 2, points=(4, 5))
        self.send(self.NEW + 3, self.NEW + 4, points=(6, 7))
        self.assert_finished_with(range(1, 8))

    def test_gap_or_other_content_is_refused_also_with_copies(self):
        self.send(1, 1)
        self.send(4, 5)
        self.send(self.NEW + 1, self.NEW + 2, points=(4, 5))
        self.assert_refused("sequence_range_incomplete")
        self.send(2, 3)
        self.send(2, 3, fingerprint="other")
        self.assert_refused("receipt_content_conflict")

    def test_gap_in_a_later_block_is_refused(self):
        for start in (2, 4):  # its beginning or its middle is missing
            with self.subTest(start=start):
                base = start * SEQ_BLOCK
                self.send(1, 5)
                if start == 4:
                    self.send(base + 1, base + 2, late_s=-base + 5)
                self.send(base + start, base + start + 1, late_s=-base + 5)
                self.assert_refused("sequence_range_incomplete")
                with connection.cursor() as cursor:
                    cursor.execute("DELETE FROM gps_points")
                    cursor.execute("DELETE FROM telemetry_ingest_receipts")

    def test_confirmed_point_that_is_not_stored_is_refused(self):
        self.send(1, 5)
        self.send(1, 5)
        self.send(4, 9)
        with connection.cursor() as cursor:
            cursor.execute(
                "DELETE FROM gps_points WHERE activity_id = %s AND seq = 7", [self.activity.id]
            )
        self.assert_refused("persisted_point_count_mismatch")

    def test_stored_point_without_a_receipt_is_refused(self):
        self.send(1, 5)
        self.send(1, 5)
        self.send(6, 7)
        with connection.cursor() as cursor:
            cursor.execute(
                "DELETE FROM telemetry_ingest_receipts WHERE activity_id = %s AND max_seq = 7",
                [self.activity.id],
            )
        self.assert_refused("persisted_point_count_mismatch")

    # A ride without a single point (#443). The bodies of the released apps, as they send them.
    OLDER_APPS = (
        {"distance": 0, "end_time": "2026-12-20T10:00:00.000Z"},
        {"distance": 0, "end_time": "2026-12-20T10:00:00.000Z", "ride_seconds": 20},  # 0.3.15
        {  # 0.3.16
            "distance": 0,
            "end_time": "2026-12-20T10:00:00.000Z",
            "ride_seconds": 20,
            "elevation_gain_m": 0,
        },
    )

    def test_a_ride_without_points_ends_when_the_phone_says_there_are_none(self):
        response = self.finish(distance=0, ride_seconds=20, no_points=True)
        self.assertEqual(response.status_code, 200, response.data)
        self.activity.refresh_from_db()
        self.assertIsNotNone(self.activity.end_time)
        self.assertEqual((self.activity.distance, self.stored_coords()), (0, None))
        # The answer was lost: the same request again, or one without the word, changes nothing.
        ended = self.activity.end_time
        for body in ({"no_points": True}, {}):
            self.assertEqual(self.finish(distance=0, **body).status_code, 200)
        self.activity.refresh_from_db()
        self.assertEqual(self.activity.end_time, ended)

    def test_a_ride_without_points_has_no_way_and_no_climb_whatever_is_sent(self):
        for distance in (4200, "far", None):
            with self.subTest(distance=distance):
                type(self.activity).objects.filter(pk=self.activity.pk).update(
                    end_time=None, distance=77, elevation_gain_m=None
                )
                response = self.finish(distance=distance, elevation_gain_m=350, no_points=True)
                self.assertEqual(response.status_code, 200, response.data)
                self.activity.refresh_from_db()
                self.assertEqual(
                    (self.activity.distance, self.activity.elevation_gain_m), (0, None)
                )

    def test_older_apps_get_the_same_answers_as_before(self):
        for body in self.OLDER_APPS:
            with self.subTest(body=body):
                self.assert_refused("telemetry_not_ready", **body)
        self.send(1, 5)
        self.assert_finished_with(range(1, 6))

    def test_a_ride_the_older_app_could_not_end_ends_after_its_update(self):
        self.assert_refused("telemetry_not_ready", **self.OLDER_APPS[2])
        self.assertEqual(self.finish(**self.OLDER_APPS[2], no_points=True).status_code, 200)

    def test_no_points_is_refused_when_even_one_is_here(self):
        for table in ("telemetry_ingest_receipts", "gps_points"):
            with self.subTest(left_without=table):
                self.send(1, 1)
                with connection.cursor() as cursor:
                    cursor.execute(f"DELETE FROM {table}")
                self.assert_refused("points_exist", distance=0, no_points=True)
                with connection.cursor() as cursor:
                    cursor.execute("DELETE FROM gps_points")
                    cursor.execute("DELETE FROM telemetry_ingest_receipts")

    def test_no_points_is_only_a_plain_true(self):
        for value in (False, None, 1, "true", "yes", [True], {"no": "points"}):
            with self.subTest(value=value):
                self.assert_refused("telemetry_not_ready", distance=0, no_points=value)
