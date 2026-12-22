"""Pytest hooks — keep the tests away from a Redis or a database somebody uses."""

from __future__ import annotations

import os
import socket
from urllib.parse import urlsplit

import pytest

# Nothing listens there. Before Django/settings read REDIS_URL (pytest loads conftest early).
os.environ.setdefault("REDIS_URL", "redis://127.0.0.1:1/15")


def foreign_services(environ=os.environ) -> list[str]:
    """Addresses the tests must not use: outside CI any Redis or PostgreSQL that answers.

    The tests clear the cache and write rows, and on a computer with WSL or Docker the
    default port may lead to a running server. ``PYTEST_ALLOW_SHARED_REDIS=1`` is for a
    Redis and a database started only for the tests.
    """
    if environ.get("CI") == "true" or environ.get("PYTEST_ALLOW_SHARED_REDIS") == "1":
        return []
    found = []
    for name, port in (("REDIS_URL", 6379), ("DATABASE_URL", 5432)):
        url = urlsplit(environ.get(name) or "")
        if not url.hostname:
            continue
        try:
            socket.create_connection((url.hostname, url.port or port), timeout=2).close()
        except OSError:
            continue
        found.append(f"{name} ({url.hostname}:{url.port or port})")
    return found


def pytest_configure(config):
    found = foreign_services()
    if found:
        pytest.exit(
            f"The tests would write to {', '.join(found)}. Set an address nobody uses, or "
            "PYTEST_ALLOW_SHARED_REDIS=1 when the service was started only for the tests.",
            returncode=4,
        )


def _redis_url_looks_shared() -> bool:
    url = (os.environ.get("REDIS_URL") or "").strip()
    if not url:
        return True
    return url.rstrip("/").endswith("/0") or "redis:6379/0" in url


@pytest.fixture(autouse=True)
def _simulator_light_blocks_real_redis(request):
    """simulator_light must never touch the laptop's live-rides hash."""
    if request.node.get_closest_marker("simulator_light") is None:
        return
    from core.fake_redis import install_pytest_redis

    install_pytest_redis()


@pytest.fixture(autouse=True)
def _request_limits_start_from_zero(monkeypatch):
    """Account ids repeat between tests, so one test must not use up the limit of another.

    The limits count in fixed windows. Their clock stands 30 seconds into a minute and an
    hour, so that no window ends in the middle of a test and the count starts again.
    """
    from django.core.cache import cache

    from core.throttling import SharedLimit

    cache.clear()
    monkeypatch.setattr(SharedLimit, "timer", staticmethod(lambda: 1_800_000_030.0))


def pytest_collection_modifyitems(config, items):
    if os.environ.get("PYTEST_ALLOW_SHARED_REDIS") == "1":
        return
    if not _redis_url_looks_shared():
        return
    skip = pytest.mark.skip(
        reason=(
            "simulator_integration requires PYTEST_ALLOW_SHARED_REDIS=1 or "
            "REDIS_URL not on db/0 (shared dev Redis)"
        )
    )
    for item in items:
        if item.get_closest_marker("simulator_integration"):
            item.add_marker(skip)
