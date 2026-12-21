import csv
import io
import logging
import math
import os
import time

from django.conf import settings as django_settings
from django.contrib.auth import get_user_model
from django.db.models import Sum
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import generics, permissions, status
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from users.models import Tenant
from users.permissions import IsAdminOrModerator, IsGlobalOwner, IsTenantAdmin

from . import simulator_state as sim
from .garmin_simulator_tasks import schedule_garmin_rides
from .models import Activity
from .ride_sources import shareable_q
from .serializers import ActivitySerializer
from .sim_lab_proxy import (
    assert_prod_heavy_sim_allowed,
    sim_lab_proxy_target_info,
    try_forward_sim_lab,
)
from .simulator_tasks import run_batch_simulation, run_live_simulation

# Keep IsAdminRole as an alias for backward compatibility
IsAdminRole = IsAdminOrModerator


class IsGlobalOwnerForSimulatorWrites(permissions.BasePermission):
    def has_permission(self, request, view):
        if request.method in permissions.SAFE_METHODS:
            return IsAdminRole().has_permission(request, view)
        return IsGlobalOwner().has_permission(request, view)


def _scale_overrides_from_request(request) -> tuple[dict[str, int] | None, str | None]:
    """Parse optional scale_overrides; return (clamped dict, redis JSON or None)."""
    from activities.scale_config import parse_scale_overrides_payload, scale_overrides_for_storage

    raw = request.data.get("scale_overrides")
    if raw is None:
        return None, None
    parsed = parse_scale_overrides_payload(raw)
    if raw and not parsed:
        return None, None
    return parsed, scale_overrides_for_storage(parsed)


def _redis_int_or_none(value) -> int | None:
    if value is None or str(value).strip() == "":
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def _effective_sim_profile_echo(state: dict) -> dict | None:
    """Echo resolved profile when intensity/load were stored at live start."""
    from activities.sim_profile import resolve_sim_profile

    i = _redis_int_or_none(state.get("sim_intensity"))
    load_pct = _redis_int_or_none(state.get("sim_load"))
    if i is None or load_pct is None:
        return None
    return resolve_sim_profile(i, load_pct)


def _bootstrap_live_athletes(min_users: int = 500) -> dict:
    """
    Ensure a minimal ATHLETE pool exists so quick live-sim can start after wipe.
    Creates city tenants on demand and lightweight athlete users (no activities/departments).
    """
    from django.contrib.auth.hashers import make_password

    from simulate_active_cities import CITIES
    from users.models import User

    current = User.objects.filter(role="ATHLETE").count()
    if current >= min_users:
        return {"created": 0, "total": current}

    to_create = max(0, int(min_users) - current)
    if to_create == 0:
        return {"created": 0, "total": current}

    per_city = max(1, math.ceil(to_create / max(1, len(CITIES))))
    pwd = make_password("Athlete2026!")
    created_total = 0

    for city in CITIES:
        if created_total >= to_create:
            break
        slug = city["slug"]
        tenant, _ = Tenant.objects.get_or_create(name=city["name"])
        already = User.objects.filter(username__startswith=f"{slug}_athlete_").count()

        batch = []
        for i in range(per_city):
            if created_total >= to_create:
                break
            idx = already + i + 1
            username = f"{slug}_athlete_{idx:06d}"
            batch.append(
                User(
                    username=username,
                    email=f"{username}@aktywnemiasta.pl",
                    role="ATHLETE",
                    tenant=tenant,
                    password=pwd,
                )
            )
            created_total += 1

        if batch:
            User.objects.bulk_create(batch, batch_size=1000, ignore_conflicts=True)

    total = User.objects.filter(role="ATHLETE").count()
    return {"created": max(0, total - current), "total": total}


class ActivityPagination(PageNumberPagination):
    page_size = 100
    page_size_query_param = "page_size"
    max_page_size = 500


def _scoped_admin_activity_queryset(user):
    """GLOBAL_OWNER: all tenants; TENANT_ADMIN/MODERATOR: own tenant only."""
    role = getattr(user, "role", None)
    qs = Activity.objects.select_related("user", "tenant").all()
    if role == "GLOBAL_OWNER":
        return qs
    if role in ("TENANT_ADMIN", "TENANT_MODERATOR") and getattr(user, "tenant_id", None):
        return qs.filter(tenant_id=user.tenant_id)
    return Activity.objects.none()


def _apply_admin_activity_filters(qs, request):
    params = request.query_params
    activity_type = (params.get("type") or "").strip()
    if activity_type:
        qs = qs.filter(type=activity_type)
    verified = (params.get("verified") or "").strip().lower()
    if verified == "true":
        qs = qs.filter(is_verified=True)
    elif verified == "false":
        qs = qs.filter(is_verified=False)
    start_after = params.get("start_after")
    if start_after:
        qs = qs.filter(start_time__gte=start_after)
    start_before = params.get("start_before")
    if start_before:
        qs = qs.filter(start_time__lte=start_before)
    search = (params.get("search") or "").strip()
    if search:
        qs = qs.filter(user__username__icontains=search)
    tenant_id = (params.get("tenant_id") or "").strip()
    if tenant_id and getattr(request.user, "role", None) == "GLOBAL_OWNER":
        qs = qs.filter(tenant_id=tenant_id)
    return qs.order_by("-start_time")


class GlobalActivityListView(generics.ListAPIView):
    """
    List activities for admin roles — scoped by tenant for TENANT_ADMIN/MODERATOR.
    """

    queryset = Activity.objects.all()
    serializer_class = ActivitySerializer
    permission_classes = (permissions.IsAuthenticated, IsAdminRole)
    pagination_class = ActivityPagination

    def get_queryset(self):
        qs = _scoped_admin_activity_queryset(self.request.user)
        return _apply_admin_activity_filters(qs, self.request)


class TenantActivityListView(generics.ListAPIView):
    """
    Legacy alias — same scoping as admin/all/ for tenant roles.
    """

    serializer_class = ActivitySerializer
    permission_classes = (permissions.IsAuthenticated, IsAdminRole)
    pagination_class = ActivityPagination

    def get_queryset(self):
        qs = _scoped_admin_activity_queryset(self.request.user)
        return _apply_admin_activity_filters(qs, self.request)


class AdminDashboardStatsView(APIView):
    """
    Returns high-level platform KPIs for the admin dashboard with per-tenant breakdown.
    Uses aggregate queries + Redis cache; serves stale cache while batch/live sim runs.
    """

    permission_classes = (permissions.IsAuthenticated, IsAdminRole)

    def get(self, request):
        import logging

        from activities.admin_stats import (
            _empty_stats,
            build_dashboard_stats,
            get_cached_dashboard_stats,
        )
        from activities.sim_lab_proxy import (
            annotate_federated_payload,
            annotate_production_payload,
            sim_lab_read_federation_enabled,
            sim_lab_tenant,
            try_forward_sim_lab_read,
        )

        if sim_lab_read_federation_enabled():
            proxied = try_forward_sim_lab_read(request, "stats/", allow_local_fallback=True)
            if proxied is not None:
                return proxied

        refresh = request.query_params.get("refresh") == "1"
        tenant_q = (request.query_params.get("tenant_id") or "").strip() or None
        tenant_override = (
            tenant_q if getattr(request.user, "role", None) == "GLOBAL_OWNER" else None
        )
        try:
            payload = build_dashboard_stats(
                request.user,
                refresh=refresh,
                tenant_override=tenant_override,
            )
            if sim_lab_tenant() and not payload.get("integration_test_mode"):
                annotate_federated_payload(payload)
            else:
                annotate_production_payload(payload)
                if sim_lab_read_federation_enabled() and not payload.get("integration_test_mode"):
                    payload["federation_fallback"] = True
            return Response(payload)
        except Exception as exc:
            logging.getLogger(__name__).exception("admin/stats failed")
            cached = get_cached_dashboard_stats(request.user)
            if cached:
                out = dict(cached)
                out["stale"] = True
                out["stats_note"] = "served_from_cache_after_error"
                if sim_lab_tenant() and not out.get("integration_test_mode"):
                    annotate_federated_payload(out)
                else:
                    annotate_production_payload(out)
                return Response(out)
            empty = _empty_stats(stale=True, note="stats_unavailable")
            if sim_lab_tenant() and not empty.get("integration_test_mode"):
                annotate_federated_payload(empty)
            else:
                annotate_production_payload(empty)
            return Response(empty, status=status.HTTP_200_OK)


