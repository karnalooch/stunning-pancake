from django.db import migrations, models


class Migration(migrations.Migration):
    """Only the list of allowed values; nothing changes in the database."""

    dependencies = [
        ("activities", "0039_feedback_github_repo"),
    ]

    operations = [
        migrations.AlterField(
            model_name="betafeedback",
            name="github_status",
            field=models.CharField(
                blank=True,
                choices=[
                    ("PENDING", "Waits for sending"),
                    ("SENT", "Sent"),
                    ("REFUSED", "Refused by GitHub"),
                ],
                db_default="",
                default="",
                max_length=10,
            ),
        ),
    ]
