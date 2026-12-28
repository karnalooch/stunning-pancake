"""
Celery Async Tasks — Activities App
=====================================
Constitution §9.2: Asynchronous Processing & Task Queues
Milestone 2: Engine V2 & Anti-Cheat

Optimized Pipeline:
1. Privacy masking.
2. Recorded times of the points (gps_points) - without them speed cannot be checked.
3. Lightweight Heuristics (V-max) - REJECTS WITHOUT BROUTER if suspicious.
4. BRouter (only if clean) - does the road network confirm the recorded way.
5. Redis & PG Leaderboard updates.
"""

from __future__ import annotations

import logging
from datetime import UTC, datetime

import requests
from celery import shared_task

from users.push_tasks import send_city_ranking_push

logger = logging.getLogger(__name__)

# A ride in more parts than this is left to a moderator.
MAX_ROUTED_PARTS = 20
MIN_ROUTED_PART_M = 100


class WebhookDeliveryError(Exception):
    """Sanitised exception used for Celery retries.

    Carries only the original exception's class name (never its message) so
    that Celery's retry metadata cannot echo URLs or other user-controlled
    data that ``requests`` and friends routinely include in ``str(exc)``.
    """

    def __init__(self, error_type: str) -> None:
        # ``str(self)`` is the redacted class name — no exception message.
        self.error_type = error_type
        super().__init__(error_type)


