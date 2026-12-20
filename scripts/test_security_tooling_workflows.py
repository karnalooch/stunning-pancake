"""Contract tests for the 4VELO security-tooling suite."""

from __future__ import annotations

import unittest
from fnmatch import fnmatch
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
CI = ROOT / ".github" / "workflows" / "ci.yml"
DOCKER = ROOT / ".github" / "workflows" / "docker-publish.yml"
K8S = ROOT / ".github" / "workflows" / "k8s-release-gate.yml"
SCORECARD = ROOT / ".github" / "workflows" / "scorecard.yml"
MOBSF = ROOT / ".github" / "workflows" / "mobsf.yml"
FULL_RELEASE = ROOT / ".github" / "workflows" / "full-release.yml"
QUALITY_BASELINE_SH = ROOT / "scripts" / "run-quality-baseline.sh"
HOME_LAB = ROOT / ".github" / "workflows" / "home-lab.yml"
NATIVE_SMOKE = ROOT / ".github" / "workflows" / "mobile-native-smoke.yml"
T92 = ROOT / ".github" / "workflows" / "t92-exact-sha-regression.yml"
T92_HELPER = ROOT / "scripts" / "t92_regression.py"


def load(path: Path) -> dict:
    return yaml.safe_load(path.read_text(encoding="utf-8"))


def text(path: Path) -> str:
    return path.read_text(encoding="utf-8")


class CodeQLContractTests(unittest.TestCase):
    def test_codeql_scans_python_and_javascript_typescript_in_separate_lanes(self):
        jobs = load(CI)["jobs"]
        expected = {
            "codeql-python": ("python", "lane_python"),
            "codeql-javascript": ("javascript-typescript", "lane_javascript"),
        }

        for job_name, (language, lane) in expected.items():
            with self.subTest(job=job_name):
                job = jobs[job_name]
                self.assertEqual(job["permissions"]["security-events"], "write")
                self.assertIn(lane, job["if"])
                init = next(
                    step
                    for step in job["steps"]
                    if str(step.get("uses", "")).startswith("github/codeql-action/init")
                )
                self.assertEqual(init["with"]["languages"], language)
                self.assertEqual(init["with"]["build-mode"], "none")
                self.assertEqual(init["with"]["queries"], "security-extended")

        gate = jobs["codeql"]
        self.assertEqual(
            set(gate["needs"]),
            {"changes", "codeql-python", "codeql-javascript"},
        )
        self.assertTrue(
            any(
                step.get("name") == "Enforce language-specific CodeQL lanes"
                for step in gate["steps"]
            )
        )

    def test_codeql_failure_reaches_aggregate(self):
        needs = load(CI)["jobs"]["aggregate"]["needs"]
        self.assertIn("codeql", needs)


class DependencyReviewContractTests(unittest.TestCase):
    def test_dependency_review_is_pr_only_and_blocks_high(self):
        job = load(CI)["jobs"]["dependency-review"]
        self.assertIn("pull_request", job["if"])
        action = next(
            s for s in job["steps"]
            if str(s.get("uses", "")).startswith("actions/dependency-review-action")
        )
        self.assertEqual(
            action["uses"],
            "actions/dependency-review-action@a1d282b36b6f3519aa1f3fc636f609c47dddb294",
        )
        self.assertEqual(action["with"]["fail-on-severity"], "high")

    def test_dependency_review_failure_reaches_aggregate(self):
        self.assertIn("dependency-review", load(CI)["jobs"]["aggregate"]["needs"])


class ScorecardContractTests(unittest.TestCase):
    def test_scorecard_is_periodic_and_manual_not_pr_blocking(self):
        wf = load(SCORECARD)
        trigger = wf.get(True, wf.get("on", {}))
        self.assertIn("schedule", trigger)
        self.assertIn("workflow_dispatch", trigger)
        self.assertNotIn("pull_request", trigger)

    def test_scorecard_action_is_pinned_and_publishes_sarif(self):
        wf = load(SCORECARD)
        job = wf["jobs"]["scorecard"]
        self.assertEqual(job["permissions"]["id-token"], "write")
        self.assertEqual(job["permissions"]["security-events"], "write")
        run = next(
            s for s in job["steps"] if str(s.get("uses", "")).startswith("ossf/scorecard-action")
        )
        self.assertEqual(
            run["uses"],
            "ossf/scorecard-action@2d1146689b8cda280b9bc96326124645441f03bc",
        )
        self.assertTrue(run["with"]["publish_results"])
        self.assertEqual(run["with"]["results_format"], "sarif")
        self.assertIn("github/codeql-action/upload-sarif@1c5b675653bb5c22dbe9b12b556ec555138e09fd", text(SCORECARD))


