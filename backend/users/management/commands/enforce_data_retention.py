"""Enforce T72 privacy retention for raw GPS, materialized exports and closed feedback."""

from django.core.management.base import BaseCommand

from users.data_lifecycle import RAW_GPS_RETENTION_DAYS, UNFINISHED_RIDE_RETENTION_DAYS
from users.tasks import enforce_data_retention


class Command(BaseCommand):
    help = (
        "Purge expired RODO export artifacts, long closed feedback and raw GPS older than "
        f"{RAW_GPS_RETENTION_DAYS} days (an unfinished ride: {UNFINISHED_RIDE_RETENTION_DAYS} "
        "days from its last accepted batch)."
    )

    def handle(self, *args, **options):
        del args, options
        done = enforce_data_retention()
        self.stdout.write(
            self.style.SUCCESS(
                "retention enforced: "
                f"raw_gps_days={RAW_GPS_RETENTION_DAYS} "
                f"unfinished_ride_days={UNFINISHED_RIDE_RETENTION_DAYS} "
                f"gps_points={done['gps_points']} "
                f"import_points={done['import_points']} "
                f"receipts={done['telemetry_ingest_receipts']} "
                f"export_objects={done['export_objects']} "
                f"export_rows={done['export_rows']} "
                f"feedback={done['feedback']}"
            )
        )
