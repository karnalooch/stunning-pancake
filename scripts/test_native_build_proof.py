"""Contract of the native build proof gate (#657)."""

from __future__ import annotations

import io
import re
import subprocess
import tempfile
import unittest
from contextlib import redirect_stderr
from pathlib import Path

import check_native_build_proof as gate
from plan_affected_tests import is_mobile_native_affecting_path

ROOT = Path(__file__).resolve().parents[1]
HEAD = "cf2b05d993f751cdad6d352c0b9a56749bb367d2"
OTHER = "59972a4008ab831201e3928a348c006fb81f23f8"
MODULE = "mobile/modules/ride-notification/android/build.gradle"

# The files of PR #651 whose Android build was broken while every check was green.
PR_651 = [
    "CHANGELOG.md",
    "admin/package.json",
    "docs/en/operations/MOBILE.md",
    "mobile/__tests__/services/httpConnectionsAndroid.test.ts",
    MODULE,
    "mobile/modules/ride-notification/expo-module.config.json",
    "mobile/package.json",
    "package.json",
    "version.json",
]


def run(run_id=1, sha=HEAD, **overrides):
    """A broker dispatch: it runs on main and names the built SHA in its title."""
    value = {
        "id": run_id,
        "status": "completed",
        "conclusion": "success",
        "head_branch": "main",
        "head_sha": "a" * 40,
        "display_title": f"Mobile Native Smoke gb-android-native-release-pr651-{sha[:12]}",
        "created_at": f"2026-12-20T10:{run_id:02d}:00Z",
        "html_url": f"https://example.invalid/runs/{run_id}",
    }
    value.update(overrides)
    return value


def manifest(run_id=1, sha=HEAD):
    return {"sourceHeadSha": sha, "builtGitSha": sha, "workflowRunId": str(run_id)}


class FakeGitHub:
    def __init__(self, runs=(), manifests=None, error=None):
        self._runs = list(runs)
        self._manifests = manifests or {}
        self._error = error
        self.calls = 0

    def runs(self):
        self.calls += 1
        if self._error:
            raise self._error
        return self._runs

    def manifest(self, run_id):
        return self._manifests.get(run_id)


def check(changed, github):
    return gate.check(changed=changed, github=github, head_sha=HEAD, default_branch="main")


def make_git(root):
    def git(*args):
        return subprocess.run(
            ["git", "-c", "user.name=t", "-c", "user.email=t@example.invalid", *args],
            cwd=root,
            check=True,
            capture_output=True,
            text=True,
        ).stdout.strip()

    return git


