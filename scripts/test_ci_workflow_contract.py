"""Contract tests for the T24 CI-side publishing gate.

These tests are written TDD-first and intentionally fail until the
``.github/workflows/ci.yml`` updates for T24 land:

* tag trigger ``v*.*.*`` exists;
* ``prepare-publish`` job exists, has no checkout step and ``permissions: {}``;
* the job validates the SHA as exactly 40 hexadecimal characters and the
  strict ``^refs/tags/v[0-9]+\\.[0-9]+\\.[0-9]+$`` pattern;
* it exposes the six required outputs (allowed, publish_kind, validated_sha,
  validated_ref, version, major_minor);
* a ``publish-containers`` job depends on ``aggregate`` and ``prepare-publish``,
  is guarded by the ``allowed == 'true'`` output and uses the right caller
  permissions (including ``security-events: write``);
* the ``publish-containers`` job is a job-level reusable-workflow call:
  ``uses`` is set directly on the job, ``runs-on`` is absent, ``steps`` is
  absent, and ``with`` lives directly on the job; all five inputs reference
  ``needs.prepare-publish.outputs.*``;
* ``aggregate`` does not depend on ``publish-containers`` (no cycle);
* the existing ``admin`` CI job runs a blocking PR-safe Admin Buildx
  validation step (context = repo root, file = admin/Dockerfile, scoped GHA
  layer cache, no push and no GHCR login);
* pnpm's setup-node cache key is explicitly bound to the root lockfile.

This module parses the workflow as YAML and inspects the parsed structure.
"""

from __future__ import annotations

import contextlib
import fnmatch
import io
import json
import runpy
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import yaml

from scripts.plan_affected_tests import _is_backend_test, plan_from_files
from scripts.run_affected_backend_tests import commands_for_plan

REPO = Path(__file__).resolve().parents[1]
WORKFLOW = REPO / ".github" / "workflows" / "ci.yml"
DOCKER_PUBLISH = REPO / ".github" / "workflows" / "docker-publish.yml"
PNPM_SETUP = REPO / ".github" / "actions" / "pnpm-setup" / "action.yml"


def _ci() -> dict:
    return yaml.safe_load(WORKFLOW.read_text(encoding="utf-8"))


def _ci_text() -> str:
    return WORKFLOW.read_text(encoding="utf-8")


def _docker_publish() -> dict:
    return yaml.safe_load(DOCKER_PUBLISH.read_text(encoding="utf-8"))


def _docker_publish_text() -> str:
    return DOCKER_PUBLISH.read_text(encoding="utf-8")


def _pnpm_setup() -> dict:
    return yaml.safe_load(PNPM_SETUP.read_text(encoding="utf-8"))


def _on(workflow: dict) -> dict:
    return workflow.get(True, workflow.get("on", {}))


class CITriggerTests(unittest.TestCase):
    def test_tag_trigger_present(self):
        on = _on(_ci())
        push = on.get("push", {})
        self.assertEqual(
            push.get("tags"),
            ["v*.*.*"],
            "push trigger must include tag pattern v*.*.*",
        )

    def test_branch_push_trigger_preserved(self):
        on = _on(_ci())
        push = on.get("push", {})
        self.assertEqual(push.get("branches"), ["main"])


