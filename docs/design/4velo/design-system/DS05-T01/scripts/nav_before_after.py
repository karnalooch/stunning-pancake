"""DS05-T01 · P04-B before/after evidence.

  nav_before_after.py BEFORE_DIR AFTER_DIR OUT_DIR

BEFORE_DIR / AFTER_DIR are --out directories of prototypes/e5-10/shared/nav_edge_check.py
(before: run on 42bddfdc with --legacy --report-only, after: run on the change). Compares every PNG pixel by pixel,
assigns each difference to DS05-P04-B when it lies inside the navigation band zone (from results.json), reports
anything else as UNEXPECTED, and writes evidence-p04.json plus before|after montages. Needs Pillow + NumPy (local only).
"""
import sys, json, hashlib
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

before, after, out = map(Path, sys.argv[1:4]); out.mkdir(parents=True, exist_ok=True)
rb = {(r["screen"], r["config"], r["inset"]): r for r in json.loads((before / "results.json").read_text(encoding="utf-8"))["rows"]}
ra = {(r["screen"], r["config"], r["inset"]): r for r in json.loads((after / "results.json").read_text(encoding="utf-8"))["rows"]}
assert rb.keys() == ra.keys(), "state sets differ"
SCALE = {"zoom200": 2}
files, changed, unexpected, identical = [], [], [], []
moved = []  # controls must keep their position (P04-B changes the band, not the controls)
for k in sorted(rb):
    a, b = rb[k], ra[k]
    name = a["png"]
    if "controls" in a and max(abs(u - v) for x, y in zip(a["controls"], b["controls"]) for u, v in zip(x, y)) > 0.25:  # percent rounding in bridge: <= 0.1 px
        moved.append({"state": name, "before": a["controls"], "after": b["controls"]})
    ia, ib = np.asarray(Image.open(before / name).convert("RGB")), np.asarray(Image.open(after / name).convert("RGB"))
    entry = {"file": name, "screen": k[0], "config": k[1], "inset": k[2],
             "sha256_before": a["sha256"], "sha256_after": b["sha256"]}
    if ia.shape != ib.shape:
        entry.update(kind="SIZE", before=list(ia.shape[:2]), after=list(ib.shape[:2])); unexpected.append(entry); files.append(entry); continue
    d = np.any(ia != ib, axis=2)
    if not d.any():
        entry["kind"] = "IDENTICAL"; identical.append(name); files.append(entry); continue
    ys, xs = np.where(d)
    bbox = [int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1]
    sc = SCALE.get(k[1], 1)
    tops = [r["band"]["t"] for r in (a, b) if "band" in r]
    zone_top = int(min(tops) * sc) - 3 if tops else None   # band top (before or after) incl. hairline
    in_band = zone_top is not None and bbox[1] >= zone_top
    entry.update(kind="DIFF", bbox=bbox, band_zone_top=zone_top, assigned="DS05-P04-B" if in_band else "UNEXPECTED",
                 changed_pixels=int(d.sum()))
    (changed if in_band else unexpected).append(entry); files.append(entry)

def montage(name, picks):
    tiles = []
    for (screen, cfg, inset) in picks:
        f = f"{screen}-{cfg}-s{inset}.png"
        tiles.append((f, Image.open(before / f).convert("RGB"), Image.open(after / f).convert("RGB")))
    H = 700
    cols = []
    for f, x, y in tiles:
        s = H / x.height
        x, y = x.resize((int(x.width * s), H)), y.resize((int(y.width * s), H))
        w = x.width + y.width + 12
        c = Image.new("RGB", (w, H + 24), (255, 255, 255)); c.paste(x, (0, 24)); c.paste(y, (x.width + 12, 24))
        ImageDraw.Draw(c).text((4, 4), f"{f[:-4]}  PRZED | PO", fill=(0, 0, 0)); cols.append(c)
    W = sum(c.width for c in cols) + 16 * (len(cols) - 1)
    m = Image.new("RGB", (W, H + 24), (200, 200, 200)); x0 = 0
    for c in cols: m.paste(c, (x0, 0)); x0 += c.width + 16
    m.save(out / name, optimize=True)

montage("p04-przed-po-waski.png", [("r1f-today", "w320", 34), ("r1f-today", "w390", 34), ("r1f-today", "t200-390", 34)])
montage("p04-przed-po-szeroki-zoom.png", [("r1f-today", "w1280", 34), ("bridge-compete", "w390", 34), ("r1f-today", "zoom200", 34)])
montage("p04-przed-po-pozioma.png", [("r1f-today", "land568", 21), ("bridge-compete", "land568", 21)])
montage("p04-kontrola-noc-ride.png", [("ride-night", "w390", 34), ("ride-night", "w390", 0)])
ev = {"method": "nav_edge_check.py (Playwright 1.62.0, Chromium, synthetic prototype data); before = 42bddfdc with legacy padding emulation, after = this change",
      "states": len(files), "identical": len(identical), "changed_assigned_to_P04B": len(changed), "unexpected": len(unexpected), "states_with_moved_controls": len(moved),
      "moved_controls_detail": moved,
      "changed_by_screen": {}, "changed_by_config": {}, "files": files}
for e in changed:
    ev["changed_by_screen"][e["screen"]] = ev["changed_by_screen"].get(e["screen"], 0) + 1
    ev["changed_by_config"][e["config"]] = ev["changed_by_config"].get(e["config"], 0) + 1
(out / "evidence-p04.json").write_text(json.dumps(ev, ensure_ascii=False, indent=1), encoding="utf-8")
print({k: v for k, v in ev.items() if k != "files"})
for e in unexpected: print("UNEXPECTED", e)
sys.exit(1 if unexpected or moved else 0)