class GateTests(unittest.TestCase):
    def test_native_change_without_a_build_is_red(self):
        ok, message = check([MODULE], FakeGitHub())
        self.assertFalse(ok)
        self.assertIn(HEAD, message)

    def test_native_change_with_a_successful_build_is_green(self):
        ok, message = check([MODULE], FakeGitHub([run()], {1: manifest()}))
        self.assertTrue(ok, message)

    def test_build_of_another_sha_does_not_count(self):
        ok, _ = check([MODULE], FakeGitHub([run(sha=OTHER)], {1: manifest(sha=OTHER)}))
        self.assertFalse(ok)

    def test_title_naming_the_sha_is_not_enough(self):
        ok, message = check([MODULE], FakeGitHub([run()], {1: manifest(sha=OTHER)}))
        self.assertFalse(ok)
        self.assertIn("innego SHA", message)

    def test_manifest_of_another_run_does_not_count(self):
        ok, _ = check([MODULE], FakeGitHub([run()], {1: manifest(run_id=9)}))
        self.assertFalse(ok)

    def test_failed_build_is_red_even_after_an_older_success(self):
        github = FakeGitHub([run(1), run(2, conclusion="failure")], {1: manifest()})
        ok, message = check([MODULE], github)
        self.assertFalse(ok)
        self.assertIn("failure", message)

    def test_unfinished_build_is_red(self):
        ok, message = check([MODULE], FakeGitHub([run(status="in_progress", conclusion=None)]))
        self.assertFalse(ok)
        self.assertIn("trwa", message)

    def test_successful_run_without_release_artifact_is_red(self):
        ok, message = check([MODULE], FakeGitHub([run()]))
        self.assertFalse(ok)
        self.assertIn("artefaktu", message)

    def test_manual_dispatch_on_main_is_found_by_its_manifest(self):
        unnamed = run(display_title="Mobile Native Smoke 1")
        ok, message = check([MODULE], FakeGitHub([unnamed], {1: manifest()}))
        self.assertTrue(ok, message)

    def test_runs_without_an_artifact_do_not_use_up_the_manifest_limit(self):
        unnamed = {"display_title": "Mobile Native Smoke 1"}
        newer = [run(i, **unnamed) for i in range(2, 2 + gate.MAX_UNNAMED_MANIFESTS)]
        github = FakeGitHub([run(1, **unnamed), *newer], {1: manifest()})
        ok, message = check([MODULE], github)
        self.assertTrue(ok, message)

    def test_unnamed_runs_are_read_and_looked_up_within_limits(self):
        unnamed = {"display_title": "Mobile Native Smoke 1"}
        for limit, others in (
            (gate.MAX_UNNAMED_MANIFESTS, manifest),
            (gate.MAX_UNNAMED_LOOKUPS, None),
        ):
            with self.subTest(limit=limit):
                newer = range(2, 2 + limit)
                manifests = {i: others(i, OTHER) for i in newer} if others else {}
                manifests[1] = manifest()
                runs = [run(1, **unnamed)] + [
                    run(i, **unnamed, created_at=f"2026-12-21T{i:04d}") for i in newer
                ]
                self.assertFalse(check([MODULE], FakeGitHub(runs, manifests))[0])

    def test_dispatch_from_the_pr_branch_counts_while_the_workflow_is_untouched(self):
        own = run(head_branch="fix/x", head_sha=HEAD, display_title="Mobile Native Smoke 1")
        github = FakeGitHub([own], {1: manifest()})
        self.assertTrue(check([MODULE], github)[0])
        self.assertFalse(check([MODULE, gate.WORKFLOW_PATH], github)[0])

    def test_another_branch_cannot_vouch_for_the_sha(self):
        foreign = run(head_branch="fix/other")
        self.assertFalse(check([MODULE], FakeGitHub([foreign], {1: manifest()}))[0])

    def test_read_error_is_red(self):
        ok, message = check([MODULE], FakeGitHub(error=gate.ProofReadError("HTTP 500")))
        self.assertFalse(ok)
        self.assertIn("HTTP 500", message)

    def test_js_only_change_needs_no_build_and_reads_nothing(self):
        github = FakeGitHub(error=gate.ProofReadError("must not be called"))
        ok, _ = check(["mobile/src/screens/ActiveRide.tsx", "mobile/index.ts"], github)
        self.assertTrue(ok)
        self.assertEqual(github.calls, 0)

    def test_documentation_change_needs_no_build(self):
        github = FakeGitHub()
        self.assertTrue(check(["docs/en/operations/MOBILE.md", "README.md"], github)[0])
        self.assertEqual(github.calls, 0)

    def test_pr_651_is_red_with_only_an_earlier_commit_built(self):
        github = FakeGitHub([run(sha=OTHER)], {1: manifest(sha=OTHER)})
        ok, message = check(PR_651, github)
        self.assertFalse(ok)
        self.assertIn(MODULE, message)

    def test_instructions_name_the_sha_and_both_commands(self):
        text = gate.instructions(HEAD, "651", "main", "123")
        self.assertIn("/gumball proof android-native-release", text)
        self.assertIn(f"-f release=true -f source_sha={HEAD}", text)
        self.assertIn("gh run rerun 123 --failed", text)

    def test_missing_head_sha_is_red(self):
        with redirect_stderr(io.StringIO()):
            self.assertEqual(gate.main(["--repo", "o/r", "--base-sha", HEAD]), 1)