class PreparePublishJobTests(unittest.TestCase):
    def _job(self):
        return _ci()["jobs"]["prepare-publish"]

    def test_prepare_publish_job_exists(self):
        self.assertIn("prepare-publish", _ci()["jobs"])

    def test_prepare_publish_has_no_checkout(self):
        text = _ci_text()
        start = text.index("prepare-publish:")
        end = text.index("publish-containers:", start)
        block = text[start:end]
        self.assertNotIn(
            "actions/checkout",
            block,
            "prepare-publish must not perform checkout",
        )

    def test_prepare_publish_permissions_empty(self):
        job = self._job()
        self.assertEqual(
            job.get("permissions"),
            {},
            "prepare-publish must declare empty permissions: {}",
        )

    def test_prepare_publish_runs_only_on_push(self):
        job = self._job()
        cond = job.get("if", "")
        self.assertIn("github.event_name", cond)
        self.assertIn("'push'", cond)

    def test_prepare_publish_sha_validation(self):
        block = _ci_text()
        start = block.index("prepare-publish:")
        end = block.index("publish-containers:", start)
        body = block[start:end]
        self.assertIn("GITHUB_SHA", body)
        self.assertRegex(
            body,
            r"\[\s*0-9a-fA-F\s*\]\{40\s*\}",
            "GITHUB_SHA must be validated as exactly 40 hex characters",
        )

    def test_prepare_publish_strict_tag_pattern(self):
        block = _ci_text()
        start = block.index("prepare-publish:")
        end = block.index("publish-containers:", start)
        body = block[start:end]
        self.assertRegex(
            body,
            r"\^refs/tags/v\(\[0-9\]\+\)\\\.\(\[0-9\]\+\)\\\.\(\[0-9\]\+\)\$",
            "tag validation must enforce strict ^refs/tags/vX.Y.Z$ pattern",
        )

    def test_prepare_publish_exposes_all_six_outputs(self):
        job = self._job()
        outputs = job.get("outputs", {})
        for name in (
            "allowed",
            "publish_kind",
            "validated_sha",
            "validated_ref",
            "version",
            "major_minor",
        ):
            with self.subTest(output=name):
                self.assertIn(name, outputs, f"prepare-publish must expose output {name!r}")


class PublishContainersJobTests(unittest.TestCase):
    """publish-containers must be a job-level reusable-workflow call."""

    def _job(self) -> dict:
        return _ci()["jobs"]["publish-containers"]

    def test_publish_containers_job_exists(self):
        self.assertIn("publish-containers", _ci()["jobs"])

    def test_publish_containers_uses_reusable_workflow_at_job_level(self):
        job = self._job()
        self.assertEqual(
            job.get("uses"),
            "./.github/workflows/docker-publish.yml",
            "publish-containers must invoke the reusable workflow at job level",
        )

    def test_publish_containers_has_no_runs_on(self):
        job = self._job()
        self.assertNotIn(
            "runs-on",
            job,
            "publish-containers (caller of a reusable workflow) must not declare runs-on",
        )

    def test_publish_containers_has_no_steps(self):
        job = self._job()
        self.assertNotIn(
            "steps",
            job,
            "publish-containers (caller of a reusable workflow) must not declare steps",
        )

    def test_publish_containers_with_is_a_job_level_dict(self):
        job = self._job()
        self.assertIn("with", job, "publish-containers must declare job-level `with:`")
        self.assertIsInstance(job["with"], dict)

    def test_publish_containers_passes_all_five_inputs(self):
        job = self._job()
        with_inputs = job["with"]
        for name in (
            "validated_sha",
            "validated_ref",
            "publish_kind",
            "version",
            "major_minor",
        ):
            with self.subTest(input=name):
                self.assertIn(
                    name,
                    with_inputs,
                    f"publish-containers must pass {name!r} to docker-publish.yml",
                )

    def test_publish_containers_inputs_reference_prepare_publish_outputs(self):
        job = self._job()
        with_inputs = job["with"]
        for name, value in with_inputs.items():
            with self.subTest(input=name):
                self.assertIn(
                    "needs.prepare-publish.outputs.",
                    value,
                    f"{name!r} must reference needs.prepare-publish.outputs.*, got {value!r}",
                )

    def test_publish_containers_no_github_sha_or_github_ref(self):
        job = self._job()
        # The caller's `with` block must not recompute github.sha/github.ref
        with_text = str(job.get("with", {}))
        self.assertNotIn("github.sha", with_text)
        self.assertNotIn("github.ref", with_text)

    def test_publish_containers_needs_aggregate_and_prepare_publish(self):
        job = self._job()
        self.assertEqual(set(job.get("needs", [])), {"aggregate", "prepare-publish"})

    def test_publish_containers_guarded_by_allowed_true(self):
        job = self._job()
        cond = job.get("if", "")
        self.assertIn("prepare-publish.outputs.allowed", cond)
        self.assertIn("'true'", cond)

    def test_publish_containers_caller_permissions(self):
        job = self._job()
        perms = job.get("permissions", {})
        for required in ("contents: read", "packages: write", "security-events: write"):
            with self.subTest(perm=required):
                self.assertIn(
                    required.split(":")[0],
                    perms,
                    f"publish-containers caller permissions must include {required!r}",
                )

    def test_aggregate_does_not_depend_on_publish_containers(self):
        aggregate = _ci()["jobs"]["aggregate"]
        self.assertNotIn(
            "publish-containers",
            aggregate.get("needs", []),
            "aggregate must not depend on publish-containers (no cycle)",
        )

    def test_only_slsa_provenance_depends_on_publish_containers(self):
        dependents = []
        for name, job in _ci()["jobs"].items():
            if name == "publish-containers":
                continue
            if "publish-containers" in job.get("needs", []):
                dependents.append(name)
        self.assertEqual(
            dependents,
            ["slsa-provenance"],
            "only the post-publish SLSA provenance job may depend on publish-containers",
        )


