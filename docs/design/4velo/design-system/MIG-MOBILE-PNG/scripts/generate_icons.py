#!/usr/bin/env python3
"""MIG-MOBILE-PNG: ikony zakładek aplikacji mobilnej (styl B, kreska 1,5 dp), PNG RGBA 1x/2x/3x.

Geometria domu, roweru szosowego z barankiem, grupy i konta pochodzi z DS04-PNG (spójność z belką DS-04);
kompas (Discover) jest rysowany tutaj od nowa. Kolory pochodzą z mobile/src/theme (semantic.ts, grandPrix.ts).
Uruchomienie: python generate_icons.py  (zapisuje icons/ i manifest.json). Wymaga Pillow.
"""
from __future__ import annotations
import hashlib, importlib.util, json, math
from pathlib import Path
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
ICONS = ROOT / "icons"
DS04 = ROOT.parent / "DS04-PNG" / "scripts" / "generate_icons.py"

spec = importlib.util.spec_from_file_location("ds04_icons", DS04)
ds04 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ds04)
sd_polyline, sd_circle_ring, sd_segment, clamp01 = ds04.sd_polyline, ds04.sd_circle_ring, ds04.sd_segment, ds04.clamp01
hex_to_rgb, contrast_ratio = ds04.hex_to_rgb, ds04.contrast_ratio

# --- kolory z mobile/src/theme (grandPrix.ts + semantic.ts -> navigation.*, action.*) ---
COLORS = {
    "shell": "#0B1D33",        # navigation.shell = gpDeepSea (w obu motywach)
    "inactive": "#EDD9B0",     # navigation.inactive = gpGoldLight
    "active": "#D4A373",       # navigation.active = goldAmber
    "on_action": "#FFFFFF",    # text.onAction = onCta
    "cta": "#DD6B33",          # action.primary
    "cta_pressed": "#9E4318",  # action.primaryPressed = ctaDark
    "border_top": "#6B5844",   # border.strong = outline (jasny)
    "border_top_night": "#7BA8B8",  # outline w grandPrixNight
    "canvas_light": "#FBF3E2", "canvas_night": "#0B1D33",
}
STROKE_DP = 1.5   # styl B
SCALES = (1, 2, 3)


def compass_sdf(px, py):
    needle = [(16.2, 7.8), (13.6, 13.6), (7.8, 16.2), (10.4, 10.4)]
    return min(sd_circle_ring(px, py, (12.0, 12.0), 8.5), sd_polyline(px, py, needle, closed=True)), 1e9


# znaczenie -> (route, funkcja sdf, rozmiar bazowy dp)
TABS = [
    {"route": "Today", "testid": "tab-today", "stem": "tab-today", "sdf": ds04.today_sdf, "base": 22,
     "metaphor": "dom (jak „Dzisiaj” w belce DS-04)"},
    {"route": "Discover", "testid": "tab-discover", "stem": "tab-discover", "sdf": compass_sdf, "base": 22,
     "metaphor": "kompas: okrąg + igła"},
    {"route": "StartRide", "testid": "tab-start-ride", "stem": "tab-start-ride", "sdf": ds04.activity_sdf, "base": 24,
     "metaphor": "rower szosowy z barankiem (jak „Aktywności” w belce DS-04)"},
    {"route": "Club", "testid": "tab-club", "stem": "tab-club", "sdf": ds04.teams_sdf, "base": 22,
     "metaphor": "troje kolarzy (jak „Organizacje” w belce DS-04)"},
    {"route": "You", "testid": "tab-you", "stem": "tab-you", "sdf": ds04.account_sdf, "base": 22,
     "metaphor": "sylwetka (jak „Konto” w belce DS-04)"},
]
NAMES = {"Today": ("Dzisiaj", "Today"), "Discover": ("Odkrywaj", "Discover"), "StartRide": ("Start", "Start ride"),
         "Club": ("Klub", "Club"), "You": ("Ty", "You")}


def render(sdf, base_dp, scale, hex_color):
    size = base_dp * scale
    k = 24.0 / size                     # jednostki siatki 24 na piksel wyjścia
    half = 0.5 * STROKE_DP * 24.0 / base_dp   # kreska zawsze 1,5 dp
    r, g, b = hex_to_rgb(hex_color)
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    px = img.load()
    for iy in range(size):
        for ix in range(size):
            d, _ = sdf((ix + 0.5) * k, (iy + 0.5) * k)
            a = clamp01(0.5 - (d - half) / k)
            if a > 1e-6:
                px[ix, iy] = (r, g, b, round(a * 255))
    return img