@shared_task(
    bind=True,
    queue="critical",
    max_retries=3,
    default_retry_delay=30,
    name="activities.tasks.process_activity",
)
def process_activity_async(self, activity_id: int) -> dict:
    """
    Optimized async pipeline for a completed activity.
    Implements Milestone 2 'Lightweight Heuristics' (Constitution §24.3).
    """
    from django.db import transaction

    from activities.anti_cheat_config import read_config
    from activities.gpx_forensics import route_fingerprint, scan_activity_forensics
    from activities.models import Activity
    from activities.ride_overlap import lock_rider, overlapping_ride
    from activities.ride_points import recorded_points
    from activities.ride_sources import is_imported_file
    from activities.route_check import RoadCheck, RouterUnavailable, check_roads
    from activities.services import BRouterService, PrivacyService
    from activities.signal_processing import (
        ProcessingResult,
        analyze_anomalies,
        fast_rejection_gate,
        motion_steps,
        split_at_gaps,
        total_distance_m,
    )
    from activities.start_fix import start_fix_mismatch

    # An unreachable store fails the task and the ride stays undecided.
    config = read_config()
    brouter_multiplier = config["brouterCutoff"]
    ml_sensitivity = config["mlSensitivity"]
    auto_ban = config["autoBan"]

    try:
        activity = Activity.objects.select_related("user").get(pk=activity_id)
    except Activity.DoesNotExist:
        logger.error("process_activity_async: activity_id=%d not found", activity_id)
        return {"status": "error", "reason": "not_found"}

    # Before anything is written: an imported file is never verified by the server.
    if is_imported_file(activity):
        return {"status": "skipped", "reason": "imported_file"}

    if activity.is_verified or not activity.route_path or not activity.end_time:
        return {"status": "skipped", "reason": "already_processed_or_incomplete"}

    if activity.moderated_at:
        return {"status": "skipped", "reason": "moderated"}

    if activity.overlaps_activity_id:
        return {"status": "skipped", "reason": "overlaps_own_ride"}

    # A moderator or another run of this task may decide while this runs; that decision stays.
    undecided = Activity.objects.filter(
        pk=activity_id,
        moderated_at__isnull=True,
        is_verified=False,
        overlaps_activity_id__isnull=True,
    )

    # --- Step 1: Privacy masking ---
    masked_path = PrivacyService.mask_track(activity.user, activity.route_path)
    if masked_path is not activity.route_path:
        # Every later exit keeps this route, also when nothing is left of it.
        Activity.objects.filter(pk=activity_id).update(route_path=masked_path)
        activity.route_path = masked_path
    if not masked_path:
        return {"status": "skipped", "reason": "masked_empty"}

    # The route has no times and speeds worked out from made-up ones say nothing about the
    # ride (#522). Such a ride is neither confirmed nor refused: a moderator decides.
    raw_points = recorded_points(activity)
    if raw_points is None:
        logger.warning("activity.no_point_times activity_id=%d", activity_id)
        return {"status": "skipped", "reason": "no_point_times"}

    # When the ride was ridden, from the same points as everything below. Counted once.
    if raw_points and activity.recorded_from is None:
        activity.recorded_from = datetime.fromtimestamp(raw_points[0].timestamp, tz=UTC)
        activity.recorded_to = datetime.fromtimestamp(raw_points[-1].timestamp, tz=UTC)
        Activity.objects.filter(pk=activity_id, recorded_from__isnull=True).update(
            recorded_from=activity.recorded_from, recorded_to=activity.recorded_to
        )

    # --- Step 2: FAST SELECTION GATE (Layer 1 Anti-Cheat) ---
    # O(N) pure math — no DB, no network. Catches trams, cars, GPS spoofs.
    gate = fast_rejection_gate(raw_points, activity.type)
    # With automatic rejection off, what a detector calls suspicious waits for a moderator.
    held = [] if gate["passed"] else ["held_gate"]  # codes for the moderator, no places
    if not gate["passed"] and auto_ban:
        logger.warning(
            "activity.rejected_gate activity_id=%d reason=%s details=%s",
            activity_id,
            gate["reason"],
            gate["details"],
        )
        undecided.update(is_verified=False, verification_score=0.0)
        try:
            from core.plugin_registry import registry

            registry.fire("activity.suspicious", activity=activity, anomaly_ratio=1.0)
        except Exception:
            pass
        return {
            "status": "rejected_gate",
            "reason": gate["reason"],
            "details": gate["details"],
        }

    # --- Step 2.5: ML ANOMALY DETECTOR (Layer 1.5 — Milestone 5) ---
    try:
        from activities.ml_anomaly import is_ml_anomaly

        ml_anomaly = is_ml_anomaly(raw_points, sensitivity=ml_sensitivity)
        if ml_anomaly:
            held.append("held_ml")
        if ml_anomaly and auto_ban:
            logger.warning("activity.rejected_ml activity_id=%d", activity_id)
            undecided.update(is_verified=False, verification_score=0.0)
            try:
                from core.plugin_registry import registry

                registry.fire("activity.suspicious", activity=activity, anomaly_ratio=0.9)
            except Exception:
                pass
            return {"status": "rejected_ml", "reason": "isolation_forest_anomaly"}
    except Exception as exc:
        logger.warning("ml_anomaly.skip activity_id=%d err=%s", activity_id, exc)

    # --- Step 3: Lightweight V-max Heuristics (Layer 2 Anti-Cheat) ---
    analysis = analyze_anomalies(motion_steps(raw_points), activity.type)

    if analysis["is_suspicious"]:
        held.append("held_speed")
    if analysis["is_suspicious"] and auto_ban:
        logger.warning(
            "activity.rejected_early activity_id=%d reason=%s", activity_id, analysis["reason"]
        )
        undecided.update(is_verified=False, verification_score=0.0)

        try:
            from core.plugin_registry import registry

            registry.fire(
                "activity.suspicious", activity=activity, anomaly_ratio=analysis["anomaly_ratio"]
            )
            from core.matrix_provisioner import MatrixProvisioner

            MatrixProvisioner.send_notification(
                "!admin_room_id:matrix.org",
                f"🚨 [LIGHTWEIGHT] Rejected #{activity_id} ({activity.type}) by {activity.user.username}. "
                f"Reason: {analysis['reason']}",
            )
        except Exception:
            pass

        return {
            "status": "rejected_early",
            "reason": analysis["reason"],
            "anomaly_ratio": analysis["anomaly_ratio"],
        }

    # --- Step 3: BRouter validation (Only if clean) ---
    # Nobody knows the way through a gap in the recording, so each part is checked apart.
    parts = [p for p in split_at_gaps(raw_points) if total_distance_m(p) >= MIN_ROUTED_PART_M]
    tolerance = 0.10 * brouter_multiplier  # e.g. 1.5x = 0.15
    roads = RoadCheck()
    routed = 0 < len(parts) <= MAX_ROUTED_PARTS
    if routed:
        try:
            roads = check_roads(
                parts, lambda a, b: BRouterService.find_way(activity.type, a, b), tolerance
            )
        except RouterUnavailable as exc:
            routed = False
            logger.warning("activity.router_unavailable activity_id=%d reason=%s", activity_id, exc)
    else:
        logger.warning("activity.not_routed activity_id=%d parts=%d", activity_id, len(parts))
    processing = ProcessingResult(total_distance_m=roads.recorded_m)

    # --- Step 4: Final verification scoring ---
    # The router only confirms the ride: the recorded route stays as it is.
    is_verified = routed and roads.ratio < tolerance
    verification_score = max(0.0, 1.0 - roads.ratio) if routed else 0.0

    # The credited kilometres are the ones the phone sent, so they must have been recorded.
    mismatch = start_fix_mismatch(activity, raw_points)
    if mismatch is not None:
        logger.warning(
            "activity.distance_mismatch activity_id=%d ratio=%.2f", activity_id, mismatch
        )
        is_verified = False
        verification_score = min(verification_score, 0.28)

    # Nothing refuses the ride, yet only a moderator may confirm it.
    if gate.get("review"):
        logger.info("activity.for_moderator activity_id=%d %s", activity_id, gate["review"])
        is_verified = False

    # --- Step 5: Plugin-based validation (Sport specific) ---
    if is_verified:
        try:
            from core.plugin_registry import registry

            plugin_results = registry.fire(
                "validate_activity", activity=activity, processing_result=processing
            )
            if False in plugin_results:
                logger.warning("activity.rejected_by_plugin activity_id=%d", activity_id)
                is_verified = False
        except Exception as exc:
            logger.error("plugin_validation_error activity_id=%d err=%s", activity_id, exc)

    # The last checks come before the credit: what was credited is never taken back.
    if is_verified:
        # Saved first, so of two copies verified at the same time at least one is noticed.
        activity.route_fingerprint = route_fingerprint(activity.route_path)
        undecided.update(route_fingerprint=activity.route_fingerprint)
        activity.gpx_forensics_flags = scan_activity_forensics(activity)
        if activity.gpx_forensics_flags:
            logger.warning(
                "activity.forensics activity_id=%d flags=%s",
                activity_id,
                activity.gpx_forensics_flags,
            )
            is_verified = False
            verification_score = min(verification_score, 0.28)

    # Last, so that the checks above still run and leave their marks for the moderator.
    if held:
        logger.info("activity.suspicious_for_moderator activity_id=%d", activity_id)
        is_verified = False
        verification_score = min(verification_score, 0.28)
    activity.gpx_forensics_flags = held + [
        flag for flag in activity.gpx_forensics_flags or [] if not flag.startswith("held_")
    ]

    # --- Step 6: Persist results ---
    # Under the rider's lock, so that of two rides of one time at most one is counted.
    # Short on purpose: no router or other service is called while it is held.
    with transaction.atomic():
        if not lock_rider(activity.user_id):
            logger.error("activity.rider_not_visible activity_id=%d", activity_id)
            return {"status": "skipped", "reason": "rider_not_visible"}
        overlaps = overlapping_ride(activity)
        if overlaps:
            logger.info("activity.overlaps_own_ride activity_id=%d", activity_id)
            is_verified = False
            verification_score = min(verification_score, 0.28)
        saved = undecided.update(
            is_verified=is_verified,
            verification_score=verification_score,
            gpx_forensics_flags=activity.gpx_forensics_flags,
            overlaps_activity_id=overlaps,
        )
    if not saved:
        return {"status": "skipped", "reason": "decided_meanwhile"}

    if is_verified:
        activity.refresh_from_db()
        from activities.leaderboard_credit import credit_verified_activity

        credit_verified_activity(activity)
        generate_gpx_task.delay(activity_id)

    return {"status": "done", "verified": is_verified}


