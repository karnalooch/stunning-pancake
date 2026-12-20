from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("users", "0023_auditlog_identity_snapshots")]

    operations = [
        migrations.AddField(
            model_name="user",
            name="tokens_revoked_at",
            field=models.DateTimeField(blank=True, editable=False, null=True),
        ),
    ]
