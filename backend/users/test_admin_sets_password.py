"""An administrator sets a password: the account signs in with it and it stays hashed."""

import json
import logging

import pytest
from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework.test import APIClient

from users.models import AuditLog, Tenant

User = get_user_model()
pytestmark = pytest.mark.django_db

OLD = "old-Rower-4821"
NEW = "new-Przerzutka-7395"


@pytest.fixture
def tenant():
    return Tenant.objects.create(name="Test City", is_active=True)


@pytest.fixture
def rider(tenant):
    return User.objects.create_user(
        username="anna_rider", email="anna@test.com", password=OLD, role="ATHLETE", tenant=tenant
    )


@pytest.fixture(params=["GLOBAL_OWNER", "TENANT_ADMIN"])
def client(request, tenant):
    admin = User.objects.create_user(
        username="boss",
        email="boss@test.com",
        password=OLD,
        role=request.param,
        tenant=None if request.param == "GLOBAL_OWNER" else tenant,
    )
    api = APIClient()
    api.force_authenticate(user=admin)
    return api


def update(client, user, **data):
    return client.patch(reverse("user-update", kwargs={"pk": user.pk}), data, format="json")


def test_new_password_is_hashed_and_signs_in(client, rider):
    assert update(client, rider, password=NEW, bio="x").status_code == 200

    rider.refresh_from_db()
    assert rider.password != NEW
    assert rider.check_password(NEW)
    assert not rider.check_password(OLD)
    assert rider.bio == "x"

    login = reverse("token_obtain_pair")
    for password, code in ((NEW, 200), (OLD, 401)):
        answer = APIClient().post(login, {"username": rider.username, "password": password})
        assert answer.status_code == code


def test_password_is_not_in_the_answer_audit_or_logs(client, rider, caplog):
    with caplog.at_level(logging.DEBUG):
        answer = update(client, rider, password=NEW)
    assert answer.status_code == 200

    rider.refresh_from_db()
    audit = json.dumps(list(AuditLog.objects.values()), default=str)
    assert AuditLog.objects.filter(target_user=rider).exists()
    # The database driver logs its queries only at DEBUG, which no server setting turns on.
    logs = "\n".join(
        r.getMessage() for r in caplog.records if not r.name.startswith("django.db.backends")
    )
    for secret in (NEW, rider.password):
        assert secret not in answer.content.decode()
        assert secret not in audit
        assert secret not in logs


@pytest.mark.parametrize("weak", ["short1", "8264019375", "brand_new_name"])
def test_weak_password_is_refused_and_nothing_changes(client, rider, weak):
    answer = update(client, rider, password=weak, username="brand_new_name")
    assert answer.status_code == 400
    assert "password" in answer.json()["details"]
    assert weak not in json.dumps(answer.json()["details"]["password"])

    rider.refresh_from_db()
    assert rider.check_password(OLD)
    assert rider.username == "anna_rider"


def test_other_changes_keep_the_password(client, rider):
    assert update(client, rider, bio="x").status_code == 200
    rider.refresh_from_db()
    assert rider.check_password(OLD)
