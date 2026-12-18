#!/usr/bin/env python3
"""Generate pixel-grid-aligned transparent PNG icons for 4VELO bottom navigation (DS-04).

Produces Variant A (brown contour + sparing gold fill) and Variant B (lighter monochrome)
in both Day and Night ALPINE IVORY palettes at 1x (24px), 2x (48px), and 3x (72px).
"""
from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Callable, Sequence

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
ICONS_DIR = ROOT / "icons"

# ALPINE IVORY tokens from docs/design/prototypes/e5-10/shared/tokens.css
TOKENS = {
    "day": {
        "contour_a": "#4b3521",      # --av-brown-4b3521
        "fill_a": "#d69d54",         # --av-ochre-d69d54
        "contour_b": "#28221c",      # --av-ink-button (--av-graphite-28221c)
        "surfaces": {
            "rail_top": "#fffaf3",        # --av-nav-rail-face top (--av-ivory-fffaf3)
            "rail_bottom": "#e9daca",     # --av-nav-rail-face bottom (--av-sand-e9daca)
            "selected_top": "#f9e7c4",    # --av-nav-selected-face top (--av-sand-f9e7c4)
            "selected_bottom": "#bd996a", # --av-nav-selected-face bottom (--av-ochre-bd996a)
            "map_top": "#ffeac6",         # --av-nav-map-face top (--av-sand-ffeac6)
            "map_bottom": "#d69d54",      # --av-nav-map-face bottom (--av-ochre-d69d54)
        },
    },
    "night": {
        "contour_a": "#fff5e6",      # --av-night-action-ink (--av-ivory-fff5e6)
        "fill_a": "#d69d54",         # --av-ochre-d69d54 (WCAG >= 3:1 even on #6a4f37)
        "contour_b": "#fff5e6",      # --av-night-action-ink (--av-ivory-fff5e6)
        "surfaces": {
            "rail": "#272e33",           # --av-graphite-272e33
            "selected": "#6a4f37",       # --av-night-action-face (--av-brown-6a4f37)
            "map": "#6a4f37",            # --av-night-action-face (--av-brown-6a4f37)
        },
    },
}

Point = tuple[float, float]


def hex_to_rgb(hex_color: str) -> tuple[int, int, int]:
    h = hex_color.lstrip("#")
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)


def srgb_to_linear(c: int) -> float:
    x = c / 255.0
    return x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4


def relative_luminance(hex_color: str) -> float:
    r, g, b = hex_to_rgb(hex_color)
    return 0.2126 * srgb_to_linear(r) + 0.7152 * srgb_to_linear(g) + 0.0722 * srgb_to_linear(b)


def contrast_ratio(fg_hex: str, bg_hex: str) -> float:
    l1 = relative_luminance(fg_hex)
    l2 = relative_luminance(bg_hex)
    return round((max(l1, l2) + 0.05) / (min(l1, l2) + 0.05), 2)


def sample_arc(center: Point, r: float, deg_start: float, deg_end: float, steps: int = 24) -> list[Point]:
    pts: list[Point] = []
    for i in range(steps + 1):
        ang = math.radians(deg_start + (deg_end - deg_start) * i / steps)
        pts.append((center[0] + r * math.cos(ang), center[1] + r * math.sin(ang)))
    return pts


def sample_quad_bezier(p0: Point, p1: Point, p2: Point, steps: int = 20) -> list[Point]:
    pts = []
    for i in range(steps + 1):
        t = i / steps
        mt = 1.0 - t
        x = mt * mt * p0[0] + 2 * mt * t * p1[0] + t * t * p2[0]
        y = mt * mt * p0[1] + 2 * mt * t * p1[1] + t * t * p2[1]
        pts.append((x, y))
    return pts


def sd_segment(px: float, py: float, a: Point, b: Point) -> float:
    pax, pay = px - a[0], py - a[1]
    bax, bay = b[0] - a[0], b[1] - a[1]
    denom = bax * bax + bay * bay
    if denom == 0.0:
        return math.hypot(pax, pay)
    h = max(0.0, min(1.0, (pax * bax + pay * bay) / denom))
    return math.hypot(pax - bax * h, pay - bay * h)


