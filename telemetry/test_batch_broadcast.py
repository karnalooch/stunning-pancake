"""Batch ingest has one handler and broadcasts only stored points."""

from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

import durable_routes
import routes
from schemas import BatchPacket, GpsPacket

BATCH_PATH = "/api/telemetry/ingest/batch"


def test_batch_path_has_one_handler():
    handlers = [
        route.endpoint
        for router in (durable_routes.router, routes.router)
        for route in router.routes
        if route.path == BATCH_PATH
    ]
    assert handlers == [durable_routes.ingest_batch_durable]


@pytest.mark.asyncio
@pytest.mark.parametrize("with_seq", [True, False])
async def test_broadcast_uses_the_last_stored_point(monkeypatch, with_seq):
    packets = [
        GpsPacket(device_id="d", user_id=7, lat=lat, lon=21.0, seq=i if with_seq else None)
        for i, lat in enumerate((52.1, 52.2, 52.9), start=1)
    ]
    monkeypatch.setattr("ingest_service.is_in_privacy_zone", lambda _user, lat, _lon: lat > 52.5)
    monkeypatch.setattr(durable_routes, "enforce_current_ingest_scope", lambda **_kwargs: None)
    monkeypatch.setattr(durable_routes, "get_batch_receipt", AsyncMock(return_value=None))
    monkeypatch.setattr(durable_routes, "get_ingest_redis", AsyncMock(return_value=object()))
    monkeypatch.setattr(
        durable_routes,
        "check_ingest_allowed",
        AsyncMock(return_value=SimpleNamespace(allowed=True, should_queue_active_sessions=False)),
    )
    persist = AsyncMock(return_value={"inserted": 2, "queued": False, "ingest_mode": "direct"})
    monkeypatch.setattr(durable_routes, "persist_ingest_rows", persist)
    broadcast = AsyncMock()
    monkeypatch.setattr(durable_routes, "maybe_broadcast", broadcast)

    response = await durable_routes.ingest_batch_durable(
        BatchPacket(client_batch_id="b", packets=packets)
    )

    assert response["dropped_privacy"] == 1
    sent = broadcast.await_args.args[0]
    assert (sent["lat"], sent["device_id"], sent["user_id"]) == (52.2, "d", 7)
    assert sent["batch_size"] == 2
