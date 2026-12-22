#!/usr/bin/env python3
"""Fail a pull request with native changes until its exact head SHA was built (#657).

Nothing is built here. The script reads the runs of the manually dispatched
``mobile-native-smoke.yml`` and accepts one only when the manifest in its release
artifact names the pull request head SHA. Every read error fails the check.
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

if __package__ in {None, ""}:
    sys.path.insert(0, str(Path(__file__).resolve().parent))

from plan_affected_tests import is_mobile_native_affecting_path

WORKFLOW_FILE = "mobile-native-smoke.yml"
WORKFLOW_PATH = f".github/workflows/{WORKFLOW_FILE}"
BROKER_PROOF = "android-native-release"
# Manual dispatches on the default branch do not name their SHA in the title, so
# each one has to be downloaded to be read. Only the newest ones are: at most
# MAX_UNNAMED_MANIFESTS manifests read, out of MAX_UNNAMED_LOOKUPS runs looked at
# (a run without a release artifact costs a listing, not a download).
MAX_UNNAMED_MANIFESTS = 10
MAX_UNNAMED_LOOKUPS = 50


class ProofReadError(RuntimeError):
    pass


def _run(command: list[str]) -> str:
    completed = subprocess.run(command, capture_output=True, text=True, check=False)
    if completed.returncode != 0:
        detail = completed.stderr.strip() or f"exit code {completed.returncode}"
        raise ProofReadError(f"{' '.join(command[:3])}: {detail}")
    return completed.stdout


def changed_files(base_sha: str, head_sha: str, repo_root: Path | None = None) -> list[str]:
    """Every path changed since the merge base, deletions and both ends of a rename included.

    A missing base ref or no common ancestor is a ``ProofReadError``.
    """
    completed = subprocess.run(
        ["git", "diff", "--name-only", "--no-renames", "-z", f"{base_sha}...{head_sha}"],
        cwd=repo_root,
        capture_output=True,
        check=False,
    )
    if completed.returncode != 0:
        raise ProofReadError(f"git diff: {completed.stderr.decode(errors='replace').strip()}")
    return [path for path in completed.stdout.decode("utf-8").split("\0") if path]


class GitHub:
    def __init__(self, repo: str) -> None:
        self.repo = repo

    def _get(self, path: str) -> dict:
        try:
            result = json.loads(_run(["gh", "api", f"repos/{self.repo}/{path}"]))
        except json.JSONDecodeError as exc:
            raise ProofReadError(f"invalid JSON from GitHub: {exc}") from exc
        if not isinstance(result, dict):
            raise ProofReadError("unexpected response from GitHub")
        return result

    def runs(self) -> list[dict]:
        path = f"actions/workflows/{WORKFLOW_FILE}/runs?event=workflow_dispatch&per_page=100"
        runs = self._get(path).get("workflow_runs")
        if not isinstance(runs, list):
            raise ProofReadError("workflow run list is missing")
        return runs

    def manifest(self, run_id: int) -> dict | None:
        """The release manifest of a run; None when it never had one or it expired."""
        name = f"mobile-runtime-{run_id}"
        listed = self._get(f"actions/runs/{run_id}/artifacts?per_page=100").get("artifacts")
        if not isinstance(listed, list):
            raise ProofReadError("artifact list is missing")
        if not any(a.get("name") == name and not a.get("expired") for a in listed):
            return None
        with tempfile.TemporaryDirectory() as target:
            _run(
                ["gh", "run", "download", str(run_id), "--repo", self.repo]
                + ["--name", name, "--dir", target]
            )
            try:
                manifest = json.loads((Path(target) / "manifest.json").read_text("utf-8"))
            except (OSError, ValueError) as exc:
                raise ProofReadError(f"manifest of run {run_id} is unreadable: {exc}") from exc
        if not isinstance(manifest, dict):
            raise ProofReadError(f"manifest of run {run_id} is not an object")
        return manifest


def find_proof(
    github,
    head_sha: str,
    default_branch: str,
    workflow_changed: bool,
) -> tuple[bool, str]:
    """Return (proven, explanation). The newest finished run that names the SHA decides."""
    unnamed_lookups = 0
    unnamed_manifests = 0
    notes: list[str] = []
    runs = sorted(github.runs(), key=lambda run: run.get("created_at") or "", reverse=True)
    for run in runs:
        title = str(run.get("display_title") or "")
        own_commit = run.get("head_sha") == head_sha
        names_sha = head_sha[:12] in title
        matches = own_commit or names_sha
        url = run.get("html_url")

        if run.get("status") != "completed":
            if matches:
                notes.append(f"budowa tego SHA jeszcze trwa: {url}")
            continue
        conclusion = run.get("conclusion")
        if conclusion in ("cancelled", "skipped"):
            continue
        if conclusion != "success":
            if matches:
                return False, f"ostatnia budowa tego SHA zakończyła się '{conclusion}': {url}"
            continue

        # The workflow definition must be the trusted one: the default branch's,
        # or the commit's own when the pull request does not touch it.
        trusted = run.get("head_branch") == default_branch or (own_commit and not workflow_changed)
        if not trusted:
            if matches:
                notes.append(f"nie liczy się (definicja workflow spoza {default_branch}): {url}")
            continue
        if not matches:
            if (
                "gb-" in title
                or unnamed_manifests >= MAX_UNNAMED_MANIFESTS
                or unnamed_lookups >= MAX_UNNAMED_LOOKUPS
            ):
                continue
            unnamed_lookups += 1

        manifest = github.manifest(int(run["id"]))
        if manifest is not None and not matches:
            unnamed_manifests += 1
        if manifest is None:
            if matches:
                notes.append(f"brak artefaktu release (release=false albo wygasł): {url}")
            continue
        if (
            manifest.get("sourceHeadSha") == head_sha
            and manifest.get("builtGitSha") == head_sha
            and str(manifest.get("workflowRunId")) == str(run["id"])
        ):
            return True, f"udana budowa release tego SHA: {url}"
        if matches:
            notes.append(f"artefakt pochodzi z innego SHA: {url}")
    return False, "; ".join(notes) or "nie ma udanej budowy release dla tego SHA"


def instructions(head_sha: str, pr_number: str, default_branch: str, ci_run_id: str) -> str:
    return "\n".join(
        [
            "Co zrobić:",
            f"  1. Skomentuj PR: /gumball proof {BROKER_PROOF}",
            f"     (nieudaną budowę ponawia: /gumball proof {BROKER_PROOF} retry)",
            "     albo uruchom ręcznie:",
            f"     gh workflow run {WORKFLOW_FILE} --ref {default_branch} -f release=true "
            f"-f source_sha={head_sha} -f pull_request={pr_number or '<numer>'}",
            "  2. Po udanej budowie odśwież tę kontrolę:",
            f"     gh run rerun {ci_run_id or '<id przebiegu CI>'} --failed",
            "  Po wygaśnięciu artefaktu (7 dni) ponów tamtą budowę: gh run rerun <id budowy>.",
        ]
    )


def check(
    *,
    changed: list[str],
    github,
    head_sha: str,
    default_branch: str,
) -> tuple[bool, str]:
    native = sorted(path for path in changed if is_mobile_native_affecting_path(path))
    if not native:
        return True, "Brak zmian natywnych: próbna budowa nie jest wymagana."
    listed = "\n".join(f"  - {path}" for path in native[:20])
    if len(native) > 20:
        listed += f"\n  (+{len(native) - 20} dalszych)"
    header = f"Zmiany natywne:\n{listed}\nSHA: {head_sha}\n"
    try:
        proven, explanation = find_proof(github, head_sha, default_branch, WORKFLOW_PATH in changed)
    except (ProofReadError, KeyError, TypeError, ValueError, AttributeError) as exc:
        return False, f"{header}Błąd odczytu dowodu budowy: {exc}"
    return proven, header + explanation


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", default=os.environ.get("GITHUB_REPOSITORY", ""))
    parser.add_argument("--base-sha", default=os.environ.get("CI_BASE_SHA", ""))
    parser.add_argument("--head-sha", default=os.environ.get("CI_HEAD_SHA", ""))
    parser.add_argument("--pr", default=os.environ.get("CI_PR_NUMBER", ""))
    parser.add_argument("--default-branch", default=os.environ.get("CI_DEFAULT_BRANCH", "main"))
    args = parser.parse_args(argv)

    if not (args.repo and args.base_sha and len(args.head_sha) == 40):
        print("FAIL: brak repozytorium, bazowego SHA albo pełnego SHA PR", file=sys.stderr)
        return 1
    try:
        changed = changed_files(args.base_sha, args.head_sha)
    except (ProofReadError, OSError, UnicodeError) as exc:
        print(f"FAIL: nie da się ustalić zmienionych plików: {exc}", file=sys.stderr)
        return 1

    ok, message = check(
        changed=changed,
        github=GitHub(args.repo),
        head_sha=args.head_sha,
        default_branch=args.default_branch,
    )
    if ok:
        print(f"{message}\nnative-build-proof: PASS")
        return 0
    text = instructions(
        args.head_sha, args.pr, args.default_branch, os.environ.get("GITHUB_RUN_ID", "")
    )
    print(f"{message}\n\n{text}\nnative-build-proof: FAIL", file=sys.stderr)
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a", encoding="utf-8") as handle:
            handle.write(f"### Brak dowodu budowy Androida\n\n```\n{message}\n\n{text}\n```\n")
    return 1


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    sys.exit(main())
