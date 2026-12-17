"""Contract for the DS-01 push workflow. Run at repository root with PyYAML."""
import fnmatch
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
        subprocess.run(['bash','-n'], input=step['run'], text=True, check=True)
assert steps[-1]['if'] == 'always()'
assert steps[-2]['run'].count('check.py') == 3
print('PASS DS01 trigger RUN/SKIP, read-only permissions, shell syntax and artifact step')
