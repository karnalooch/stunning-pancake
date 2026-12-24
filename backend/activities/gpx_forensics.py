"""GPX forensics helpers — fingerprint, metadata checks (P2 F3)."""

from __future__ import annotations

import hashlib
import json
import math
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from activities.models import Activity


def route_fingerprint(route_path) -> str:
    """Stable hash of simplified route coordinates."""
    if route_path is None or route_path.num_coords < 2:
        return ""
    coords = [(round(c[0], 5), round(c[1], 5)) for c in route_path.coords]
    payload = json.dumps(coords, separators=(",", ":"))
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def _haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = math.sin(dlat / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dlon / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def gpx_track_distance_m(route_path) -> float:
    if route_path is None or route_path.num_coords < 2:
        return 0.0
    total = 0.0
    coords = list(route_path.coords)
    for i in range(1, len(coords)):
        total += _haversine_m(coords[i - 1][1], coords[i - 1][0], coords[i][1], coords[i][0])
    return total


_SPEED_LIMIT_MPS = {
    "RUN": 12.0,
    "BIKE": 25.0,
    "WALK": 3.5,
    "WHEELCHAIR": 8.0,
}


def is_simulated_activity(activity: Activity) -> bool:
    """Heuristic: simulator batch users / sim-lab tenants."""
    from activities.sim_integration_mode import sim_users_are_synthetic

    if not sim_users_are_synthetic():
        return False

    user = getattr(activity, "user", None)
    if user and str(getattr(user, "username", "")).lower().startswith("sim_"):
        return True
    tenant = getattr(activity, "tenant", None)
    if tenant:
        tid = str(getattr(tenant, "id", "") or "").lower()
        if "sim" in tid or tid.endswith("-lab"):
            return True
    ext = str(getattr(activity, "external_id", "") or "")
    return ext.startswith("sim:") or ext.startswith("simulator:")


def scan_activity_forensics(activity: Activity) -> list[str]:
    """Return human-readable flags for moderator / logging."""
    flags: list[str] = []
    if not activity.route_path or activity.route_path.num_coords < 2:
        return flags

    fp = route_fingerprint(activity.route_path)
    if fp:
        from activities.models import Activity

        dup = (
            Activity.objects.filter(route_fingerprint=fp)
            .exclude(pk=activity.pk)
            .exclude(user_id=activity.user_id)
            .exists()
        )
        if dup:
            flags.append("duplicate_route_fingerprint")

    from activities.ride_points import average_speed, distance_mismatch, recorded_points
    from activities.signal_processing import analyze_anomalies, motion_steps, recorded_distance_m
    from activities.start_fix import start_fix_mismatch

    act_type = str(getattr(activity, "type", "RUN") or "RUN").upper()
    points = recorded_points(activity)
    # The route joins the ends of a gap by a line that neither the phone nor anyone counts.
    if points is None:
        track_m = gpx_track_distance_m(activity.route_path)
    else:
        track_m = recorded_distance_m(points)

    if points is None:
        mismatch = distance_mismatch(activity.distance, track_m)
    else:
        mismatch = start_fix_mismatch(activity, points)
    if mismatch is not None and track_m > 0:
        flags.append(f"metadata_distance_mismatch:{mismatch:.2f}")

    if points is None:
        # Without the times of the points only the average of the whole ride is known.
        total = activity.end_time - activity.start_time if activity.end_time else None
        average = average_speed(track_m, total)
        if average is not None and average > _SPEED_LIMIT_MPS.get(act_type, 15.0):
            flags.append(f"kinematic_speed_anomaly:{average:.1f}mps")
    elif analyze_anomalies(motion_steps(points), act_type)["is_suspicious"]:
        flags.append("kinematic_speed_anomaly")

    if getattr(activity, "external_id", None) and getattr(activity, "external_source", None):
        flags.append("wearable_imported")

    if is_simulated_activity(activity):
        flags.append("simulated_activity")

    return flags
