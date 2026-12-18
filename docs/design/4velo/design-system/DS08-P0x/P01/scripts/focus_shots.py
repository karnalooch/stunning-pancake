"""DS08-P01 · zrzuty stanów fokusu (wspólny pierścień) przed/po, bez przesunięć układu.

  python focus_shots.py shoot   --root DIR_PROTOTYPES --out DIR
  python focus_shots.py compare BEFORE_DIR AFTER_DIR OUT_DIR [--decision DS08-P01]

shoot: dla 14 scen (DS06-T02/state_shots.py) i strony startowej e5-10 przy 390 px i 320 px z tekstem 200 % przechodzi Tabem po wszystkich elementach,
zapisuje PNG wycinka wokół elementu z fokusem (±36 px), opis pierścienia (styl, grubość, odstęp, kolor) i kontrolę układu: rozmiary i położenie
wszystkich elementów interaktywnych oraz rozmiar dokumentu z fokusem i bez pierścienia (outline:none) muszą być identyczne (layout_shift=false). Zegar zatrzymany, `reduce`.
compare: pary przed/po po (scena, konfiguracja, numer). Różnica pikseli jest dozwolona tylko tam, gdzie opis pierścienia się zmienił (przypisana do decyzji);
różnica przy niezmienionym pierścieniu = UNEXPECTED (kod 1), podobnie layout_shift. Zapisuje evidence-<decyzja>.json i montaże przed | po zmienionych stanów.
Dane syntetyczne; piksele zależą od platformy, porównuje się to samo środowisko.
"""
import sys, io, json, hashlib, argparse
from functools import partial
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "DS06-T02" / "scripts"))
from state_shots import SCENES, Q  # noqa: E402

TARGETS = {**{n: (u, s) for n, (u, s, _) in SCENES.items()}, "intro": ("e5-10/index.html", ())}
CONFIGS = (("w390-t100", 390, 100), ("w320-t200", 320, 200))
NOISE = 2      # różnica <= 2 poziomów kanału to szum rasteryzacji
SPECKS = 4     # <= 4 izolowane piksele różnicy (rogi zaokrągleń) to szum rasteryzacji, zapisany jako noise_pixels
SIG = r"""() => { const q = [...document.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,summary,[tabindex]:not([tabindex="-1"])')];
  return JSON.stringify([document.documentElement.scrollWidth, document.documentElement.scrollHeight, q.map(e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(v => Math.round(v * 100) / 100); })]); }"""
INFO = r"""() => { const e = document.activeElement; if (!e || e === document.body || e.id === '__start') return null; const s = getComputedStyle(e), r = e.getBoundingClientRect();
  return {key: e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.dataset && (e.dataset.action || e.dataset.id || e.dataset.ride) ? '[' + (e.dataset.action || e.dataset.id || e.dataset.ride) + ']' : ''),
          ring: [s.outlineStyle, s.outlineWidth, s.outlineOffset, s.outlineColor, s.boxShadow === 'none' ? '' : 'shadow'].join('/'), rect: [r.x, r.y, r.width, r.height]}; }"""


