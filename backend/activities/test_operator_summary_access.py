"""Role scope of the operator lists and summaries."""

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from activities.admin_stats import invalidate_dashboard_stats_cache, set_cached_dashboard_stats
from activities.beta_feedback import BetaFeedback
from activities.models import Activity
from users.models import Tenant

User = get_user_model()

ANOMALIES = "/api/activities/telemetry/anomalies/"
INSIGHTS = "/api/activities/ai/insights/"
FEEDBACK = "/api/activities/beta-feedback/list/"


@override_settings(SECURE_SSL_REDIRECT=False)
class OperatorSummaryAccessTest(TestCase):
    def setUp(self):
        cache.clear()
        self.org_a = Tenant.objects.create(name="Org A")
        self.org_b = Tenant.objects.create(name="Org B")
        self.addCleanup(self._clear_stats)
        self._clear_stats()
        self.client = APIClient()
        self.rows = {}
        for name, tenant in (("a", self.org_a), ("b", self.org_b)):
            rider = self._user(f"rider-{name}", "ATHLETE", tenant)
            self.rows[name] = Activity.objects.create(
                user=rider,
                tenant=tenant,
                type="RUN",
                start_time=timezone.now(),
                distance=1000,
                is_verified=False,
                verification_score=0.1,
            ).id
            BetaFeedback.objects.create(user=rider, message=name)

    def _clear_stats(self):
        for tenant in (self.org_a, self.org_b):
            invalidate_dashboard_stats_cache(str(tenant.id))

    def _user(self, username, role, tenant):
        return User.objects.create_user(
            username=username, password="testpass123", role=role, tenant=tenant
        )

    def _get(self, url, role, tenant):
        username = f"{role}-{tenant and tenant.name}"
        user = User.objects.filter(username=username).first() or self._user(username, role, tenant)
        self.client.force_authenticate(user)
        return self.client.get(url)

    def test_accounts_without_operator_scope_get_403(self):
        for role, tenant in (
            ("ATHLETE", self.org_a),
            ("ATHLETE", None),
            ("SPONSOR", self.org_a),
            ("TENANT_ADMIN", None),
            ("TENANT_MODERATOR", None),
        ):
            for url in (ANOMALIES, INSIGHTS, FEEDBACK):
                with self.subTest(role=role, tenant=tenant, url=url):
                    self.assertEqual(self._get(url, role, tenant).status_code, 403)

    def test_operators_read_own_organisation(self):
        for role in ("TENANT_ADMIN", "TENANT_MODERATOR"):
            with self.subTest(role=role):
                anomalies = self._get(ANOMALIES, role, self.org_a).json()
                self.assertEqual([r["activity_id"] for r in anomalies], [self.rows["a"]])
                feedback = self._get(FEEDBACK, role, self.org_a).json()
                self.assertEqual([r["message"] for r in feedback], ["a"])
                insights = self._get(INSIGHTS, role, self.org_a).json()
                self.assertEqual(insights[2]["desc"], "1 total activities recorded")

    def test_platform_owner_reads_the_platform(self):
        anomalies = self._get(ANOMALIES, "GLOBAL_OWNER", None).json()
        self.assertEqual({r["activity_id"] for r in anomalies}, set(self.rows.values()))
        insights = self._get(INSIGHTS, "GLOBAL_OWNER", None).json()
        self.assertEqual(insights[2]["desc"], "2 total activities recorded")

    def test_cached_platform_summary_stays_with_the_platform_owner(self):
        set_cached_dashboard_stats({"total_activities": 99})
        owner = self._get(INSIGHTS, "GLOBAL_OWNER", None).json()
        self.assertEqual(owner[2]["desc"], "99 total activities recorded")
        operator = self._get(INSIGHTS, "TENANT_ADMIN", self.org_a).json()
        self.assertEqual(operator[2]["desc"], "1 total activities recorded")
        self.assertEqual(self._get(INSIGHTS, "ATHLETE", None).status_code, 403)

    def test_feedback_is_resolved_only_by_an_operator_with_scope(self):
        entry = BetaFeedback.objects.get(message="a")
        url = f"/api/activities/beta-feedback/{entry.id}/resolve/"
        for role, tenant, expected in (
            ("TENANT_ADMIN", None, 403),
            ("TENANT_ADMIN", self.org_b, 403),
            ("TENANT_ADMIN", self.org_a, 200),
        ):
            with self.subTest(tenant=tenant):
                self.client.force_authenticate(self._user(f"r-{tenant}", role, tenant))
                self.assertEqual(self.client.post(url).status_code, expected)