def sd_polyline(px: float, py: float, pts: Sequence[Point], closed: bool = False) -> float:
    d = 1e9
    n = len(pts)
    limit = n if closed else n - 1
    for i in range(limit):
        d = min(d, sd_segment(px, py, pts[i], pts[(i + 1) % n]))
    return d


def sd_circle_ring(px: float, py: float, center: Point, r: float) -> float:
    return abs(math.hypot(px - center[0], py - center[1]) - r)


def sd_polygon_fill(px: float, py: float, pts: Sequence[Point]) -> float:
    n = len(pts)
    d2 = 1e9
    sign = 1.0
    for i in range(n):
        j = (i - 1) % n
        ex, ey = pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]
        wx, wy = px - pts[i][0], py - pts[i][1]
        ee = ex * ex + ey * ey
        t = max(0.0, min(1.0, (wx * ex + wy * ey) / ee)) if ee > 0 else 0.0
        bx, by = wx - ex * t, wy - ey * t
        d2 = min(d2, bx * bx + by * by)
        c1 = py >= pts[i][1]
        c2 = py < pts[j][1]
        c3 = ex * wy > ey * wx
        if (c1 and c2 and c3) or (not c1 and not c2 and not c3):
            sign = -sign
    return sign * math.sqrt(d2)


def clamp01(v: float) -> float:
    return 0.0 if v < 0.0 else (1.0 if v > 1.0 else v)


TODAY_ROOF = [(3.0, 11.0), (12.0, 3.0), (21.0, 11.0)]
TODAY_WALLS = [(5.0, 9.5), (5.0, 20.0), (19.0, 20.0), (19.0, 9.5)]
TODAY_DOOR = [(9.0, 20.0), (9.0, 13.0), (15.0, 13.0), (15.0, 20.0)]
TODAY_FILL = [(9.0, 13.0), (15.0, 13.0), (15.0, 20.0), (9.0, 20.0)]


def today_sdf(px: float, py: float) -> tuple[float, float]:
    stroke_d = min(
        sd_polyline(px, py, TODAY_ROOF),
        sd_polyline(px, py, TODAY_WALLS),
        sd_polyline(px, py, TODAY_DOOR),
    )
    fill_d = sd_polygon_fill(px, py, TODAY_FILL)
    return stroke_d, fill_d


ACT_DROP_ARC = sample_arc((17.5, 7.75), 2.25, -90.0, 90.0, 20)
ACT_FILL = [(9.0, 9.5), (15.5, 8.5), (11.5, 16.5)]


def activity_sdf(px: float, py: float) -> tuple[float, float]:
    rear_wheel = sd_circle_ring(px, py, (5.5, 16.5), 3.5)
    front_wheel = sd_circle_ring(px, py, (18.5, 16.5), 3.5)
    chainstay = sd_segment(px, py, (5.5, 16.5), (11.5, 16.5))
    seatstay = sd_segment(px, py, (5.5, 16.5), (9.0, 9.5))
    seat_tube = sd_segment(px, py, (11.5, 16.5), (8.2, 6.5))
    saddle = sd_segment(px, py, (6.5, 6.5), (10.0, 6.5))
    top_tube = sd_segment(px, py, (9.0, 9.5), (15.5, 8.5))
    down_tube = sd_segment(px, py, (15.5, 8.5), (11.5, 16.5))
    fork_stem = sd_segment(px, py, (18.5, 16.5), (14.8, 5.5))
    stem_top = sd_segment(px, py, (14.8, 5.5), (17.5, 5.5))
    drop_arc = sd_polyline(px, py, ACT_DROP_ARC)
    drop_tip = sd_segment(px, py, (17.5, 10.0), (16.8, 10.0))
    stroke_d = min(
        rear_wheel, front_wheel, chainstay, seatstay, seat_tube, saddle,
        top_tube, down_tube, fork_stem, stem_top, drop_arc, drop_tip
    )
    fill_d = sd_polygon_fill(px, py, ACT_FILL)
    return stroke_d, fill_d


