"""The recorded way against a made-up road network (#971). All places are made up."""

import math
import random
from itertools import pairwise
from unittest.mock import patch

from django.test import SimpleTestCase

from activities import route_check
from activities.route_check import Leg, RouterUnavailable, check_roads
from activities.services import BRouterService
from activities.signal_processing import GpsPoint, haversine_m

LAT_M = 111_195
LON_M = LAT_M * math.cos(math.radians(52))
TOLERANCE = 0.15
JOINT_M = 500  # the road and the path beside it meet this often
BESIDE_M = 12


def point(x, y, second=0.0):
    return GpsPoint(52 + y / LAT_M, 21 + x / LON_M, timestamp=second)


def metres(p):
    return (p.lon - 21) * LON_M, (p.lat - 52) * LAT_M


def leg(places):
    line = [(p.lat, p.lon) for p in (point(x, y) for x, y in places)]
    return Leg(sum(math.dist(a, b) for a, b in pairwise(places)), line)


def two_roads(a, b):
    """A straight road with a path beside it. A place is put on the nearer of the two."""
    (ax, ay), (bx, by) = metres(a), metres(b)
    ay, by = (BESIDE_M if y > BESIDE_M / 2 else 0 for y in (ay, by))
    if ay == by:
        return leg([(ax, ay), (bx, by)])
    joints = (JOINT_M * n for n in range(-1, 20))
    joint = min(joints, key=lambda x: abs(ax - x) + abs(bx - x))
    return leg([(ax, ay), (joint, ay), (joint, by), (bx, by)])


def straight(a, b):
    return leg([metres(a), metres(b)])


def ridden(places, noise_m=0.0, seed=1):
    """The places as a phone records them: its error drifts slowly, it does not jump."""
    noise = random.Random(seed)
    dx = dy = 0.0
    points = []
    for i, (x, y) in enumerate(places):
        dx = 0.9 * dx + noise.gauss(0, noise_m * math.sqrt(1 - 0.9**2))
        dy = 0.9 * dy + noise.gauss(0, noise_m * math.sqrt(1 - 0.9**2))
        points.append(point(x + dx, y + dy, 2.0 * i))
    return points


def circle(length_m, laps, step_m=14):
    radius = length_m / (2 * math.pi)
    angles = (i * step_m / radius for i in range(int(laps * length_m / step_m) + 1))
    return [(radius * math.sin(a), radius * (1 - math.cos(a))) for a in angles]


