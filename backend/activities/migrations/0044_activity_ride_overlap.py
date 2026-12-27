"""When a ride was ridden and whether it waits because of another one (#962).

Three empty columns; no row is read or changed. Older code leaves them empty.
"""

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("activities", "0043_city_rankings_without_strava"),
    ]

    operations = [
        migrations.AddField(
            model_name="activity",
            name="recorded_from",
            field=models.DateTimeField(blank=True, editable=False, null=True),
        ),
        migrations.AddField(
            model_name="activity",
            name="recorded_to",
            field=models.DateTimeField(blank=True, editable=False, null=True),
        ),
        migrations.AddField(
            model_name="activity",
            name="overlaps_activity_id",
            field=models.BigIntegerField(blank=True, editable=False, null=True),
        ),
    ]