PILLARS_BOWL = (
    [(7.0, 4.0), (17.0, 4.0), (17.0, 8.0)]
    + sample_quad_bezier((17.0, 8.0), (17.0, 13.0), (12.0, 14.0), 14)
    + sample_quad_bezier((12.0, 14.0), (7.0, 13.0), (7.0, 8.0), 14)
    + [(7.0, 4.0)]
)
PILLARS_L_HANDLE = (
    [(7.0, 5.5)]
    + sample_quad_bezier((7.0, 5.5), (3.8, 5.5), (4.0, 8.0), 10)
    + sample_quad_bezier((4.0, 8.0), (4.2, 10.5), (7.0, 10.5), 10)
)
PILLARS_R_HANDLE = (
    [(17.0, 5.5)]
    + sample_quad_bezier((17.0, 5.5), (20.2, 5.5), (20.0, 8.0), 10)
    + sample_quad_bezier((20.0, 8.0), (19.8, 10.5), (17.0, 10.5), 10)
)


def pillars_sdf(px: float, py: float) -> tuple[float, float]:
    stroke_d = min(
        sd_polyline(px, py, PILLARS_BOWL),
        sd_polyline(px, py, PILLARS_L_HANDLE),
        sd_polyline(px, py, PILLARS_R_HANDLE),
        sd_segment(px, py, (12.0, 14.0), (12.0, 20.0)),
        sd_segment(px, py, (8.0, 20.0), (16.0, 20.0)),
        sd_segment(px, py, (10.0, 18.0), (14.0, 18.0)),
    )
    fill_d = sd_polygon_fill(px, py, PILLARS_BOWL[:-1])
    return stroke_d, fill_d


TEAMS_C_BODY = (
    [(7.0, 19.0), (7.0, 15.5)]
    + sample_quad_bezier((7.0, 15.5), (12.0, 11.0), (17.0, 15.5), 14)
    + [(17.0, 19.0), (7.0, 19.0)]
)
TEAMS_L_SHOULDER = [(2.0, 18.0)] + sample_quad_bezier((2.0, 18.0), (2.5, 13.8), (5.5, 13.8), 10)
TEAMS_R_SHOULDER = [(22.0, 18.0)] + sample_quad_bezier((22.0, 18.0), (21.5, 13.8), (18.5, 13.8), 10)


def teams_sdf(px: float, py: float) -> tuple[float, float]:
    stroke_d = min(
        sd_circle_ring(px, py, (12.0, 6.5), 2.5),
        sd_polyline(px, py, TEAMS_C_BODY),
        sd_circle_ring(px, py, (5.0, 8.5), 2.0),
        sd_polyline(px, py, TEAMS_L_SHOULDER),
        sd_circle_ring(px, py, (19.0, 8.5), 2.0),
        sd_polyline(px, py, TEAMS_R_SHOULDER),
    )
    fill_d = sd_polygon_fill(px, py, TEAMS_C_BODY[:-1])
    return stroke_d, fill_d


ACCOUNT_BODY = (
    [(5.0, 20.0), (5.0, 17.0)]
    + sample_quad_bezier((5.0, 17.0), (12.0, 11.5), (19.0, 17.0), 16)
    + [(19.0, 20.0), (5.0, 20.0)]
)


def account_sdf(px: float, py: float) -> tuple[float, float]:
    stroke_d = min(
        sd_circle_ring(px, py, (12.0, 7.5), 3.0),
        sd_polyline(px, py, ACCOUNT_BODY),
    )
    fill_d = sd_polygon_fill(px, py, ACCOUNT_BODY[:-1])
    return stroke_d, fill_d


