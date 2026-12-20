"""One set of password rules, and names and e-mails that differ by more than letter case."""

from unittest import mock

import pytest
from django.core.cache import cache
from django.urls import reverse
from rest_framework.test import APIClient
from rest_framework_simplejwt.utils import get_md5_hash_password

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
    cache.set("password_reset:token", (user.id, get_md5_hash_password(user.password)))
    form = {"token": "token", "new_password": new}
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
    cache.set("password_reset:token", (anna.id, get_md5_hash_password(anna.password)))
    url = reverse("password-reset-confirm")
    codes = [
        client().post(url, {"token": "token", "new_password": p}, format="json").status_code
        for p in ("password", GOOD, GOOD)
    ]
    assert codes == [400, 200, 400]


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
    with mock.patch("users.views.EmailService.send_password_reset") as send:
        known = client().post(url, {"email": "ANNA.ROWER@test.com"}, format="json")
        unknown = client().post(url, {"email": "nobody@test.com"}, format="json")
    assert known.status_code == unknown.status_code == 200
    assert known.json() == unknown.json()
    sent = {
        call.args[0]: cache.get(f"password_reset:{call.args[1]}")[0] for call in send.call_args_list
    }
    assert sent == {anna.email: anna.id, twin.email: twin.id}
