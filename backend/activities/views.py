import json
import logging
import time
from datetime import UTC, datetime, timedelta

from django.db import DatabaseError, transaction
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import generics, permissions, serializers, status, views, viewsets
from rest_framework.decorators import action
from rest_framework.renderers import BaseRenderer
from rest_framework.response import Response

from core.redis_cluster import get_redis

from .live_map_rbac import LiveMapAccess, OperatorAccess, has_live_map_access
from .models import POI, Activity, PrivacyZone, Voucher
from .serializers import (
    ActivityCreateSerializer,
    ActivityDetailSerializer,
    ActivitySerializer,
    ActivityUpdateSerializer,
    POISerializer,
    PrivacyZoneSerializer,
    RiderActivityDetailSerializer,
)
from .social import SocialSharingService
from .wearables import GarminService, StravaService, _resolve_oauth_state

logger = logging.getLogger(__name__)


class StravaAuthView(views.APIView):
    """
    Returns the Strava OAuth authorization URL.
    """

    permission_classes = (permissions.IsAuthenticated,)

    def get(self, request):
        url = StravaService.get_auth_url(request.user.id)
        return Response({"auth_url": url})


class StravaCallbackView(views.APIView):
    """
    Handles the Strava OAuth callback.
    """

    permission_classes = (permissions.AllowAny,)

    def get(self, request):
        code = request.query_params.get("code")
        nonce = request.query_params.get("state")

        if not code or not nonce:
            return Response({"error": "missing code or state"}, status=status.HTTP_400_BAD_REQUEST)

        user_id = _resolve_oauth_state(nonce)
        if not user_id:
            return Response(
                {"error": "invalid or expired state"}, status=status.HTTP_400_BAD_REQUEST
            )

        from django.contrib.auth import get_user_model

        User = get_user_model()
        try:
            user = User.objects.get(pk=user_id)
            integration = StravaService.exchange_code(user, code)
            if integration:
                # In a real app, redirect back to the mobile app using deep linking
                return Response(
                    {
                        "status": "success",
                        "message": "Strava connected. Your activities will sync soon.",
                    }
                )
        except User.DoesNotExist:
            pass

        return Response({"error": "connection failed"}, status=status.HTTP_400_BAD_REQUEST)


class GarminAuthView(views.APIView):
    """
    Returns the Garmin OAuth authorization URL.
    """

    permission_classes = (permissions.IsAuthenticated,)

    def get(self, request):
        url = GarminService.get_auth_url(request.user.id)
        return Response({"auth_url": url})


class GarminCallbackView(views.APIView):
    """
    Handles the Garmin OAuth callback.
    """

    permission_classes = (permissions.AllowAny,)

    def get(self, request):
        code = request.query_params.get("code")
        nonce = request.query_params.get("state")

        if not code or not nonce:
            return Response({"error": "missing code or state"}, status=status.HTTP_400_BAD_REQUEST)

        user_id = _resolve_oauth_state(nonce)
        if not user_id:
            return Response(
                {"error": "invalid or expired state"}, status=status.HTTP_400_BAD_REQUEST
            )

        from django.contrib.auth import get_user_model

        User = get_user_model()
        try:
            user = User.objects.get(pk=user_id)
            integration = GarminService.exchange_code(user, code)
            if integration:
                return Response({"status": "success", "message": "Garmin connected."})
        except User.DoesNotExist:
            pass

        return Response({"error": "connection failed"}, status=status.HTTP_400_BAD_REQUEST)


class WearableSyncView(views.APIView):
    """
    Triggers a manual sync for all active wearable integrations.
    """

    permission_classes = (permissions.IsAuthenticated,)

    def post(self, request):
        integrations = request.user.wearables.filter(is_active=True)
        results = {}
        for integration in integrations:
            if integration.service == "STRAVA":
                count = StravaService.sync_activities(integration)
                results["STRAVA"] = count
            elif integration.service == "GARMIN":
                count = GarminService.sync_activities(integration)
                results["GARMIN"] = count
        return Response({"status": "sync complete", "results": results})

    def get(self, request):
        """Returns wearable connection status for all services."""
        return Response(
            {
                "strava": StravaService.get_status(request.user),
                "garmin": GarminService.get_status(request.user),
            }
        )


class TelemetryConfigView(views.APIView):
    """
    View for getting and setting anti-cheat configuration.
    Stored in Redis for real-time dynamic updates across the cluster.
    """

    permission_classes = (permissions.IsAuthenticated,)

    def get(self, request):
        try:
            r = get_redis()
            config_raw = r.get("telemetry:config")
            if config_raw:
                try:
                    return Response(json.loads(config_raw))
                except Exception:
                    pass
        except Exception:
            pass

        # Defaults matching the Admin UI state
        return Response({"brouterCutoff": 1.5, "mlSensitivity": 0.8, "autoBan": True})

    def post(self, request):
        role = getattr(request.user, "role", None)
        if role not in ("GLOBAL_OWNER", "TENANT_ADMIN"):
            return Response(
                {"detail": "Only platform or tenant admins may change anti-cheat config."},
                status=status.HTTP_403_FORBIDDEN,
            )
        try:
            r = get_redis()
            config = request.data
            r.set("telemetry:config", json.dumps(config))
            return Response({"status": "ok", "config": config})
        except Exception:
            return Response({"status": "ok", "config": request.data})


