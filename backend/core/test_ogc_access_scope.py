"""Read scope of the OGC Moving Features endpoints."""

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


@override_settings(SECURE_SSL_REDIRECT=False)
class OgcPageParameterTest(TestCase):
    def test_out_of_range_offset_is_rejected(self):
        now = timezone.now()
        org = Tenant.objects.create(name="Org A")
        event = Event.objects.create(
            title="event",
            slug="event",
            status="ACTIVE",
            start_date=now - timedelta(days=1),
            end_date=now + timedelta(days=1),
            tenant_id=str(org.id),
        )
        client = APIClient()
        client.force_authenticate(
            User.objects.create_user(username="rider", password="testpass123", tenant=org)
        )
        url = f"/api/ogc/collections/event-{event.id}/items/"
        for value in (2**63 - 1, 2**63, 10**30):
            with self.subTest(value=value):
                self.assertEqual(client.get(url, {"offset": value}).status_code, 400)
                self.assertEqual(client.get(url, {"limit": value}).status_code, 200)
        self.assertEqual(client.get(url, {"offset": 1000}).status_code, 200)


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
        self.event_a = self._event("event-a", self.org_a)
        self.event_b = self._event("event-b", self.org_b)
        self.event_draft = self._event("event-draft", self.org_a, status="DRAFT")
        self.event_unassigned = self._event("event-unassigned", None)
        self.own = self._activity(self.rider)
        self.same_org = self._activity(self.colleague)
        self.other_org = self._activity(self.outsider)
        self.client = APIClient()

    def _event(self, slug, tenant, status="ACTIVE"):
        return Event.objects.create(
            title=slug,
            slug=slug,
            status=status,
            start_date=self.now - timedelta(days=1),
            end_date=self.now + timedelta(days=1),
            tenant_id=str(tenant.id) if tenant else None,
        )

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

    def _page(self, user, event=None, **params):
        self.client.force_authenticate(user)
        event = event or self.event_a
        return self.client.get(f"/api/ogc/collections/event-{event.id}/items/", params)

    def _items(self, user, event=None, **params):
        response = self._page(user, event, **params)
        self.assertEqual(response.status_code, 200)
        return [feature["id"] for feature in response.data["features"]]

    def _item_status(self, user, activity, event=None):
        self.client.force_authenticate(user)
        event = event or self.event_a
        return self.client.get(
            f"/api/ogc/collections/event-{event.id}/items/{activity.id}/"
        ).status_code

    def _collections(self, user):
        self.client.force_authenticate(user)
        response = self.client.get("/api/ogc/collections/")
        self.assertEqual(response.status_code, 200)
        return [collection["id"] for collection in response.data["collections"]]

    def test_rider_lists_only_own_activities(self):
        self.assertEqual(self._items(self.rider), [str(self.own.id)])
        self.assertEqual(self._items(self.outsider, self.event_b), [str(self.other_org.id)])

    def test_rider_reads_only_own_item(self):
        self.assertEqual(self._item_status(self.rider, self.own), 200)
        self.assertEqual(self._item_status(self.rider, self.same_org), 404)
        self.assertEqual(self._item_status(self.rider, self.other_org), 404)

    def test_sponsor_has_the_same_scope_as_a_rider(self):
        sponsor = self._user("sponsor", self.org_a, role="SPONSOR")
        self.assertEqual(self._items(sponsor), [])
        self.assertEqual(self._item_status(sponsor, self.same_org), 404)

    def test_tenant_admin_reads_own_organisation(self):
        admin = self._user("admin", self.org_a, role="TENANT_ADMIN")
        self.assertEqual(self._items(admin), [str(self.own.id), str(self.same_org.id)])
        self.assertEqual(self._item_status(admin, self.same_org), 200)
        self.assertEqual(self._item_status(admin, self.other_org), 404)

    def test_global_owner_keeps_platform_scope(self):
        owner = self._user("owner", None, role="GLOBAL_OWNER")
        self.assertEqual(len(self._items(owner)), 3)
        self.assertEqual(self._item_status(owner, self.other_org), 200)

    def test_collections_are_published_events_of_own_organisation(self):
        expected_a = [f"event-{self.event_a.id}"]
        admin = self._user("admin", self.org_a, role="TENANT_ADMIN")
        owner = self._user("owner", None, role="GLOBAL_OWNER")
        self.assertEqual(self._collections(self.rider), expected_a)
        self.assertEqual(self._collections(admin), expected_a)
        self.assertEqual(self._collections(self.outsider), [f"event-{self.event_b.id}"])
        self.assertEqual(
            self._collections(owner),
            [f"event-{e.id}" for e in (self.event_unassigned, self.event_b, self.event_a)],
        )

    def test_collection_outside_scope_is_not_found(self):
        for event in (self.event_b, self.event_draft, self.event_unassigned):
            with self.subTest(event=event.slug):
                self.assertEqual(self._page(self.rider, event).status_code, 404)
                self.assertEqual(self._item_status(self.rider, self.own, event), 404)

    def test_account_without_organisation_has_no_collections(self):
        for role in ("TENANT_ADMIN", "ATHLETE"):
            with self.subTest(role=role):
                user = self._user(f"unassigned-{role}", None, role=role)
                self.assertEqual(self._collections(user), [])
                self.assertEqual(self._page(user).status_code, 404)
                self.assertEqual(self._item_status(user, self.own), 404)

    def test_pages_follow_one_stable_order(self):
        earlier = self._activity(self.rider)
        Activity.objects.filter(pk=earlier.pk).update(start_time=self.now - timedelta(hours=3))
        later = self._activity(self.rider)
        expected = [str(a.id) for a in (earlier, self.own, later)]

        self.assertEqual(self._items(self.rider), expected)
        pages = [self._items(self.rider, limit=1, offset=i) for i in range(4)]
        self.assertEqual(pages, [[expected[0]], [expected[1]], [expected[2]], []])

    def test_invalid_page_parameters_are_rejected(self):
        for params in ({"limit": -1}, {"offset": -1}, {"limit": "x"}, {"offset": ""}):
            with self.subTest(params=params):
                self.assertEqual(self._page(self.rider, **params).status_code, 400)
