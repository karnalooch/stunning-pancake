"""Tokens issued before a new password, or before the account was disabled, stop working."""

from datetime import timedelta
from unittest.mock import patch

import pytest
from django.core.cache import cache
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.settings import api_settings
from rest_framework_simplejwt.tokens import RefreshToken

from core import email_service
from users.bulk_tasks import bulk_action_task
from users.models import Tenant, User

pytestmark = pytest.mark.django_db

OLD, NEW = "old-Rower-4821", "new-Przerzutka-7395"
PROFILE = "/api/users/profile/"


@pytest.fixture(autouse=True)
def unused_request_limits():
    cache.clear()


@pytest.fixture
def tenant():
    return Tenant.objects.create(name="City", is_active=True)


@pytest.fixture
def rider(tenant):
    return User.objects.create_user(
        username="rider", email="rider@test.com", password=OLD, role="ATHLETE", tenant=tenant
    )


@pytest.fixture
def admin(tenant):
    client = APIClient()
    client.force_authenticate(
        User.objects.create_user(
            username="admin", email="admin@test.com", role="TENANT_ADMIN", tenant=tenant
        )
    )
    return client


def sign_in(password):
    data = {"username": "rider", "password": password}
    return APIClient().post(reverse("token_obtain_pair"), data, format="json")


def read_profile(access):
    return APIClient().get(PROFILE, HTTP_AUTHORIZATION=f"Bearer {access}").status_code


def renew(refresh):
    return APIClient().post(reverse("token_refresh"), {"refresh": refresh}, format="json")


def assert_ended(tokens):
    assert read_profile(tokens["access"]) == 401
    assert renew(tokens["refresh"]).status_code == 401


def assert_works(tokens):
    assert read_profile(tokens["access"]) == 200
    renewed = renew(tokens["refresh"])
    assert renewed.status_code == 200
    assert read_profile(renewed.data["access"]) == 200


def change_own(rider, admin, tokens):
    return APIClient().post(
        reverse("password-change"),
        {"old_password": OLD, "new_password": NEW},
        format="json",
        HTTP_AUTHORIZATION=f"Bearer {tokens['access']}",
    )


def ask_for_reset(rider) -> str:
    """The token from the e-mail."""
    with patch("users.password_reset.EmailService.send_password_reset") as send:
        APIClient().post(reverse("password-reset"), {"email": rider.email}, format="json")
        email_service._background.submit(int).result(10)  # sent before
    return send.call_args.args[2]


def reset_by_email(rider, admin, tokens):
    data = {"token": ask_for_reset(rider), "new_password": NEW}
    return APIClient().post(reverse("password-reset-confirm"), data, format="json")


def set_by_admin(rider, admin, tokens):
    url = reverse("user-update", kwargs={"pk": rider.pk})
    return admin.patch(url, {"password": NEW}, format="json")


@pytest.mark.parametrize("change", [change_own, reset_by_email, set_by_admin])
def test_a_new_password_ends_every_earlier_session(rider, admin, change):
    first, second = sign_in(OLD).data, sign_in(OLD).data
    assert read_profile(first["access"]) == 200
    renewed = renew(first["refresh"]).data

    assert change(rider, admin, second).status_code == 200

    for tokens in (first, second, renewed):
        assert_ended(tokens)
    assert sign_in(OLD).status_code == 401
    assert_works(sign_in(NEW).data)


def test_a_refused_password_change_ends_nothing(rider, admin):
    tokens = sign_in(OLD).data
    url = reverse("user-update", kwargs={"pk": rider.pk})
    assert admin.patch(url, {"password": "password"}, format="json").status_code == 400
    assert_works(tokens)


def test_other_changes_of_the_account_end_nothing(rider, admin):
    tokens = sign_in(OLD).data
    url = reverse("user-update", kwargs={"pk": rider.pk})
    assert admin.patch(url, {"bio": "x", "is_active": True}, format="json").status_code == 200
    assert_works(tokens)


def one_by_one(rider, admin, active):
    url = reverse("user-update", kwargs={"pk": rider.pk})
    assert admin.patch(url, {"is_active": active}, format="json").status_code == 200


def in_bulk(rider, admin, active):
    with (
        patch("users.bulk_tasks.mark_running"),
        patch("users.bulk_tasks.mark_complete"),
        patch("users.bulk_tasks.set_state"),
        patch("users.bulk_tasks.bulk_log"),
    ):
        result = bulk_action_task.run(
            job_id="j", action="set_status", user_ids=[rider.pk], desired_is_active=active
        )
    assert result["status"] == "complete"


