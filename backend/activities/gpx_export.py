"""On-demand GPX 1.1 export of a ride.

With the recorded time of every point (from ``gps_points``, kept for 30 days) training
services accept the file as a completed ride. Without it only the route is left.
"""

from __future__ import annotations

import xml.etree.ElementTree as ET
from bisect import bisect_left
from collections.abc import Iterable, Sequence
from datetime import UTC, datetime
from itertools import accumulate, groupby
from typing import NamedTuple
from xml.dom import minidom

from django.contrib.gis.geos import LineString
from django.db import DatabaseError, connection, transaction
from django.utils import timezone

from .route_reconciliation import (
    ReceiptRange,
    RouteReconciliationPending,
    _load_receipt_rows,
    _split_runs,
    _summarize_receipt_rows,
    _verify_points,
    _without_copies,
)
from .signal_processing import GAP_BREAK_S

GPX_NS = "http://www.topografix.com/GPX/1/1"
GPX_TYPES = {"BIKE": "cycling", "RUN": "running", "WALK": "walking"}


class TimedPoint(NamedTuple):
    seq: int
    time: datetime
    lon: float
    lat: float
    altitude: float | None = None  # not known
    accuracy: float | None = None  # in metres; None: not known


def _utc(moment: datetime) -> str:
    return moment.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"


def _build(
    segments: Iterable[Iterable[tuple[float, float, datetime | None, float | None]]],
    *,
    track_name: str,
    activity_type: str,
    created: str,
    simulated: bool = False,
) -> ET.Element:
    root = ET.Element("gpx", attrib={"version": "1.1", "creator": "4VELO", "xmlns": GPX_NS})
    meta = ET.SubElement(root, "metadata")
    ET.SubElement(meta, "name").text = track_name
    ET.SubElement(meta, "time").text = created
    if simulated:
        ext = ET.SubElement(meta, "extensions")
        ET.SubElement(ext, "simulated").text = "true"

    trk = ET.SubElement(root, "trk")
    ET.SubElement(trk, "name").text = track_name
    ET.SubElement(trk, "type").text = activity_type
    for segment in segments:
        seg = ET.SubElement(trk, "trkseg")
        for lon, lat, moment, altitude in segment:
            pt = ET.SubElement(seg, "trkpt", attrib={"lat": f"{lat:.6f}", "lon": f"{lon:.6f}"})
            if altitude is not None:  # the schema wants it before the time
                ET.SubElement(pt, "ele").text = f"{altitude:.1f}"
            if moment is not None:
                ET.SubElement(pt, "time").text = _utc(moment)
    return root


def linestring_to_gpx(
    route_path: LineString,
    *,
    track_name: str = "4VELO Activity",
    activity_type: str = "other",
    simulated: bool = False,
    segments: Sequence[Sequence[tuple[float, float]]] | None = None,
) -> str:
    """Build GPX 1.1 XML from a WGS84 LineString (x=lon, y=lat). The points have no time.

    ``segments`` are the parts of the route to write instead of the whole of it.
    """
    if route_path is None or route_path.num_coords < 2:
        raise ValueError("route_path must contain at least two coordinates")

    root = _build(
        [
            [(lon, lat, None, None) for lon, lat, *_ in part]
            for part in ([route_path.coords] if segments is None else segments)
        ],
        track_name=track_name,
        activity_type=activity_type,
        created=timezone.now().strftime("%Y-%m-%dT%H:%M:%SZ"),
        simulated=simulated,
    )
    rough = ET.tostring(root, encoding="unicode")
    return minidom.parseString(rough).toprettyxml(indent="  ", encoding=None).strip()


def timed_segments_to_gpx(
    segments: Sequence[Sequence[TimedPoint]], *, track_name: str, activity_type: str
) -> bytes:
    """GPX 1.1 of a completed ride, in UTF-8 and declared so."""
    root = _build(
        [[(p.lon, p.lat, p.time, p.altitude) for p in segment] for segment in segments],
        track_name=track_name,
        activity_type=activity_type,
        created=_utc(segments[0][0].time),
    )
    return ET.tostring(root, encoding="UTF-8", xml_declaration=True)


def _millis(point: TimedPoint) -> int:
    return round(point.time.timestamp() * 1000)


def _rising(rows: Sequence[TimedPoint], indexes: Sequence[int]) -> list[int]:
    """The longest part of ``indexes`` whose times strictly rise.

    One wrong time (a changed phone clock) costs one point, not the rest of the ride.
    """
    tails: list[int] = []  # last time of the best run of each length
    ends: list[int] = []
    previous: dict[int, int | None] = {}
    for index in indexes:
        moment = _millis(rows[index])
        place = bisect_left(tails, moment)
        previous[index] = ends[place - 1] if place else None
        tails[place : place + 1] = [moment]
        ends[place : place + 1] = [index]
    result: list[int] = []
    current = ends[-1] if ends else None
    while current is not None:
        result.append(current)
        current = previous[current]
    return result[::-1]


