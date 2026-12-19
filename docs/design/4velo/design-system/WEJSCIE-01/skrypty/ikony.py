"""WEJSCIE-01: ikona na pulpit (3 warianty) i dwie nowe ikony ekranowe stylu B. Rysowane od zera, tylko PNG.
Uzycie: python ikony.py   (Pillow; bez sieci). Plotno ikony adaptacyjnej: 108 dp, maska pokazuje 72 dp, strefa bezpieczna: kolo 66 dp."""
from pathlib import Path
from PIL import Image, ImageDraw
import math
OUT = Path(__file__).resolve().parent.parent / "ikony"
K = 40                      # nadprobkowanie: 1 dp = 40 px
N = 108 * K
def rgb(h): return tuple(int(h[i:i+2], 16) for i in (1, 3, 5))
def grad(a, b):
    a, b = rgb(a), rgb(b); im = Image.new("RGB", (1, 256))
    for y in range(256): im.putpixel((0, y), tuple(round(a[i]+(b[i]-a[i])*y/255) for i in range(3)))
    return im.resize((N, N), Image.BILINEAR).convert("RGBA")
def layer(): return Image.new("RGBA", (N, N), (0, 0, 0, 0))
def P(pts): return [(x*K, y*K) for x, y in pts]
def stroke(d, pts, w, c):
    q = P(pts); d.line(q, fill=c, width=round(w*K), joint="curve"); r = w*K/2
    for x, y in q: d.ellipse((x-r, y-r, x+r, y+r), fill=c)
def ring(d, cx, cy, r, w, c): stroke(d, [(cx+r*math.cos(t*math.pi/60), cy+r*math.sin(t*math.pi/60)) for t in range(121)], w, c)
INK, IVORY, BRONZE = "#171d21", "#fff5e6", "#976431"

def a():   # A: czworka z logo nad grania
    f = layer(); d = ImageDraw.Draw(f)
    s, ox, oy = 36/248, 32.4, 28.6   # czworka: wysokosc 36 dp
    T = lambda pts: [(ox+x*s, oy+(y-96)*s) for x, y in pts]
    d.polygon(P(T([(216,96),(288,96),(232,248),(280,248),(264,295),(216,295),(200,344),(136,344),(152,295),(0,295),(8,264)])), fill=INK)
    d.polygon(P(T([(200,160),(168,248),(104,248)])), fill=(0, 0, 0, 0))
    stroke(d, [(34.5,75.5),(46,69.8),(51.2,73),(60.5,67.8),(73.5,75.5)], 3.2, BRONZE)
    return grad("#fffdf8", "#f1e2ce"), f
def b():   # B: szczyt i droga
    f = layer(); d = ImageDraw.Draw(f)
    d.polygon(P([(51,27),(24.5,66),(83.5,66),(70,47)]), fill="#d6b389")
    d.polygon(P([(51,27),(24.5,66),(56,66),(50,55),(55,45)]), fill=IVORY)
    d.polygon(P([(70,44),(62,55),(66,66),(84,66)]), fill="#bd996a")
    # droga: wezsza u gory, szersza u dolu
    L, R = [], []
    for i in range(61):
        t = i/60; y = 66+t*17.5; x = 54+7*math.sin(t*math.pi*1.5+.35)*(1-.25*t); w = 1.6+t*6.2
        L.append((x-w, y)); R.append((x+w, y))
    d.polygon(P(L+R[::-1]), fill=IVORY)
    return grad("#28343b", "#171d21"), f
def c():   # C: rower
    f = layer(); d = ImageDraw.Draw(f); w = 3.3
    r1, r2, bb, st, hd = (37.5,62), (70.5,62), (52,62), (46.2,44.5), (64,43.5)
    ring(d, *r1, 11, w, IVORY); ring(d, *r2, 11, w, IVORY)
    stroke(d, [r1, bb, hd, st, r1], w, IVORY); stroke(d, [bb, (44.4,39)], w, IVORY); stroke(d, [(40.2,39),(48.6,39)], w, IVORY)
    stroke(d, [r2, (62,37.5), (68.5,37.5)], w, IVORY)
    stroke(d, [(68.5+4.2*math.cos(t), 41.7+4.2*math.sin(t)) for t in [(-90+i*9)*math.pi/180 for i in range(19)]], w, IVORY)
    return grad("#8a501b", "#653a12"), f

for name, fn in dict(a=a, b=b, c=c).items():
    bg, fg = fn(); full = Image.alpha_composite(bg, fg)
    fg.resize((432, 432), Image.LANCZOS).save(OUT/f"ikona-{name}-przod.png", optimize=True)
    bg.convert("RGB").resize((432, 432), Image.LANCZOS).save(OUT/f"ikona-{name}-tlo.png", optimize=True)
    full.convert("RGB").resize((1024, 1024), Image.LANCZOS).save(OUT/f"ikona-{name}.png", optimize=True)
    # kontrola: znak w kole 66 dp
    px = fg.resize((432, 432)).getchannel("A").load()
    far = max((math.hypot(x+.5-216, y+.5-216)/4 for x in range(432) for y in range(432) if px[x, y] > 8))
    print(name, "najdalszy punkt znaku od srodka:", round(far, 1), "dp (limit 33)"); assert far <= 33

# ikony ekranowe stylu B: siatka 24, obrys 1,5
def ui(name, draw, color):
    M = 72*8; s = M/24; im = Image.new("L", (M, M), 0); d = ImageDraw.Draw(im)
    def ln(pts, w=1.5):
        q = [(x*s, y*s) for x, y in pts]; d.line(q, fill=255, width=round(w*s), joint="curve"); r = w*s/2
        for x, y in q: d.ellipse((x-r, y-r, x+r, y+r), fill=255)
    draw(ln)
    for k, suf in ((1, ""), (2, "@2x"), (3, "@3x")):
        o = Image.new("RGBA", (24*k, 24*k), rgb(color)+(0,)); o.putalpha(im.resize((24*k, 24*k), Image.LANCZOS)); o.save(OUT/f"{name}{suf}.png", optimize=True)
def arc(cx, cy, r, a0, a1): return [(cx+r*math.cos(math.radians(a0+(a1-a0)*i/30)), cy+r*math.sin(math.radians(a0+(a1-a0)*i/30))) for i in range(31)]
def alert(l): l([(12,3.5),(21.5,20),(2.5,20),(12,3.5)]); l([(12,9.5),(12,14)]); l([(12,17),(12,17.05)], 1.9)
def offline(l):
    l(arc(12, 19, 14, -133, -47)); l(arc(12, 19, 9, -133, -47)); l(arc(12, 19, 4, -133, -47)); l([(12,19),(12,19.05)], 2.2)
    l([(4,3),(20,21)])
ui("ui-alert", alert, "#8e2921"); ui("ui-offline", offline, "#8e2921")
