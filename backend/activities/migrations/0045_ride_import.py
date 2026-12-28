"""Rides imported from a file (#962): their record, with its points for 30 days.

Additive: no existing row is read or changed. The foreign keys are made here with
``ON DELETE CASCADE``, which Django does not put into the database, so that older code
running on this schema can still delete a ride or an account. Isolation between
organisations is that of the ride, as for ``activities_voucher`` and its place.
"""

from django.conf import settings
from django.db import migrations, models
from django.utils import timezone

_SCOPE = """
    current_setting('app.is_global_owner', true) = 'true'
    OR (
        NULLIF(current_setting('app.tenant_id', true), '') IS NOT NULL
        AND EXISTS (
            SELECT 1 FROM activities_activity a
            WHERE a.id = activities_rideimport.activity_id
              AND a.tenant_id IS NOT NULL
              AND a.tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid
        )
    )
"""


class Migration(migrations.Migration):
    dependencies = [
        ("activities", "0044_activity_ride_overlap"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.AlterField(
            model_name="activity",
            name="external_source",
            field=models.CharField(
                blank=True,
                choices=[("STRAVA", "Strava"), ("GARMIN", "Garmin"), ("FILE", "File")],
                max_length=20,
                null=True,
            ),
        ),
        migrations.CreateModel(
            name="RideImport",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True, primary_key=True, serialize=False, verbose_name="ID"
                    ),
                ),
                ("file_format", models.CharField(max_length=3)),
                ("indoor", models.BooleanField(default=False)),
                ("virtual", models.BooleanField(default=False)),
                ("e_bike", models.BooleanField(default=False)),
                ("file_sha256", models.CharField(max_length=64)),
                ("points_sha256", models.CharField(max_length=64)),
                ("points", models.JSONField(blank=True, null=True)),
                ("imported_at", models.DateTimeField(default=timezone.now)),
                (
                    "activity",
                    models.OneToOneField(
                        db_constraint=False,
                        on_delete=models.CASCADE,
                        related_name="file_import",
                        to="activities.activity",
                    ),
                ),
                (
                    "user",
                    models.ForeignKey(
                        db_constraint=False,
                        on_delete=models.CASCADE,
                        related_name="ride_imports",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
        ),
        migrations.AddConstraint(
            model_name="rideimport",
            constraint=models.UniqueConstraint(
                fields=("user", "points_sha256"), name="activities_rideimport_user_points_unique"
            ),
        ),
        migrations.AddIndex(
            model_name="rideimport",
            index=models.Index(fields=["imported_at"], name="activities_rideimport_time"),
        ),
        migrations.RunSQL(
            sql=f"""
                ALTER TABLE activities_rideimport
                    ADD CONSTRAINT activities_rideimport_activity_cascade
                    FOREIGN KEY (activity_id) REFERENCES activities_activity (id)
                    ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED;
                ALTER TABLE activities_rideimport
                    ADD CONSTRAINT activities_rideimport_user_cascade
                    FOREIGN KEY (user_id) REFERENCES users_user (id)
                    ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED;
                ALTER TABLE activities_rideimport ENABLE ROW LEVEL SECURITY;
                ALTER TABLE activities_rideimport FORCE ROW LEVEL SECURITY;
                CREATE POLICY fourvelo_tenant_isolation ON activities_rideimport
                    FOR ALL
                    TO PUBLIC
                    USING ({_SCOPE})
                    WITH CHECK ({_SCOPE});
            """,
            reverse_sql="""
                DROP POLICY IF EXISTS fourvelo_tenant_isolation ON activities_rideimport;
                ALTER TABLE activities_rideimport
                    DROP CONSTRAINT IF EXISTS activities_rideimport_activity_cascade,
                    DROP CONSTRAINT IF EXISTS activities_rideimport_user_cascade;
            """,
        ),
    ]
