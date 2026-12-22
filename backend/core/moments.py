"""Moments are compared as instants.

Two aware datetimes with the same tzinfo are compared by their wall clock, with the fold ignored:
in the hour that repeats when the clocks go back (Europe/Warsaw, the last Sunday of October) two
moments an hour apart would be the same one. Converting both to UTC first compares the instants.
"""

from __future__ import annotations

from datetime import UTC, datetime


def same_moment(a: datetime | None, b: datetime | None) -> bool:
    if a is None or b is None:
        return a is b
    return a.astimezone(UTC) == b.astimezone(UTC)
