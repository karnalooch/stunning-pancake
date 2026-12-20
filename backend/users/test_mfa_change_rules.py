"""Who may set up MFA, and what a change of working MFA needs."""

import time

import pytest
from django.core.cache import cache
from django.urls import reverse
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from users.jwt_views import restricted_token_pair_for_user, token_pair_for_user
from users.mfa import _totp_at, generate_totp_secret
from users.models import User

pytestmark = pytest.mark.django_db

ROLES = ["GLOBAL_OWNER", "TENANT_ADMIN", "TENANT_MODERATOR"]


@pytest.fixture(autouse=True)
def unused_request_limits():
    cache.clear()


def account(role, *, mfa):
    secret = generate_totp_secret() if mfa else ""
    return User.objects.create_user(
        username=role.lower(), password="x", role=role, mfa_enabled=mfa, mfa_secret=secret
    )


def post(view, access, **data):
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    return client.post(reverse(view), data, format="json")


def code(secret):
    return _totp_at(secret, int(time.time()) // 30)


def stored(user):
    user.refresh_from_db()
    return user.mfa_enabled, user.mfa_secret, user.mfa_secret_pending


def impersonating(user):
    owner = User.objects.create_user(
        username="boss", password="x", role="GLOBAL_OWNER", mfa_enabled=True
    )
    client = APIClient()
    client.force_authenticate(owner)
    return client.post(reverse("impersonate", kwargs={"target_user_id": user.id})).data["access"]


@pytest.mark.parametrize("role", ROLES)
def test_first_setup_works_with_the_session_for_enrolment(role):
    user = account(role, mfa=False)
    access = restricted_token_pair_for_user(user)["access"]

    secret = post("mfa-setup", access).data["secret"]
    enabled = post("mfa-enable", access, code=code(secret))

    assert enabled.status_code == 200
    assert AccessToken(enabled.data["access"])["mfa_verified"] is True
    assert stored(user) == (True, secret, "")


@pytest.mark.parametrize("role", ROLES)
def test_restricted_session_cannot_change_working_mfa(role):
    user = account(role, mfa=True)
    user.mfa_secret_pending = generate_totp_secret()
    user.save()
    before = stored(user)
    access = restricted_token_pair_for_user(user)["access"]

    now = code(user.mfa_secret)
    assert post("mfa-setup", access, current_code=now).status_code == 403
    for data in ({"code": code(user.mfa_secret_pending)}, {"code": now}):
        assert post("mfa-enable", access, current_code=now, **data).status_code == 403
    assert stored(user) == before


def test_full_session_changes_mfa_only_with_the_current_code():
    user = account("TENANT_ADMIN", mfa=True)
    old = user.mfa_secret
    access = token_pair_for_user(user)["access"]

    for wrong in ({}, {"current_code": "000000"}, {"current_code": None}):
        assert post("mfa-setup", access, **wrong).status_code == 400
    assert stored(user) == (True, old, "")

    new = post("mfa-setup", access, current_code=code(old)).data["secret"]
    assert stored(user) == (True, old, new)  # the old one works until the new one is confirmed

    cache.clear()  # a minute later: the codes of an account are limited
    for wrong in ({}, {"current_code": "000000"}, {"current_code": code(new)}):
        assert post("mfa-enable", access, code=code(new), **wrong).status_code == 400
    assert stored(user) == (True, old, new)

    enabled = post("mfa-enable", access, code=code(new), current_code=code(old))
    assert enabled.status_code == 200
    assert stored(user) == (True, new, "")


@pytest.mark.parametrize("mfa", [False, True])
@pytest.mark.parametrize("role", ["ATHLETE", *ROLES])
@pytest.mark.parametrize("view", ["mfa-setup", "mfa-enable", "mfa-verify-session", "mfa-disable"])
def test_impersonation_never_touches_mfa(role, mfa, view):
    user = account(role, mfa=mfa)
    user.mfa_secret_pending = generate_totp_secret()
    user.save()
    before = stored(user)
    access = impersonating(user)

    # A restricted session of an operator does not even reach mfa/disable/.
    refused = 401 if view == "mfa-disable" and role != "ATHLETE" else 403
    now = code(user.mfa_secret) if mfa else ""
    for new in (now, code(user.mfa_secret_pending)):
        assert post(view, access, code=new, current_code=now).status_code == refused
    assert stored(user) == before