class RoadCheckTest(SimpleTestCase):
    def ratio(self, places, find_way, **kwargs):
        return check_roads([ridden(places, **kwargs)], find_way, TOLERANCE).ratio

    def test_a_ride_with_a_path_beside_the_road(self):
        places = [(14 * i, 0) for i in range(300)]
        for seed in range(10):
            with self.subTest(seed=seed):
                ride = ridden(places, noise_m=5, seed=seed)
                # A router made to pass through every point goes back and forth.
                through_all = sum(two_roads(a, b).distance_m for a, b in pairwise(ride))
                recorded = sum(haversine_m(a.lat, a.lon, b.lat, b.lon) for a, b in pairwise(ride))
                self.assertGreater(through_all, (1 + 2 * TOLERANCE) * recorded)
                self.assertLess(check_roads([ride], two_roads, TOLERANCE).ratio, TOLERANCE)

    def test_a_ride_of_many_laps(self):
        radius = 1000 / (2 * math.pi)

        def lap_road(a, b):
            begin, end = (math.atan2(x, radius - y) for x, y in (metres(a), metres(b)))
            turn = math.remainder(end - begin, 2 * math.pi)  # the shorter way round
            angles = [begin + turn * i / 50 for i in range(51)]
            return leg([(radius * math.sin(t), radius * (1 - math.cos(t))) for t in angles])

        # Asked for a whole lap the router stays where it is, so shorter legs are needed.
        self.assertLess(self.ratio(circle(1000, 5), lap_road), 0.05)

    def test_a_way_there_and_back(self):
        there = [(14 * i, 0) for i in range(150)]
        self.assertLess(self.ratio(there + there[::-1], straight), 0.05)

    def test_a_short_cut_through_a_field(self):
        def around(a, b):
            (ax, ay), (bx, by) = metres(a), metres(b)
            return leg([(ax, ay), (bx, ay), (bx, by)])

        self.assertGreater(self.ratio([(10 * i, 10 * i) for i in range(200)], around), 0.3)

    def test_a_way_beside_the_road_and_as_long(self):
        def far_road(a, b):
            (ax, _), (bx, _) = metres(a), metres(b)
            return leg([(ax, -80), (bx, -80)])

        self.assertGreaterEqual(self.ratio([(14 * i, 0) for i in range(200)], far_road), 1)

    def test_circles_in_a_field_beside_a_road(self):
        def road(a, b):
            return leg([(metres(a)[0], 0), (metres(b)[0], 0)])

        self.assertGreater(self.ratio(circle(1000, 4), road), 0.5)

    def test_too_long_here_does_not_make_up_for_too_short_there(self):
        def uneven(a, b):
            way = straight(a, b)
            way.distance_m *= 1.2 if metres(a)[0] < 1995 else 0.8
            return way

        ratio = self.ratio([(10 * i, 0) for i in range(401)], uneven)
        self.assertAlmostEqual(ratio, 0.2, delta=0.01)

    def test_a_way_without_a_road_is_not_confirmed(self):
        def ends(a, b):
            return straight(a, b) if metres(b)[0] < 1505 else None

        ratio = self.ratio([(10 * i, 0) for i in range(201)], ends)
        self.assertGreaterEqual(ratio, 0.25)
        self.assertLess(ratio, 0.32)  # the leg over the end of the road is not confirmed either

    def test_nothing_recorded_is_not_confirmed(self):
        self.assertGreaterEqual(check_roads([], straight, TOLERANCE).ratio, 1)

    def test_one_ride_may_not_ask_for_ever(self):
        places = [(14 * i, 0) for i in range(300)]
        with patch.object(route_check, "MAX_REQUESTS", 3), self.assertRaises(RouterUnavailable):
            self.ratio(places, straight)
        seconds = iter(range(0, 10_000, 50))
        with self.assertRaises(RouterUnavailable):
            check_roads([ridden(places)], straight, TOLERANCE, clock=lambda: next(seconds))


class FindWayTest(SimpleTestCase):
    A, B = point(0, 0), point(500, 0)

    def find(self, answer):
        with patch.object(BRouterService, "validate_track", return_value=answer) as ask:
            way = BRouterService.find_way("BIKE", self.A, self.B)
        self.assertIs(ask.call_args.kwargs["cached"], False)
        return way

    def test_the_way_found(self):
        way = self.find({"success": True, "brouter_distance": "510", "coordinates": [(52, 21)]})
        self.assertEqual(way, Leg(510.0, [(52, 21)]))

    def test_no_road_is_an_answer(self):
        nowhere = BRouterService.classify_error("no track found at pass=0", 400)
        self.assertIsNone(self.find({"success": False, "classification": nowhere}))
        self.assertIsNone(self.find({"success": False, "raw_data": {}}))

    def test_no_answer_says_nothing_about_the_places(self):
        failed = BRouterService.classify_error("timeout for /brouter?lonlats=21.0,52.0", 0)
        for answer in (
            {"success": False, "error": "lonlats=21.0,52.0", "classification": failed},
            {"success": False, "error": "non-JSON response"},
        ):
            with self.assertRaises(RouterUnavailable) as raised:
                self.find(answer)
            self.assertNotIn("52", str(raised.exception))

    def test_places_of_a_rider_are_not_cached(self):
        with (
            patch("core.redis_cluster.get_redis") as redis,
            patch.object(BRouterService, "_http") as http,
        ):
            http.return_value.get.return_value.status_code = 200
            http.return_value.get.return_value.json.return_value = {
                "features": [
                    {
                        "geometry": {"type": "LineString", "coordinates": [[21, 52], [21.01, 52]]},
                        "properties": {"track-length": "700"},
                    }
                ]
            }
            self.assertEqual(BRouterService.find_way("BIKE", self.A, self.B).distance_m, 700)
        redis.return_value.get.assert_not_called()
        redis.return_value.setex.assert_not_called()
