"""Contract for the DS-01 push workflow. Run at repository root with PyYAML."""
import fnmatch
import re
import shutil
from pathlib import Path
import subprocess
import yaml

workflow = '.github/workflows/4velo-ds01.yml'
data = yaml.load(Path(workflow).read_text(), Loader=yaml.BaseLoader)
assert list(data['on']) == ['push']
trigger = data['on']['push']
assert data['permissions'] == {'contents': 'read'}
branch = 'design/423-first-run'
assert trigger['branches'] == [branch]
def runs(ref, path):
    return ref in trigger['branches'] and any(fnmatch.fnmatchcase(path, p) for p in trigger['paths'])

for path in [workflow, 'docs/design/prototypes/check-ds01.cjs',
             'docs/design/prototypes/e5-10/shared/navigation.css',
             'docs/design/prototypes/e5-program-bridge/bridge.js']:
    assert runs(branch, path) and not runs('main', path)
for path in ['mobile/src/app.ts', 'docs/design/4velo/design-system/DS01-T02/results-firefox.json']:
    assert not runs(branch, path)
steps = data['jobs']['navigation']['steps']
for step in steps:
    if 'run' in step:
        subprocess.run([shutil.which('bash'),'-n'], input=step['run'], text=True, check=True)
assert steps[-1]['if'] == 'always()'
# The test step is a list of `check <label> <command>` lines (the old count of 'check.py' == 3 predates tokens/components/layout/... checks).
# Assert what the contract needs: unique labels, and the required suites with the exact script each one runs.
checks = re.findall(r'^\s*(?:CHECK_TIMEOUT=\d+ )?check (\S+) (.+)$', steps[-2]['run'], re.M)
labels = [label for label, _ in checks]
assert len(labels) == len(set(labels)), 'duplicate check label'
commands = dict(checks)
for label, script in {'chromium': 'check-ds01.cjs', 'firefox': 'check-ds01.cjs', 'shared': 'e5-10/shared/check.py',
                      'r1': 'e5-10/r1/tests/check.py', 'r1-f': 'e5-10/r1-f/tests/check.py', 'bridge': 'e5-program-bridge/tests/check.py',
                      'ride-flow': 'e5-10/ride-flow/tests/check.py', 'layout': 'e5-10/shared/layout_check.py',
                      'focus-chromium': 'e5-10/shared/focus_tab_check.cjs', 'a11y': 'a11y_inventory.py',
                      'baselines': 'baselines.py --check'}.items():
    assert label in commands and script in commands[label], f'required check {label} ({script}) missing or changed: {commands.get(label)}'
print(f'PASS DS01 trigger RUN/SKIP, read-only permissions, shell syntax, {len(checks)} checks with the required suites, artifact step')
