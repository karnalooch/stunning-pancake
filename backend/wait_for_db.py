"""Block until the database server answers, however long its recovery takes.

Used by docker-entrypoint.sh when WAIT_FOR_DB=1 (home lab). A crashed PostgreSQL can
spend many minutes in recovery; a process that fails meanwhile depends on Docker to
start it again, and Docker gives up when that start itself fails.
"""

from __future__ import annotations

import os
import sys
import time
from urllib.parse import quote, urlsplit

import psycopg2

from database_url import with_password

# The server answered and refuses for a reason that waiting does not fix. The caller
# goes on and fails with its usual, loud error.
PERMANENT = ("password authentication failed", "does not exist", "no pg_hba.conf entry")
FIRST_DELAY = 1.0
MAX_DELAY = 15.0
REPORT_EVERY = 60.0
# Longer than any recovery seen here (18 minutes): a person has to look.
STUCK_AFTER = 45 * 60.0


def server_of(dsn: str) -> str:
    """Host and port only, never anything else of the address."""
    try:
        parts = urlsplit(dsn)
        return f"{parts.hostname}:{parts.port or 5432}"
    except ValueError:
        return "an unreadable address"


def first_line(error: Exception, password: str | None) -> str:
    """The line of libpq that names the reason, with the password blotted out."""
    lines = str(error).strip().splitlines()
    reason = lines[0] if lines else "no answer"
    if password:
        for form in (password, quote(password, safe="")):
            reason = reason.replace(form, "***")
    return reason


def wait(
    dsn: str,
    connect=psycopg2.connect,
    sleep=time.sleep,
    clock=time.monotonic,
    password: str | None = None,
) -> float:
    """Return the seconds spent waiting."""
    started = clock()
    delay = FIRST_DELAY
    reported = None
    stuck = False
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
                reason = first_line(error, password)
                print(f"waiting for the database ({now - started:.0f} s): {reason}", flush=True)
                reported = now
            if not stuck and now - started >= STUCK_AFTER:
                print(
                    f"ERROR: the database at {server_of(dsn)} has not answered for "
                    f"{(now - started) / 60:.0f} minutes; still waiting",
                    file=sys.stderr,
                    flush=True,
                )
                stuck = True
        sleep(delay)
        delay = min(delay * 2, MAX_DELAY)
    waited = clock() - started
    if reported is not None:
        print(f"database answers after {waited:.0f} s", flush=True)
    return waited


if __name__ == "__main__":
    password = os.environ.get("DB_PASSWORD")
    url = with_password(os.environ.get("DATABASE_URL"), password)
    if not url:
        sys.exit("WAIT_FOR_DB=1 needs DATABASE_URL")
    try:
        wait(url, password=password)
    except psycopg2.ProgrammingError:
        # The text of this error quotes the address.
        sys.exit("DATABASE_URL is not a valid database address")
