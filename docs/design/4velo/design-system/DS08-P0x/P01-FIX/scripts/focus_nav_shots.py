"""DS08-P01-FIX · zasłanianie fokusu przez dolny pasek nawigacji: zrzuty i pomiary przed/po.

  python focus_nav_shots.py shoot   --root DIR_PROTOTYPES --out DIR [--only BEFORE_DIR]
  python focus_nav_shots.py compare BEFORE_DIR AFTER_DIR OUT_DIR

shoot: dla ekranów z paskiem (layout_check.FOCUS_STATES) przy 320 i 390 px, tekst 100 % i 200 %, przechodzi Tabem po wszystkich elementach i mierzy
każdy przystanek (te same wzory co kontrola `focus_sweep` w layout_check.py: pierścień = szerokość + odstęp obrysu; granica = górna krawędź paska
albo dolna krawędź okna). Zapisuje PNG dolnych 220 px okna dla przystanków z naruszeniem (bez --only) albo dla tych samych przystanków co w
katalogu „przed” (--only) oraz results.json. compare: łączy oba przebiegi w evidence.json (liczba przystanków, naruszeń przed/po, układ elementów)
i montaże przed | po. Kod 1, gdy po poprawce jest naruszenie albo przystanek z „przed” nie ma pary. Dane syntetyczne, Chromium, ruch ograniczony.
"""
import sys, json, argparse
from functools import partial
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright

PROTO = Path(__file__).resolve().parents[5] / "prototypes"
sys.path.insert(0, str(PROTO / "e5-10" / "shared"))
from layout_check import FOCUS_STATES, FOCUS_CONFIGS, FOCUS_PROBE  # noqa: E402

CLIP = 220


class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


def violations(f):
    v = []
    if f["top"] - f["reach"] < -.5 or f["bottom"] + f["reach"] > f["H"] + .5: v.append("poza oknem")
    if f["above"] and f["bottom"] + f["reach"] > f["navTop"] + .5: v.append("pierścień pod paskiem")
    return v


