"""DS05-T03 routing contract for .github/workflows/4velo-ds01.yml (no YAML library, no network).

  python routing_check.py [--workflow FILE]

RUN: a change to the baseline generator, the manifest, the prototypes or this check must start the workflow.
DEFER/SKIP: a change to DS05-T03 prose (README), other DS cards, mobile/backend or `main`-only paths must not (no heavy proof,
no new trigger). Also fail-closed: the only trigger is `push` on design/423-first-run (no pull_request, schedule, workflow_dispatch),
the baselines step runs `--check` without `|| true`, the manifest is committed, no Android prebuild/Gradle in the workflow.
Exit 1 on any violation.
"""
import re, sys, argparse
from pathlib import Path

HERE = Path(__file__).resolve().parent
WF = HERE.parents[5] / ".github" / "workflows" / "4velo-ds01.yml"
RUN = ["docs/design/4velo/design-system/DS05-T03/scripts/baselines.py", "docs/design/4velo/design-system/DS05-T03/scripts/routing_check.py",
       "docs/design/4velo/design-system/DS05-T03/manifest.json", "docs/design/prototypes/e5-10/ride-flow/ride.css",
       "docs/design/prototypes/e5-program-bridge/bridge.css", ".github/workflows/4velo-ds01.yml",
       "docs/design/4velo/design-system/DS06-T01/scripts/states_inventory.py", "docs/design/4velo/design-system/DS06-T01/states-inventory.json",
       "docs/design/prototypes/e5-10/shared/states.css", "docs/design/prototypes/e5-10/shared/motion.css"]
SKIP = ["docs/design/4velo/design-system/DS05-T03/README.md", "docs/design/4velo/design-system/DS-05_KARTA.md",
        "docs/design/4velo/design-system/DS05-T02/README.md", "docs/design/4velo/design-system/DS06-T01/README.md",
        "docs/design/4velo/design-system/DS-06-07_KARTA.md", "docs/design/4velo/design-system/DS-06-07_DECYZJE.md", "mobile/app/index.tsx", "backend/app/main.py", "README.md"]


def rx(glob):
    out = re.escape(glob).replace(r"\*\*", ".*").replace(r"\*", "[^/]*")
    return re.compile("^" + out + "$")


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--workflow", default=str(WF)); a = ap.parse_args()
    text = Path(a.workflow).read_text(encoding="utf-8"); errs = []
    head = text.split("permissions:")[0]
    paths = re.findall(r"^\s+- '([^']+)'$", head, re.M)
    if not paths: errs.append("no push paths found")
    if re.findall(r"^  (\w[\w-]*):", head, re.M) != ["push"]: errs.append("triggers other than push: " + str(re.findall(r"^  (\w[\w-]*):", head, re.M)))
    if "branches: [design/423-first-run]" not in head: errs.append("push branch filter changed")
    for p in RUN:
        if not any(rx(g).match(p) for g in paths): errs.append(f"RUN expected, path not routed: {p}")
    for p in SKIP:
        if any(rx(g).match(p) for g in paths): errs.append(f"DEFER/SKIP expected, path routed: {p}")
    if not re.search(r"^\s+CHECK_TIMEOUT=\d+ check baselines python \S*DS05-T03/scripts/baselines\.py --check\b[^|;&]*$", text, re.M): errs.append("baselines --check step missing or not a plain check")
    if re.search(r"baselines[^\n]*(\|\|\s*true|continue-on-error)", text) or "continue-on-error" in text: errs.append("baselines/job not fail-closed")
    if not re.search(r"^\s+check routing python \S*DS05-T03/scripts/routing_check\.py$", text, re.M): errs.append("routing step missing")
    if not (HERE.parent / "manifest.json").exists(): errs.append("manifest.json not committed (fail-closed baseline)")
    if re.search(r"prebuild|gradlew|assembleDebug|expo ", text): errs.append("Android prebuild/Gradle in the workflow")
    for e in errs: print("FAIL", e)
    print(f"routing_check: {len(paths)} path filters, {len(RUN)} RUN and {len(SKIP)} DEFER/SKIP cases, {len(errs)} violation(s)")
    sys.exit(1 if errs else 0)


if __name__ == "__main__":
    main()