class ReusableWorkflowContractTests(unittest.TestCase):
    """The reusable docker-publish workflow must be callable-only."""

    def test_only_workflow_call_trigger(self):
        on = _on(_docker_publish())
        self.assertEqual(list(on.keys()), ["workflow_call"])
        for forbidden in ("push", "pull_request", "schedule", "workflow_run"):
            self.assertNotIn(forbidden, on)

    def test_no_secrets_inherit_under_workflow_call(self):
        on = _on(_docker_publish())
        wc = on["workflow_call"]
        self.assertNotIn("secrets", wc, "on.workflow_call must not declare secrets")

    def test_all_inputs_are_strings(self):
        wc = _on(_docker_publish())["workflow_call"]
        inputs = wc.get("inputs", {})
        for input_name in (
            "validated_sha",
            "validated_ref",
            "publish_kind",
            "version",
            "major_minor",
        ):
            with self.subTest(input=input_name):
                self.assertIn(input_name, inputs)
                self.assertEqual(
                    inputs[input_name].get("type"),
                    "string",
                    f"input {input_name} must be type: string",
                )
                self.assertNotIn("semver", inputs[input_name])

    def test_required_inputs(self):
        wc = _on(_docker_publish())["workflow_call"]
        inputs = wc.get("inputs", {})
        for required in ("validated_sha", "validated_ref", "publish_kind"):
            with self.subTest(input=required):
                self.assertTrue(
                    inputs.get(required, {}).get("required"),
                    f"input {required} must be required: true",
                )

    def test_version_and_major_minor_optional_with_empty_default(self):
        wc = _on(_docker_publish())["workflow_call"]
        inputs = wc.get("inputs", {})
        for opt in ("version", "major_minor"):
            with self.subTest(input=opt):
                self.assertFalse(
                    inputs.get(opt, {}).get("required"),
                    f"input {opt} must be optional",
                )
                self.assertEqual(
                    inputs.get(opt, {}).get("default"),
                    "",
                    f"input {opt} must default to ''",
                )


