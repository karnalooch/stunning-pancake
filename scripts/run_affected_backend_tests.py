#!/usr/bin/env python3
"""Execute backend domain suites from the T94 affected-test plan."""

from __future__ import annotations

import argparse
import json
import subprocess
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
BACKEND_ROOT = REPO_ROOT / "backend"

SIMULATOR_LIGHT = (
    "activities/test_simulator_authority.py",
    "activities/test_simulator_backpressure.py",
    "activities/test_simulator_status_views.py",
    "activities/test_simulator_routing.py",
    "activities/test_simulator_operational_gate.py",
)

BACKEND_SUITE_TESTS = {
    "activity_durability": (
        "activities/test_durable_finalization_p3.py",
        "activities/test_p3_activity_read_scope.py",
        "activities/test_p3_tenant_activity_create.py",
        "activities/test_route_sync.py",
        "activities/test_telemetry_shard.py",
        "activities/test_telemetry_token_view.py",
        "activities/tests/test_t74_idempotency.py",
    ),
    "tenant_security": (
        "activities/test_tenant_moderator_scope.py",
        "activities/test_moderation_tenant_scope.py",
        "activities/test_heatmap_tenant_scope.py",
        "activities/test_p3_activity_read_scope.py",
        "activities/test_p3_tenant_activity_create.py",
        "clubs/test_p3_tenant_scope.py",
        "users/test_department_tenant_scope.py",
        "users/test_p3_profile_tenant_guard.py",
    ),
    "gpx_data": (
        "activities/test_gpx_export.py",
        "activities/test_gpx_forensics.py",
        "activities/test_gpx_storage.py",
    ),
    "live_map": (
        "activities/test_live_map_aggregate.py",
        "activities/test_live_map_api.py",
        "activities/test_live_map_audit.py",
        "activities/test_live_map_read_policy.py",
        "activities/test_live_map_replay.py",
        "activities/test_live_map_webhooks.py",
    ),
    "data_lifecycle": (
        "users/test_data_lifecycle.py",
        "users/test_export.py",
        "activities/test_wipe_flow.py",
        "activities/test_wipe_state.py",
    ),
    "users_domain": (
        "users/test_admin.py",
        "users/test_audit_log_integrity.py",
        "users/test_data_lifecycle.py",
        "users/test_department_tenant_scope.py",
        "users/test_export.py",
        "users/test_p3_profile_tenant_guard.py",
        "users/test_rbac.py",
    ),
    "clubs_domain": (
        "clubs/test_p3_tenant_scope.py",
    ),
    "rewards_domain": (
        "rewards/test_pools.py",
        "rewards/tests/test_sponsor_scope.py",
        "rewards/tests/test_t74_idempotency.py",
    ),
    "events_domain": (
        "events/test_access_event_by_role.py",
        "events/test_event_burst.py",
        "events/test_event_join_leave.py",
        "events/test_event_ranking.py",
        "events/test_event_refusals.py",
        "events/test_event_ride_date.py",
        "events/test_event_scope.py",
        "events/test_session_start_identity.py",
        "events/tests.py",
    ),
    "wearables": (
        "activities/test_wearables.py",
    ),
    "activities_general": (
        "activities/test_gps_signal_processing.py",
        "activities/test_leaderboard_credit.py",
        "activities/test_tasks.py",
    ),
}


# The names pytest looks for, as in backend/pyproject.toml.
TEST_FILE_NAMES = ("tests.py", "test_*.py", "*_tests.py")

# Named like tests, but run by hand. `run_tests.py` starts `manage.py test` and replaces
# GDAL with a mock when imported; the other one talks to a running server.
NOT_TEST_FILES = {"run_tests.py", "test_live_simulation.py"}


def all_test_files(root: Path = BACKEND_ROOT) -> list[str]:
    """Every backend test file, read from the disk: a new one needs no list."""
    found = {
        path.relative_to(root).as_posix()
        for name in TEST_FILE_NAMES
        for path in root.rglob(name)
        if not any(part.startswith(".") or part in {"venv", "node_modules"} for part in path.parts)
    }
    return sorted(found - NOT_TEST_FILES)


def _backend_relative(path: str) -> str:
    return path[len("backend/") :] if path.startswith("backend/") else path


def _dedupe(items):
    return list(dict.fromkeys(items))


def real_database_command(paths, *options: str) -> list[str]:
    """Pytest on the real PostGIS. DEBUG=1, because without it each request is sent to https."""
    return ["env", "DEBUG=1", "python", "-m", "pytest", *paths, *options]


def commands_for_plan(plan: dict[str, Any]) -> list[list[str]]:
    backend = plan.get("backend", {})
    mode = backend.get("mode", "full")

    if mode == "skip":
        return []

    if mode == "full":
        return [
            ["python", "run_pytest.py", *SIMULATOR_LIGHT, "-m", "simulator_light", "-v"],
            ["python", "-m", "pytest", "test_rls.py", "-v"],
            # `manage.py test` collects only TestCase classes, so pytest runs every file.
            real_database_command(
                (path for path in all_test_files() if path != "test_rls.py"),
                # Cancels the -q of pyproject.toml, so the log names every file that ran.
                "-v",
                "--durations=15",
            ),
        ]

    if mode != "domain":
        return commands_for_plan({"backend": {"mode": "full"}})

    suites = backend.get("mandatorySuites", [])
    # A file from NOT_TEST_FILES mocks GDAL for the whole process when pytest imports it.
    direct = [
        path
        for path in (_backend_relative(p) for p in backend.get("directTests", []))
        if path not in NOT_TEST_FILES
    ]

    regular_tests: list[str] = list(direct)
    need_simulator = False
    need_rls = False

    for suite in suites:
        if suite == "simulator_light":
            need_simulator = True
        elif suite == "rls":
            need_rls = True
        elif suite in BACKEND_SUITE_TESTS:
            regular_tests.extend(BACKEND_SUITE_TESTS[suite])
        else:
            # Unknown suite cannot safely narrow.
            return commands_for_plan({"backend": {"mode": "full"}})

    commands: list[list[str]] = []
    if need_simulator:
        commands.append(
            ["python", "run_pytest.py", *SIMULATOR_LIGHT, "-m", "simulator_light", "-v"]
        )
    if need_rls:
        commands.append(["python", "-m", "pytest", "test_rls.py", "-v"])

    regular_tests = _dedupe(regular_tests)
    if regular_tests:
        commands.append(real_database_command(regular_tests, "-v", "--durations=15"))

    if not commands:
        return commands_for_plan({"backend": {"mode": "full"}})
    return commands


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--plan", required=True)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    plan = json.loads(Path(args.plan).read_text(encoding="utf-8"))
    commands = commands_for_plan(plan)

    if not commands:
        print("affected-backend: SKIP (no backend runtime impact)")
        return 0

    print(f"affected-backend: executing {len(commands)} command(s)")
    for command in commands:
        print("  + " + " ".join(command))
        if args.dry_run:
            continue
        proc = subprocess.run(command, cwd=BACKEND_ROOT, check=False)
        if proc.returncode != 0:
            return proc.returncode
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
