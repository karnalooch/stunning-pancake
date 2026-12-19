"""One role scope for every live map endpoint."""

from unittest.mock import MagicMock, patch

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase, override_settings
from rest_framework.exceptions import PermissionDenied
from rest_framework.test import APIClient

from activities.live_map_rbac import resolve_live_map_scope
from activities.telemetry_shard import TelemetryShardRouter
from users.departments import Department
from users.models import Tenant

User = get_user_model()

BASE = "/api/activities/telemetry/live/"
VIEW = "zoom=14&bbox=20,51,22,53"
WINDOW = f"{VIEW}&from=2026-06-04T10:00:00Z&to=2026-06-04T10:30:00Z"
ENDPOINTS = (
    ("get", f"{BASE}?{VIEW}"),
    # detail=summary is refused with 400 once access is granted, so no stream opens.
    ("get", f"{BASE}stream/?{VIEW}&detail=summary"),
    ("get", f"{BASE}aggregate/?{VIEW}"),
    ("get", f"{BASE}replay/?{WINDOW}"),
    ("get", f"{BASE}replay/compare/?{WINDOW}"),
    ("post", f"{BASE}audit/"),
)


@override_settings(SECURE_SSL_REDIRECT=False)
class LiveMapAccessTest(TestCase):
    def setUp(self):
        self.org_a = Tenant.objects.create(name="Org A")
        self.org_b = Tenant.objects.create(name="Org B")
        self.client = APIClient()
        # The router keeps its Redis clients for the whole process; do not hand
        # the ones opened here to later tests that patch get_redis.
        self.addCleanup(TelemetryShardRouter.reset)
        positions = [
            {"deviceId": "a", "lat": 52.1, "lng": 21.1, "tenantId": str(self.org_a.id)},
            {"deviceId": "b", "lat": 52.1, "lng": 21.1, "tenantId": str(self.org_b.id)},
            {"deviceId": "unassigned", "lat": 52.1, "lng": 21.1},
        ]
        for target, value in (
            ("activities.services.TelemetryService.get_live_positions", (positions, {})),
            ("activities.services.TelemetryService.scan_all_live_positions", positions),
            ("activities.simulator_state.get_flagged_live_device_ids", ["a", "b"]),
            # Replay SQL needs TimescaleDB, which the test database does not have.
            ("activities.live_map_timescale.timescale_replay_available", False),
        ):
            mock = patch(target, return_value=value)
            mock.start()
            self.addCleanup(mock.stop)

    def _login(self, role, tenant):
        user = User.objects.create_user(
            username=f"{role}-{tenant and tenant.name}",
            password="testpass123",
            role=role,
            tenant=tenant,
        )
        self.client.force_authenticate(user)
        return user

    def _statuses(self):
        return {
            url: getattr(self.client, method)(url, format="json").status_code
            for method, url in ENDPOINTS
        }

    def _live(self, extra=""):
        body = self.client.get(f"{BASE}?{VIEW}{extra}").json()
        return {p["deviceId"] for p in body["positions"]}, body["meta"]

    def test_roles_without_live_map_access_get_403_everywhere(self):
        for role, tenant in (
            ("ATHLETE", self.org_a),
            ("ATHLETE", None),
            ("SPONSOR", self.org_a),
            ("TENANT_ADMIN", None),
            ("TENANT_MODERATOR", None),
        ):
            with self.subTest(role=role, tenant=tenant):
                self._login(role, tenant)
                self.assertEqual(set(self._statuses().values()), {403})

    def test_operators_keep_access_everywhere(self):
        for role, tenant in (
            ("GLOBAL_OWNER", None),
            ("TENANT_ADMIN", self.org_a),
            ("TENANT_MODERATOR", self.org_a),
        ):
            with self.subTest(role=role):
                self._login(role, tenant)
                self.assertEqual(list(self._statuses().values()), [200, 400, 200, 200, 200, 202])

    def test_organisation_operator_sees_only_own_organisation(self):
        self._login("TENANT_MODERATOR", self.org_a)
        for extra in ("", f"&tenant_id={self.org_b.id}"):
            devices, meta = self._live(extra)
            self.assertEqual(devices, {"a"})
            self.assertEqual(meta["flagged_device_ids"], ["a"])

    def test_platform_owner_sees_all_and_can_narrow(self):
        self._login("GLOBAL_OWNER", None)
        self.assertEqual(self._live()[0], {"a", "b", "unassigned"})
        self.assertEqual(self._live(f"&tenant_id={self.org_b.id}")[0], {"b"})

    def test_foreign_department_filter_is_ignored(self):
        foreign = Department.objects.create(name="Dept B", tenant=self.org_b)
        operator = self._login("TENANT_ADMIN", self.org_a)
        scope = resolve_live_map_scope(operator, {"department_id": str(foreign.id)})
        self.assertEqual(scope.tenant_id, str(self.org_a.id))
        self.assertIsNone(scope.department_id)


class LiveMapScopeWithoutOrganisationTest(SimpleTestCase):
    def test_missing_organisation_never_means_no_filter(self):
        for role in ("ATHLETE", "SPONSOR", "TENANT_ADMIN", "TENANT_MODERATOR", "", None):
            with self.subTest(role=role), self.assertRaises(PermissionDenied):
                resolve_live_map_scope(MagicMock(role=role, tenant_id=None), {})
