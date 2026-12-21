"""With WAIT_FOR_DB=1 the service waits for a database that is down or recovering."""

import asyncio

import asyncpg
import pytest

import db


def _run(monkeypatch, errors, wait="1"):
    pauses: list[float] = []
    attempts = iter(errors)

    async def get_pool():
        error = next(attempts, None)
        if error:
            raise error
        return "pool"

    async def sleep(seconds):
        pauses.append(seconds)

    monkeypatch.setenv("WAIT_FOR_DB", wait)
    monkeypatch.setattr(db, "get_pool", get_pool)
    return asyncio.run(db.wait_for_pool(sleep=sleep)), pauses


def test_waits_longer_than_twenty_minutes_without_spinning(monkeypatch):
    errors = [asyncpg.CannotConnectNowError("recovery"), ConnectionRefusedError()] * 50
    pool, pauses = _run(monkeypatch, errors)
    assert pool == "pool"
    assert sum(pauses) > 20 * 60
    assert min(pauses) >= 1 and max(pauses) == 15


def test_without_the_switch_it_fails_at_once(monkeypatch):
    with pytest.raises(ConnectionRefusedError):
        _run(monkeypatch, [ConnectionRefusedError()], wait="0")
