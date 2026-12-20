"""The tests refuse to run against a Redis or a database somebody else uses."""

import socket

import pytest

from conftest import foreign_services


@pytest.fixture
def listening():
    with socket.create_server(("127.0.0.1", 0)) as server:
        yield f"127.0.0.1:{server.getsockname()[1]}"


def test_a_service_that_answers_is_refused(listening):
    env = {
        "REDIS_URL": f"redis://:secret@{listening}/15",
        "DATABASE_URL": f"postgres://u:secret@{listening}/x",
    }
    found = foreign_services(env)
    assert found == [f"REDIS_URL ({listening})", f"DATABASE_URL ({listening})"]


def test_ci_and_services_started_for_the_tests_are_allowed(listening):
    env = {"REDIS_URL": f"redis://{listening}/0"}
    assert foreign_services({**env, "CI": "true"}) == []
    assert foreign_services({**env, "PYTEST_ALLOW_SHARED_REDIS": "1"}) == []


def test_an_address_where_nothing_listens_is_allowed():
    assert (
        foreign_services(
            {"REDIS_URL": "redis://127.0.0.1:1/15", "DATABASE_URL": "sqlite:///:memory:"}
        )
        == []
    )
    assert foreign_services({}) == []
