"""With WAIT_FOR_DB=1 the service waits for a database that is down or recovering."""

import asyncio

import asyncpg
import pytest

import config
import db


def _run(monkeypatch, errors, wait="1"):
    pauses: list[float] = []
    now = [0.0]
    attempts = iter(errors)

    async def get_pool():
        error = next(attempts, None)
        if error:
            raise error
        return "pool"

    async def sleep(seconds):
        pauses.append(seconds)
        now[0] += seconds

    monkeypatch.setenv("WAIT_FOR_DB", wait)
    monkeypatch.setattr(db, "get_pool", get_pool)
    return asyncio.run(db.wait_for_pool(sleep=sleep, clock=lambda: now[0])), pauses


def test_waits_longer_than_twenty_minutes_without_spinning(monkeypatch):
    errors = [asyncpg.CannotConnectNowError("recovery"), ConnectionRefusedError()] * 50
    pool, pauses = _run(monkeypatch, errors)
    assert pool == "pool"
    assert sum(pauses) > 20 * 60
    assert min(pauses) >= 1 and max(pauses) == 15


def test_without_the_switch_it_fails_at_once(monkeypatch):
    with pytest.raises(ConnectionRefusedError):
        _run(monkeypatch, [ConnectionRefusedError()], wait="0")


def test_after_45_minutes_one_error_names_only_host_and_port(monkeypatch, caplog):
    monkeypatch.setattr(db, "DB_DSN", "postgres://rider:s3cr%40t@db:5432/name")
    _run(monkeypatch, [ConnectionRefusedError()] * 400)
    errors = [r.getMessage() for r in caplog.records if r.levelname == "ERROR"]
    assert errors == ["db.unreachable server=db:5432 minutes=45"]
    assert "s3cr" not in caplog.text


def test_password_is_encoded_the_same_way_as_in_the_backend():
    assert (
        config.with_password("postgres://app@db:5432/name", "p@:/#?% x")
        == "postgres://app:p%40%3A%2F%23%3F%25%20x@db:5432/name"
    )
