"""The anti-cheat setting is one for the platform: who may change it and to what."""

import json
import os
import uuid
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from unittest.mock import patch

import pytest
from django.db import DatabaseError
from rest_framework.test import APIClient

from activities import anti_cheat_config
from activities.anti_cheat_config import ConfigUnavailable, read_config
from core.fake_redis import FakeRedis
from core.redis_cluster import READ_PRIMARY_SCRIPT, SET_IF_UNCHANGED_SCRIPT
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


KEY = "telemetry:config"
SEEN = {**VALID, "version": 0}
INTENT, RESULT = "ANTI_CHEAT_CONFIG_INTENT", "ANTI_CHEAT_CONFIG_RESULT"


class Store(FakeRedis):
    """FakeRedis that can fail around the write."""

    def __init__(self):
        super().__init__()
        self.before_write = self.after_write = None

    def primary(self, key):
        return FakeRedis.get(self, key)

    def eval(self, script, numkeys, *args):
        if script == READ_PRIMARY_SCRIPT:
            return self.primary(args[0])
        writing = script == SET_IF_UNCHANGED_SCRIPT
        if writing and self.before_write:
            self.before_write()
        result = super().eval(script, numkeys, *args)
        if writing and self.after_write:
            self.after_write()
        return result

    def stored(self):
        raw = super().get(KEY)
        return raw and {key: json.loads(raw)[key] for key in DEFAULTS}


@pytest.fixture
def redis():
    store = Store()
    with patch("core.redis_cluster.get_redis", return_value=store):
        yield store


def outcomes():
    return [row.details["outcome"] for row in AuditLog.objects.filter(action=RESULT)]


def test_platform_owner_saves_only_the_known_values(redis):
    response = _client("GLOBAL_OWNER").post(URL, {**SEEN, "extra": 1}, format="json")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "config": VALID, "version": 1}
    assert set(json.loads(redis.get(KEY))) == {*DEFAULTS, "version", "change"}
    assert redis.stored() == VALID


@pytest.mark.parametrize("role", ["TENANT_ADMIN", "TENANT_MODERATOR", "ATHLETE"])
def test_other_roles_cannot_save(redis, role):
    assert _client(role).post(URL, SEEN, format="json").status_code == 403
    assert redis.stored() is None


@pytest.mark.parametrize(
    "body",
    [
        {**SEEN, "brouterCutoff": 0.9},
        {**SEEN, "brouterCutoff": 3.1},
        {**SEEN, "mlSensitivity": -1},
        {**SEEN, "mlSensitivity": "0.8"},
        {**SEEN, "mlSensitivity": True},
        {**SEEN, "autoBan": "false"},
        {**SEEN, "autoBan": None},
        {"autoBan": False, "version": 0},
        [SEEN],
        VALID,
        {**SEEN, "version": "0"},
    ],
)
def test_nonsense_is_refused(redis, body):
    assert _client("GLOBAL_OWNER").post(URL, body, format="json").status_code == 400
    assert redis.stored() is None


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
    if stored is not None:
        redis.set(KEY, stored)

    assert _client("GLOBAL_OWNER").get(URL).json() == {**expected, "version": 0}
    assert read_config() == expected


@pytest.mark.parametrize("role", ["TENANT_ADMIN", "TENANT_MODERATOR"])
def test_operators_of_an_organisation_read(redis, role):
    assert _client(role).get(URL).status_code == 200


@pytest.mark.parametrize("role", ["ATHLETE", "SPONSOR"])
def test_other_roles_cannot_read(redis, role):
    assert _client(role).get(URL).status_code == 403


def test_an_unreachable_store_is_said_on_read_and_write(redis):
    client = _client("GLOBAL_OWNER")

    with patch("core.redis_cluster.get_redis", side_effect=ConnectionError):
        assert client.get(URL).status_code == 503
        assert client.post(URL, SEEN, format="json").status_code == 503
        with pytest.raises(ConfigUnavailable):
            read_config()
    assert not AuditLog.objects.filter(action__in=[INTENT, RESULT]).exists()


def test_the_intent_is_there_before_the_write_and_the_result_after(redis):
    seen = []
    redis.before_write = lambda: seen.extend(
        AuditLog.objects.values_list("action", flat=True).filter(action__in=[INTENT, RESULT])
    )

    _client("GLOBAL_OWNER").post(URL, {**DEFAULTS, "autoBan": False, "version": 0}, format="json")

    assert seen == [INTENT]
    row = AuditLog.objects.get(action=INTENT)
    assert row.impersonator.username == "u"
    assert row.timestamp is not None
    assert row.details["changes"] == {"autoBan": {"from": True, "to": False}}
    assert outcomes() == ["applied"]


