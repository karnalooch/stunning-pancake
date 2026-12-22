from __future__ import annotations

import io
import logging
import sys
import threading
import time
import urllib.request
from time import perf_counter

import pytest
import uvicorn

from log_redaction import REDACTED, install_log_redaction, redact_text


def test_redact_text_removes_telemetry_canaries():
    message = (
        "authorization=Bearer telemetry-token email=rider@example.invalid "
        "user_id=8844 device_id=pilot-phone lat=52.167123 lon=22.290456 "
        "db=postgres://pilot:password@db:5432/fourvelo"
    )

    redacted = redact_text(message)

    for canary in (
        "telemetry-token",
        "rider@example.invalid",
        "8844",
        "pilot-phone",
        "52.167123",
        "22.290456",
        "pilot:password",
    ):
        assert canary not in redacted
    assert REDACTED in redacted


def test_redact_text_removes_coordinate_sequence_canaries():
    redacted = redact_text(
        "coordinates=[52.167123, 22.290456] route_path=[[52.1, 22.2], [52.3, 22.4]]"
    )

    for canary in ("52.167123", "22.290456", "52.1", "22.2", "52.3", "22.4"):
        assert canary not in redacted
    assert redacted.count(REDACTED) >= 2


def test_log_record_factory_scrubs_formatted_runtime_values():
    install_log_redaction()
    stream = io.StringIO()
    handler = logging.StreamHandler(stream)
    logger = logging.getLogger("telemetry.t71.canary")
    logger.setLevel(logging.INFO)
    logger.propagate = False
    logger.addHandler(handler)

    try:
        logger.info(
            "activity event user_id=%s lat=%s lon=%s token=%s",
            8844,
            52.167123,
            22.290456,
            "telemetry-runtime-token",
        )
    finally:
        logger.removeHandler(handler)

    output = stream.getvalue()
    for canary in ("8844", "52.167123", "22.290456", "telemetry-runtime-token"):
        assert canary not in output
    assert REDACTED in output


def test_redact_text_removes_altitude():
    redacted = redact_text("altitude_m=153.27 altitude: -3.51 {'altitude_m': 88.42} speed_ms=7.5")

    for canary in ("153.27", "3.51", "88.42"):
        assert canary not in redacted
    assert redacted.count(REDACTED) == 3
    assert "speed_ms=7.5" in redacted


async def _accepts_everything(scope, receive, send):
    await send({"type": "http.response.start", "status": 202, "headers": []})
    await send({"type": "http.response.body", "body": b""})


def test_uvicorn_writes_one_clean_line_for_a_request(capfd):
    """Its access formatter reads the five values of the record, not only the text."""
    install_log_redaction()
    config = uvicorn.Config(_accepts_everything, host="127.0.0.1", port=0, lifespan="off")
    server = uvicorn.Server(config)
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    try:
        deadline = time.monotonic() + 10
        while not server.started and time.monotonic() < deadline:
            time.sleep(0.02)
        port = server.servers[0].sockets[0].getsockname()[1]
        path = "/api/telemetry/live?token=runtime-token&lat=52.167123&device_id=pilot-phone"
        with urllib.request.urlopen(f"http://127.0.0.1:{port}{path}") as answer:
            assert answer.status == 202
    finally:
        server.should_exit = True
        thread.join(10)

    sys.stdout.flush()
    out, err = capfd.readouterr()
    lines = [line for line in (out + err).splitlines() if "/api/telemetry/live" in line]
    assert "Logging error" not in out + err
    assert len(lines) == 1, out + err
    assert "202 Accepted" in lines[0]
    assert "?" not in lines[0]
    for canary in ("runtime-token", "52.167123", "pilot-phone", "127.0.0.1"):
        assert canary not in lines[0]


@pytest.mark.parametrize("client", ["192.0.2.7:5123", "('192.0.2.7', 5123)", "[2001:db8::7]:5123"])
@pytest.mark.parametrize(("result", "args"), [("[accepted]", ()), ("403", ()), ("%d", (500,))])
@pytest.mark.parametrize("query", ["key=abc&x=1", 'a="b"&key=abc', 'a="\nkey=abc'])
def test_a_websocket_line_has_neither_the_address_nor_the_query(client, result, args, query):
    install_log_redaction()
    make = logging.getLogRecordFactory()
    text = f'%s - "WebSocket %s" {result}'
    path = f"/ws/telemetry/ingest?{query}"
    record = make("uvicorn.error", logging.INFO, "", 0, text, (client, path, *args), None)
    shown = result % args
    assert record.getMessage() == f'{REDACTED} - "WebSocket /ws/telemetry/ingest" {shown}'


def test_an_access_record_of_another_shape_is_rendered_and_scrubbed():
    install_log_redaction()
    make = logging.getLogRecordFactory()
    record = make("uvicorn.access", logging.INFO, "", 0, "token=%s", ("abc",), None)
    assert (record.getMessage(), record.args) == (f"token={REDACTED}", ())


@pytest.mark.parametrize(
    ("head", "piece", "tail"),
    [
        ("", "1.", "@"),
        ("", "a.", ""),
        ("", "-eyJ", ""),
        ("x@", "1.", ""),
        ("", "a@", ""),
    ],
)
def test_long_texts_cost_in_proportion_to_their_length(head, piece, tail):
    # Two lengths on the same machine, so its speed does not matter. A text 8 times longer may
    # not cost 24 times more; a cost that grows with the square of the length gives about 64.
    def cost(text):
        started = perf_counter()
        redact_text(text)
        return perf_counter() - started

    short, long = (head + (piece * size)[:size] + tail for size in (1_000, 8_000))
    # A millisecond at least: the shortest times are mostly noise.
    limit = 24 * max(min(cost(short) for _ in range(5)), 0.001)
    # One good run is enough; a slow one may be the machine.
    assert any(cost(long) < limit for _ in range(3))


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("a" * 10_000 + "@example.invalid", REDACTED),
        ("a@example.invalid-rider@example.invalid", REDACTED * 2),
        ("żjan.rider@example.invalid", f"żjan{REDACTED}"),
    ],
)
def test_redact_text_hides_an_address_from_its_first_word(text, expected):
    assert redact_text(text) == expected
