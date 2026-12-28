"""Reads a ride out of an uploaded FIT or GPX file (#962).

Only times and places are taken, with the sport and whether it was indoor, virtual or on an
e-bike. Heart rate, power, cadence and the data about the device are never read into the
result. The file stays in memory. An error is a short code: nothing from the file goes into
a message or a log.
"""

from __future__ import annotations

import math
import re
import time
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from io import BytesIO
from typing import NamedTuple
from xml.etree.ElementTree import ParseError

import fitdecode
from defusedxml import DefusedXmlException
from defusedxml.ElementTree import iterparse

MAX_FILE_BYTES = 10 * 1024 * 1024
MAX_POINTS = 100_000
MAX_SPAN = timedelta(hours=48)
# A clock of a bike computer may run a little ahead.
FUTURE_TOLERANCE = timedelta(minutes=5)
# Well inside the 30 s of the web server, also for a file made to be slow.
MAX_PARSE_SECONDS = 20
MAX_XML_ELEMENTS = 2_500_000
MAX_XML_DEPTH = 32
MAX_FIT_FRAMES = 500_000

_FIRST_YEAR = 1990
_SEMICIRCLE_DEG = 180 / 2**31


class RideFileError(Exception):
    """A file that is not imported; ``code`` says why."""

    def __init__(self, code: str) -> None:
        super().__init__(code)
        self.code = code


class Point(NamedTuple):
    time_ms: int  # Unix time, UTC
    lat: float
    lon: float


@dataclass
class RideFile:
    file_format: str  # "gpx" or "fit"
    points: list[Point] = field(default_factory=list)
    sport: str | None = None  # RUN, BIKE or WALK; None: the file does not say
    indoor: bool = False
    virtual: bool = False
    e_bike: bool = False


class _Track:
    """Takes points one by one and stops at the first thing that is wrong."""

    def __init__(self, now: datetime) -> None:
        self.points: list[Point] = []
        self._latest_ms = int((now + FUTURE_TOLERANCE).timestamp() * 1000)
        self._deadline = time.monotonic() + MAX_PARSE_SECONDS

    def check_time_spent(self) -> None:
        if time.monotonic() > self._deadline:
            raise RideFileError("parse_too_slow")

    def add(self, moment: datetime, lat: float, lon: float) -> None:
        if moment.tzinfo is None:
            raise RideFileError("time_without_zone")
        if moment.year < _FIRST_YEAR:
            raise RideFileError("file_invalid")
        # Comparing with a range also refuses NaN and infinity.
        if not (-90 <= lat <= 90 and -180 <= lon <= 180):
            raise RideFileError("bad_coordinates")
        time_ms = int(moment.timestamp() * 1000)
        if time_ms > self._latest_ms:
            raise RideFileError("in_the_future")
        if self.points:
            if time_ms <= self.points[-1].time_ms:
                raise RideFileError("times_not_increasing")
            if time_ms - self.points[0].time_ms > MAX_SPAN.total_seconds() * 1000:
                raise RideFileError("too_long")
        if len(self.points) >= MAX_POINTS:
            raise RideFileError("too_many_points")
        self.points.append(Point(time_ms, lat, lon))


# --- Sport -----------------------------------------------------------------------------

_E_BIKE_RE = re.compile(r"(?<![a-z])e[ _-]?(bik|mtb|mountain)|electric")
_INDOOR_WORDS = ("indoor", "treadmill", "trainer", "spinning")
_OTHER_SPORTS = (
    "motor", "moto", "driv", "car", "horse", "swim", "ski", "snow", "skat", "sail", "boat",
    "row", "kayak", "paddl", "fly", "flight",
)  # fmt: skip
_SPORT_WORDS = (
    ("RUN", ("run", "jog")),
    ("WALK", ("walk", "hik", "nordic")),
    ("BIKE", ("cycl", "bik", "ride", "riding", "mtb")),
)
_NO_SPORT = ("", "generic", "other", "unknown", "activity", "workout", "training")
# Numbers some services put into the GPX <type>.
_SPORT_NUMBERS = {"1": "BIKE", "4": "WALK", "9": "RUN", "10": "WALK"}


def _sport_from_words(ride: RideFile, text: str) -> None:
    low = text.strip().lower()
    key = re.sub(r"[^a-z0-9]", "", low)
    ride.virtual = ride.virtual or "virtual" in key
    ride.indoor = ride.indoor or any(word in key for word in _INDOOR_WORDS)
    ride.e_bike = ride.e_bike or bool(_E_BIKE_RE.search(low))
    if key in _NO_SPORT:
        return
    if key in _SPORT_NUMBERS:
        ride.sport = _SPORT_NUMBERS[key]
        return
    if any(word in key for word in _OTHER_SPORTS):
        raise RideFileError("unsupported_sport")
    for sport, words in _SPORT_WORDS:
        if any(word in key for word in words):
            ride.sport = sport
            return
    raise RideFileError("unsupported_sport")


_FIT_SPORTS = {
    "cycling": "BIKE",
    "e_biking": "BIKE",
    "running": "RUN",
    "walking": "WALK",
    "hiking": "WALK",
}
# Sports that say nothing by themselves: the sub sport may.
_FIT_NO_SPORT = (None, "generic", "fitness_equipment", "training", "all")
_FIT_INDOOR = {
    "indoor_cycling": "BIKE",
    "spin": "BIKE",
    "treadmill": "RUN",
    "indoor_running": "RUN",
    "indoor_walking": "WALK",
}


