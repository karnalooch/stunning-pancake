"""Reading FIT and GPX files (#962). Every file and place here is made up."""

import struct
from datetime import UTC, datetime, timedelta
from unittest.mock import patch

from django.test import SimpleTestCase
from fitdecode.utils import compute_crc

from activities import ride_file
from activities.ride_file import RideFileError, parse_ride_file

NOW = datetime(2026, 3, 10, 12, 0, tzinfo=UTC)
START = datetime(2026, 3, 9, 8, 0, tzinfo=UTC)


def ride_points(start=START, count=30, step_s=10, lat=10.0, lon=20.0):
    """About 20 km/h to the north."""
    return [(start + timedelta(seconds=i * step_s), lat + i * 0.0005, lon) for i in range(count)]


def gpx(points, *, sport="cycling", head="", inside=""):
    rows = "".join(
        f'<trkpt lat="{lat}" lon="{lon}">'
        + (f"<time>{moment.isoformat().replace('+00:00', 'Z')}</time>" if moment else "")
        + f"{inside}</trkpt>"
        for moment, lat, lon in points
    )
    kind = f"<type>{sport}</type>" if sport else ""
    return (
        f'<?xml version="1.0"?>{head}<gpx xmlns="http://www.topografix.com/GPX/1/1">'
        f"<trk>{kind}<trkseg>{rows}</trkseg></trk></gpx>"
    ).encode()


# --- A small FIT writer ---------------------------------------------------

_FIT_EPOCH = datetime(1989, 12, 31, tzinfo=UTC)
_ENUM, _UINT16, _SINT32, _UINT32 = (0x00, "B"), (0x84, "H"), (0x85, "i"), (0x86, "I")


def _message(local, number, fields):
    """A definition and one data message; ``fields`` are (number, type, value)."""
    definition = struct.pack("<BBBHB", 0x40 | local, 0, 0, number, len(fields))
    data = struct.pack("<B", local)
    for field_number, (base, code), value in fields:
        definition += struct.pack("<BBB", field_number, struct.calcsize(code), base)
        data += struct.pack(f"<{code}", value)
    return definition + data


_NO_POSITION = 0x7FFFFFFF  # FIT: the value of a field that was not recorded


def _record(moment, lat, lon):
    scale = 2**31 / 180
    return struct.pack(
        "<BIii",
        3,
        int((moment - _FIT_EPOCH).total_seconds()),
        _NO_POSITION if lat is None else round(lat * scale),
        _NO_POSITION if lon is None else round(lon * scale),
    )


_RECORD_DEFINITION = struct.pack(
    "<BBBHB9B", 0x43, 0, 0, 20, 3, 253, 4, 0x86, 0, 4, 0x85, 1, 4, 0x85
)


def fit(points, *, sport=2, sub_sport=0, file_type=4, manufacturer=1):
    """sport 2: cycling; file type 4: activity, 6: course; manufacturer 260: zwift."""
    body = _message(0, 0, [(0, _ENUM, file_type), (1, _UINT16, manufacturer)])
    body += _message(1, 12, [(0, _ENUM, sport), (1, _ENUM, sub_sport)])
    body += _RECORD_DEFINITION + b"".join(_record(*point) for point in points)
    header = struct.pack("<BBHI4s", 14, 0x20, 2132, len(body), b".FIT")
    header += struct.pack("<H", compute_crc(header))
    return header + body + struct.pack("<H", compute_crc(header + body))


class _Reads(SimpleTestCase):
    def read(self, data):
        return parse_ride_file(data, now=NOW)

    def assert_refused(self, code, data):
        with self.assertRaises(RideFileError) as refused:
            self.read(data)
        self.assertEqual(refused.exception.code, code)


