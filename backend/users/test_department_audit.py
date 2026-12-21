"""The audit log says whom a change of the members of a department concerned."""

import pytest
from rest_framework.test import APIClient

from users.departments import Department, UserDepartment
from users.jwt_views import token_pair_for_user
from users.models import AuditLog, Tenant, User

pytestmark = pytest.mark.django_db

UD_URL = "/api/users/departments/user-departments/"


def _user(name, role="ATHLETE", tenant=None):
    return User.objects.create_user(username=name, password="x", role=role, tenant=tenant)


@pytest.fixture
def org():
    tenant, other = (Tenant.objects.create(name=n, is_active=True) for n in ("Org A", "Org B"))

    class Org:
        admin = _user("admin_a", "TENANT_ADMIN", tenant)
        owner = _user("owner", "GLOBAL_OWNER")
        rider = _user("rider_a", tenant=tenant)
        stranger = _user("rider_b", tenant=other)
        dept = Department.objects.create(name="Dept A", tenant=tenant)
        foreign_dept = Department.objects.create(name="Dept B", tenant=other)

    return Org


def _client(user):
    # A real token: the audit middleware reads the user REST framework signed in.
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {token_pair_for_user(user)['access']}")
    return client


def _url(dept, action):
    return f"/api/users/departments/{dept.id}/{action}/"


def _row(actor, status):
    row = AuditLog.objects.get()
    assert (row.impersonator_id, row.status_code) == (actor.id, status)
    return row


@pytest.mark.parametrize("action", ["assign", "remove"])
@pytest.mark.parametrize("role", ["admin", "owner"])
def test_a_change_names_the_person(org, role, action):
    actor = getattr(org, role)
    response = _client(actor).post(_url(org.dept, action), {"user_id": org.rider.id}, format="json")
    assert response.status_code == 200
    row = _row(actor, 200)
    assert row.target_user == org.rider
    assert row.target_user_username_snapshot == "rider_a"


@pytest.mark.parametrize("action", ["assign", "remove"])
def test_a_refused_change_names_a_person_of_the_same_organization(org, action):
    client = _client(org.admin)
    url = _url(org.foreign_dept, action)
    assert client.post(url, {"user_id": org.rider.id}, format="json").status_code == 404
    assert _row(org.admin, 404).target_user == org.rider


@pytest.mark.parametrize("action,status", [("assign", 400), ("remove", 404)])
def test_a_person_of_another_organization_looks_like_nobody(org, action, status):
    client = _client(org.admin)
    seen = []
    for user_id in (org.stranger.id, 987654321):
        response = client.post(_url(org.dept, action), {"user_id": user_id}, format="json")
        assert response.status_code == status
        row = AuditLog.objects.order_by("-id").first()
        assert row.target_user_id_snapshot is None
        assert row.target_user_username_snapshot is None
        seen.append((row.target_user_id, row.action, row.details))
    assert seen[0] == seen[1]
    assert "rider_b" not in client.get("/api/users/audit-log/").content.decode()


@pytest.mark.parametrize("user_id", [None, "x", [1], {"a": 1}])
def test_an_unreadable_person_is_still_refused_and_logged(org, user_id):
    response = _client(org.admin).post(
        _url(org.dept, "assign"), {"user_id": user_id}, format="json"
    )
    assert response.status_code == 400
    assert _row(org.admin, 400).target_user_id is None


def test_the_list_of_assignments_names_the_person_too(org):
    client = _client(org.admin)
    body = {"user_id": org.rider.id, "department_id": org.dept.id}
    created = client.post(UD_URL, body, format="json")
    assert created.status_code == 201
    assert (
        client.post(UD_URL, {**body, "user_id": org.stranger.id}, format="json").status_code == 400
    )
    link = UserDepartment.objects.get()
    assert client.delete(f"{UD_URL}{link.id}/").status_code == 204
    rows = AuditLog.objects.order_by("id").values_list("target_user_id", "status_code")
    assert list(rows) == [(org.rider.id, 201), (None, 400), (org.rider.id, 204)]


@pytest.fixture
def link(org):
    return UserDepartment.objects.create(user=org.rider, department=org.dept)


def test_a_removed_assignment_names_its_own_person(org, link):
    another = _user("rider_c", tenant=org.dept.tenant)
    response = _client(org.admin).delete(
        f"{UD_URL}{link.id}/", {"user_id": another.id}, format="json"
    )
    assert response.status_code == 204
    assert not UserDepartment.objects.exists()
    assert _row(org.admin, 204).target_user == org.rider


@pytest.mark.parametrize("method", ["patch", "put"])
def test_the_person_of_an_assignment_cannot_be_changed(org, link, method):
    another = _user("rider_c", tenant=org.dept.tenant)
    body = {"user_id": another.id, "department_id": org.dept.id}
    response = getattr(_client(org.admin), method)(f"{UD_URL}{link.id}/", body, format="json")
    assert response.status_code == 400
    assert "user_id" in str(response.json())
    link.refresh_from_db()
    assert link.user == org.rider
    assert _row(org.admin, 400).target_user == org.rider


@pytest.mark.parametrize("method", ["patch", "put"])
def test_the_department_of_an_assignment_can_be_changed(org, link, method):
    dept = Department.objects.create(name="Dept A2", tenant=org.dept.tenant)
    body = {"user_id": org.rider.id, "department_id": dept.id}
    response = getattr(_client(org.admin), method)(f"{UD_URL}{link.id}/", body, format="json")
    assert response.status_code == 200
    link.refresh_from_db()
    assert (link.user, link.department) == (org.rider, dept)
    assert _row(org.admin, 200).target_user == org.rider


@pytest.mark.parametrize("method", ["patch", "put", "delete"])
@pytest.mark.parametrize("pk", ["²", "x"])
def test_an_unreadable_assignment_is_not_found(org, method, pk):
    response = getattr(_client(org.admin), method)(f"{UD_URL}{pk}/", {}, format="json")
    assert response.status_code == 404
    assert _row(org.admin, 404).target_user_id is None