class DockerPublishStepContractTests(unittest.TestCase):
    """Verify the reusable workflow honors validated SHA, immutable tags, contexts."""

    def _job(self, name: str) -> dict:
        return _docker_publish()["jobs"][name]

    def _build_steps(self, name: str) -> list[dict]:
        return [
            step
            for step in self._job(name)["steps"]
            if isinstance(step, dict)
            and step.get("uses", "").startswith("docker/build-push-action")
        ]

    def test_backend_single_build_push_action(self):
        """Exactly one build-push-action invocation for the backend image."""
        self.assertEqual(
            len(self._build_steps("build-backend")),
            1,
            "build-backend must invoke docker/build-push-action exactly once",
        )

    def test_admin_single_build_push_action(self):
        """Exactly one build-push-action invocation for the admin image."""
        self.assertEqual(
            len(self._build_steps("build-admin")),
            1,
            "build-admin must invoke docker/build-push-action exactly once",
        )

    def test_backend_build_step_uses_full_sha_tag(self):
        # The build-push-action receives `tags` from the metadata step. The
        # contract is: metadata declares `sha-${{ inputs.validated_sha }}` as
        # one of its raw tags, so the final push always carries the full SHA.
        meta = next(
            s
            for s in self._job("build-backend")["steps"]
            if isinstance(s, dict) and s.get("uses", "").startswith("docker/metadata-action")
        )
        self.assertIn("sha-${{ inputs.validated_sha }}", meta["with"]["tags"])
        # build step's `tags:` must reference the metadata step output (not a literal)
        build_step = self._build_steps("build-backend")[0]
        self.assertIn("steps.meta-backend.outputs.tags", build_step["with"]["tags"])

    def test_admin_build_step_uses_full_sha_tag(self):
        meta = next(
            s
            for s in self._job("build-admin")["steps"]
            if isinstance(s, dict) and s.get("uses", "").startswith("docker/metadata-action")
        )
        self.assertIn("sha-${{ inputs.validated_sha }}", meta["with"]["tags"])
        build_step = self._build_steps("build-admin")[0]
        self.assertIn("steps.meta-admin.outputs.tags", build_step["with"]["tags"])

    def test_backend_context_preserved(self):
        step = self._build_steps("build-backend")[0]
        self.assertEqual(step["with"]["context"], "./backend")

    def test_admin_context_root_with_dockerfile(self):
        step = self._build_steps("build-admin")[0]
        self.assertEqual(step["with"]["context"], ".")
        self.assertEqual(step["with"]["file"], "admin/Dockerfile")

    def test_backend_build_step_has_cache_to(self):
        step = self._build_steps("build-backend")[0]
        self.assertEqual(step["with"]["cache-from"], "type=gha")
        self.assertEqual(step["with"]["cache-to"], "type=gha,mode=max")

    def test_admin_build_step_has_cache_to(self):
        step = self._build_steps("build-admin")[0]
        self.assertEqual(step["with"]["cache-from"], "type=gha")
        self.assertEqual(step["with"]["cache-to"], "type=gha,mode=max")

    def test_backend_build_step_has_labels(self):
        step = self._build_steps("build-backend")[0]
        self.assertIn("labels", step["with"])
        self.assertIn("meta-backend", step["with"]["labels"])

    def test_admin_build_step_has_labels(self):
        step = self._build_steps("build-admin")[0]
        self.assertIn("labels", step["with"])
        self.assertIn("meta-admin", step["with"]["labels"])

    def test_metadata_action_present_and_pinned(self):
        text = _docker_publish_text()
        self.assertIn("docker/metadata-action@dc802804100637a589fabce1cb79ff13a1411302", text)
        # No semver inference
        self.assertNotIn("type=semver", text)

    def test_backend_metadata_action_declares_all_four_raw_tags(self):
        step = next(
            s
            for s in self._job("build-backend")["steps"]
            if isinstance(s, dict) and s.get("uses", "").startswith("docker/metadata-action")
        )
        tags_block = step["with"]["tags"]
        self.assertIn("sha-${{ inputs.validated_sha }}", tags_block)
        self.assertIn("latest", tags_block)
        self.assertIn("inputs.version", tags_block)
        self.assertIn("inputs.major_minor", tags_block)
        # Must use raw type, never semver
        self.assertNotIn("semver", tags_block)
        self.assertRegex(tags_block, r"type=raw,value=sha-")
        self.assertRegex(tags_block, r"type=raw,value=latest")
        self.assertRegex(tags_block, r"type=raw,value=\$?\{\{ inputs\.version \}\}")
        self.assertRegex(tags_block, r"type=raw,value=\$?\{\{ inputs\.major_minor \}\}")

    def test_admin_metadata_action_declares_all_three_raw_tags(self):
        step = next(
            s
            for s in self._job("build-admin")["steps"]
            if isinstance(s, dict) and s.get("uses", "").startswith("docker/metadata-action")
        )
        tags_block = step["with"]["tags"]
        self.assertIn("sha-${{ inputs.validated_sha }}", tags_block)
        self.assertIn("latest", tags_block)
        self.assertIn("inputs.version", tags_block)
        # Admin does NOT receive a major_minor tag
        self.assertNotIn("inputs.major_minor", tags_block)

    def test_no_env_self_references_for_image_sha_tags(self):
        """Workflow-level env must not declare SHA-tag env values depending on
        another same-level env key. The base image refs and registry are fine;
        the SHA-tag fragments must be inline at consumption sites."""
        wf = _docker_publish()
        env = wf.get("env", {})
        for key in env:
            self.assertNotIn(
                "SHA_TAG",
                key,
                f"env key {key!r} looks like a SHA-tag fragment; inline at consumption site instead",
            )

    def test_no_inference_from_github_ref_in_steps(self):
        wf = _docker_publish()
        for job in wf["jobs"].values():
            for step in job.get("steps", []):
                step_text = str(step)
                self.assertNotIn("github.ref", step_text, f"step references github.ref: {step}")
                self.assertNotIn("github.sha", step_text, f"step references github.sha: {step}")

    def test_scan_uses_immutable_sha_tags(self):
        scan = _docker_publish()["jobs"]["scan"]
        for step in scan["steps"]:
            ref = step.get("with", {}).get("image-ref", "")
            if ref:
                self.assertIn(
                    "inputs.validated_sha", ref, f"scan must reference validated_sha, got {ref}"
                )
                self.assertNotIn(":latest", ref)

    def test_scan_does_not_use_continue_on_error(self):
        scan = _docker_publish()["jobs"]["scan"]
        for step in scan["steps"]:
            self.assertNotIn("continue-on-error", step)