MAP_OUTER = [
    (3.0, 6.0), (9.0, 4.0), (15.0, 6.0), (21.0, 4.0),
    (21.0, 18.0), (15.0, 20.0), (9.0, 18.0), (3.0, 20.0),
]
MAP_FILL = [(9.0, 4.0), (15.0, 6.0), (15.0, 20.0), (9.0, 18.0)]


def map_sdf(px: float, py: float) -> tuple[float, float]:
    stroke_d = min(
        sd_polyline(px, py, MAP_OUTER, closed=True),
        sd_segment(px, py, (9.0, 4.0), (9.0, 18.0)),
        sd_segment(px, py, (15.0, 6.0), (15.0, 20.0)),
    )
    fill_d = sd_polygon_fill(px, py, MAP_FILL)
    return stroke_d, fill_d


ICONS: list[dict[str, object]] = [
    {"meaning": "today", "nav_id": "today", "stem": "nav-today", "label": "Dzisiaj", "accessible_name": "Dzisiaj", "sdf": today_sdf},
    {"meaning": "activity", "nav_id": "activities", "stem": "nav-activity", "label": "Aktywności", "accessible_name": "Aktywności", "sdf": activity_sdf},
    {"meaning": "pillars", "nav_id": "pillars", "stem": "nav-pillars", "label": "Filary", "accessible_name": "Filary", "sdf": pillars_sdf},
    {"meaning": "teams", "nav_id": "teams", "stem": "nav-teams", "label": "Organizacje", "accessible_name": "Organizacje", "sdf": teams_sdf},
    {"meaning": "account", "nav_id": "account", "stem": "nav-account", "label": "Konto", "accessible_name": "Konto", "sdf": account_sdf},
    {"meaning": "map", "nav_id": "map", "stem": "nav-map", "label": "Mapa", "accessible_name": "Mapa", "sdf": map_sdf},
]

# ---- DS04-D06/D05: ikony pomocnicze UI (wariant B, kreska 1,5 px, ta sama siatka 24) ----
PLAY_TRI = [(7.0, 4.5), (19.0, 12.0), (7.0, 19.5)]
EXPLORE_OUTLINE = sample_arc((12.0, 9.5), 6.5, 150.0, 390.0, 40) + [(12.0, 21.5)]
PROGRESS_BARS = [
    [(4.5, 20.0), (4.5, 15.5), (7.5, 15.5), (7.5, 20.0)],
    [(10.5, 20.0), (10.5, 11.0), (13.5, 11.0), (13.5, 20.0)],
    [(16.5, 20.0), (16.5, 6.5), (19.5, 6.5), (19.5, 20.0)],
]


def play_sdf(px: float, py: float) -> tuple[float, float]:
    return sd_polyline(px, py, PLAY_TRI, closed=True), 1e9


def explore_sdf(px: float, py: float) -> tuple[float, float]:
    return min(sd_polyline(px, py, EXPLORE_OUTLINE, closed=True), sd_circle_ring(px, py, (12.0, 9.5), 2.25)), 1e9


def progress_sdf(px: float, py: float) -> tuple[float, float]:
    d = sd_segment(px, py, (3.0, 20.0), (21.0, 20.0))
    for bar in PROGRESS_BARS:
        d = min(d, sd_polyline(px, py, bar))
    return d, 1e9


def check_sdf(px: float, py: float) -> tuple[float, float]:
    return sd_polyline(px, py, [(5.0, 12.5), (10.0, 17.5), (19.5, 7.0)]), 1e9


def arrow_right_sdf(px: float, py: float) -> tuple[float, float]:
    return sd_polyline(px, py, [(9.5, 5.5), (16.0, 12.0), (9.5, 18.5)]), 1e9


def arrow_left_sdf(px: float, py: float) -> tuple[float, float]:
    return sd_polyline(px, py, [(14.5, 5.5), (8.0, 12.0), (14.5, 18.5)]), 1e9


