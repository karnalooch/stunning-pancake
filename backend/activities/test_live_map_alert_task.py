"""The alert detector runs every minute: it must not send anything to riders."""

from unittest.mock import patch

import pytest

from activities.tasks import evaluate_live_map_alerts
from users.models import Tenant, User

pytestmark = pytest.mark.django_db


def test_the_alert_task_sends_no_push_to_riders():
    tenant = Tenant.objects.create(name="Tenant A")
    User.objects.create_user(username="rider", password="x", role="ATHLETE", tenant=tenant)

    with (
        patch("activities.live_map_alerts.evaluate_all_tenant_alerts", return_value={"fired": 0}),
        patch("users.push_tasks.send_quest_push.delay") as later,
        patch("users.push_tasks.send_expo_notifications") as now,
    ):
        assert evaluate_live_map_alerts() == {"fired": 0}

    later.assert_not_called()
    now.assert_not_called()
