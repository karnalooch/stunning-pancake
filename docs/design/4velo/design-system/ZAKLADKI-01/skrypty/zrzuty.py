"""ZAKLADKI-01: zrzuty ekranow i kontrole. Uzycie: python zrzuty.py [axe.min.js]  (Playwright + Chromium, lokalnie, jedna przegladarka)
Zapisuje ekrany/{po,przed}-*.png (360 dp, 2x), apk4/NN-*.png (czwarty APK), przeglad-*.png i kontrola.json. Kod 1 = naruszenie."""
import io, json, re, sys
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
keys = lambda f: re.findall(r"^ '?([a-z][a-z-]*)'?:\(\)=>", (HERE/f).read_text(encoding="utf-8").split("const S={")[1], re.M)
PO, PRZED = keys("ekrany.html"), keys("przed.html")
APK = [k for k in PO if k.startswith("apk-")]; PO = [k for k in PO if k not in APK]; (D/"apk4").mkdir(exist_ok=True)
JS = """()=>{const w=innerWidth,o=[],m=document.querySelector('main');if(document.documentElement.scrollWidth>w)o.push('poziome przewijanie '+document.documentElement.scrollWidth)
for(const n of m.querySelectorAll('*')){const r=n.getBoundingClientRect();if(!r.width)continue
 if(r.left<-.5||r.right>w+.5)o.push('poza ekranem '+n.tagName+'.'+n.className)
 const s=getComputedStyle(n);if(n.tagName!='INPUT'&&n.clientWidth&&s.display!='inline'&&(n.scrollWidth>n.clientWidth+1||(s.overflowY!='visible'&&n.scrollHeight>n.clientHeight+1)))o.push('uciety '+n.tagName+'.'+n.className+' '+n.textContent.slice(0,30))}
const c=[...m.querySelectorAll('button,input')].map(n=>[n,(n.closest('label')||n).getBoundingClientRect()]),t=n=>n.textContent||n.closest('label')?.textContent||n.id
for(const[n,r]of c)if(r.height<47.9||r.width<47.9)o.push('dotyk '+Math.round(r.width)+'x'+Math.round(r.height)+' '+t(n))
c.forEach(([a,x],i)=>c.slice(i+1).forEach(([b,y])=>{if(x.left<y.right-1&&y.left<x.right-1&&x.top<y.bottom-1&&y.top<x.bottom-1)o.push('nachodzi '+t(a)+' / '+t(b))}))
const L=[];for(const n of m.querySelectorAll('*'))for(const x of n.childNodes)if(x.nodeType==3&&x.data.trim()){const g=document.createRange();g.selectNodeContents(x);for(const r of g.getClientRects())L.push([x.data.trim().slice(0,24),r,x])}
L.forEach(([a,x,p],i)=>L.slice(i+1).forEach(([b,y,s])=>{if(p!=s&&Math.min(x.right,y.right)-Math.max(x.left,y.left)>1&&Math.min(x.bottom,y.bottom)-Math.max(x.top,y.top)>6)o.push('tekst na tekscie '+a+' / '+b)}))
for(const n of m.querySelectorAll('.tabs button')){const g=document.createRange();g.selectNodeContents(n.lastChild);if(g.getClientRects().length>1)o.push('zlamana etykieta '+t(n))}
for(const i of m.querySelectorAll('img'))if(!i.naturalWidth)o.push('brak obrazu '+i.src);return o}"""
rep = {}
with sync_playwright() as pw:
    b = pw.chromium.launch()
    def shot(page, q, w, h, name, check=True):
        c = b.new_context(viewport=dict(width=w, height=h), device_scale_factor=2, reduced_motion="reduce"); p = c.new_page(); errs = []
        p.on("pageerror", lambda e: errs.append("blad JS " + str(e))); p.goto(BASE + page + "?" + q); p.evaluate("document.fonts.ready.then(()=>1)")
        H = p.evaluate("Math.ceil(document.documentElement.scrollHeight)")
        if H > h: p.set_viewport_size(dict(width=w, height=H))   # cala wysokosc, dolna belka na koncu
        if not check: assert not errs, (name, errs)
        else:
            r = errs + p.evaluate(JS)
            if AXE and w == 360:
                p.evaluate(AXE)
                for v in p.evaluate("axe.run('main',{runOnly:['wcag2a','wcag2aa','wcag21aa']})")["violations"]:
                    r += [f"axe {v['id']}: {n['target']} {n.get('failureSummary','')[:200]}" for n in v["nodes"]]
            rep[name] = r
        im = Image.open(io.BytesIO(p.screenshot())).convert("RGB"); c.close(); return im
    G = {"360": [], "412": [], "360-tekst200": []}
    for k in PO:
        im = shot("ekrany.html", f"e={k}", 360, 800, f"{k} 360"); im.save(OUT/f"po-{k}.png", optimize=True); G["360"].append((k, im))
        G["412"].append((k, shot("ekrany.html", f"e={k}", 412, 915, f"{k} 412")))
        big = shot("ekrany.html", f"e={k}&skala=200", 360, 800, f"{k} 360 tekst 200%"); G["360-tekst200"].append((k, big))
        if "-" not in k: big.save(OUT/f"po-{k}-tekst200.png", optimize=True)
    for n, k in enumerate(APK, 1):   # osobne obrazy 720 px, w kolejnosci ogladania
        for w, h in ((360, 800), (412, 915)):
            for s, t in (("", ""), ("&skala=200", "-tekst200")):
                im = shot("ekrany.html", f"e={k}{s}", w, h, f"{k} {w}{t}"); G.setdefault(f"apk4-{w}{t}", []).append((k, im))
                if w == 360: im.save(D/"apk4"/f"{n:02}-{k[4:]}{t}.png", optimize=True)
    for k in PRZED: shot("przed.html", f"e={k}", 360, 800, k, False).save(OUT/f"przed-{k}.png", optimize=True)
    b.close()
for g, l in G.items():
    W = l[0][1].width // 2; n = 10; rows = [l[i:i+n] for i in range(0, len(l), n)]; hs = [max(i.height//2 for _, i in r) + 26 for r in rows]
    s = Image.new("RGB", (n*(W+12), sum(hs)), "#777"); y = 0; d = ImageDraw.Draw(s)
    for r, h in zip(rows, hs):
        for i, (k, im) in enumerate(r): d.text((i*(W+12)+4, y+6), k, fill="#fff"); s.paste(im.resize((W, im.height//2), Image.LANCZOS), (i*(W+12), y+22))
        y += h
    s.quantize(256).save(D/f"przeglad-{g}.png", optimize=True)
bad = {k: v for k, v in rep.items() if v}
(D/"kontrola.json").write_text(json.dumps(dict(stanow=len(rep), axe=bool(AXE), naruszenia=bad), ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
print(len(PO), "ekranow po,", len(APK), "czwarty APK,", len(PRZED), "przed;", len(rep), "stanow, z naruszeniami:", len(bad))
for k, v in bad.items(): print(k, *v[:6], sep="\n   ")
sys.exit(bool(bad))
