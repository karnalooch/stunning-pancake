"""Generate 3-tier tokens.css and replace remaining colour literals 1:1."""
import re, colorsys, sys
from pathlib import Path
root=Path(sys.argv[1]); tok=root/'e5-10/shared/tokens.css'
css=sorted(p for d in ('e5-10','e5-operations','e5-program-bridge') for p in (root/d).rglob('*.css') if p!=tok and 'tests' not in p.parts)
HEX=re.compile(r'(?<![\w-])#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})(?![\w-])')
def full(h):
    h=h.lower()
    if len(h) in (3,4): h=''.join(c*2 for c in h)
    return h
def family(h):
    f=full(h); r,g,b=(int(f[i:i+2],16)/255 for i in (0,2,4))
    if len(f)==8 and f[6:]!='ff': return 'shade'
    hh,l,s=colorsys.rgb_to_hls(r,g,b); hue=hh*360
    if l>=.93: return 'ivory'
    if l>=.72: return 'sand' if s>.15 else 'stone'
    if s<.12 or l<.2: return 'graphite'
    if 180<=hue<=250: return 'blue'
    if 60<=hue<180: return 'olive'
    if hue<20 or hue>=340: return 'terra'
    return 'brown' if l<.5 else 'ochre'
def name(h): return f'--av-{family(h)}-{h.lower()}'
# old tier-1 file: semantic/component definitions with literals
old=tok.read_text(encoding='utf-8')
defs=re.findall(r'^\s*(--av-[\w-]+):(.+);\s*$',old,flags=re.M)
base={}
def basevar(m):
    h=m.group(1); base.setdefault(h.lower(), h); return f'var({name(h)})'
total=0
for p in css:
    t=p.read_text(encoding='utf-8'); n=len(HEX.findall(t))
    if n:
        p.write_text(HEX.sub(basevar,t),encoding='utf-8'); total+=n; print(p.relative_to(root), n)
sem,comp=[],[]
COMP={'--av-btn-a-face','--av-btn-a-shadow'}
for k,v in defs:
    v2=HEX.sub(basevar,v.strip())
    if k.startswith('--av-radius'):
        px=v.strip(); bk=f'--av-size-{px}'; base.setdefault(bk,px); v2=f'var({bk})'
    (comp if k in COMP else sem).append((k,v2))
lines=["/* DS02-T02 · ALPINE IVORY tokens, three tiers. Generated 1:1 from prototype values (no merging).",
" * BASE: raw values only (name = family + exact hex). SEMANTIC: roles, reference BASE only.",
" * COMPONENT: component parts, reference SEMANTIC or BASE. Stylesheets may use any tier.",
" * Changing a value changes every screen that uses it: re-run screenshots, tokens_check.py and check.py. */",
":root{","  /* BASE · colours */"]
cols=sorted((k for k in base if not k.startswith('--')), key=lambda h:(family(h),h))
for h in cols: lines.append(f"  {name(h)}:#{base[h]};")
lines.append("  /* BASE · sizes */")
for k in sorted(k for k in base if k.startswith('--')): lines.append(f"  {k}:{base[k]};")
lines.append("  /* SEMANTIC */")
lines+= [f"  {k}:{v};" for k,v in sem]
lines.append("  /* COMPONENT · primary button A (DS02-D01) */")
lines+= [f"  {k}:{v};" for k,v in comp]
lines.append("}")
tok.write_text('\n'.join(lines)+'\n',encoding='utf-8')
print('replaced',total,'base colours',len(cols),'semantic',len(sem),'component',len(comp))
