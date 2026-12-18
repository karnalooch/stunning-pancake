"""DS06 · porównanie zrzutów przed/po i przypisanie zmian do decyzji.

  python shots_compare.py BEFORE_DIR AFTER_DIR OUT_DIR --decision ID [--expect scene1,scene2] [--montage scene@config,...]

BEFORE_DIR i AFTER_DIR to katalogi --out z state_shots.py (to samo środowisko). Zmieniony zrzut jest przypisany do decyzji --decision,
gdy jego scena jest na liście --expect; zmiana poza listą to UNEXPECTED (kod 1). Bez --expect każda różnica jest UNEXPECTED
(porządki 1:1, DS06-T02). Zapisuje evidence-<decision>.json (SHA-256 przed i po, bbox różnicy, liczba pikseli) i montaże przed | po
(--montage; domyślnie zmienione sceny w konfiguracjach 320, 390 z tekstem 200 % i 1280). Różnice ≤ 2 poziomów kanału to szum rasteryzacji (zapisany jako noise_pixels), nie zmiana. Wymaga Pillow i NumPy (lokalnie).
"""
import sys, json, argparse
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

ap = argparse.ArgumentParser(); ap.add_argument("before"); ap.add_argument("after"); ap.add_argument("out")
ap.add_argument("--decision", required=True); ap.add_argument("--expect", default=""); ap.add_argument("--montage", default="")
a = ap.parse_args()
NOISE = 2  # rasteryzacja: ten sam stan renderowany dwa razy różni się o 1 poziom kanału na kilku pikselach (rogi pól); większa różnica to zmiana
before, after, out = Path(a.before), Path(a.after), Path(a.out); out.mkdir(parents=True, exist_ok=True)
expect = {x for x in a.expect.split(",") if x}
rb = {(r["scene"], r["config"]): r for r in json.loads((before / "results.json").read_text(encoding="utf-8"))["rows"]}
ra = {(r["scene"], r["config"]): r for r in json.loads((after / "results.json").read_text(encoding="utf-8"))["rows"]}
assert rb.keys() == ra.keys(), "state sets differ"
files, changed, unexpected, identical = [], [], [], []
for k in sorted(rb):
    x, y = rb[k], ra[k]
    e = {"scene": k[0], "config": k[1], "kind": x["kind"], "png": x["png"], "sha256_before": x["sha256"], "sha256_after": y["sha256"]}
    ia, ib = np.asarray(Image.open(before / x["png"]).convert("RGB")), np.asarray(Image.open(after / y["png"]).convert("RGB"))
    if ia.shape != ib.shape:
        d = np.ones((max(ia.shape[0], ib.shape[0]), max(ia.shape[1], ib.shape[1])), bool); e["size_before"] = list(ia.shape[:2]); e["size_after"] = list(ib.shape[:2]); changed_px = None
    else:
        delta = np.abs(ia.astype(int) - ib.astype(int)).max(axis=2); d = delta > NOISE; changed_px = int(d.sum())
        e["noise_pixels"] = int(((delta > 0) & ~d).sum())
    if changed_px == 0 and "size_before" not in e:
        e["result"] = "IDENTICAL"; identical.append(e); files.append(e); continue
    if changed_px is None: bbox = [0, 0, int(d.shape[1]), int(d.shape[0])]  # page size changed: whole page
    else:
        ys, xs = np.where(d); bbox = [int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1]
    e.update(changed_pixels=changed_px, bbox=bbox)
    if k[0] in expect: e["result"] = "CHANGED"; e["assigned"] = a.decision; changed.append(e)
    else: e["result"] = "UNEXPECTED"; unexpected.append(e)
    files.append(e)

def montage(name, picks):
    cols = []
    for scene, cfg in picks:
        x, y = Image.open(before / f"{scene}-{cfg}.png").convert("RGB"), Image.open(after / f"{scene}-{cfg}.png").convert("RGB")
        H = 760; sx, sy = H / x.height, H / y.height
        x, y = x.resize((max(1, int(x.width * sx)), H)), y.resize((max(1, int(y.width * sy)), H))
        c = Image.new("RGB", (x.width + y.width + 12, H + 22), (255, 255, 255)); c.paste(x, (0, 22)); c.paste(y, (x.width + 12, 22))
        ImageDraw.Draw(c).text((4, 4), f"{scene} {cfg}  PRZED | PO", fill=(0, 0, 0)); cols.append(c)
    if not cols: return
    W = sum(c.width for c in cols) + 16 * (len(cols) - 1); m = Image.new("RGB", (W, cols[0].height), (190, 190, 190)); x0 = 0
    for c in cols: m.paste(c, (x0, 0)); x0 += c.width + 16
    m.save(out / name, optimize=True)

scenes = sorted({e["scene"] for e in changed})
picks = [tuple(p.split("@")) for p in a.montage.split(",") if p]
for s in scenes:
    montage(f"{a.decision.lower()}-{s}.png", [(s, c) for c in ("w320-t100", "w390-t200")] + [(s, "w1280-t100")])
if picks: montage(f"{a.decision.lower()}-wybrane.png", picks)
ev = {"decision": a.decision, "method": "state_shots.py (Playwright 1.62.0, Chromium, prefers-reduced-motion: reduce, zegar zatrzymany, dane syntetyczne); oba katalogi z tego samego środowiska",
      "expected_scenes": sorted(expect), "states": len(files), "identical": len(identical), "changed_assigned": len(changed), "unexpected": len(unexpected),
      "changed_scenes": scenes, "files": files}
(out / f"evidence-{a.decision.lower()}.json").write_text(json.dumps(ev, ensure_ascii=False, indent=1), encoding="utf-8")
print({k: v for k, v in ev.items() if k != "files"})
for e in unexpected: print("UNEXPECTED", e["scene"], e["config"], e.get("changed_pixels"))
sys.exit(1 if unexpected else 0)