class AdminDockerBuildValidationTests(unittest.TestCase):
    """The admin CI job must run a cached, non-publishing Buildx build."""

    def _admin_job(self) -> dict:
        return _ci()["jobs"]["admin"]

    def _build_step(self) -> dict:
        step = next(
            (
                step
                for step in self._admin_job()["steps"]
                if step.get("uses", "").startswith("docker/build-push-action")
            ),
            None,
        )
        self.assertIsNotNone(step, "admin job must invoke docker/build-push-action")
        return step

    def test_admin_buildx_setup_present(self):
        steps = self._admin_job()["steps"]
        self.assertTrue(
            any(step.get("uses", "").startswith("docker/setup-buildx-action") for step in steps)
        )

    def test_admin_build_push_action_present(self):
        self.assertEqual(
            self._build_step()["uses"],
            "docker/build-push-action@10e90e3645eae34f1e60eeb005ba3a3d33f178e8",
        )

    def test_admin_docker_build_step_uses_repo_root_context(self):
        self.assertEqual(self._build_step()["with"]["context"], ".")

    def test_admin_docker_build_step_uses_admin_dockerfile(self):
        self.assertEqual(self._build_step()["with"]["file"], "admin/Dockerfile")

    def test_admin_docker_build_step_has_no_push(self):
        self.assertFalse(self._build_step()["with"]["push"])

    def test_admin_docker_build_step_has_scoped_gha_cache(self):
        build = self._build_step()["with"]
        self.assertEqual(build["cache-from"], "type=gha,scope=admin-pr-validation")
        self.assertEqual(build["cache-to"], "type=gha,mode=max,scope=admin-pr-validation")

    def test_admin_docker_build_step_has_no_login(self):
        admin_text = str(self._admin_job())
        self.assertNotIn("docker/login-action", admin_text)
        self.assertNotIn("secrets.GITHUB_TOKEN", admin_text)

    def test_admin_docker_build_step_is_blocking(self):
        step = self._build_step()
        # No continue-on-error
        self.assertNotIn("continue-on-error", step)


