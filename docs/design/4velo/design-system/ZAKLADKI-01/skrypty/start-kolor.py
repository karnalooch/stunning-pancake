"""ZAKLADKI-01: kolor przycisku Start, warianty 0-3. Uzycie: python start-kolor.py <axe.min.js>  (jedna przegladarka, tylko te stany)
Zapisuje grafiki/ui-*-<kolor>*.png, start-kolor/*.png i start-kolor/kontrola.json. Kod 1 = naruszenie albo za maly kontrast."""
import io, json, re, sys
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
from PIL import Image
from playwright.sync_api import sync_playwright
HERE = Path(__file__).resolve().parent; D = HERE.parent; ROOT = HERE.parents[5]; OUT = D/"start-kolor"; OUT.mkdir(exist_ok=True)
AXE = Path(sys.argv[1]).read_text(encoding="utf-8")
JS = re.search(r'^JS = """(.*?)"""', (HERE/"zrzuty.py").read_text(encoding="utf-8"), re.M | re.S)[1]   # te same kontrole
DAY = ROOT/"docs/design/prototypes/e5-10/assets/icons/day"
for n, c in (("ui-play", "445f26"), ("ui-play", "3e5425"), ("ui-arrow-right", "3e5425")):
    for s in ("", "@2x", "@3x"):
        a = Image.open(DAY/f"{n}{s}.png").convert("RGBA").getchannel("A"); im = Image.new("RGBA", a.size, "#" + c); im.putalpha(a); im.save(D/"grafiki"/f"{n}-{c}{s}.png", optimize=True)
rgb = lambda h: [int(h[i:i+2], 16) for i in (1, 3, 5)]
def lum(c): v = [x/255 for x in c]; v = [x/12.92 if x <= .04045 else ((x+.055)/1.055)**2.4 for x in v]; return .2126*v[0] + .7152*v[1] + .0722*v[2]
def kon(a, b): x, y = sorted((lum(rgb(a)), lum(rgb(b)))); return (y+.05)/(x+.05)
ZL, PR, CI, JA = ["#ffeac6", "#d69d54"], ["#fff9ee", "#edd8bd", "#d1af84"], ["#576f34", "#456127", "#385324"], ["#e6ecd8", "#bccb94"]
V = {"0": (ZL, PR, "#28221c", "#28221c", "#694019"), "1": (ZL, PR, "#28221c", "#445f26", "#694019"), "2": (CI, CI, "#fff5e6", "#fff5e6", "#fff5e6"), "3": (JA, JA, "#3e5425", "#3e5425", "#3e5425")}
K, rep = {}, {}
for w, (belka, btn, napis, troj, obrys) in V.items():
    for co, tlo in (("belka", belka), ("przycisk", btn)):
        for el, kolor, prog in (("napis", napis, 4.5), ("trojkat", troj, 3)) + ((("obrys wybranego", obrys, 3),) if co == "belka" else ()):
            k = [kon(kolor, t) for t in tlo]; K[f"{w} {co} {el}"] = dict(kolor=kolor, tlo=tlo, kontrast=[int(x*100)/100 for x in k], prog=prog)
            if min(k) < prog: rep[f"kontrast {w} {co} {el}"] = [f"{min(k):.2f} < {prog}"]
class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = ThreadingHTTPServer(("127.0.0.1", 0), partial(Q, directory=str(ROOT))); Thread(target=srv.serve_forever, daemon=True).start()
NAZ = {"0": "obecny-zloty", "1": "oliwkowy-trojkat", "2": "ciemny-oliwkowy", "3": "jasny-oliwkowy"}; big = []
with sync_playwright() as pw:
    b = pw.chromium.launch()
    for w in V:
        for opis, q, szer in (("obraz 360", "&obraz=1", 360), ("start 360", "", 360), ("belka 360", "&e=belka", 360), ("start 360 tekst 200%", "&skala=200", 360), ("belka 360 tekst 200%", "&e=belka&skala=200", 360), ("start 412", "", 412)):
            p = b.new_page(viewport=dict(width=szer, height=200), device_scale_factor=2, reduced_motion="reduce"); r = []
            p.on("pageerror", lambda e: r.append("blad JS " + str(e))); p.goto(f"http://127.0.0.1:{srv.server_port}/{HERE.relative_to(ROOT).as_posix()}/start-kolor.html?w={w}{q}"); p.evaluate("document.fonts.ready.then(()=>1)")
            p.set_viewport_size(dict(width=szer, height=p.evaluate("Math.ceil(document.querySelector('main').getBoundingClientRect().height)")))
            r += p.evaluate(JS); p.evaluate(AXE)
            for v in p.evaluate("axe.run('main',{runOnly:['wcag2a','wcag2aa','wcag21aa']})")["violations"]: r += [f"axe {v['id']}: {n['target']} {n.get('failureSummary','')[:200]}" for n in v["nodes"]]
            rep[f"{w} {opis}"] = r; im = Image.open(io.BytesIO(p.screenshot())).convert("RGB"); p.close()
            if opis == "obraz 360": im.save(OUT/f"{w}-{NAZ[w]}.png", optimize=True)
            if "200%" in opis: big.append((int(w), opis, im))
    b.close()
H = max(i.height for _, o, i in big if o.startswith("start")); s = Image.new("RGB", (4*740-20, H + 40 + max(i.height for _, o, i in big if o.startswith("belka"))), "#777")
for w, o, im in big: s.paste(im, (w*740, 0 if o.startswith("start") else H + 40))
s.resize((s.width//2, s.height//2), Image.LANCZOS).save(OUT/"tekst200.png", optimize=True)
bad = {k: v for k, v in rep.items() if v}
(OUT/"kontrola.json").write_text(json.dumps(dict(stanow=24, axe=True, kontrasty=K, naruszenia=bad), ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
for k, v in K.items(): print(k, v["kolor"], v["kontrast"])
print("naruszenia:", json.dumps(bad, ensure_ascii=False, indent=1)); sys.exit(bool(bad))
