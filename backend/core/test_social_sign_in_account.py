"""Which account signing in with Google or Facebook opens."""

import pytest

from core.social_auth import find_or_create_oauth_user
from users.models import User

pytestmark = [pytest.mark.django_db, pytest.mark.parametrize("provider", ["google", "facebook"])]


def test_account_is_found_by_email_whatever_the_case(provider):
    anna = User.objects.create_user(username="rower", email="Anna@example.com", password="x")

    assert find_or_create_oauth_user(email="anna@example.com", provider=provider) == (anna, False)
    assert User.objects.count() == 1


@pytest.mark.parametrize("email", ["anna@other.example", ""])
@pytest.mark.parametrize("role", ["ATHLETE", "TENANT_ADMIN", "GLOBAL_OWNER"])
def test_a_taken_name_gives_a_new_account_with_another_name(provider, role, email):
    anna = User.objects.create_user(username="anna", email=email, password="x", role=role)

    user, created = find_or_create_oauth_user(email="anna@example.com", provider=provider)

    assert created
    assert user.pk != anna.pk
    assert (user.username, user.email, user.role) == ("anna1", "anna@example.com", "ATHLETE")
    assert not (user.is_staff or user.is_superuser)
    anna.refresh_from_db()
    assert (anna.username, anna.email, anna.role) == ("anna", email, role)

    # The next time the same e-mail opens the same account.
    assert find_or_create_oauth_user(email="anna@example.com", provider=provider) == (user, False)


def test_a_free_name_is_taken_from_the_email(provider):
    user, created = find_or_create_oauth_user(email="anna@example.com", provider=provider)
    assert created
    assert user.username == "anna"