def _without_the_row(action):
    """The database fails for the audit rows of one action only."""
    create = AuditLog.objects.create

    def fail(**fields):
        if fields["action"] == action:
            raise DatabaseError
        return create(**fields)

    return patch.object(AuditLog.objects, "create", side_effect=fail)


def test_without_the_intent_nothing_is_written(redis):
    with _without_the_row(INTENT):
        response = _client("GLOBAL_OWNER").post(URL, SEEN, format="json")

    assert response.status_code == 503
    assert redis.stored() is None


def test_a_failed_result_commit_after_the_write_leaves_the_intent(redis):
    with _without_the_row(RESULT):
        response = _client("GLOBAL_OWNER").post(URL, SEEN, format="json")

    assert response.status_code == 200
    assert redis.stored() == VALID
    assert AuditLog.objects.filter(action=INTENT).count() == 1
    assert outcomes() == []


def _timeout():
    raise TimeoutError


def test_a_timeout_after_the_write_is_settled_by_reading_back(redis):
    redis.after_write = _timeout

    response = _client("GLOBAL_OWNER").post(URL, SEEN, format="json")

    assert response.status_code == 200
    assert redis.stored() == VALID
    assert outcomes() == ["applied"]


@pytest.mark.parametrize("readback_fails", [True, False], ids=["no readback", "not there"])
def test_an_unanswered_write_that_cannot_be_confirmed_is_unknown(redis, readback_fails):
    def fail():
        if readback_fails:
            redis.after_write = None
            redis.eval = lambda *args: _timeout()
        _timeout()

    redis.before_write = fail

    response = _client("GLOBAL_OWNER").post(URL, SEEN, format="json")

    assert response.status_code == 503
    assert response.json()["outcome"] == "unknown"
    assert outcomes() == ["unknown"]


def test_a_second_tab_with_an_old_version_is_refused(redis):
    client = _client("GLOBAL_OWNER")

    assert client.post(URL, SEEN, format="json").status_code == 200
    second = client.post(URL, {**DEFAULTS, "brouterCutoff": 2.5, "version": 0}, format="json")

    assert second.status_code == 409
    assert redis.stored() == VALID
    assert AuditLog.objects.filter(action=INTENT).count() == 1


def test_a_write_between_the_read_and_the_write_wins_once(redis):
    other = json.dumps({**DEFAULTS, "version": 1, "change": "other"})
    redis.before_write = lambda: redis.set(KEY, other)

    response = _client("GLOBAL_OWNER").post(URL, SEEN, format="json")

    assert response.status_code == 409
    assert redis.get(KEY) == other
    assert outcomes() == ["conflict"]


def test_of_two_writes_at_once_redis_takes_one():
    import redis as redis_py

    client = redis_py.from_url(os.environ["REDIS_URL"], decode_responses=True)
    try:
        client.ping()
    except redis_py.RedisError:
        pytest.skip("needs a Redis server")
    key = f"test:anti-cheat:{uuid.uuid4().hex}"
    start = Barrier(2)

    def write(value):
        start.wait()
        return anti_cheat_config._set_if_unchanged(raw, value)

    with (
        patch("core.redis_cluster.get_redis", return_value=client),
        patch.object(anti_cheat_config, "KEY", key),
    ):
        try:
            for raw in (None, "first"):
                if raw:
                    client.set(key, raw)
                with ThreadPoolExecutor(2) as pool:
                    taken = list(pool.map(write, ["a", "b"]))
                assert sorted(taken) == [False, True]
                assert anti_cheat_config._read_primary() == ["a", "b"][taken.index(True)]
        finally:
            client.delete(key)


def test_a_replica_that_is_behind_is_not_asked(redis):
    off = {**DEFAULTS, "autoBan": False}
    redis.set(KEY, json.dumps({**off, "version": 1}))
    # A plain GET may be answered by a replica, which still has the setting from before.
    redis.get = lambda key: json.dumps({**DEFAULTS, "version": 0})

    assert read_config() == off
    assert _client("GLOBAL_OWNER").get(URL).json() == {**off, "version": 1}


def test_saving_the_same_values_is_not_a_change(redis):
    body = {**DEFAULTS, "version": 0}

    assert _client("GLOBAL_OWNER").post(URL, body, format="json").status_code == 200
    assert redis.stored() is None
    assert not AuditLog.objects.filter(action__in=[INTENT, RESULT]).exists()