@shared_task(queue="default", name="activities.tasks.refresh_city_rankings_mv")
def refresh_city_rankings_mv() -> None:
    """
    Refreshes the PostGIS Materialized View for city rankings.
    Milestone 2 Requirement: Async Materialized View updates.
    """
    from django.db import connection

    with connection.cursor() as cursor:
        cursor.execute("REFRESH MATERIALIZED VIEW CONCURRENTLY city_rankings_mv;")
    logger.info("city_rankings_mv refreshed")


@shared_task(queue="notifications", name="activities.tasks.send_leaderboard_digest")
def send_leaderboard_digest(city_id: str, top_n: int = 10) -> None:
    from activities.leaderboards import LeaderboardService
    from core.matrix_provisioner import MatrixProvisioner

    top = LeaderboardService.get_top_users(city_id, limit=top_n)
    if top:
        msg = f"🏆 Ranking {city_id}:\n" + "\n".join(
            [f"{i + 1}. {e['user_id']}: {e['score']:.1f}km" for i, e in enumerate(top)]
        )
        MatrixProvisioner.send_notification(f"!city_{city_id}:matrix.org", msg)
        user_ids = [int(e["user_id"]) for e in top if str(e.get("user_id", "")).isdigit()]
        if user_ids:
            send_city_ranking_push.delay(user_ids, city_id)


