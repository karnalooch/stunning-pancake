"""The anti-cheat setting is one for the platform: who may change it and to what."""

import json
from unittest.mock import patch

import pytest
from rest_framework.test import APIClient

from activities.anti_cheat_config import ConfigUnavailable, read_config
from users.models import AuditLog, Tenant, User

pytestmark = pytest.mark.django_db

URL = "/api/activities/telemetry/config/"
VALID = {"brouterCutoff": 2.0, "mlSensitivity": 0.5, "autoBan": False}
DEFAULTS = {"brouterCutoff": 1.5, "mlSensitivity": 0.8, "autoBan": True}


def _client(role):
    tenant = None if role == "GLOBAL_OWNER" else Tenant.objects.create(name="T", is_active=True)
    client = APIClient()
    client.force_authenticate(
        user=User.objects.create_user(username="u", password="x", role=role, tenant=tenant)
    )
    return client


@pytest.fixture
def redis():
    with patch("core.redis_cluster.get_redis") as get_redis:
        get_redis.return_value.get.return_value = None
        yield get_redis.return_value


def test_platform_owner_saves_only_the_known_values(redis):
    response = _client("GLOBAL_OWNER").post(URL, {**VALID, "extra": 1}, format="json")

    assert response.status_code == 200
    redis.set.assert_called_once_with("telemetry:config", json.dumps(VALID))


@pytest.mark.parametrize("role", ["TENANT_ADMIN", "TENANT_MODERATOR", "ATHLETE"])
def test_other_roles_cannot_save(redis, role):
    assert _client(role).post(URL, VALID, format="json").status_code == 403
    redis.set.assert_not_called()


@pytest.mark.parametrize(
    "body",
    [
        {**VALID, "brouterCutoff": 0.9},
        {**VALID, "brouterCutoff": 3.1},
        {**VALID, "mlSensitivity": -1},
        {**VALID, "mlSensitivity": "0.8"},
        {**VALID, "mlSensitivity": True},
        {**VALID, "autoBan": "false"},
        {**VALID, "autoBan": None},
        {"autoBan": False},
        [VALID],
    ],
)
def test_nonsense_is_refused(redis, body):
    assert _client("GLOBAL_OWNER").post(URL, body, format="json").status_code == 400
    redis.set.assert_not_called()


@pytest.mark.parametrize(
    "stored, expected",
    [
        (None, DEFAULTS),
        ("not json", DEFAULTS),
        ("[1]", DEFAULTS),
        (json.dumps(VALID), VALID),
        (json.dumps({**VALID, "brouterCutoff": 99}), {**VALID, "brouterCutoff": 1.5}),
    ],
)
def test_reading_gives_a_complete_sensible_config(redis, stored, expected):
    redis.get.return_value = stored

    assert _client("GLOBAL_OWNER").get(URL).json() == expected


@pytest.mark.parametrize("role", ["TENANT_ADMIN", "TENANT_MODERATOR"])
def test_operators_of_an_organisation_read(redis, role):
    assert _client(role).get(URL).status_code == 200


@pytest.mark.parametrize("role", ["ATHLETE", "SPONSOR"])
def test_other_roles_cannot_read(redis, role):
    assert _client(role).get(URL).status_code == 403


def test_an_unreachable_store_is_said_on_read_and_write(redis):
    redis.get.side_effect = ConnectionError
    client = _client("GLOBAL_OWNER")

    assert client.get(URL).status_code == 503
    assert client.post(URL, VALID, format="json").status_code == 503
    redis.set.assert_not_called()
    with pytest.raises(ConfigUnavailable):
        read_config()


def test_a_failed_save_is_said_and_not_audited_as_a_change(redis):
    redis.set.side_effect = ConnectionError

    assert _client("GLOBAL_OWNER").post(URL, VALID, format="json").status_code == 503
    assert not AuditLog.objects.filter(action="ANTI_CHEAT_CONFIG_CHANGE").exists()


def test_a_change_is_audited_with_who_and_both_values(redis):
    client = _client("GLOBAL_OWNER")

    client.post(URL, {**DEFAULTS, "autoBan": False}, format="json")

    row = AuditLog.objects.get(action="ANTI_CHEAT_CONFIG_CHANGE")
    assert row.impersonator.username == "u"
    assert row.timestamp is not None
    assert row.details == {"changes": {"autoBan": {"from": True, "to": False}}}


def test_saving_the_same_values_is_not_a_change(redis):
    assert _client("GLOBAL_OWNER").post(URL, DEFAULTS, format="json").status_code == 200
    assert not AuditLog.objects.filter(action="ANTI_CHEAT_CONFIG_CHANGE").exists()
