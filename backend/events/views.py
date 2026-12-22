"""
Events API — SPORT Platform
============================
REST endpoints for the Events Engine (Constitution §21).
Includes OGC API — Moving Features compatible output (Constitution §24.4).
"""

import logging

from django.db.models import Q
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .burst import burst_protection_meta, join_event
from .models import Achievement, Event, Participation
from .serializers import (
    AchievementSerializer,
    EventSerializer,
    ParticipationSerializer,
)
from .services import (
    EventNormalizationService,
    event_position,
    event_ranking,
    is_participant,
)

logger = logging.getLogger(__name__)


def visible_events_for(user):
    """Events the user may see; details, joining and every leaderboard use the same scope.

    ``tenant_id`` null is a general event, open to everybody signed in.
    """
    events = Event.objects.order_by("-start_date")
    if not user.is_authenticated:
        return events.none()
    if user.role == "GLOBAL_OWNER":
        return events

    open_to_riders = Q(status__in=["PUBLISHED", "ACTIVE", "COMPLETED"])
    general = Q(tenant_id__isnull=True) & open_to_riders
    if not user.tenant_id:
        return events.filter(general)

    own = Q(tenant_id=user.tenant_id)
    if user.role == "TENANT_ADMIN":
        as_opponent = Q(opponent_tenant_id=user.tenant_id) & open_to_riders
        return events.filter(own | general | as_opponent)
    if user.role == "TENANT_MODERATOR":
        return events.filter(own)
    return events.filter((own & open_to_riders) | general)


def require_participant(user, event_id) -> None:
    """403 for someone who may see the event and has not joined it."""
    if not is_participant(user, event_id):
        raise PermissionDenied("Join the event to see its ranking.")


def _manages(user, event) -> bool:
    """General events belong to the platform owner, the others to their tenant."""
    if user.role == "GLOBAL_OWNER":
        return True
    # Event.tenant_id is text, User.tenant_id is a UUID.
    return bool(user.tenant_id) and str(event.tenant_id) == str(user.tenant_id)


