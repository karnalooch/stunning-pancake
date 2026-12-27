"""The platform's anti-cheat setting: one reading of it for the panel and the ride verification.

Kept in Redis. When Redis cannot be reached the setting is unknown, so nothing is assumed.
"""

from __future__ import annotations

import json
import logging
import uuid

from django.db import DatabaseError, transaction

from core import redis_cluster
from users.models import AuditLog

logger = logging.getLogger(__name__)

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


def _decode(raw) -> tuple[dict, int]:
    """The complete setting and its version; a missing or invalid value gives the default."""
    try:
        stored = json.loads(raw) if raw else {}
    except (TypeError, ValueError):
        stored = {}
    if not isinstance(stored, dict):
        stored = {}
    config = {
        key: stored[key] if key in stored and value_ok(key, stored[key]) else default
        for key, default in DEFAULTS.items()
    }
    version = stored.get("version")
    return config, version if type(version) is int else 0


def read_config() -> dict:
    """The setting the ride verification works with."""
    try:
        raw = redis_cluster.get_redis().get(KEY)
    except Exception as exc:
        raise ConfigUnavailable from exc
    return _decode(raw)[0]


def _read_primary():
    return redis_cluster.get_redis().eval(redis_cluster.READ_PRIMARY_SCRIPT, 1, KEY)


def _set_if_unchanged(expected, value) -> bool:
    script = redis_cluster.SET_IF_UNCHANGED_SCRIPT
    return bool(redis_cluster.get_redis().eval(script, 1, KEY, expected or "", value))


def read_state() -> tuple[str | None, dict, int]:
    """The stored text, the setting and its version, as the primary has them now."""
    try:
        raw = _read_primary()
    except Exception as exc:
        raise ConfigUnavailable from exc
    config, version = _decode(raw)
    return raw, config, version


def _audit(request, action, status_code, details) -> None:
    # durable: the row is committed here, not together with something later.
    with transaction.atomic(durable=True):
        AuditLog.objects.create(
            impersonator=request.user,
            action=action,
            status_code=status_code,
            ip_address=request.META.get("REMOTE_ADDR"),
            details=details,
        )


def change_config(request, values: dict, expected_version: int) -> tuple[str, int]:
    """Change the setting read at ``expected_version``; give the outcome and the version.

    Redis and the audit log are two stores and this is not one atomic operation. The intent is
    committed first, so no change reaches Redis without a row. The result row may be missing;
    then, as with the outcome "unknown", only the stored setting tells what happened.

    Outcomes: "unchanged", "applied", "conflict" (changed by someone else), "unknown".
    """
    raw, current, version = read_state()
    if version != expected_version:
        return "conflict", version
    changes = {
        key: {"from": current[key], "to": value}
        for key, value in values.items()
        if current[key] != value
    }
    if not changes:
        return "unchanged", version

    change_id = uuid.uuid4().hex
    # The change id tells this write apart from any other one in the readback.
    new_raw = json.dumps({**values, "version": version + 1, "change": change_id})
    details = {"change_id": change_id, "version": version + 1, "changes": changes}
    try:
        _audit(request, "ANTI_CHEAT_CONFIG_INTENT", 202, details)
    except DatabaseError as exc:
        raise ConfigUnavailable from exc

    written = None  # None: no answer, the write may or may not have happened
    try:
        written = _set_if_unchanged(raw, new_raw)
    except Exception:
        logger.warning("anti_cheat.write_unanswered change_id=%s", change_id, exc_info=True)
    readable, stored = True, None
    try:
        stored = _read_primary()
    except Exception:
        readable = False

    if written or stored == new_raw:
        outcome, code = "applied", 200
    elif written is False and readable:
        outcome, code = "conflict", 409
    else:
        outcome, code = "unknown", 503
    try:
        _audit(request, "ANTI_CHEAT_CONFIG_RESULT", code, {**details, "outcome": outcome})
    except Exception:
        logger.error("anti_cheat.result_not_audited change_id=%s outcome=%s", change_id, outcome)
    return outcome, version + 1 if outcome == "applied" else version
