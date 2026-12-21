"""TimescaleDB pool and batched GPS insert queue."""

from __future__ import annotations

import asyncio
import logging
import os
import time
from datetime import UTC, datetime
from typing import Any
from urllib.parse import urlsplit

import asyncpg

from config import (
    DB_DSN,
    DB_POOL_MAX,
    DB_POOL_MIN,
    INGEST_BATCH_SIZE,
    INGEST_FLUSH_MS,
    INSERT_SQL,
    SKIP_DB,
)

DRAIN_USE_COPY = os.getenv("TELEMETRY_DRAIN_USE_COPY", "").strip().lower() in (
    "1",
    "true",
    "yes",
)

logger = logging.getLogger("telemetry")

# Longer than any recovery seen on the home server (18 minutes).
DB_STUCK_AFTER = 45 * 60.0

# INSERT_SQL keeps the point that is already stored. A batch sent again under a new id may
# repeat it (#538), but must not be confirmed when it says something else.
OTHER_CONTENT_SQL = """
    SELECT EXISTS (
        SELECT 1
        FROM unnest($2::float8[], $3::bigint[], $4::float8[], $5::float8[])
            AS sent (ts, seq, lat, lon)
        JOIN gps_points AS stored
            ON stored.activity_id = $1
            AND stored.time = to_timestamp(sent.ts)
            AND stored.seq = sent.seq
        WHERE stored.lat <> sent.lat OR stored.lon <> sent.lon
    )
"""

_pool: asyncpg.Pool | None = None
_insert_queue: asyncio.Queue[list[tuple]] | None = None
_insert_worker_task: asyncio.Task | None = None


class ReceiptCollisionError(RuntimeError):
    """A batch id or a point was presented again with other content."""


async def get_pool() -> asyncpg.Pool:
    global _pool
    if _pool is None:
        _pool = await asyncpg.create_pool(
            DB_DSN,
            min_size=DB_POOL_MIN,
            max_size=DB_POOL_MAX,
            command_timeout=30,
        )
        logger.info(
            "db.pool ready min=%d max=%d batch=%d",
            DB_POOL_MIN,
            DB_POOL_MAX,
            INGEST_BATCH_SIZE,
        )
    return _pool


def _server() -> str:
    """Host and port of the database, from the address as configured (without the password)."""
    try:
        parts = urlsplit(os.getenv("DATABASE_URL", ""))
        return f"{parts.hostname}:{parts.port or 5432}"
    except ValueError:
        return "an unreadable address"


async def wait_for_pool(sleep=asyncio.sleep, clock=time.monotonic) -> asyncpg.Pool:
    """Create the pool; with WAIT_FOR_DB=1 wait out a database that is down or recovering."""
    wait = os.getenv("WAIT_FOR_DB", "0") == "1"
    delay = 1.0
    started = clock()
    reported = None
    stuck = False
    while True:
        try:
            return await get_pool()
        # OSError covers a refused connection, an unknown host name and a timeout.
        except (OSError, asyncpg.CannotConnectNowError, asyncpg.ConnectionDoesNotExistError) as exc:
            if not wait:
                raise
            waited = clock() - started
            if reported is None or waited - reported >= 60:
                logger.warning("db.waiting seconds=%.0f reason=%s", waited, type(exc).__name__)
                reported = waited
            if not stuck and waited >= DB_STUCK_AFTER:
                logger.error("db.unreachable server=%s minutes=%.0f", _server(), waited / 60)
                stuck = True
        await sleep(delay)
        delay = min(delay * 2, 15.0)


def _sort_rows(rows: list[tuple]) -> list[tuple]:
    return sorted(rows, key=lambda r: (r[7] or 0, r[0], r[8] or 0))


def _rows_for_copy(rows: list[tuple]) -> list[tuple]:
    out: list[tuple] = []
    for r in rows:
        out.append(
            (
                datetime.fromtimestamp(float(r[0]), tz=UTC),
                r[1],
                r[2],
                float(r[3]),
                float(r[4]),
                float(r[5]),
                float(r[6]),
                r[7],
                r[8],
                r[9],
            )
        )
    return out


async def flush_insert_buffer(rows: list[tuple]) -> None:
    if not rows:
        return
    rows = _sort_rows(rows)
    pool = await get_pool()
    async with pool.acquire() as conn:
        if DRAIN_USE_COPY:
            await conn.copy_records_to_table(
                "gps_points",
                records=_rows_for_copy(rows),
                columns=[
                    "time",
                    "device_id",
                    "user_id",
                    "lat",
                    "lon",
                    "speed_ms",
                    "accuracy_m",
                    "activity_id",
                    "seq",
                    "altitude_m",
                ],
            )
        else:
            await conn.executemany(INSERT_SQL, rows)


