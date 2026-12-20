from django.db import migrations, models


class Migration(migrations.Migration):
    """One empty column: the climb of rides saved until now is not known."""

    dependencies = [
        ("activities", "0041_duration_without_pauses"),
    ]

    operations = [
        migrations.AddField(
            model_name="activity",
            name="elevation_gain_m",
            field=models.FloatField(
                blank=True,
                help_text="Elevation gain in meters, counted by the phone; empty: not known",
                null=True,
            ),
        ),
    ]
