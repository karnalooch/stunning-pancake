"""A ride token writes points only to its own ride, on every ingest path.

Real app routes and JWT check; only Redis and the database are replaced.
"""

from __future__ import annotations

import asyncio
import time
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock

import jwt
import pytest
import yaml
from fastapi import FastAPI
from starlette.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

import durable_routes
import routes
from ingest_auth import IngestJwtMiddleware

SECRET = "ride-token-scope-test-" * 3
RIDER, OTHER_RIDER = 42, 43
RIDE, OTHER_RIDE = 99, 100
COMPOSE = Path(__file__).resolve().parents[1] / "docker-compose.yml"


def ride_token(**claims) -> str:
    """The claims ``issue_telemetry_ingest_token`` signs in the backend."""
    return jwt.encode(
        {
            "sub": str(RIDER),
            "aud": "telemetry",
            "activity_id": RIDE,
            "exp": int(time.time()) + 300,
            **claims,
        },
        SECRET,
        algorithm="HS256",
    )


def access_token() -> str:
    """An ordinary sign-in token: no audience and no ride."""
    return jwt.encode(
        {"token_type": "access", "user_id": str(RIDER), "exp": int(time.time()) + 300},
        SECRET,
        algorithm="HS256",
    )


def point(seq: int = 1, *, ride: int | None = RIDE, rider: int = RIDER) -> dict:
    return {
        "device_id": "d",
        "user_id": rider,
        "activity_id": ride,
        "lat": 10.0,
        "lon": 10.0,
        "seq": seq,
    }


@pytest.fixture
def persist(monkeypatch):
    monkeypatch.setenv("TELEMETRY_INGEST_JWT_SECRET", SECRET)
    # Unset on purpose: the rules below are the default ones.
    monkeypatch.delenv("TELEMETRY_INGEST_JWT_REQUIRED", raising=False)
    monkeypatch.delenv("TELEMETRY_INGEST_AUDIENCE_REQUIRED", raising=False)
    monkeypatch.delenv("TELEMETRY_INGEST_AUDIENCE", raising=False)
    stored = AsyncMock(return_value={"inserted": 1, "queued": False, "ingest_mode": "direct"})
    guard = SimpleNamespace(allowed=True, should_queue_active_sessions=False)
    for module in (routes, durable_routes):
        monkeypatch.setattr(module, "get_ingest_redis", AsyncMock(return_value=object()))
        monkeypatch.setattr(module, "check_ingest_allowed", AsyncMock(return_value=guard))
        monkeypatch.setattr(module, "persist_ingest_rows", stored)
        monkeypatch.setattr(module, "maybe_broadcast", AsyncMock())
    monkeypatch.setattr(durable_routes, "get_batch_receipt", AsyncMock(return_value=None))
    return stored


@pytest.fixture
def client(persist):
    app = FastAPI()
    app.add_middleware(IngestJwtMiddleware)
    app.include_router(durable_routes.router)
    app.include_router(routes.router)
    return TestClient(app)


def send(client, path: str, ride: int, rider: int, token: str):
    body: dict = point(ride=ride, rider=rider)
    if path != "":
        body = {"client_batch_id": "b", "packets": [body]}
    url = f"/api/telemetry/ingest{path}"
    if path == "/backfill":
        url += f"?activity_id={ride}"
    return client.post(url, json=body, headers={"Authorization": f"Bearer {token}"})


@pytest.mark.parametrize("path", ["", "/batch"])
def test_own_ride_is_accepted(client, persist, path):
    assert send(client, path, RIDE, RIDER, ride_token()).status_code == 202
    persist.assert_awaited_once()


@pytest.mark.parametrize("path", ["", "/batch", "/backfill"])
@pytest.mark.parametrize(
    ("ride", "rider", "detail"),
    [
        (OTHER_RIDE, RIDER, "Telemetry token activity mismatch"),
        (OTHER_RIDE, OTHER_RIDER, "Telemetry token activity mismatch"),
        (RIDE, OTHER_RIDER, "Telemetry token user mismatch"),
    ],
)
def test_another_ride_or_rider_is_refused(client, persist, path, ride, rider, detail):
    response = send(client, path, ride, rider, ride_token())
    assert (response.status_code, response.json()["detail"]) == (403, detail)
    persist.assert_not_awaited()


def test_batch_with_points_of_two_rides_is_refused(client, persist):
    response = client.post(
        "/api/telemetry/ingest/batch",
        json={"client_batch_id": "b", "packets": [point(1, ride=OTHER_RIDE), point(2)]},
        headers={"Authorization": f"Bearer {ride_token()}"},
    )
    assert response.status_code == 422
    persist.assert_not_awaited()


