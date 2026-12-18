#!/usr/bin/env python3
"""Buduje plansza.html z manifest.json i icons/. Rendering PNG: patrz README (Chrome headless)."""
from __future__ import annotations
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
M = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
C = M["colors"]
W = M["wcag_contrast_ratios"]
ORDER = ["Today", "Discover", "StartRide", "Club", "You"]
LABEL = {"Today": "Dzisiaj", "Discover": "Odkrywaj", "StartRide": "Start", "Club": "Klub", "You": "Ty"}
STEM = {t["route"]: t for t in M["tabs"]}


def old_svg(route, color, size):
    c = f'stroke="{color}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none"'
    if route == "Today":
        body = f'<circle cx="12" cy="12" r="7" {c}/><line x1="12" y1="8" x2="12" y2="12" {c}/><line x1="12" y1="12" x2="15" y2="14" {c}/>'
    elif route == "Discover":
        body = f'<circle cx="12" cy="12" r="8" {c}/><path d="M15.5 8.5l-2.2 4.8-4.8 2.2 2.2-4.8 4.8-2.2z" {c}/>'
    elif route == "StartRide":
        body = f'<circle cx="12" cy="12" r="8" {c}/><path d="M10 8.8l5 3.2-5 3.2V8.8z" stroke="none" fill="{color}"/>'
    elif route == "Club":
        body = (f'<circle cx="9" cy="9" r="2.5" {c}/><circle cx="16.5" cy="10" r="2" {c}/><path d="M4.5 18c.5-3 2.1-4.5 4.5-4.5s4 1.5 4.5 4.5" {c}/>'
                f'<path d="M14 14.3c2.8-.5 4.6.8 5.2 3.2" {c}/>')
    else:
        body = f'<circle cx="12" cy="8.5" r="3" {c}/><path d="M6.5 19c.6-3.6 2.5-5.4 5.5-5.4s4.9 1.8 5.5 5.4" {c}/>'
    return f'<svg width="{size}" height="{size}" viewBox="0 0 24 24">{body}</svg>'


def icon(route, active, scale, mode):
    base = STEM[route]["base_dp"]
    size = base * scale
    col = C["on_action"] if route == "StartRide" else (C["active"] if active else C["inactive"])
    if mode == "old":
        return old_svg(route, col, size)
    st = "active" if active else "normal"
    files = STEM[route]["state_to_files"][st]
    key = f"{min(scale,3)}x"
    f = files[key]["file"]
    return f'<img src="{f}" width="{size}" height="{size}" alt="">'


def bar(active_route, mode, scale=1, night=False):
    s = scale
    border = C["border_top_night"] if night else C["border_top"]
    tabs = []
    for r in ORDER:
        foc = r == active_route
        sr = r == "StartRide"
        col = C["on_action"] if sr else (C["active"] if foc else C["inactive"])
        style = (f"flex:1;min-height:{52*s}px;margin:0 {2*s}px;padding:{(8 if sr else 5)*s}px {2*s}px;display:flex;flex-direction:column;"
                 f"align-items:center;justify-content:center;gap:{3*s}px;box-sizing:border-box;"
                 f"border-radius:{(18 if sr else 12)*s}px;background:{C['cta'] if sr else 'transparent'};"
                 f"border-top:{(2*s) if (foc and not sr) else 0}px solid {C['active']};"
                 f"{'transform:translateY(%dpx);' % (-7*s) if sr else ''}")
        lab = (f'<span style="font:{700 if (foc or sr) else 500} {11*s}px/{14*s}px Roboto,\'Segoe UI\',Arial,sans-serif;color:{col}">{LABEL[r]}</span>')
        tabs.append(f'<div style="{style}">{icon(r, foc, s, mode)}{lab}</div>')
    canvas = C["canvas_night"] if night else C["canvas_light"]
    return (f'<div style="width:{360*s}px;background:{canvas};padding-top:{14*s}px"><div style="min-height:{84*s}px;padding:{8*s}px {8*s}px {18*s}px;'
            f'display:flex;align-items:flex-end;background:{C["shell"]};border-top:{s}px solid {border};box-sizing:border-box">{"".join(tabs)}</div></div>')


def pair(title, active, night, scale=1, note=""):
    return (f'<div class="card"><h4>{title}</h4>{note}<div class="two" style="{'flex-direction:column;gap:14px' if scale>1 else ''}"><div><small>OBECNIE (react-native-svg, kreska 1,9)</small>{bar(active, "old", scale, night)}</div>'
            f'<div><small>NOWE (PNG, styl B, kreska 1,5)</small>{bar(active, "new", scale, night)}</div></div></div>')


def zoom_tiles():
    out = []
    for r in ORDER:
        for active in ([False, True] if r != "StartRide" else [False]):
            col = C["on_action"] if r == "StartRide" else (C["active"] if active else C["inactive"])
            f = STEM[r]["state_to_files"]["active" if active else "normal"]["1x"]["file"]
            b = STEM[r]["base_dp"]
            bg = C["cta"] if r == "StartRide" else C["shell"]
            out.append(f'<div class="tile" style="background:{bg}"><img class="px" src="{f}" width="{b*4}" height="{b*4}" alt=""><span style="color:{col}">{LABEL[r]}{" · aktywna" if active else ""} · {b}px ×4</span></div>')
    return "".join(out)