@pytest.mark.parametrize("switch", [one_by_one, in_bulk])
def test_an_account_enabled_again_does_not_get_its_old_tokens_back(rider, admin, switch):
    # A token says when it was issued in whole seconds, so the steps are seconds apart.
    earlier = timezone.now() - timedelta(seconds=10)
    with patch("rest_framework_simplejwt.tokens.aware_utcnow", return_value=earlier):
        tokens = sign_in(OLD).data
    assert read_profile(tokens["access"]) == 200
    switch(rider, admin, False)
    assert_ended(tokens)
    switch(rider, admin, True)
    assert_ended(tokens)

    User.objects.update(tokens_revoked_at=earlier + timedelta(seconds=5))
    assert_ended(tokens)
    assert_works(sign_in(OLD).data)


def test_disabling_with_chosen_fields_ends_the_tokens_too(rider):
    tokens = sign_in(OLD).data
    for active in (False, True):
        rider.is_active = active
        rider.save(update_fields=["is_active"])
    assert_ended(tokens)


def test_a_token_from_before_this_version_is_refused(rider):
    refresh = RefreshToken.for_user(rider)
    del refresh.payload[api_settings.REVOKE_TOKEN_CLAIM]
    assert_ended({"access": str(refresh.access_token), "refresh": str(refresh)})


# --- the preview of an account ------------------------------------------------


@pytest.fixture
def viewer():
    return User.objects.create_user(
        username="boss", email="boss@test.com", password=OLD, role="GLOBAL_OWNER"
    )


def open_preview(viewer, rider):
    client = APIClient()
    client.force_authenticate(viewer)
    answer = client.post(reverse("impersonate", kwargs={"target_user_id": rider.pk}))
    assert answer.status_code == 200
    return answer.data


def test_a_preview_works_and_cannot_be_renewed(viewer, rider):
    preview = open_preview(viewer, rider)
    assert "refresh" not in preview
    assert read_profile(preview["access"]) == 200
    assert renew(preview["access"]).status_code == 401


def test_a_refresh_token_of_an_earlier_preview_is_refused(viewer, rider):
    refresh = RefreshToken.for_user(rider)
    refresh["impersonated"] = True
    refresh["impersonator_id"] = viewer.pk
    assert_ended({"access": str(refresh.access_token), "refresh": str(refresh)})


def new_password(account):
    account.set_password(NEW)
    account.save()


def disabled(account):
    account.is_active = False
    account.save()


def disabled_and_enabled(account):
    disabled(account)
    account.is_active = True
    account.save()


def other_role(account):
    account.role = "TENANT_ADMIN"
    account.save()


def removed(account):
    account.delete()


@pytest.mark.parametrize(
    "event", [new_password, disabled, disabled_and_enabled, other_role, removed]
)
def test_a_preview_ends_with_the_rights_of_the_viewer(viewer, rider, event):
    preview = open_preview(viewer, rider)
    own = sign_in(OLD).data
    event(viewer)
    assert read_profile(preview["access"]) == 401
    assert_works(own)


@pytest.mark.parametrize("event", [new_password, disabled, disabled_and_enabled])
def test_a_preview_ends_with_the_session_of_the_account(viewer, rider, event):
    preview = open_preview(viewer, rider)
    event(rider)
    assert read_profile(preview["access"]) == 401


# --- the reset link ------------------------------------------------------------


@pytest.mark.parametrize("change", [change_own, reset_by_email, set_by_admin])
def test_a_new_password_ends_a_reset_link_sent_before(rider, admin, change):
    link = {"token": ask_for_reset(rider), "new_password": "another-Zebatka-5520"}

    assert change(rider, admin, sign_in(OLD).data).status_code == 200

    confirm = APIClient().post(reverse("password-reset-confirm"), link, format="json")
    assert confirm.status_code == 400
    assert_works(sign_in(NEW).data)


def test_a_new_telemetry_token_needs_a_working_session(rider):
    from activities.models import Activity

    ride = Activity.objects.create(user=rider, tenant=rider.tenant, start_time=timezone.now())
    tokens = sign_in(OLD).data
    url = f"/api/activities/sessions/{ride.pk}/telemetry-token/"
    header = {"HTTP_AUTHORIZATION": f"Bearer {tokens['access']}"}
    assert APIClient().post(url, **header).status_code == 200
    rider.set_password(NEW)
    rider.save()
    assert APIClient().post(url, **header).status_code == 401


def test_only_the_rules_above_say_whether_a_token_works(rider):
    """No other address answers for a token without reading its account."""
    token = {"token": sign_in(OLD).data["access"]}
    answer = APIClient().post("/api/auth/token/verify/", token, format="json")
    assert answer.status_code == 404
