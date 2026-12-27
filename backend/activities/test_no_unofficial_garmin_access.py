"""Guard (#706, #954): no Garmin connection of any kind in the server or the apps.

No password login, upload, temporary mailbox, unofficial address, placeholder token or
connector route. The load simulator in the panel creates local test rides and is allowed.
"""

import re
from pathlib import Path
from unittest.mock import patch

import pytest
from django.urls import Resolver404, resolve
from rest_framework.test import APIRequestFactory, force_authenticate

from activities.admin_views import GarminSimulateView

REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_ROOT = REPO_ROOT / "backend"

FORBIDDEN = re.compile(
    r"garminconnect|\bgarth\b|garmin_upload|garmin_mailtm|GarminUploadService"
    r"|mail\.tm|mailtm|sso\.garmin\.com|garmin-generate-emails|generateGarminEmails"
    r"|connectapi\.garmin\.com|oauthConfirm|oauth-service|activitylist-service"
    r"|mock_garmin|GARMIN_CLIENT|GARMIN_REDIRECT|wearables/(?:garmin|sync)",
    re.IGNORECASE,
)
SOURCE_SUFFIXES = {".py", ".ts", ".tsx", ".js", ".json", ".toml", ".yml", ".yaml", ".txt"}
SOURCE_ROOTS = ("backend", "telemetry", "admin/src", "mobile/src", "packages", "infrastructure")
SKIPPED_DIRS = {"node_modules", "__pycache__", ".venv", "venv", "dist", "build", "staticfiles"}


def _is_test(path: Path) -> bool:
    return path.name.startswith("test_") or ".test." in path.name


def _source_files():
    for root in SOURCE_ROOTS:
        for path in (REPO_ROOT / root).rglob("*"):
            relative = path.relative_to(REPO_ROOT)
            if SKIPPED_DIRS.intersection(relative.parts) or _is_test(path):
                continue
            if path.is_file() and (path.suffix in SOURCE_SUFFIXES or ".env" in path.name):
                yield relative, path.read_text(encoding="utf-8", errors="ignore")
    yield Path(".env.example"), (REPO_ROOT / ".env.example").read_text(encoding="utf-8")


def test_removed_access_paths_are_not_referenced():
    hits = [
        f"{relative.as_posix()}: {match.group(0)}"
        for relative, text in _source_files()
        if (match := FORBIDDEN.search(text))
    ]
    assert hits == []


def test_stored_garmin_passwords_have_no_new_readers_or_writers():
    users = {
        path.relative_to(BACKEND_ROOT).as_posix()
        for path in BACKEND_ROOT.rglob("*.py")
        if "migrations" not in path.parts
        and not _is_test(path)
        and "GarminSimulatorCredential" in path.read_text(encoding="utf-8", errors="ignore")
    }
    # The model keeps the retained rows; the owner-approved wipe deletes them.
    assert users == {"activities/models.py", "activities/wipe_tasks.py"}


def test_temporary_mailbox_endpoint_is_gone():
    with pytest.raises(Resolver404):
        resolve("/api/activities/admin/garmin-generate-emails/")


@pytest.mark.parametrize("user_count", (0, 51, "many"))
def test_simulation_rejects_user_count_out_of_range(user_count):
    response, delay = _start_simulation({"user_count": user_count})
    assert response.status_code == 400
    delay.assert_not_called()


def test_simulation_needs_no_accounts_and_passes_none_on():
    response, delay = _start_simulation(
        {
            "user_count": 3,
            "schedule": {"weekday_rides": 2},
            "credentials": [{"email": "rider@example.com", "password": "secret"}],
        }
    )
    assert response.status_code == 200
    assert response.data["total_rides"] == 9
    delay.assert_called_once_with({"weekday_rides": 2, "user_count": 3}, [])


def _start_simulation(body):
    from types import SimpleNamespace

    request = APIRequestFactory().post("/garmin-simulate/", body, format="json")
    force_authenticate(request, user=SimpleNamespace(is_authenticated=True, role="GLOBAL_OWNER"))
    with (
        patch.object(GarminSimulateView, "throttle_classes", []),
        patch("activities.garmin_simulator.get_garmin_batch_state", return_value={}),
        patch("activities.garmin_simulator.is_garmin_batch_lock_held", return_value=False),
        patch("activities.admin_views.schedule_garmin_rides.delay") as delay,
    ):
        response = GarminSimulateView.as_view()(request)
    return response, delay