class ActivityViewSet(viewsets.ModelViewSet):
    """
    ViewSet for managing sports activities.
    """

    serializer_class = ActivitySerializer
    permission_classes = (permissions.IsAuthenticated,)

    def get_serializer_class(self):
        if self.action in ("update", "partial_update"):
            return ActivityUpdateSerializer
        return super().get_serializer_class()

    def get_queryset(self):
        return Activity.objects.filter(user=self.request.user)

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

    @extend_schema(
        request=None,
        responses={200: serializers.Serializer},
        description=(
            "Returns a short-lived JWT with ``aud='telemetry'`` scoped to this "
            "activity. The mobile client uses it as a Bearer on POSTs to "
            "/api/telemetry/ingest. Issued only to the activity owner."
        ),
    )
    @action(detail=True, methods=["post"], url_path="telemetry-token")
    def telemetry_ingest_token(self, request, pk=None):
        """Issue a telemetry-scoped ingest token (aud='telemetry', exp=+5min).

        Required by ingest_auth.IngestJwtMiddleware when
        ``TELEMETRY_INGEST_AUDIENCE_REQUIRED`` is enabled (default OFF —
        opt-in). The Django access token cannot be reused here because its
        ``aud`` claim is absent (or != 'telemetry').
        """
        activity = self.get_object()  # ownership enforced by get_queryset()
        token, expires_at = issue_telemetry_ingest_token(
            user=request.user,
            activity=activity,
        )
        return Response(
            {
                "token": token,
                "expires_at": expires_at.isoformat().replace("+00:00", "Z"),
                "audience": "telemetry",
                "activity_id": activity.id,
            }
        )

    @extend_schema(
        request=ActivityCreateSerializer,
        responses={201: ActivitySerializer},
        description="Starts a new sports session.",
    )
    def create(self, request, *args, **kwargs):
        from events.burst import (
            burst_protection_meta,
            clear_active_session,
            get_active_session_activity_id,
            is_burst_enabled_for_event,
            queue_session_start,
            resolve_event_for_session,
            session_start_rate_limit,
            set_active_session,
        )
        from events.tasks import process_event_start_queue

        # Global always-on guard — platform-wide session-start protection that
        # applies whether or not this session belongs to an event.
        try:
            from core.load_guard import check_session_start

            gdecision = check_session_start()
            if not gdecision.allowed:
                resp = Response(
                    {
                        "detail": "Platform session-start rate limit — retry shortly.",
                        "detail_pl": "Globalny limit startu sesji — spróbuj za chwilę.",
                        "queued": False,
                        "global_protection": gdecision.as_meta(),
                    },
                    status=status.HTTP_429_TOO_MANY_REQUESTS,
                )
                resp["Retry-After"] = str(gdecision.retry_after)
                return resp
        except Exception:
            pass

        event_id_raw = request.data.get("event_id") or request.query_params.get("event_id")
        event_id = int(event_id_raw) if event_id_raw not in (None, "") else None
        event = resolve_event_for_session(request.user, event_id)

        if event and is_burst_enabled_for_event(event.id, event):
            existing_id = get_active_session_activity_id(event.id, request.user.id)
            if existing_id:
                existing = Activity.objects.filter(
                    pk=existing_id,
                    user=request.user,
                    end_time__isnull=True,
                ).first()
                if existing:
                    serializer = ActivitySerializer(existing)
                    return Response(serializer.data, status=status.HTTP_200_OK)
                clear_active_session(event.id, request.user.id)

            allowed, _, retry_after = session_start_rate_limit(event.id)
            if not allowed:
                position = queue_session_start(
                    event.id,
                    request.user.id,
                    dict(request.data),
                )
                process_event_start_queue.delay(event.id)
                resp = Response(
                    {
                        "detail": "Session start rate limit — queued for retry.",
                        "detail_pl": "Limit startu sesji — kolejka, spróbuj za chwilę.",
                        "queued": True,
                        "queue_position": position,
                        "burst_protection": burst_protection_meta(event, user=request.user),
                    },
                    status=status.HTTP_429_TOO_MANY_REQUESTS,
                )
                resp["Retry-After"] = str(retry_after)
                return resp

        response = super().create(request, *args, **kwargs)

        if (
            event
            and is_burst_enabled_for_event(event.id, event)
            and response.status_code in (200, 201)
        ):
            activity_id = response.data.get("id")
            if activity_id:
                set_active_session(event.id, request.user.id, int(activity_id))

        return response

    @action(detail=True, methods=["patch"])
    def sync_path(self, request, pk=None):
        from .route_sync import (
            linestring_from_payload,
            merge_linestrings,
            path_hash_for_coords,
        )

        activity = self.get_object()
        path_data = request.data.get("route_path")
        if not path_data:
            return Response({"error": "no path data provided"}, status=status.HTTP_400_BAD_REQUEST)

        try:
            incoming = linestring_from_payload(path_data)
        except ValueError:
            return Response(
                {"error": "Invalid route path."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        client_hash = request.data.get("path_hash")
        if client_hash:
            try:
                from core.redis_cluster import get_redis

                dedupe_key = f"activity:sync_path_hash:{activity.id}:{client_hash}"
                if not get_redis().set(dedupe_key, "1", nx=True, ex=7 * 24 * 3600):
                    return Response(
                        {"status": "path unchanged", "deduped": True},
                        status=status.HTTP_200_OK,
                    )
            except Exception:
                pass

        with transaction.atomic():
            # Finalization locks the same row, so end_time is decisive here.
            activity = get_object_or_404(
                self.get_queryset().select_for_update(),
                pk=activity.pk,
            )
            if activity.end_time:
                # A finished ride keeps the route finalization stored. Success,
                # not an error: the client must not keep retrying.
                return Response({"status": "path unchanged"}, status=status.HTTP_200_OK)

            merged = merge_linestrings(activity.route_path, incoming)
            server_hash = path_hash_for_coords(list(merged.coords))
            if activity.route_path and server_hash == path_hash_for_coords(
                list(activity.route_path.coords)
            ):
                return Response(
                    {"status": "path unchanged", "deduped": True},
                    status=status.HTTP_200_OK,
                )

            activity.route_path = merged
            activity.save(update_fields=["route_path"])
        return Response(
            {"status": "path updated", "coords": merged.num_coords},
            status=status.HTTP_200_OK,
        )

    @action(detail=True, methods=["get"])
    def share_data(self, request, pk=None):
        activity = self.get_object()
        data = SocialSharingService.generate_activity_card_data(activity)
        return Response(data)


class ActivityDetailView(generics.RetrieveAPIView):
    """
    Detailed view of a single activity with user info and route coordinates.
    Platform owner: any activity; organisation roles: their organisation; others: own.
    """

    queryset = Activity.objects.select_related("user").all()
    serializer_class = ActivityDetailSerializer
    permission_classes = (permissions.IsAuthenticated,)

    def get_serializer_class(self):
        role = getattr(self.request.user, "role", None)
        if role in ("GLOBAL_OWNER", "TENANT_ADMIN", "TENANT_MODERATOR"):
            return ActivityDetailSerializer
        return RiderActivityDetailSerializer

    def get_queryset(self):
        from .pilot_activity_access import scoped_activity_queryset

        return scoped_activity_queryset(self.request.user)


class ActivityGpxExportView(ActivityDetailView):
    """
    On-demand GPX download (P2 F1, #517). Same RBAC scope as ActivityDetailView.

    For the owner of the ride points carry their recorded time while the server still has
    it; everybody else gets the bare route. ``?timed=1`` asks for nothing less than times:
    the client gets a reason code instead of a bare route, which training services do not
    accept as a ride.
    """

    @staticmethod
    def _is_owner(request, activity):
        """The rider's own session, not an administrator acting on the rider's account."""
        impersonated = hasattr(request.auth, "get") and request.auth.get("impersonated", False)
        return activity.user_id == request.user.pk and not impersonated

    @staticmethod
    def _refused(code, detail, status_code):
        return Response({"code": code, "detail": detail}, status=status_code)

    def get(self, request, *args, **kwargs):
        from django.http import HttpResponse

        from .gpx_export import (
            GPX_TYPES,
            linestring_to_gpx,
            public_route,
            timed_segments_to_gpx,
            timed_track,
        )

        activity = self.get_object()
        timed_only = request.query_params.get("timed") == "1"
        owner = self._is_owner(request, activity)
        if timed_only and not owner:
            return self._refused(
                "times_only_for_owner",
                "Only the rider can get the times of the points.",
                status.HTTP_403_FORBIDDEN,
            )
        if timed_only and not activity.end_time:
            return self._refused(
                "ride_not_finished", "The ride is not finished yet.", status.HTTP_409_CONFLICT
            )
        if not activity.route_path or activity.route_path.num_coords < 2:
            return self._refused(
                "no_route", "Activity has no exportable route.", status.HTTP_404_NOT_FOUND
            )

        segments = None
        if owner and activity.end_time:
            try:
                segments = timed_track(activity)
            except DatabaseError as exc:
                logger.warning(
                    "gpx.points_unavailable activity_id=%s error_type=%s",
                    activity.pk,
                    type(exc).__name__,
                )
                if timed_only:
                    return self._refused(
                        "point_times_unavailable",
                        "Point times cannot be read now.",
                        status.HTTP_503_SERVICE_UNAVAILABLE,
                    )

        if segments is None and timed_only:
            return self._refused(
                "point_times_gone", "Point times are no longer stored.", status.HTTP_410_GONE
            )
        route = public_route(activity) if segments is None else None
        if (
            segments == [] or route == []
        ):  # all of it is private today: the stored route must not stand in
            return self._refused(
                "no_route", "Activity has no exportable route.", status.HTTP_404_NOT_FOUND
            )

        gpx_type = GPX_TYPES.get(activity.type, "other")
        day = activity.start_time.astimezone(UTC).strftime("%Y-%m-%d")
        if segments:
            body = timed_segments_to_gpx(
                segments, track_name=f"4VELO {day}", activity_type=gpx_type
            )
        else:
            body = linestring_to_gpx(
                activity.route_path,
                track_name=f"4VELO {day}",
                activity_type=gpx_type,
                segments=route,
            )

        response = HttpResponse(body, content_type="application/gpx+xml")
        response["Content-Disposition"] = f'attachment; filename="4velo-{day}.gpx"'
        response["Cache-Control"] = "private, no-store"
        return response


class PrivacyZoneViewSet(viewsets.ModelViewSet):
    """
    ViewSet for managing user privacy zones.
    """

    serializer_class = PrivacyZoneSerializer
    permission_classes = (permissions.IsAuthenticated,)

    def get_queryset(self):
        return PrivacyZone.objects.filter(user=self.request.user)

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)


class VoucherRedeemView(generics.UpdateAPIView):
    """
    Redeem a voucher using its code.
    """

    permission_classes = (permissions.IsAuthenticated,)

    def patch(self, request, code):
        try:
            voucher = Voucher.objects.get(code=code, is_redeemed=False)
            voucher.is_redeemed = True
            voucher.redeemed_by = request.user
            voucher.save()
            return Response(
                {
                    "status": "voucher redeemed",
                    "value": voucher.discount_value,
                    "poi": voucher.poi.name,
                }
            )
        except Voucher.DoesNotExist:
            return Response(
                {"error": "invalid or already redeemed voucher"}, status=status.HTTP_400_BAD_REQUEST
            )


class TelemetryLiveView(generics.GenericAPIView):
    """
    Proxy view for fetching live telemetry from Traccar.
    Authorized for Admin and Moderator roles.
    """

    permission_classes = (LiveMapAccess,)

    def get(self, request):
        import logging

        from activities.sim_integration_mode import sim_prod_local_writes
        from activities.sim_lab_proxy import sim_lab_proxy_enabled, try_forward_sim_lab_activities

        log = logging.getLogger(__name__)
        try:
            proxy_enabled = sim_lab_proxy_enabled()
            proxied = try_forward_sim_lab_activities(
                request,
                "telemetry/live/",
                allow_local_fallback=True,
                timeout=4,
            )
            if proxied is not None:
                return proxied

            # Proxy on + prod-local sim: data lives on this Redis — do not return empty fallback.
            if proxy_enabled and not sim_prod_local_writes():
                qp = request.query_params
                agg_hint = "/api/activities/telemetry/live/aggregate/"
                if qp:
                    agg_hint += "?" + qp.urlencode()
                body = {
                    "positions": [],
                    "meta": {
                        "positions_returned": 0,
                        "viewport_returned": 0,
                        "degraded": True,
                        "sim_lab_proxy_fallback": True,
                        "render_mode": "aggregate",
                        "aggregate_url": agg_hint,
                        "hint": "sim_lab_unreachable_use_aggregate",
                    },
                }
            else:
                from activities.live_map_api import (
                    build_live_map_payload,
                    parse_live_map_query_params,
                )

                from . import simulator_state as sim

                try:
                    sim.maybe_advance_live_simulation_from_poll()
                    req = parse_live_map_query_params(request.query_params, user=request.user)
                    body = build_live_map_payload(req)
                except Exception:
                    log.exception("telemetry/live local build failed")
                    body = {
                        "positions": [],
                        "meta": {
                            "positions_returned": 0,
                            "viewport_returned": 0,
                            "degraded": True,
                            "error": "Live telemetry is temporarily unavailable.",
                        },
                    }

            from activities.telemetry_shard import live_map_read_policy

            read_policy = live_map_read_policy()
            from activities.live_map_api import live_map_etag

            etag = live_map_etag(body)
            inm = (request.META.get("HTTP_IF_NONE_MATCH") or "").strip()
            if inm and inm == etag:
                resp = Response(status=304)
                resp["ETag"] = etag
                resp["Cache-Control"] = "private, max-age=1"
                return resp
            resp = Response(body)
            resp["ETag"] = etag
            max_age = 1
            if read_policy.ingest_engaged and read_policy.cache_ttl_seconds > 0:
                max_age = read_policy.cache_ttl_seconds
            resp["Cache-Control"] = f"private, max-age={max_age}"
            return resp
        except Exception:
            log.exception("telemetry/live failed")
            return Response(
                {
                    "positions": [],
                    "meta": {
                        "positions_returned": 0,
                        "viewport_returned": 0,
                        "degraded": True,
                        "error": "Live telemetry is temporarily unavailable.",
                    },
                },
                status=status.HTTP_200_OK,
            )


class TelemetryLiveReplayView(generics.GenericAPIView):
    """Server replay from Timescale warm path (30d retention)."""

    permission_classes = (LiveMapAccess,)

    def get(self, request):
        from activities.live_map_replay import build_replay_payload, parse_replay_query_params

        req = parse_replay_query_params(request.query_params, user=request.user)
        if req is None:
            return Response(
                {
                    "detail": "Invalid replay window. Require from, to (ISO), optional step=5s|30s|60s, bbox."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        body = build_replay_payload(req)
        return Response(body)


class TelemetryLiveReplayCompareView(generics.GenericAPIView):
    """Replay + compare vs baseline window (default 24h offset)."""

    permission_classes = (LiveMapAccess,)

    def get(self, request):
        from activities.live_map_replay import build_compare_payload, parse_replay_query_params

        req = parse_replay_query_params(request.query_params, user=request.user)
        if req is None:
            return Response(
                {
                    "detail": "Invalid replay window. Require from, to (ISO), optional compare_offset=24h."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        body = build_compare_payload(req)
        return Response(body)


class TelemetryLiveAggregateView(generics.GenericAPIView):
    """H3 / hexbin aggregate for high-density live map viewports."""

    permission_classes = (LiveMapAccess,)

    def get(self, request):
        from activities.sim_integration_mode import sim_prod_local_writes
        from activities.sim_lab_proxy import sim_lab_proxy_enabled, try_forward_sim_lab_activities

        proxy_enabled = sim_lab_proxy_enabled()
        proxied = try_forward_sim_lab_activities(
            request,
            "telemetry/live/aggregate/",
            timeout=4,
            allow_local_fallback=True,
        )
        if proxied is not None:
            return proxied

        if proxy_enabled and not sim_prod_local_writes():
            from activities.live_map_aggregate import build_aggregate_degraded_fallback

            return Response(build_aggregate_degraded_fallback())

        from activities.live_map_aggregate import (
            build_aggregate_payload,
            parse_aggregate_query_params,
        )

        req = parse_aggregate_query_params(request.query_params, user=request.user)
        if req is None:
            return Response(
                {"detail": "Require bbox=west,south,east,north and optional mode=h3|hexbin."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(build_aggregate_payload(req))


class TelemetryLiveAuditView(generics.GenericAPIView):
    """Fire-and-forget live map view audit (rate limited 1/30s per session+bbox)."""

    permission_classes = (LiveMapAccess,)

    def post(self, request):
        from activities.sim_lab_proxy import try_forward_sim_lab_activities

        proxied = try_forward_sim_lab_activities(
            request,
            "telemetry/live/audit/",
            timeout=30,
            allow_local_fallback=True,
        )
        if proxied is not None:
            return proxied

        from activities.live_map_audit import record_live_map_view

        result = record_live_map_view(
            request, request.data if isinstance(request.data, dict) else {}
        )
        return Response(result, status=status.HTTP_202_ACCEPTED)


class _IsWebhookAdmin(permissions.BasePermission):
    """Local permission: only ``GLOBAL_OWNER`` or a ``TENANT_ADMIN`` with a
    non-empty ``tenant_id`` may manage tenant webhooks. Every other role —
    including ``ATHLETE``, ``SPONSOR`` and ``TENANT_MODERATOR`` — is denied,
    and a ``TENANT_ADMIN`` without a tenant is also denied.
    """

    message = "Tenant webhook administration requires GLOBAL_OWNER or a tenant-bound TENANT_ADMIN."

    def has_permission(self, request, view):
        user = getattr(request, "user", None)
        if user is None or not getattr(user, "is_authenticated", False):
            return False
        role = getattr(user, "role", None)
        if role == "GLOBAL_OWNER":
            return True
        if role == "TENANT_ADMIN" and getattr(user, "tenant_id", None):
            return True
        return False


class LiveMapWebhookListCreateView(generics.ListCreateAPIView):
    """List/create Live Map alert webhooks for tenant."""

    permission_classes = (_IsWebhookAdmin,)
    serializer_class = None

    def get_serializer_class(self):
        from activities.serializers_webhooks import LiveMapAlertWebhookSerializer

        return LiveMapAlertWebhookSerializer

    def get_queryset(self):
        from activities.models_webhooks import LiveMapAlertWebhook

        user = self.request.user
        qs = LiveMapAlertWebhook.objects.select_related("tenant")
        if getattr(user, "role", "") == "GLOBAL_OWNER":
            tenant_id = self.request.query_params.get("tenant_id")
            if tenant_id:
                qs = qs.filter(tenant_id=tenant_id)
            return qs
        if user.tenant_id:
            return qs.filter(tenant_id=user.tenant_id)
        return LiveMapAlertWebhook.objects.none()

    def perform_create(self, serializer):
        user = self.request.user

        if getattr(user, "role", "") == "GLOBAL_OWNER":
            # The serializer already resolved the FK; trust validated_data.
            tenant = serializer.validated_data.get("tenant")
            if tenant is None:
                raise serializers.ValidationError(
                    {"tenant": ["tenant is required for GLOBAL_OWNER create."]}
                )
            serializer.save()
            return

        # TENANT_ADMIN: tenant is always the caller's tenant. Explicit
        # cross-tenant attempts are rejected with a controlled 400.
        requested = serializer.validated_data.get("tenant")
        if requested is None:
            serializer.save(tenant_id=user.tenant_id)
            return
        if requested.id != user.tenant_id:
            raise serializers.ValidationError(
                {"tenant": ["tenant must match the authenticated tenant."]}
            )
        serializer.save(tenant_id=user.tenant_id)


class LiveMapWebhookDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = (_IsWebhookAdmin,)
    serializer_class = None

    def get_serializer_class(self):
        from activities.serializers_webhooks import LiveMapAlertWebhookSerializer

        return LiveMapAlertWebhookSerializer

    def get_queryset(self):
        from activities.models_webhooks import LiveMapAlertWebhook

        user = self.request.user
        qs = LiveMapAlertWebhook.objects.all()
        if getattr(user, "role", "") == "GLOBAL_OWNER":
            return qs
        if user.tenant_id:
            return qs.filter(tenant_id=user.tenant_id)
        return LiveMapAlertWebhook.objects.none()

    def perform_update(self, serializer):
        user = self.request.user
        instance = serializer.instance

        if getattr(user, "role", "") != "GLOBAL_OWNER":
            # Tenant-scoped admins cannot re-assign webhooks across tenants.
            # The serializer has already resolved any provided tenant FK into
            # a Tenant instance in validated_data.
            requested = serializer.validated_data.get("tenant")
            if requested is not None and requested.id != user.tenant_id:
                raise serializers.ValidationError(
                    {"tenant": ["tenant cannot be changed for tenant-scoped admins."]}
                )
            # Pin the row to the caller's tenant (defence in depth against
            # out-of-band edits and missing tenant field).
            serializer.save(tenant_id=user.tenant_id)
            return

        # GLOBAL_OWNER may reassign to another existing tenant or leave it
        # untouched by omitting the field. validated_data already contains the
        # resolved Tenant instance (or is absent).
        requested = serializer.validated_data.get("tenant")
        if requested is None:
            serializer.save()
            return
        serializer.save(tenant_id=requested.id)


class LiveMapWebhookTestView(generics.GenericAPIView):
    """Send test_ping to configured webhook URL."""

    permission_classes = (_IsWebhookAdmin,)

    def post(self, request, pk):
        import uuid

        from django.utils import timezone

        from activities.models_webhooks import LiveMapAlertWebhook, append_delivery_log
        from activities.tasks import deliver_live_map_webhook

        user = request.user
        qs = LiveMapAlertWebhook.objects.filter(pk=pk, enabled=True)
        if getattr(user, "role", "") != "GLOBAL_OWNER":
            if not user.tenant_id:
                return Response(
                    {"detail": "Forbidden."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            qs = qs.filter(tenant_id=user.tenant_id)
        wh = qs.first()
        if not wh:
            return Response({"detail": "Webhook not found."}, status=status.HTTP_404_NOT_FOUND)

        event_id = str(uuid.uuid4())
        payload = {
            "event": "test_ping",
            "event_id": event_id,
            "tenant_id": str(wh.tenant_id),
            "timestamp": time.time(),
            "meta": {"message": "Live Map webhook test"},
        }
        append_delivery_log(
            wh.id,
            {
                "event_id": event_id,
                "event": "test_ping",
                "status": "queued",
                "at": timezone.now().isoformat(),
            },
        )
        deliver_live_map_webhook.delay(wh.id, event_id, payload)
        return Response({"status": "queued", "event_id": event_id}, status=status.HTTP_202_ACCEPTED)


class EventStreamRenderer(BaseRenderer):
    """Allow DRF content negotiation for Accept: text/event-stream (SSE)."""

    media_type = "text/event-stream"
    format = "event-stream"
    charset = None

    def render(self, data, accepted_media_type=None, renderer_context=None):
        if data is None:
            return b""
        if isinstance(data, (bytes, bytearray)):
            return bytes(data)
        if isinstance(data, str):
            return data.encode()
        return json.dumps(data).encode()


class TelemetryLiveStreamView(views.APIView):
    """
    SSE stream of live map snapshots (200–500 ms cadence at street zoom).
    Same auth and query params as TelemetryLiveView; not available for detail=summary.

    The account is read again every ACCESS_RECHECK_SECONDS: the stream follows its
    current scope and ends once it has no live map access.
    """

    ACCESS_RECHECK_SECONDS = 5

    permission_classes = (LiveMapAccess,)
    renderer_classes = (EventStreamRenderer,)

    def get(self, request):
        from django.contrib.auth import get_user_model
        from django.http import StreamingHttpResponse

        from activities.live_map_api import (
            build_live_map_payload,
            parse_live_map_query_params,
            stream_interval_ms,
        )
        from activities.telemetry_shard import live_map_read_policy

        from . import simulator_state as sim

        def scoped_request(user):
            return parse_live_map_query_params(
                request.query_params, user=user, default_skip_cache=True
            )

        req = scoped_request(request.user)
        if req.detail == "summary":
            return Response(
                {"detail": "Live stream unavailable at country summary zoom."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        read_policy = live_map_read_policy()
        interval_s = (
            stream_interval_ms(
                req.zoom_param,
                read_policy.ingest_engaged,
                read_policy.poll_interval_multiplier if read_policy.ingest_engaged else 1.0,
            )
            / 1000.0
        )

        def event_stream():
            current = req
            checked_at = time.monotonic()
            try:
                while True:
                    if time.monotonic() - checked_at >= self.ACCESS_RECHECK_SECONDS:
                        user = (
                            get_user_model()
                            .objects.filter(pk=request.user.pk, is_active=True)
                            .first()
                        )
                        if user is None or not has_live_map_access(user):
                            return
                        current = scoped_request(user)
                        checked_at = time.monotonic()
                    sim.maybe_advance_live_simulation_from_poll()
                    payload = build_live_map_payload(current)
                    payload["meta"]["transport"] = "sse"
                    yield f"data: {json.dumps(payload, separators=(',', ':'))}\n\n"
                    time.sleep(interval_s)
            except GeneratorExit:
                pass

        resp = StreamingHttpResponse(event_stream(), content_type="text/event-stream")
        resp["Cache-Control"] = "no-cache, no-store"
        resp["X-Accel-Buffering"] = "no"
        return resp


class AnomalyListView(generics.GenericAPIView):
    """
    View for fetching recent anti-cheat anomalies.
    GLOBAL_OWNER reads the platform, organisation operators their own organisation.
    """

    permission_classes = (OperatorAccess,)

    def get(self, request):
        from .services import AntiCheatEngine

        tenant_id = None if request.user.role == "GLOBAL_OWNER" else request.user.tenant_id
        anomalies = AntiCheatEngine.get_recent_anomalies(tenant_id=tenant_id, limit=50)
        return Response(anomalies)


class LeaderboardView(generics.GenericAPIView):
    """
    Returns ranking of users based on total distance or points.
    Can be filtered by tenant (city).
    """

    permission_classes = (permissions.IsAuthenticated,)

    def get(self, request):

        from django.contrib.auth import get_user_model
        from django.db.models import Q, Sum

        User = get_user_model()

        scope = self.request.query_params.get("scope", "CITY")

        qs = User.objects.filter(role="ATHLETE")
        if scope == "CITY" and self.request.user.tenant_id:
            qs = qs.filter(tenant_id=self.request.user.tenant_id)

        ranking = qs.annotate(
            total_distance=Sum(
                "activity__distance",
                filter=Q(activity__is_verified=True),
            )
        ).order_by("-total_distance")[:100]

        result = []
        for i, u in enumerate(ranking):
            result.append(
                {
                    "rank": i + 1,
                    "username": u.username,
                    "points": int((u.total_distance or 0) / 10),  # 1 XP per 10m
                    "is_me": u.id == self.request.user.id,
                }
            )

        return Response(result)


class POIViewSet(viewsets.ModelViewSet):
    """
    ViewSet for retrieving and managing sponsor POIs.
    """

    queryset = POI.objects.all()
    serializer_class = POISerializer
    permission_classes = (permissions.IsAuthenticated,)

    def get_queryset(self):
        requesting_user = self.request.user
        qs = self.queryset.select_related("sponsor")
        if requesting_user.role == "SPONSOR":
            from django.core.exceptions import ObjectDoesNotExist

            try:
                sponsor = requesting_user.sponsor_profile
            except ObjectDoesNotExist:
                return qs.none()
            return qs.filter(sponsor=sponsor)
        if requesting_user.role != "GLOBAL_OWNER" and requesting_user.tenant_id:
            return qs.filter(tenant_id=requesting_user.tenant_id)
        return qs

    def get_permissions(self):
        # Restrict write operations to GLOBAL_OWNER, TENANT_ADMIN, and SPONSOR
        if self.action in ["create", "update", "partial_update", "destroy"]:

            class IsPOIAdminOrSponsor(permissions.BasePermission):
                def has_permission(self, request, view):
                    role = getattr(request.user, "role", None)
                    return request.user.is_authenticated and role in (
                        "GLOBAL_OWNER",
                        "TENANT_ADMIN",
                        "SPONSOR",
                    )

            return [IsPOIAdminOrSponsor()]
        return super().get_permissions()

    def perform_create(self, serializer):
        requesting_user = self.request.user
        extra: dict = {}
        if requesting_user.role == "SPONSOR":
            try:
                extra["sponsor"] = requesting_user.sponsor_profile
            except Exception:
                pass
        if requesting_user.role != "GLOBAL_OWNER":
            serializer.save(tenant_id=requesting_user.tenant_id, **extra)
        else:
            tenant_id = self.request.data.get("tenant_id")
            serializer.save(tenant_id=tenant_id, **extra)

    def perform_update(self, serializer):
        # Check tenant isolation
        requesting_user = self.request.user
        instance = self.get_object()
        if requesting_user.role != "GLOBAL_OWNER":
            if instance.tenant_id != requesting_user.tenant_id:
                from rest_framework.exceptions import PermissionDenied

                raise PermissionDenied("You cannot update POIs outside of your tenant.")
            serializer.save(tenant_id=requesting_user.tenant_id)
        else:
            tenant_id = self.request.data.get("tenant_id", instance.tenant_id)
            serializer.save(tenant_id=tenant_id)

    def perform_destroy(self, instance):
        requesting_user = self.request.user
        if (
            requesting_user.role != "GLOBAL_OWNER"
            and instance.tenant_id != requesting_user.tenant_id
        ):
            from rest_framework.exceptions import PermissionDenied

            raise PermissionDenied("You cannot delete POIs outside of your tenant.")
        instance.delete()


class AIInsightsView(generics.GenericAPIView):
    """
    Auto-generated AI insights from analytics data.
    Returns health metrics, pending reviews, and anomaly counts: platform-wide for
    GLOBAL_OWNER, own organisation for organisation operators.
    """

    permission_classes = (OperatorAccess,)

    def get(self, request):
        return Response(generate_insights(request.user))


def generate_insights(request_user=None):
    from django.db.models import Count, Q

    from activities.admin_stats import _scoped_tenant_id, get_cached_dashboard_stats

    from .models import Activity

    cached = get_cached_dashboard_stats(request_user) if request_user is not None else None
    if cached:
        total = cached.get("total_activities", 0)
        verified = cached.get("verified_total", 0)
        anomalies = cached.get("low_score_total", 0)
        pct = round(verified / max(total, 1) * 100, 1)
    else:
        scoped_tid = _scoped_tenant_id(request_user) if request_user is not None else None
        qs = Activity.objects.all()
        if scoped_tid:
            qs = qs.filter(tenant_id=scoped_tid)
        totals = qs.aggregate(
            total=Count("id"),
            verified=Count("id", filter=Q(is_verified=True)),
            low_score=Count("id", filter=Q(verification_score__lt=0.3)),
        )
        total = totals["total"] or 0
        verified = totals["verified"] or 0
        anomalies = totals["low_score"] or 0
        pct = round(verified / max(total, 1) * 100, 1)

    return [
        {
            "type": "positive",
            "title": "Platform Health",
            "desc": f"{pct}% verified ({verified}/{total})",
            "color": "green",
        },
        {
            "type": "warning",
            "title": "Pending Review",
            "desc": f"{anomalies} low-score activities need attention",
            "color": "orange",
        },
        {
            "type": "positive",
            "title": "Activity Count",
            "desc": f"{total} total activities recorded",
            "color": "indigo",
        },
    ]


def _telemetry_jwt_secret() -> str | None:
    """Reuse the same key as the ingest middleware (PR #43 fallback chain)."""
    import os

    secret = os.getenv("TELEMETRY_INGEST_JWT_SECRET") or os.getenv("SECRET_KEY")
    return secret.strip() if secret else None


def issue_telemetry_ingest_token(*, user, activity) -> tuple[str, datetime]:
    """Return (jwt, expires_at) for ingest to telemetry.

    The token is signed with the same shared secret as
    ``IngestJwtMiddleware`` so the middleware can verify it without
    additional configuration. ``aud`` is set to ``telemetry`` so a Django
    access token cannot be replayed against the telemetry service even if
    the middleware defaults stay in place.
    """
    import jwt as pyjwt

    secret = _telemetry_jwt_secret()
    if not secret:
        raise RuntimeError("TELEMETRY_INGEST_JWT_SECRET (or SECRET_KEY) is not configured.")

    tenant_id = getattr(user, "tenant_id", None)
    expires_at = datetime.now(UTC) + timedelta(minutes=5)
    claims = {
        "sub": str(user.id),
        "aud": "telemetry",
        "tenant_id": str(tenant_id) if tenant_id is not None else None,
        "activity_id": activity.id,
        "role": getattr(user, "role", None),
        "exp": expires_at,
        "iat": datetime.now(UTC),
        "iss": "4velo-backend",
    }
    token = pyjwt.encode(claims, secret, algorithm="HS256")
    return token, expires_at
