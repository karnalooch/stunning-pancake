"""Refresh rotation when the answer with the new token is lost (#460).

Everything goes through the public endpoint; "P" is the token the phone sent,
"S" the one in the answer it may never have received.
"""

import logging
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from threading import Barrier
from unittest import skipUnless

import pytest
from django.core.cache import cache
from django.db import connection, connections
from django.test import TransactionTestCase
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken

from users.models import User

pytestmark = pytest.mark.django_db


@pytest.fixture(autouse=True)
def _no_throttling_between_tests():
    cache.clear()


@pytest.fixture
def user():
    return User.objects.create_user(
        username="rider", email="rider@test.com", password="pass12345", role="ATHLETE"
    )


@pytest.fixture
def login(user):
    response = APIClient().post(
        reverse("token_obtain_pair"), {"username": "rider", "password": "pass12345"}, format="json"
    )
    assert response.status_code == 200
    return response.data


def refresh(token):
    # secure: the full suite runs without DEBUG, where plain HTTP is redirected.
    return APIClient().post(
        reverse("token_refresh"), {"refresh": token}, format="json", secure=True
    )


def jti(token):
    return RefreshToken(token, verify=False)["jti"]


def rotated(token):
    response = refresh(token)
    assert response.status_code == 200
    return response.data


def assert_refused(token):
    response = refresh(token)
    assert response.status_code == 401
    return response.data


def age_rotation(token, seconds):
    """Pretend ``token`` was rotated ``seconds`` ago."""
    updated = BlacklistedToken.objects.filter(token__jti=jti(token)).update(
        blacklisted_at=timezone.now() - timedelta(seconds=seconds)
    )
    assert updated == 1


def test_lost_answer_is_given_again_and_the_session_goes_on(login):
    lost = rotated(login["refresh"])
    again = rotated(login["refresh"])
    assert dict(again) == dict(lost)

    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {again['access']}")
    assert client.get(reverse("profile")).status_code == 200
    following = rotated(again["refresh"])
    assert following["refresh"] != again["refresh"]
    assert rotated(following["refresh"])


def test_a_deleted_account_signs_in_again(login, user):
    used = login["refresh"]
    unused = rotated(used)["refresh"]
    user.delete()
    for token in (used, unused):
        assert_refused(token)


def test_repeating_creates_no_further_tokens(login):
    before = OutstandingToken.objects.count()
    answers = [rotated(login["refresh"]) for _ in range(10)]
    assert len({a["refresh"] for a in answers}) == 1
    assert len({a["access"] for a in answers}) == 1
    assert OutstandingToken.objects.count() == before + 1
    assert BlacklistedToken.objects.count() == 1


def test_window_ends(login, settings):
    assert 0 < settings.JWT_REFRESH_REUSE_GRACE_SECONDS <= 60
    settings.JWT_REFRESH_REUSE_GRACE_SECONDS = 30
    successor = rotated(login["refresh"])["refresh"]
    age_rotation(login["refresh"], 25)
    assert rotated(login["refresh"])["refresh"] == successor
    age_rotation(login["refresh"], 31)
    assert assert_refused(login["refresh"])["code"] == "token_not_valid"
    # The refusal costs the holder of the successor nothing.
    assert rotated(successor)


def test_repeating_does_not_prolong_the_window(login):
    rotated(login["refresh"])
    age_rotation(login["refresh"], 40)
    started = BlacklistedToken.objects.get(token__jti=jti(login["refresh"])).blacklisted_at
    rotated(login["refresh"])
    after = BlacklistedToken.objects.get(token__jti=jti(login["refresh"])).blacklisted_at
    assert after == started


def test_window_can_be_switched_off(login, settings):
    settings.JWT_REFRESH_REUSE_GRACE_SECONDS = 0
    successor = rotated(login["refresh"])["refresh"]
    assert_refused(login["refresh"])
    assert rotated(successor)


def test_only_the_immediately_previous_token(login):
    second = rotated(login["refresh"])["refresh"]
    third = rotated(second)["refresh"]
    assert_refused(login["refresh"])
    assert rotated(second)["refresh"] == third
    rotated(third)
    assert_refused(second)


