import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models
from django.utils import timezone

import activities.beta_feedback


def start_retention_of_closed(apps, schema_editor):
    """Nobody noted when the old reports were closed: their 90 days begin now."""
    reports = apps.get_model("activities", "BetaFeedback").objects.using(
        schema_editor.connection.alias
    )
    reports.filter(resolved=True, resolved_at__isnull=True).update(resolved_at=timezone.now())


class Migration(migrations.Migration):
    dependencies = [
        ("activities", "0037_activity_client_request_id"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="FeedbackClient",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True, primary_key=True, serialize=False, verbose_name="ID"
                    ),
                ),
                (
                    "code",
                    models.CharField(
                        default=activities.beta_feedback.new_client_code, max_length=12, unique=True
                    ),
                ),
            ],
            options={
                "db_table": "beta_feedback_client",
            },
        ),
        migrations.CreateModel(
            name="FeedbackCopyToDelete",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True, primary_key=True, serialize=False, verbose_name="ID"
                    ),
                ),
                ("github_ref", models.CharField(max_length=32)),
                ("github_issue", models.PositiveBigIntegerField(null=True)),
                ("github_comment_id", models.PositiveBigIntegerField(null=True)),
                ("reported_at", models.DateTimeField()),
                ("attempts", models.PositiveIntegerField(default=0)),
                ("next_at", models.DateTimeField()),
            ],
            options={
                "db_table": "beta_feedback_copy_to_delete",
            },
        ),
        migrations.AddField(
            model_name="betafeedback",
            name="report_id",
            field=models.UUIDField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="betafeedback",
            name="diagnostics",
            field=models.JSONField(blank=True, db_default={}, default=dict),
        ),
        migrations.AddField(
            model_name="betafeedback",
            name="github_attempts",
            field=models.PositiveIntegerField(db_default=0, default=0),
        ),
        migrations.AddField(
            model_name="betafeedback",
            name="github_comment_id",
            field=models.PositiveBigIntegerField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="betafeedback",
            name="github_issue",
            field=models.PositiveBigIntegerField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="betafeedback",
            name="github_next_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="betafeedback",
            name="github_ref",
            field=models.CharField(blank=True, db_default="", default="", max_length=32),
        ),
        migrations.AddField(
            model_name="betafeedback",
            name="github_status",
            field=models.CharField(
                blank=True,
                choices=[("PENDING", "Waits for sending"), ("SENT", "Sent")],
                db_default="",
                default="",
                max_length=10,
            ),
        ),
        migrations.AddField(
            model_name="betafeedback",
            name="resolved_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddConstraint(
            model_name="betafeedback",
            constraint=models.UniqueConstraint(
                fields=("user", "report_id"),
                name="beta_feedback_user_report_id_unique",
            ),
        ),
        migrations.AddField(
            model_name="feedbackclient",
            name="user",
            field=models.OneToOneField(
                on_delete=django.db.models.deletion.CASCADE,
                related_name="feedback_client",
                to=settings.AUTH_USER_MODEL,
            ),
        ),
        migrations.RunPython(start_retention_of_closed, migrations.RunPython.noop),
    ]