class SLSAContractTests(unittest.TestCase):
    def test_published_image_digests_are_exported_as_subjects(self):
        wf = load(DOCKER)
        outputs = wf.get(True, wf.get("on", {}))["workflow_call"]["outputs"]
        self.assertIn("slsa_subjects", outputs)
        prep = wf["jobs"]["prepare-provenance-subjects"]
        self.assertEqual(set(prep["needs"]), {"build-backend", "build-admin"})
        raw = text(DOCKER)
        self.assertIn("steps.build-backend.outputs.digest", raw)
        self.assertIn("steps.build-admin.outputs.digest", raw)
        self.assertIn("sha256:[0-9a-f]{64}", raw)

    def test_slsa_generic_generator_runs_only_after_publish(self):
        job = load(CI)["jobs"]["slsa-provenance"]
        self.assertEqual(job["needs"], ["publish-containers"])
        self.assertEqual(job["permissions"]["id-token"], "write")
        self.assertEqual(
            job["uses"],
            "slsa-framework/slsa-github-generator/.github/workflows/generator_generic_slsa3.yml@f7dd8c54c2067bafc12ca7a55595d5ee9b75204a",
        )
        self.assertIn("publish-containers.outputs.slsa_subjects", job["with"]["base64-subjects"])


class KubesecContractTests(unittest.TestCase):
    def test_kubesec_is_version_pinned_and_advisory(self):
        wf = load(K8S)
        job = wf["jobs"]["k8s_manifest_validation"]
        step = next(s for s in job["steps"] if s.get("name") == "Kubesec workload posture audit (advisory)")
        self.assertTrue(step["continue-on-error"])
        raw = text(K8S)
        self.assertIn("v2.14.2/kubesec_linux_amd64.tar.gz", raw)
        self.assertIn(
            "bc252e35f01bc4f133a49404315da3ccfed0209cc9baba33883eaeca0656f35c",
            raw,
        )
        self.assertNotIn("kubesec_checksums.txt", raw)
        self.assertIn("sha256sum -c -", raw)


class WorkflowDependencyPinningTests(unittest.TestCase):
    def test_security_contract_installs_pyyaml_with_hash_verification(self):
        raw = text(CI)
        self.assertIn("python -m pip install --only-binary=:all: --require-hashes", raw)
        self.assertIn(
            "PyYAML==6.0.3 --hash=sha256:ba1cc08a7ccde2d2ec775841541641e4548226580ab850948cbfda66a1befcdc",
            raw,
        )


