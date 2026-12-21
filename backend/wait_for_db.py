"""Block until the database server answers, however long its recovery takes.

Used by docker-entrypoint.sh when WAIT_FOR_DB=1 (home lab). A crashed PostgreSQL can
spend many minutes in recovery; a process that fails meanwhile depends on Docker to
start it again, and Docker gives up when that start itself fails.
"""

from __future__ import annotations

import os
import sys
import time

import psycopg2

# The server answered and refuses for a reason that waiting does not fix. The caller
# goes on and fails with its usual, loud error.
PERMANENT = ("password authentication failed", "does not exist", "no pg_hba.conf entry")
FIRST_DELAY = 1.0
MAX_DELAY = 15.0
REPORT_EVERY = 60.0


def wait(dsn: str, connect=psycopg2.connect, sleep=time.sleep, clock=time.monotonic) -> float:
    """Return the seconds spent waiting."""
    started = clock()
    delay = FIRST_DELAY
    reported = None
    while True:
        try:
            connect(dsn, connect_timeout=5).close()
            break
        except psycopg2.OperationalError as error:
            message = str(error)
            if any(reason in message for reason in PERMANENT):
                break
            now = clock()
            if reported is None or now - reported >= REPORT_EVERY:
                # The last line of libpq names the reason and holds no password.
                reason = message.strip().splitlines()[-1] if message.strip() else "no answer"
                print(f"waiting for the database ({now - started:.0f} s): {reason}", flush=True)
                reported = now
        sleep(delay)
        delay = min(delay * 2, MAX_DELAY)
    waited = clock() - started
    if reported is not None:
        print(f"database answers after {waited:.0f} s", flush=True)
    return waited


if __name__ == "__main__":
    url = os.environ.get("DATABASE_URL")
    if not url:
        sys.exit("WAIT_FOR_DB=1 needs DATABASE_URL")
    wait(url)
