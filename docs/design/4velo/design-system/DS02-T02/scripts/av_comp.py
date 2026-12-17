import sys
from pathlib import Path
root=Path(sys.argv[1]); tok=root/'e5-10/shared/tokens.css'
C=[
("--av-screen-face","linear-gradient(var(--av-bg-top) 40%,var(--av-bg-bottom))","Tło ekranu PERSONAL (R1, intro)"),
("--av-screen-face-flat","linear-gradient(var(--av-bg-top),var(--av-bg-bottom))","Tło ekranu RIDE i mostu"),
("--av-card-face","linear-gradient(var(--av-card-top),var(--av-card-bottom))","Kafel / karta"),
("--av-btn-secondary-face","linear-gradient(var(--av-ivory-fffefa),var(--av-sand-f8ebd9))","Przycisk drugorzędny R1"),
("--av-btn-secondary-shadow","0 2px 1px var(--av-ochre-b69770),0 4px 6px var(--av-shade-54371733)","Przycisk drugorzędny R1"),
("--av-ride-action-face","linear-gradient(var(--av-ivory-fff9ee),var(--av-ochre-d4b68f))","RIDE akcja (dzień)"),
("--av-ride-end-face","linear-gradient(var(--av-ivory-fff9f3),var(--av-sand-e5b496))","RIDE Zakończ (dzień)"),
("--av-ops-btn-primary-face","linear-gradient(var(--av-ivory-fff9ee),var(--av-sand-e6cca7))","OPERATIONS przycisk główny"),
("--av-ops-btn-primary-shadow","0 2px 3px var(--av-shade-55341632)","OPERATIONS przycisk główny"),
("--av-ops-card-shadow","0 3px 4px var(--av-shade-563c2814)","OPERATIONS karta"),
("--av-bridge-btn-primary-face","linear-gradient(var(--av-ivory-fff6e6),var(--av-ochre-d6b389))","Most COMPETE/COOPERATE przycisk główny"),
("--av-nav-rail-face","linear-gradient(var(--av-ivory-fffaf3),var(--av-sand-e9daca))","Nawigacja · szyna"),
("--av-nav-rail-shadow","0 4px 3px var(--av-shade-5534164d)","Nawigacja · szyna"),
("--av-nav-selected-face","linear-gradient(var(--av-sand-f9e7c4),var(--av-ochre-bd996a))","Nawigacja · aktywna pozycja"),
("--av-nav-selected-shadow","inset 0 1px 1px var(--av-ivory-fff9e6),0 1px 1px var(--av-shade-83552844)","Nawigacja · aktywna pozycja"),
("--av-nav-map-face","linear-gradient(var(--av-sand-ffeac6),var(--av-ochre-d69d54))","Nawigacja · Mapa"),
("--av-nav-map-shadow","0 3px 0 var(--av-brown-976431),0 5px 3px var(--av-shade-55341640)","Nawigacja · Mapa"),
]
files=[p for d in ('e5-10','e5-operations','e5-program-bridge') for p in (root/d).rglob('*.css') if p!=tok and 'tests' not in p.parts]
used=[]
for name,val,desc in C:
    n=0
    for p in files:
        t=p.read_text(encoding='utf-8')
        if val in t: n+=t.count(val); p.write_text(t.replace(val,f'var({name})'),encoding='utf-8')
    assert n, name
    used.append((name,val,desc)); print(name,n)
t=tok.read_text(encoding='utf-8').rstrip()
assert t.endswith('}')
add='\n'.join(f"  /* {d} */ {n}:{v};" for n,v,d in used)
tok.write_text(t[:-1].replace("  /* COMPONENT · primary button A (DS02-D01) */","  /* COMPONENT · primary button A (DS02-D01) */")+"  /* COMPONENT · other parts, values 1:1 */\n"+add+"\n}\n",encoding='utf-8')
