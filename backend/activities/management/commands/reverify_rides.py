"""Check again finished rides that were refused or never confirmed (#522)."""

from django.core.management.base import BaseCommand

from activities.models import Activity
from activities.ride_points import recorded_points
from activities.ride_sources import moderatable_q
from activities.signal_processing import analyze_anomalies, fast_rejection_gate, motion_steps
from activities.tasks import process_activity_async
from core.rls import clear_all_context, set_global_owner_context
from core.task_rls import tenant_task_headers


class Command(BaseCommand):
    help = (
        "Verify again finished rides that are not verified and have no moderator's decision. "
        "Only lists them unless --apply is given. Needs the recorded points (kept for 30 days)."
    )

    def add_arguments(self, parser):
        parser.add_argument("ids", nargs="*", type=int, help="only these rides")
        parser.add_argument("--apply", action="store_true", help="queue the verification")

    def handle(self, *args, **options):
        set_global_owner_context()
        try:
            self.run(options["ids"], options["apply"])
        finally:
            clear_all_context()

    def run(self, ids, apply):
        rides = Activity.objects.filter(
            moderatable_q(),  # not an imported file
            is_verified=False,
            moderated_at__isnull=True,
            overlaps_activity_id__isnull=True,  # waits for a moderator
            end_time__isnull=False,
            route_path__isnull=False,
            tenant__isnull=False,
        ).select_related("user")
        if ids:
            rides = rides.filter(pk__in=ids)

        queued = 0
        for ride in rides.order_by("pk").iterator(chunk_size=100):
            points = recorded_points(ride)
            if points is None:
                self.stdout.write(f"{ride.pk}: the times of the points are not stored")
                continue
            gate = fast_rejection_gate(points, ride.type)
            reason = gate["reason"] or analyze_anomalies(motion_steps(points), ride.type)["reason"]
            fine = "a moderator decides" if gate.get("review") else "the movement is fine"
            self.stdout.write(f"{ride.pk}: {reason or fine}")
            if reason or not apply:
                continue
            process_activity_async.apply_async(
                args=[ride.pk], headers=tenant_task_headers(ride.tenant_id)
            )
            queued += 1
        self.stdout.write(f"queued: {queued}")