class PnpmSetupCacheTests(unittest.TestCase):
    @staticmethod
    def _install_step() -> dict:
        return next(
            step
            for step in _pnpm_setup()["runs"]["steps"]
            if "pnpm install --frozen-lockfile" in step.get("run", "")
        )

    def test_setup_node_cache_is_bound_to_root_lockfile(self):
        setup_node = next(
            step
            for step in _pnpm_setup()["runs"]["steps"]
            if step.get("uses", "").startswith("actions/setup-node")
        )
        self.assertEqual(setup_node["with"]["cache"], "pnpm")
        self.assertEqual(setup_node["with"]["cache-dependency-path"], "pnpm-lock.yaml")

    def test_workspace_install_preserves_frozen_lockfile(self):
        run = self._install_step()["run"]
        self.assertIn("pnpm install --frozen-lockfile", run)
        self.assertNotIn("--no-frozen-lockfile", run)

    def test_workspace_install_retry_is_bounded_and_fail_closed(self):
        step = self._install_step()
        run = step["run"]
        self.assertIn("max_attempts=3", run)
        self.assertIn('if [ "$attempt" -eq "$max_attempts" ]; then', run)
        self.assertIn('exit "$status"', run)
        self.assertNotIn("continue-on-error", step)


class NoSecretInheritTests(unittest.TestCase):
    """Defensive guard against accidental secrets: inherit re-introduction."""

    @staticmethod
    def _strip_comments(text: str) -> str:
        return "\n".join(line for line in text.splitlines() if not line.lstrip().startswith("#"))

    def test_no_secrets_inherit_anywhere(self):
        text = self._strip_comments(_docker_publish_text())
        self.assertNotIn("secrets: inherit", text)
        wc = _on(_docker_publish())["workflow_call"]
        self.assertNotIn("secrets", wc)


class DependencyGraphTests(unittest.TestCase):
    """Verify the dependency graph is acyclic and structurally correct."""

    def test_publish_containers_needs_aggregate(self):
        pub = _ci()["jobs"]["publish-containers"]
        self.assertIn("aggregate", pub["needs"])

    def test_aggregate_does_not_depend_on_publish_containers(self):
        agg = _ci()["jobs"]["aggregate"]
        self.assertNotIn("publish-containers", agg["needs"])


RUNNER = "scripts/run_affected_backend_tests.py"
FULL_BACKEND = {"backend": {"mode": "full"}}


def _steps():
    for job_name, job in _ci()["jobs"].items():
        for step in job.get("steps", []):
            yield job_name, job, step


def _real_pytest_commands(plan: dict) -> list[list[str]]:
    """The commands of a plan that run `python -m pytest` and leave no test out.

    `run_pytest.py` is not one of them: it forces SQLite, also when DATABASE_URL is PostgreSQL.
    """
    found = []
    for command in commands_for_plan(plan):
        arguments = command[command.index("python") :]
        options = {part for part in arguments[3:] if part.startswith("-")}
        if arguments[:3] == ["python", "-m", "pytest"] and options <= {"-v", "--durations=15"}:
            found.append(command)
    return found