class FullReleaseLaneContractTests(unittest.TestCase):
    @staticmethod
    def _trigger(path: Path) -> dict:
        wf = load(path)
        return wf.get(True, wf.get("on", {}))

    def test_full_release_owns_manual_nightly_and_release_tag_triggers(self):
        trigger = self._trigger(FULL_RELEASE)
        self.assertIn("workflow_dispatch", trigger)
        self.assertIn("schedule", trigger)
        self.assertIn("push", trigger)
        self.assertIn("pull_request", trigger)
        self.assertIn(".github/workflows/full-release.yml", trigger["pull_request"]["paths"])
        self.assertEqual(trigger["schedule"][0]["cron"], "15 2 * * *")
        self.assertEqual(trigger["push"]["tags"], ["v*.*.*"])

        ci_trigger = self._trigger(CI)
        self.assertNotIn("schedule", ci_trigger)

    def test_quality_baseline_is_triggered_and_uses_non_django_test_isolation(self):
        trigger = self._trigger(FULL_RELEASE)
        self.assertIn(
            "scripts/run-quality-baseline.sh",
            trigger["pull_request"]["paths"],
        )

        baseline = text(QUALITY_BASELINE_SH)
        self.assertIn(
            "env PYTEST_DISABLE_PLUGIN_AUTOLOAD=1 python -m pytest scripts/test_check_docs_links.py -q",
            baseline,
        )
        self.assertIn(
            "cd telemetry && PYTEST_DISABLE_PLUGIN_AUTOLOAD=1 python -m pytest -p pytest_asyncio.plugin -q --tb=no",
            baseline,
        )
        self.assertIn("pnpm --dir mobile test --ci", baseline)
        self.assertNotIn("pnpm --dir mobile test -- --ci", baseline)

    def test_full_release_runs_real_postgis_rls_gate_fail_closed(self):
        wf = load(FULL_RELEASE)
        trigger_paths = self._trigger(FULL_RELEASE)["pull_request"]["paths"]
        self.assertIn("backend/test_rls.py", trigger_paths)

        job = wf["jobs"]["repo-regression"]
        self.assertEqual(job["services"]["postgres"]["image"], "postgis/postgis:15-3.3")
        self.assertTrue(job["env"]["DATABASE_URL"].startswith("postgres://"))
        self.assertNotIn("sqlite", job["env"]["DATABASE_URL"].lower())

        step = next(
            step
            for step in job["steps"]
            if step.get("name") == "T19 PostgreSQL/PostGIS RLS integration gate"
        )
        self.assertEqual(step["working-directory"], "backend")
        self.assertEqual(step["run"], "python -m pytest test_rls.py -v")
        self.assertNotIn("continue-on-error", step)
        self.assertNotIn("if", step)

        steps = job["steps"]
        rls_index = next(
            index
            for index, candidate in enumerate(steps)
            if candidate.get("name") == "T19 PostgreSQL/PostGIS RLS integration gate"
        )
        baseline_index = next(
            index
            for index, candidate in enumerate(steps)
            if candidate.get("name") == "Canonical full quality baseline"
        )
        self.assertLess(rls_index, baseline_index)

    def test_full_release_runs_real_telemetry_integration_gate(self):
        wf = load(FULL_RELEASE)
        trigger_paths = self._trigger(FULL_RELEASE)["pull_request"]["paths"]
        self.assertIn("telemetry/integration_durable_ingest.py", trigger_paths)

        job = wf["jobs"]["telemetry-integration"]
        self.assertEqual(job["services"]["postgres"]["image"], "postgis/postgis:15-3.3")
        self.assertEqual(job["services"]["redis"]["image"], "redis:7-alpine")
        self.assertTrue(job["env"]["DATABASE_URL"].startswith("postgresql://"))
        self.assertEqual(job["env"]["REDIS_URL"], "redis://localhost:6379/0")
        self.assertEqual(job["env"]["TELEMETRY_INGEST_JWT_REQUIRED"], "1")
        self.assertEqual(job["env"]["TELEMETRY_INGEST_AUDIENCE_REQUIRED"], "1")
        self.assertEqual(job["env"]["GLOBAL_PROTECTION_MODE"], "off")
        self.assertEqual(job["env"]["TELEMETRY_INGEST_QUEUE"], "0")

        source = "${{ inputs.source_sha || github.event.pull_request.head.sha || github.sha }}"
        checkout = next(
            step
            for step in job["steps"]
            if str(step.get("uses", "")).startswith("actions/checkout@")
        )
        self.assertEqual(checkout["with"]["ref"], source)
        raw = text(FULL_RELEASE)
        self.assertIn("Bootstrap telemetry-owned schema", raw)
        self.assertIn("python schema_bootstrap.py", raw)
        self.assertIn("integration_durable_ingest.py -v", raw)
        self.assertNotIn("continue-on-error", "\n".join(str(step) for step in job["steps"]))

    def test_heavy_proofs_reuse_canonical_workflows(self):
        wf = load(FULL_RELEASE)
        jobs = wf["jobs"]
        self.assertEqual(
            jobs["android-native"]["uses"],
            "./.github/workflows/mobile-native-smoke.yml",
        )
        self.assertEqual(
            jobs["android-native"]["if"],
            "github.event_name != 'pull_request'",
        )
        self.assertIs(jobs["android-native"]["with"]["release"], True)
        self.assertEqual(
            jobs["home-lab"]["uses"],
            "./.github/workflows/home-lab.yml",
        )
        self.assertEqual(
            jobs["k8s-release"]["uses"],
            "./.github/workflows/k8s-release-gate.yml",
        )
        self.assertEqual(jobs["k8s-release"]["with"]["deploy_target"], "none")
        self.assertIn("bash scripts/run-quality-baseline.sh", text(FULL_RELEASE))

    def test_full_release_gate_is_fail_closed_and_stable(self):
        jobs = load(FULL_RELEASE)["jobs"]
        gate = jobs["full-release-gate"]
        self.assertEqual(gate["name"], "Full Release Gate")
        self.assertIn("always()", gate["if"])
        self.assertEqual(
            set(gate["needs"]),
            {
                "repo-regression",
                "telemetry-integration",
                "android-native",
                "home-lab",
                "k8s-release",
            },
        )
        raw = text(FULL_RELEASE)
        for label in (
            "Full monorepo regression",
            "Telemetry durable ingest integration",
            "Full Android native smoke",
            "Home Lab configuration proof",
            "Kubernetes + release proof",
        ):
            with self.subTest(label=label):
                self.assertIn(label, raw)
        self.assertIn('if [ "$result" != "success" ]', raw)

    def test_reused_workflows_expose_workflow_call(self):
        for path in (NATIVE_SMOKE, HOME_LAB, K8S):
            with self.subTest(path=path.name):
                self.assertIn("workflow_call", self._trigger(path))

    def test_reused_workflow_concurrency_is_namespaced(self):
        expected = {
            NATIVE_SMOKE: "mobile-native-smoke-",
            HOME_LAB: "home-lab-",
            K8S: "k8s-release-gate-",
        }
        for path, prefix in expected.items():
            with self.subTest(path=path.name):
                group = load(path)["concurrency"]["group"]
                self.assertTrue(group.startswith(prefix))
                self.assertIn("${{ github.workflow }}", group)
                self.assertIn(
                    "${{ github.event.pull_request.number || github.run_id }}",
                    group,
                )

    def test_home_lab_runtime_proof_checks_out_exact_source_head(self):
        raw = text(HOME_LAB)
        source_expression = (
            "${{ inputs.source_sha || github.event.pull_request.head.sha || github.sha }}"
        )
        self.assertIn(f"ref: {source_expression}", raw)
        self.assertIn("Assert exact source checkout", raw)
        self.assertIn(f"EXPECTED_HEAD_SHA: {source_expression}", raw)
        self.assertIn('ACTUAL_HEAD_SHA="$(git rev-parse HEAD)"', raw)

    def test_home_lab_runs_when_the_rider_api_addresses_change(self):
        # scripts/test_home_lab.py compares the addresses Serve publishes with these
        # files, so a change of the backend alone has to start it.
        trigger = self._trigger(HOME_LAB)
        pull_request = trigger["pull_request"]["paths"]
        self.assertIn("backend/activities/urls.py", pull_request)  # RUN
        self.assertIn("backend/core/urls.py", pull_request)  # RUN
        self.assertEqual(trigger["push"]["paths"], pull_request)
        # DEFER: other backend changes do not start the cold-start smoke.
        for path in ("backend/activities/views.py", "backend/users/urls.py"):
            self.assertFalse([p for p in pull_request if fnmatch(path, p)], path)

    def test_published_addresses_block_the_merge_also_for_a_backend_only_change(self):
        # Home Lab is not a required check, so the address test runs in the aggregate too.
        jobs = load(CI)["jobs"]
        job = jobs["scripts-python"]
        for output in ("backend", "scripts", "full"):  # RUN; none of them: DEFER
            self.assertIn(f"needs.changes.outputs.{output} == 'true'", job["if"])
        self.assertIn("scripts-python", jobs["aggregate"]["needs"])
        (step,) = (s for s in job["steps"] if "test_home_lab" in s.get("run", ""))
        self.assertNotIn("if", step)
        self.assertNotIn("continue-on-error", step)
        self.assertIn("test_feedback_prefix_exposes_exactly_three_routes", step["run"])
        self.assertNotIn("docker", step["run"])

    def test_home_lab_runtime_proof_has_one_heavy_owner_on_workflow_edits(self):
        release_trigger = self._trigger(FULL_RELEASE)["pull_request"]["paths"]
        self.assertIn(".github/workflows/home-lab.yml", release_trigger)

        raw = text(HOME_LAB)
        self.assertIn("Cold-start smoke to DEV ENV READY", raw)
        self.assertIn("python scripts/home_lab.py cold-start-smoke", raw)
        self.assertIn("WORKFLOW_NAME: ${{ github.workflow }}", raw)
        self.assertIn(
            "Full Release owns the duplicate runtime proof for home-lab workflow changes",
            raw,
        )
        self.assertIn(
            "steps.runtime-scope.outputs.run == 'true'",
            raw,
        )

    def test_release_orchestrator_is_read_only_and_cannot_deploy(self):
        release = load(FULL_RELEASE)
        self.assertEqual(release["permissions"], {"contents": "read"})
        self.assertNotIn("secrets:", text(FULL_RELEASE))
        self.assertNotIn("environment:\n      name: production", text(FULL_RELEASE))

        k8s = load(K8S)
        self.assertEqual(k8s["permissions"], {"contents": "read"})
        self.assertNotIn("packages: write", text(K8S))
        deploy = k8s["jobs"]["deploy_placeholder"]
        self.assertIn("workflow_dispatch", deploy["if"])