# role "ui": tylko wariant B (zatwierdzony). Przycisk ma tekst, więc ikony są ozdobne (alt="").
UI_ICONS: list[dict[str, object]] = [
    {"meaning": "play", "stem": "ui-play", "label": "Rozpocznij jazdę", "sdf": play_sdf},
    {"meaning": "explore", "stem": "ui-explore", "label": "EXPLORE", "sdf": explore_sdf},
    {"meaning": "progress", "stem": "ui-progress", "label": "PROGRESS", "sdf": progress_sdf},
    {"meaning": "check", "stem": "ui-check", "label": "Zaliczono", "sdf": check_sdf},
    {"meaning": "arrow-right", "stem": "ui-arrow-right", "label": "Dalej", "sdf": arrow_right_sdf},
    {"meaning": "arrow-left", "stem": "ui-arrow-left", "label": "Wstecz", "sdf": arrow_left_sdf},
]


def render_icon(
    sdf_fn: Callable[[float, float], tuple[float, float]],
    scale: int,
    stroke_width_1x: float,
    stroke_hex: str,
    fill_hex: str | None,
) -> Image.Image:
    size = 24 * scale
    half_stroke = 0.5 * stroke_width_1x
    sr, sg, sb = hex_to_rgb(stroke_hex)
    fr, fg, fb = hex_to_rgb(fill_hex) if fill_hex else (0, 0, 0)

    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    px_out = img.load()

    for iy in range(size):
        py = (iy + 0.5) / scale
        for ix in range(size):
            px = (ix + 0.5) / scale
            stroke_d, fill_d = sdf_fn(px, py)
            sd_stroke_px = (stroke_d - half_stroke) * scale
            a_stroke = clamp01(0.5 - sd_stroke_px)
            a_fill = clamp01(0.5 - fill_d * scale) if fill_hex is not None else 0.0
            a_out = a_stroke + a_fill * (1.0 - a_stroke)
            if a_out <= 1e-6:
                continue
            inv = 1.0 - a_stroke
            r = round((sr * a_stroke + fr * a_fill * inv) / a_out)
            g = round((sg * a_stroke + fg * a_fill * inv) / a_out)
            b = round((sb * a_stroke + fb * a_fill * inv) / a_out)
            a = round(a_out * 255.0)
            px_out[ix, iy] = (r, g, b, a)

    return img


PROTO_ICONS = ROOT.parents[2] / "prototypes" / "e5-10" / "assets" / "icons"


def sync_prototypes() -> None:
    """Kopia wariantu B (zatwierdzony) do katalogu serwowanego z prototypami; kontrola png_icons_check.py pilnuje zgodności bajt w bajt."""
    import shutil
    for theme in TOKENS:
        dst = PROTO_ICONS / theme
        dst.mkdir(parents=True, exist_ok=True)
        for f in sorted((ICONS_DIR / "variant-b" / theme).glob("*.png")):
            shutil.copyfile(f, dst / f.name)