class AffectedBackendTestsStepTests(unittest.TestCase):
    """One blocking step runs the backend tests; the runner chooses the files."""

    STEP_NAME = "Run affected backend tests"

    def _step(self) -> dict:
        return next(s for s in _ci()["jobs"]["backend"]["steps"] if s.get("name") == self.STEP_NAME)

    def test_only_this_step_of_the_backend_job_runs_the_runner(self):
        found = [
            (job_name, step.get("name"))
            for job_name, _, step in _steps()
            if f"python {RUNNER}" in step.get("run", "")
        ]
        self.assertEqual(found, [("backend", self.STEP_NAME)])

    def test_step_runs_the_runner_and_nothing_else(self):
        """So its exit code is the result, and it installs nothing on the way."""
        step = self._step()
        self.assertEqual(step["run"].strip(), f"python {RUNNER} --plan .ci/affected-plan.json")
        self.assertEqual(set(step), {"name", "env", "run"})

    def test_pytest_is_installed_by_an_earlier_step(self):
        steps = _ci()["jobs"]["backend"]["steps"]
        earlier = steps[: steps.index(self._step())]
        self.assertTrue(
            any("pip install pytest pytest-django" in step.get("run", "") for step in earlier)
        )

    def test_nothing_that_runs_these_tests_is_non_blocking(self):
        for job_name, job, step in _steps():
            run = step.get("run", "")
            if RUNNER in run or "test_rls.py" in run:
                with self.subTest(job=job_name, step=step.get("name")):
                    self.assertNotIn("continue-on-error", step)
                    self.assertNotIn("continue-on-error", job)

    def test_step_uses_postgresql(self):
        step = self._step()
        self.assertRegex(step["env"]["DATABASE_URL"], r"^postgres(ql)?://")
        self.assertNotIn("sqlite", str(step).lower())

    def _exit_code(self, failing: int | None) -> int:
        """Run the script itself with commands that pass, except the one with this number."""
        results = [
            subprocess.CompletedProcess([], 1 if number == failing else 0)
            for number in range(len(commands_for_plan(FULL_BACKEND)))
        ]
        with tempfile.TemporaryDirectory() as directory:
            plan = Path(directory) / "plan.json"
            plan.write_text(json.dumps(FULL_BACKEND), encoding="utf-8")
            with (
                patch("sys.argv", [RUNNER, "--plan", str(plan)]),
                patch("subprocess.run", side_effect=results),
                contextlib.redirect_stdout(io.StringIO()),
                self.assertRaises(SystemExit) as stopped,
            ):
                runpy.run_path(str(REPO / RUNNER), run_name="__main__")
        return stopped.exception.code

    def test_any_failing_command_fails_the_runner(self):
        self.assertEqual(self._exit_code(None), 0)
        for number in range(len(commands_for_plan(FULL_BACKEND))):
            with self.subTest(command=number):
                self.assertNotEqual(self._exit_code(number), 0)


class AdminBackendTestFilesTests(unittest.TestCase):
    """T08, T09, T10: these files run in full mode and when the code they guard changes."""

    # Test file -> the code it guards.
    GUARDED = {
        "core/test_oauth_state.py": ("core/google_auth.py", "core/facebook_auth.py"),
        "activities/test_live_map_webhooks.py": (
            "activities/live_map_alerts.py",
            "activities/models_webhooks.py",
            "activities/serializers_webhooks.py",
            "activities/ssrf.py",
            "activities/tasks.py",
            "activities/views.py",
        ),
        "users/test_department_tenant_scope.py": (
            "users/department_serializers.py",
            "users/department_urls.py",
            "users/department_views.py",
            "users/departments.py",
        ),
        "activities/test_moderation_tenant_scope.py": ("activities/moderation_views.py",),
        "activities/test_heatmap_tenant_scope.py": ("activities/heatmap.py",),
    }

    def test_full_mode_runs_every_file(self):
        named = {part for command in _real_pytest_commands(FULL_BACKEND) for part in command}
        self.assertEqual(set(self.GUARDED) - named, set())

    def test_change_of_the_guarded_code_runs_the_file(self):
        for test_file, sources in self.GUARDED.items():
            for source in sources:
                with self.subTest(test_file=test_file, source=source):
                    self.assertTrue((REPO / "backend" / source).is_file())
                    commands = _real_pytest_commands(plan_from_files([f"backend/{source}"]))
                    self.assertTrue(any(test_file in command for command in commands))

    def test_no_step_names_the_files_itself(self):
        """A second, non-blocking run could hide a failure."""
        for job_name, _, step in _steps():
            for test_file in self.GUARDED:
                self.assertNotIn(test_file, step.get("run", ""), job_name)

    def test_backend_path_routing_triggers_backend_job(self):
        """The test files live under ``backend/`` so the backend CI job
        must run when those paths change. The aggregate gate must continue to
        depend on the backend job.
        """
        # The path filter for "backend" is defined in the ``changes`` job and
        # drives the backend job's ``if:`` condition. Both must reference the
        # backend path key consistently.
        backend_job = _ci()["jobs"]["backend"]
        backend_if = backend_job.get("if", "")
        self.assertIn(
            "changes.outputs.backend",
            backend_if,
            "backend job must be guarded by the changes.backend path filter",
        )
        aggregate = _ci()["jobs"]["aggregate"]
        self.assertIn(
            "backend",
            aggregate.get("needs", []),
            "aggregate must depend on the backend job",
        )