class T92ExactShaRegressionContractTests(unittest.TestCase):
    @staticmethod
    def _trigger(path: Path) -> dict:
        wf = load(path)
        return wf.get(True, wf.get("on", {}))

    def test_t92_is_manual_only_and_requires_exact_candidate_input(self):
        trigger = self._trigger(T92)
        self.assertEqual(set(trigger), {"workflow_dispatch"})
        inputs = trigger["workflow_dispatch"]["inputs"]
        self.assertTrue(inputs["candidate_sha"]["required"])
        self.assertEqual(inputs["candidate_sha"]["type"], "string")

        wf = load(T92)
        self.assertEqual(wf["permissions"], {"contents": "read"})
        self.assertNotIn("environment:", text(T92))
        self.assertNotIn("deploy_target: production", text(T92))

    def test_t92_preflight_requires_main_reachability_and_t58_pass(self):
        raw = text(T92)
        self.assertIn(
            'ref: ${{ inputs.candidate_sha }}',
            raw,
        )
        self.assertIn(
            'python scripts/t92_regression.py validate-sha --candidate-sha "${{ inputs.candidate_sha }}"',
            raw,
        )
        self.assertIn('ACTUAL_SHA="$(git rev-parse HEAD)"', raw)
        self.assertIn(
            'git merge-base --is-ancestor "$CANDIDATE_SHA" origin/main',
            raw,
        )
        self.assertIn(
            "python scripts/release/pre_release_check.py --pilot --report",
            raw,
        )

    def test_t92_reuses_exact_sha_full_release_and_runs_non_selective_deep_regression(self):
        wf = load(T92)
        jobs = wf["jobs"]
        full_release = jobs["full-release"]
        self.assertEqual(
            full_release["uses"],
            "./.github/workflows/full-release.yml",
        )
        self.assertEqual(
            full_release["with"]["source_sha"],
            "${{ inputs.candidate_sha }}",
        )

        raw = text(T92)
        self.assertIn("Backend guarded coverage gate", raw)
        self.assertIn("pytest-cov", raw)
        self.assertIn("--cov=core.load_guard", raw)
        self.assertIn("--cov=activities.gpx_export", raw)
        self.assertIn("--cov=activities.telemetry_shard", raw)
        self.assertIn("--cov=activities.simulator_routing_backpressure", raw)
        self.assertIn("--cov-fail-under=40", raw)
        self.assertIn("Full Django regression", raw)
        self.assertIn("python manage.py test --verbosity=2", raw)
        self.assertIn("Full admin unit + production build", raw)
        self.assertIn("pnpm --filter admin test -- --run", raw)
        self.assertIn("Full admin browser regression", raw)
        self.assertIn("playwright test --project=chromium", raw)
        self.assertNotIn("plan_affected_tests.py", raw)
        self.assertNotIn("run_affected_backend_tests.py", raw)
        self.assertNotIn("run_affected_mobile_tests.py", raw)

    def test_t92_final_gate_requires_all_lanes_and_emits_commit_bound_evidence(self):
        jobs = load(T92)["jobs"]
        gate = jobs["evidence"]
        self.assertIn("always()", gate["if"])
        self.assertEqual(
            set(gate["needs"]),
            {"preflight", "full-release", "exact-regression"},
        )
        checkout = next(
            step
            for step in gate["steps"]
            if str(step.get("uses", "")).startswith("actions/checkout@")
        )
        self.assertEqual(checkout["with"]["ref"], "${{ inputs.candidate_sha }}")
        raw = text(T92)
        self.assertIn("scripts/t92_regression.py write-evidence", raw)
        self.assertIn("--candidate-sha", raw)
        self.assertIn("--workflow-run-id", raw)
        self.assertIn("T92 EXACT-SHA PRE-PILOT REGRESSION PASS", raw)
        self.assertIn("actions/upload-artifact@", raw)

    def test_reused_heavy_workflows_accept_and_propagate_source_sha(self):
        source_expression = (
            "${{ inputs.source_sha || github.event.pull_request.head.sha || github.sha }}"
        )
        for path in (FULL_RELEASE, NATIVE_SMOKE, HOME_LAB, K8S):
            with self.subTest(path=path.name):
                trigger = self._trigger(path)
                self.assertIn("workflow_call", trigger)
                self.assertIn("source_sha", trigger["workflow_call"]["inputs"])
                self.assertIn(source_expression, text(path))

        full = load(FULL_RELEASE)["jobs"]
        self.assertEqual(full["android-native"]["with"]["source_sha"], source_expression)
        self.assertEqual(full["home-lab"]["with"]["source_sha"], source_expression)
        self.assertEqual(full["k8s-release"]["with"]["source_sha"], source_expression)

    def test_t92_helper_is_fail_closed_and_secret_free_by_contract(self):
        raw = text(T92_HELPER)
        self.assertIn('REQUIRED_LANES = ("preflight", "exact_regression", "full_release")', raw)
        self.assertIn('"t94_selective_execution_used": False', raw)
        self.assertIn('"deployment_performed": False', raw)
        self.assertIn('result == "success"', raw)