@pytest.mark.parametrize("ride", [OTHER_RIDE, None])
@pytest.mark.parametrize("enforced", ["1", "0"])
def test_backfill_takes_only_points_with_the_number_of_its_ride(
    client, persist, monkeypatch, ride, enforced
):
    monkeypatch.setenv("TELEMETRY_INGEST_JWT_REQUIRED", enforced)
    response = client.post(
        f"/api/telemetry/ingest/backfill?activity_id={RIDE}",
        json={"client_batch_id": "b", "packets": [point(1, ride=ride)]},
        headers={"Authorization": f"Bearer {ride_token()}"},
    )
    assert response.status_code == 422
    persist.assert_not_awaited()


@pytest.mark.parametrize("path", ["", "/batch", "/backfill"])
def test_sign_in_token_is_refused(client, persist, path):
    response = send(client, path, RIDE, RIDER, access_token())
    assert (response.status_code, response.json()["detail"]) == (401, "Audience mismatch")
    persist.assert_not_awaited()


@pytest.mark.parametrize("missing", ["activity_id", "sub"])
def test_token_without_ride_or_rider_is_refused(client, persist, missing):
    token = jwt.encode(
        {
            key: value
            for key, value in jwt.decode(ride_token(), options={"verify_signature": False}).items()
            if key != missing
        },
        SECRET,
        algorithm="HS256",
    )
    assert send(client, "/batch", RIDE, RIDER, token).status_code == 403
    persist.assert_not_awaited()


def test_websocket_accepts_own_ride(client, persist):
    with client.websocket_connect(f"/ws/telemetry/ingest?token={ride_token()}") as ws:
        ws.send_json([point(1), point(2)])
        assert ws.receive_json()["type"] == "ack"
    persist.assert_awaited_once()


@pytest.mark.parametrize(
    "points",
    [
        [point(1, ride=OTHER_RIDE)],
        [point(1, ride=OTHER_RIDE), point(2)],
        [point(1), point(2, ride=OTHER_RIDE)],
        [point(1, ride=None), point(2)],
        [point(1), point(2, rider=OTHER_RIDER)],
    ],
    ids=["other-ride", "other-ride-first", "other-ride-last", "no-ride-first", "other-rider"],
)
def test_websocket_refuses_the_whole_message(client, persist, points):
    with client.websocket_connect(f"/ws/telemetry/ingest?token={ride_token()}") as ws:
        ws.send_json(points)
        assert ws.receive_json()["status"] == 403
    persist.assert_not_awaited()


def closing(ws) -> tuple[int, str]:
    with pytest.raises(WebSocketDisconnect) as closed:
        ws.receive_json()
    return closed.value.code, closed.value.reason


def test_websocket_ends_with_its_token(client, persist):
    ends_at = int(time.time()) + 2
    with client.websocket_connect(f"/ws/telemetry/ingest?token={ride_token(exp=ends_at)}") as ws:
        ws.send_json([point(1)])
        assert ws.receive_json()["type"] == "ack"
        ws.send_json({"type": "ping"})
        assert ws.receive_json()["type"] == "pong"
        assert closing(ws) == (4401, "Token expired")  # nothing more was sent
    assert ends_at <= time.time() < ends_at + 1
    persist.assert_awaited_once()


def test_points_taken_before_the_token_ended_are_acknowledged_and_later_ones_not(client, persist):
    ends_at = int(time.time()) + 2
    saved = persist.return_value

    async def slowly(*_args, **_kwargs):
        await asyncio.sleep(ends_at + 0.2 - time.time())
        return saved

    persist.side_effect = slowly
    with client.websocket_connect(f"/ws/telemetry/ingest?token={ride_token(exp=ends_at)}") as ws:
        ws.send_json([point(1)])
        ws.send_json([point(2)])
        answer = ws.receive_json()
        assert (answer["type"], answer["last_acked_seq"]) == ("ack", 1)
        assert closing(ws) == (4401, "Token expired")
    persist.assert_awaited_once()


def test_websocket_refuses_sign_in_token(client, persist):
    with pytest.raises(WebSocketDisconnect) as closed:
        with client.websocket_connect(f"/ws/telemetry/ingest?token={access_token()}"):
            pass
    assert (closed.value.code, closed.value.reason) == (4401, "Audience mismatch")


def test_main_compose_requires_ride_tokens_signed_with_the_shared_key():
    services = yaml.safe_load(COMPOSE.read_text(encoding="utf-8"))["services"]
    telemetry = services["telemetry"]["environment"]
    backend = services["backend"]["environment"]
    assert telemetry["TELEMETRY_INGEST_AUDIENCE_REQUIRED"] == (
        "${TELEMETRY_INGEST_AUDIENCE_REQUIRED:-1}"
    )
    assert backend["TELEMETRY_INGEST_JWT_SECRET"] == telemetry["TELEMETRY_INGEST_JWT_SECRET"]
