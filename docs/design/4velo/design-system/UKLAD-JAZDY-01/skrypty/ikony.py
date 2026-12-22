"""Nowe ikony planszy UKLAD-JAZDY-01: PNG, styl B z DS-04 (obrys 1,5 px na siatce 24 px).

Uruchomienie: python ikony.py  (wymaga Pillow). Zapisuje 1x/2x/3x do ../ikony/.
Kolor jest czarny z przezroczystością: aplikacja i plansza barwią ikonę (tintColor / mask).
"""
import math
from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parents[1] / "ikony"
BIG = 24 * 24  # rysunek w dużej skali, potem zmniejszenie (gładkie krawędzie)
K = BIG / 24
STROKE = 1.5


def line(d, *points):
    pts = [(x * K, y * K) for x, y in points]
    d.line(pts, fill="black", width=round(STROKE * K), joint="curve")
    r = STROKE * K / 2
    for x, y in (pts[0], pts[-1]):
        d.ellipse((x - r, y - r, x + r, y + r), fill="black")


def circle(d, cx, cy, radius):
    r = radius + STROKE / 2
    d.ellipse(((cx - r) * K, (cy - r) * K, (cx + r) * K, (cy + r) * K), outline="black", width=round(STROKE * K))


def pencil(d):
    line(d, (5, 19), (6, 15), (15.5, 5.5), (18.5, 8.5), (9, 18), (5, 19))
    line(d, (13.5, 7.5), (16.5, 10.5))


def plus(d):
    line(d, (12, 6), (12, 18))
    line(d, (6, 12), (18, 12))


def minus(d):
    line(d, (6, 12), (18, 12))


def sun(d):
    circle(d, 12, 12, 4)
    for i in range(8):
        a = i * math.pi / 4
        line(d, (12 + 7 * math.cos(a), 12 + 7 * math.sin(a)), (12 + 9.5 * math.cos(a), 12 + 9.5 * math.sin(a)))


def main():
    OUT.mkdir(exist_ok=True)
    for name, draw in {"ui-pencil": pencil, "ui-plus": plus, "ui-minus": minus, "ui-sun": sun}.items():
        image = Image.new("RGBA", (BIG, BIG), (0, 0, 0, 0))
        draw(ImageDraw.Draw(image))
        for suffix, size in (("", 24), ("@2x", 48), ("@3x", 72)):
            image.resize((size, size), Image.LANCZOS).save(OUT / f"{name}{suffix}.png")


if __name__ == "__main__":
    main()
