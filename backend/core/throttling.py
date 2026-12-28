"""Request limits counted once for all server processes.

The count lives in Redis (``CACHES["limits"]``). While Redis is unavailable each
process counts in its own memory: signing in goes on, the limit still applies
(per process, so at most the number of processes times higher) and the log says
so as an error. Redis is tried again every ``RETRY_REDIS_AFTER`` seconds.
"""

import logging
import time

from django.core.cache import caches
from redis.exceptions import RedisError
from rest_framework import throttling
from rest_framework.exceptions import Throttled

logger = logging.getLogger(__name__)

RETRY_REDIS_AFTER = 30

_redis_down_until = 0.0


def _count_in(cache, key: str, seconds: int) -> int:
    if cache.add(key, 1, seconds):
        return 1
    try:
        return cache.incr(key)
    except ValueError:  # it expired between the two calls
        cache.set(key, 1, seconds)
        return 1


def count_request(key: str, seconds: int):
    """Add one to ``key``; returns the new count and the cache that holds it."""
    global _redis_down_until

    if time.monotonic() >= _redis_down_until:
        shared = caches["limits"]
        try:
            count = _count_in(shared, key, seconds)
        except (RedisError, OSError) as exc:
            _redis_down_until = time.monotonic() + RETRY_REDIS_AFTER
            logger.error(
                "limits.redis_unavailable err=%s: each process counts requests on its own",
                type(exc).__name__,
            )
        else:
            if _redis_down_until:
                _redis_down_until = 0.0
                logger.warning("limits.redis_back: requests are counted for all processes again")
            return count, shared
    own = caches["limits_fallback"]
    return _count_in(own, key, seconds), own


class SharedLimit(throttling.SimpleRateThrottle):
    """A DRF limit with one atomic counter per fixed window instead of a list of times.

    DRF reads and writes the list in two steps, so parallel requests could pass together.
    """

    window_left = None

    def allow_request(self, request, view):
        if self.rate is None:
            return True
        key = self.get_cache_key(request, view)
        if key is None:
            return True
        now = self.timer()
        self.window_left = self.duration - now % self.duration
        self.key = f"{key}:{int(now // self.duration)}"
        count, self.counted_in = count_request(self.key, self.duration)
        return count <= self.num_requests

    def wait(self):
        return self.window_left


class AnonRateThrottle(SharedLimit, throttling.AnonRateThrottle):
    pass


class UserRateThrottle(SharedLimit, throttling.UserRateThrottle):
    pass


class _AddressLimit(SharedLimit):
    """Per client address, whoever the request says it is from."""

    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


class RideImportRateThrottle(UserRateThrottle):
    """Uploaded ride files of one account, taken or refused (#962)."""

    scope = "ride_import"


class LoginRateThrottle(_AddressLimit):
    scope = "login"


class SessionRefreshRateThrottle(_AddressLimit):
    """Apart from ``anon``: many phones may share one address and must stay signed in."""

    scope = "refresh"


class _AccountLimit(SharedLimit):
    """Attempts for one account, right or wrong, from whichever address."""

    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": self.account_id}

    def allows(self, user) -> bool:
        self.account_id = user.pk
        return self.allow_request(None, None)

    def count(self, user):
        if not self.allows(user):
            raise Throttled(self.wait())


class MFACodeLimit(_AccountLimit):
    """MFA codes, whichever endpoint takes them."""

    scope = "mfa_code"


class OldPasswordLimit(_AccountLimit):
    """The present password, asked for when it is changed."""

    scope = "old_password"


class PasswordResetLimit(_AccountLimit):
    """Messages with a reset link. Over the limit none is sent and the answer is the same."""

    scope = "password_reset"


class RegisterRateThrottle(_AddressLimit):
    """Counts accounts created. A refused form gives its place back (``give_back``)."""

    scope = "register"
    counted_in = None

    def allow_request(self, request, view):
        allowed = super().allow_request(request, view)
        if allowed:
            view.register_limit = self
        return allowed

    def give_back(self):
        if self.counted_in is None:
            return
        try:
            self.counted_in.decr(self.key)
        except (ValueError, RedisError, OSError):
            pass  # the window has ended or Redis is gone: nothing to give back
