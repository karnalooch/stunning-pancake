"""Zones changed while the listener was disconnected are read again from the database."""

from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager

import pytest
import redis.asyncio as redis_lib

import privacy


class Pool:
    def __init__(self) -> None:
        self.rows: list[dict] = []
        self.fail = False

    @asynccontextmanager
    async def acquire(self):
        yield self

    async def fetch(self, _query):
        if self.fail:
            raise ConnectionError("database down")
        return list(self.rows)


def zone(zone_id: int) -> dict:
    return {"user_id": 1, "lat": 52.0, "lon": 21.0, "radius": 200.0, "id": zone_id}


class FakeRedis:
    """Just enough of the server side of pub/sub to drop the connection of a real client."""

    def __init__(self) -> None:
        self.writers: list[asyncio.StreamWriter] = []

    async def serve(self, reader, writer) -> None:
        self.writers.append(writer)
        try:
            while True:
                count = int((await reader.readuntil(b"\r\n"))[1:])
                args = []
                for _ in range(count):
                    await reader.readuntil(b"\r\n")
                    args.append((await reader.readuntil(b"\r\n"))[:-2])
                if args[0].upper() == b"HELLO":
                    writer.write(b"%1\r\n$5\r\nproto\r\n:3\r\n")
                elif args[0].upper() == b"SUBSCRIBE":
                    name = args[1]
                    writer.write(
                        b">3\r\n$9\r\nsubscribe\r\n$%d\r\n%s\r\n:1\r\n" % (len(name), name)
                    )
                else:
                    writer.write(b"+OK\r\n")
                await writer.drain()
        except (asyncio.IncompleteReadError, ConnectionError):
            pass

    def drop(self) -> None:
        for writer in self.writers:
            writer.close()
        self.writers.clear()


async def until(condition) -> None:
    async with asyncio.timeout(15):
        while not condition():
            await asyncio.sleep(0.01)


def cached_ids() -> list[int]:
    return [z["id"] for z in privacy.zones.get(1, [])]


@pytest.fixture(autouse=True)
def empty_cache():
    privacy.zones.clear()
    yield
    privacy.zones.clear()


@pytest.mark.asyncio
async def test_zones_are_read_again_after_a_reconnect(monkeypatch):
    server_side = FakeRedis()
    server = await asyncio.start_server(server_side.serve, "127.0.0.1", 0)
    port = server.sockets[0].getsockname()[1]
    monkeypatch.setattr(privacy, "REDIS_URL", f"redis://127.0.0.1:{port}/0")
    pool = Pool()
    pool.rows = [zone(1)]
    task = asyncio.create_task(privacy.privacy_zones_sync(pool))
    try:
        await until(lambda: cached_ids() == [1])
        pool.rows = [zone(2)]  # changed while nobody hears about it
        server_side.drop()
        await until(lambda: cached_ids() == [2])
    finally:
        task.cancel()
        server_side.drop()
        server.close()


@pytest.mark.asyncio
async def test_failed_read_keeps_the_zones_and_is_retried(monkeypatch):
    class PubSub:
        async def __aenter__(self):
            return self

        async def __aexit__(self, *_exc):
            return False

        async def subscribe(self, _channel):
            pass

        async def listen(self):
            yield {"type": "subscribe", "data": 1}
            await asyncio.Event().wait()

    class Client:
        def pubsub(self):
            return PubSub()

    pool = Pool()
    pool.fail = True
    seen: list[list[int]] = []

    async def no_wait(_seconds):
        seen.append(cached_ids())
        pool.fail = False
        pool.rows = [zone(2)]

    privacy.load_zones_from_rows([zone(1)])
    monkeypatch.setattr(redis_lib, "from_url", lambda *_args, **_kwargs: Client())
    real_sleep = asyncio.sleep
    monkeypatch.setattr(asyncio, "sleep", no_wait)
    task = asyncio.create_task(privacy.privacy_zones_sync(pool))
    try:
        for _ in range(100):
            if cached_ids() == [2]:
                break
            await real_sleep(0)
    finally:
        task.cancel()
    assert seen == [[1]]
    assert cached_ids() == [2]
