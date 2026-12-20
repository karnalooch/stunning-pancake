"""Which account signing in with Google or Facebook opens, and when it is refused."""

import uuid
from unittest.mock import Mock, patch
from urllib.parse import parse_qs, urlparse

import pytest
from django.core.cache import cache
from django.test import RequestFactory
from rest_framework_simplejwt.tokens import AccessToken

from core.facebook_auth import facebook_callback
from core.google_auth import google_callback
from users.models import Tenant, User

pytestmark = pytest.mark.django_db

ROLES = ["ATHLETE", "TENANT_ADMIN", "GLOBAL_OWNER"]


@pytest.fixture(autouse=True)
def unused_request_limits():
    cache.clear()


def answer(**data):
    return Mock(status_code=200, json=lambda: data)


def sign_in(provider, view, **profile):
    request = RequestFactory().get(f"/api/auth/{provider}/callback/?code=c&state=s")
    state = {"provider": provider, "client": "mobile"}
    with (
        patch(f"core.{provider}_auth.consume_oauth_state", return_value=state),
        patch(f"core.{provider}_auth.requests.post", return_value=answer(access_token="t")),
        patch(
            f"core.{provider}_auth.requests.get", return_value=answer(access_token="t", **profile)
        ),
    ):
        return view(request)


def google(email="anna@example.com", **profile):
    return sign_in(
        "google", google_callback, **{"id": "g1", "email": email, "verified_email": True, **profile}
    )


def facebook(fb_id="77", **profile):
    return sign_in("facebook", facebook_callback, id=fb_id, **profile)


def opened(response):
    assert response.status_code == 302, response.content
    token = parse_qs(urlparse(response.url).query)["access"][0]
    return User.objects.get(pk=AccessToken(token)["user_id"])


def account(username="anna", email="anna@example.com", **fields):
    return User.objects.create_user(username=username, email=email, password="x", **fields)


def rights(user):
    user.refresh_from_db()
    return user.role, user.is_staff, user.is_superuser


# --- Google ------------------------------------------------------------------


def test_google_opens_the_account_with_the_same_email():
    anna = account(username="rower", email="Anna@example.com")
    assert opened(google()) == anna
    assert User.objects.count() == 1


@pytest.mark.parametrize("verified", [False, None, "true", 1])
def test_google_email_that_is_not_confirmed_is_refused(verified):
    account()
    assert google(verified_email=verified).status_code == 400
    assert google(email="new@example.com", verified_email=verified).status_code == 400
    assert User.objects.count() == 1


@pytest.mark.parametrize("email", ["anna@other.example", ""])
@pytest.mark.parametrize("role", ROLES)
def test_a_taken_name_gives_a_new_account_with_another_name(role, email):
    anna = account(email=email, role=role)
    user = opened(google())
    assert user != anna
    assert (user.username, user.email) == ("anna1", "anna@example.com")
    assert rights(user) == ("ATHLETE", False, False)
    assert opened(google()) == user


# --- Facebook ----------------------------------------------------------------


@pytest.mark.parametrize("role", ROLES)
def test_facebook_does_not_open_an_account_by_email_or_name(role):
    anna = account(role=role)
    user = opened(facebook(email="anna@example.com"))
    assert user != anna
    assert user.username == "anna1"
    assert rights(user) == ("ATHLETE", False, False)
    # The address Facebook gives is not confirmed, so it is not kept as the account's.
    assert user.email == "77@facebook.local"


def test_facebook_opens_its_own_account_again_also_after_a_change_of_email():
    user = opened(facebook(email="anna@example.com"))
    assert opened(facebook(email="other@example.com")) == user
    assert opened(facebook()) == user
    assert opened(facebook(fb_id="78", email="anna@example.com")) != user


def test_facebook_does_not_open_an_account_registered_with_a_password():
    account(email="77@facebook.local")
    assert facebook().status_code == 400
    assert User.objects.count() == 1


def test_facebook_without_an_identifier_is_refused():
    assert facebook(fb_id="", email="anna@example.com").status_code == 400
    assert not User.objects.exists()


# --- both --------------------------------------------------------------------


@pytest.mark.parametrize("role", ROLES)
def test_signing_in_never_changes_rights(role, monkeypatch):
    monkeypatch.setenv("GLOBAL_OWNER_EMAILS", "anna@example.com,77@facebook.local")
    anna = account(role=role)
    before = rights(anna)
    assert opened(google()) == anna
    assert rights(anna) == before
    assert rights(opened(facebook())) == ("ATHLETE", False, False)


def test_a_disabled_account_is_refused():
    account(is_active=False)
    other = opened(facebook())
    User.objects.filter(pk=other.pk).update(is_active=False)
    assert google().status_code == 400
    assert facebook().status_code == 400
    assert User.objects.count() == 2


def test_an_email_of_several_accounts_is_refused():
    account()
    account(username="twin", email="Anna@example.com")
    assert google().status_code == 400
    assert User.objects.count() == 2


@pytest.mark.parametrize("configured", ["", "siedlce-city", str(uuid.uuid4())])
def test_without_a_usable_default_tenant_the_account_has_none(configured):
    with patch("core.social_auth.DEFAULT_OAUTH_TENANT_ID", configured):
        assert opened(google()).tenant_id is None
        assert opened(facebook()).tenant_id is None


def test_a_default_tenant_that_is_switched_off_is_not_given():
    tenant = Tenant.objects.create(name="Closed City", is_active=False)
    with patch("core.social_auth.DEFAULT_OAUTH_TENANT_ID", str(tenant.id)):
        assert opened(google()).tenant_id is None
        assert opened(facebook()).tenant_id is None


def test_only_a_new_account_gets_the_default_tenant():
    tenant = Tenant.objects.create(name="City")
    anna = account()
    with patch("core.social_auth.DEFAULT_OAUTH_TENANT_ID", str(tenant.id)):
        assert opened(google()) == anna
        assert opened(facebook()).tenant_id == tenant.id
    anna.refresh_from_db()
    assert anna.tenant_id is None