class GpxTest(_Reads):
    def test_times_and_places_are_read(self):
        points = ride_points()
        ride = self.read(gpx(points, inside="<ele>5</ele><extensions><hr>150</hr></extensions>"))
        self.assertEqual((ride.file_format, ride.sport, len(ride.points)), ("gpx", "BIKE", 30))
        self.assertEqual(ride.points[0], (int(START.timestamp() * 1000), 10.0, 20.0))
        self.assertEqual(set(ride.points[0]._fields), {"time_ms", "lat", "lon"})

    def test_an_offset_is_brought_to_utc(self):
        data = gpx(ride_points(count=2)).replace(b"T08:00:00Z", b"T09:00:00+01:00")
        self.assertEqual(self.read(data).points[0].time_ms, int(START.timestamp() * 1000))

    def test_document_types_and_entities_are_refused(self):
        for head in (
            '<!DOCTYPE gpx [<!ENTITY a "aaaa">]>',
            '<!DOCTYPE gpx SYSTEM "http://example.invalid/gpx.dtd">',
            "<!DOCTYPE gpx>",
        ):
            with self.subTest(head=head):
                self.assert_refused("xml_forbidden", gpx(ride_points(), head=head))

    def test_times_must_be_there_with_a_zone_and_in_order(self):
        points = ride_points(count=3)
        naive = [(moment.replace(tzinfo=None), lat, lon) for moment, lat, lon in points]
        self.assert_refused("time_without_zone", gpx(naive))
        self.assert_refused("no_timed_track", gpx([(None, 10.0, 20.0)] * 3))
        self.assert_refused("no_timed_track", gpx(points[:1]))
        self.assert_refused("no_timed_track", gpx([]))
        self.assert_refused("times_not_increasing", gpx([points[0], points[2], points[1]]))
        self.assert_refused("times_not_increasing", gpx([points[0], points[0]]))
        self.assert_refused("file_invalid", gpx(points).replace(b"T08:00:00Z", b"yesterday"))

    def test_a_clock_may_run_five_minutes_ahead(self):
        near = ride_points(NOW + timedelta(minutes=4), count=2)
        self.assertEqual(len(self.read(gpx(near)).points), 2)
        self.assert_refused("in_the_future", gpx(ride_points(NOW + timedelta(minutes=6), count=2)))

    def test_coordinates_must_be_numbers_on_earth(self):
        for bad in ("nan", "inf", "-inf", "90.5", "x", ""):
            points = ride_points(count=3)
            points[1] = (points[1][0], bad, 20.0)
            with self.subTest(lat=bad):
                self.assert_refused("bad_coordinates", gpx(points))
        self.assert_refused("bad_coordinates", gpx(ride_points(count=3, lon=180.5)))

    def test_limits(self):
        self.assert_refused(
            "too_long", gpx(ride_points(count=3, step_s=25 * 3600, start=START - timedelta(days=5)))
        )
        with patch.object(ride_file, "MAX_POINTS", 10):
            self.assertEqual(len(self.read(gpx(ride_points(count=10))).points), 10)
            self.assert_refused("too_many_points", gpx(ride_points(count=11)))
        with patch.object(ride_file, "MAX_FILE_BYTES", 100):
            self.assert_refused("file_too_large", gpx(ride_points()))
        with patch.object(ride_file, "MAX_PARSE_SECONDS", -1):
            self.assert_refused("parse_too_slow", gpx(ride_points(count=600)))
        deep = b"<gpx>" + b"<a>" * 100 + b"</a>" * 100 + b"</gpx>"
        self.assert_refused("file_invalid", deep)

    def test_what_is_not_a_track_file(self):
        for data in (b"", b"hello", b"PK\x03\x04", b"<html></html>"):
            with self.subTest(data=data):
                self.assert_refused("unknown_format", data)
        self.assert_refused("file_invalid", gpx(ride_points())[:-20])

    def test_the_sport_of_the_file(self):
        for text, expected in (
            ("cycling", ("BIKE", False, False, False)),
            ("VirtualRide", ("BIKE", False, True, False)),
            ("indoor_cycling", ("BIKE", True, False, False)),
            ("EBikeRide", ("BIKE", False, False, True)),
            ("e_biking", ("BIKE", False, False, True)),
            ("exercise_bike", ("BIKE", False, False, False)),
            ("trail_running", ("RUN", False, False, False)),
            ("Nordic Walking", ("WALK", False, False, False)),
            ("9", ("RUN", False, False, False)),
            ("other", (None, False, False, False)),
            (None, (None, False, False, False)),
        ):
            with self.subTest(text=text):
                ride = self.read(gpx(ride_points(count=2), sport=text))
                self.assertEqual((ride.sport, ride.indoor, ride.virtual, ride.e_bike), expected)
        for text in (
            "swimming",
            "motorcycling",
            "motorbike_ride",
            "nordic_ski",
            "horse_riding",
            "driving",
        ):
            with self.subTest(text=text):
                self.assert_refused("unsupported_sport", gpx(ride_points(count=2), sport=text))


