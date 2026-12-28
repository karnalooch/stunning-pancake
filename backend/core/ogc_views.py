"""
OGC API — Moving Features (Milestone 4)
=========================================
Standardized telemetry export for Smart City partners.

Implements a subset of the OGC API — Moving Features standard:
https://ogcapi.ogc.org/movingfeatures/

Endpoints:
    GET /api/ogc/collections/                → Feature collections (events/activities)
    GET /api/ogc/collections/{id}/items/     → Paginated moving features
    GET /api/ogc/collections/{id}/items/{fid}/ → Single feature trajectory

Activities follow the same read scope as the activity detail and GPX endpoints:
a regular account reads only its own. Collections are the events of the caller's
organisation.
"""

from __future__ import annotations

import logging

from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response

logger = logging.getLogger(__name__)

# Far beyond any real page, and safely inside the database integer range.
MAX_OFFSET = 2**31 - 1

# OGC conformance URIs
OGC_CONFORMANCE = [
    "http://www.opengis.net/spec/ogcapi-movingfeatures-1/1.0/conf/core",
    "http://www.opengis.net/spec/ogcapi-common-1/1.0/conf/core",
    "http://www.opengis.net/spec/ogcapi-common-2/0.0/conf/collections",
]


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def ogc_conformance(request: Request) -> Response:
    """OGC API — Moving Features: Conformance declaration."""
    return Response({"conformsTo": OGC_CONFORMANCE})


def _visible_events(user):
    """Published events of the caller's organisation; every organisation for GLOBAL_OWNER."""
    from events.models import Event

    events = Event.objects.filter(status__in=("PUBLISHED", "ACTIVE", "COMPLETED"))
    if getattr(user, "role", None) == "GLOBAL_OWNER":
        return events
    tenant_id = getattr(user, "tenant_id", None)
    if not tenant_id:
        return events.none()
    return events.filter(tenant_id=str(tenant_id))


def _get_collection_event(user, collection_id: str):
    """Resolve ``event-<id>`` inside the caller's scope, or ``None``."""
    try:
        return _visible_events(user).filter(pk=int(collection_id.removeprefix("event-"))).first()
    except ValueError:
        return None


def _page_param(request: Request, name: str, default: int) -> int:
    try:
        value = int(request.query_params.get(name, default))
    except ValueError:
        value = -1
    if value < 0:
        raise ValidationError({name: "Must be a non-negative integer."})
    return value


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def ogc_collections(request: Request) -> Response:
    """
    Lists available Moving Feature collections.
    Smart City partners use this to discover what data is available.
    """
    events = (
        _visible_events(request.user)
        .order_by("-start_date", "-id")
        .values("id", "title", "start_date", "end_date")
    )
    collections = [
        {
            "id": f"event-{e['id']}",
            "title": e["title"],
            "description": f"Verified activity tracks for event: {e['title']}",
            "extent": {
                "temporal": {
                    "interval": [
                        [
                            e["start_date"].isoformat() if e["start_date"] else None,
                            e["end_date"].isoformat() if e["end_date"] else None,
                        ]
                    ]
                }
            },
            "links": [
                {
                    "href": request.build_absolute_uri(
                        f"/api/ogc/collections/event-{e['id']}/items/"
                    ),
                    "rel": "items",
                    "type": "application/geo+json",
                }
            ],
        }
        for e in events
    ]

    return Response(
        {
            "collections": collections,
            "links": [{"href": request.build_absolute_uri("/api/ogc/collections/"), "rel": "self"}],
        }
    )


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def ogc_collection_items(request: Request, collection_id: str) -> Response:
    """
    Returns paginated Moving Features (activity trajectories) for a collection.

    Query params:
        limit  — Max items per page (default: 20, max: 100)
        offset — Pagination offset

    Format: OGC GeoJSON MF-JSON (simplified)
    """
    from activities.pilot_activity_access import scoped_activity_queryset
    from activities.ride_sources import shareable_q

    limit = min(_page_param(request, "limit", 20), 100)
    offset = _page_param(request, "offset", 0)
    if offset > MAX_OFFSET:
        raise ValidationError({"offset": f"Must not exceed {MAX_OFFSET}."})

    event = _get_collection_event(request.user, collection_id)
    if event is None:
        return Response({"error": "Collection not found."}, status=404)

    activities = (
        scoped_activity_queryset(request.user)
        .filter(
            shareable_q(),
            is_verified=True,
            start_time__gte=event.start_date,
            route_path__isnull=False,
        )
        .order_by("start_time", "id")[offset : offset + limit]
    )

    features = []
    for act in activities:
        if not act.route_path:
            continue
        coords = list(act.route_path.coords)
        features.append(
            {
                "type": "Feature",
                "id": str(act.pk),
                "geometry": {
                    "type": "LineString",
                    "coordinates": coords,
                },
                "properties": {
                    "datetime": act.start_time.isoformat(),
                    "activityType": act.type,
                    "distanceM": act.distance,
                    "isVerified": act.is_verified,
                },
                "time": {
                    "interval": [
                        act.start_time.isoformat(),
                        act.end_time.isoformat() if act.end_time else None,
                    ]
                },
            }
        )

    return Response(
        {
            "type": "FeatureCollection",
            "features": features,
            "numberReturned": len(features),
            "links": [
                {
                    "href": request.build_absolute_uri(),
                    "rel": "self",
                    "type": "application/geo+json",
                }
            ],
        }
    )


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def ogc_single_item(request: Request, collection_id: str, feature_id: str) -> Response:
    """
    Returns a single Moving Feature (full trajectory for one activity).

    Args:
        collection_id: e.g. 'event-42'
        feature_id: Activity primary key as string.
    """
    from activities.models import Activity
    from activities.pilot_activity_access import scoped_activity_queryset
    from activities.ride_sources import shareable_q

    if _get_collection_event(request.user, collection_id) is None:
        return Response({"error": "Collection not found."}, status=404)

    try:
        rides = scoped_activity_queryset(request.user).filter(shareable_q())
        act = rides.get(pk=int(feature_id), is_verified=True)
    except (ValueError, Activity.DoesNotExist):
        return Response({"error": "Feature not found."}, status=404)

    if not act.route_path:
        return Response({"error": "No trajectory available."}, status=404)

    coords = list(act.route_path.coords)
    timestamps = []
    if act.start_time and act.end_time:
        total_s = (act.end_time - act.start_time).total_seconds()
        n = len(coords)
        timestamps = [
            (act.start_time + timezone.timedelta(seconds=(total_s / max(n - 1, 1)) * i)).isoformat()
            for i in range(n)
        ]

    return Response(
        {
            "type": "Feature",
            "id": str(act.pk),
            "geometry": {
                "type": "LineString",
                "coordinates": coords,
            },
            "properties": {
                "activityType": act.type,
                "distanceM": act.distance,
                "timestamps": timestamps,
            },
            "time": {
                "interval": [
                    act.start_time.isoformat() if act.start_time else None,
                    act.end_time.isoformat() if act.end_time else None,
                ]
            },
        }
    )
