"""Limits shared by all processes: addresses, registration, sign-in, and life without Redis."""

import logging
import os
import time
import uuid
from unittest import mock

import pytest
from django.conf import settings
from django.core.cache import caches
from django.core.cache.backends.redis import RedisCache
from django.urls import reverse
from redis.exceptions import ConnectionError as RedisConnectionError, RedisError
from rest_framework.test import APIClient

from core import throttling
from users.mfa import _totp_at, generate_totp_secret
from users.models import User

PASSWORD = "Przerzutka-7395"


@pytest.fixture(autouse=True)
def fresh_limits():
    throttling._redis_down_until = 0.0
    caches["limits_fallback"].clear()
    # The middle of a window, so that no test runs over its end.
    with mock.patch.object(throttling.SharedLimit, "timer", staticmethod(lambda: 1_800_000_030.0)):
        yield
    throttling._redis_down_until = 0.0


def post(name, data, address="203.0.113.7", forwarded=None):
    headers = {"HTTP_X_FORWARDED_FOR": forwarded} if forwarded else {}
    return APIClient().post(reverse(name), data, format="json", REMOTE_ADDR=address, **headers)


def sign_in(password=PASSWORD, **where):
    return post("token_obtain_pair", {"username": "rider", "password": password}, **where)


def register(n, password=PASSWORD, **where):
    form = {"username": f"new{n}", "email": f"new{n}@test.com", "password": password}
    return post("register", form, **where)


@pytest.fixture
def rider(db):
    return User.objects.create_user(username="rider", email="rider@test.com", password=PASSWORD)


class BrokenRedis:
    """What the Redis cache does when nobody answers."""

    calls = 0

    def add(self, *args):
        BrokenRedis.calls += 1
        raise RedisConnectionError("redis://:secret@redis:6379/0")


@pytest.fixture
def no_redis():
    BrokenRedis.calls = 0
    real = throttling.caches
    broken = {"limits": BrokenRedis(), "limits_fallback": real["limits_fallback"]}
    with mock.patch.object(throttling, "caches", broken):
        yield


# --- sign-in -----------------------------------------------------------------


def test_sign_in_five_times_a_minute_per_address(rider):
    assert [sign_in("wrong").status_code for _ in range(5)] == [401] * 5
    refused = sign_in()
    assert refused.status_code == 429
    assert int(refused["Retry-After"]) == 30
    assert refused.json() == {"detail": "Za dużo prób. Spróbuj ponownie za 30 sekund."}
    assert sign_in(address="203.0.113.8").status_code == 200


def test_made_up_forwarded_addresses_do_not_avoid_the_limit(rider):
    """The proxy adds the real address at the end; what the client wrote stays in front."""
    codes = [sign_in("wrong", forwarded=f"10.0.0.{i}, 198.51.100.4").status_code for i in range(6)]
    assert codes == [401] * 5 + [429]
    assert sign_in(forwarded="10.0.0.1, 198.51.100.5").status_code == 200


def test_session_refresh_does_not_use_the_other_limits(rider):
    refresh = sign_in().json()["refresh"]
    for _ in range(40):
        answer = post("token_refresh", {"refresh": refresh})
        assert answer.status_code == 200
        refresh = answer.json().get("refresh", refresh)
    for _ in range(5):
        sign_in("wrong")
    assert sign_in().status_code == 429
    assert post("token_refresh", {"refresh": refresh}).status_code == 200


# --- registration ------------------------------------------------------------


def test_five_new_accounts_an_hour_per_address(db):
    assert [register(n).status_code for n in range(6)] == [201] * 5 + [429]
    assert User.objects.count() == 5
    assert register(7, address="203.0.113.8").status_code == 201


def test_a_refused_form_does_not_use_up_the_limit(db):
    assert [register(n, password="password").status_code for n in range(8)] == [400] * 8
    assert register(1).status_code == 201


# --- Redis -------------------------------------------------------------------


def test_without_redis_people_sign_in_the_limit_stays_and_the_log_says_so(rider, no_redis, caplog):
    with caplog.at_level(logging.WARNING, logger="core.throttling"):
        assert sign_in().status_code == 200
        assert [sign_in("wrong").status_code for _ in range(5)] == [401] * 4 + [429]
    errors = [r for r in caplog.records if r.levelno == logging.ERROR]
    assert len(errors) == 1
    assert "redis_unavailable" in errors[0].getMessage()
    assert "secret" not in errors[0].getMessage()
    assert BrokenRedis.calls == 1  # the other requests did not wait for it


