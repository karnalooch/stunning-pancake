"""Central runtime redaction for logs and error-reporting payloads.

T71/DS-017 treats secrets, direct identifiers and precise location as data that
must not leave the process through ordinary logs or Sentry event payloads.
The redactor is intentionally conservative: losing a little diagnostic detail
is preferable to leaking pilot data.
"""

from __future__ import annotations

import logging
import re
import traceback
from collections.abc import Mapping
from typing import Any

REDACTED = "[REDACTED]"
_MAX_DEPTH = 8

_SENSITIVE_KEYS = frozenset(
    {
        "authorization",
        "proxy_authorization",
        "token",
        "access_token",
        "refresh_token",
        "id_token",
        "password",
        "passwd",
        "secret",
        "secret_key",
        "api_key",
        "apikey",
        "cookie",
        "set_cookie",
        "session",
        "sessionid",
        "csrfmiddlewaretoken",
        "email",
        "username",
        "user_id",
        "userid",
        "device_id",
        "deviceid",
        "ip",
        "ip_address",
        # Sent by the update library of the mobile app: the installation and its last crash.
        "eas_client_id",
        "expo_fatal_error",
        "expo_recent_failed_update_ids",
        "expo_extra_params",
    }
)
_LOCATION_KEYS = frozenset(
    {
        "lat",
        "latitude",
        "lon",
        "lng",
        "longitude",
        "altitude",
        "altitude_m",
        "coordinates",
        "coordinate",
        "gps",
        "location",
        "position",
        "route_path",
        "polyline",
        "gpx",
        "geojson",
    }
)
_REDACT_KEYS = _SENSITIVE_KEYS | _LOCATION_KEYS

_BEARER_RE = re.compile(r"(?i)\bbearer\s+[A-Za-z0-9._~+/=-]+")
# A token and the scheme of an address are looked for from the start of their run of characters,
# at the first place where they can begin. Every later place in the run ends the same way, and
# a search that tried each would read the rest of the run again.
_JWT_RE = re.compile(
    r"(?<![A-Za-z0-9_-])((?:(?!\beyJ)[A-Za-z0-9_-])*+)"
    r"\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b"
)
_EMAIL_RE = re.compile(r"(?i)\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b")
_URL_CREDENTIALS_RE = re.compile(
    r"(?i)(?<![a-z0-9+.-])((?:(?!\b[a-z])[a-z0-9+.-])*+\b[a-z][a-z0-9+.-]*://)[^\s/@:]+:[^\s/@]+@"
)
_COORDINATE_SEQUENCE_RE = re.compile(
    r"(?i)([\"']?(?:coordinates?|gps|location|position|route_path|polyline|gpx|geojson)"
    r"[\"']?\s*[:=]\s*)"
    r"\[(?:[^\[\]\r\n]|\[[^\[\]\r\n]*\])*\]"
)
_KEY_VALUE_RE = re.compile(
    r"(?ix)"
    r"(?P<prefix>[\"']?(?:authorization|proxy_authorization|token|access_token|"
    r"refresh_token|id_token|password|passwd|secret|secret_key|api_key|apikey|"
    r"cookie|set_cookie|session|sessionid|csrfmiddlewaretoken|email|username|"
    r"user_id|userid|device_id|deviceid|ip|ip_address|lat|latitude|lon|lng|"
    r"longitude|coordinates|coordinate|gps|location|position|route_path|polyline|"
    r"gpx|geojson|altitude|altitude_m)"
    r"[\"']?\s*[:=]\s*[\"']?)"
    r"(?P<value>(?!\[REDACTED\])[^\s,;}\"']+)"
)
# What may stand before the "@" of an address, and where a search for one could begin.
_EMAIL_LOCAL_RE = re.compile(r"(?i)[A-Z0-9._%+-]")
_WORD_BOUNDARY_RE = re.compile(r"\b")
_GEO_URI_RE = re.compile(r"(?i)\bgeo:-?\d{1,3}(?:\.\d+)?,-?\d{1,3}(?:\.\d+)?(?:;[^\s]*)?")

