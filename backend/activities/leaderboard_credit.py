"""
Idempotent leaderboard + event progress credit for verified activities.
"""

from __future__ import annotations

import json
import logging

from activities.models import Activity
from activities.ride_sources import is_shareable

logger = logging.getLogger(__name__)

_CREDIT_KEY_PREFIX = "leaderboard:credited:"
# Plugins hand out things that cannot be taken back, so they hear of a ride only once.
_HOOK_KEY_PREFIX = "leaderboard:hooked:"
# Set on the hook key of a ride rejected without a record: its events still hold it.
_KEPT_IN_EVENTS = "kept_in_events"
_CREDIT_TTL_S = 60 * 60 * 24 * 90  # 90 days


def credit_verified_activity(activity: Activity) -> bool:
    """
    Idempotently add activity km to city Redis leaderboard and event progress.

    Uses Redis SET NX so concurrent Celery workers or duplicate signals
    cannot double-credit the same activity.

    Returns True if this call newly credited the activity.
    """
    if not activity.is_verified or not is_shareable(activity):
        return False

    from core.redis_cluster import get_redis

    lock_key = f"{_CREDIT_KEY_PREFIX}{activity.id}"
    try:
        r = get_redis()
        if not r.set(lock_key, "1", nx=True, ex=_CREDIT_TTL_S):
            return False
    except Exception as exc:
        logger.warning(
            "leaderboard_credit.lock_failed activity_id=%s err=%s",
            activity.id,
            exc,
        )
        return False

    km = activity.distance / 1000.0
    user = activity.user
    tenant_id = getattr(user, "tenant_id", None) or (
        activity.tenant_id if activity.tenant_id else None
    )

    if tenant_id:
        from activities.leaderboards import LeaderboardService

        LeaderboardService.update_score(user.id, tenant_id, km)

    try:
        from core.plugin_registry import registry

        if r.set(f"{_HOOK_KEY_PREFIX}{activity.id}", "1", nx=True, ex=_CREDIT_TTL_S):
            registry.fire("activity.verified", activity=activity)
    except Exception as exc:
        logger.warning(
            "leaderboard_credit.plugin_failed activity_id=%s err=%s",
            activity.id,
            exc,
        )

    participations: list[int] = []
    try:
        from events.services import EventProgressService

        if r.get(f"{_HOOK_KEY_PREFIX}{activity.id}") not in (
            _KEPT_IN_EVENTS,
            _KEPT_IN_EVENTS.encode(),
        ):
            participations = EventProgressService.record_activity(
                user=user,
                km=km,
                ridden_at=activity.start_time,
                tenant_id=tenant_id,
                activity_id=activity.id,
                activity_type=activity.type,
            )
    except Exception as exc:
        logger.warning(
            "leaderboard_credit.event_failed activity_id=%s err=%s",
            activity.id,
            exc,
        )

    # What a rejection has to take back. The board is all-time, one per tenant.
    try:
        record = {
            "tenant": str(tenant_id) if tenant_id else None,
            "km": km,
            "participations": participations,
        }
        r.set(lock_key, json.dumps(record), xx=True, ex=_CREDIT_TTL_S)
    except Exception as exc:
        logger.warning(
            "leaderboard_credit.record_failed activity_id=%s err=%s",
            activity.id,
            exc,
        )

    try:
        from rewards.services import RewardsService

        points = RewardsService.award_for_activity(activity.id)
        if points:
            logger.info(
                "rewards.awarded activity_id=%d points=%d",
                activity.id,
                points,
            )
    except Exception as exc:
        logger.error(
            "leaderboard_credit.rewards_failed activity_id=%s err=%s",
            activity.id,
            exc,
        )

    return True


def revoke_activity_credit(activity: Activity) -> bool:
    """
    Take back the city and event kilometres that the approval of this ride added.

    Deleting the key claims the revocation, so a second rejection takes nothing more,
    and lets a later approval credit the ride again. Reward points, achievements and
    vouchers stay. A ride credited without a record keeps its kilometres in events, so a
    later approval adds it to the city board only.

    Returns True if this call took the credit back.
    """
    from core.redis_cluster import get_redis

    lock_key = f"{_CREDIT_KEY_PREFIX}{activity.id}"
    try:
        r = get_redis()
        stored = r.get(lock_key)
        if stored is None:
            return False
        record = json.loads(stored)
        if not isinstance(record, dict):
            # Marked before the claim, so that no approval can come between the two.
            r.set(f"{_HOOK_KEY_PREFIX}{activity.id}", _KEPT_IN_EVENTS, ex=_CREDIT_TTL_S)
        if not r.delete(lock_key):
            return False
    except Exception as exc:
        logger.error("leaderboard_credit.revoke_failed activity_id=%s err=%s", activity.id, exc)
        return False

    if not isinstance(record, dict):
        # Credited before the record was kept: the events are not known.
        logger.warning("leaderboard_credit.revoke_without_record activity_id=%s", activity.id)
        tenant_id = activity.user.tenant_id or activity.tenant_id
        record = {
            "tenant": str(tenant_id) if tenant_id else None,
            "km": activity.distance / 1000.0,
            "participations": [],
        }

    try:
        from events.services import EventProgressService

        EventProgressService.revoke_activity(record["participations"], record["km"])
    except Exception:
        r.set(lock_key, stored, ex=_CREDIT_TTL_S)
        raise

    if record["tenant"]:
        from activities.leaderboards import LeaderboardService

        LeaderboardService.subtract_score(activity.user_id, record["tenant"], record["km"])

    return True
