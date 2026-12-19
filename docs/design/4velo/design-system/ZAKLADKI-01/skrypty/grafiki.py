"""ZAKLADKI-01: ikona ustawien (styl B, 24/48/72 px) i dwie ZMYSLONE mapy. Rysowane od zera, bez danych mapowych i bez sieci. Uzycie: python grafiki.py"""
import math
from pathlib import Path
from PIL import Image, ImageDraw
OUT = Path(__file__).resolve().parent.parent/"grafiki"
# kolo zebate na siatce 24 px, obrys 1,5 px, jak ikony DS04-D08
K = 40; im = Image.new("RGBA", (24*K, 24*K)); d = ImageDraw.Draw(im); INK = "#28221c"
def line(pts, w):
    q = [(x*K, y*K) for x, y in pts]; r = w*K/2; d.line(q, fill=INK, width=round(w*K), joint="curve")
    for x, y in q: d.ellipse((x-r, y-r, x+r, y+r), fill=INK)
pts = []
for i in range(8):
    a = i*math.pi/4
    for da, r in ((-.27, 6.7), (-.17, 9.2), (.17, 9.2), (.27, 6.7)): pts.append((12+r*math.sin(a+da), 12-r*math.cos(a+da)))
line(pts+pts[:2], 1.5); line([(12+3*math.cos(t*math.pi/45), 12+3*math.sin(t*math.pi/45)) for t in range(92)], 1.5)
for s, n in ((1, ""), (2, "@2x"), (3, "@3x")): im.resize((24*s, 24*s), Image.LANCZOS).save(OUT/f"ui-settings{n}.png", optimize=True)
# mapy: zmyslony uklad ulic, rzeki i parku
S = 2; W, H = 760*S, 560*S
def curve(p, n=40):   # Catmull-Rom
    p = [p[0]]+p+[p[-1]]; o = []
    for a, b, c, e in zip(p, p[1:], p[2:], p[3:]):
        for i in range(n):
            t = i/n; o.append(tuple(S*.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-e[j])*t*t+(3*b[j]-a[j]-3*c[j]+e[j])*t**3) for j in (0, 1)))
    return o
def base():
    m = Image.new("RGB", (W, H), "#f2ebe1"); g = ImageDraw.Draw(m)
    def way(p, w, c):
        q = curve(p); g.line(q, fill=c, width=w*S, joint="curve"); r = w*S/2
        for x, y in q[::6]: g.ellipse((x-r, y-r, x+r, y+r), fill=c)
    g.polygon(curve([(60,330),(150,290),(270,330),(290,430),(180,490),(70,440),(60,330)]), fill="#e6ecd8")
    g.polygon(curve([(520,60),(640,40),(720,110),(650,190),(540,160),(520,60)]), fill="#e6ecd8")
    way([(-40,210),(120,180),(290,240),(430,200),(560,270),(800,230)], 34, "#bad1df")
    minor = [[(-20,90),(200,70),(420,110),(800,60)],[(100,-20),(130,160),(90,320),(140,600)],[(300,-20),(330,180),(300,380),(340,600)],[(-20,400),(240,380),(500,420),(800,380)],[(620,-20),(600,200),(660,400),(620,600)],[(-20,520),(300,500),(560,530),(800,490)],[(440,90),(470,300),(440,560)]]
    for p in minor: way(p, 12, "#daccba")
    for p in minor: way(p, 8, "#fffdf8")
    big = [(-20,290),(180,310),(400,320),(560,350),(800,310)]
    way(big, 18, "#d4b68f"); way(big, 13, "#ffe0a6")
    return m, g, way
def pin(g, x, y, c, r=13):
    for q, f in ((r+4, "#fffdf8"), (r, c)): g.ellipse([S*v for v in (x-q, y-q, x+q, y+q)], fill=f)
m, g, way = base()
for x, y in ((210,312),(466,290),(612,120)): pin(g, x, y, "#854811")
m.resize((760, 560), Image.LANCZOS).save(OUT/"mapa-miejsca.png", optimize=True)
m, g, way = base(); r = [(125,120),(128,200),(100,300),(200,312),(306,318),(302,390),(420,408),(500,420),(650,390),(630,320),(602,250),(606,140)]
way(r, 13, "#fffdf8"); way(r, 8, "#194d73"); pin(g, *r[0], "#456127"); pin(g, *r[-1], "#8d3e2f")
m.resize((760, 560), Image.LANCZOS).save(OUT/"mapa-trasa.png", optimize=True)
