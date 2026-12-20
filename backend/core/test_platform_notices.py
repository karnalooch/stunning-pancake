"""Notices the app shows on Today: the address it asks and what it gets."""

from datetime import timedelta

from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from core.models import PlatformNotice
from users.models import Tenant

URL = "/api/core/notices/active/"


@override_settings(SECURE_SSL_REDIRECT=False)
class ActivePlatformNoticesTests(TestCase):
    def notice(self, title, **fields):
        now = timezone.now()
        return PlatformNotice.objects.create(
            title_pl=title,
            title_en=title,
            body_pl="Treść",
            body_en="Body",
            **{"starts_at": now - timedelta(hours=1), **fields},
        )

    def titles(self, **params):
        response = APIClient().get(URL, params)
        self.assertEqual(response.status_code, 200)
        return {item["title_pl"] for item in response.json()["notices"]}

    def test_gives_the_app_every_field_it_shows(self):
        self.notice("Przerwa", severity="critical", dismissible=False)
        (item,) = APIClient().get(URL).json()["notices"]
        self.assertEqual(
            set(item),
            {
                "id",
                "severity",
                "title_pl",
                "title_en",
                "body_pl",
                "body_en",
                "dismissible",
                "starts_at",
                "ends_at",
            },
        )
        self.assertEqual((item["severity"], item["dismissible"]), ("critical", False))

    def test_only_current_ones_for_everybody_and_for_the_tenant(self):
        now = timezone.now()
        mine = Tenant.objects.create(name="Mój")
        other = Tenant.objects.create(name="Inny")
        self.notice("wszyscy")
        self.notice("mój", tenant=mine)
        self.notice("inny", tenant=other)
        self.notice("wyłączony", is_active=False)
        self.notice("przyszły", starts_at=now + timedelta(hours=1))
        self.notice("zakończony", ends_at=now - timedelta(minutes=1))
        self.assertEqual(self.titles(), {"wszyscy"})
        self.assertEqual(self.titles(tenant_id=str(mine.id)), {"wszyscy", "mój"})