@shared_task(queue="default", name="activities.tasks.recalculate_city_leaderboard")
def recalculate_city_leaderboard(city_id: str = "") -> None:
    from django.db.models import Sum

    from activities.leaderboards import LeaderboardService
    from activities.models import Activity
    from activities.ride_sources import shareable_q

    if city_id:
        cities = [city_id]
    else:
        cities = list(
            Activity.objects.filter(is_verified=True)
            .values_list("user__tenant_id", flat=True)
            .distinct()
        )

    for cid in cities:
        if not cid:
            continue
        rides = Activity.objects.filter(is_verified=True, user__tenant_id=cid)
        qs = rides.filter(shareable_q()).values("user_id").annotate(total_km=Sum("distance"))
        scores = {row["user_id"]: round((row["total_km"] or 0) / 1000.0, 3) for row in qs}
        if scores:
            LeaderboardService.batch_recalculate(cid, scores)
            refresh_city_rankings_mv.delay()
        elif rides.exists():
            # Every ride of the city is left out: the old sums must not stay.
            LeaderboardService.reset(cid, scope="city")
            refresh_city_rankings_mv.delay()


@shared_task(
    queue="default",
    name="activities.tasks.snapshot_live_positions_to_timescale",
    ignore_result=True,
)
def snapshot_live_positions_to_timescale() -> dict:
    """Scheduled every 10s — batch Redis positions into Timescale warm path."""
    from activities.live_map_timescale import snapshot_live_positions_to_timescale as _run

    return _run()


