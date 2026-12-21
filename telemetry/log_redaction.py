"""Central log redaction for the standalone telemetry service.

The telemetry container does not import Django's ``core`` package at runtime,
so it keeps a small local copy of the T71 policy rather than depending on the
backend filesystem layout.
"""

from __future__ import annotations

import logging
import re
import traceback
from typing import Any

REDACTED = "[REDACTED]"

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
# The text uvicorn logs when a WebSocket opens or is refused: client address, path, result.
# The address asked for ends at the last quote: it may have quotes of its own.
_WEBSOCKET_RE = re.compile(r'^.*? - "WebSocket ([^"?]*).*"', re.DOTALL)
_INSTALLED = False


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


def redact_text(value: str) -> str:
    """Remove common secret, direct-identity and location canaries from text."""

    text = _BEARER_RE.sub("Bearer [REDACTED]", value)
    text = _JWT_RE.sub(rf"\1{REDACTED}", text)
    text = _URL_CREDENTIALS_RE.sub(r"\1[REDACTED]@", text)
    text = _redact_emails(text)
    text = _GEO_URI_RE.sub("geo:[REDACTED]", text)
    text = _COORDINATE_SEQUENCE_RE.sub(
        lambda match: f"{match.group(1)}{REDACTED}",
        text,
    )
    return _KEY_VALUE_RE.sub(
        lambda match: f"{match.group('prefix')}{REDACTED}",
        text,
    )


def _scrub_access_record(record: logging.LogRecord) -> bool:
    """Scrub a request line of uvicorn value by value; False when it is something else.

    ``uvicorn.logging.AccessFormatter`` unpacks ``args`` (client address, method, path,
    HTTP version, status), so they cannot be rendered into the text like the others.
    """

    if record.name != "uvicorn.access":
        return False
    if not isinstance(record.args, tuple) or len(record.args) != 5:
        return False
    _client, method, path, version, status = record.args
    if not isinstance(status, int):
        return False
    record.args = (
        REDACTED,
        redact_text(str(method)),
        redact_text(str(path).partition("?")[0]),
        redact_text(str(version)),
        status,
    )
    return True


def install_log_redaction() -> None:
    """Install one process-wide factory before telemetry logging is configured."""

    global _INSTALLED
    if _INSTALLED:
        return

    previous_factory = logging.getLogRecordFactory()

    def redacting_factory(*args: Any, **kwargs: Any) -> logging.LogRecord:
        record = previous_factory(*args, **kwargs)
        if not _scrub_access_record(record):
            try:
                rendered = record.getMessage()
            except Exception:
                rendered = str(record.msg)
            if record.name == "uvicorn.error":
                rendered = _WEBSOCKET_RE.sub(rf'{REDACTED} - "WebSocket \1"', rendered)
            record.msg = redact_text(rendered)
            record.args = ()
        if record.exc_info:
            try:
                record.exc_text = redact_text("".join(traceback.format_exception(*record.exc_info)))
            except Exception:
                record.exc_text = REDACTED
        if record.stack_info:
            record.stack_info = redact_text(record.stack_info)
        return record

    logging.setLogRecordFactory(redacting_factory)
    _INSTALLED = True