def test_revoking_the_successor_refuses_the_previous_token_at_once(login):
    successor = rotated(login["refresh"])["refresh"]
    RefreshToken(successor).blacklist()
    assert_refused(login["refresh"])
    assert_refused(successor)


def test_revoking_all_tokens_of_the_user_works_at_once(login, user):
    rotated(login["refresh"])
    for outstanding in OutstandingToken.objects.filter(user=user):
        BlacklistedToken.objects.get_or_create(token=outstanding)
    assert_refused(login["refresh"])


def test_a_token_revoked_before_it_was_rotated_has_no_window(login):
    RefreshToken(login["refresh"]).blacklist()
    before = OutstandingToken.objects.count()
    assert_refused(login["refresh"])
    assert OutstandingToken.objects.count() == before


def test_deactivated_account_is_refused_at_once(login, user):
    successor = rotated(login["refresh"])["refresh"]
    user.is_active = False
    user.save()
    assert assert_refused(login["refresh"])["detail"].code == "no_active_account"
    assert_refused(successor)


def test_other_tokens_are_refused_as_before(login):
    assert_refused(login["access"])
    assert_refused(login["refresh"][:-2] + "xx")
    expired = RefreshToken(login["refresh"])
    expired.set_exp(lifetime=-timedelta(seconds=1))
    assert_refused(str(expired))
    assert refresh("").status_code == 400


def test_claims_and_lifetimes_stay(user):
    source = RefreshToken.for_user(user)
    source["mfa_verified"] = True
    first = rotated(str(source))
    again = rotated(str(source))
    for answer in (first, again):
        new = RefreshToken(answer["refresh"])
        access = AccessToken(answer["access"])
        assert new["mfa_verified"] is True and access["mfa_verified"] is True
        assert new["user_id"] == access["user_id"] == str(user.id)
        assert new["exp"] - new["iat"] == RefreshToken.lifetime.total_seconds()
        assert access["exp"] - access["iat"] == AccessToken.lifetime.total_seconds()
        assert len({new["jti"], access["jti"], source["jti"]}) == 3


def test_new_tokens_are_neither_stored_nor_logged(login, caplog):
    with caplog.at_level(logging.DEBUG):
        answer = rotated(login["refresh"])
        rotated(login["refresh"])
        age_rotation(login["refresh"], 3600)
        assert_refused(login["refresh"])
    stored = " ".join(OutstandingToken.objects.values_list("token", flat=True))
    for secret in (answer["refresh"], answer["access"]):
        assert secret not in stored
    # Not even the presented token is copied into the successor's row.
    assert OutstandingToken.objects.get(jti=jti(answer["refresh"])).token == ""
    for secret in (answer["refresh"], answer["access"], login["refresh"]):
        assert secret not in caplog.text
        assert secret.rsplit(".", 1)[1] not in caplog.text


@skipUnless(connection.vendor == "postgresql", "needs real concurrent transactions")
class ParallelRefreshTests(TransactionTestCase):
    """A Django test case, because run_pytest.py always uses SQLite.

    The full suite (``manage.py test``) runs it on PostgreSQL in CI.
    """

    def setUp(self):
        cache.clear()

    def test_parallel_requests_get_one_successor(self):
        user = User.objects.create_user(
            username="rider", email="rider@test.com", password="pass12345", role="ATHLETE"
        )
        token = str(RefreshToken.for_user(user))
        workers = 8
        barrier = Barrier(workers, timeout=30)

        def one(_):
            try:
                barrier.wait()
                response = refresh(token)
                return (
                    response.status_code,
                    response.data.get("refresh"),
                    response.data.get("access"),
                )
            finally:
                connections.close_all()

        with ThreadPoolExecutor(workers) as pool:
            answers = set(pool.map(one, range(workers)))
        # No assertEqual on the answers: a failure would print the tokens.
        self.assertEqual(len(answers), 1)
        self.assertEqual(answers.pop()[0], 200)
        self.assertEqual(OutstandingToken.objects.filter(user=user).count(), 2)
