"""WEJSCIE-01: zrzuty ekranow i kontrole. Uzycie: python zrzuty.py [axe.min.js]  (Playwright + Chromium, lokalnie, bez sieci zewnetrznej)
Zapisuje ekrany/po-*.png i ekrany/przed-*.png (360 dp, 2x), przeglad-*.png i kontrola.json. Kod 1 = naruszenie."""
import io, json, sys
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright
HERE = Path(__file__).resolve().parent; D = HERE.parent; ROOT = HERE.parents[5]; OUT = D/"ekrany"
AXE = Path(sys.argv[1]).read_text(encoding="utf-8") if len(sys.argv) > 1 else None
class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = ThreadingHTTPServer(("127.0.0.1", 0), partial(Q, directory=str(ROOT))); Thread(target=srv.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{srv.server_port}/{HERE.relative_to(ROOT).as_posix()}/"
PO = {k: f"e={k}" for k in "ladowanie-start ladowanie ladowanie-aktualizacja powitanie logowanie logowanie-blad logowanie-siec logowanie-laczenie rejestracja rejestracja-blad miasto miasto-blad ekipa ekipa-pusta gotowe gotowe-odmowa awaria".split()}
PO |= {"logowanie-klawiatura": "e=logowanie&k=1&pole=h", "rejestracja-klawiatura": "e=rejestracja&k=1&pole=u", "miasto-klawiatura": "e=miasto-szukaj&k=1&pole=s",
       "zgoda-powiadomienia": "e=miasto&sys=powiadomienia", "zgoda-lokalizacja": "e=gotowe&sys=lokalizacja", "zgoda-lokalizacja-tlo": "e=gotowe&sys=tlo"}
PRZED = [k for k in PO if not k.startswith(("ladowanie", "powitanie", "zgoda-lokalizacja-tlo")) and k not in ("logowanie-laczenie", "rejestracja-blad", "ekipa-pusta")]
JS = """()=>{const w=innerWidth,o=[],m=document.querySelector('main');if(document.documentElement.scrollWidth>w)o.push('poziome przewijanie '+document.documentElement.scrollWidth)
for(const n of m.querySelectorAll('*')){const r=n.getBoundingClientRect();if(!r.width)continue
 if(r.left<-.5||r.right>w+.5)o.push('poza ekranem '+n.tagName+'.'+n.className)
 if(n.tagName!='INPUT'&&n.clientWidth&&n.scrollWidth>n.clientWidth+1&&getComputedStyle(n).display!='inline')o.push('uciety '+n.tagName+'.'+n.className+' '+n.textContent.slice(0,30))}
const c=[...m.querySelectorAll('button,input')].map(n=>[n,n.getBoundingClientRect()]),t=n=>n.textContent||n.id
for(const[n,r]of c)if(r.height<47.9||r.width<47.9)o.push('dotyk '+Math.round(r.width)+'x'+Math.round(r.height)+' '+t(n))
c.forEach(([a,x],i)=>c.slice(i+1).forEach(([b,y])=>{const p=a.closest('.pass');if(p&&p==b.closest('.pass'))return;if(x.left<y.right-1&&y.left<x.right-1&&x.top<y.bottom-1&&y.top<x.bottom-1)o.push('nachodzi '+t(a)+' / '+t(b))}))
for(const i of m.querySelectorAll('img'))if(!i.naturalWidth)o.push('brak obrazu '+i.src);return o}"""
rep = {}
with sync_playwright() as pw:
    b = pw.chromium.launch()
    def shot(page, q, w, h, name, full=False, check=True):
        c = b.new_context(viewport=dict(width=w, height=h), device_scale_factor=2, reduced_motion="reduce"); p = c.new_page(); errs = []
        p.on("pageerror", lambda e: errs.append("blad JS " + str(e))); p.goto(BASE + page + "?" + q); p.evaluate("document.fonts.ready"); p.wait_for_timeout(80)
        if full and p.evaluate("document.documentElement.scrollHeight>innerHeight"):   # cala wysokosc: okno rosnie do tresci, paski zostaja na brzegach
            p.add_style_tag(content=f"main{{min-height:{h}px!important}}.hero{{height:min(67cqw,{round(h*.31)}px)!important}}.hero.low{{height:min(40cqw,{round(h*.21)}px)!important}}")
            p.set_viewport_size(dict(width=w, height=p.evaluate("Math.ceil(document.documentElement.scrollHeight)")))
        if check:
            r = errs + p.evaluate(JS)
            if AXE and w == 360:
                p.evaluate(AXE)
                for v in p.evaluate("axe.run('main',{runOnly:['wcag2a','wcag2aa','wcag21aa']})")["violations"]:
                    r += [f"axe {v['id']}: {n['target']} {n.get('failureSummary','')[:200]}" for n in v["nodes"]]
            rep[name] = r
        im = Image.open(io.BytesIO(p.screenshot())).convert("RGB"); c.close(); return im
    G = {"360": [], "412": [], "360-tekst200": []}
    for k, q in PO.items():
        full = "k=1" not in q and "sys" not in q
        im = shot("ekrany.html", q, 360, 800, f"{k} 360", full); im.save(OUT/f"po-{k}.png", optimize=True); G["360"].append((k, im))
        G["412"].append((k, shot("ekrany.html", q, 412, 915, f"{k} 412", full)))
        if full: G["360-tekst200"].append((k, shot("ekrany.html", q + "&skala=200", 360, 800, f"{k} 360 tekst 200%", True)))
    for k in ("powitanie", "logowanie-blad", "gotowe"): dict(G["360-tekst200"])[k].save(OUT/f"po-{k}-tekst200.png", optimize=True)
    for k in PRZED: shot("przed.html", PO[k], 360, 800, k, "k=1" not in PO[k] and "sys" not in PO[k], False).save(OUT/f"przed-{k}.png", optimize=True)
    b.close()
for g, l in G.items():
    W = l[0][1].width // 2; n = 8; rows = [l[i:i+n] for i in range(0, len(l), n)]; hs = [max(i.height//2 for _, i in r) + 26 for r in rows]
    s = Image.new("RGB", (n*(W+12), sum(hs)), "#777"); y = 0; d = ImageDraw.Draw(s)
    for r, h in zip(rows, hs):
        for i, (k, im) in enumerate(r): d.text((i*(W+12)+4, y+6), k, fill="#fff"); s.paste(im.resize((W, im.height//2), Image.LANCZOS), (i*(W+12), y+22))
        y += h
    s.save(D/f"przeglad-{g}.png", optimize=True)
bad = {k: v for k, v in rep.items() if v}
(D/"kontrola.json").write_text(json.dumps(dict(stanow=len(rep), axe=bool(AXE), naruszenia=bad), ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
print(len(rep), "stanow, z naruszeniami:", len(bad))
for k, v in bad.items(): print(k, *v, sep="\n   ")
sys.exit(bool(bad))