def main() -> None:
    variants = {
        "variant-a": {
            "name": "Wariant A · Brązowy kontur + oszczędne złote wypełnienie",
            "stroke_width_1x": 2.0,
            "use_fill": True,
        },
        "variant-b": {
            "name": "Wariant B · Lżejszy jednobarwny",
            "stroke_width_1x": 1.5,
            "use_fill": False,
        },
    }

    manifest_items = []
    contrasts: dict[str, dict[str, dict[str, float]]] = {}

    for theme_key, theme_cfg in TOKENS.items():
        contrasts[theme_key] = {}
        for var_key, var_cfg in variants.items():
            fg_contour = theme_cfg["contour_a"] if var_key == "variant-a" else theme_cfg["contour_b"]
            fg_fill = theme_cfg["fill_a"] if var_cfg["use_fill"] else None
            c_map = {
                f"contour_vs_{s_name}": contrast_ratio(fg_contour, s_hex)
                for s_name, s_hex in theme_cfg["surfaces"].items()
            }
            if fg_fill:
                for s_name, s_hex in theme_cfg["surfaces"].items():
                    c_map[f"fill_vs_{s_name}"] = contrast_ratio(fg_fill, s_hex)
            contrasts[theme_key][var_key] = c_map

    for icon in ICONS:
        entry = {
            "meaning": icon["meaning"],
            "nav_id": icon["nav_id"],
            "label": icon["label"],
            "accessible_name": icon["accessible_name"],
            "decorative_when_labeled": True,
            "variants": {},
        }
        for var_key, var_cfg in variants.items():
            entry["variants"][var_key] = {}
            for theme_key, theme_cfg in TOKENS.items():
                out_dir = ICONS_DIR / var_key / theme_key
                out_dir.mkdir(parents=True, exist_ok=True)
                stroke_hex = theme_cfg["contour_a"] if var_key == "variant-a" else theme_cfg["contour_b"]
                fill_hex = theme_cfg["fill_a"] if var_cfg["use_fill"] else None

                files_map = {}
                for scale, suffix in [(1, ""), (2, "@2x"), (3, "@3x")]:
                    filename = f"{icon['stem']}{suffix}.png"
                    rel_path = f"{var_key}/{theme_key}/{filename}"
                    img = render_icon(
                        icon["sdf"],  # type: ignore[arg-type]
                        scale=scale,
                        stroke_width_1x=float(var_cfg["stroke_width_1x"]),
                        stroke_hex=stroke_hex,
                        fill_hex=fill_hex,
                    )
                    img.save(out_dir / filename, format="PNG", optimize=True)
                    files_map[f"{scale}x"] = {
                        "path": rel_path,
                        "size_px": 24 * scale,
                    }
                entry["variants"][var_key][theme_key] = files_map
        manifest_items.append(entry)


    ui_items = []
    for icon in UI_ICONS:
        entry = {"meaning": icon["meaning"], "role": "ui", "label": icon["label"],
                 "accessible_name": icon["label"], "decorative_when_labeled": True, "variants": {"variant-b": {}}}
        for theme_key, theme_cfg in TOKENS.items():
            out_dir = ICONS_DIR / "variant-b" / theme_key
            files_map = {}
            for scale, suffix in [(1, ""), (2, "@2x"), (3, "@3x")]:
                filename = f"{icon['stem']}{suffix}.png"
                img = render_icon(icon["sdf"], scale=scale, stroke_width_1x=1.5,  # type: ignore[arg-type]
                                  stroke_hex=theme_cfg["contour_b"], fill_hex=None)
                img.save(out_dir / filename, format="PNG", optimize=True)
                files_map[f"{scale}x"] = {"path": f"variant-b/{theme_key}/{filename}", "size_px": 24 * scale}
            entry["variants"]["variant-b"][theme_key] = files_map
        ui_items.append(entry)

    manifest = {
        "schema": "DS04-PNG/nav-icons.v2",
        "grid_px": 24,
        "hit_target_min_px": 48,
        "scales": ["1x (24px)", "2x (48px)", "3x (72px)"],
        "tokens_source": "docs/design/prototypes/e5-10/shared/tokens.css",
        "variants": {
            "variant-a": {
                "title": variants["variant-a"]["name"],
                "stroke_px_1x": variants["variant-a"]["stroke_width_1x"],
                "day_colors": {"contour": TOKENS["day"]["contour_a"], "fill": TOKENS["day"]["fill_a"]},
                "night_colors": {"contour": TOKENS["night"]["contour_a"], "fill": TOKENS["night"]["fill_a"]},
            },
            "variant-b": {
                "title": variants["variant-b"]["name"],
                "stroke_px_1x": variants["variant-b"]["stroke_width_1x"],
                "day_colors": {"contour": TOKENS["day"]["contour_b"]},
                "night_colors": {"contour": TOKENS["night"]["contour_b"]},
            },
        },
        "wcag_contrast_ratios": contrasts,
        "icons": manifest_items,
        "ui_icons": ui_items,
    }

    manifest_path = ICONS_DIR / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    sync_prototypes()
    print(f"Generated {(len(ICONS) * 2 + len(UI_ICONS)) * 2 * 3} PNG icons and {manifest_path.name}")


if __name__ == "__main__":
    main()