class MobSFContractTests(unittest.TestCase):
    def test_mobsf_source_action_is_release_pinned(self):
        wf = load(MOBSF)
        job = wf["jobs"]["mobsf-source"]
        step = next(
            s for s in job["steps"] if str(s.get("uses", "")).startswith("MobSF/mobsfscan")
        )
        self.assertEqual(
            step["uses"],
            "MobSF/mobsfscan@a43635d92434e78b079ed7d860f022cf6c886b43",
        )
        self.assertIn("--sarif", step["with"]["args"])

    def test_apk_scan_is_manual_verified_and_version_pinned(self):
        wf = load(MOBSF)
        job = wf["jobs"]["mobsf-apk"]
        self.assertIn("workflow_dispatch", job["if"])
        self.assertEqual(
            job["env"]["MOBSF_IMAGE"],
            "opensecurity/mobile-security-framework-mobsf:v4.5.2",
        )
        raw = text(MOBSF)
        self.assertIn("https://expo\\.dev/artifacts/eas/", raw)
        self.assertIn("sha256sum -c -", raw)
        self.assertIn("/api/v1/upload", raw)
        self.assertIn("/api/v1/scan", raw)
        self.assertIn("/api/v1/report_json", raw)
        self.assertIn("/api/v1/download_pdf", raw)


if __name__ == "__main__":
    unittest.main()