def _sport_from_fit(ride: RideFile, sport, sub_sport) -> None:
    if sport in _FIT_SPORTS:
        ride.sport = ride.sport or _FIT_SPORTS[sport]
    elif sport not in _FIT_NO_SPORT:
        raise RideFileError("unsupported_sport")
    if sub_sport in ("atv", "motocross", "hand_cycling_motor"):
        raise RideFileError("unsupported_sport")
    if sub_sport in _FIT_INDOOR:
        ride.indoor = True
        ride.sport = ride.sport or _FIT_INDOOR[sub_sport]
    if sub_sport == "virtual_activity":
        ride.virtual = True
    if sport == "e_biking" or sub_sport in ("e_bike_fitness", "e_bike_mountain"):
        ride.e_bike = True


# --- GPX -------------------------------------------------------------------------------


def _local_name(tag: str) -> str:
    return tag.rsplit("}", 1)[-1]


def _gpx_point(track: _Track, element) -> None:
    moment = next((c.text for c in element if _local_name(c.tag) == "time"), None)
    if not moment:
        raise RideFileError("no_timed_track")
    try:
        lat, lon = float(element.get("lat")), float(element.get("lon"))
    except (TypeError, ValueError):
        raise RideFileError("bad_coordinates") from None
    try:
        parsed = datetime.fromisoformat(moment.strip())
    except ValueError:
        raise RideFileError("file_invalid") from None
    track.add(parsed, lat, lon)


def _read_gpx(data: bytes, track: _Track) -> RideFile:
    ride = RideFile("gpx")
    open_elements: list = []
    inside_point = 0
    count = 0
    events = iterparse(
        BytesIO(data),
        events=("start", "end"),
        forbid_dtd=True,
        forbid_entities=True,
        forbid_external=True,
    )
    for event, element in events:
        name = _local_name(element.tag)
        if event == "start":
            count += 1
            if not open_elements and name != "gpx":
                raise RideFileError("unknown_format")
            if count > MAX_XML_ELEMENTS or len(open_elements) >= MAX_XML_DEPTH:
                raise RideFileError("file_invalid")
            if count % 1000 == 0:
                track.check_time_spent()
            open_elements.append(element)
            inside_point += name == "trkpt"
            continue
        open_elements.pop()
        parent = open_elements[-1] if open_elements else None
        if name == "trkpt":
            inside_point -= 1
            _gpx_point(track, element)
        elif (
            name == "type"
            and parent is not None
            and _local_name(parent.tag) == "trk"
            and ride.sport is None
        ):
            _sport_from_words(ride, element.text or "")
        # What has been read is let go, so that memory does not grow with the file.
        if parent is not None and not inside_point:
            parent.remove(element)
    ride.points = track.points
    return ride


# --- FIT -------------------------------------------------------------------------------


def _value(message, name):
    return message.get_value(name, fallback=None)


def _read_fit(data: bytes, track: _Track) -> RideFile:
    ride = RideFile("fit")
    headers = 0
    with fitdecode.FitReader(
        BytesIO(data),
        check_crc=fitdecode.CrcCheck.RAISE,
        error_handling=fitdecode.ErrorHandling.IGNORE,
    ) as reader:
        for count, frame in enumerate(reader, 1):
            if count > MAX_FIT_FRAMES:
                raise RideFileError("file_invalid")
            if count % 1000 == 0:
                track.check_time_spent()
            if frame.frame_type == fitdecode.FIT_FRAME_HEADER:
                headers += 1
                if headers > 1:
                    raise RideFileError("chained_fit")
                continue
            if frame.frame_type != fitdecode.FIT_FRAME_DATA:
                continue
            if frame.name == "record":
                _fit_record(track, frame)
            elif frame.name in ("sport", "session"):
                _sport_from_fit(ride, _value(frame, "sport"), _value(frame, "sub_sport"))
            elif frame.name == "file_id":
                # A course has places and made-up times, and is nobody's ride.
                if _value(frame, "type") not in (None, "activity"):
                    raise RideFileError("not_an_activity")
                if _value(frame, "manufacturer") == "zwift":
                    ride.virtual = True
    ride.points = track.points
    return ride


def _fit_record(track: _Track, frame) -> None:
    lat, lon = _value(frame, "position_lat"), _value(frame, "position_long")
    if lat is None or lon is None:
        return  # a record of sensors only
    moment = _value(frame, "timestamp")
    if not isinstance(moment, datetime):
        raise RideFileError("no_timed_track")
    lat, lon = lat * _SEMICIRCLE_DEG, lon * _SEMICIRCLE_DEG
    if not (math.isfinite(lat) and math.isfinite(lon)):
        raise RideFileError("bad_coordinates")
    track.add(moment, lat, lon)


# --- Either ----------------------------------------------------------------------------


def parse_ride_file(data: bytes, *, now: datetime) -> RideFile:
    """The ride in ``data``; raises ``RideFileError``. The format is told by the content."""
    if len(data) > MAX_FILE_BYTES:
        raise RideFileError("file_too_large")
    if data[8:12] == b".FIT":
        read = _read_fit
    elif data[:200].lstrip(b"\xef\xbb\xbf \t\r\n").startswith(b"<"):
        read = _read_gpx
    else:
        raise RideFileError("unknown_format")
    try:
        ride = read(data, _Track(now))
    except RideFileError:
        raise
    except DefusedXmlException:
        raise RideFileError("xml_forbidden") from None
    except (ParseError, fitdecode.FitError):
        raise RideFileError("file_invalid") from None
    except Exception:
        # A broken file may break the reader in any way; the file is at fault.
        raise RideFileError("file_invalid") from None
    if len(ride.points) < 2:
        raise RideFileError("no_timed_track")
    return ride
