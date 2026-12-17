import re,sys
from pathlib import Path
comp=[("linear-gradient(#fff9ee,#edd8bd 47%,#d1af84)","var(--av-btn-a-face)"),
("inset 0 2px 3px #fff9,inset 0 -3px 4px #b2834b50,0 2px 1px #b98550,0 6px 7px #54371744","var(--av-btn-a-shadow)"),
("0 12px 36px #43331f29","var(--av-shadow-frame)"),
("0 2px 3px #55341655","var(--av-shadow-e2)")]
hexes={"#fffaf4":"bg-top","#f7ecdd":"bg-bottom","#fffdf8":"card-top","#f1e2ce":"card-bottom","#fffdfa":"field","#fffdf9":"edge-light","#171d21":"ink","#28221c":"ink-button","#854811":"label","#8e2921":"error","#d5c2ab":"line","#d5c6b5":"line-ops","#876e55":"field-border","#784718":"check","#073e61":"focus","#194d73":"compete","#456127":"cooperate","#80501e":"explore","#8d3e2f":"progress"}
for f in sys.argv[1:]:
    p=Path(f); t=p.read_text(encoding='utf-8'); o=t; n=0
    for a,b in comp: n+=t.count(a); t=t.replace(a,b)
    for h,v in hexes.items():
        t,k=re.subn(re.escape(h)+r'(?![0-9a-fA-F])',f'var(--av-{v})',t,flags=re.I); n+=k
    # radii only in declarations
    t,k=re.subn(r'border-radius:\s*12px(?=\s*[;}])','border-radius:var(--av-radius-field)',t); n+=k
    t,k=re.subn(r'border-radius:\s*18px(?=\s*[;}])','border-radius:var(--av-radius-card)',t); n+=k
    if t!=o: p.write_text(t,encoding='utf-8')
    print(f,n)
