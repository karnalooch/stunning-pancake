"""What the app may attach to a feedback report (#557).

Only the fields below, each with its type and range. Everything else is dropped, so a
newer or broken app never loses the report itself. Never here: position, route, ride,
account, token, server address, phone identifier, raw logs.
"""

from __future__ import annotations

import math
import re
from datetime import UTC, timedelta
from typing import Any

from django.utils import timezone
from django.utils.dateparse import parse_datetime

from core.log_redaction import redact_text

MAX_ERRORS = 10
# A report can wait on the phone for a network.
ERROR_MAX_AGE = timedelta(days=90)

# The codes the app already has for its own errors.
ERROR_CODES = frozenset(
    {
        "API_ERROR",
        "APP_CRASH",
        "APP_FATAL",
        "AUTH_ACCOUNT_STORE_FAILED",
        "AUTH_REFRESH_FAILED",
        "AUTH_TOKEN_CLEAR_FAILED",
        "AUTH_TOKEN_READ_FAILED",
        "AUTH_TOKEN_STORE_FAILED",
        "BACKGROUND_LOCATION_TASK_ERROR",
        "GPS_FINALIZE_FAILED",
        "GPS_LOCATION_LATE_START_STOP_FAILED",
        "GPS_LOCATION_PAUSE_STOP_FAILED",
        "GPS_LOCATION_RESTART_FAILED",
        "GPS_LOCATION_RESUME_FAILED",
        "GPS_LOCATION_STOP_FAILED",
        "GPS_LOCATION_SUSPEND_STOP_FAILED",
        "GPS_STORAGE_UNAVAILABLE",
        "GPS_SYNC_PATH_FAILED",
        "GPS_UPLOAD_FAILED",
        "JS_FATAL_RELOAD",
        "PENDING_SESSION_RETRY_FAILED",
    }
)

_INVALID = object()
# Three decimals are a position to about 100 m; a long run without a space is a key or an id.
_SUSPICIOUS = re.compile(r"\d\.\d{3,}|[A-Za-z0-9_-]{20,}")


def _whole(low: int, high: int):
    def check(value: Any) -> Any:
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            return _INVALID
        if not low <= value <= high or not math.isfinite(value):
            return _INVALID
        return round(value)

    return check


def _integer(low: int, high: int):
    in_range = _whole(low, high)
    return lambda value: in_range(value) if isinstance(value, int) else _INVALID


def _one_of(*allowed: str):
    return lambda value: value if isinstance(value, str) and value in allowed else _INVALID


def _text(pattern: str):
    compiled = re.compile(pattern, re.ASCII)

    def check(value: Any) -> Any:
        if not isinstance(value, str) or not compiled.fullmatch(value):
            return _INVALID
        return _INVALID if _SUSPICIOUS.search(value) or redact_text(value) != value else value

    return check


def _yes_no(value: Any) -> Any:
    return value if isinstance(value, bool) else _INVALID


def _errors(value: Any) -> Any:
    if not isinstance(value, list) or len(value) > MAX_ERRORS:
        return _INVALID
    now = timezone.now()
    cleaned = []
    for item in value:
        if not isinstance(item, dict) or set(item) != {"code", "at"}:
            return _INVALID
        code, at = item["code"], item["at"]
        if not isinstance(code, str) or not isinstance(at, str):
            return _INVALID
        if code not in ERROR_CODES:
            continue  # a newer app knows more codes; the others are still of use
        try:
            moment = parse_datetime(at)
            if moment is None or timezone.is_naive(moment):
                return _INVALID
            moment = moment.astimezone(UTC)
        except (ValueError, OverflowError):
            return _INVALID
        if not now - ERROR_MAX_AGE <= moment <= now + timedelta(days=1):
            return _INVALID
        cleaned.append({"code": code, "at": moment.strftime("%Y-%m-%dT%H:%M:%SZ")})
    return cleaned


FIELDS = {
    "app_version": _text(r"\d{1,3}\.\d{1,3}\.\d{1,3}(-(dev|alpha|beta|rc)(\.?\d{1,3})?)?"),
    "build_number": _whole(1, 2_100_000_000),
    "patch_number": _integer(1, 1_000_000),
    # No dot: an address of a server must not pass as a model.
    "phone_model": _text(r"[A-Za-z0-9][A-Za-z0-9 ()+_/-]{0,63}"),
    "android_version": _text(r"([5-9]|[1-9]\d)(\.\d){0,2}"),
    "location_permission": _one_of("denied", "while_using", "always"),
    "precise_location": _yes_no,
    "notifications_allowed": _yes_no,
    "battery_saving": _yes_no,
    "gps_accuracy_m": _whole(0, 100_000),
    "gps_age_s": _whole(0, 31_536_000),
    "network": _one_of("none", "wifi", "cellular", "other"),
    "upload_state": _one_of("idle", "waiting", "paused", "overdue"),
    "pending_points": _whole(0, 10_000_000),
    "recent_errors": _errors,
}


def _names_person(value: str, user: Any) -> bool:
    """Does the text carry the login or the e-mail of the one who reports?"""
    login = (getattr(user, "username", "") or "").casefold()
    mailbox = (getattr(user, "email", "") or "").split("@")[0].casefold()
    return any(len(name) >= 3 and name in value.casefold() for name in (login, mailbox))


def clean_diagnostics(raw: Any, user: Any) -> tuple[dict[str, Any], list[str]]:
    """The allowed part of `raw`, and the names of known fields that had a wrong value.

    Unknown names are not given back: they come from outside.
    """
    if raw is None:
        return {}, []
    if not isinstance(raw, dict):
        return {}, ["diagnostics"]
    cleaned: dict[str, Any] = {}
    refused: list[str] = []
    for name, check in FIELDS.items():
        if raw.get(name) is None:
            continue
        value = check(raw[name])
        if value is _INVALID or (name == "phone_model" and _names_person(value, user)):
            refused.append(name)
        else:
            cleaned[name] = value
    return cleaned, refused
