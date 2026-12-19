"""Read scope of the OGC Moving Features endpoints: own activities only."""

from datetime import timedelta
from unittest import skipUnless

from django.contrib.auth import get_user_model
from django.contrib.gis.geos import LineString
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from activities.models import Activity
from events.models import Event
from users.models import Tenant

User = get_user_model()

# run_pytest.py replaces GEOS with stubs that cannot round-trip a route; the
# PostGIS suite (manage.py test) runs these for real.
REAL_GEOS = LineString.__module__.startswith("django.")


@skipUnless(REAL_GEOS, "needs real GEOS/PostGIS geometry")
@override_settings(SECURE_SSL_REDIRECT=False)
class OgcActivityScopeTest(TestCase):
    def setUp(self):
        self.now = timezone.now()
        self.org_a = Tenant.objects.create(name="Org A")
        self.org_b = Tenant.objects.create(name="Org B")
        self.rider = self._user("rider", self.org_a)
        self.colleague = self._user("colleague", self.org_a)
        self.outsider = self._user("outsider", self.org_b)
        self.event = Event.objects.create(
            title="Event",
            slug="event",
            start_date=self.now - timedelta(days=1),
            end_date=self.now + timedelta(days=1),
            tenant_id=str(self.org_a.id),
        )
        self.own = self._activity(self.rider)
        self.same_org = self._activity(self.colleague)
        self.other_org = self._activity(self.outsider)
        self.client = APIClient()

    def _user(self, username, tenant, role="ATHLETE"):
        return User.objects.create_user(
            username=username, password="testpass123", role=role, tenant=tenant
        )

    def _activity(self, user):
        return Activity.objects.create(
            user=user,
            tenant=user.tenant,
            type="BIKE",
            start_time=self.now - timedelta(hours=1),
            end_time=self.now,
            is_verified=True,
            route_path=LineString([(21.0, 52.0), (21.01, 52.01)], srid=4326),
        )

    def _items(self, user, **params):
        self.client.force_authenticate(user)
        response = self.client.get(f"/api/ogc/collections/event-{self.event.id}/items/", params)
        self.assertEqual(response.status_code, 200)
        return {feature["id"] for feature in response.data["features"]}

    def _item_status(self, user, activity):
        self.client.force_authenticate(user)
        return self.client.get(
            f"/api/ogc/collections/event-{self.event.id}/items/{activity.id}/"
        ).status_code

    def test_rider_lists_only_own_activities(self):
        self.assertEqual(self._items(self.rider), {str(self.own.id)})
        self.assertEqual(self._items(self.outsider), {str(self.other_org.id)})

    def test_pages_are_counted_inside_own_scope(self):
        self.assertEqual(self._items(self.outsider, limit=1), {str(self.other_org.id)})
        self.assertEqual(self._items(self.outsider, limit=1, offset=1), set())

    def test_rider_reads_only_own_item(self):
        self.assertEqual(self._item_status(self.rider, self.own), 200)
        self.assertEqual(self._item_status(self.rider, self.same_org), 404)
        self.assertEqual(self._item_status(self.rider, self.other_org), 404)

    def test_sponsor_has_no_wider_scope_than_a_rider(self):
        sponsor = self._user("sponsor", self.org_a, role="SPONSOR")
        self.assertEqual(self._items(sponsor), set())
        self.assertEqual(self._item_status(sponsor, self.same_org), 404)

    def test_tenant_admin_stays_inside_own_organisation(self):
        admin = self._user("admin", self.org_a, role="TENANT_ADMIN")
        self.assertEqual(self._items(admin), {str(self.own.id), str(self.same_org.id)})
        self.assertEqual(self._item_status(admin, self.same_org), 200)
        self.assertEqual(self._item_status(admin, self.other_org), 404)

    def test_tenant_role_without_organisation_reads_nothing(self):
        admin = self._user("unassigned", None, role="TENANT_ADMIN")
        self.assertEqual(self._items(admin), set())
        self.assertEqual(self._item_status(admin, self.own), 404)

    def test_global_owner_keeps_platform_scope(self):
        owner = self._user("owner", None, role="GLOBAL_OWNER")
        self.assertEqual(len(self._items(owner)), 3)
        self.assertEqual(self._item_status(owner, self.other_org), 200)