class EventViewSet(viewsets.ModelViewSet):
    """
    ViewSet for reading and managing Event data.
    """

    serializer_class = EventSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return visible_events_for(self.request.user)

    def get_permissions(self):
        if self.action == "partial_update":
            from users.permissions import IsAdminOrModerator

            return [IsAdminOrModerator()]
        if self.action in ["create", "update", "destroy"]:
            from users.permissions import IsTenantAdmin

            return [IsTenantAdmin()]
        return super().get_permissions()

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        if self.action == "list":
            ctx["burst_lightweight"] = True
        return ctx

    def perform_create(self, serializer):
        user = self.request.user
        if user.role != "GLOBAL_OWNER":
            if not user.tenant_id:
                raise PermissionDenied("Only the platform owner creates general events.")
            serializer.save(tenant_id=user.tenant_id, created_by=user)
        else:
            serializer.save(created_by=user)

    def perform_update(self, serializer):
        user = self.request.user
        instance = self.get_object()
        if user.role != "GLOBAL_OWNER":
            if not _manages(user, instance):
                raise PermissionDenied("You cannot update events outside of your tenant.")
            if user.role == "TENANT_MODERATOR" and instance.status != "DRAFT":
                raise PermissionDenied("Moderators may only publish draft events.")
            serializer.save(tenant_id=user.tenant_id)
        else:
            serializer.save()

    def perform_destroy(self, instance):
        if not _manages(self.request.user, instance):
            raise PermissionDenied("You cannot delete events outside of your tenant.")
        instance.delete()

    @extend_schema(
        summary="Join event",
        description=(
            "Register the authenticated user for an event. Idempotent: already joined returns 200. "
            "Large or high-load events may return 429 with Retry-After when burst protection is active."
        ),
        responses={
            200: ParticipationSerializer,
            201: ParticipationSerializer,
            429: {"description": "Join rate limit exceeded"},
        },
    )
    @action(detail=True, methods=["post"], url_path="join")
    def join(self, request, pk=None):
        """Join or re-confirm participation in an event."""
        event = self.get_object()
        if event.status not in ("PUBLISHED", "ACTIVE"):
            return Response(
                {"detail": "Event is not open for participation."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        participation, created, err = join_event(request.user, event)
        if err:
            resp = Response(
                {
                    "detail": err["detail"],
                    "detail_pl": err.get("detail_pl"),
                    "burst_protection": burst_protection_meta(event, user=request.user),
                },
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )
            resp["Retry-After"] = str(err["retry_after"])
            return resp

        serializer = ParticipationSerializer(participation)
        data = serializer.data
        data["burst_protection"] = burst_protection_meta(event, user=request.user)
        return Response(data, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)

    @extend_schema(
        summary="Leave event",
        description=(
            "Removes the authenticated user's own participation and its result. Idempotent. "
            "Joining again starts from zero."
        ),
        request=None,
        responses={204: None},
    )
    @action(detail=True, methods=["post"], url_path="leave")
    def leave(self, request, pk=None):
        """Leave an event; also one that is over or no longer visible to the user."""
        removed = 0
        if str(pk).isdecimal():
            removed, _ = Participation.objects.filter(event_id=pk, user=request.user).delete()
        if not removed:
            self.get_object()  # 404 for an event the user neither takes part in nor sees
        return Response(status=status.HTTP_204_NO_CONTENT)

    @extend_schema(
        summary="Get event leaderboard",
        description="Returns the top-N participants ranked by normalized score.",
        parameters=[
            OpenApiParameter("top_n", int, description="Number of top results (default 20)")
        ],
    )
    @action(detail=True, methods=["get"], url_path="leaderboard")
    def leaderboard(self, request, pk=None):
        """Returns top participants for an event sorted by score."""
        event = self.get_object()
        require_participant(request.user, event.id)
        top_n = int(request.query_params.get("top_n", 20))

        participations = (
            Participation.objects.filter(event=event)
            .select_related("user")
            .order_by("-score", "joined_at", "pk")[:top_n]
        )

        data = [
            {
                "rank": idx + 1,
                "user_id": p.user_id,
                "username": p.user.username,
                "total_km": round(p.total_km, 2),
                "score": round(p.score, 4),
                "activity_count": p.activity_count,
            }
            for idx, p in enumerate(participations)
        ]
        return Response(data)

    @extend_schema(
        summary="INTER_TENANT normalized standing",
        description=(
            "Returns normalized scores for both tenants in an INTER_TENANT event. "
            "Score = (Total KM × Complexity Factor) / Active Participants. "
            "Constitution §21.2."
        ),
    )
    @action(detail=True, methods=["get"], url_path="tenant-standing")
    def tenant_standing(self, request, pk=None):
        """Normalized city vs city / company vs company score."""
        event = self.get_object()
        require_participant(request.user, event.id)
        if event.event_type != "INTER_TENANT":
            return Response(
                {"detail": "Only available for INTER_TENANT events."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        score_a = EventNormalizationService.get_tenant_score(event, event.tenant_id)
        score_b = EventNormalizationService.get_tenant_score(event, event.opponent_tenant_id)

        return Response(
            {
                "event_id": event.id,
                "tenant_a": {"id": event.tenant_id, "score": round(score_a, 4)},
                "tenant_b": {"id": event.opponent_tenant_id, "score": round(score_b, 4)},
                "leader": event.tenant_id if score_a >= score_b else event.opponent_tenant_id,
            }
        )

    @extend_schema(
        summary="OGC API — Moving Features: event boundary",
        description=(
            "Returns the event's geofence boundary in OGC-compatible GeoJSON format. "
            "Constitution §24.4: OGC API — Moving Features interoperability."
        ),
    )
    @action(detail=True, methods=["get"], url_path="ogc/boundary")
    def ogc_boundary(self, request, pk=None):
        """
        OGC API — Moving Features compatible boundary endpoint.
        Returns the event boundary polygon as a standard GeoJSON Feature.
        """
        event = self.get_object()
        if not event.boundary:
            return Response(
                {"detail": "This event has no defined boundary."},
                status=status.HTTP_404_NOT_FOUND,
            )

        return Response(
            {
                "type": "Feature",
                "id": f"event-boundary-{event.id}",
                "properties": {
                    "event_id": event.id,
                    "title": event.title,
                    "event_type": event.event_type,
                    "status": event.status,
                    "start_date": event.start_date.isoformat(),
                    "end_date": event.end_date.isoformat(),
                },
                "geometry": {
                    "type": "Polygon",
                    "coordinates": list(event.boundary.coords),
                },
            }
        )


class AchievementViewSet(viewsets.ReadOnlyModelViewSet):
    """
    ViewSet for reading a user's earned Achievements.
    """

    serializer_class = AchievementSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        """Returns only the authenticated user's achievements."""
        return (
            Achievement.objects.filter(user=self.request.user)
            .select_related("event")
            .order_by("-awarded_at")
        )


class CityHubSummaryView(APIView):
    """
    Aggregate endpoint for mobile CityHub.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request):
        from django.contrib.auth import get_user_model
        from django.db.models import Sum
        from django.utils import timezone

        from activities.leaderboards import LeaderboardService
        from activities.models import POI, Activity
        from activities.ride_sources import shareable_q
        from users.models import Tenant

        user = request.user
        tenant_id = str(getattr(user, "tenant_id", "") or "")
        if not tenant_id:
            return Response(
                {
                    "active_event": None,
                    "city_of_week": None,
                    "city_wars": None,
                    "participating": False,
                    "leaderboard": [],
                    "my_rank": None,
                    "quests": [],
                }
            )

        now = timezone.now()
        # The same scope as details and joining, so the hub shows nothing that answers 404.
        active_event = (
            visible_events_for(user)
            .filter(
                status="ACTIVE",
                start_date__lte=now,
                end_date__gte=now,
            )
            .filter(Q(tenant_id=tenant_id) | Q(opponent_tenant_id=tenant_id))
            .order_by("end_date")
            .first()
        )
        active_event_payload = (
            EventSerializer(active_event, context={"request": request}).data
            if active_event
            else None
        )

        joined = bool(active_event) and is_participant(user, active_event.id)

        city_wars_payload = None
        if joined and active_event.event_type == "INTER_TENANT":
            score_a = EventNormalizationService.get_tenant_score(
                active_event, active_event.tenant_id
            )
            score_b = EventNormalizationService.get_tenant_score(
                active_event, active_event.opponent_tenant_id
            )
            tenant_a_name = (
                Tenant.objects.filter(id=active_event.tenant_id)
                .values_list("name", flat=True)
                .first()
                or active_event.tenant_id
            )
            tenant_b_name = (
                Tenant.objects.filter(id=active_event.opponent_tenant_id)
                .values_list("name", flat=True)
                .first()
                or active_event.opponent_tenant_id
            )
            city_wars_payload = {
                "event_id": active_event.id,
                "tenant_a": {
                    "id": active_event.tenant_id,
                    "name": tenant_a_name,
                    "score": round(score_a, 2),
                },
                "tenant_b": {
                    "id": active_event.opponent_tenant_id,
                    "name": tenant_b_name,
                    "score": round(score_b, 2),
                },
                "leader": active_event.tenant_id
                if score_a >= score_b
                else active_event.opponent_tenant_id,
                "delta": round(abs(score_a - score_b), 2),
            }

        leaderboard_scope = "event" if active_event else "city"
        leaderboard_entity = str(active_event.id) if active_event else tenant_id
        if not active_event:
            top = LeaderboardService.get_top_users(tenant_id, limit=10, scope="city")
        else:
            top = event_ranking(active_event.id, 10) if joined else []
        user_ids = [entry["user_id"] for entry in top]
        users_map = {
            str(u.id): u.username
            for u in get_user_model().objects.filter(id__in=user_ids).only("id", "username")
        }

        leaderboard_payload = []
        for entry in top:
            entry_user_id = str(entry["user_id"])
            leaderboard_payload.append(
                {
                    "rank": entry["rank"],
                    "user_id": entry_user_id,
                    "username": users_map.get(entry_user_id, "Unknown Pilot"),
                    "score_km": entry.get("score_km", 0),
                    "points": int(round((entry.get("score_km", 0) or 0) * 100)),
                    "is_me": str(user.id) == entry_user_id,
                    # Only an event counts rides; the city board has no such number.
                    **({"activity_count": entry["activity_count"]} if active_event else {}),
                }
            )

        if active_event:
            my_rank, my_score = event_position(active_event.id, user)
        else:
            my_rank = LeaderboardService.get_user_rank(tenant_id, user.id, scope="city")
            my_score = LeaderboardService.get_user_score(tenant_id, user.id, scope="city")

        city_of_week = None
        tenant_scores = (
            Activity.objects.filter(shareable_q(), is_verified=True, user__tenant_id__isnull=False)
            .values("user__tenant_id")
            .annotate(total_distance=Sum("distance"))
            .order_by("-total_distance")
        )
        for row in tenant_scores:
            top_tenant_id = str(row["user__tenant_id"])
            if not top_tenant_id:
                continue
            top_tenant_name = (
                Tenant.objects.filter(id=top_tenant_id).values_list("name", flat=True).first()
                or top_tenant_id
            )
            city_of_week = {
                "tenant_id": top_tenant_id,
                "name": top_tenant_name,
                "score_km": round((row["total_distance"] or 0) / 1000.0, 2),
            }
            break

        quests_payload = []
        quests_qs = (
            POI.objects.filter(Q(tenant_id=tenant_id) | Q(tenant_id__isnull=True))
            .order_by("id")
            .select_related("tenant")[:6]
        )
        for poi in quests_qs:
            quests_payload.append(
                {
                    "id": str(poi.id),
                    "name": poi.name,
                    "category": poi.category,
                    "description": poi.description or "",
                    "latitude": poi.location.y if poi.location else None,
                    "longitude": poi.location.x if poi.location else None,
                }
            )

        return Response(
            {
                "active_event": active_event_payload,
                "city_of_week": city_of_week,
                "city_wars": city_wars_payload,
                # Whether the signed-in user takes part in ``active_event``.
                "participating": joined,
                "leaderboard": leaderboard_payload,
                "my_rank": {
                    "rank": my_rank,
                    "score_km": round(my_score, 3),
                    "scope": leaderboard_scope,
                    "entity_id": leaderboard_entity,
                },
                "quests": quests_payload,
            }
        )