def shoot(a):
    out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    only = None
    if a.only: only = {(r["state"], r["config"], r["key"]) for r in json.loads((Path(a.only) / "results.json").read_text(encoding="utf-8"))["rows"] if r["violations"]}
    srv = ThreadingHTTPServer(("127.0.0.1", 0), partial(Q, directory=a.root)); Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_port}/"; rows = []
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=["--no-sandbox"])
        for name, (url, clicks) in FOCUS_STATES.items():
            for w, h, z in FOCUS_CONFIGS:
                cfg = f"w{w}-t{z}"
                p = b.new_page(viewport={"width": w, "height": h}, reduced_motion="reduce"); p.goto(base + url)
                for c in clicks: p.get_by_role("button", name=c, exact=True).click(timeout=5000)
                if z != 100: p.evaluate("z=>document.documentElement.style.fontSize=z+'%'", z)
                p.evaluate("document.fonts.ready"); p.wait_for_timeout(120)
                p.evaluate("document.activeElement&&document.activeElement.blur();window.scrollTo(0,0)")
                seen = []
                for i in range(80):
                    p.keyboard.press("Tab"); p.wait_for_timeout(40)
                    f = p.evaluate(FOCUS_PROBE)
                    if not f or f["key"] in seen: break
                    seen.append(f["key"]); v = violations(f)
                    row = {"state": name, "config": cfg, "i": i, "key": f["key"], "violations": v, "top": round(f["top"], 1), "bottom": round(f["bottom"], 1),
                           "ring": f["reach"], "bar_top": None if f["navTop"] is None else round(f["navTop"], 1), "viewport_h": f["H"], "scroll_y": p.evaluate("scrollY")}
                    if (only is None and v) or (only is not None and (name, cfg, f["key"]) in only):
                        png = f"{name}-{cfg}-{i:02d}.png"; row["png"] = png
                        p.screenshot(path=str(out / png), clip={"x": 0, "y": max(0, h - CLIP), "width": w, "height": min(CLIP, h)}, animations="disabled")
                    rows.append(row)
                p.close()
        b.close()
    (out / "results.json").write_text(json.dumps({"tool": "focus_nav_shots.py", "playwright": "1.62.0", "rows": rows}, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"focus_nav_shots: {len(rows)} stops, {sum(1 for r in rows if r['violations'])} with violation, {sum(1 for r in rows if 'png' in r)} PNG in {out}")


def compare(a):
    from PIL import Image, ImageDraw, ImageFont
    try: font = ImageFont.truetype("arial.ttf", 12)  # polskie znaki w podpisach; bez czcionki systemowej domyślna (bez ogonków)
    except OSError: font = ImageFont.load_default()
    before, after, out = Path(a.before), Path(a.after), Path(a.out); out.mkdir(parents=True, exist_ok=True)
    rb = json.loads((before / "results.json").read_text(encoding="utf-8"))["rows"]; ra = json.loads((after / "results.json").read_text(encoding="utf-8"))["rows"]
    kb = {(r["state"], r["config"], r["i"], r["key"]): r for r in rb}; ka = {(r["state"], r["config"], r["i"], r["key"]): r for r in ra}
    pairs = [{"state": k[0], "config": k[1], "stop": k[2], "key": k[3], "before": kb[k], "after": ka.get(k)} for k in kb if kb[k]["violations"]]
    missing = [p for p in pairs if p["after"] is None]; still = [r for r in ra if r["violations"]]
    byc = {}
    for p in pairs:
        if p["after"] and "png" in p["before"] and "png" in p["after"]: byc.setdefault(p["config"], []).append(p)
    montages = {}
    for cfg, ps in byc.items():
        ims = [(p, Image.open(before / p["before"]["png"]).convert("RGB"), Image.open(after / p["after"]["png"]).convert("RGB")) for p in ps]
        w = ims[0][1].width; hh = ims[0][1].height; pad = 18
        M = Image.new("RGB", (2 * w + 3 * 8, len(ims) * (hh + pad) + 24), "white"); d = ImageDraw.Draw(M); d.text((8, 4), f"{cfg}: PRZED (lewo) | PO (prawo)", fill="black", font=font)
        for n, (p, ib, ia) in enumerate(ims):
            y = 24 + n * (hh + pad); d.text((8, y), f"{p['state']} · {p['key'].split('|')[1][:30]!r} · {','.join(p['before']['violations'])}", fill="black", font=font)
            M.paste(ib, (8, y + pad - 4)); M.paste(ia, (2 * 8 + w, y + pad - 4))
        name = f"ds08-p01-fix-pasek-{cfg}.png"; M.save(out / name); montages[cfg] = {"png": name, "cases": len(ims)}
    ev = {"tool": "focus_nav_shots.py", "stops_before": len(rb), "stops_after": len(ra), "violations_before": sum(1 for r in rb if r["violations"]),
          "violations_after": len(still), "pairs_without_after": len(missing), "montages": montages,
          "cases": [{"state": p["state"], "config": p["config"], "stop": p["stop"], "key": p["key"], "before": {k: p["before"][k] for k in ("violations", "top", "bottom", "ring", "bar_top", "viewport_h", "scroll_y")},
                     "after": None if p["after"] is None else {k: p["after"][k] for k in ("violations", "top", "bottom", "ring", "bar_top", "viewport_h", "scroll_y")}} for p in pairs]}
    (out / "evidence-ds08-p01-fix.json").write_text(json.dumps(ev, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"compare: stops przed {len(rb)}, po {len(ra)}; naruszenia przed {ev['violations_before']}, po {ev['violations_after']}; bez pary {len(missing)}; montaże {list(montages)}")
    sys.exit(1 if (still or missing) else 0)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(); sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("shoot"); s.add_argument("--root", required=True); s.add_argument("--out", required=True); s.add_argument("--only")
    c = sub.add_parser("compare"); c.add_argument("before"); c.add_argument("after"); c.add_argument("out")
    a = ap.parse_args(); shoot(a) if a.cmd == "shoot" else compare(a)
