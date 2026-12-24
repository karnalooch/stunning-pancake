from __future__ import annotations

import itertools
import json
import subprocess
import tempfile
import unittest
from pathlib import Path

from scripts.plan_affected_tests import build_plan, plan_from_files

COMPONENTS = ("mobile", "backend", "telemetry", "admin")


class AffectedTestPlannerTests(unittest.TestCase):
    def test_docs_only_skips_runtime_tests(self):
        plan = plan_from_files(["docs/backend/API.md"])
        self.assertEqual(plan["risk"], "R0")
        self.assertEqual(plan["mobile"]["mode"], "skip")
        self.assertEqual(plan["backend"]["mode"], "skip")
        self.assertTrue(plan["lanes"]["docs_policy"])
        self.assertFalse(plan["lanes"]["python"])
        self.assertFalse(plan["lanes"]["javascript"])
        self.assertFalse(plan["lanes"]["mobile_native"])

    def test_mobile_leaf_uses_related_tests(self):
        plan = plan_from_files(["mobile/src/components/MetricStrip.tsx"])
        self.assertEqual(plan["mobile"]["mode"], "related")
        self.assertIn("mobile/src/components/MetricStrip.tsx", plan["mobile"]["relatedFiles"])
        self.assertFalse(plan["fullFallback"])

    def test_mobile_service_code_uses_js_lane_without_visual_lane(self):
        plan = plan_from_files(["mobile/src/services/gpsActivityQueue.ts"])
        self.assertTrue(plan["lanes"]["javascript"])
        self.assertTrue(plan["lanes"]["mobile_runtime"])
        self.assertFalse(plan["lanes"]["visual"])
        self.assertFalse(plan["lanes"]["mobile_assets"])

    def test_mobile_ui_code_uses_js_and_visual_lanes(self):
        plan = plan_from_files(["mobile/src/screens/HomeScreen.tsx"])
        self.assertTrue(plan["lanes"]["javascript"])
        self.assertTrue(plan["lanes"]["visual"])
        self.assertTrue(plan["lanes"]["mobile_runtime"])

    def test_mobile_asset_only_avoids_runtime_lane(self):
        plan = plan_from_files(["mobile/assets/approved/home_hero_day_v1.jpg"])
        self.assertTrue(plan["lanes"]["mobile_assets"])
        self.assertTrue(plan["lanes"]["visual"])
        self.assertTrue(plan["lanes"]["mobile_asset_only"])
        self.assertFalse(plan["lanes"]["mobile_runtime"])
        self.assertFalse(plan["lanes"]["javascript"])
        self.assertFalse(plan["lanes"]["mobile_native"])

    def test_asset_with_another_mobile_file_keeps_the_mobile_tests(self):
        asset = "mobile/assets/approved/home_hero_day_v1.jpg"
        for other in ("mobile/locales/pl.json", "mobile/.maestro/flows/auth-login.yaml"):
            with self.subTest(other=other):
                plan = plan_from_files([asset, other])
                self.assertFalse(plan["lanes"]["mobile_asset_only"])
                self.assertTrue(plan["lanes"]["mobile_runtime"])

    def test_global_asset_only_is_also_lightweight(self):
        plan = plan_from_files(["assets/ASSET_GOVERNANCE_V1.json"])
        self.assertTrue(plan["lanes"]["mobile_assets"])
        self.assertTrue(plan["lanes"]["visual"])
        self.assertTrue(plan["lanes"]["mobile_asset_only"])
        self.assertFalse(plan["lanes"]["mobile_runtime"])

    def test_root_policy_doc_does_not_force_runtime_full(self):
        plan = plan_from_files(["AGENTS.md"])
        self.assertTrue(plan["lanes"]["docs_policy"])
        self.assertFalse(plan["fullFallback"])
        for component in ("mobile", "backend", "telemetry", "admin"):
            self.assertEqual(plan[component]["mode"], "skip")

    def test_code_plus_assets_activates_both_runtime_and_visual_lanes(self):
        plan = plan_from_files(
            [
                "mobile/src/screens/HomeScreen.tsx",
                "mobile/assets/approved/home_hero_day_v1.jpg",
            ]
        )
        self.assertTrue(plan["lanes"]["javascript"])
        self.assertTrue(plan["lanes"]["visual"])
        self.assertTrue(plan["lanes"]["mobile_assets"])
        self.assertTrue(plan["lanes"]["mobile_runtime"])
        self.assertFalse(plan["lanes"]["mobile_asset_only"])

    def test_native_config_activates_native_and_runtime_lanes(self):
        plan = plan_from_files(["mobile/app.config.js"])
        self.assertTrue(plan["lanes"]["mobile_native"])
        self.assertTrue(plan["lanes"]["javascript"])
        self.assertTrue(plan["lanes"]["mobile_runtime"])

    def test_own_native_module_activates_native_and_runtime_lanes(self):
        for path in (
            "mobile/modules/ride-notification/android/src/main/java/com/fourvelo/ridenotification/RideNotification.kt",
            "mobile/modules/ride-notification/expo-module.config.json",
        ):
            with self.subTest(path=path):
                plan = plan_from_files([path])
                self.assertTrue(plan["lanes"]["mobile_native"])
                self.assertTrue(plan["lanes"]["mobile_runtime"])
        js_only = plan_from_files(["mobile/src/services/rideNotification.ts"])
        self.assertFalse(js_only["lanes"]["mobile_native"])

    def test_python_backend_activates_only_python_language_lane(self):
        plan = plan_from_files(["backend/activities/gpx_export.py"])
        self.assertTrue(plan["lanes"]["python"])
        self.assertFalse(plan["lanes"]["javascript"])

    def test_mobile_navigation_is_full(self):
        plan = plan_from_files(["mobile/src/navigation/ProductTabBar.tsx"])
        self.assertEqual(plan["mobile"]["mode"], "full")
        self.assertGreaterEqual(int(plan["risk"][1:]), 3)

    def test_gps_change_adds_mandatory_durability_and_ride_suites(self):
        plan = plan_from_files(["mobile/src/services/gpsActivityQueue.ts"])
        self.assertEqual(plan["mobile"]["mode"], "related")
        self.assertIn("gps_durability", plan["mobile"]["mandatorySuites"])
        self.assertIn("ride_safety", plan["mobile"]["mandatorySuites"])
        self.assertEqual(plan["risk"], "R4")

    def test_onboarding_change_adds_auth_mandatory_suite(self):
        plan = plan_from_files(["mobile/src/screens/OnboardingScreen.tsx"])
        self.assertEqual(plan["mobile"]["mode"], "related")
        self.assertIn("auth_security", plan["mobile"]["mandatorySuites"])

    def test_changed_mobile_test_runs_directly(self):
        path = "mobile/__tests__/services/gpsQualityFilter.test.ts"
        plan = plan_from_files([path])
        self.assertEqual(plan["mobile"]["mode"], "related")
        self.assertIn(path, plan["mobile"]["directTests"])

    def test_shared_tokens_force_full_mobile_and_admin_not_backend(self):
        plan = plan_from_files(["packages/tokens/src/colors.ts"])
        self.assertEqual(plan["mobile"]["mode"], "full")
        self.assertEqual(plan["admin"]["mode"], "full")
        self.assertEqual(plan["backend"]["mode"], "skip")

    def test_backend_gpx_change_uses_domain_suite(self):
        plan = plan_from_files(["backend/activities/gpx_export.py"])
        self.assertEqual(plan["backend"]["mode"], "domain")
        self.assertIn("gpx_data", plan["backend"]["mandatorySuites"])

    def test_backend_shared_services_change_is_full(self):
        plan = plan_from_files(["backend/activities/services.py"])
        self.assertEqual(plan["backend"]["mode"], "full")
        self.assertEqual(plan["risk"], "R4")

    def test_backend_ride_finalization_change_is_full(self):
        for name in ("route_reconciliation.py", "durable_finalize.py"):
            plan = plan_from_files([f"backend/activities/{name}"])
            self.assertEqual(plan["backend"]["mode"], "full")
            self.assertEqual(plan["risk"], "R4")

    def test_backend_route_sync_change_keeps_the_domain_suite(self):
        plan = plan_from_files(["backend/activities/route_sync.py"])
        self.assertEqual(plan["backend"]["mode"], "domain")
        self.assertIn("activity_durability", plan["backend"]["mandatorySuites"])

    def test_backend_migration_is_full(self):
        plan = plan_from_files(["backend/users/migrations/0024_example.py"])
        self.assertEqual(plan["backend"]["mode"], "full")

    def test_tenant_change_adds_rls(self):
        plan = plan_from_files(["backend/users/department_views.py"])
        self.assertEqual(plan["backend"]["mode"], "domain")
        self.assertIn("tenant_security", plan["backend"]["mandatorySuites"])
        self.assertIn("rls", plan["backend"]["mandatorySuites"])

    def test_auth_change_is_full_backend(self):
        plan = plan_from_files(["backend/users/jwt_auth.py"])
        self.assertEqual(plan["backend"]["mode"], "full")
        self.assertEqual(plan["risk"], "R4")

    def test_telemetry_is_always_full_component(self):
        plan = plan_from_files(["telemetry/app.py"])
        self.assertEqual(plan["telemetry"]["mode"], "full")
        self.assertEqual(plan["risk"], "R4")

    def test_visual_docs_require_visual_gate_without_runtime_tests(self):
        plan = plan_from_files(["docs/design/MOBILE_UI_DESIGN_CONTRACT_V1.md"])
        self.assertTrue(plan["visualContractRequired"])
        self.assertEqual(plan["mobile"]["mode"], "skip")

    def test_dot_github_path_is_preserved_and_ci_core(self):
        plan = plan_from_files([".github/workflows/ci.yml"])
        self.assertTrue(plan["fullFallback"])
        self.assertTrue(any("CI core: .github/workflows/ci.yml" == reason for reason in plan["reasons"]))

    def test_ci_core_change_fails_safe_repo_wide(self):
        plan = plan_from_files(["scripts/plan_affected_tests.py"])
        self.assertTrue(plan["fullFallback"])
        self.assertEqual(plan["risk"], "R5")
        for component in ("mobile", "backend", "telemetry", "admin"):
            self.assertEqual(plan[component]["mode"], "full")

    def test_gumball_policy_change_is_ci_core(self):
        plan = plan_from_files([".gumball/proof-broker.json"])
        self.assertTrue(plan["fullFallback"])
        self.assertEqual(plan["risk"], "R5")
        self.assertTrue(any("CI core: .gumball/proof-broker.json" == reason for reason in plan["reasons"]))

    def test_unknown_runtime_path_fails_safe_full(self):
        plan = plan_from_files(["new-runtime-system/config.magic"])
        self.assertTrue(plan["fullFallback"])
        for component in ("mobile", "backend", "telemetry", "admin"):
            self.assertEqual(plan[component]["mode"], "full")

    def test_push_is_full_even_with_no_diff(self):
        plan = plan_from_files([], event_name="push")
        self.assertTrue(plan["fullFallback"])
        self.assertTrue(plan["lanes"]["full_release"])
        self.assertTrue(plan["lanes"]["python"])
        self.assertTrue(plan["lanes"]["javascript"])
        self.assertTrue(plan["lanes"]["mobile_native"])
        for component in ("mobile", "backend", "telemetry", "admin"):
            self.assertEqual(plan[component]["mode"], "full")

    def test_unsupported_event_is_full_not_skip(self):
        plan = plan_from_files([], event_name="workflow_dispatch")
        self.assertTrue(plan["fullFallback"])
        self.assertEqual(plan["risk"], "R5")