async def persist_direct_batch_with_receipt(
    rows: list[tuple],
    *,
    client_batch_id: str,
    activity_id: int,
    user_id: int,
    point_count: int,
    dropped_privacy: int,
    max_seq: int,
    payload_fingerprint: str,
) -> bool:
    """Atomically persist public GPS rows and reserve the durable receipt.

    Returns ``True`` when this transaction created the receipt and GPS rows.
    A concurrent exact retry returns ``False`` after validating the already
    committed immutable receipt, including the payload fingerprint. Re-use of
    the same ``client_batch_id`` with a different fingerprint or metadata raises
    ``ReceiptCollisionError`` before any new GPS row is added. A point that is
    already stored with other coordinates raises it too and rolls everything back.

    The receipt reservation and GPS rows share one PostgreSQL transaction, so a
    rollback can never leave an ACK proof without its corresponding public GPS
    rows (or intentional privacy-drop count).
    """

    expected_numeric = {
        "activity_id": int(activity_id),
        "user_id": int(user_id),
        "point_count": int(point_count),
        "persisted_count": len(rows),
        "dropped_privacy": int(dropped_privacy),
        "max_seq": int(max_seq),
    }
    pool = await get_pool()
    async with pool.acquire() as conn:
        async with conn.transaction():
            inserted = await conn.fetchrow(
                """
                INSERT INTO telemetry_ingest_receipts (
                    client_batch_id, activity_id, user_id, point_count,
                    persisted_count, dropped_privacy, max_seq, payload_fingerprint
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                ON CONFLICT (client_batch_id) DO NOTHING
                RETURNING client_batch_id
                """,
                client_batch_id,
                expected_numeric["activity_id"],
                expected_numeric["user_id"],
                expected_numeric["point_count"],
                expected_numeric["persisted_count"],
                expected_numeric["dropped_privacy"],
                expected_numeric["max_seq"],
                payload_fingerprint,
            )
            if inserted is None:
                existing = await conn.fetchrow(
                    """
                    SELECT activity_id, user_id, point_count, persisted_count,
                           dropped_privacy, max_seq, payload_fingerprint
                    FROM telemetry_ingest_receipts
                    WHERE client_batch_id = $1
                    """,
                    client_batch_id,
                )
                fingerprint_matches = (
                    existing is not None
                    and existing["payload_fingerprint"] is not None
                    and str(existing["payload_fingerprint"]) == payload_fingerprint
                )
                metadata_matches = existing is not None and all(
                    int(existing[key]) == value for key, value in expected_numeric.items()
                )
                if not fingerprint_matches or not metadata_matches:
                    raise ReceiptCollisionError("client_batch_id immutable payload collision")
                return False

            if rows:
                await conn.executemany(INSERT_SQL, _sort_rows(rows))
                if await conn.fetchval(
                    OTHER_CONTENT_SQL,
                    expected_numeric["activity_id"],
                    [float(r[0]) for r in rows],
                    [r[8] for r in rows],
                    [float(r[3]) for r in rows],
                    [float(r[4]) for r in rows],
                ):
                    raise ReceiptCollisionError("stored point has other coordinates")
            return True


async def fetch_ingest_receipt(client_batch_id: str) -> dict[str, Any] | None:
    if SKIP_DB:
        return None
    pool = await get_pool()
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            """
            SELECT client_batch_id, activity_id, user_id, point_count,
                   persisted_count, dropped_privacy, max_seq, payload_fingerprint
            FROM telemetry_ingest_receipts
            WHERE client_batch_id = $1
            """,
            client_batch_id,
        )
    return dict(row) if row is not None else None


async def _insert_worker() -> None:
    assert _insert_queue is not None
    buffer: list[tuple] = []
    flush_interval = INGEST_FLUSH_MS / 1000.0
    while True:
        try:
            chunk = await asyncio.wait_for(_insert_queue.get(), timeout=flush_interval)
            buffer.extend(chunk)
            _insert_queue.task_done()
        except TimeoutError:
            pass
        except asyncio.CancelledError:
            if buffer:
                await flush_insert_buffer(buffer)
            raise

        if len(buffer) >= INGEST_BATCH_SIZE:
            batch = buffer
            buffer = []
            await flush_insert_buffer(batch)


async def enqueue_gps_rows(rows: list[tuple]) -> None:
    global _insert_queue, _insert_worker_task
    if not rows or SKIP_DB:
        return
    if _insert_queue is None:
        _insert_queue = asyncio.Queue(maxsize=max(INGEST_BATCH_SIZE * 20, 500))
        _insert_worker_task = asyncio.create_task(_insert_worker())
    while True:
        try:
            _insert_queue.put_nowait(rows)
            return
        except asyncio.QueueFull:
            await asyncio.sleep(0.001)


async def close_pool() -> None:
    global _insert_worker_task, _pool
    if _insert_worker_task is not None:
        _insert_worker_task.cancel()
        try:
            await _insert_worker_task
        except asyncio.CancelledError:
            pass
        _insert_worker_task = None
    if _pool:
        await _pool.close()
        _pool = None
