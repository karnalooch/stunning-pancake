"""Batches of a ride sent out of order and sent again, through the durable endpoint.

The database and Redis are replaced by memory; the route, the dedupe lookup and the
persist path of the service run as they are.
"""

from __future__ import annotations

import pytest
from fastapi import HTTPException

import durable_routes
import ingest_service
from db import ReceiptCollisionError
from schemas import BatchPacket, GpsPacket


class Guard:
    allowed = True
    should_queue_active_sessions = False
    retry_after = 0


class Redis:
    def __init__(self) -> None:
        self.values: dict[str, str] = {}
        self.down = False

    async def get(self, key):
        return self.values.get(key)

    async def set(self, key, value, **_kwargs):
        if self.down:
            raise ConnectionError("redis down")
        self.values[key] = value


class Server:
    def __init__(self) -> None:
        self.redis = Redis()
        self.receipts: dict[str, dict] = {}
        self.points: list[tuple] = []
        self.writes = 0
        self.database_down = False

    async def fetch(self, client_batch_id):
        return self.receipts.get(client_batch_id)

    async def persist(self, rows, *, client_batch_id, **receipt):
        if self.database_down:
            raise ConnectionError("database down")
        if client_batch_id in self.receipts:
            raise ReceiptCollisionError("already stored")
        self.writes += 1
        self.points.extend(rows)
        self.receipts[client_batch_id] = {
            "client_batch_id": client_batch_id,
            "persisted_count": len(rows),
            **receipt,
        }
        return True

    def stored_seqs(self) -> list[int]:
        return sorted(row[8] for row in self.points)


@pytest.fixture
def server(monkeypatch) -> Server:
    state = Server()

    async def redis():
        return state.redis

    async def allow(*_args):
        return Guard()

    async def silent(_payload):
        return None

    monkeypatch.setattr(ingest_service, "SKIP_DB", False)
    monkeypatch.setattr(ingest_service, "get_ingest_redis", redis)
    monkeypatch.setattr(ingest_service, "fetch_ingest_receipt", state.fetch)
    monkeypatch.setattr(ingest_service, "persist_direct_batch_with_receipt", state.persist)
    monkeypatch.setattr(ingest_service, "is_in_privacy_zone", lambda *_args: False)
    monkeypatch.setattr(durable_routes, "get_ingest_redis", redis)
    monkeypatch.setattr(durable_routes, "check_ingest_allowed", allow)
    monkeypatch.setattr(durable_routes, "maybe_broadcast", silent)
    monkeypatch.setattr(durable_routes, "enforce_current_ingest_scope", lambda **_kwargs: None)
    return state


def batch(client_batch_id: str, *seqs: int) -> BatchPacket:
    return BatchPacket(
        client_batch_id=client_batch_id,
        activity_id=42,
        packets=[
            GpsPacket(
                device_id="device-1",
                user_id=7,
                activity_id=42,
                lat=52.1,
                lon=21.0 + seq / 10_000,
                timestamp=1_700_000_000.0 + seq,
                seq=seq,
            )
            for seq in seqs
        ],
    )


async def send(value: BatchPacket) -> dict:
    return await durable_routes.ingest_batch_durable(value)


async def status_of(value: BatchPacket) -> int:
    with pytest.raises(HTTPException) as caught:
        await send(value)
    return caught.value.status_code


@pytest.mark.asyncio
async def test_later_batches_are_taken_before_earlier_ones(server):
    answers = [
        await send(batch("c", 5, 6)),
        await send(batch("a", 1, 2)),
        await send(batch("b", 3, 4)),
    ]

    assert all(answer["acked"] for answer in answers)
    assert server.stored_seqs() == [1, 2, 3, 4, 5, 6]
    assert {r["max_seq"] for r in server.receipts.values()} == {2, 4, 6}


@pytest.mark.asyncio
async def test_a_failed_write_is_not_remembered_as_received(server):
    server.database_down = True
    with pytest.raises(ConnectionError):
        await send(batch("a", 1, 2))
    assert server.redis.values == {}
    assert server.receipts == {}

    server.database_down = False
    answer = await send(batch("a", 1, 2))

    assert answer["acked"] is True
    assert "deduped" not in answer
    assert server.stored_seqs() == [1, 2]


@pytest.mark.asyncio
async def test_a_retry_after_redis_forgot_everything_writes_nothing_again(server):
    await send(batch("a", 1, 2))
    server.redis.values.clear()

    answer = await send(batch("a", 1, 2))

    assert (answer["acked"], answer["deduped"], answer["max_seq"]) == (True, True, 2)
    assert server.writes == 1


@pytest.mark.asyncio
async def test_redis_failing_after_the_write_ends_in_one_stored_copy(server):
    server.redis.down = True
    with pytest.raises(ConnectionError):
        await send(batch("a", 1, 2))  # stored, but the phone got no answer

    server.redis.down = False
    answer = await send(batch("a", 1, 2))

    assert (answer["acked"], answer["deduped"]) == (True, True)
    assert server.writes == 1


@pytest.mark.asyncio
async def test_the_same_identifier_with_other_points_is_refused(server):
    await send(batch("a", 1, 2))

    assert await status_of(batch("a", 3, 4)) == 409
    assert await status_of(batch("a", 2, 1)) == 409  # the content includes the order
    assert server.stored_seqs() == [1, 2]


@pytest.mark.asyncio
async def test_a_number_twice_in_one_batch_is_refused(server):
    assert await status_of(batch("a", 1, 2, 2)) == 422
    assert (server.writes, server.redis.values) == (0, {})