class RLSTests(unittest.TestCase):
    """T11: `test_rls.py` runs on real PostgreSQL, in full mode and for tenant code."""

    TENANT_NAMES = ("tenant", "department", "moderation", "heatmap")

    def _assert_runs_rls(self, plan: dict):
        naming = [command for command in commands_for_plan(plan) if "test_rls.py" in command]
        self.assertTrue(naming)
        for command in naming:
            self.assertIn(command, _real_pytest_commands(plan))
            self.assertNotIn("DATABASE_URL", " ".join(command))

    def test_full_mode_and_the_rls_suite_run_it(self):
        self._assert_runs_rls(FULL_BACKEND)
        self._assert_runs_rls({"backend": {"mode": "domain", "mandatorySuites": ["rls"]}})

    def test_change_of_tenant_code_runs_it(self):
        """Read from the disk, so a new file is covered without a list."""
        tracked = subprocess.run(
            ["git", "ls-files", "backend/*.py"], cwd=REPO, capture_output=True, text=True, check=True
        ).stdout.split()
        code = [
            path
            for path in tracked
            if not _is_backend_test(path)
            and (
                path.startswith("backend/clubs/")
                or any(name in Path(path).name for name in self.TENANT_NAMES)
            )
        ]
        self.assertGreater(len(code), 10)
        for path in code:
            with self.subTest(path=path):
                self._assert_runs_rls(plan_from_files([path]))

    def test_no_step_names_the_file_itself(self):
        for job_name, _, step in _steps():
            self.assertNotIn("test_rls.py", step.get("run", ""), job_name)

    def test_aggregate_still_depends_on_backend(self):
        """The aggregate gate must keep the backend job in its
        ``needs``."""
        aggregate = _ci()["jobs"]["aggregate"]
        self.assertIn(
            "backend",
            aggregate.get("needs", []),
            "aggregate must continue to depend on the backend job (T11 contract)",
        )

    def test_backend_job_does_not_reference_legacy_sport_test_credentials(self):
        """The isolated PostgreSQL service for the backend job was renamed
        from the legacy ``sport_*`` triple to a coherent ``fourvelo_ci``
        triple. This assertion guards against accidental reintroduction
        of the legacy names in any backend step - those names belong to
        the deprecated ``sport`` branding and must not appear in the
        canonical 4VELO CI configuration.
        """
        backend = _ci()["jobs"]["backend"]
        text = yaml.safe_dump(backend, sort_keys=False)
        for forbidden in ("sport_user", "sport_pass", "sport_test"):
            self.assertNotIn(
                forbidden,
                text,
                (
                    f"backend job must not reference legacy {forbidden!r}; "
                    f"use the fourvelo_ci triple instead"
                ),
            )
        # Positive: the new triple must be present in the service config.
        self.assertIn(
            "fourvelo_ci",
            yaml.safe_dump(_ci()["jobs"]["backend"]["services"], sort_keys=False),
            "backend postgres service must declare the fourvelo_ci triple",
        )


class ScriptsRoutingTests(unittest.TestCase):
    """Scripts (Python) runs the Docker contracts, so it must start when their inputs change."""

    @staticmethod
    def _starts_scripts(path: str) -> bool:
        steps = _ci()["jobs"]["changes"]["steps"]
        filters = yaml.safe_load(next(s for s in steps if s.get("id") == "filter")["with"]["filters"])
        return any(fnmatch.fnmatchcase(path, pattern) for pattern in filters["scripts"])

    def test_docker_inputs_start_the_job(self):
        for path in (".dockerignore", "admin/.dockerignore", "admin/Dockerfile"):
            with self.subTest(path=path):
                self.assertTrue((REPO / path).is_file())
                self.assertTrue(self._starts_scripts(path))

    def test_other_admin_files_do_not(self):
        for path in ("admin/src/App.tsx", "admin/index.html"):
            with self.subTest(path=path):
                self.assertFalse(self._starts_scripts(path))


if __name__ == "__main__":
    unittest.main()