@shared_task(
    bind=True,
    queue="notifications",
    max_retries=3,
    default_retry_delay=30,
    name="activities.tasks.deliver_live_map_webhook",
)
def deliver_live_map_webhook(self, webhook_id: int, event_id: str, payload: dict) -> dict:
    """Deliver signed webhook POST with exponential backoff.

    Re-runs the SSRF guard immediately before sending so that an out-of-band
    record edit cannot bypass write-time validation. Unsafe URLs short-circuit
    without ``requests.post`` and are not retried — a controlled ``blocked``
    log entry is recorded instead. Redirect responses (3xx) are also rejected
    and not retried.

    Note on DNS rebinding / TOCTOU: this re-check tightens the window between
    write-time and delivery-time validation, but the underlying ``requests``
    connection is **not** pinned to the previously resolved IP — ``requests``
    performs its own ``getaddrinfo`` and a hostname that flips between the
    worker validation and the outbound socket connect could still redirect
    the request to a different address. Full DNS-rebind mitigation (a
    pinned-address socket pool or equivalent) remains out of scope for T09;
    see ``activities/ssrf.py`` for the policy contract.
    """
    import hashlib
    import hmac
    import json

    from django.utils import timezone

    from activities.models_webhooks import LiveMapAlertWebhook, append_delivery_log
    from activities.ssrf import UnsafeWebhookURL, validate_outbound_url

    try:
        wh = LiveMapAlertWebhook.objects.get(pk=webhook_id, enabled=True)
    except LiveMapAlertWebhook.DoesNotExist:
        return {"status": "missing"}

    event_name = payload.get("event") if isinstance(payload, dict) else None

    # Runtime SSRF guard — must match the serializer policy.
    try:
        validate_outbound_url(wh.url)
    except UnsafeWebhookURL:
        LiveMapAlertWebhook.objects.filter(pk=wh.pk).update(failure_count=wh.failure_count + 1)
        append_delivery_log(
            wh.pk,
            {
                "event_id": event_id,
                "event": event_name,
                "status": "blocked",
                "reason": "unsafe_url",
                "at": timezone.now().isoformat(),
            },
        )
        # Stable, redacted log line — never echo the URL, the exception text,
        # or anything derived from user input.
        logger.warning(
            "live_map.webhook.delivery_status=blocked id=%s reason=unsafe_url",
            webhook_id,
        )
        # Policy-blocked deliveries must not retry.
        return {"status": "blocked", "reason": "unsafe_url"}

    body = json.dumps(payload, separators=(",", ":"), sort_keys=True)
    signature = hmac.new(
        wh.secret.encode("utf-8"),
        body.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    headers = {
        "Content-Type": "application/json",
        "X-LiveMap-Signature": signature,
        "X-Event-Id": event_id,
    }
    try:
        resp = requests.post(
            wh.url,
            data=body,
            headers=headers,
            timeout=10,
            allow_redirects=False,
        )
        if 300 <= resp.status_code < 400:
            # Redirects are not followed and not retried as transient errors.
            LiveMapAlertWebhook.objects.filter(pk=wh.pk).update(failure_count=wh.failure_count + 1)
            append_delivery_log(
                wh.pk,
                {
                    "event_id": event_id,
                    "event": event_name,
                    "status": "redirect_blocked",
                    "code": resp.status_code,
                    "at": timezone.now().isoformat(),
                },
            )
            logger.warning(
                "live_map.webhook.delivery_status=redirect_blocked id=%s code=%s",
                webhook_id,
                resp.status_code,
            )
            return {"status": "redirect_blocked", "code": resp.status_code}
        if resp.status_code >= 500:
            raise requests.RequestException(f"HTTP {resp.status_code}")
        if resp.status_code >= 400:
            LiveMapAlertWebhook.objects.filter(pk=wh.pk).update(failure_count=wh.failure_count + 1)
            append_delivery_log(
                wh.pk,
                {
                    "event_id": event_id,
                    "event": event_name,
                    "status": "client_error",
                    "code": resp.status_code,
                    "at": timezone.now().isoformat(),
                },
            )
            logger.warning(
                "live_map.webhook.delivery_status=client_error id=%s code=%s",
                webhook_id,
                resp.status_code,
            )
            return {"status": "client_error", "code": resp.status_code}
        LiveMapAlertWebhook.objects.filter(pk=wh.pk).update(
            last_delivery_at=timezone.now(),
            failure_count=0,
        )
        append_delivery_log(
            wh.pk,
            {
                "event_id": event_id,
                "event": event_name,
                "status": "ok",
                "code": resp.status_code,
                "at": timezone.now().isoformat(),
            },
        )
        logger.info("live_map.webhook.delivery_status=ok id=%s event=%s", webhook_id, event_id)
        return {"status": "ok", "code": resp.status_code}
    except Exception as exc:
        # ``requests`` exceptions (InvalidURL, ConnectionError, ConnectTimeout,
        # SSLError, …) and many other transport-level errors include the full
        # URL in their message. We must never log or persist that text — it
        # would defeat the SSRF guard for any caller that can observe the
        # delivery log or the application logger. Keep only the exception
        # class name (no message) for diagnostics, and pass a sanitised
        # exception to ``self.retry`` so Celery's own retry metadata does not
        # leak the URL either.
        error_type = type(exc).__name__
        LiveMapAlertWebhook.objects.filter(pk=wh.pk).update(failure_count=wh.failure_count + 1)
        append_delivery_log(
            wh.pk,
            {
                "event_id": event_id,
                "event": event_name,
                "status": "retry",
                "reason": "delivery_error",
                "error_type": error_type,
                "at": timezone.now().isoformat(),
            },
        )
        logger.warning(
            "live_map.webhook.delivery_status=retry id=%s error_type=%s",
            webhook_id,
            error_type,
        )
        raise self.retry(
            exc=WebhookDeliveryError(error_type),
            countdown=min(600, 30 * (2**self.request.retries)),
        )


@shared_task(
    queue="default",
    name="activities.tasks.evaluate_live_map_alerts",
    ignore_result=True,
)
def evaluate_live_map_alerts() -> dict:
    """Scheduled every 60s — detect alert conditions per tenant."""
    from activities.live_map_alerts import evaluate_all_tenant_alerts

    return evaluate_all_tenant_alerts()


@shared_task(queue="default", name="activities.tasks.monitor_postgres_disk")
def monitor_postgres_disk() -> dict:
    """Periodic disk check — Redis safeguards + DiskAuditEvent (Celery beat)."""
    from activities.scale_disk_monitor import cleanup_simulated_activities, run_disk_monitor

    result = run_disk_monitor(source="cron")
    cleanup_simulated_activities(source="cron")
    return result


@shared_task(queue="default", name="activities.tasks.generate_gpx_task")
def generate_gpx_task(activity_id: int) -> dict:
    """P2 F2: Archive GPX after verified activity (local disk or S3-compatible)."""
    import hashlib

    from django.utils import timezone

    from activities.gpx_export import linestring_to_gpx
    from activities.gpx_forensics import (
        is_simulated_activity,
        route_fingerprint,
        scan_activity_forensics,
    )
    from activities.gpx_storage import store_gpx
    from activities.models import Activity
    from activities.ride_sources import is_imported_file

    try:
        activity = Activity.objects.get(pk=activity_id)
    except Activity.DoesNotExist:
        return {"status": "missing", "activity_id": activity_id}

    # Also after a moderator approved it: its route is not archived or fingerprinted.
    if is_imported_file(activity):
        return {"status": "skipped", "reason": "imported_file", "activity_id": activity_id}

    if not activity.route_path or activity.route_path.num_coords < 2:
        return {"status": "no_route", "activity_id": activity_id}

    fp = route_fingerprint(activity.route_path)
    if activity.gpx_sha256 and activity.gpx_storage_key and activity.route_fingerprint == fp:
        return {"status": "skipped", "activity_id": activity_id, "sha256": activity.gpx_sha256}

    gpx_xml = linestring_to_gpx(
        activity.route_path,
        track_name=f"Activity {activity_id}",
        activity_type=activity.type.lower(),
        simulated=is_simulated_activity(activity),
    )
    digest = hashlib.sha256(gpx_xml.encode("utf-8")).hexdigest()
    storage_key = f"activities/{activity_id}.gpx"
    storage_uri = store_gpx(storage_key, gpx_xml.encode("utf-8"))
    # Why the ride waited stays with it after a moderator's decision.
    flags = [f for f in activity.gpx_forensics_flags or [] if f.startswith("held_")]
    flags += scan_activity_forensics(activity)

    update_fields = [
        "gpx_storage_key",
        "gpx_sha256",
        "gpx_generated_at",
        "route_fingerprint",
        "gpx_forensics_flags",
    ]
    activity.gpx_storage_key = storage_uri
    activity.gpx_sha256 = digest
    activity.gpx_generated_at = timezone.now()
    activity.route_fingerprint = fp
    # Only a record: the ride was confirmed and credited before, perhaps by a moderator.
    activity.gpx_forensics_flags = flags

    activity.save(update_fields=update_fields)
    return {
        "status": "ok",
        "activity_id": activity_id,
        "sha256": digest,
        "storage_uri": storage_uri,
        "forensics_flags": flags,
    }


@shared_task(queue="default", name="activities.tasks.purge_gpx_archives_task")
def purge_gpx_archives_task(retention_days: int | None = None) -> dict:
    """P2 F2: Drop raw GPX archives older than retention (default 90d); keep hash + fingerprint."""
    import os

    from django.utils import timezone

    from activities.gpx_storage import delete_storage_uri
    from activities.models import Activity

    days = retention_days
    if days is None:
        try:
            days = int(os.getenv("GPX_RETENTION_DAYS", "90"))
        except ValueError:
            days = 90
    cutoff = timezone.now() - timezone.timedelta(days=days)
    qs = Activity.objects.filter(
        gpx_generated_at__lt=cutoff,
        gpx_storage_key__isnull=False,
    ).exclude(gpx_storage_key="")
    purged = 0
    for activity in qs.iterator(chunk_size=200):
        if delete_storage_uri(activity.gpx_storage_key):
            purged += 1
        activity.gpx_storage_key = ""
        activity.save(update_fields=["gpx_storage_key"])
    return {"status": "ok", "purged": purged, "retention_days": days}


@shared_task(queue="default", name="activities.tasks.reverify_activities_batch")
def reverify_activities_batch(limit: int = 50) -> dict:
    """P2 F3: Re-run verification pipeline on recent verified activities."""
    from activities.models import Activity
    from activities.ride_sources import moderatable_q

    ids = list(
        Activity.objects.filter(moderatable_q(), is_verified=True, route_path__isnull=False)
        .order_by("-id")
        .values_list("id", flat=True)[:limit]
    )
    for aid in ids:
        process_activity_async.delay(aid)
    return {"status": "queued", "count": len(ids)}


@shared_task(name="activities.tasks.warm_dashboard_stats_cache", ignore_result=True)
def warm_dashboard_stats_cache() -> dict:
    """Keep admin dashboard KPI cache warm — avoids 10s cold aggregates on first owner visit."""
    from django.contrib.auth import get_user_model

    from activities.admin_stats import build_dashboard_stats

    User = get_user_model()
    owner = User.objects.filter(role="GLOBAL_OWNER", is_active=True).order_by("id").first()
    if not owner:
        return {"status": "skipped", "reason": "no_global_owner"}
    try:
        build_dashboard_stats(owner, refresh=True)
        return {"status": "ok"}
    except Exception as exc:
        logger.exception("warm_dashboard_stats_cache failed")
        return {"status": "error", "detail": str(exc)[:200]}


# Register Celery tasks in sibling modules (autodiscover only loads tasks.py).
from . import (
    feedback_github,  # noqa: F401
    simulator_tasks,  # noqa: F401
    wipe_tasks,  # noqa: F401
)
