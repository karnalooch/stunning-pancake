import logging
from datetime import datetime

from django.db import transaction
from django.db.models import Q

from core.sport_scope import activity_matches_sport_filter

from .models import Achievement, Event, Participation

logger = logging.getLogger(__name__)

# The ranking of an event is read from Participation, with no copy in Redis: whoever is
# removed from the event is gone from the ranking at once.
_RANKING_ORDER = ("-score", "joined_at", "pk")


def is_participant(user, event_id) -> bool:
    """The ranking of an event is for those who take part in it."""
    return Participation.objects.filter(event_id=event_id, user=user).exists()


def event_ranking(event_id, limit: int) -> list[dict]:
    """Top rows of an event, in the shape of ``LeaderboardService.get_top_users``."""
    rows = (
        Participation.objects.filter(event_id=event_id)
        .order_by(*_RANKING_ORDER)
        .values_list("user_id", "score", "activity_count")[:limit]
    )
    return [
        {
            "user_id": str(user_id),
            "score_km": round(score, 3),
            "rank": rank,
            "activity_count": rides,
        }
        for rank, (user_id, score, rides) in enumerate(rows, start=1)
    ]


def event_position(event_id, user) -> tuple[int | None, float]:
    """(rank, score) of the user in an event; (None, 0.0) outside of it."""
    mine = Participation.objects.filter(event_id=event_id, user=user).first()
    if not mine:
        return None, 0.0
    ahead = Participation.objects.filter(event_id=event_id).filter(
        Q(score__gt=mine.score)
        | Q(score=mine.score, joined_at__lt=mine.joined_at)
        | Q(score=mine.score, joined_at=mine.joined_at, pk__lt=mine.pk)
    )
    return ahead.count() + 1, mine.score


class EventProgressService:
    """
    Core service for updating event progress when a verified activity arrives.

    Called by the Django Signal Pipeline (activities.signals) after BRouter
    validation succeeds. Thread-safe via select_for_update.
    """

    @classmethod
    @transaction.atomic
    def record_activity(
        cls,
        user,
        km: float,
        ridden_at: datetime,
        elevation_m: float = 0.0,
        tenant_id: str | None = None,
        club_id: int | None = None,
        activity_id: int | None = None,
        activity_type: str | None = None,
    ) -> list[int]:
        """
        Adds the ride to the events the user has joined. It never joins anybody.

        A ride counts when the event was on at its start, the start is not before joining and
        the user still qualifies. It may be verified later, after the event has ended.

        Args:
            user: The Django User instance.
            km: Verified kilometres from the activity.
            ridden_at: Start of the ride.
            elevation_m: Elevation gain in metres.
            tenant_id: User's city/company for INTER_TENANT events.
            club_id: User's club for CLUB_BATTLE events.
            activity_id: Source activity (for logging; credit is idempotent upstream).

        Returns:
            Ids of the participations the ride was added to.
        """
        # Locked, so that leaving an event at the same time cannot bring the row back.
        participations = (
            Participation.objects.select_for_update(of=("self",))
            .filter(
                user=user,
                joined_at__lte=ridden_at,
                event__status__in=("ACTIVE", "COMPLETED"),
                event__start_date__lte=ridden_at,
                event__end_date__gte=ridden_at,
            )
            .select_related("event")
            .order_by("pk")
        )

        credited: list[int] = []
        for participation in participations:
            event = participation.event
            if not cls._user_qualifies(event, tenant_id, club_id):
                continue
            if activity_type and not activity_matches_sport_filter(
                activity_type, event.sport_filter
            ):
                continue

            participation.update_score(km, elevation_m)
            credited.append(participation.pk)

            # Check milestone achievements
            cls._check_achievements(user, event, participation)

        logger.info(
            "event_progress.recorded user=%s km=%.2f events=%d activity_id=%s",
            user.username,
            km,
            len(credited),
            activity_id,
        )
        return credited

    @classmethod
    @transaction.atomic
    def revoke_activity(cls, participation_ids: list[int], km: float) -> None:
        """Takes a rejected ride out of the participations it was added to."""
        rows = Participation.objects.select_for_update().filter(pk__in=participation_ids)
        for participation in rows.order_by("pk"):
            participation.revoke_score(km)

    @staticmethod
    def _user_qualifies(event: Event, tenant_id, club_id: int | None) -> bool:
        """Returns True if user's tenant/club matches the event scope."""
        # User.tenant_id is a UUID, Event.tenant_id is text.
        tenant = str(tenant_id) if tenant_id else None
        if event.event_type == "INTER_TENANT":
            return tenant in (event.tenant_id, event.opponent_tenant_id)
        if event.event_type == "CLUB_BATTLE":
            return club_id in (event.club_id, event.opponent_club_id)
        if event.tenant_id:
            return tenant == event.tenant_id
        return True  # Open / global event

    @staticmethod
    def _check_achievements(user, event: Event, participation: Participation) -> None:
        """Awards milestone achievements based on participation stats."""
        milestones = [(10, "10 km"), (50, "50 km"), (100, "100 km")]
        for threshold, label in milestones:
            if participation.total_km >= threshold:
                Achievement.objects.get_or_create(
                    user=user,
                    event=event,
                    achievement_type="MILESTONE_KM",
                    title=f"{label} osiągnięte w {event.title}",
                    defaults={
                        "description": f"Gratulacje! Przebiegłeś/przejechałeś {label} w ramach eventu.",
                        "metadata": {"km_threshold": threshold},
                    },
                )


class EventNormalizationService:
    """
    Computes normalized scores for INTER_TENANT league standings.

    Score = (Total Group KM × Complexity Factor) / Active Participants
    """

    COMPLEXITY_FACTORS = {
        "RUN": 1.2,
        "BIKE": 1.0,
        "WALK": 1.1,
        "ALL": 1.0,
        "RUN_BIKE": 1.0,
        "RUN_BIKE_WALK": 1.0,
    }

    @classmethod
    def get_tenant_score(cls, event: Event, tenant_id: str) -> float:
        """
        Returns normalized score for a tenant in an INTER_TENANT event.

        Args:
            event: The Event instance.
            tenant_id: The city/company tenant ID.

        Returns:
            Normalized float score.
        """
        from django.contrib.auth import get_user_model

        get_user_model()  # ensure custom user model is loaded

        participants = Participation.objects.filter(
            event=event,
            user__tenant_id=tenant_id,
        )
        active_count = participants.count()
        if active_count == 0:
            return 0.0

        total_km = sum(p.total_km for p in participants)
        complexity = cls.COMPLEXITY_FACTORS.get(event.sport_filter, 1.0)
        return (total_km * complexity) / active_count
