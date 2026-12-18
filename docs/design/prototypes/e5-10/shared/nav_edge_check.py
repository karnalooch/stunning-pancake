"""DS05-P04-B check: the bottom navigation band reaches the screen edge, the controls stay above the bottom
system bar (emulated safe-area inset) and keep the 48 px hit area.

  python e5-10/shared/nav_edge_check.py                      # CI: exit 1 on any violation
  python e5-10/shared/nav_edge_check.py --out DIR [--report-only] [--legacy]

--out writes one PNG per screen/config/inset plus results.json (with SHA-256 of every PNG).
--legacy emulates env(safe-area-inset-bottom) for the pre-P04-B padding rule (before/after evidence only);
without it the inset is injected through the --av-safe-bottom hook of navigation.css.
Synthetic prototype data only. env() itself cannot be set in a browser: real notch/gesture bar = NOT MEASURED.
"""
import sys, json, hashlib, argparse
from functools import partial
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]  # docs/design/prototypes
TODAY = ("Mam już konto", "Przejdź do Dzisiaj")
SCREENS = {  # name: (url, clicks, nav required)
    "r1f-today": ("e5-10/r1-f/index.html?sesja=wazna&osoba=wraca", TODAY, True),
    "r1f-filary": ("e5-10/r1-f/index.html?sesja=wazna&osoba=wraca", TODAY + ("Filary",), True),
    # KNOWN (pre-existing, not P04-B): ride-flow and activity-flow never load navigation.css, their nav is unstyled.
    # Reported, not counted, only while the page really lacks navigation.css; once it is linked the checks count.
    "ride-today": ("e5-10/ride-flow/index.html?sesja=wazna&osoba=wraca", TODAY, True),
    "activity-today": ("e5-10/activity-flow/index.html?sesja=wazna&osoba=wraca", TODAY, True),
    "bridge-compete": ("e5-program-bridge/index.html?compete", (), True),
    "bridge-cooperate": ("e5-program-bridge/index.html?cooperate", (), True),
    # control: night RIDE screen has no navigation; it must stay unchanged and must not get a band
    "ride-night": ("e5-10/ride-flow/index.html?sesja=wazna&osoba=wraca&tryb=noc", TODAY + ("Rozpocznij jazdę",), False),
}
CONFIGS = [  # name, width, height, html font-size %, device scale, safe-area insets to test (px)
    ("w320", 320, 740, 100, 1, (0, 34)),
    ("w390", 390, 844, 100, 1, (0, 34)),
    ("w454", 454, 964, 100, 1, (0, 34)),
    ("w1280", 1280, 800, 100, 1, (0, 34)),
    ("t200-390", 390, 844, 200, 1, (0, 34)),
    ("zoom200", 195, 422, 100, 2, (0, 34)),
    ("land568", 568, 320, 100, 1, (0, 21)),
]
LEGACY = ("main{padding-bottom:max(10px,%dpx)!important}"
          ".athlete main:has(.dash-nav){padding-bottom:max(.75rem,%dpx)!important}")
PROBE = """() => {
  const n = document.querySelector('.dash-nav'); if (!n) return null
  const m = n.closest('main') || document.body
  const R = e => { const r = e.getBoundingClientRect(); return {l:r.left, t:r.top, r:r.right, b:r.bottom, w:r.width, h:r.height} }
  const bg = getComputedStyle(n).backgroundColor.match(/[\\d.]+/g).map(Number)
  const bar = getComputedStyle(n).paddingBottom
  return {nav: R(n), main: R(m), alpha: bg.length > 3 ? bg[3] : 1, padBottom: bar,
    styled: [...document.styleSheets].some(x => (x.href || '').includes('shared/navigation.css')),
    doc: document.documentElement.scrollHeight, vw: innerWidth,
    scrollX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    buttons: [...n.querySelectorAll('button')].map(b => ({label: b.innerText.trim(), ...R(b)}))}
}"""


class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