class DepartmentAnalyticsView(APIView):
    """
    Returns per-department statistics for the Department Analytics page.
    GET /api/activities/analytics/department/
    """

    permission_classes = (permissions.IsAuthenticated, IsAdminRole)

    def get(self, request):
        from activities.admin_stats import build_department_analytics

        refresh = request.query_params.get("refresh") == "1"
        return Response(build_department_analytics(request.user, refresh=refresh))


class ActivityApproveView(APIView):
    """
    Approve an activity (marks it as verified, score 1.0).
    """

    permission_classes = (permissions.IsAuthenticated, IsAdminRole)

    def post(self, request, activity_id):
        from rest_framework.exceptions import PermissionDenied

        from activities.moderation_views import _get_moderatable_activity, apply_moderation_approve

        try:
            activity = _get_moderatable_activity(request, activity_id)
            return Response(apply_moderation_approve(request, activity))
        except Activity.DoesNotExist:
            return Response({"error": "activity not found"}, status=status.HTTP_404_NOT_FOUND)
        except PermissionDenied as exc:
            return Response({"detail": str(exc.detail)}, status=status.HTTP_403_FORBIDDEN)


class ActivityRejectView(APIView):
    """
    Reject an activity (marks it as unverified, score 0.0).
    """

    permission_classes = (permissions.IsAuthenticated, IsAdminRole)

    def post(self, request, activity_id):
        from rest_framework.exceptions import PermissionDenied

        from activities.moderation_views import _get_moderatable_activity, apply_moderation_reject

        try:
            activity = _get_moderatable_activity(request, activity_id)
            reason = (
                request.data.get("reason") or request.data.get("rejection_reason") or ""
            ).strip()
            notes = (request.data.get("notes") or request.data.get("rejection_notes") or "").strip()
            if not reason:
                return Response(
                    {"detail": "rejection reason is required"},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            return Response(apply_moderation_reject(request, activity, reason=reason, notes=notes))
        except Activity.DoesNotExist:
            return Response({"error": "activity not found"}, status=status.HTTP_404_NOT_FOUND)
        except PermissionDenied as exc:
            return Response({"detail": str(exc.detail)}, status=status.HTTP_403_FORBIDDEN)


class ExportDataView(APIView):
    """
    Export data in multiple formats: csv, json, pdf.
    GET /api/activities/export/<resource>/?format=csv
    Resources: activities, users, statistics
    """

    permission_classes = (permissions.IsAuthenticated, IsTenantAdmin)

    def get(self, request, resource):
        export_format = request.query_params.get("format", "json")

        if resource == "activities":
            data = self._export_activities(request, export_format)
        elif resource == "users":
            data = self._export_users(request, export_format)
        elif resource == "statistics":
            data = self._export_statistics(request, export_format)
        else:
            return Response(
                {"error": f"Unknown resource: {resource}"}, status=status.HTTP_400_BAD_REQUEST
            )

        if export_format == "json":
            return Response(data)
        elif export_format == "csv":
            return self._build_csv_response(data, resource)
        elif export_format == "pdf":
            return self._build_text_report_response(data, resource)
        else:
            return Response(data)

    def _build_csv_response(self, data, resource):
        """Build a CSV HTTP response from export data."""
        output = io.StringIO()
        records = data.get("data", [])
        if records:
            writer = csv.DictWriter(output, fieldnames=records[0].keys())
            writer.writeheader()
            writer.writerows(records)
        else:
            output.write("No data available.\r\n")
        response = HttpResponse(output.getvalue(), content_type="text/csv; charset=utf-8")
        response["Content-Disposition"] = f'attachment; filename="{resource}.csv"'
        return response

    def _build_text_report_response(self, data, resource):
        """Build a plain-text report HTTP response for PDF-requested exports.
        Uses text/plain since PDF-generation libraries (ReportLab/WeasyPrint)
        are not available; the file is delivered as a downloadable text report.
        """
        lines = [f"4VELO Export: {data.get('resource', resource)}", "=" * 50, ""]
        stats = data.get("data", {})
        if isinstance(stats, dict):
            for key, value in stats.items():
                lines.append(f"  {key}: {value}")
        elif isinstance(stats, list):
            for item in stats:
                lines.append(f"  - {item}")
        else:
            lines.append(str(stats))
        lines.append("")
        lines.append(f"Generated: {timezone.now().isoformat()}")
        body = "\r\n".join(lines)
        response = HttpResponse(body, content_type="text/plain; charset=utf-8")
        response["Content-Disposition"] = f'attachment; filename="{resource}.pdf"'
        return response

    def _tenant_scope_qs(self, request, qs, tenant_field="tenant_id"):
        role = getattr(request.user, "role", None)
        tenant_id = getattr(request.user, "tenant_id", None)
        if role in ("TENANT_ADMIN", "TENANT_MODERATOR") and tenant_id:
            return qs.filter(**{tenant_field: tenant_id})
        if role == "GLOBAL_OWNER":
            return qs
        return qs.none()

    def _export_activities(self, request, fmt):
        qs = self._tenant_scope_qs(request, Activity.objects.select_related("user").all())[:10000]
        activities = []
        for a in qs:
            activities.append(
                {
                    "id": a.id,
                    "user": a.user.username,
                    "type": a.type,
                    "start_time": str(a.start_time),
                    "end_time": str(a.end_time) if a.end_time else None,
                    "distance_m": a.distance,
                    "is_verified": a.is_verified,
                    "verification_score": a.verification_score,
                }
            )
        return {
            "resource": "activities",
            "format": fmt,
            "count": len(activities),
            "data": activities,
        }

    def _export_users(self, request, fmt):
        User = get_user_model()
        qs = self._tenant_scope_qs(request, User.objects.all())[:10000]
        users = []
        for u in qs:
            users.append(
                {
                    "id": u.id,
                    "username": u.username,
                    "email": u.email,
                    "role": u.role,
                    "tenant_id": str(u.tenant_id) if u.tenant_id else None,
                    "date_joined": str(u.date_joined),
                }
            )
        return {"resource": "users", "format": fmt, "count": len(users), "data": users}

    def _export_statistics(self, request, fmt):
        from activities.admin_stats import get_cached_dashboard_stats

        role = getattr(request.user, "role", None)
        tenant_id = getattr(request.user, "tenant_id", None)
        cached = get_cached_dashboard_stats()
        if role in ("TENANT_ADMIN", "TENANT_MODERATOR") and tenant_id:
            cached = None
        if cached:
            total_activities = cached.get("total_activities", 0)
            total_users = cached.get("total_users", 0)
            total_distance_km = cached.get("total_distance_km", 0.0)
            verified = cached.get("verified_total", 0)
            verified_pct = cached.get("verified_pct", 0.0)
        else:
            act_qs = self._tenant_scope_qs(request, Activity.objects.filter(shareable_q()))
            user_qs = self._tenant_scope_qs(request, get_user_model().objects.all())
            total_activities = act_qs.count()
            total_users = user_qs.count()
            total_distance = act_qs.aggregate(Sum("distance"))["distance__sum"] or 0
            verified = act_qs.filter(is_verified=True).count()
            total_distance_km = round(float(total_distance) / 1000.0, 1)
            verified_pct = round(verified / max(total_activities, 1) * 100, 1)
        return {
            "resource": "statistics",
            "format": fmt,
            "data": {
                "total_activities": total_activities,
                "total_users": total_users,
                "total_distance_km": total_distance_km,
                "verified_count": verified,
                "verified_pct": verified_pct,
            },
        }


def _live_sim_status_light(request) -> bool:
    return request.query_params.get("light") in ("1", "true", "yes")


class LiveSimulationView(APIView):
    """
    POST   /api/activities/admin/live-simulate/   — start live ride simulation
    GET    /api/activities/admin/live-simulate/   — status + logs + stats
    DELETE /api/activities/admin/live-simulate/   — abort
    """

    permission_classes = [IsGlobalOwnerForSimulatorWrites]

    def get(self, request):
        light = _live_sim_status_light(request)
        proxied = try_forward_sim_lab(
            request,
            "live-simulate/",
            timeout=45 if not light else 20,
            allow_local_fallback=True,
        )
        if proxied is not None:
            return proxied
        try:
            sim.maybe_advance_live_simulation_from_poll()
            state = sim.get_live_state()
            log = sim.get_live_log_tail(30) if light else sim.get_live_log()
            elapsed = 0.0
            if state.get("started_at"):
                elapsed = time.time() - state["started_at"]
            pool_size = sim.get_live_pool_count()
            active_rides = sim.get_live_rides_in_flight_count()
            live_lock = sim.is_live_lock_held()
            stuck = sim.live_simulation_stuck()
            tick_stale = sim.live_tick_stale() if state["running"] else False
            batch_blocked, batch_block_reason = sim.batch_blocks_live_simulation()
            from activities.scale_config import (
                parse_scale_overrides_from_state,
                resolve_live_scale_limits,
            )

            scale_overrides = parse_scale_overrides_from_state(state)
            effective_scale = resolve_live_scale_limits(state)
            from activities.sim_routing import sim_routing_backend
            from activities.simulator_tasks import _async_routing_enabled

            fsm = sim.get_live_fsm_summary()
            from activities.simulator_routing_backpressure import routing_backpressure_snapshot

            bp = routing_backpressure_snapshot(
                fsm_pending=fsm["ride_warming"],
                fsm_routing=fsm.get("ride_routing", 0),
            )
            osrm_lifecycle = None
            if not light:
                from activities.railway_osrm_lifecycle import osrm_lifecycle_echo

                osrm_lifecycle = osrm_lifecycle_echo()

            routing_queue_depth = int(state.get("routing_queue_depth") or bp["routing_queue_depth"])
            routing_backpressure_active = (
                str(state.get("routing_backpressure_active", "")).lower() == "true"
                if state.get("routing_backpressure_active") is not None
                else bp["routing_backpressure_active"]
            )
            dispatches_throttled = (
                str(state.get("dispatches_throttled", "")).lower() == "true"
                if state.get("dispatches_throttled") is not None
                else False
            )
            return Response(
                {
                    "running": state["running"],
                    "batch_blocks_live": batch_blocked,
                    "batch_block_reason": batch_block_reason or None,
                    "elapsed_seconds": round(elapsed, 1),
                    "error": "simulator_error" if state.get("error") else None,
                    "stuck": stuck,
                    "tick_stale": tick_stale,
                    "worker_recovered_at": state.get("worker_recovered_at"),
                    "live_lock_held": live_lock,
                    "pool_size": pool_size,
                    "active_rides": active_rides,
                    "async_routing_enabled": _async_routing_enabled(),
                    "sim_routing_backend": sim_routing_backend(),
                    "ride_warming": fsm["ride_warming"],
                    "ride_routing": fsm["ride_routing"],
                    "ride_pending_route": fsm["ride_pending_route"],
                    "ride_routed": fsm["ride_routed"],
                    "ride_active": fsm["ride_active"],
                    "routing_unroutable_total": int(state.get("routing_unroutable_total", 0)),
                    "routing_transport_errors_total": int(
                        state.get("routing_transport_errors_total", 0)
                    ),
                    "routing_queue_depth": routing_queue_depth,
                    "routing_broker_queue_depth": bp.get("routing_broker_queue_depth"),
                    "routing_fsm_pending": bp["routing_fsm_pending"],
                    "routing_backpressure_active": routing_backpressure_active,
                    "slo_throttle_engaged": str(state.get("slo_throttle_engaged", "")).lower()
                    == "true",
                    "slo_max_starts_per_tick": _redis_int_or_none(
                        state.get("slo_max_starts_per_tick")
                    ),
                    "dispatches_throttled": dispatches_throttled,
                    "dispatches_throttled_last_tick": int(
                        state.get("dispatches_throttled_last_tick", 0) or 0
                    ),
                    "max_routing_queue_depth": bp.get("max_routing_queue_depth"),
                    "total_users": int(state.get("total_users", 0)),
                    "target_on_map": int(state.get("target_on_map", 0) or 0),
                    "slots_free_on_map": int(state.get("slots_free_on_map", 0) or 0),
                    "starts_budget_last_tick": int(state.get("starts_budget_last_tick", 0) or 0),
                    "max_pipeline_rides": int(state.get("max_pipeline_rides", 0) or 0),
                    "pipeline_capped_last_tick": str(
                        state.get("pipeline_capped_last_tick", "false")
                    ).lower()
                    == "true",
                    "active_ratio": float(state.get("active_ratio", 0)),
                    "cheat_ratio": float(state.get("cheat_ratio", 0)),
                    "tick_seconds": int(state.get("tick_seconds", 10)),
                    "currently_riding": int(state.get("currently_riding", 0)),
                    "total_completed": int(state.get("total_completed", 0)),
                    "cheaters_caught": int(state.get("cheaters_caught", 0)),
                    "scale_overrides": scale_overrides,
                    "effective_scale_limits": effective_scale,
                    "sim_intensity": _redis_int_or_none(state.get("sim_intensity")),
                    "sim_load": _redis_int_or_none(state.get("sim_load")),
                    "effective_sim_profile": _effective_sim_profile_echo(state),
                    "osrm_lifecycle": osrm_lifecycle,
                    "log": log,
                    "light": light,
                }
            )
        except Exception:
            logging.getLogger(__name__).exception("live simulator state unavailable")
            return Response(
                {
                    "error": "Live simulator state unavailable.",
                    "running": False,
                    "log": [],
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

    def delete(self, request):
        proxied = try_forward_sim_lab(request, "live-simulate/", timeout=60)
        if proxied is not None:
            return proxied
        osrm_scale = sim.force_stop_live_simulation()
        body = {
            "status": "stopped",
            "live_lock_held": sim.is_live_lock_held(),
            "message": "Live simulation stopped and locks cleared.",
        }
        if osrm_scale is not None:
            body["osrm_lifecycle"] = osrm_scale.action
            body["osrm_replicas"] = osrm_scale.replicas
            body["osrm_lifecycle_detail"] = osrm_scale.detail
        return Response(body)

    def post(self, request):
        from activities.sim_integration_mode import sim_prod_local_writes
        from activities.sim_lab_proxy import probe_sim_lab_health, sim_lab_proxy_enabled

        if sim_lab_proxy_enabled() and not sim_prod_local_writes():
            health = probe_sim_lab_health()
            if not health.get("reachable"):
                return Response(
                    {
                        "error": (
                            "Sim-lab unreachable. Wait for sim-lab to recover "
                            "before starting live simulation."
                        ),
                        "code": "SIM_LAB_UNREACHABLE",
                        "sim_lab_health": health,
                    },
                    status=status.HTTP_503_SERVICE_UNAVAILABLE,
                )

        proxied = try_forward_sim_lab(request, "live-simulate/", timeout=120)
        if proxied is not None:
            return proxied
        from activities import wipe_state as ws

        if ws.is_wipe_in_progress():
            return Response(
                {
                    "error": "Wipe is in progress. Starting live simulation is temporarily blocked.",
                    "code": "WIPE_IN_PROGRESS",
                },
                status=status.HTTP_409_CONFLICT,
            )
        state = sim.get_live_state()
        if state["running"]:
            return Response(
                {"error": "Live simulation already running."}, status=status.HTTP_409_CONFLICT
            )

        blocked, block_reason = sim.batch_blocks_live_simulation()
        if blocked:
            batch = sim.get_batch_state()
            return Response(
                {
                    "error": (
                        "Batch simulation is still in progress. Wait until it finishes "
                        "(phase complete, lock released), then start Live Map."
                    ),
                    "batch_running": bool(batch.get("running")),
                    "batch_lock_held": sim.is_batch_lock_held(),
                    "batch_current_phase": batch.get("current_phase"),
                    "batch_block_reason": block_reason,
                },
                status=status.HTTP_409_CONFLICT,
            )

        pool_pct = float(request.data.get("pool_pct", 0.5))
        from activities.scale_config import (
            parse_scale_overrides_payload,
            scale_overrides_for_storage,
        )
        from activities.sim_profile import parse_intensity_load_from_request

        profile, profile_err = parse_intensity_load_from_request(request.data)
        if profile_err:
            return Response({"error": profile_err}, status=status.HTTP_400_BAD_REQUEST)

        sim_intensity = None
        sim_load = None
        if profile:
            # intensity + load override manual active_ratio, cheat_ratio, tick_seconds, scale_overrides
            active_ratio = float(profile["active_ratio"])
            cheat_ratio = float(profile["cheat_ratio"])
            tick_seconds = int(profile["tick_seconds"])
            scale_parsed = parse_scale_overrides_payload(profile["scale_overrides"])
            scale_json = scale_overrides_for_storage(scale_parsed)
            sim_intensity = profile["intensity"]
            sim_load = profile["load"]
        else:
            active_ratio = float(request.data.get("active_ratio", 0.3))
            cheat_ratio = float(request.data.get("cheat_ratio", 0.05))
            tick_seconds = int(request.data.get("tick_seconds", 10))
            scale_parsed, scale_json = _scale_overrides_from_request(request)

        if active_ratio <= 0 or active_ratio > 1:
            return Response({"error": "active_ratio must be 0–1"}, status=400)
        if cheat_ratio < 0 or cheat_ratio > 1:
            return Response({"error": "cheat_ratio must be 0–1"}, status=400)
        if tick_seconds < 2 or tick_seconds > 300:
            return Response({"error": "tick_seconds must be 2–300"}, status=400)

        if not profile and request.data.get("scale_overrides") is not None and scale_parsed is None:
            return Response(
                {
                    "error": "scale_overrides must be an object with optional integer fields: "
                    "max_starts_per_live_tick, brouter_max_calls_per_tick, brouter_route_attempts"
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        if scale_parsed is None:
            from activities.scale_config import (
                parse_scale_overrides_from_state,
                scale_overrides_for_storage,
            )

            batch_so = parse_scale_overrides_from_state(sim.get_batch_state())
            if batch_so:
                scale_parsed = batch_so
                scale_json = scale_overrides_for_storage(batch_so)

        # Validate athlete pool
        validation = sim.validate_athlete_pool(min_users=10)
        if not validation["has_athletes"]:
            seeded = _bootstrap_live_athletes(min_users=500)
            validation = sim.validate_athlete_pool(min_users=10)
            if not validation["has_athletes"]:
                return Response(
                    {
                        "error": validation["error"],
                        "bootstrap_attempted": True,
                        "athletes_after_bootstrap": seeded.get("total", 0),
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

        # Calculate actual user count from pool percentage
        from users.models import User

        total_athletes = User.objects.filter(role="ATHLETE").count()
        total_users = max(10, int(total_athletes * pool_pct))
        target_active = max(1, int(total_users * active_ratio))
        blocked = assert_prod_heavy_sim_allowed(target_active=target_active)
        if blocked is not None:
            return blocked

        pool_guard_notes: list[str] = []
        if profile is None:
            from activities.sim_live_guards import clamp_live_params_for_large_pool

            clamped = clamp_live_params_for_large_pool(total_users, active_ratio, tick_seconds)
            active_ratio = clamped.active_ratio
            tick_seconds = clamped.tick_seconds
            pool_guard_notes = list(clamped.notes)
            for note in pool_guard_notes:
                sim.live_log(f"Large pool guard: {note}")

        from activities.railway_osrm_lifecycle import scale_osrm_for_live_sim

        osrm_scale = scale_osrm_for_live_sim(running=True)
        if osrm_scale.action == "scaled_up":
            if osrm_scale.osrm_ready:
                sim.live_log(
                    f"OSRM Railway: scaled to 1 replica; health OK after {osrm_scale.osrm_wait_seconds}s."
                )
            elif osrm_scale.osrm_ready is False:
                sim.live_log(
                    f"OSRM Railway: scaled up but not healthy yet ({osrm_scale.detail}). "
                    "Routing should use auto/BRouter until OSRM is warm."
                )
            else:
                sim.live_log("OSRM Railway: scaled to 1 replica.")
        elif osrm_scale.action == "failed":
            sim.live_log(f"OSRM Railway scale-up failed: {osrm_scale.detail}")

        # Spawn Celery task or run synchronously on SQLite
        if "sqlite" in os.getenv("DATABASE_URL", ""):
            blocked, block_reason = sim.batch_blocks_live_simulation()
            if blocked:
                return Response(
                    {
                        "error": "Batch simulation is still in progress.",
                        "batch_block_reason": block_reason,
                    },
                    status=status.HTTP_409_CONFLICT,
                )
            sim.reset_live_state()
            live_kw = {
                "running": True,
                "started_at": time.time(),
                "total_users": total_users,
                "active_ratio": active_ratio,
                "cheat_ratio": cheat_ratio,
                "tick_seconds": tick_seconds,
                "currently_riding": 0,
                "total_completed": 0,
                "cheaters_caught": 0,
                "last_tick_at": time.time(),
            }
            if scale_json:
                live_kw["scale_overrides"] = scale_json
            if sim_intensity is not None:
                live_kw["sim_intensity"] = sim_intensity
                live_kw["sim_load"] = sim_load
            sim.set_live_state(**live_kw)
            from activities.simulator_live_start import setup_live_athlete_pool

            pool_size = setup_live_athlete_pool(total_users)
            sim.live_log(f"LIVE SIM (SQLite De-blocked Mode): pool={pool_size} users.")

            # Run first tick immediately, then keep ticking in background (no Celery countdown in eager mode)
            from .simulator_tasks import live_tick_task

            live_tick_task.delay()
            sim.start_live_tick_loop()
        else:
            if sim.is_live_lock_held() and not state["running"]:
                sim.release_live_lock()
            if not sim.acquire_live_lock():
                return Response(
                    {
                        "error": "Live simulation lock is held. Use Stop or Reset Simulator.",
                        "live_lock_held": True,
                    },
                    status=status.HTTP_409_CONFLICT,
                )
            blocked, block_reason = sim.batch_blocks_live_simulation()
            if blocked:
                sim.release_live_lock()
                batch = sim.get_batch_state()
                return Response(
                    {
                        "error": "Batch simulation is still in progress (live start aborted).",
                        "batch_block_reason": block_reason,
                        "batch_running": bool(batch.get("running")),
                        "batch_lock_held": sim.is_batch_lock_held(),
                        "batch_current_phase": batch.get("current_phase"),
                    },
                    status=status.HTTP_409_CONFLICT,
                )
            sim.reset_live_state()
            live_kw = {
                "running": True,
                "started_at": time.time(),
                "total_users": total_users,
                "active_ratio": active_ratio,
                "cheat_ratio": cheat_ratio,
                "tick_seconds": tick_seconds,
                "currently_riding": 0,
                "total_completed": 0,
                "cheaters_caught": 0,
                "last_tick_at": time.time(),
                "error": None,
            }
            if scale_json:
                live_kw["scale_overrides"] = scale_json
            if sim_intensity is not None:
                live_kw["sim_intensity"] = sim_intensity
                live_kw["sim_load"] = sim_load
            sim.set_live_state(**live_kw)
            from activities.simulator_live_start import setup_live_athlete_pool

            pool_size = setup_live_athlete_pool(total_users)
            sim.live_log(f"LIVE SIM: pool={pool_size} athletes ready (Celery runner).")
            run_live_simulation.delay()

        from activities.scale_config import resolve_live_scale_limits

        limits = resolve_live_scale_limits(sim.get_live_state())
        resp = {
            "status": "started",
            "running": True,
            "total_users": total_users,
            "active_ratio": active_ratio,
            "cheat_ratio": cheat_ratio,
            "tick_seconds": tick_seconds,
            "scale_overrides": scale_parsed,
            "effective_scale_limits": limits,
            "message": (
                f"Live simulation: {total_users} users, {active_ratio * 100:.0f}% active, "
                f"{cheat_ratio * 100:.0f}% cheaters · starts/tick≤{limits['max_starts_per_live_tick']}"
            ),
        }
        if profile:
            resp["sim_intensity"] = sim_intensity
            resp["sim_load"] = sim_load
            resp["effective_sim_profile"] = profile
        resp["osrm_lifecycle"] = osrm_scale.action
        resp["osrm_replicas"] = osrm_scale.replicas
        resp["osrm_lifecycle_detail"] = osrm_scale.detail
        if osrm_scale.osrm_ready is not None:
            resp["osrm_ready"] = osrm_scale.osrm_ready
            resp["osrm_wait_seconds"] = osrm_scale.osrm_wait_seconds
        if pool_guard_notes:
            resp["pool_guard_notes"] = pool_guard_notes
        return Response(resp)


class WipeDataView(APIView):
    """
    DELETE /api/activities/admin/wipe-data/  — start chunked async wipe
    GET    /api/activities/admin/wipe-data/  — progress { running, progress_pct, deleted, log }
    POST   /api/activities/admin/wipe-data/  — {action: "unstick"} clear stuck locks without restart
    """

    permission_classes = [IsGlobalOwner]

    def get(self, request):
        proxied = try_forward_sim_lab(request, "wipe-data/", timeout=45)
        if proxied is not None:
            return proxied
        from activities import wipe_state as ws

        state = ws.get_wipe_state()
        return Response(ws.serialize_wipe_response(state, log=ws.get_wipe_log()))

    def post(self, request):
        proxied = try_forward_sim_lab(request, "wipe-data/", timeout=60)
        if proxied is not None:
            return proxied
        from activities import wipe_state as ws

        action = (request.data.get("action") or "").strip().lower()
        if action != "unstick":
            return Response(
                {"error": 'Unsupported action. Use {"action": "unstick"}.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        state = ws.get_wipe_state()
        if not state.get("running") and not ws.is_wipe_in_progress():
            idle = ws.serialize_wipe_response(ws.get_wipe_state())
            idle["message"] = "No wipe in progress."
            return Response(idle)
        ws.force_reset_wipe()
        ws.wipe_log("Wipe force-unstuck via admin API.")
        cleared = ws.serialize_wipe_response(ws.get_wipe_state())
        cleared["message"] = "Wipe locks cleared. Start a new wipe when ready."
        return Response(cleared)

    def delete(self, request):
        proxied = try_forward_sim_lab(request, "wipe-data/", timeout=120)
        if proxied is not None:
            return proxied
        confirm = (
            request.data.get("confirm", False) or request.query_params.get("confirm") == "true"
        )
        if not confirm:
            return Response(
                {"error": "Must send ?confirm=true"}, status=status.HTTP_400_BAD_REQUEST
            )

        # Strong guard rails: exact phrase + MFA-like checkbox acknowledgement.
        # Phrase includes environment to prevent accidental cross-environment wipes.
        expected_env = "development" if getattr(django_settings, "DEBUG", False) else "production"
        expected_phrase = f"DELETE ALL DATA — {expected_env.upper()} — GLOBAL_OWNER"

        confirm_phrase = (request.data.get("confirm_phrase") or "").strip()
        if confirm_phrase != expected_phrase:
            return Response(
                {
                    "error": "Invalid confirmation phrase. Re-open the dialog and confirm exactly as shown."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        mfa_confirmed = bool(request.data.get("mfa_confirmed", False))
        if not mfa_confirmed:
            return Response(
                {"error": "Missing MFA-like confirmation checkbox (mfa_confirmed=true)."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        from activities import simulator_state as sim, wipe_state as ws
        from activities.wipe_tasks import start_wipe_async

        force = request.data.get("force", False) or str(
            request.query_params.get("force", "")
        ).lower() in ("1", "true", "yes")
        state = ws.get_wipe_state()
        if state.get("running"):
            if force or ws.is_wipe_stuck(state):
                ws.force_reset_wipe()
                ws.wipe_log("Stale wipe state cleared — starting new wipe.")
            else:
                payload = ws.serialize_wipe_response(state, stuck=False, log=ws.get_wipe_log())
                payload["message"] = "Wipe already running. Returning current job state."
                payload["hint"] = (
                    "Poll GET /admin/wipe-data/ until complete. Retry force=true only for stale jobs."
                )
                return Response(payload, status=status.HTTP_202_ACCEPTED)

        # Audit log for the wipe action (queued).
        from users.models import AuditLog

        AuditLog.objects.create(
            impersonator=request.user,
            target_user=request.user,
            tenant_id=None,
            action="WIPE ALL DATA queued",
            ip_address=request.META.get("REMOTE_ADDR"),
            status_code=202,
        )

        ws.mark_wipe_queued()
        # Immediate quiesce barrier: stop both sim modes before heavy deletes begin.
        ws.set_wipe_in_progress(True)
        sim.force_stop_live_simulation()
        sim.force_stop_batch_simulation()
        dispatch = start_wipe_async()
        state = ws.get_wipe_state()
        payload = ws.serialize_wipe_response(state, stuck=False)
        payload["dispatch"] = dispatch
        payload["message"] = (
            "Chunked wipe running in background. Poll GET /admin/wipe-data/ for progress."
        )
        return Response(payload, status=status.HTTP_202_ACCEPTED)


class SimulatorResetView(APIView):
    """
    POST /api/activities/admin/simulator-reset/
    Emergency: clear batch/live locks and running flags without deleting data.
    """

    permission_classes = [IsGlobalOwnerForSimulatorWrites]

    def post(self, request):
        proxied = try_forward_sim_lab(request, "simulator-reset/", timeout=60)
        if proxied is not None:
            return proxied
        from activities import wipe_state as ws

        sim.reset_simulator_locks()
        ws.force_reset_wipe()
        return Response(
            {
                "status": "reset",
                "live_lock_held": sim.is_live_lock_held(),
                "batch_lock_held": sim.is_batch_lock_held(),
                "live_stuck": sim.live_simulation_stuck(),
                "wipe_cleared": True,
            }
        )


class WorkerStatusView(APIView):
    """
    GET /api/activities/admin/worker-status/
    Returns Celery worker info: active workers, queues, stats.
    """

    permission_classes = [IsAdminRole]

    def get(self, request):
        proxied = try_forward_sim_lab(request, "worker-status/", timeout=45)
        if proxied is not None:
            return proxied
        try:
            from core.celery import app

            insp = app.control.inspect()

            result = {
                "workers": [],
                "total_workers": 0,
                "active_tasks": 0,
                "queues": [],
            }

            stats = insp.stats()
            active = insp.active()
            reserved = insp.reserved()
            scheduled = insp.scheduled()
            registered = insp.registered()

            if stats:
                for worker_name, worker_stats in stats.items():
                    total_raw = worker_stats.get("total", 0)
                    total_count = (
                        sum(total_raw.values())
                        if isinstance(total_raw, dict)
                        else int(total_raw or 0)
                    )
                    worker_info = {
                        "name": worker_name,
                        "pool_size": worker_stats.get("pool", {}).get("max-concurrency", 0)
                        if isinstance(worker_stats.get("pool"), dict)
                        else 0,
                        "total_tasks": total_count,
                    }
                    result["workers"].append(worker_info)

            result["total_workers"] = len(result["workers"])

            # Count active tasks
            if active:
                for worker_name, tasks in active.items():
                    result["active_tasks"] += len(tasks)

            # Discover active queues from worker registrations
            if registered:
                all_queues = set()
                for worker_name, task_list in registered.items():
                    # registered returns list of task names, not queues
                    pass

            # Get active queues from inspect active_queues
            active_queues = insp.active_queues()
            if active_queues:
                for worker_name, queues in active_queues.items():
                    for q in queues:
                        if q.get("name") not in result["queues"]:
                            result["queues"].append(q.get("name"))

            return Response(result)

        except Exception:
            import logging

            logger = logging.getLogger("activities")
            logger.exception("Worker status check failed")
            return Response(
                {
                    "workers": [],
                    "total_workers": 0,
                    "active_tasks": 0,
                    "queues": [],
                    "error": "Worker status unavailable.",
                },
                status=status.HTTP_200_OK,
            )  # Don't fail — show empty state


class DiskAuditListView(APIView):
    """
    GET /api/activities/admin/disk-audit/?limit=100
    Read-only disk guard audit log.
    """

    permission_classes = [IsAdminRole]

    def get(self, request):
        from activities.models import DiskAuditEvent
        from activities.scale_disk_monitor import (
            are_sim_writes_blocked,
            get_disk_usage_snapshot,
            is_simulation_paused,
        )

        try:
            limit = min(500, max(1, int(request.query_params.get("limit", 100))))
        except (TypeError, ValueError):
            limit = 100

        rows = DiskAuditEvent.objects.order_by("-created_at")[:limit]
        events = [
            {
                "id": e.id,
                "timestamp": e.created_at.isoformat(),
                "event_type": e.event_type,
                "used_gb": e.used_gb,
                "budget_gb": e.budget_gb,
                "pct": e.pct,
                "action_taken": e.action_taken,
                "source": e.source,
            }
            for e in rows
        ]
        snap = get_disk_usage_snapshot()
        return Response(
            {
                "events": events,
                "current": {
                    **snap,
                    "simulation_paused": is_simulation_paused(),
                    "writes_blocked": are_sim_writes_blocked(),
                },
            }
        )


class SimTargetView(APIView):
    """
    GET /api/activities/admin/sim-target/
    Where simulator admin APIs execute (local prod vs proxied sim-lab).
    """

    permission_classes = [IsAdminRole]

    def get(self, request):
        try:
            return Response(sim_lab_proxy_target_info())
        except Exception:
            logging.getLogger(__name__).exception("sim target lookup failed")
            return Response(
                {
                    "mode": "error",
                    "error": "Simulator target unavailable.",
                    "sim_lab_proxy": True,
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )


class IntegrationTestModeView(APIView):
    """
    GET/POST /api/activities/admin/integration-test-mode/
    Sim-lab: prod-like heuristics on isolated DB. Deprecated for prod routing — use sim-data-plane/.
    """

    permission_classes = [IsAdminRole]

    def get(self, request):
        proxied = try_forward_sim_lab(request, "integration-test-mode/", timeout=15)
        if proxied is not None:
            return proxied

        from activities.sim_integration_mode import integration_test_mode_info
        from activities.sim_lab_proxy import sim_lab_tenant

        info = integration_test_mode_info()
        return Response(
            {
                "enabled": bool(info.get("integration_test_mode")),
                "env_default": bool(info.get("integration_test_env_default")),
                "redis_override": bool(info.get("integration_test_redis_override")),
                "editable": sim_lab_tenant(),
            }
        )

    def post(self, request):
        from activities.sim_lab_proxy import clear_integration_target_cache

        proxied = try_forward_sim_lab(request, "integration-test-mode/", timeout=15)
        if proxied is not None:
            if proxied.status_code < 400:
                clear_integration_target_cache()
            return proxied

        from activities.sim_integration_mode import (
            integration_test_mode_info,
            set_integration_test_mode,
        )
        from activities.sim_lab_proxy import sim_lab_tenant

        if not sim_lab_tenant():
            return Response(
                {"error": "Integration test mode is only configurable on sim-lab"},
                status=status.HTTP_403_FORBIDDEN,
            )

        raw = request.data.get("enabled")
        if raw is None:
            return Response({"error": "enabled is required"}, status=status.HTTP_400_BAD_REQUEST)
        enabled = raw in (True, "true", "1", 1, "yes")
        set_integration_test_mode(enabled)
        clear_integration_target_cache()
        info = integration_test_mode_info()
        return Response(
            {
                "enabled": bool(info.get("integration_test_mode")),
                "env_default": bool(info.get("integration_test_env_default")),
                "redis_override": bool(info.get("integration_test_redis_override")),
                "editable": True,
            }
        )


class SimDataPlaneView(APIView):
    """
    GET/POST /api/activities/admin/sim-data-plane/
    Prod admin: route simulator to production DB or isolated sim-lab.
    """

    permission_classes = [IsGlobalOwner]

    def get(self, request):
        from activities.sim_integration_mode import sim_data_plane_info

        return Response(sim_data_plane_info())

    def post(self, request):
        from activities.sim_integration_mode import (
            set_prod_local_writes,
            sim_data_plane_info,
        )
        from activities.sim_lab_proxy import clear_integration_target_cache, sim_lab_proxy_enabled

        if not sim_lab_proxy_enabled():
            return Response(
                {"error": "SIM_LAB_PROXY is not enabled; simulator already uses local DB"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        raw = request.data.get("target")
        if raw is None and "prod_local_writes" in request.data:
            raw = "production" if request.data.get("prod_local_writes") else "sim-lab"
        if raw not in ("production", "sim-lab"):
            return Response(
                {"error": 'target must be "production" or "sim-lab"'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        set_prod_local_writes(raw == "production")
        clear_integration_target_cache()
        return Response(sim_data_plane_info())


class SimCapacityView(APIView):
    """
    GET /api/activities/admin/sim-capacity/?target_users=1000&active_ratio=0.29&cheat_ratio=0.06
    Infra limits + max-throughput live launch plan (no risk analysis).
    """

    permission_classes = [IsAdminRole]

    def get(self, request):
        proxied = try_forward_sim_lab(request, "sim-capacity/", timeout=20)
        if proxied is not None:
            return proxied
        from activities.sim_infra_planner import build_live_launch_plan, read_infra_capacity

        try:
            target = int(request.query_params.get("target_users", 1000))
        except (TypeError, ValueError):
            return Response({"error": "target_users must be an integer"}, status=400)
        try:
            active_ratio = float(request.query_params.get("active_ratio", 0.29))
        except (TypeError, ValueError):
            active_ratio = 0.29
        try:
            cheat_ratio = float(request.query_params.get("cheat_ratio", 0.06))
        except (TypeError, ValueError):
            cheat_ratio = 0.06
        plan = build_live_launch_plan(
            target,
            active_ratio=active_ratio,
            cheat_ratio=cheat_ratio,
        )
        return Response({"infra": read_infra_capacity(), "live_launch_plan": plan})


class ScalePreflightView(APIView):
    """
    GET /api/activities/admin/scale-preflight/?target_users=300000&active_ratio=0.3
    Analyse risks before a large-scale load test.
    """

    permission_classes = [IsAdminRole]

    def get(self, request):
        proxied = try_forward_sim_lab(request, "scale-preflight/", timeout=60)
        if proxied is not None:
            return proxied
        from activities.scale_preflight import analyze_scale

        try:
            target = int(request.query_params.get("target_users", 1000))
        except (TypeError, ValueError):
            return Response({"error": "target_users must be an integer"}, status=400)
        try:
            active_ratio = float(request.query_params.get("active_ratio", 0.3))
        except (TypeError, ValueError):
            active_ratio = 0.3
        try:
            cheat_ratio = float(request.query_params.get("cheat_ratio", 0.06))
        except (TypeError, ValueError):
            cheat_ratio = 0.06
        skip_activities = request.query_params.get("skip_activities", "false").lower() in (
            "1",
            "true",
            "yes",
        )
        event_day = request.query_params.get("event_day", "").lower() in ("1", "true", "yes")
        return Response(
            analyze_scale(
                target_users=target,
                active_ratio=active_ratio,
                cheat_ratio=cheat_ratio,
                skip_activities=skip_activities,
                generate_activities=not skip_activities,
                event_day=event_day if event_day else None,
            )
        )


class RunSimulationView(APIView):
    """
    POST   /api/activities/admin/simulate/        — start batch simulation
    GET    /api/activities/admin/simulate/        — status + logs
    DELETE /api/activities/admin/simulate/        — abort
    """

    permission_classes = [IsGlobalOwnerForSimulatorWrites]

    def get(self, request):
        proxied = try_forward_sim_lab(request, "simulate/", timeout=45, allow_local_fallback=True)
        if proxied is not None:
            return proxied
        try:
            state = sim.get_batch_state()
            log = sim.get_batch_log()
            elapsed = 0.0
            started = state.get("started_at")
            if started:
                end = state.get("completed_at") or time.time()
                elapsed = end - started

            batch_lock = sim.is_batch_lock_held()
            stuck = batch_lock and not state["running"]
            return Response(
                {
                    "running": state["running"],
                    "elapsed_seconds": round(elapsed, 1),
                    "scale": state["scale"],
                    "days": state["days"],
                    "error": state.get("error"),
                    "stuck": stuck or bool(state.get("error")),
                    "batch_lock_held": batch_lock,
                    "total_users": int(state.get("total_users", 0)),
                    "users_created": state.get("users_created", 0),
                    "departments_created": state.get("departments_created", 0),
                    "activities_created": state.get("activities_created", 0),
                    "current_phase": state.get("current_phase", "idle"),
                    "progress_pct": state.get("progress_pct", 0),
                    "log": log,
                }
            )
        except Exception:
            logging.getLogger(__name__).exception("simulator state unavailable")
            return Response(
                {"error": "Simulator state unavailable.", "running": False, "log": []},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

    def delete(self, request):
        proxied = try_forward_sim_lab(request, "simulate/", timeout=60)
        if proxied is not None:
            return proxied
        sim.force_stop_batch_simulation()
        return Response(
            {
                "status": "abort_requested",
                "batch_lock_held": sim.is_batch_lock_held(),
                "message": "Batch simulation stopped and lock cleared.",
            }
        )

    def post(self, request):
        from activities.sim_lab_proxy import require_sim_lab_reachable

        blocked = require_sim_lab_reachable()
        if blocked is not None:
            return blocked
        proxied = try_forward_sim_lab(request, "simulate/", timeout=120)
        if proxied is not None:
            return proxied
        from activities import wipe_state as ws

        if ws.is_wipe_in_progress():
            return Response(
                {
                    "error": "Wipe is in progress. Starting batch simulation is temporarily blocked.",
                    "code": "WIPE_IN_PROGRESS",
                },
                status=status.HTTP_409_CONFLICT,
            )
        state = sim.get_batch_state()
        if state["running"]:
            elapsed = time.time() - (state["started_at"] or 0)
            return Response(
                {
                    "error": f"Simulation already running ({elapsed:.0f}s elapsed). Wait for it to finish.",
                    "running": True,
                    "elapsed_seconds": round(elapsed, 1),
                },
                status=status.HTTP_409_CONFLICT,
            )

        scale = float(request.data.get("scale", 0.01))
        days = int(request.data.get("days", 30))
        clear = bool(request.data.get("clear", False))
        skip_activities = bool(request.data.get("skip_activities", False))

        # Wiping DB while live sim ticks still run leaves orphaned Redis rides on deleted users.
        if clear and (
            sim.get_live_state().get("running")
            or sim.is_live_lock_held()
            or sim.get_live_rides_in_flight_count() > 0
        ):
            sim.force_stop_live_simulation()
        total_users = request.data.get("total_users")
        if total_users is not None:
            try:
                total_users = int(total_users)
            except (ValueError, TypeError):
                return Response(
                    {"error": "total_users must be an integer"},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            from activities.scale_config import FORCE_SKIP_ACTIVITIES_ABOVE, MAX_BATCH_USERS

            if total_users > MAX_BATCH_USERS:
                return Response(
                    {"error": f"total_users exceeds limit ({MAX_BATCH_USERS:,})"},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            blocked = assert_prod_heavy_sim_allowed(total_users=total_users)
            if blocked is not None:
                return blocked
            if total_users >= FORCE_SKIP_ACTIVITIES_ABOVE and not skip_activities:
                skip_activities = True
                sim.batch_log(f"Auto skip_activities for {total_users:,} users (scale safety).")

        if not total_users and (scale < 0.001 or scale > 1.0):
            return Response(
                {"error": "scale must be between 0.001 and 1.0"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        from activities.scale_disk_monitor import check_simulation_allowed, run_disk_monitor

        run_disk_monitor(source="preflight")
        allowed, guard_reason = check_simulation_allowed("preflight")
        if not allowed:
            return Response(
                {"error": guard_reason, "disk_guard": True},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        scale_parsed, scale_json = _scale_overrides_from_request(request)
        if request.data.get("scale_overrides") is not None and scale_parsed is None:
            return Response(
                {
                    "error": "scale_overrides must be an object with optional integer fields: "
                    "max_starts_per_live_tick, brouter_max_calls_per_tick, brouter_route_attempts"
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Reset and mark running=True explicitly to prevent frontend polling race conditions in async environments
        sim.reset_batch_state()
        batch_kw = {
            "running": True,
            "current_phase": "starting",
            "progress_pct": 0,
            "users_created": 0,
            "activities_created": 0,
            "started_at": time.time(),
            "scale": scale,
            "days": days,
            "total_users": total_users or 0,
        }
        if scale_json:
            batch_kw["scale_overrides"] = scale_json
        if bool(request.data.get("auto_start_live", False)):
            import json as _json

            live_params = {
                "pool_pct": float(request.data.get("pool_pct", 1.0)),
            }
            if "intensity" in request.data and "load" in request.data:
                live_params["intensity"] = int(request.data["intensity"])
                live_params["load"] = int(request.data["load"])
            else:
                live_params["active_ratio"] = float(request.data.get("active_ratio", 0.3))
                live_params["cheat_ratio"] = float(request.data.get("cheat_ratio", 0.05))
                live_params["tick_seconds"] = int(request.data.get("tick_seconds", 10))
            if request.data.get("scale_overrides") is not None:
                live_params["scale_overrides"] = request.data.get("scale_overrides")
            batch_kw["auto_start_live"] = "true"
            batch_kw["auto_start_live_params"] = _json.dumps(live_params, separators=(",", ":"))
        else:
            batch_kw["auto_start_live"] = "false"
            batch_kw["auto_start_live_params"] = ""
        sim.set_batch_state(**batch_kw)

        batch_plan = None
        est_message = f"Batch simulation started. Estimated time: ~{int(scale * 30)} minutes."
        batch_warnings: list[str] = []
        if total_users:
            from activities.scale_config import compute_batch_scaling

            batch_plan = compute_batch_scaling(int(total_users))
            eta_min = max(1, batch_plan["estimated_batch_seconds"] // 60)
            est_message = (
                f"Batch started: {batch_plan['num_cities']} cities × "
                f"{batch_plan['users_per_city']:,} users, "
                f"pg chunk {batch_plan['user_bulk_pg_batch_size']:,}, "
                f"ETA ~{eta_min} min (skip_activities={skip_activities})."
            )
            sim.batch_log(est_message)
            from activities.scale_config import AUTO_DISK_GUARD

            if AUTO_DISK_GUARD:
                from activities.scale_disk_guard import get_database_size_gb, resolve_disk_budget_gb

                db_gb = get_database_size_gb()
                budget, src = resolve_disk_budget_gb(db_gb)
                batch_warnings.append(
                    f"Dysk: auto guard (~{budget:g} GB, {src}), wipe + chunki w workerze."
                )
            else:
                disk_gb = batch_plan.get("estimated_disk_gb", 0)
                if disk_gb >= 0.5:
                    batch_warnings.append(
                        f"Szacowany dysk Postgres: ~{disk_gb:.1f} GB przy tym batchu."
                    )

        # Spawn Celery task
        run_batch_simulation.delay(
            scale=scale,
            days=days,
            clear=clear,
            skip_activities=skip_activities,
            total_users=total_users,
        )

        from activities.scale_config import resolve_live_scale_limits

        payload = {
            "status": "started",
            "running": True,
            "scale": scale,
            "days": days,
            "clear": clear,
            "skip_activities": skip_activities,
            "message": est_message,
            "scale_overrides": scale_parsed,
            "effective_scale_limits": resolve_live_scale_limits(sim.get_batch_state()),
        }
        if batch_plan:
            payload["batch_plan"] = batch_plan
        if batch_warnings:
            payload["warnings"] = batch_warnings
        return Response(payload)


class GarminSimulateView(APIView):
    """
    POST   /api/activities/admin/garmin-simulate/   — start Garmin batch
    GET    /api/activities/admin/garmin-simulate/   — status + logs
    DELETE /api/activities/admin/garmin-simulate/   — abort
    """

    permission_classes = [IsGlobalOwner]

    def get(self, request):
        try:
            from .garmin_simulator import (
                get_garmin_batch_logs,
                get_garmin_batch_state,
                get_garmin_summary,
            )

            state = get_garmin_batch_state()
            log = get_garmin_batch_logs()
            summary = get_garmin_summary()
            return Response(
                {
                    "running": state.get("running", False),
                    "progress_pct": state.get("progress_pct", 0.0),
                    "phase": state.get("phase", "idle"),
                    "total_rides": state.get("total_rides", 0),
                    "rides_scheduled": state.get("rides_scheduled", 0),
                    "rides_active": state.get("rides_active", 0),
                    "rides_done": state.get("rides_done", 0),
                    "error": state.get("error"),
                    "log": log,
                    "summary": summary,
                }
            )
        except Exception:
            logging.getLogger(__name__).exception("Garmin simulator state unavailable")
            return Response(
                {
                    "error": "Garmin simulator state unavailable.",
                    "running": False,
                    "log": [],
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

    def delete(self, request):
        from .garmin_simulator import (
            clear_garmin_batch_state,
            is_garmin_batch_lock_held,
            set_garmin_batch_state,
        )

        set_garmin_batch_state(running=False, phase="aborted")
        clear_garmin_batch_state()
        return Response(
            {
                "status": "abort_requested",
                "garmin_batch_lock_held": is_garmin_batch_lock_held(),
                "message": "Garmin batch simulation stopped.",
            }
        )

    def post(self, request):
        from .garmin_simulator import get_garmin_batch_state, is_garmin_batch_lock_held

        state = get_garmin_batch_state()
        if state.get("running") or is_garmin_batch_lock_held():
            return Response(
                {
                    "error": "Garmin simulation already running. Wait for it to finish or abort it.",
                    "running": True,
                },
                status=status.HTTP_409_CONFLICT,
            )

        credentials = request.data.get("credentials") or []
        user_count = int(request.data.get("user_count", 10))
        schedule_config = request.data.get("schedule", {})
        user_names = request.data.get("names") or []

        if not isinstance(credentials, list) or len(credentials) < 1:
            return Response(
                {"error": "credentials must be a non-empty list of {email, password}"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if len(credentials) < user_count:
            return Response(
                {"error": f"Not enough credentials: got {len(credentials)}, need {user_count}"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        credentials = credentials[:user_count]
        for i, c in enumerate(credentials):
            if not c.get("email") or not c.get("password"):
                return Response(
                    {"error": f"Row {i + 1}: missing email or password"},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        total_rides = user_count * (schedule_config.get("weekday_rides", 3) + 1)

        schedule_garmin_rides.delay(credentials, schedule_config, user_names)

        return Response(
            {
                "status": "started",
                "user_count": user_count,
                "total_rides": total_rides,
                "message": f"Garmin simulation scheduled: {user_count} users, ~{total_rides} rides.",
            }
        )


class GarminSummaryClearView(APIView):
    permission_classes = [IsGlobalOwner]

    def post(self, request):
        from .garmin_simulator import clear_garmin_summary

        clear_garmin_summary()
        return Response({"status": "cleared"})


class GarminGenerateEmailView(APIView):
    permission_classes = [IsGlobalOwner]

    def post(self, request):
        count = min(int(request.data.get("count", 10)), 50)
        user_names = request.data.get("names") or []

        from .garmin_mailtm import MAILTM_BASE_URL, _fetch_domain, create_account

        diagnostics: list[str] = []
        diagnostics.append(f"mailtm_url={MAILTM_BASE_URL}")

        # Pre-flight: check if Mail.tm is reachable
        domain = _fetch_domain()
        if domain:
            diagnostics.append(f"domain_ok={domain}")
        else:
            diagnostics.append("domain_fail=Mail.tm /domains unreachable")

        emails = []
        real_count = 0
        import random
        import string
        import unicodedata

        def clean_word(w: str) -> str:
            normalized = unicodedata.normalize("NFD", w)
            ascii_only = "".join(c for c in normalized if unicodedata.category(c) != "Mn")
            return "".join(c for c in ascii_only if c.isalnum()).lower()

        for i in range(count):
            first_name = "garmin"
            last_name = f"{i + 1:02d}"
            if i < len(user_names):
                nm = user_names[i]
                first_name = nm.get("first", first_name)
                last_name = nm.get("last", last_name)

            cf = clean_word(first_name)
            cl = clean_word(last_name)
            salt = "".join(random.choices(string.ascii_lowercase + string.digits, k=4))
            prefix = f"{cf}.{cl}.{salt}"

            account = None
            error_msg = ""
            try:
                account = create_account(email_prefix=prefix)
            except Exception as exc:
                error_msg = str(exc)[:120]

            if account and account.email:
                real_count += 1
                emails.append(
                    {
                        "email": account.email,
                        "password": account.password,
                        "mailtm_token": account.token,
                        "mailtm_id": account.account_id,
                        "source": "mailtm",
                    }
                )
            else:
                suffix = "".join(random.choices(string.ascii_lowercase + string.digits, k=8))
                emails.append(
                    {
                        "email": f"{cf}.{cl}.{suffix}@inbox.testmail.app",
                        "password": "".join(
                            random.choices(string.ascii_letters + string.digits + "!@#$", k=16)
                        ),
                        "source": "mock",
                        "mailtm_error": error_msg if not account else "",
                    }
                )

        diagnostics.append(f"real={real_count}/{count}")

        return Response(
            {
                "emails": emails,
                "diagnostics": diagnostics,
            }
        )
