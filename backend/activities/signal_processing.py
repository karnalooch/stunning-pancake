"""
GPS Signal Processing Engine — SPORT Platform
==============================================
Constitution §24.2: Signal Truth Layer

Pipeline (Milestone 2+):

  raw GPS
    │
    ▼
  [1] fast_rejection_gate()          ← THIS FILE — cheap math, NO DB, NO network
      ├── Teleport detection          (>500m jump between consecutive points)
      ├── Acceleration gate           (humans can't do >6 m/s² sustained)
      ├── Motor vehicle fingerprint   (low variance, unnaturally smooth speed)
      └── Straight-line ratio         (>92% straight: a moderator decides)
    │ PASS
    ▼
  [2] Kalman filter (noise smoothing)
    │
    ▼
  [3] V-max kinematic check          (per-sport biomechanical ceiling)
    │ PASS
    ▼
  [4] BRouter topological validation  (expensive — only reached if clean)
    │
    ▼
  [5] Viterbi HMM map matching
"""

import logging
import math
import os
from dataclasses import dataclass, field

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Data structures
# ---------------------------------------------------------------------------


@dataclass
class GpsPoint:
    """A single raw GPS observation."""

    lat: float
    lon: float
    accuracy_m: float = 5.0  # horizontal accuracy reported by device
    timestamp: float = 0.0  # unix epoch


@dataclass
class KalmanState:
    """
    Minimal 1-D Kalman state used per coordinate axis.

    Attributes:
        x: Current state estimate.
        p: Estimate covariance (uncertainty).
        q: Process noise (how fast the real position can change).
        r: Measurement noise (GPS accuracy variance).
    """

    x: float = 0.0
    p: float = 1.0
    q: float = 0.00001  # ~1m/s²  process noise
    r: float = 0.0001  # ~10m measurement noise


# ---------------------------------------------------------------------------
# Kalman Filter
# ---------------------------------------------------------------------------


class KalmanFilter1D:
    """
    Scalar Kalman filter for one coordinate axis.

    Implementation follows the standard predict → update cycle.
    """

    def __init__(self, q: float = 0.00001, r: float = 0.0001) -> None:
        self._state = KalmanState(q=q, r=r)
        self._started = False

    def process(self, measurement: float, dt: float = 1.0) -> float:
        """
        Feeds one measurement into the filter and returns the smoothed estimate.

        Args:
            measurement: Raw GPS coordinate value (lat or lon).
            dt: Seconds since the last measurement. The longer the silence, the less the last
                place says about the new one.

        Returns:
            Smoothed coordinate value.
        """
        s = self._state

        if not self._started:
            # The first place is all that is known; a start at 0 would move the whole beginning.
            self._started = True
            s.x, s.p = measurement, s.r
            return s.x

        # --- Predict ---
        # State prediction: position unchanged (constant-velocity model collapsed to constant position)
        x_pred = s.x
        p_pred = s.p + s.q * dt

        # --- Update ---
        k = p_pred / (p_pred + s.r)  # Kalman gain
        s.x = x_pred + k * (measurement - x_pred)
        s.p = (1.0 - k) * p_pred

        return s.x


class GpsKalmanSmoother:
    """
    Applies independent Kalman filters to latitude and longitude.

    Usage::

        smoother = GpsKalmanSmoother()
        smoothed = smoother.smooth(raw_points)
    """

    def __init__(self) -> None:
        self._lat_filter = KalmanFilter1D()
        self._lon_filter = KalmanFilter1D()

    def smooth(self, points: list[GpsPoint]) -> list[GpsPoint]:
        """
        Smooths a list of GPS points using Kalman filtering.

        Args:
            points: Ordered list of raw GPS observations.

        Returns:
            New list of smoothed GpsPoint instances (same length).
        """
        if not points:
            return []

        # A new track knows nothing of the last one
        self._lat_filter = KalmanFilter1D()
        self._lon_filter = KalmanFilter1D()

        smoothed: list[GpsPoint] = []
        before = points[0].timestamp
        for pt in points:
            dt = pt.timestamp - before
            before = pt.timestamp
            if dt <= 0:
                dt = 1.0  # times not known
            s_lat = self._lat_filter.process(pt.lat, dt)
            s_lon = self._lon_filter.process(pt.lon, dt)
            smoothed.append(
                GpsPoint(
                    lat=s_lat,
                    lon=s_lon,
                    accuracy_m=pt.accuracy_m,
                    timestamp=pt.timestamp,
                )
            )

        logger.debug("kalman_smoother: processed %d points", len(smoothed))
        return smoothed