def fname(stem, state, scale):
    suffix = "" if scale == 1 else f"@{scale}x"
    return f"{stem}{'-active' if state == 'active' else ''}{suffix}.png"


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def luminance_blend(fg, bg, alpha):
    f, b = hex_to_rgb(fg), hex_to_rgb(bg)
    return "#%02X%02X%02X" % tuple(round(alpha * x + (1 - alpha) * y) for x, y in zip(f, b))


def main():
    ICONS.mkdir(exist_ok=True)
    tabs_out = []
    for t in TABS:
        states = {"inactive": COLORS["inactive"], "active": COLORS["active"]}
        if t["route"] == "StartRide":
            states = {"on_action": COLORS["on_action"]}
        files = {}
        for state, col in states.items():
            key = "active" if state == "active" else "normal"
            files[state] = {}
            for s in SCALES:
                fn = fname(t["stem"], "active" if state == "active" else "normal", s)
                render(t["sdf"], t["base"], s, col).save(ICONS / fn, optimize=True)
                files[state][f"{s}x"] = {"file": f"icons/{fn}", "px": t["base"] * s, "color": col}
        pl, en = NAMES[t["route"]]
        if t["route"] == "StartRide":
            state_map = {"normal": "on_action", "active": "on_action"}
        else:
            state_map = {"normal": "inactive", "active": "active"}
        tabs_out.append({
            "route": t["route"], "testID": t["testid"], "accessible_name": {"pl": pl, "en": en},
            "metaphor": t["metaphor"], "base_dp": t["base"], "sizes_px": [t["base"] * s for s in SCALES],
            "state_to_files": {st: files[state_map[st]] for st in ("normal", "active")},
            "theme_to_files": {"light": "identyczne jak stan z state_to_files", "dark": "identyczne jak stan z state_to_files"},
        })
    S = COLORS["shell"]
    pressed_inactive = luminance_blend(COLORS["inactive"], S, 0.72)
    contrasts = {
        "tab_inactive_vs_shell": contrast_ratio(COLORS["inactive"], S),
        "tab_active_vs_shell": contrast_ratio(COLORS["active"], S),
        "tab_inactive_pressed_opacity_0.72_vs_shell": contrast_ratio(pressed_inactive, S),
        "start_ride_white_vs_cta": contrast_ratio(COLORS["on_action"], COLORS["cta"]),
        "start_ride_white_vs_cta_pressed": contrast_ratio(COLORS["on_action"], COLORS["cta_pressed"]),
        "active_vs_inactive_icon_colour": contrast_ratio(COLORS["active"], COLORS["inactive"]),
        "shell_vs_canvas_light_edge": contrast_ratio(S, COLORS["canvas_light"]),
        "shell_vs_canvas_night_edge": contrast_ratio(S, COLORS["canvas_night"]),
        "top_border_light_vs_shell": contrast_ratio(COLORS["border_top"], S),
        "top_border_night_vs_shell": contrast_ratio(COLORS["border_top_night"], S),
        "cta_vs_shell": contrast_ratio(COLORS["cta"], S),
    }
    manifest = {
        "schema": "MIG-MOBILE-PNG/tab-icons.v1",
        "status": "PROJEKT (krok 1) – kod mobile/ niezmieniony",
        "style": "DS04-PNG wariant B, kreska 1,5 dp, przezroczyste PNG RGBA, pojedynczy kolor",
        "base_dp": {"Today": 22, "Discover": 22, "Club": 22, "You": 22, "StartRide": 24},
        "base_dp_source": "ProductTabBar.tsx: size={isStartRide ? 24 : 22}; wcześniej ProductTabIcon size=22",
        "scales": ["1x", "2x", "3x"],
        "colors": COLORS,
        "colors_source": "mobile/src/theme/semantic.ts (navigation.*, action.*), grandPrix.ts; grandPrixNight.ts nie nadpisuje gpDeepSea/goldAmber/gpGoldLight/cta",
        "theme_note": "Pasek zakładek ma w obu motywach (jasnym i ciemnym) te same kolory, więc jeden komplet plików obsługuje oba motywy; stan aktywny odróżnia też 2 px górna kreska i pogrubiona etykieta, nie sam kolor.",
        "tabs": tabs_out,
        "wcag_contrast_ratios": contrasts,
        "wcag_threshold": "1.4.11 non-text >= 3:1",
        "files_sha256": {p.name: sha(p) for p in sorted(ICONS.glob("*.png"))},
    }
    (ROOT / "manifest.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(json.dumps(contrasts, indent=1))


if __name__ == "__main__":
    main()