def split_segments(
    rows: Sequence[TimedPoint],
    public: Sequence[bool],
    start_time: datetime,
    *,
    none_dropped: bool = False,
) -> list[list[TimedPoint]]:
    """Public points from the start of the ride on, split where the line would be made up.

    A new segment begins after a hidden point, after points missing from the stored
    sequence (dropped for privacy on arrival) and after a silence of ``GAP_BREAK_S``.
    Where the numbering starts anew (the app was restarted) the numbers do not tell whether
    points are missing, so the line goes on only when ``none_dropped`` in the whole ride.
    A segment of one point draws nothing and can break an import, so it is left out.
    """
    kept = _rising(rows, [i for i, p in enumerate(rows) if public[i] and p.time >= start_time])
    restarts = set(accumulate(len(run) for run in _split_runs([p.seq for p in rows])))
    follows = [
        none_dropped if i in restarts else i > 0 and p.seq == rows[i - 1].seq + 1
        for i, p in enumerate(rows)
    ]
    segments: list[list[TimedPoint]] = []
    before: int | None = None
    for index in kept:
        point = rows[index]
        joined = False
        if before is not None:
            last = rows[before]
            joined = (
                all(public[before:index])
                and (point.time - last.time).total_seconds() <= GAP_BREAK_S
                and all(follows[before + 1 : index + 1])
            )
        if joined:
            segments[-1].append(point)
        else:
            segments.append([point])
        before = index
    return [segment for segment in segments if len(segment) > 1]


def load_timed_points(activity) -> list[TimedPoint]:
    """Stored points of this ride of its owner. Raises ``DatabaseError`` when unavailable.

    In the order of the ride, as in ``_load_durable_points``: by number, or by time when an
    older app gave some numbers twice.
    """
    with transaction.atomic(), connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT seq, time, lon, lat, altitude_m, accuracy_m
            FROM gps_points
            WHERE activity_id = %s AND user_id = %s AND seq IS NOT NULL
            ORDER BY time ASC, seq ASC
            """,
            [activity.id, activity.user_id],
        )
        rows = [TimedPoint(*row) for row in cursor.fetchall()]
    if len({p.seq for p in rows}) == len(rows):
        rows.sort(key=lambda p: p.seq)
    return rows


def load_receipts(activity) -> list[tuple]:
    """Confirmed batches of this ride. Raises ``DatabaseError`` when unavailable."""
    try:
        with transaction.atomic():
            return _load_receipt_rows(activity)
    except RouteReconciliationPending as exc:  # its only reason is the database
        raise DatabaseError("telemetry receipts unavailable") from exc


def proven_ranges(
    rows: Sequence[TimedPoint], receipts: Sequence[tuple]
) -> list[ReceiptRange] | None:
    """What the batches confirm, or None unless every point they confirm is still stored.

    The rules are those of finishing a ride, so a ride that could be finished is whole here
    until its points are deleted.
    """
    try:
        ranges = _summarize_receipt_rows(list(receipts))
        _verify_points(ranges, [p.seq for p in rows])
    except RouteReconciliationPending:
        return None
    return ranges or None


def public_route(activity) -> list[list[tuple[float, float]]]:
    """The stored route without what is private today, cut where something was hidden."""
    from .ride_sources import is_imported_file
    from .services import PrivacyService

    coords = [(coord[0], coord[1]) for coord in activity.route_path.coords]
    # A file ride is held to the limit of its line, as at import.
    imported = is_imported_file(activity)
    outside = PrivacyService.line_points_outside if imported else PrivacyService.visible_points
    visible = outside(activity.user, coords)
    parts = groupby(zip(coords, visible, strict=True), key=lambda pair: pair[1])
    runs = [[coord for coord, _ in part] for shown, part in parts if shown]
    runs = [run for run in runs if len(run) > 1]
    # A zone made after the import may lie between two points of a file: then no route.
    if imported and any(PrivacyService.line_enters_zone(activity.user, run) for run in runs):
        return []
    return runs


def timed_track(activity) -> list[list[TimedPoint]] | None:
    """Segments of the ride with recorded times, or None when some of the times are gone.

    Only for the owner of the ride. A point gets in when it is outside the owner's privacy
    zones of today. ``route_path`` is not consulted: it is simplified when saved, so its
    points are not all the recorded ones.
    """
    from .services import PrivacyService

    rows = load_timed_points(activity)
    ranges = proven_ranges(rows, load_receipts(activity))
    if ranges is None:
        return None
    rows = _without_copies(rows, lambda p: (p.time, p.lon, p.lat))
    public = PrivacyService.visible_points(activity.user, [(p.lon, p.lat) for p in rows])
    return split_segments(
        rows,
        public,
        activity.start_time,
        none_dropped=not any(confirmed.dropped for confirmed in ranges),
    )
