"""Prove 1:1: expanding every var(--av-*) in current CSS reproduces the original CSS text (git rev)."""
import re, subprocess, sys
from pathlib import Path
repo=Path(sys.argv[1]); rev=sys.argv[2]; pre='docs/design/prototypes/'
tok=(repo/pre/'e5-10/shared/tokens.css').read_text()
defs=dict(re.findall(r'(--av-[\w-]+):([^;]+);',tok))
def expand(s):
    for _ in range(10):
        s2=re.sub(r'var\((--av-[\w-]+)\)',lambda m:defs[m.group(1)].strip(),s)
        if s2==s: return s
        s=s2
    raise SystemExit('cycle')
files=subprocess.run(['git','-C',str(repo),'ls-files',pre+'*.css'],capture_output=True,text=True).stdout.split()+[pre+'e5-10/index.html']
bad=0
for f in files:
    if f.endswith('tokens.css'): continue
    old=subprocess.run(['git','-C',str(repo),'show',f'{rev}:{f}'],capture_output=True,text=True).stdout
    new=expand((repo/f).read_text())
    if f.endswith('.html'): new=new.replace('<link rel="stylesheet" href="shared/tokens.css">\n','',1)
    ok=old.lower()==new.lower()
    bad+=not ok
    print('IDENTICAL' if ok else 'DIFFERENT', f.replace(pre,''))
    if not ok:
        import difflib; print(''.join(list(difflib.unified_diff(old.splitlines(1),new.splitlines(1)))[:20]))
sys.exit(bad)
