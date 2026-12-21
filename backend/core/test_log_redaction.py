from __future__ import annotations

import io
import logging
from time import perf_counter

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


ROW_ERROR = 'null value in column "distance" violates not-null constraint\n'


@pytest.mark.parametrize(
    ("message", "kept"),
    [
        (f"{ROW_ERROR}DETAIL:  Failing row contains (7, canary-1\ncanary-2).", ROW_ERROR),
        (f"{ROW_ERROR}CONTEXT:  COPY rides, line 1: canary-1\ncanary-2", ROW_ERROR),
        (f"{ROW_ERROR}HINT:  Perhaps you meant canary-1", ROW_ERROR),
        (
            'invalid input syntax for type uuid: "canary-1"\nLINE 1: SELECT canary-2\n       ^',
            "invalid input syntax for type uuid:",
        ),
        (
            'invalid input syntax for type uuid: "canary-1\ncanary-2"\nCONTEXT:  canary-3',
            "invalid input syntax for type uuid:",
        ),
        ("could not convert string to float: 'canary-1'", "could not convert string to float:"),
        ("GET https://api.invalid/rides?note=canary-1 failed", "https://api.invalid/rides?"),
    ],
)
def test_values_repeated_by_an_error_are_removed(message, kept):
    for text in (message, repr(ValueError(message))):
        assert "canary" not in redact_text(text)
    assert kept in redact_text(message)


def test_both_errors_of_a_chain_are_logged_without_values(captured):
    logger, records = captured
    # Made here, because a traceback quotes the line with ``raise``.
    cause = ValueError(f"{ROW_ERROR}DETAIL:  (canary-1\ncanary-2)\nCONTEXT:  canary-3")
    error = RuntimeError("ride not saved\nHINT:  canary-4")

    try:
        try:
            raise cause
        except ValueError as first:
            raise error from first
    except RuntimeError:
        logger.exception("failed")

    text = records[0].exc_text
    assert text is not None
    assert "canary" not in text
    assert ROW_ERROR.strip() in text
    assert "The above exception was the direct cause" in text
    assert "RuntimeError: ride not saved" in text


def test_group_of_errors_is_logged_without_values(captured):
    logger, records = captured
    errors = [ValueError(f"{ROW_ERROR}DETAIL:  (canary-1\ncanary-2)")]

    try:
        raise ExceptionGroup("saving", errors)
    except ExceptionGroup:
        logger.exception("failed")

    text = records[0].exc_text
    assert text is not None
    assert "canary" not in text
    assert ROW_ERROR.strip() in text


def test_task_entry_with_the_repr_of_an_error_has_no_values(captured):
    logger, records = captured
    error = ValueError(f"{ROW_ERROR}DETAIL:  (canary-1\ncanary-2)\nCONTEXT:  canary-3")

    # The format of celery.app.trace.
    logger.error(
        "Task %(name)s[%(id)s] %(description)s: %(exc)s",
        {
            "name": "activities.save",
            "id": "1",
            "description": "raised unexpected",
            "exc": repr(error),
        },
    )

    message = records[0].getMessage()
    assert "canary" not in message
    assert message.startswith("Task activities.save[1] raised unexpected: ValueError(")
    assert "violates not-null constraint" in message


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("a" * 10_000 + "@example.invalid", REDACTED),
        ("x." * 5_000 + "rider@example.invalid ok", f"{REDACTED} ok"),
        # The next address begins inside the run of characters that ends the previous one.
        ("a@example.invalid-rider@example.invalid", REDACTED * 2),
        # No word begins between the letter outside the list and the dot.
        ("żjan.rider@example.invalid", f"żjan{REDACTED}"),
        ("-rider@example.invalid", f"-{REDACTED}"),
        ("@example.invalid rider@ rider@invalid", "@example.invalid rider@ rider@invalid"),
    ],
)
def test_redact_text_hides_an_address_from_its_first_word(text, expected):
    assert redact_text(text) == expected


@pytest.mark.parametrize("piece", ["invalid input syntax for ", "parse error ", "http://"])
def test_repeated_openings_of_a_database_message_cost_in_proportion(piece):
    # Cheap per character, so longer texts than elsewhere: 8 times longer, at most 24 times more.
    def cost(text):
        started = perf_counter()
        redact_text(text)
        return perf_counter() - started

    short, long = ((piece * size)[:size] for size in (4_000, 32_000))
    limit = 24 * max(min(cost(short) for _ in range(5)), 0.001)
    assert any(cost(long) < limit for _ in range(3))


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("parse error here\nparse error: x", f"parse error here\nparse error: {REDACTED}"),
        ("parse error x parse error: y", f"parse error x parse error: {REDACTED}"),
        (
            "invalid input syntax for x' parse error ' : y",
            f"invalid input syntax for x' parse error ' : {REDACTED}",
        ),
    ],
)
def test_a_message_without_its_colon_does_not_hide_a_later_one(text, expected):
    assert redact_text(text) == expected


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("see http://a.invalid/x?token=1 now", f"see http://a.invalid/x?{REDACTED} now"),
        ("xhttp://a?b", f"xhttp://a?{REDACTED}"),
        ("http://http://a?b http://c?d", f"http://http://a?{REDACTED} http://c?{REDACTED}"),
        ("http://?a http://b?c", f"http://?a http://b?{REDACTED}"),
        ("http://a'b?c", "http://a'b?c"),
        ("http://a http://b", "http://a http://b"),
    ],
)
def test_the_query_of_an_address_is_hidden(text, expected):
    assert redact_text(text) == expected
