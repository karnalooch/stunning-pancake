"""ZAKLADKI-01: przycisk Ustawienia, warianty 0-3. Uzycie: python ustawienia.py <axe.min.js>  (jedna przegladarka, tylko te stany)
Rysuje od zera ikony ui-koronka i ui-suwaki (siatka 24, obrys 1,5; 24/48/72 px), zapisuje ustawienia/*.png i kontrola.json. Kod 1 = naruszenie."""
import io, json, math, re, sys
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright
HERE = Path(__file__).resolve().parent; D = HERE.parent; ROOT = HERE.parents[5]; OUT = D/"ustawienia"; OUT.mkdir(exist_ok=True)
AXE = Path(sys.argv[1]).read_text(encoding="utf-8"); JS = re.search(r'^JS = """(.*?)"""', (HERE/"zrzuty.py").read_text(encoding="utf-8"), re.M | re.S)[1]
K, INK = 40, "#28221c"
def rysuj(nazwa, fn):
    im = Image.new("RGBA", (24*K, 24*K), INK+"00"); d = ImageDraw.Draw(im); r = .75*K
    def l(p):
        q = [(x*K, y*K) for x, y in p]; d.line(q, fill=INK, width=round(2*r), joint="curve")
        for x, y in q: d.ellipse((x-r, y-r, x+r, y+r), fill=INK)
    fn(l)
    for s, n in ((1, ""), (2, "@2x"), (3, "@3x")): im.resize((24*s, 24*s), Image.LANCZOS).save(OUT/f"{nazwa}{n}.png", optimize=True)
P = lambda r, a: (12+r*math.sin(a), 12-r*math.cos(a))
def kolo(l, r, x=12, y=12): l([(x+r*math.cos(t*math.pi/60), y+r*math.sin(t*math.pi/60)) for t in range(122)])
def koronka(l):   # koronka rowerowa: 15 niskich zebow, 5 ramion dochodzi do wrebow, srodek
    s = 2*math.pi/15; p = []
    for i in range(15):
        c = (i+.5)*s; p += [P(r, c+k*s) for k, r in ((-.3, 8.5), (-.135, 10.3), (.135, 10.3), (.3, 8.5))] + [P(8.5, c+(.3+.4*k/6)*s) for k in range(1, 6)]
    l(p+p[:2]); kolo(l, 2.4)
    for i in range(5): l([P(2.4, 3*i*s), P(8.5, 3*i*s)])
def suwaki(l):
    for y, x in ((6.5, 15.5), (12, 8), (17.5, 14)): l([(3, y), (x-2.2, y)]); l([(x+2.2, y), (21, y)]); kolo(l, 2.2, x, y)
rysuj("ui-koronka", koronka); rysuj("ui-suwaki", suwaki)
def lum(h): v = [int(h[i:i+2], 16)/255 for i in (1, 3, 5)]; v = [x/12.92 if x <= .04045 else ((x+.055)/1.055)**2.4 for x in v]; return .2126*v[0]+.7152*v[1]+.0722*v[2]
kontrast = {t: int(100*(lum(t)+.05)/(lum(INK)+.05))/100 for t in ("#fffefa", "#f8ebd9")}   # ikona na tle przycisku
class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = ThreadingHTTPServer(("127.0.0.1", 0), partial(Q, directory=str(ROOT))); Thread(target=srv.serve_forever, daemon=True).start()
rep, duze = {}, []; NAZ = ["tak-jak-teraz", "sama-zebatka", "zebatka-i-napis", "suwaki"]
if min(kontrast.values()) < 3: rep["kontrast"] = [str(kontrast)]
with sync_playwright() as pw:
    b = pw.chromium.launch()
    for w in range(4):
        for opis, q, szer in (("obraz 360", "&obraz=1", 360), ("360", "", 360), ("360 tekst 200%", "&skala=200", 360), ("412", "", 412)):
            p = b.new_page(viewport=dict(width=szer, height=200), device_scale_factor=2, reduced_motion="reduce"); r = []
            p.on("pageerror", lambda e: r.append("blad JS "+str(e))); p.goto(f"http://127.0.0.1:{srv.server_port}/{HERE.relative_to(ROOT).as_posix()}/ustawienia.html?w={w}{q}"); p.evaluate("document.fonts.ready.then(()=>1)")
            p.set_viewport_size(dict(width=szer, height=p.evaluate("Math.ceil(document.querySelector('main').getBoundingClientRect().height)")))
            r += p.evaluate(JS); p.evaluate(AXE)
            r += [f"axe {v['id']}: {n['target']}" for v in p.evaluate("axe.run('main',{runOnly:['wcag2a','wcag2aa','wcag21aa']})")["violations"] for n in v["nodes"]]
            if p.get_by_role("button", name="Ustawienia", exact=True).count() != 1: r.append("czytnik: brak nazwy Ustawienia")
            rep[f"{w} {opis}"] = r; im = Image.open(io.BytesIO(p.screenshot())).convert("RGB"); p.close()
            if opis == "obraz 360": im.save(OUT/f"{w}-{NAZ[w]}.png", optimize=True)
            if "200%" in opis: duze.append(im)
    b.close()
s = Image.new("RGB", (4*740-20, max(i.height for i in duze)), "#777")
for w, im in enumerate(duze): s.paste(im, (w*740, 0))
s.resize((s.width//2, s.height//2), Image.LANCZOS).save(OUT/"tekst200.png", optimize=True)
zle = {k: v for k, v in rep.items() if v}
(OUT/"kontrola.json").write_text(json.dumps(dict(stanow=16, axe=True, kontrast_ikony=kontrast, naruszenia=zle), ensure_ascii=False, indent=1)+"\n", encoding="utf-8", newline="\n")
print(kontrast, "naruszenia:", json.dumps(zle, ensure_ascii=False, indent=1)); sys.exit(bool(zle))
