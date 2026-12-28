"""
Which rides may count for anything others see, and for model training.

Strava's API agreement allows a user's data to be shown only to that user and
its API policy forbids AI/ML use. Rides imported from Strava stay stored and
stay visible to their owner; they do not enter leaderboards, event scores,
reward points, statistics, the heatmap or the training set.

Every query that adds rides up across a shared view, or feeds a model, goes
through this module. The city_rankings_mv view repeats the rule in SQL
(migration 0043).

The rule reads ``external_source``. The field dates from 2026-06-01 and the
Strava import from 2026-04-30: before using a database older than the field,
see docs/pl/operations/STRAVA_DATA.md.
"""

from django.db.models import Q

# Named, not "everything but Strava": a source added later is left out of the
# shared views until somebody has read its terms.
_SHARED_SOURCES = ("", "GARMIN")


def shareable_q() -> Q:
    """Filter for Activity querysets."""
    return Q(external_source__isnull=True) | Q(external_source__in=_SHARED_SOURCES)


# A file the rider uploaded (#962). Not in _SHARED_SOURCES, so it counts nowhere.
IMPORTED_FILE = "FILE"


def moderatable_q() -> Q:
    """Rides that may wait for a moderator. An imported file does not: there is nothing to
    decide while no import can count. The server never verifies it either."""
    return ~Q(external_source=IMPORTED_FILE)


def is_imported_file(activity) -> bool:
    return activity.external_source == IMPORTED_FILE


def is_impersonated(request) -> bool:
    """Somebody acting on another account, with a token of ``preview_token``."""
    auth = getattr(request, "auth", None)
    return bool(auth.get("impersonated", False)) if hasattr(auth, "get") else False


def viewable_q(request) -> Q:
    """Rides this request may be shown or act on (#962).

    A ride read from a file is its rider's alone, whatever the role of anybody else, and is
    not shown to somebody acting on the rider's account. Other rides are not narrowed here.
    """
    others = ~Q(external_source=IMPORTED_FILE)
    return others if is_impersonated(request) else others | Q(user=request.user)


def is_shareable(activity) -> bool:
    return activity.external_source is None or activity.external_source in _SHARED_SOURCES
