"""Live Map RBAC — tenant / department scope enforcement."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated

from users.departments import Department

TENANT_OPERATOR_ROLES = ("TENANT_ADMIN", "TENANT_MODERATOR")


@dataclass(frozen=True)
class LiveMapScope:
    tenant_id: str | None
    department_id: int | None


def has_live_map_access(user) -> bool:
    """Platform owner, or an organisation operator bound to an organisation."""
    role = getattr(user, "role", None)
    if role == "GLOBAL_OWNER":
        return True
    return role in TENANT_OPERATOR_ROLES and bool(getattr(user, "tenant_id", None))


class LiveMapAccess(IsAuthenticated):
    """Permission shared by every live map endpoint (live, replay, aggregate, audit)."""

    message = "Live map requires a platform owner or an organisation operator role."

    def has_permission(self, request, view):
        return super().has_permission(request, view) and has_live_map_access(request.user)


class OperatorAccess(LiveMapAccess):
    """The same role scope for operator lists and summaries outside the live map."""

    message = "Requires a platform owner or an organisation operator role."


def _parse_tenant_id(raw: Any) -> str | None:
    if raw is None:
        return None
    s = str(raw).strip()
    return s or None


def _parse_department_id(raw: Any) -> int | None:
    if raw is None or raw == "":
        return None
    try:
        return int(raw)
    except (TypeError, ValueError):
        return None


def resolve_live_map_scope(user, query_params) -> LiveMapScope:
    """Return the caller's scope. ``tenant_id=None`` (no filter) is GLOBAL_OWNER only."""
    if not has_live_map_access(user):
        raise PermissionDenied(LiveMapAccess.message)

    role = getattr(user, "role", None) or ""
    q_tenant = _parse_tenant_id(query_params.get("tenant_id") or query_params.get("tenant"))
    q_dept = _parse_department_id(
        query_params.get("department_id") or query_params.get("department")
    )
    user_tenant = _parse_tenant_id(getattr(user, "tenant_id", None))

    if role == "GLOBAL_OWNER":
        tenant_id = q_tenant
        department_id = q_dept
        if department_id is not None and tenant_id:
            if not Department.objects.filter(
                id=department_id, tenant_id=tenant_id, is_active=True
            ).exists():
                department_id = None
        elif department_id is not None and not tenant_id:
            dept = Department.objects.filter(id=department_id, is_active=True).first()
            tenant_id = str(dept.tenant_id) if dept else None
        return LiveMapScope(tenant_id=tenant_id, department_id=department_id)

    department_id = q_dept
    if (
        department_id is not None
        and not Department.objects.filter(
            id=department_id, tenant_id=user_tenant, is_active=True
        ).exists()
    ):
        department_id = None
    return LiveMapScope(tenant_id=user_tenant, department_id=department_id)


def position_matches_scope(
    tenant_id: str | None,
    department_id: int | None,
    pos_tenant: str | None,
    pos_department: int | None,
    *,
    department_ids: frozenset[int] | None = None,
) -> bool:
    if tenant_id and pos_tenant and str(pos_tenant) != str(tenant_id):
        return False
    if tenant_id and not pos_tenant:
        return False
    if department_ids is not None:
        if pos_department is None:
            return False
        return int(pos_department) in department_ids
    if department_id is not None and pos_department is not None:
        if int(pos_department) != int(department_id):
            return False
    if department_id is not None and pos_department is None:
        return False
    return True