def test_redis_is_tried_again_and_used_once_it_is_back(no_redis, caplog):
    throttling.count_request("k", 60)
    throttling.count_request("k", 60)
    assert BrokenRedis.calls == 1
    throttling._redis_down_until = 1e-9  # the pause is over
    throttling.count_request("k", 60)
    assert BrokenRedis.calls == 2

    throttling._redis_down_until = 1e-9
    throttling.caches["limits"] = caches["limits"]
    with caplog.at_level(logging.WARNING, logger="core.throttling"):
        assert throttling.count_request("k", 60) == (1, caches["limits"])
    assert "redis_back" in caplog.text


def test_a_dead_redis_is_given_up_quickly():
    dead = RedisCache("redis://127.0.0.1:1/0", settings.LIMITS_REDIS_CACHE)
    started = time.monotonic()
    with pytest.raises(RedisError):
        dead.add("k", 1, 60)
    assert time.monotonic() - started < 3


@pytest.mark.skipif(not os.getenv("CI"), reason="only CI: a local Redis may be a running server")
def test_two_processes_share_one_count_in_real_redis():
    processes = [
        RedisCache(settings.LIMITS_REDIS_CACHE["LOCATION"], settings.LIMITS_REDIS_CACHE)
        for _ in range(2)
    ]
    key = f"test-{uuid.uuid4()}"
    try:
        counts = [throttling._count_in(processes[i % 2], key, 60) for i in range(4)]
        assert counts == [1, 2, 3, 4]
        assert processes[0].decr(key) == 3
        assert 0 < processes[1]._cache.get_client().ttl(processes[1].make_key(key)) <= 60
    finally:
        processes[0].delete(key)


def operator(name="operator"):
    return User.objects.create_user(
        username=name,
        password=PASSWORD,
        role="TENANT_ADMIN",
        mfa_enabled=True,
        mfa_secret=generate_totp_secret(),
    )


def codes_of(user):
    """A right and a wrong code for now."""
    now = int(time.time()) // 30
    valid = {_totp_at(user.mfa_secret, now + step) for step in range(-2, 4)}
    return _totp_at(user.mfa_secret, now), next(
        code for code in (f"{n:06}" for n in range(9)) if code not in valid
    )


def give_code(user, name, code):
    """One attempt, each from another address."""
    give_code.address = getattr(give_code, "address", 0) + 1
    address = f"198.51.100.{give_code.address % 250}"
    if name == "token_obtain_pair":
        data = {"username": user.username, "password": PASSWORD, "mfa_code": code}
        return post(name, data, address=address)
    client = APIClient()
    client.force_authenticate(user, token={"mfa_verified": True})
    data = {"code": code, "current_code": code}
    return client.post(reverse(name), data, format="json", REMOTE_ADDR=address)


@pytest.mark.django_db
@pytest.mark.parametrize(
    "name",
    ["token_obtain_pair", "mfa-verify-session", "mfa-setup", "mfa-enable", "mfa-disable"],
)
def test_an_account_gets_five_mfa_codes_a_minute(name):
    user = operator()
    if name == "mfa-disable":
        User.objects.filter(pk=user.pk).update(role="ATHLETE")
        user.refresh_from_db()
    good, wrong = codes_of(user)
    for _ in range(5):
        assert give_code(user, name, wrong).status_code == 400
    answer = give_code(user, name, good)
    assert answer.status_code == 429
    assert int(answer["Retry-After"]) == 30
    user.refresh_from_db()
    assert user.mfa_enabled

    other = operator("other")
    assert give_code(other, "mfa-verify-session", codes_of(other)[0]).status_code == 200


@pytest.mark.django_db
def test_the_mfa_limit_is_one_for_all_endpoints():
    user = operator()
    good, wrong = codes_of(user)
    for name in ("token_obtain_pair", "mfa-verify-session", "mfa-enable") * 2:
        answer = give_code(user, name, wrong)
    assert answer.status_code == 429
    assert give_code(user, "token_obtain_pair", good).status_code == 429


@pytest.mark.django_db
def test_asking_for_the_code_uses_up_no_attempt():
    """The first sign-in of an operator has no code yet, and a bad password no account."""
    user = operator()
    good, _wrong = codes_of(user)
    for _ in range(6):
        assert give_code(user, "token_obtain_pair", "").status_code == 400
    assert give_code(user, "token_obtain_pair", good).status_code == 200