def shoot(a):
    out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    srv = ThreadingHTTPServer(("127.0.0.1", 0), partial(Q, directory=a.root)); Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_port}/"; rows = []
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=["--no-sandbox"])
        for name, (url, steps) in TARGETS.items():
            for cfg, w, z in CONFIGS:
                ctx = b.new_context(viewport={"width": w, "height": 844}, reduced_motion="reduce", locale="pl-PL"); p = ctx.new_page(); p.clock.install(time=0); p.goto(base + url)
                for st in steps:
                    k = st[0]
                    if k == "click": p.get_by_role("button", name=st[1], exact=True).click(timeout=5000)
                    elif k == "fill": p.fill(st[1], st[2])
                    elif k == "check": p.check(st[1])
                    elif k == "select": p.select_option(st[1], st[2])
                    elif k == "submit": p.eval_on_selector(st[1], "f=>f.requestSubmit()")
                    elif k == "run": p.clock.run_for(st[1])
                if z != 100: p.evaluate("z=>document.documentElement.style.fontSize=z+'%'", z)
                p.clock.run_for(50)
                p.evaluate("(()=>{const s=document.createElement('span');s.id='__start';s.tabIndex=-1;document.body.prepend(s);s.focus()})()")
                first = None
                for i in range(80):
                    p.keyboard.press("Tab"); p.clock.run_for(300); info = p.evaluate(INFO)
                    if info is None: break
                    if first is None: first = (info["key"], info["rect"])
                    elif (info["key"], info["rect"]) == first: break
                    sig_f = p.evaluate(SIG); x, y, rw, rh = info["rect"]
                    pad = 36; cx, cy = max(0, int(x) - pad), max(0, int(y) - pad)
                    clip = {"x": cx, "y": cy, "width": max(1, min(int(rw) + 2 * pad, w - cx)), "height": max(1, min(int(rh) + 2 * pad, 844 - cy))}
                    shot = p.screenshot(clip=clip, animations="disabled")
                    p.evaluate("(()=>{const t=document.createElement('style');t.id='__noring';t.textContent='*{outline:none!important}';document.head.append(t)})()"); sig_b = p.evaluate(SIG)
                    p.evaluate("document.getElementById('__noring').remove()")
                    f = f"{name}-{cfg}-{i:02d}.png"; (out / f).write_bytes(shot)
                    rows.append({"scene": f"{name}-{i:02d}", "config": cfg, "png": f, "sha256": hashlib.sha256(shot).hexdigest(), "key": info["key"], "ring": info["ring"], "layout_shift": sig_f != sig_b})
                ctx.close()
        b.close()
    (out / "results.json").write_text(json.dumps({"tool": "focus_shots.py", "playwright": "1.62.0", "rows": rows}, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"focus_shots: {len(rows)} screenshots, layout_shift={sum(r['layout_shift'] for r in rows)} in {out}")


def compare(a):
    before, after, out = Path(a.before), Path(a.after), Path(a.out); out.mkdir(parents=True, exist_ok=True)
    rb = {(r["scene"], r["config"]): r for r in json.loads((before / "results.json").read_text(encoding="utf-8"))["rows"]}
    ra = {(r["scene"], r["config"]): r for r in json.loads((after / "results.json").read_text(encoding="utf-8"))["rows"]}
    if rb.keys() != ra.keys(): print("FAIL: różne zbiory stanów", len(rb), len(ra)); sys.exit(1)
    files, changed, unexpected, identical = [], [], [], []
    for k in sorted(rb):
        x, y = rb[k], ra[k]
        e = {"scene": k[0], "config": k[1], "key": x["key"], "ring_before": x["ring"], "ring_after": y["ring"], "sha256_before": x["sha256"], "sha256_after": y["sha256"],
             "layout_shift_before": x["layout_shift"], "layout_shift_after": y["layout_shift"]}
        ia, ib = np.asarray(Image.open(before / x["png"]).convert("RGB")), np.asarray(Image.open(after / y["png"]).convert("RGB"))
        if ia.shape != ib.shape: e["changed_pixels"] = None; e["size_before"], e["size_after"] = list(ia.shape[:2]), list(ib.shape[:2])
        else:
            d = np.abs(ia.astype(int) - ib.astype(int)).max(axis=2) > NOISE; e["changed_pixels"] = int(d.sum())
            if d.any(): ys, xs = np.where(d); e["bbox"] = [int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1]
        if e["changed_pixels"] is not None and 0 < e["changed_pixels"] <= SPECKS and x["ring"] == y["ring"]: e["noise_pixels"] = e.pop("changed_pixels"); e.pop("bbox", None); e["changed_pixels"] = 0
        diff = e["changed_pixels"] != 0
        if not diff: e["result"] = "IDENTICAL"; identical.append(e)
        elif x["ring"] != y["ring"]: e["result"] = "CHANGED"; e["assigned"] = a.decision; changed.append(e)
        else: e["result"] = "UNEXPECTED"; unexpected.append(e)
        files.append(e)
    shifts = [e for e in files if e["layout_shift_after"]]
    # montaże: dla każdej zmienionej konfiguracji pary przed | po (pierwsze 12 zmienionych stanów, bez powtórzeń typu elementu)
    seen, picks = set(), []
    for e in changed:
        sig = (e["key"].split("[")[0], e["ring_before"], e["config"])
        if sig in seen: continue
        seen.add(sig); picks.append(e)
    for cfg in sorted({e["config"] for e in picks}):
        rows = []
        for e in [e for e in picks if e["config"] == cfg][:14]:
            n = f"{e['scene'].rsplit('-', 1)[0]}-{cfg}-{e['scene'].rsplit('-', 1)[1]}.png"
            x, y = Image.open(before / n).convert("RGB"), Image.open(after / n).convert("RGB")
            c = Image.new("RGB", (x.width + y.width + 12, max(x.height, y.height) + 16), (255, 255, 255)); c.paste(x, (0, 16)); c.paste(y, (x.width + 12, 16))
            ImageDraw.Draw(c).text((2, 2), f"{e['scene']} {e['key']}  PRZED | PO", fill=(0, 0, 0)); rows.append(c)
        if rows:
            W = max(r.width for r in rows); m = Image.new("RGB", (W, sum(r.height + 6 for r in rows)), (190, 190, 190)); yy = 0
            for r in rows: m.paste(r, (0, yy)); yy += r.height + 6
            m.save(out / f"{a.decision.lower()}-fokus-{cfg}.png", optimize=True)
    res = {"decision": a.decision, "states": len(files), "identical": len(identical), "changed_assigned": len(changed), "unexpected": len(unexpected), "layout_shift_after": len(shifts),
           "changed_by_element": sorted({(e["key"].split("[")[0] + " " + e["ring_before"] + " -> " + e["ring_after"]) for e in changed}), "files": files}
    (out / f"evidence-{a.decision.lower()}.json").write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    print({k: v for k, v in res.items() if k not in ("files", "changed_by_element")})
    for s in res["changed_by_element"]: print("  zmiana:", s)
    for e in unexpected[:10]: print("UNEXPECTED", e["scene"], e["config"], e["key"], e["changed_pixels"], e.get("bbox"))
    sys.exit(1 if unexpected or shifts else 0)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(); sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("shoot"); s.add_argument("--root", required=True); s.add_argument("--out", required=True)
    c = sub.add_parser("compare"); c.add_argument("before"); c.add_argument("after"); c.add_argument("out"); c.add_argument("--decision", default="DS08-P01")
    a = ap.parse_args(); shoot(a) if a.cmd == "shoot" else compare(a)
