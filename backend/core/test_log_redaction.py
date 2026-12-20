from __future__ import annotations

import io
import logging

import pytest

from core.log_redaction import (
    REDACTED,
    install_log_redaction,
    redact_sentry_event,
    redact_text,
    redact_value,
)


def test_redact_text_removes_secret_identity_and_gps_canaries():
    canaries = {
        "bearer": "Bearer pilot-super-secret-token",
        "jwt": "eyJabcdefghijk.abcdefghijkl.abcdefghijkl",
        "email": "rider@example.invalid",
        "url_password": "postgres://pilot_user:pilot_password@db:5432/fourvelo",
        "latitude": "52.167123",
        "longitude": "22.290456",
    }
    message = (
        f"authorization={canaries['bearer']} token={canaries['jwt']} "
        f"email={canaries['email']} db={canaries['url_password']} "
        f"lat={canaries['latitude']} lon={canaries['longitude']}"
    )

    redacted = redact_text(message)

    assert REDACTED in redacted
    for canary in canaries.values():
        assert canary not in redacted


def test_redact_text_removes_coordinate_sequences_as_one_sensitive_value():
    message = "coordinates=[52.167123, 22.290456] route_path=[[52.1, 22.2], [52.3, 22.4]]"

    redacted = redact_text(message)

    for canary in ("52.167123", "22.290456", "52.1", "22.2", "52.3", "22.4"):
        assert canary not in redacted
    assert redacted.count(REDACTED) >= 2


def test_redact_value_scrubs_nested_sensitive_and_location_keys():
    payload = {
        "request": {
            "headers": {"Authorization": "Bearer abcdef123456"},
            "user_id": 99123,
            "safe_counter": 7,
        },
        "telemetry": {
            "coordinates": [52.167123, 22.290456],
            "speed": 9.4,
        },
    }

    redacted = redact_value(payload)

    assert redacted["request"]["headers"]["Authorization"] == REDACTED
    assert redacted["request"]["user_id"] == REDACTED
    assert redacted["request"]["safe_counter"] == 7
    assert redacted["telemetry"]["coordinates"] == REDACTED
    assert redacted["telemetry"]["speed"] == 9.4


class _Records(logging.Handler):
    def __init__(self) -> None:
        super().__init__()
        self.records: list[logging.LogRecord] = []

    def emit(self, record: logging.LogRecord) -> None:
        self.records.append(record)


@pytest.fixture
def captured():
    install_log_redaction()
    handler = _Records()
    logger = logging.getLogger("t71.redaction.records")
    logger.setLevel(logging.INFO)
    logger.propagate = False
    logger.addHandler(handler)
    yield logger, handler.records
    logger.removeHandler(handler)


def test_extra_fields_follow_the_same_rules_at_every_level(captured):
    logger, records = captured
    extra = {
        "user_id": 99123,
        "Device-ID": "phone-canary",
        "attempt": 3,
        "note": "token=text-canary",
        "context": {
            "items": [{"email": "a@example.invalid", "count": 2}, ("lat=52.167123",)],
            "speed": 9.4,
        },
    }

    logger.info("event", extra=extra)

    record = records[0]
    assert record.user_id == REDACTED
    assert record.__dict__["Device-ID"] == REDACTED
    assert record.attempt == 3
    assert record.note == f"token={REDACTED}"
    assert record.context == {
        "items": [{"email": REDACTED, "count": 2}, (f"lat={REDACTED}",)],
        "speed": 9.4,
    }
    # The caller keeps its own objects.
    assert extra["user_id"] == 99123
    assert extra["context"]["items"][0]["email"] == "a@example.invalid"


def test_standard_record_fields_keep_their_values(captured):
    logger, records = captured

    logger.warning("count %s", 5, extra={"attempt": 1})

    record = records[0]
    assert record.getMessage() == "count 5"
    assert (record.name, record.levelname) == ("t71.redaction.records", "WARNING")
    assert record.filename == "test_log_redaction.py"
    assert record.funcName == "test_standard_record_fields_keep_their_values"
    assert isinstance(record.created, float)
    assert isinstance(record.lineno, int)


def test_logging_survives_values_that_cannot_be_rendered(captured):
    logger, records = captured

    class Broken:
        def __str__(self) -> str:
            raise RuntimeError("not printable")

        __repr__ = __str__

    cyclic: dict[str, object] = {"safe": 1}
    cyclic["self"] = cyclic

    logger.info("event", extra={"broken": Broken(), "nested": [Broken()], "cyclic": cyclic})
    logger.info(Broken())

    assert records[0].getMessage() == "event"
    assert records[0].broken == REDACTED
    assert records[0].nested == REDACTED
    assert records[0].cyclic == {"safe": 1, "self": REDACTED}
    assert records[1].getMessage() == REDACTED


def test_sentry_before_send_uses_same_redaction_policy():
    event = {
        "request": {
            "headers": {"authorization": "Bearer sentry-canary"},
            "url": "https://api.invalid/ride?lat=52.1&lon=22.2&token=sentry-query-canary",
            "data": {"latitude": 52.1, "longitude": 22.2, "email": "pilot@example.invalid"},
        },
        "user": {"id": "safe-sdk-key", "user_id": 99123, "email": "pilot@example.invalid"},
        "message": "refresh_token=sentry-refresh-canary",
    }

    scrubbed = redact_sentry_event(event, hint={"ignored": True})
    serialized = repr(scrubbed)

    for canary in (
        "sentry-canary",
        "sentry-query-canary",
        "sentry-refresh-canary",
        "pilot@example.invalid",
        "99123",
        "52.1",
        "22.2",
    ):
        assert canary not in serialized
    assert REDACTED in serialized


def test_installed_logging_factory_scrubs_rendered_message_and_extras():
    install_log_redaction()
    stream = io.StringIO()
    handler = logging.StreamHandler(stream)
    handler.setFormatter(logging.Formatter("%(message)s %(coordinates)s %(context)s"))
    logger = logging.getLogger("t71.redaction.canary")
    logger.setLevel(logging.INFO)
    logger.propagate = False
    logger.addHandler(handler)

    try:
        logger.warning(
            "user_id=%s email=%s lat=%s lon=%s authorization=%s",
            99123,
            "pilot@example.invalid",
            52.167123,
            22.290456,
            "Bearer runtime-canary",
            extra={
                "coordinates": [52.111111, 22.222222],
                "context": {"token": "structured-canary"},
            },
        )
    finally:
        logger.removeHandler(handler)

    output = stream.getvalue()
    for canary in (
        "99123",
        "pilot@example.invalid",
        "52.167123",
        "22.290456",
        "runtime-canary",
        "52.111111",
        "22.222222",
        "structured-canary",
    ):
        assert canary not in output
    assert REDACTED in output


def test_redact_text_removes_altitude():
    redacted = redact_text("altitude_m=153.27 altitude: -3.51 {'altitude_m': 88.42} speed_ms=7.5")

    for canary in ("153.27", "3.51", "88.42"):
        assert canary not in redacted
    assert redacted.count(REDACTED) == 3
    assert "speed_ms=7.5" in redacted


def test_redact_value_scrubs_altitude_keys():
    point = {"altitude_m": 153.27, "altitude": 88.42, "speed_ms": 7.5}

    assert redact_value({"points": [point]}) == {
        "points": [{"altitude_m": REDACTED, "altitude": REDACTED, "speed_ms": 7.5}]
    }
