from django.db import migrations, models


class Migration(migrations.Migration):
    """One column with a default: saved rides stay as they are."""

    dependencies = [
        ("activities", "0040_feedback_github_refused"),
    ]

    operations = [
        migrations.AddField(
            model_name="activity",
            name="duration_without_pauses",
            field=models.BooleanField(
                db_default=False,
                default=False,
                help_text="duration is the ride time from the phone; False: it may have pauses in it",
            ),
        ),
    ]
