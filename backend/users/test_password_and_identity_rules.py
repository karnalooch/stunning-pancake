"""One set of password rules, and names and e-mails that differ by more than letter case."""

import os
import time
from unittest import mock

import pytest
from django.conf import settings
from django.core.cache import cache, caches
from django.core.cache.backends.locmem import LocMemCache
from django.core.cache.backends.redis import RedisCache
from django.urls import reverse
from rest_framework.test import APIClient

from core import email_service
from core.throttling import SharedLimit
from users import password_reset, views
from users.models import User

pytestmark = pytest.mark.django_db

GOOD = "Przerzutka-7395"
OLD_WEAK = "password"
WEAK = ["password", "qwerty123", "8264019375", "short1", "anna.rower"]


@pytest.fixture
def anna():
    return User.objects.create_user(
        username="Anna.Rower", email="Anna.Rower@test.com", password=OLD_WEAK
    )


def client(user=None):
    api = APIClient()
    if user:
        api.force_authenticate(user=user)
    return api


def sign_in(name, password):
    return client().post(
        reverse("token_obtain_pair"), {"username": name, "password": password}, format="json"
    )


def register(**form):
    form = {"username": "bob", "email": "bob@test.com", "password": GOOD, **form}
    return client().post(reverse("register"), form, format="json")


def change(user, new, old=OLD_WEAK):
    form = {"old_password": old, "new_password": new}
    return client(user).post(reverse("password-change"), form, format="json")


def reset(user, new):
    form = {"token": password_reset.new_token(user), "new_password": new}
    return client().post(reverse("password-reset-confirm"), form, format="json")


# --- passwords ---------------------------------------------------------------


@pytest.mark.parametrize("weak", WEAK)
def test_weak_password_is_refused_everywhere(anna, weak):
    assert register(username="anna.rower2", email="x@test.com", password=weak).status_code == 400
    assert change(anna, weak).status_code == 400
    assert reset(anna, weak).status_code == 400
    anna.refresh_from_db()
    assert anna.check_password(OLD_WEAK)
    assert not User.objects.filter(username="anna.rower2").exists()


def test_weak_password_is_refused_when_an_administrator_creates_an_account():
    boss = User.objects.create_user(username="boss", password="x", role="GLOBAL_OWNER")
    form = {"username": "bob", "email": "bob@test.com", "password": "password"}
    answer = client(boss).post(reverse("user-create"), form, format="json")
    assert answer.status_code == 400
    assert answer.json()["details"]["password"]


def test_good_password_is_accepted_everywhere(anna):
    assert register().status_code == 201
    assert change(anna, GOOD).status_code == 200
    anna.refresh_from_db()
    assert reset(anna, GOOD + "x").status_code == 200
    assert sign_in("Anna.Rower", GOOD + "x").status_code == 200


def test_reset_token_survives_a_weak_password_and_works_once(anna):
    token = password_reset.new_token(anna)
    url = reverse("password-reset-confirm")
    codes = [
        client().post(url, {"token": token, "new_password": p}, format="json").status_code
        for p in ("password", GOOD, GOOD)
    ]
    assert codes == [400, 200, 400]


def test_a_reset_token_ends_with_the_address_it_was_sent_to(anna):
    before = password_reset.new_token(anna)
    anna.email = "anna.new@example.test"
    anna.save(update_fields=["email"])
    after = password_reset.new_token(anna)
    url = reverse("password-reset-confirm")
    for token, password, code in ((before, GOOD, 400), (after, GOOD + "x", 200)):
        form = {"token": token, "new_password": password}
        assert client().post(url, form, format="json").status_code == code
    anna.refresh_from_db()
    assert anna.check_password(GOOD + "x")


def test_one_token_does_not_set_two_passwords_at_once(anna):
    token = password_reset.new_token(anna)
    url = reverse("password-reset-confirm")
    rules = views.check_password_rules

    def another_request_first(*args):
        with mock.patch.object(views, "check_password_rules", rules):
            first = {"token": token, "new_password": GOOD}
            assert client().post(url, first, format="json").status_code == 200

    with mock.patch.object(views, "check_password_rules", another_request_first):
        second = {"token": token, "new_password": GOOD + "x"}
        assert client().post(url, second, format="json").status_code == 400
    anna.refresh_from_db()
    assert anna.check_password(GOOD)


@pytest.mark.parametrize(("minutes", "code"), [(29, 200), (31, 400)])
def test_a_reset_token_is_valid_for_half_an_hour(anna, minutes, code):
    form = {"token": password_reset.new_token(anna), "new_password": GOOD}
    later = time.time() + minutes * 60
    with mock.patch("time.time", return_value=later):
        answer = client().post(reverse("password-reset-confirm"), form, format="json")
    assert answer.status_code == code
    anna.refresh_from_db()
    assert anna.check_password(GOOD) is (code == 200)


def test_the_stored_key_does_not_show_the_token(anna):
    with mock.patch.object(password_reset, "caches") as stored:
        token = password_reset.new_token(anna)
    assert token not in str(stored.mock_calls)