class DeletedAndMovedFilesTests(unittest.TestCase):
    """On a real git repository: the options of `git diff` used to hide these files (#765)."""

    ASSET = "mobile/assets/approved/home_hero_day_v1.jpg"
    LEAF = "mobile/src/components/MetricStrip.tsx"
    # Deleted path -> components that must run in full. The others stay skipped.
    DELETED = {
        LEAF: {"mobile"},
        "mobile/src/services/gpsActivityQueue.ts": {"mobile"},
        "mobile/__tests__/services/gpsQualityFilter.test.ts": {"mobile"},
        "mobile/locales/pl.json": {"mobile"},
        ASSET: {"mobile"},
        "mobile/src/assets/icons/bike.png": {"mobile"},
        "packages/tokens/src/colors.ts": {"mobile", "admin"},
        "package.json": {"mobile", "admin"},
        "pnpm-lock.yaml": {"mobile", "admin"},
        "backend/activities/gpx_export.py": {"backend"},
        "backend/activities/test_gpx_export.py": {"backend"},
        "telemetry/app.py": {"telemetry"},
        "admin/src/App.tsx": {"admin"},
        "scripts/run_affected_mobile_tests.py": set(COMPONENTS),
        "docker-compose.prod.yml": set(COMPONENTS),
        "new-runtime-system/config.magic": set(COMPONENTS),
        "docs/backend/API.md": set(),
        "scripts/dev_doctor.py": set(),
    }
    # (old path, new path) -> components that must run in full.
    MOVED = {
        (LEAF, "mobile/src/components/ui/MetricStrip.tsx"): {"mobile"},
        (ASSET, "mobile/assets/approved/home_hero_v2.jpg"): {"mobile"},
        ("backend/activities/gpx_export.py", "backend/activities/gpx_writer.py"): {"backend"},
        ("backend/activities/test_gpx_export.py", "backend/activities/test_gpx.py"): {"backend"},
        ("backend/activities/gpx_export.py", "scripts/gpx_export.py"): {"backend"},
        (LEAF, "docs/MetricStrip.tsx"): {"mobile"},
        (LEAF, "admin/src/MetricStrip.tsx"): {"mobile", "admin"},
    }
    # Git puts these names in quotes, which has always made the plan FULL.
    QUOTED = (
        "mobile/src/components/Łańcuch.tsx",
        'mobile/src/components/Metric"Strip.tsx',
        "docs/back\\slash.md",
        "docs/tab\there.md",
    )

    @classmethod
    def setUpClass(cls):
        directory = tempfile.TemporaryDirectory()
        cls.addClassCleanup(directory.cleanup)
        cls.repo = Path(directory.name)
        cls.numbers = itertools.count()
        cls.plans = {}
        cls._git("init", "-q")
        [cls.base] = cls._commits("", tuple(map(cls._write, [*cls.DELETED, *cls.QUOTED])))
        # One git process for the commits of all tables, not one for each row.
        rows = [
            *((cls._delete(path),) for path in [*cls.DELETED, *cls.QUOTED]),
            *((cls._move(old, new),) for old, new in cls.MOVED),
            *((cls._write(path, "2"),) for path in cls.QUOTED),
        ]
        cls.heads = dict(zip(rows, cls._commits(cls.base, *rows), strict=True))

    @classmethod
    def _git(cls, *args, **options):
        # A backslash in a name is refused by default, because Windows cannot check it out.
        command = ["git", "-c", "core.protectNTFS=false", *args]
        return subprocess.run(command, cwd=cls.repo, capture_output=True, check=True, **options).stdout

    @staticmethod
    def _quote(path):
        return json.dumps(path, ensure_ascii=False)

    @classmethod
    def _write(cls, path, content=""):
        data = f"{path}{content}"
        return f"M 100644 inline {cls._quote(path)}\ndata {len(data.encode())}\n{data}"

    @classmethod
    def _delete(cls, path):
        return f"D {cls._quote(path)}"

    @classmethod
    def _move(cls, old, new):
        return f"R {cls._quote(old)} {cls._quote(new)}"

    @classmethod
    def _commits(cls, parent, *rows):
        """One commit on `parent` for each row of fast-import changes."""
        refs, stream = [], []
        for changes in rows:
            refs.append(f"refs/heads/commit-{next(cls.numbers)}")
            stream += [f"commit {refs[-1]}", "committer CI <ci@example.invalid> 0 +0000", "data 0"]
            stream += [f"from {parent}"] if parent else []
            stream += [*changes, ""]
        cls._git("fast-import", "--quiet", input="\n".join(stream).encode())
        return refs

    def _plan(self, *changes):
        """The plan of a pull request with these changes."""
        if changes not in self.heads:
            [self.heads[changes]] = self._commits(self.base, changes)
        if changes not in self.plans:
            self.plans[changes] = build_plan(
                "pull_request", self.base, self.heads[changes], repo_root=self.repo
            )
        return self.plans[changes]

    def _assert_full(self, plan, expected):
        modes = {name: plan[name]["mode"] for name in COMPONENTS}
        self.assertEqual(
            modes, {name: "full" if name in expected else "skip" for name in COMPONENTS}
        )

    def test_deleted_file_runs_its_whole_component(self):
        for path, expected in self.DELETED.items():
            with self.subTest(path=path):
                plan = self._plan(self._delete(path))
                self.assertEqual(plan["changedFiles"], [path])
                self._assert_full(plan, expected)
                # The file is gone: pytest and Jest would stop on its path.
                for name in COMPONENTS:
                    self.assertEqual(plan[name]["directTests"] + plan[name]["relatedFiles"], [])

    def test_deleted_file_turns_on_its_lanes(self):
        for path, lane in (
            ("docs/backend/API.md", "docs_policy"),
            ("scripts/dev_doctor.py", "python"),
            (self.LEAF, "visual"),
            ("mobile/src/services/gpsActivityQueue.ts", "javascript"),
            ("package.json", "mobile_native"),
        ):
            with self.subTest(path=path):
                self.assertTrue(self._plan(self._delete(path))["lanes"][lane])

    def test_moved_file_counts_at_both_ends(self):
        for (old, new), expected in self.MOVED.items():
            with self.subTest(old=old, new=new):
                plan = self._plan(self._move(old, new))
                self.assertEqual(plan["changedFiles"], sorted([old, new]))
                self._assert_full(plan, expected)

    def test_moved_file_follows_the_rules_of_its_new_place(self):
        plan = self._plan(self._move(self.LEAF, "docs/MetricStrip.tsx"))
        self.assertTrue(plan["lanes"]["docs_policy"])
        plan = self._plan(self._move("docs/backend/API.md", "backend/activities/gpx_api.py"))
        self.assertIn("gpx_data", plan["backend"]["mandatorySuites"])

    def test_deleted_or_moved_asset_is_not_asset_only(self):
        """Code may still `require()` the image, so the light asset lane is not enough."""
        for change in (
            self._delete(self.ASSET),
            self._delete("mobile/src/assets/icons/bike.png"),
            self._move(self.ASSET, "mobile/assets/approved/home_hero_v2.jpg"),
        ):
            with self.subTest(change=change):
                plan = self._plan(change)
                self.assertFalse(plan["lanes"]["mobile_asset_only"])
                self.assertTrue(plan["lanes"]["mobile_runtime"])
                self.assertTrue(plan["visualContractRequired"])

    def test_added_and_modified_files_keep_the_narrow_plan(self):
        plan = self._plan(
            self._write(self.LEAF, "2"), self._write("backend/activities/test_gpx_new.py")
        )
        self.assertEqual(plan["mobile"]["mode"], "related")
        self.assertEqual(plan["mobile"]["relatedFiles"], [self.LEAF])
        self.assertEqual(plan["backend"]["mode"], "domain")
        self.assertEqual(plan["backend"]["directTests"], ["backend/activities/test_gpx_new.py"])
        self.assertTrue(self._plan(self._write(self.ASSET, "2"))["lanes"]["mobile_asset_only"])

    def test_name_that_git_quotes_is_full(self):
        for path in self.QUOTED:
            for change in (self._write(path, "2"), self._delete(path)):
                with self.subTest(change=change):
                    plan = self._plan(change)
                    self.assertTrue(plan["fullFallback"])
                    self._assert_full(plan, set(COMPONENTS))

    def test_unreadable_diff_is_full(self):
        plan = build_plan("pull_request", "0" * 40, self.base, repo_root=self.repo)
        self.assertTrue(plan["fullFallback"])
        self._assert_full(plan, set(COMPONENTS))

    def test_plan_is_never_narrower_than_without_deletions(self):
        """Compared with the names the planner read before #765."""
        edits = (
            self._write("mobile/src/services/gpsActivityQueue.ts", "2"),
            self._write("backend/activities/gpx_export.py", "2"),
        )
        rows = [
            *self.heads,
            *((*edits, self._delete(path)) for path in ("docs/backend/API.md", self.LEAF, self.ASSET)),
        ]
        order = {"skip": 0, "related": 1, "domain": 1, "full": 2}
        for changes in rows:
            with self.subTest(changes=changes):
                new = self._plan(*changes)
                names = self._git(
                    "diff",
                    "--name-only",
                    "--diff-filter=ACMRTUXB",
                    f"{self.base}...{self.heads[changes]}",
                )
                old = plan_from_files(names.decode().splitlines())
                for flag in ("visualContractRequired", "fullFallback"):
                    self.assertGreaterEqual(new[flag], old[flag], flag)
                for lane in set(old["lanes"]) - {"mobile_asset_only"}:
                    self.assertGreaterEqual(new["lanes"][lane], old["lanes"][lane], lane)
                self.assertLessEqual(
                    new["lanes"]["mobile_asset_only"] and bool(old["changedFiles"]),
                    old["lanes"]["mobile_asset_only"],
                )
                for name in COMPONENTS:
                    after, before = new[name], old[name]
                    self.assertGreaterEqual(order[after["mode"]], order[before["mode"]], name)
                    keys = ["mandatorySuites"]
                    if after["mode"] != "full":
                        keys += ["directTests", "relatedFiles"]
                    for key in keys:
                        self.assertLessEqual(set(before[key]), set(after[key]), f"{name} {key}")


if __name__ == "__main__":
    unittest.main()
