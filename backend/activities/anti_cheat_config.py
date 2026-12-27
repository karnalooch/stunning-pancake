"""The platform's anti-cheat setting: one reading of it for the panel and the ride verification.

Kept in Redis. When Redis cannot be reached the setting is unknown, so nothing is assumed.
"""

from __future__ import annotations

import json

from core import redis_cluster

KEY = "telemetry:config"
DEFAULTS = {"brouterCutoff": 1.5, "mlSensitivity": 0.8, "autoBan": True}
# The same ranges as the sliders of the admin panel.
RANGES = {"brouterCutoff": (1.0, 3.0), "mlSensitivity": (0.5, 1.0)}


class ConfigUnavailable(Exception):
    """The store of the setting could not be read or written."""


def value_ok(key, value) -> bool:
    if key == "autoBan":
        return isinstance(value, bool)
    low, high = RANGES[key]
    # bool is an int in Python; NaN and infinity fail the comparison.
    return type(value) in (int, float) and low <= value <= high


def read_config() -> dict:
    """The complete setting; a missing or invalid stored value gives the default."""
    try:
        raw = redis_cluster.get_redis().get(KEY)
    except Exception as exc:
        raise ConfigUnavailable from exc
    try:
        stored = json.loads(raw) if raw else {}
    except (TypeError, ValueError):
        stored = {}
    if not isinstance(stored, dict):
        stored = {}
    return {
        key: stored[key] if key in stored and value_ok(key, stored[key]) else default
        for key, default in DEFAULTS.items()
    }


def write_config(config: dict) -> None:
    try:
        redis_cluster.get_redis().set(KEY, json.dumps(config))
    except Exception as exc:
        raise ConfigUnavailable from exc
