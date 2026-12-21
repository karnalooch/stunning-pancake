"""Nowe ikony planszy PIERWSZA-JAZDA-01: PNG, styl B z DS-04 (obrys 1,5 px na siatce 24 px).

Uruchomienie: python ikony.py  (wymaga Pillow). Zapisuje 1x/2x/3x do ../ikony/.
Kolor jest czarny z przezroczystością: aplikacja i plansza barwią ikonę (tintColor / mask).
"""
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


def arc(d, cx, cy, radius, start, end):
    r = radius + STROKE / 2
    d.arc(((cx - r) * K, (cy - r) * K, (cx + r) * K, (cy + r) * K), start, end, fill="black", width=round(STROKE * K))


def location(d):
    arc(d, 12, 10, 6.5, 150, 30)
    line(d, (6.4, 13.2), (12, 21), (17.6, 13.2))
    arc(d, 12, 10, 2.2, 0, 360)


def eye(d):
    line(d, (3, 12), (5.5, 8.5), (8.5, 6.7), (12, 6), (15.5, 6.7), (18.5, 8.5), (21, 12),
         (18.5, 15.5), (15.5, 17.3), (12, 18), (8.5, 17.3), (5.5, 15.5), (3, 12))
    arc(d, 12, 12, 2.8, 0, 360)


def main():
    OUT.mkdir(exist_ok=True)
    for name, draw in {"ui-location": location, "ui-eye": eye}.items():
        image = Image.new("RGBA", (BIG, BIG), (0, 0, 0, 0))
        draw(ImageDraw.Draw(image))
        for suffix, size in (("", 24), ("@2x", 48), ("@3x", 72)):
            image.resize((size, size), Image.LANCZOS).save(OUT / f"{name}{suffix}.png")


if __name__ == "__main__":
    main()