# ---------------------------------------------------------------------------
# Haversine distance
# ---------------------------------------------------------------------------

EARTH_RADIUS_M = 6_371_000.0


def haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """
    Calculates great-circle distance between two WGS-84 points.

    Args:
        lat1, lon1: Origin coordinates in decimal degrees.
        lat2, lon2: Destination coordinates in decimal degrees.

    Returns:
        Distance in metres.
    """
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lam = math.radians(lon2 - lon1)

    a = math.sin(d_phi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(d_lam / 2) ** 2
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return EARTH_RADIUS_M * c


def total_distance_m(points: list[GpsPoint]) -> float:
    """
    Sums haversine segments along a track.

    Args:
        points: Ordered GPS points.

    Returns:
        Total track length in metres.
    """
    if len(points) < 2:
        return 0.0
    return sum(
        haversine_m(points[i].lat, points[i].lon, points[i + 1].lat, points[i + 1].lon)
        for i in range(len(points) - 1)
    )


# ---------------------------------------------------------------------------
# Breaks in the recording and steps long enough to measure speed
# ---------------------------------------------------------------------------

# The phone calls a longer silence a break in recording when it also moved away
# (gapBreakS and gapMinMoveM, gpsQualityFilter.ts). Its own mark of a break is not stored,
# and it would be the word of the checked side, so it is worked out from time and place.
GAP_BREAK_S = 90
GAP_MIN_MOVE_M = 50

# Two neighbouring points are a second or two apart and each is a few metres off, so their
# speed is mostly noise. Over a step this long the noise is small next to the movement.
_STEP_S = 10


def is_gap(a: GpsPoint, b: GpsPoint) -> bool:
    """Nobody knows the way between these neighbours: a pause or a break in recording."""
    return (
        b.timestamp - a.timestamp > GAP_BREAK_S
        and haversine_m(a.lat, a.lon, b.lat, b.lon) > GAP_MIN_MOVE_M
    )


def split_at_gaps(points: list[GpsPoint]) -> list[list[GpsPoint]]:
    """The recorded parts of a ride, without the unknown ways between them."""
    parts: list[list[GpsPoint]] = []
    for point in points:
        if parts and not is_gap(parts[-1][-1], point):
            parts[-1].append(point)
        else:
            parts.append([point])
    return parts


def recorded_distance_m(points: list[GpsPoint]) -> float:
    """The way that was recorded. A gap is left out, as the phone leaves it out."""
    return sum(total_distance_m(part) for part in split_at_gaps(points))


def motion_steps(points: list[GpsPoint]) -> list[GpsPoint]:
    """The points at least ``_STEP_S`` apart, ends of every recorded part included."""
    steps: list[GpsPoint] = []
    for part in split_at_gaps(points):
        kept = [part[0]]
        for point in part[1:]:
            if point.timestamp - kept[-1].timestamp >= _STEP_S:
                kept.append(point)
        if kept[-1] is not part[-1]:
            # The rest is too short to be a step of its own: it makes the last one longer.
            if len(kept) > 1:
                kept.pop()
            kept.append(part[-1])
        steps.extend(kept)
    return steps


# ---------------------------------------------------------------------------
# V-max Kinematic Heuristics (Anti-Cheat layer 2 — Milestone 2)
# ---------------------------------------------------------------------------
#
# Biomechanical speed ceilings per sport (m/s).
# Values are conservative upper bounds; margin of +10% is applied internally
# to account for GPS jitter and legitimate speed bursts.
#
# Sources:
#   RUN:        World record marathon pace ~5.7 m/s; sprint max ~12.4 m/s
#   BIKE:       Road race sprint ~25 m/s; downhill limit 28 m/s
#   WALK:       Competitive walking world record ~4.2 m/s
#   WHEELCHAIR: World record 100m = ~8 m/s sprint; marathon ~7 m/s
# ---------------------------------------------------------------------------

VMAX_MS: dict[str, float] = {
    "RUN": 12.0,  # m/s — ~43 km/h, sprint burst
    "BIKE": 25.0,  # m/s — ~90 km/h
    "WALK": 3.5,  # m/s — ~12.6 km/h
    "WHEELCHAIR": 8.0,  # m/s — ~29 km/h
}

# Configurable via env (allow ops to tune without deploy)
_ANOMALY_RATIO_THRESHOLD = float(os.getenv("VMAX_ANOMALY_RATIO", "0.20"))  # >20% = suspicious
_CONSECUTIVE_THRESHOLD = int(os.getenv("VMAX_CONSECUTIVE", "3"))  # 3+ consecutive = reject
_VMAX_MARGIN = float(os.getenv("VMAX_MARGIN", "1.10"))  # 10% margin


# ---------------------------------------------------------------------------
# FAST SELECTION LAYER (Anti-Cheat Layer 1) — Pure math, O(N), no I/O
# ---------------------------------------------------------------------------
# This gate runs BEFORE Kalman, BEFORE BRouter, BEFORE any database access.
# It is the single most important cost-saving component in the whole pipeline.
# Inspired by: "Most fake activities are trivially identifiable by kinematics"
#
# Four independent tests. Any single FAIL → immediate reject.
# ---------------------------------------------------------------------------

# --- Thresholds (all configurable via .env) ---
_TELEPORT_JUMP_M = float(os.getenv("GATE_TELEPORT_M", "500"))  # >500m between consecutive pts
_MAX_ACCEL_MS2 = float(os.getenv("GATE_MAX_ACCEL", "6.0"))  # m/s² — sprint start ≈ 4-5 m/s²
# One wrong GPS position is no cheating, so what counts is the way gained by impossible jumps.
_MAX_JUMP_SHARE = float(os.getenv("GATE_MAX_JUMP_SHARE", "0.10"))  # of the whole way
_MIN_JUMP_M = 100.0  # below this it is the noise of a short ride
_GPS_NOISE_M = 15.0  # error of two neighbouring positions together
_MAX_TRANSPORT_MS = 100.0  # across a pause: a fast train, not a ride
_MOTOR_VARIANCE_RATIO = float(
    os.getenv("GATE_MOTOR_VAR", "0.05")
)  # speed σ/μ < 5% → suspiciously smooth
_STRAIGHT_LINE_RATIO = float(
    os.getenv("GATE_STRAIGHT_RATIO", "0.92")
)  # >92% displacement/track: perhaps a bus or a tram, perhaps a straight road
_MOTOR_MIN_SEGMENTS = int(
    os.getenv("GATE_MOTOR_MIN_SEG", "15")
)  # need at least N segs for variance check


def _top_speed(activity_type: str) -> float:
    return VMAX_MS.get(activity_type.upper(), 12.0) * _VMAX_MARGIN


def fast_rejection_gate(
    points: list["GpsPoint"],
    activity_type: str,
) -> dict:
    """
    Fast Selection Layer — O(N) kinematic pre-filter.

    Applies four independent mathematical tests to detect non-human movement
    (cars, trams, buses, motorbikes) before any expensive processing.

    Tests:
        1. TELEPORT: Consecutive GPS jump > 500m, faster than the top speed of the sport.
           (Points may be a minute apart, so 500m alone is an ordinary ride.)
           Across a gap in the recording only a speed no transport reaches counts:
           the rider may have taken a train, and that way is not added to the ride.

        2. ACCELERATION: More than 10% of the way was gained by jumps that need
           more than 6 m/s² or more than the top speed of the sport.
           (Sprint start ≈ 4-5 m/s². One wrong position does not decide.)

        3. MOTOR VEHICLE FINGERPRINT: Speed coefficient of variation (σ/μ) < 5%.
           (Humans naturally vary pace; a bus/tram maintains unnaturally constant speed)

        4. STRAIGHT-LINE RATIO: Displacement / total track length > 92%.
           (A vehicle, or an honest ride along a straight road. It does not refuse the
           ride: ``review`` says why a moderator has to decide.)

    Args:
        points: Raw GPS points with their recorded times (pre-Kalman).
        activity_type: 'RUN', 'BIKE', 'WALK', 'WHEELCHAIR'

    Returns:
        dict with:
            passed: bool
            reason: str | None  (None if passed)
            review: str | None  (passed, but must not be confirmed without a moderator)
            details: dict       (per-test numeric values for logging/audit)
    """
    if len(points) < 3:
        return {"passed": True, "reason": None, "details": {}}

    top_speed = _top_speed(activity_type)
    speeds: list[float] = []
    prev_speed = top_speed  # the ride may begin, or go on after a gap, at any speed
    total_track_m = 0.0
    jumped_m = 0.0

    for i in range(1, len(points)):
        before, point = points[i - 1], points[i]
        dt = point.timestamp - before.timestamp
        if dt <= 0:
            prev_speed = top_speed
            continue

        dist = haversine_m(before.lat, before.lon, point.lat, point.lon)
        total_track_m += dist
        speed = dist / dt
        gap = is_gap(before, point)

        # --- Test 1: TELEPORT ---
        if dist > _TELEPORT_JUMP_M and speed > (_MAX_TRANSPORT_MS if gap else top_speed):
            logger.warning(
                "gate.TELEPORT idx=%d dist=%.1fm type=%s",
                i,
                dist,
                activity_type,
            )
            return {
                "passed": False,
                "reason": f"TELEPORT: {dist:.0f}m jump between points #{i - 1} and #{i}",
                "details": {"teleport_dist_m": dist, "idx": i},
            }
        if gap:
            prev_speed = top_speed
            continue

        # --- Test 2: ACCELERATION, how far this point is beyond what can be reached ---
        reachable = min(prev_speed + _MAX_ACCEL_MS2 * dt, top_speed) * dt + _GPS_NOISE_M
        jumped_m += max(0.0, dist - reachable)
        speeds.append(speed)
        prev_speed = min(speed, top_speed)

    if jumped_m > max(_MIN_JUMP_M, _MAX_JUMP_SHARE * total_track_m):
        share = jumped_m / total_track_m
        logger.warning(
            "gate.ACCEL jumped=%.0fm share=%.2f limit=%.1f type=%s",
            jumped_m,
            share,
            _MAX_ACCEL_MS2,
            activity_type,
        )
        return {
            "passed": False,
            "reason": f"ACCEL: {jumped_m:.0f}m ({share:.0%}) gained beyond {_MAX_ACCEL_MS2} m/s²",
            "details": {"jumped_m": jumped_m, "jump_share": share},
        }

    # --- Test 3: MOTOR VEHICLE FINGERPRINT (speed variance) ---
    if len(speeds) >= _MOTOR_MIN_SEGMENTS:
        mean_speed = sum(speeds) / len(speeds)
        if mean_speed > 0.5:  # only check if moving (>0.5 m/s = 1.8 km/h)
            variance = sum((s - mean_speed) ** 2 for s in speeds) / len(speeds)
            std_dev = math.sqrt(variance)
            cv = std_dev / mean_speed  # coefficient of variation

            # Humans are sloppy — their CV is typically 0.15–0.40
            # Motor vehicles: CV < 0.05 (cruise control, tracks, rails)
            if cv < _MOTOR_VARIANCE_RATIO:
                logger.warning(
                    "gate.MOTOR_FINGERPRINT cv=%.4f mean=%.2f m/s type=%s",
                    cv,
                    mean_speed,
                    activity_type,
                )
                return {
                    "passed": False,
                    "reason": f"MOTOR_FINGERPRINT: speed CV={cv:.3f} < {_MOTOR_VARIANCE_RATIO} (unnaturally constant)",
                    "details": {"speed_cv": cv, "mean_speed_ms": mean_speed, "std_dev": std_dev},
                }

    # --- Test 4: STRAIGHT-LINE RATIO ---
    details = {"track_m": total_track_m}
    review = None
    if total_track_m > 200:  # only meaningful for tracks longer than 200m
        displacement_m = haversine_m(
            points[0].lat,
            points[0].lon,
            points[-1].lat,
            points[-1].lon,
        )
        straight_ratio = displacement_m / total_track_m

        if straight_ratio > _STRAIGHT_LINE_RATIO:
            logger.warning(
                "gate.STRAIGHT_LINE ratio=%.3f displacement=%.0fm track=%.0fm type=%s",
                straight_ratio,
                displacement_m,
                total_track_m,
                activity_type,
            )
            review = f"STRAIGHT_LINE: {straight_ratio:.1%} displacement ratio > {_STRAIGHT_LINE_RATIO:.0%}"
            details |= {"straight_ratio": straight_ratio, "displacement_m": displacement_m}

    logger.debug(
        "gate.PASSED type=%s points=%d track_m=%.0f",
        activity_type,
        len(points),
        total_track_m,
    )
    return {"passed": True, "reason": None, "review": review, "details": details}


def detect_speed_anomalies(
    points: list[GpsPoint],
    activity_type: str,
) -> list[int]:
    """
    Advanced V-max kinematic anomaly detection.

    Algorithm:
    1. Per-segment speed check vs V-max * margin.
    2. Sliding window: flags consecutive anomalous sequences.
    3. Returns indices of flagged points.

    Args:
        points: Steps of the ride (``motion_steps``).
        activity_type: RUN / BIKE / WALK / WHEELCHAIR.

    Returns:
        List of (1-indexed) flagged segment indices.
    """
    max_speed = _top_speed(activity_type)
    flagged: list[int] = []

    for i in range(1, len(points)):
        dt = points[i].timestamp - points[i - 1].timestamp
        if dt <= 0 or is_gap(points[i - 1], points[i]):
            continue
        dist = haversine_m(
            points[i - 1].lat,
            points[i - 1].lon,
            points[i].lat,
            points[i].lon,
        )
        speed_ms = dist / dt
        if speed_ms > max_speed:
            flagged.append(i)
            logger.warning(
                "vmax_violation idx=%d speed=%.2f m/s (%.1f km/h) limit=%.2f type=%s",
                i,
                speed_ms,
                speed_ms * 3.6,
                max_speed,
                activity_type,
            )

    return flagged


def analyze_anomalies(
    points: list[GpsPoint],
    activity_type: str,
) -> dict:
    """
    Full V-max heuristic analysis — returns verdict + detailed stats.

    Checks:
    - Anomaly ratio (>20% of segments above V-max → suspicious)
    - Consecutive run (3+ consecutive violations → suspicious)

    Args:
        points: Steps of the ride (``motion_steps``).
        activity_type: Sport type string.

    Returns:
        Dict with keys:
            flagged_indices: list[int]
            anomaly_ratio: float
            max_consecutive: int
            is_suspicious: bool
            reason: str | None
    """
    flagged = detect_speed_anomalies(points, activity_type)
    n = max(len(points) - 1, 1)
    ratio = len(flagged) / n

    # Find longest consecutive run of anomalous indices
    max_consecutive = 0
    if flagged:
        run = 1
        for j in range(1, len(flagged)):
            if flagged[j] == flagged[j - 1] + 1:
                run += 1
                max_consecutive = max(max_consecutive, run)
            else:
                run = 1
        max_consecutive = max(max_consecutive, run)

    is_suspicious = False
    reason: str | None = None

    if ratio > _ANOMALY_RATIO_THRESHOLD:
        is_suspicious = True
        reason = f"anomaly_ratio={ratio:.2%} exceeds {_ANOMALY_RATIO_THRESHOLD:.0%} threshold"
    elif max_consecutive >= _CONSECUTIVE_THRESHOLD:
        is_suspicious = True
        reason = (
            f"{max_consecutive} consecutive V-max violations (threshold={_CONSECUTIVE_THRESHOLD})"
        )

    if is_suspicious:
        logger.warning(
            "activity_suspicious type=%s ratio=%.2f consecutive=%d reason=%s",
            activity_type,
            ratio,
            max_consecutive,
            reason,
        )
    else:
        logger.debug(
            "activity_clean type=%s ratio=%.2f consecutive=%d",
            activity_type,
            ratio,
            max_consecutive,
        )

    return {
        "flagged_indices": flagged,
        "anomaly_ratio": round(ratio, 4),
        "max_consecutive": max_consecutive,
        "is_suspicious": is_suspicious,
        "reason": reason,
    }


# ---------------------------------------------------------------------------
# Map Matching stub (HMM / Viterbi pattern — BRouter delegated)
# ---------------------------------------------------------------------------


def match_to_road_network(
    points: list[GpsPoint],
    brouter_result: dict,
) -> list[GpsPoint]:
    """
    Applies HMM Viterbi map-matching to snap Kalman-smoothed GPS points
    to the road network returned by BRouter (Constitution §24.2).

    Uses the full Viterbi algorithm (Newson & Krumm, 2009) for maximum
    accuracy. Falls back to raw smoothed points if BRouter data is unavailable.

    Args:
        points: Kalman-smoothed GPS observations.
        brouter_result: Parsed GeoJSON from BRouterService.validate_track().

    Returns:
        List of map-matched GpsPoint instances (same length as input).
    """
    if not brouter_result.get("success") or not brouter_result.get("raw_data"):
        logger.debug("map_matching: brouter result unavailable, returning smoothed points")
        return points

    try:
        coords = brouter_result["raw_data"]["features"][0]["geometry"]["coordinates"]
        road_points = [GpsPoint(lat=c[1], lon=c[0]) for c in coords]
    except (KeyError, IndexError, TypeError):
        return points

    # Delegate to Viterbi HMM (lazy import to avoid circular deps)
    from .viterbi_matching import viterbi_match

    matched = viterbi_match(points, road_points)
    logger.debug(
        "map_matching(viterbi): matched %d points road_pts=%d", len(matched), len(road_points)
    )
    return matched


# ---------------------------------------------------------------------------
# Public pipeline facade
# ---------------------------------------------------------------------------


@dataclass
class ProcessingResult:
    """Aggregated output of the full signal processing pipeline."""

    smoothed_points: list[GpsPoint] = field(default_factory=list)
    matched_points: list[GpsPoint] = field(default_factory=list)
    total_distance_m: float = 0.0
    anomalous_indices: list[int] = field(default_factory=list)
    is_suspicious: bool = False
    anomaly_ratio: float = 0.0
    max_consecutive: int = 0
    suspicious_reason: str | None = None


def process_gps_track(
    raw_points: list[GpsPoint],
    activity_type: str,
    brouter_result: dict | None = None,
) -> ProcessingResult:
    """
    Full GPS signal processing pipeline (Constitution §24.2).

    Steps:
    1. Kalman smoothing (noise/drift reduction).
    2. V-max kinematic heuristic analysis (anti-cheat).
    3. Map matching via Viterbi HMM + BRouter (topology snapping).
    4. Total distance calculation on final matched track.

    Args:
        raw_points: Unprocessed GPS observations from mobile device.
        activity_type: RUN / BIKE / WALK / WHEELCHAIR.
        brouter_result: Optional BRouter validation payload.

    Returns:
        ProcessingResult with all derived data and anti-cheat verdict.
    """
    if not raw_points:
        return ProcessingResult()

    smoother = GpsKalmanSmoother()
    smoothed = smoother.smooth(raw_points)

    analysis = analyze_anomalies(smoothed, activity_type)

    matched = match_to_road_network(smoothed, brouter_result or {})
    distance = total_distance_m(matched)

    return ProcessingResult(
        smoothed_points=smoothed,
        matched_points=matched,
        total_distance_m=distance,
        anomalous_indices=analysis["flagged_indices"],
        is_suspicious=analysis["is_suspicious"],
        anomaly_ratio=analysis["anomaly_ratio"],
        max_consecutive=analysis["max_consecutive"],
        suspicious_reason=analysis["reason"],
    )