rows = [
    ("Stan zwykły + aktywna zakładka — motyw jasny (Dzisiaj)", W["tab_inactive_vs_shell"], W["tab_active_vs_shell"]),
]
css = """
body{margin:0;padding:28px;background:#F2EBDD;font:14px/1.4 'Segoe UI',Arial,sans-serif;color:#0B1D33;width:1344px}
h1{font-size:26px;margin:0 0 4px}h2{font-size:19px;margin:30px 0 6px;border-top:1px solid #C2B59A;padding-top:14px}h4{margin:0 0 8px;font-size:14px}
p{margin:0 0 10px;color:#3d3326;max-width:1200px}small{display:block;font-size:11px;letter-spacing:.04em;color:#5A4A38;margin-bottom:6px;font-weight:700}
.card{background:#fff;border:1px solid #D9CBB0;border-radius:12px;padding:14px;margin:10px 0}.two{display:flex;gap:36px}
.grid{display:flex;flex-wrap:wrap;gap:10px}.tile{width:150px;padding:10px;border-radius:10px;display:flex;flex-direction:column;align-items:center;gap:8px;font-size:11px;font-weight:700;text-align:center}
.px{image-rendering:pixelated;background-image:linear-gradient(rgba(255,255,255,.12) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.12) 1px,transparent 1px);background-size:4px 4px}
table{border-collapse:collapse;background:#fff;font-size:13px}td,th{border:1px solid #D9CBB0;padding:6px 10px;text-align:left}th{background:#EFE3CB}.ok{color:#1d5a1d;font-weight:700}
code{background:#EFE3CB;padding:0 4px;border-radius:3px}
"""
verdict = lambda v: f'<td class="ok">{v}:1 ≥ 3:1 PASS</td>' if v >= 3 else f'<td style="color:#a00;font-weight:700">{v}:1 &lt; 3:1 FAIL</td>'
table = [
    ("Ikona zwykła #EDD9B0 na pasku #0B1D33", W["tab_inactive_vs_shell"], "navigation.inactive / shell"),
    ("Ikona aktywna #D4A373 na pasku #0B1D33", W["tab_active_vs_shell"], "navigation.active / shell"),
    ("Ikona zwykła naciśnięta (opacity 0,72)", W["tab_inactive_pressed_opacity_0.72_vs_shell"], "ProductTabBar: opacity 0.72"),
    ("Start: biała ikona na #DD6B33", W["start_ride_white_vs_cta"], "onAction / action.primary"),
    ("Start: biała ikona na #9E4318 (naciśnięty)", W["start_ride_white_vs_cta_pressed"], "action.primaryPressed"),
]
html = f"""<!doctype html><html lang="pl"><meta charset="utf-8"><style>{css}</style><body>
<h1>MIG-MOBILE-PNG · ikony paska zakładek aplikacji (PNG, styl B)</h1>
<p>Krok 1 (projekt): 5 zakładek <code>ProductTabBar</code> — Dzisiaj, Odkrywaj, Start, Klub, Ty. Rozmiar bazowy: <b>22 dp</b> (zakładki) i <b>24 dp</b> (Start), pliki 1x/2x/3x = 22/44/66 px i 24/48/72 px. Kreska 1,5 dp, pojedynczy kolor, tło przezroczyste. Wygląd „obecnie” odtworzono z kodu <code>ProductTabIcon.tsx</code> (czcionka etykiet na planszy: zamiennik systemowy).</p>
<h2>1. Pasek zakładek 1:1 (360 dp) — obecnie vs nowe</h2>
<p>Pasek ma w obu motywach te same kolory (<code>navigation.*</code> = gpDeepSea / goldAmber / gpGoldLight, niezmieniane przez motyw ciemny), różni się tylko tło ekranu i kolor górnej linii.</p>
{pair("Motyw jasny · aktywna: Dzisiaj", "Today", False)}
{pair("Motyw ciemny · aktywna: Klub", "Club", True)}
<h2>2. Zoom 200% (ikony @2x w natywnych pikselach: 44 / 48 px)</h2>
{pair("Motyw jasny · aktywna: Odkrywaj · skala 2×", "Discover", False, 2)}
<h2>3. Powiększenie 4× plików 1x (siatka 1 px = 4 px)</h2>
<div class="grid">{zoom_tiles()}</div>
<h2>4. Kontrasty WCAG 2.1 (1.4.11, elementy graficzne ≥ 3:1)</h2>
<table><tr><th>Para kolorów</th><th>Wynik</th><th>Źródło tokenów</th></tr>
{"".join(f"<tr><td>{a}</td>{verdict(v)}<td>{s}</td></tr>" for a, v, s in table)}
<tr><td>Ikona aktywna vs zwykła (sam kolor)</td><td>{W["active_vs_inactive_icon_colour"]}:1 — kolor nie jest jedynym nośnikiem</td><td>stan niesie też 2 px górna kreska + pogrubiona etykieta</td></tr>
<tr><td>Pasek vs tło ekranu (jasny / ciemny)</td><td>{W["shell_vs_canvas_light_edge"]}:1 / {W["shell_vs_canvas_night_edge"]}:1</td><td>ciemny: pasek odcina tylko linia górna #7BA8B8 ({W["top_border_night_vs_shell"]}:1)</td></tr></table>
<p style="margin-top:10px">Pomiar liczony ze wzoru WCAG na tokenach z <code>mobile/src/theme</code>; kolor pikseli w plikach PNG jest równy tokenowi (weryfikacja w README).</p>
</body></html>"""
(ROOT / "plansza.html").write_text(html, encoding="utf-8")