def test_without_redis_the_token_works_in_the_same_process(anna, caplog):
    broken = mock.Mock(**dict.fromkeys(["set.side_effect", "get.side_effect"], ConnectionError()))
    broken.delete.side_effect = ConnectionError()
    memory = {"limits": broken, "limits_fallback": caches["limits_fallback"]}
    with mock.patch.object(password_reset, "caches", memory):
        assert reset(anna, GOOD).status_code == 200
    assert "password_reset.redis_unavailable" in caplog.text


@pytest.mark.skipif(not os.getenv("CI"), reason="only CI: a local Redis may be a running server")
def test_a_token_of_one_process_works_once_in_another(anna):
    processes = [
        {
            "limits": RedisCache(
                settings.LIMITS_REDIS_CACHE["LOCATION"], settings.LIMITS_REDIS_CACHE
            ),
            "limits_fallback": LocMemCache(f"process-{n}", {}),
        }
        for n in range(2)
    ]
    with mock.patch.object(password_reset, "caches", processes[0]):
        token = password_reset.new_token(anna)
    for n, code in ((1, 200), (0, 400), (1, 400)):
        with mock.patch.object(password_reset, "caches", processes[n]):
            form = {"token": token, "new_password": GOOD}
            answer = client().post(reverse("password-reset-confirm"), form, format="json")
            assert answer.status_code == code


def test_the_old_password_may_be_tried_five_times_a_minute(anna):
    cache.clear()
    with mock.patch.object(SharedLimit, "timer", staticmethod(lambda: 1_800_000_030.0)):
        url = reverse("password-change")
        wrong = {"old_password": "wrong", "new_password": GOOD}
        codes = [client(anna).post(url, wrong, format="json").status_code for _ in range(6)]
        assert codes == [400] * 5 + [429]
        assert change(anna, GOOD).status_code == 429
        other = User.objects.create_user(username="other", password=OLD_WEAK)
        assert change(other, GOOD).status_code == 200


def test_password_set_before_the_rules_still_signs_in(anna):
    assert sign_in("Anna.Rower", OLD_WEAK).status_code == 200


# --- names and e-mails -------------------------------------------------------


@pytest.mark.parametrize(
    ("form", "field"),
    [({"username": "ANNA.rower"}, "username"), ({"email": "anna.ROWER@test.com"}, "email")],
)
def test_name_and_email_taken_whatever_the_case(anna, form, field):
    answer = register(**form)
    assert answer.status_code == 400
    assert list(answer.json()["details"]) == [field]


@pytest.mark.parametrize("login", ["anna.rower", "ANNA.ROWER", "anna.rower@TEST.com"])
def test_signs_in_whatever_the_case(anna, login):
    assert sign_in(login, OLD_WEAK).status_code == 200


def test_accounts_that_already_differ_only_by_case_go_on_working(anna):
    twin = User.objects.create_user(
        username="anna.rower", email="anna.rower@test.com", password=GOOD
    )
    for user, password in ((anna, OLD_WEAK), (twin, GOOD)):
        assert sign_in(user.username, password).status_code == 200

        # A form that sends the unchanged name and e-mail back is accepted.
        form = {"username": user.username, "email": user.email, "bio": "x"}
        assert client(user).patch(reverse("profile"), form, format="json").status_code == 200
        boss, _ = User.objects.get_or_create(username="boss", role="GLOBAL_OWNER")
        url = reverse("user-update", kwargs={"pk": user.pk})
        assert client(boss).patch(url, form, format="json").status_code == 200


def test_profile_and_panel_cannot_take_a_name_that_differs_only_by_case(anna):
    bob = User.objects.create_user(username="bob", email="bob@test.com", password=GOOD)
    boss = User.objects.create_user(username="boss", password="x", role="GLOBAL_OWNER")
    for form in ({"username": "anna.rower"}, {"email": "anna.rower@test.com"}):
        assert client(bob).patch(reverse("profile"), form, format="json").status_code == 400
        url = reverse("user-update", kwargs={"pk": bob.pk})
        assert client(boss).patch(url, form, format="json").status_code == 400
    # Changing the case of one's own name is fine.
    mine = client(bob).patch(reverse("profile"), {"username": "Bob"}, format="json")
    assert mine.status_code == 200


def test_reset_email_goes_to_the_stored_addresses(anna):
    twin = User.objects.create_user(username="twin", email="anna.rower@test.com", password=GOOD)
    url = reverse("password-reset")
    with mock.patch("users.password_reset.EmailService.send_password_reset") as send:
        known = client().post(url, {"email": "ANNA.ROWER@test.com"}, format="json")
        unknown = client().post(url, {"email": "nobody@test.com"}, format="json")
        email_service._background.submit(int).result(10)  # all sent before
    assert known.status_code == unknown.status_code == 200
    assert known.json() == unknown.json()
    sent = {call.args[0]: password_reset.account_of(call.args[2]) for call in send.call_args_list}
    assert sent == {anna.email: anna, twin.email: twin}
