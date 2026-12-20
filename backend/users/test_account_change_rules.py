"""Who may change whose account, one by one and in bulk."""

from unittest.mock import patch

import pytest
from django.core.cache import cache
from django.urls import reverse
from rest_framework.test import APIClient

from users.models import AuditLog, Tenant, User

pytestmark = pytest.mark.django_db

OLD, NEW = "old-Rower-4821", "new-Przerzutka-7395"
BELOW = ["ATHLETE", "SPONSOR", "TENANT_MODERATOR"]
ROLES = [*BELOW, "TENANT_ADMIN", "GLOBAL_OWNER"]
CHANGES = [
    {"password": NEW},
    {"email": "new@test.com"},
    {"username": "new_name"},
    {"is_active": False},
    {"bio": "x"},
]


@pytest.fixture(autouse=True)
def unused_request_limits():
    cache.clear()


@pytest.fixture
def tenant():
    return Tenant.objects.create(name="Own City", is_active=True)


def account(role, tenant=None, name="target"):
    user = User.objects.create_user(
        username=name, email=f"{name}@test.com", password=OLD, role=role
    )
    # Around save(), which takes the tenant away from a global owner.
    User.objects.filter(pk=user.pk).update(tenant=tenant)
    user.refresh_from_db()
    return user


def client_of(user):
    client = APIClient()
    client.force_authenticate(user)
    return client


def update(actor, target, **data):
    url = reverse("user-update", kwargs={"pk": target.pk})
    return client_of(actor).patch(url, data, format="json")


def stored(user):
    return User.objects.filter(pk=user.pk).values().get()


@pytest.mark.parametrize("change", CHANGES, ids=lambda c: next(iter(c)))
@pytest.mark.parametrize("role", ROLES)
def test_tenant_admin_changes_only_accounts_below(tenant, role, change):
    admin = account("TENANT_ADMIN", tenant, "admin")
    target = account(role, tenant)
    before = stored(target)
    answer = update(admin, target, **change)
    if role in BELOW:
        assert answer.status_code == 200
        assert stored(target) != before
    else:
        assert answer.status_code == 403
        assert stored(target) == before


@pytest.mark.parametrize("change", CHANGES, ids=lambda c: next(iter(c)))
@pytest.mark.parametrize("role", ROLES)
def test_global_owner_changes_every_account(tenant, role, change):
    target = account(role, None if role == "GLOBAL_OWNER" else tenant)
    assert update(account("GLOBAL_OWNER", name="owner"), target, **change).status_code == 200


@pytest.mark.parametrize("role", ROLES)
def test_tenant_admin_does_not_reach_other_organisations(tenant, role):
    other = Tenant.objects.create(name="Other City", is_active=True)
    admin = account("TENANT_ADMIN", tenant, "admin")
    for place in (other, None):
        target = account(role, place, f"target-{place and 'other'}")
        before = stored(target)
        assert update(admin, target, password=NEW).status_code == 404
        assert stored(target) == before


@pytest.mark.parametrize("actor", BELOW)
@pytest.mark.parametrize("role", ROLES)
def test_other_roles_change_nobody(tenant, actor, role):
    target = account(role, tenant)
    before = stored(target)
    assert update(account(actor, tenant, "actor"), target, password=NEW).status_code == 403
    assert stored(target) == before


def test_tenant_admin_changes_own_account(tenant):
    admin = account("TENANT_ADMIN", tenant, "admin")
    answer = update(admin, admin, password=NEW, email="mine@test.com")
    assert answer.status_code == 200
    admin.refresh_from_db()
    assert admin.check_password(NEW)
    assert admin.email == "mine@test.com"


BULK = [
    ("users-bulk-set-status", {"is_active": False}),
    ("users-bulk-change-role", {"role": "ATHLETE"}),
]


@pytest.mark.parametrize(("view", "data"), BULK)
@pytest.mark.parametrize("role", ROLES)
def test_bulk_actions_follow_the_same_rule(tenant, role, view, data):
    admin = account("TENANT_ADMIN", tenant, "admin")
    ids = [account("ATHLETE", tenant, "rider").pk, account(role, tenant).pk]
    with (
        patch("users.bulk_tasks.bulk_action_task.delay") as task,
        patch("users.bulk_state.mark_queued"),
    ):
        answer = client_of(admin).post(reverse(view), {"user_ids": ids, **data}, format="json")
    assert answer.status_code == (202 if role in BELOW else 403)
    assert task.called == (role in BELOW)


@pytest.mark.parametrize("empty", ["", "   ", None])
def test_empty_password_is_refused_and_nothing_changes(tenant, empty):
    target = account("ATHLETE", tenant)
    before = stored(target)
    answer = update(account("TENANT_ADMIN", tenant, "admin"), target, password=empty, bio="x")
    assert answer.status_code == 400
    assert "password" in answer.json()["details"]
    assert stored(target) == before


@pytest.mark.parametrize(("change", "changed"), [({"password": NEW}, True), ({"bio": "x"}, False)])
def test_audit_says_that_the_password_was_changed_without_it(tenant, change, changed):
    target = account("ATHLETE", tenant)
    update(account("GLOBAL_OWNER", name="owner"), target, **change)
    entry = AuditLog.objects.get(target_user=target)
    assert entry.details == {"password_changed": changed}
    assert NEW not in entry.action


def test_global_owner_never_gets_a_tenant(tenant):
    owner = User.objects.create_user(username="o", password=OLD, role="GLOBAL_OWNER", tenant=tenant)
    assert stored(owner)["tenant_id"] is None

    owner.tenant = tenant
    owner.save(update_fields=["tenant"])
    assert stored(owner)["tenant_id"] is None

    admin = account("TENANT_ADMIN", tenant)
    admin.role = "GLOBAL_OWNER"
    admin.save(update_fields=["role"])
    assert stored(admin)["tenant_id"] is None

    assert update(owner, admin, tenant_id=str(tenant.pk)).status_code == 200
    assert stored(admin)["tenant_id"] is None