# PostgreSQL repeats the values of the row and of the statement in its errors.
# Such a field may have many lines: it ends only where the next exception of a chain begins.
_DATABASE_FIELD = r"(?:DETAIL|HINT|CONTEXT|QUERY|WHERE|LINE \d+):"
_DATABASE_VALUES_RE = re.compile(
    rf"(?ms)(^[ \t|]*{_DATABASE_FIELD}).*?"
    r"(?=\n[ \t|]*\n[ \t|]*(?:The above exception|During handling)|\Z)"
)
# The same in the repr of an exception, where a new line is written as ``\n``.
_DATABASE_VALUES_REPR_RE = re.compile(rf"(\\n{_DATABASE_FIELD}).*")
# The main message may end with the refused value; a quoted one may have many lines.
_REFUSED_VALUE_RE = re.compile(
    r"(?i)(invalid input (?:syntax|value) for [^\n:\"']*:|could not convert string to \w+:|"
    r"parse error[^\n:]*:)(?:[ \t]*\"[^\"]*\")?[^\n]*"
)
# Where a search for such a message could begin, and what ends it before its colon.
_REFUSED_START_RE = re.compile(
    r"(?i)(invalid input (?:syntax|value) for )|(could not convert string to )|(parse error)"
)
_REFUSED_STOPS = {1: re.compile(r"[\n:\"']"), 3: re.compile(r"[\n:]")}
# From the start of the run of characters before a "?", at the first "http://": every later one
# in the run ends the same way, and a search that tried each would read the rest of the run again.
_URL_QUERY_RE = re.compile(
    r"(?<![^\s?'\"])((?:(?!https?://)[^\s?'\"])*+https?://[^\s?'\"]+\?)[^\s'\"]+"
)
_VOUCHER_PATH_RE = re.compile(r"(/vouchers/redeem/)[^/\s]+")

_INSTALLED = False
_STANDARD_LOG_FIELDS = frozenset(logging.makeLogRecord({}).__dict__)


def _normalise_key(key: object) -> str:
    return str(key).strip().lower().replace("-", "_")


def _redact_emails(text: str) -> str:
    """The same as ``_EMAIL_RE.sub``, in a time that grows with the length of the text.

    A search tries every position and reads on from each one. An address can only begin at
    the first word boundary of the run of allowed characters before an "@".
    """

    parts: list[str] = []
    done = 0
    at = text.find("@")
    while at != -1:
        start = at
        while start > done and _EMAIL_LOCAL_RE.match(text, start - 1):
            start -= 1
        while start < at and not _WORD_BOUNDARY_RE.match(text, start):
            start += 1
        if start < at and (found := _EMAIL_RE.match(text, start)):
            parts += (text[done:start], REDACTED)
            done = found.end()
        at = text.find("@", max(at + 1, done))
    parts.append(text[done:])
    return "".join(parts)


def _redact_refused_values(text: str) -> str:
    """The same as ``_REFUSED_VALUE_RE.sub``, in a time that grows with the length of the text."""

    parts: list[str] = []
    done = 0
    # Per kind of message: no colon closes one that starts before this position.
    open_until: dict[int, int] = {}
    for start in _REFUSED_START_RE.finditer(text):
        kind = start.lastindex
        if start.start() < done or start.start() < open_until.get(kind, 0):
            continue
        if found := _REFUSED_VALUE_RE.match(text, start.start()):
            parts += (text[done : start.start()], f"{found.group(1)} {REDACTED}")
            done = found.end()
        elif kind in _REFUSED_STOPS:
            stop = _REFUSED_STOPS[kind].search(text, start.end())
            open_until[kind] = stop.start() if stop else len(text)
    parts.append(text[done:])
    return "".join(parts)


def redact_text(value: str) -> str:
    """Remove common secret, identity and precise-location canaries from text."""

    text = _BEARER_RE.sub("Bearer [REDACTED]", value)
    text = _JWT_RE.sub(rf"\1{REDACTED}", text)
    text = _URL_CREDENTIALS_RE.sub(r"\1[REDACTED]@", text)
    text = _redact_emails(text)
    text = _GEO_URI_RE.sub("geo:[REDACTED]", text)
    text = _DATABASE_VALUES_REPR_RE.sub(rf"\1 {REDACTED}", text)
    text = _redact_refused_values(text)
    text = _URL_QUERY_RE.sub(rf"\1{REDACTED}", text)
    text = _DATABASE_VALUES_RE.sub(rf"\1 {REDACTED}", text)
    text = _VOUCHER_PATH_RE.sub(rf"\1{REDACTED}", text)
    text = _COORDINATE_SEQUENCE_RE.sub(lambda match: f"{match.group(1)}{REDACTED}", text)
    return _KEY_VALUE_RE.sub(lambda match: f"{match.group('prefix')}{REDACTED}", text)