def judge(res, inset, w, legacy):
    """Return the list of violations for one measured screen."""
    bad = []
    nav, main = res["nav"], res["main"]
    if res["alpha"] < 1: bad.append("nav band background is not opaque")
    if abs(nav["b"] - main["b"]) > .5: bad.append(f"band bottom {nav['b']:.1f} != screen bottom {main['b']:.1f}")
    if abs(nav["l"] - main["l"]) > .5 or abs(nav["r"] - main["r"]) > .5:
        bad.append(f"band sides {nav['l']:.1f}..{nav['r']:.1f} != screen {main['l']:.1f}..{main['r']:.1f}")
    for b in res["buttons"]:
        if main["b"] - b["b"] < inset - .5: bad.append(f"{b['label']}: {main['b'] - b['b']:.1f}px above the screen edge < inset {inset}px")
        if b["h"] < 47.99: bad.append(f"{b['label']}: hit height {b['h']:.1f} < 48")
        if w >= 320 and b["w"] < 47.99: bad.append(f"{b['label']}: hit width {b['w']:.1f} < 48")
        if b["t"] < nav["t"] - .5 or b["l"] < nav["l"] - .5 or b["r"] > nav["r"] + .5: bad.append(f"{b['label']} outside the band")
    return bad


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out"); ap.add_argument("--report-only", action="store_true"); ap.add_argument("--legacy", action="store_true")
    ap.add_argument("--root", default=str(ROOT))
    a = ap.parse_args()
    out = Path(a.out) if a.out else None
    if out: out.mkdir(parents=True, exist_ok=True)
    srv = ThreadingHTTPServer(("127.0.0.1", 0), partial(Q, directory=a.root))
    Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_port}/"
    rows, fails = [], 0
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=["--no-sandbox"])
        for name, (url, clicks, required) in SCREENS.items():
            for cfg, w, h, zoom, scale, insets in CONFIGS:
                for inset in insets:
                    p = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=scale)
                    p.goto(base + url)
                    for c in clicks: p.get_by_role("button", name=c, exact=True).click(timeout=5000)
                    if zoom != 100: p.evaluate("z=>document.documentElement.style.fontSize=z+'%'", zoom)
                    if inset:
                        p.add_style_tag(content=(LEGACY % (inset, inset)) if a.legacy else f":root{{--av-safe-bottom:{inset}px}}main{{padding-bottom:max(10px,{inset}px)}}")  # 2nd rule = env() of r1 main rule; navigation.css (higher specificity) overrides it where loaded
                    p.evaluate("document.fonts.ready"); p.wait_for_timeout(150)
                    res = p.evaluate(PROBE)
                    row = {"screen": name, "config": cfg, "inset": inset, "nav": res is not None}
                    if res is None:
                        if required: row["violations"] = ["navigation not found"]
                    else:
                        row["violations"] = judge(res, inset, w, a.legacy)
                        row["band"] = {k: round(v, 1) for k, v in res["nav"].items()}
                        row["screen_rect"] = {k: round(v, 1) for k, v in res["main"].items()}
                        row["min_hit"] = [round(min(x["w"] for x in res["buttons"]), 1), round(min(x["h"] for x in res["buttons"]), 1)]
                        row["controls_bottom_gap"] = round(min(res["main"]["b"] - x["b"] for x in res["buttons"]), 1)
                        row["controls"] = [[round(x[k], 1) for k in "ltrb"] for x in res["buttons"]]
                        row["horizontal_scroll"] = res["scrollX"]
                    row.setdefault("violations", [])
                    if out:
                        f = out / f"{name}-{cfg}-s{inset}.png"
                        p.screenshot(path=str(f), full_page=True)
                        row["png"] = f.name; row["sha256"] = hashlib.sha256(f.read_bytes()).hexdigest()
                    if res is not None and not res["styled"] and row["violations"]:
                        row["known"], row["violations"] = row["violations"], []  # KNOWN: navigation.css not loaded on this page
                    fails += len(row["violations"])
                    rows.append(row)
                    p.close()
        b.close()
    if out:
        (out / "results.json").write_text(json.dumps({"legacy_emulation": a.legacy, "rows": rows}, ensure_ascii=False, indent=1), encoding="utf-8")
    for r in rows:
        if r["violations"]: print(r["screen"], r["config"], f"inset={r['inset']}", *r["violations"], sep="\n   ")
    known = sorted({r["screen"] for r in rows if r.get("known")})
    print(f"nav_edge_check: {len(rows)} states, {fails} violation(s); KNOWN (navigation.css not loaded, not counted): {known or 'none'}")
    sys.exit(0 if (a.report_only or not fails) else 1)


if __name__ == "__main__":
    main()