class NativePathTests(unittest.TestCase):
    def test_native_sources_of_the_repository_are_covered(self):
        for path in (
            MODULE,
            "mobile/plugins/withThing.js",
            "mobile/app.config.js",
            "mobile/app.config.ts",
            "mobile/app.plugin.js",
            "mobile/react-native.config.js",
            "mobile/package.json",
            "pnpm-lock.yaml",
            "pnpm-workspace.yaml",
            "patches/react-native@0.83.10.patch",
            "mobile/assets/fonts/InstrumentSans-Bold.ttf",
        ):
            with self.subTest(path=path):
                self.assertTrue(is_mobile_native_affecting_path(path))

    def test_every_file_app_config_builds_into_the_apk_is_native(self):
        text = (ROOT / "mobile" / "app.config.js").read_text(encoding="utf-8")
        referenced = set(re.findall(r"""["']\./([^"'\n]+)["']""", text))
        referenced.discard("assets/favicon.png")  # web only
        self.assertGreater(len(referenced), 4)
        for path in referenced:
            with self.subTest(path=path):
                self.assertTrue(is_mobile_native_affecting_path(f"mobile/{path}"))

    def test_pr_stacked_on_a_native_branch_is_compared_with_the_default_branch(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            git = make_git(root)

            def commit(path):
                target = root / path
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_text(path, encoding="utf-8")
                git("add", ".")
                git("commit", "-qm", path)
                return git("rev-parse", "HEAD")

            git("init", "-q")
            main = commit("README.md")
            git("update-ref", "refs/remotes/origin/main", main)
            parent = commit(MODULE)
            head = commit("mobile/src/a.ts")

            self.assertNotIn(MODULE, gate.changed_files(parent, head, root))
            self.assertIn(MODULE, gate.changed_files("origin/main", head, root))

            with self.assertRaises(gate.ProofReadError):
                gate.changed_files("origin/missing", head, root)
            git("checkout", "-q", "--orphan", "unrelated")
            unrelated = commit("other.txt")
            with self.assertRaises(gate.ProofReadError):
                gate.changed_files("origin/main", unrelated, root)

    def test_deleted_and_renamed_native_files_are_seen(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            git = make_git(root)
            git("init", "-q")
            modules = root / "mobile" / "modules"
            modules.mkdir(parents=True)
            (modules / "deleted.kt").write_text("a\n", encoding="utf-8")
            (modules / "moved.kt").write_text("b\nc\nd\n", encoding="utf-8")
            git("add", ".")
            git("commit", "-qm", "base")
            base = git("rev-parse", "HEAD")
            (modules / "deleted.kt").unlink()
            (modules / "moved.kt").rename(root / "moved.kt")
            git("add", "-A")
            git("commit", "-qm", "head")

            changed = gate.changed_files(base, git("rev-parse", "HEAD"), root)

        self.assertIn("mobile/modules/deleted.kt", changed)
        self.assertIn("mobile/modules/moved.kt", changed)


class WorkflowWiringTests(unittest.TestCase):
    def test_ci_runs_the_gate_with_read_only_permissions_and_aggregates_it(self):
        text = (ROOT / ".github" / "workflows" / "ci.yml").read_text(encoding="utf-8")
        job = text.split("\n  native-build-proof:\n", 1)[1].split("\n  # ────", 1)[0]
        self.assertIn("if: github.event_name == 'pull_request'", job)
        self.assertIn("contents: read", job)
        self.assertIn("actions: read", job)
        self.assertNotIn("write", job)
        self.assertNotIn("secrets.", job)
        self.assertIn("python scripts/check_native_build_proof.py", job)
        self.assertIn("fetch-depth: 0", job)
        self.assertIn("CI_BASE_SHA: origin/${{ github.event.repository.default_branch }}", job)
        self.assertNotIn("pull_request.base", job)
        self.assertNotIn("pull_request_target", text)
        aggregate = text.split("\n  aggregate:\n", 1)[1]
        self.assertIn("native-build-proof]", aggregate)

    def test_broker_dispatch_produces_the_evidence_the_gate_reads(self):
        smoke = (ROOT / gate.WORKFLOW_PATH).read_text(encoding="utf-8")
        for needle in (
            '"sourceHeadSha"',
            '"builtGitSha"',
            '"workflowRunId"',
            "name: mobile-runtime-${{ github.run_id }}",
        ):
            self.assertIn(needle, smoke)


if __name__ == "__main__":
    unittest.main()
