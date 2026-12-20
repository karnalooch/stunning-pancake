from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("activities", "0038_feedback_reports"),
    ]

    operations = [
        migrations.AddField(
            model_name="betafeedback",
            name="github_repo",
            field=models.CharField(blank=True, db_default="", default="", max_length=140),
        ),
        migrations.AddField(
            model_name="feedbackcopytodelete",
            name="github_repo",
            field=models.CharField(blank=True, db_default="", default="", max_length=140),
        ),
    ]
