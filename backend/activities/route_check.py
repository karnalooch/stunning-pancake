"""Does the road network confirm the recorded way (#971)?

The router is asked for the way between two recorded places at a time, about ``LEG_M``
apart, and its answer is compared with what was recorded between them. Every point is a few
metres off, so a router made to pass through all of them keeps changing to the road beside
and back, and its way comes out several times too long.

Where the road does not follow the recording, a shorter leg is tried: the router may have
chosen another street, or the place at the end was put on the wrong one.
"""

from __future__ import annotations

import math
import time
from collections.abc import Callable
from dataclasses import dataclass
from itertools import pairwise

from .signal_processing import EARTH_RADIUS_M, GpsPoint, haversine_m

LEG_M = 1000
MIN_LEG_M = 125
# The same distance from the road as in viterbi_matching.
NEAR_ROAD_M = 50
# One ride may not keep the worker for long, whatever its shape and however slow the router.
MAX_REQUESTS = 600
MAX_SECONDS = 120


@dataclass
class Leg:
    """The way found by the router."""

    distance_m: float
    line: list[tuple[float, float]]  # (lat, lon)


# The way between two points, or None when the network has none. Raises RouterUnavailable.
FindWay = Callable[[GpsPoint, GpsPoint], Leg | None]


class RouterUnavailable(Exception):
    """The router gave no answer, so nothing is known about the ride."""


@dataclass
class RoadCheck:
    recorded_m: float = 0.0
    # The differences of all legs added up: too long here does not make up for too short there.
    unconfirmed_m: float = 0.0
    requests: int = 0

    @property
    def ratio(self) -> float:
        return self.unconfirmed_m / self.recorded_m if self.recorded_m > 0 else 1.0


def _off_line_m(point: GpsPoint, line: list[tuple[float, float]]) -> float:
    """Metres from the point to the line; flat geometry is exact enough this close."""
    lat_m = math.radians(1) * EARTH_RADIUS_M
    lon_m = lat_m * math.cos(math.radians(point.lat))
    places = [((lon - point.lon) * lon_m, (lat - point.lat) * lat_m) for lat, lon in line]
    nearest = min(math.hypot(x, y) for x, y in places)
    for (ax, ay), (bx, by) in pairwise(places):
        dx, dy = bx - ax, by - ay
        length2 = dx * dx + dy * dy
        if length2:
            along = min(1.0, max(0.0, -(ax * dx + ay * dy) / length2))
            nearest = min(nearest, math.hypot(ax + along * dx, ay + along * dy))
    return nearest


def check_roads(
    parts: list[list[GpsPoint]],
    find_way: FindWay,
    tolerance: float,
    clock: Callable[[], float] = time.monotonic,
) -> RoadCheck:
    """Compare the recorded parts of a ride with the road network.

    ``tolerance`` only decides whether a shorter leg is tried. The verdict belongs to the
    caller, who compares ``ratio`` with it.
    """
    check = RoadCheck()
    deadline = clock() + MAX_SECONDS
    for part in parts:
        way = [0.0]
        for a, b in pairwise(part):
            way.append(way[-1] + haversine_m(a.lat, a.lon, b.lat, b.lon))
        check.recorded_m += way[-1]

        last = len(part) - 1
        start, wanted = 0, float(LEG_M)
        while start < last:
            end = start + 1
            while end < last and way[end] - way[start] < wanted:
                end += 1
            if way[last] - way[end] < MIN_LEG_M:
                end = last  # no leg of its own for the rest
            if check.requests >= MAX_REQUESTS or clock() > deadline:
                raise RouterUnavailable("the ride takes too long to check")
            check.requests += 1
            leg = find_way(part[start], part[end])

            recorded = way[end] - way[start]
            apart = recorded if leg is None else abs(leg.distance_m - recorded)
            as_long = leg is not None and apart <= tolerance * recorded
            shortest = wanted <= MIN_LEG_M
            follows = (as_long or (shortest and leg is not None)) and all(
                _off_line_m(p, leg.line) <= NEAR_ROAD_M for p in part[start : end + 1]
            )
            if not (as_long and follows) and not shortest:
                wanted = max(wanted / 2, MIN_LEG_M)
                continue
            check.unconfirmed_m += apart if follows else max(apart, recorded)
            start, wanted = end, float(LEG_M)
    return check