class FitTest(_Reads):
    def test_times_and_places_are_read(self):
        ride = self.read(fit(ride_points()))
        self.assertEqual((ride.file_format, ride.sport, len(ride.points)), ("fit", "BIKE", 30))
        first = ride.points[0]
        self.assertEqual(first.time_ms, int(START.timestamp() * 1000))
        self.assertAlmostEqual(first.lat, 10.0, places=6)
        self.assertAlmostEqual(first.lon, 20.0, places=6)

    def test_the_sport_of_the_file(self):
        for fields, expected in (
            ({"sport": 1}, ("RUN", False, False, False)),
            ({"sport": 11}, ("WALK", False, False, False)),
            ({"sport": 0}, (None, False, False, False)),
            ({"sport": 2, "sub_sport": 6}, ("BIKE", True, False, False)),
            ({"sport": 4, "sub_sport": 1}, ("RUN", True, False, False)),
            ({"sport": 2, "sub_sport": 58}, ("BIKE", False, True, False)),
            ({"sport": 21}, ("BIKE", False, False, True)),
            ({"sport": 2, "sub_sport": 47}, ("BIKE", False, False, True)),
            ({"manufacturer": 260}, ("BIKE", False, True, False)),
        ):
            with self.subTest(**fields):
                ride = self.read(fit(ride_points(count=2), **fields))
                self.assertEqual((ride.sport, ride.indoor, ride.virtual, ride.e_bike), expected)
        for fields in ({"sport": 5}, {"sport": 22}, {"sport": 2, "sub_sport": 35}):
            with self.subTest(**fields):
                self.assert_refused("unsupported_sport", fit(ride_points(count=2), **fields))

    def test_a_course_is_nobodys_ride(self):
        self.assert_refused("not_an_activity", fit(ride_points(), file_type=6))

    def test_an_indoor_ride_without_positions_is_refused(self):
        points = [(moment, None, None) for moment, _, _ in ride_points()]
        for sub_sport in (6, 58):  # indoor cycling, virtual activity
            with self.subTest(sub_sport=sub_sport):
                self.assert_refused("no_timed_track", fit(points, sub_sport=sub_sport))
        self.assert_refused("no_timed_track", gpx([], sport="indoor_cycling"))

    def test_one_file_at_a_time(self):
        self.assert_refused("chained_fit", fit(ride_points()) + fit(ride_points()))

    def test_a_broken_file_is_refused(self):
        data = bytearray(fit(ride_points()))
        data[-1] ^= 0xFF  # the checksum
        self.assert_refused("file_invalid", bytes(data))
        self.assert_refused("file_invalid", fit(ride_points())[:60])
        self.assert_refused("file_invalid", fit(ride_points()) + b"tail")

    def test_the_same_rules_for_times_and_limits(self):
        points = ride_points(count=3)
        self.assert_refused("times_not_increasing", fit([points[1], points[0]]))
        self.assert_refused("in_the_future", fit(ride_points(NOW + timedelta(hours=1), count=2)))
        self.assert_refused("no_timed_track", fit(points[:1]))
        with patch.object(ride_file, "MAX_POINTS", 2):
            self.assert_refused("too_many_points", fit(points))
        with patch.object(ride_file, "MAX_FIT_FRAMES", 4):
            self.assert_refused("file_invalid", fit(points))