def redact_value(value: Any, *, _depth: int = 0, _seen: set[int] | None = None) -> Any:
    """Recursively redact structured values without mutating the caller's object."""

    if _depth >= _MAX_DEPTH:
        return REDACTED
    if isinstance(value, str):
        return redact_text(value)
    if value is None or isinstance(value, (bool, int, float)):
        return value

    if _seen is None:
        _seen = set()
    object_id = id(value)
    if object_id in _seen:
        return REDACTED
    _seen.add(object_id)

    try:
        if isinstance(value, Mapping):
            result: dict[Any, Any] = {}
            for key, item in value.items():
                if _normalise_key(key) in _REDACT_KEYS:
                    result[key] = REDACTED
                else:
                    result[key] = redact_value(item, _depth=_depth + 1, _seen=_seen)
            return result
        if isinstance(value, tuple):
            return tuple(redact_value(item, _depth=_depth + 1, _seen=_seen) for item in value)
        if isinstance(value, list):
            return [redact_value(item, _depth=_depth + 1, _seen=_seen) for item in value]
        if isinstance(value, set):
            return {redact_value(item, _depth=_depth + 1, _seen=_seen) for item in value}
        return redact_text(str(value))
    finally:
        _seen.discard(object_id)


def redact_sentry_event(
    event: dict[str, Any],
    hint: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Sentry ``before_send`` hook; ``hint`` is intentionally not emitted."""

    del hint
    redacted = redact_value(event)
    return redacted if isinstance(redacted, dict) else {}


def redact_sentry_transaction(
    event: dict[str, Any],
    hint: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Sentry ``before_send_transaction`` hook: only the request carries personal data."""

    del hint
    if "request" in event:
        event["request"] = redact_value(event["request"])
    return event


def _redact_custom_fields(record: logging.LogRecord) -> logging.LogRecord:
    """Apply the key and value rules to fields outside the standard record; never raises."""

    for field, value in list(record.__dict__.items()):
        if field in _STANDARD_LOG_FIELDS:
            continue
        try:
            sensitive = _normalise_key(field) in _REDACT_KEYS
            record.__dict__[field] = REDACTED if sensitive else redact_value(value)
        except Exception:
            record.__dict__[field] = REDACTED
    return record


def _redact_log_record(record: logging.LogRecord) -> logging.LogRecord:
    """Scrub rendered text, exception output and custom structured fields."""

    try:
        rendered = record.getMessage()
    except Exception:
        try:
            rendered = str(record.msg)
        except Exception:
            rendered = REDACTED
    record.msg = redact_text(rendered)
    record.args = ()

    if record.exc_info:
        try:
            record.exc_text = redact_text("".join(traceback.format_exception(*record.exc_info)))
        except Exception:
            record.exc_text = REDACTED
    if record.stack_info:
        record.stack_info = redact_text(record.stack_info)

    return _redact_custom_fields(record)


def install_log_redaction() -> None:
    """Install process-wide redaction before handlers see records."""

    global _INSTALLED
    if _INSTALLED:
        return

    previous_factory = logging.getLogRecordFactory()

    def redacting_factory(*args: Any, **kwargs: Any) -> logging.LogRecord:
        return _redact_log_record(previous_factory(*args, **kwargs))

    previous_make_record = logging.Logger.makeRecord

    def redacting_make_record(self: logging.Logger, *args: Any, **kwargs: Any) -> logging.LogRecord:
        # ``makeRecord`` adds the ``extra`` fields after the factory has returned.
        return _redact_custom_fields(previous_make_record(self, *args, **kwargs))

    logging.setLogRecordFactory(redacting_factory)
    logging.Logger.makeRecord = redacting_make_record  # type: ignore[method-assign]
    _INSTALLED = True
