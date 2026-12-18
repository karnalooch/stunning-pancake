"""DS05-T02 before/after evidence (screenshots + JSON). Local only: Playwright 1.62.0 + Pillow + NumPy.

  t02_before_after.py capture PROTOTYPES_DIR OUT_DIR
  t02_before_after.py compare BEFORE_DIR AFTER_DIR OUT_DIR

capture: full-page PNG + measurements for 17 states x 320/360/390/454/768/1280 px x text 100 %/200 % (204 screenshots).
compare: pixel diff of every pair. The intended changes are declared here in advance, one rule per point of the task:
  1  navigation.css linked in RIDE and aktywnosci (states ride-today, activity-today, where the navigation rectangle changes)
  2  OPERATIONS one column with enlarged text (state ops, text 200 %, 768 and 1280 px)
  3  pillar tiles keep whole words (states r1f-today, ride-today, activity-today, r1f-filary, only where the tile rectangle changes)
  4  viewport-fit=cover and safe areas: no visible change without an inset, so NOTHING is declared (must stay identical)
Everything else is a 1:1 cleanup and must be pixel-identical. A changed pair no rule covers is UNEXPECTED (exit 1).
"""
import sys, json, hashlib
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from pathlib import Path

TODAY = ("Mam już konto", "Przejdź do Dzisiaj")
STATES = {
    "intro": ("e5-10/index.html", ()), "r1": ("e5-10/r1/index.html", ()), "r1b": ("e5-10/r1-b/index.html", ()),
    "r1c": ("e5-10/r1-c/index.html?sesja=wazna", ()), "r1d": ("e5-10/r1-d/index.html?sesja=wazna&osoba=wraca", ()),
    "r1e": ("e5-10/r1-e/index.html?sesja=wazna&osoba=wraca", ()), "r1f": ("e5-10/r1-f/index.html?sesja=wazna&osoba=wraca", ()),
    "r1f-today": ("e5-10/r1-f/index.html?sesja=wazna&osoba=wraca", TODAY),
    "r1f-filary": ("e5-10/r1-f/index.html?sesja=wazna&osoba=wraca", TODAY + ("Filary",)),
    "ride": ("e5-10/ride-flow/index.html?sesja=wazna&osoba=wraca", ()),
    "ride-today": ("e5-10/ride-flow/index.html?sesja=wazna&osoba=wraca", TODAY),
    "ride-night": ("e5-10/ride-flow/index.html?sesja=wazna&osoba=wraca&tryb=noc", TODAY + ("Rozpocznij jazdę",)),
    "activity": ("e5-10/activity-flow/index.html?sesja=wazna&osoba=wraca", ()),
    "activity-today": ("e5-10/activity-flow/index.html?sesja=wazna&osoba=wraca", TODAY),
    "bridge-compete": ("e5-program-bridge/index.html?compete", ()), "bridge-cooperate": ("e5-program-bridge/index.html?cooperate", ()),
    "ops": ("e5-operations/index.html", ()),
}
WIDTHS = [(320, 740), (360, 740), (390, 844), (454, 964), (768, 1024), (1280, 800)]
PROBE = """() => {
  const R = e => { if (!e) return null; const r = e.getBoundingClientRect(); return [r.left, r.top + scrollY, r.right, r.bottom + scrollY].map(v => Math.round(v * 10) / 10) }
  const broken = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n
  while (n = w.nextNode()) { const re = /\\S{3,}/g; let m; if (!n.parentElement || n.parentElement.closest('script,style')) continue
    while (m = re.exec(n.nodeValue)) { const g = document.createRange(); g.setStart(n, m.index); g.setEnd(n, m.index + m[0].length)
      if (new Set([...g.getClientRects()].map(x => Math.round(x.top / 4))).size > 1) broken.push(m[0]) } }
  const d = document.documentElement
  return {scrollWidth: d.scrollWidth, clientWidth: d.clientWidth, pillars: R(document.querySelector('.pillars')), nav: R(document.querySelector('.dash-nav')), broken_words: broken} }"""


class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


def capture(proto, out):
    from playwright.sync_api import sync_playwright
    out.mkdir(parents=True, exist_ok=True)
    srv = ThreadingHTTPServer(("127.0.0.1", 0), partial(Q, directory=str(proto))); Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_port}/"; rows = []
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=["--no-sandbox"])
        for name, (url, clicks) in STATES.items():
            for w, h in WIDTHS:
                for z in (100, 200):
                    ctx = b.new_context(viewport={"width": w, "height": h}, reduced_motion="reduce"); p = ctx.new_page(); p.goto(base + url)  # reduced motion: the intro animates, so a full-page PNG is repeatable only without motion
                    for c in clicks: p.get_by_role("button", name=c, exact=True).click(timeout=5000)
                    if z != 100: p.evaluate("z=>document.documentElement.style.fontSize=z+'%'", z)
                    p.evaluate("document.fonts.ready"); p.wait_for_timeout(500)
                    f = out / f"{name}-w{w}-t{z}.png"; p.screenshot(path=str(f), full_page=True)
                    rows.append({"state": name, "width": w, "text": z, "png": f.name, "sha256": hashlib.sha256(f.read_bytes()).hexdigest(), **p.evaluate(PROBE)})
                    ctx.close()
        b.close()
    (out / "capture.json").write_text(json.dumps({"method": "Playwright 1.62.0 Chromium, prefers-reduced-motion: reduce, synthetic prototype data", "rows": rows}, ensure_ascii=False, indent=1), encoding="utf-8")
    print(len(rows), "screenshots ->", out)


def points(row, a, b):
    """Points whose declared rule covers this state. The cause must be measured (geometry before != after), not assumed:
    1 the navigation rectangle changes, 2 declared widths/text size of OPERATIONS, 3 the pillar-tile rectangle changes."""
    st, w, z, hit = row["state"], row["width"], row["text"], []
    if st in ("ride-today", "activity-today") and a["nav"] != b["nav"]: hit.append(1)
    if st == "ops" and z == 200 and w in (768, 1280): hit.append(2)
    if st in ("r1f-today", "ride-today", "activity-today", "r1f-filary") and a["pillars"] != b["pillars"]: hit.append(3)
    return hit


def compare(before, after, out):
    import numpy as np
    from PIL import Image
    out.mkdir(parents=True, exist_ok=True)
    rb = {(r["state"], r["width"], r["text"]): r for r in json.loads((before / "capture.json").read_text(encoding="utf-8"))["rows"]}
    ra = {(r["state"], r["width"], r["text"]): r for r in json.loads((after / "capture.json").read_text(encoding="utf-8"))["rows"]}
    assert rb.keys() == ra.keys(), "state sets differ"
    files, ident, unexpected = [], [], []
    by_point = {1: [], 2: [], 3: [], 4: []}
    for k in sorted(rb):
        a, b = rb[k], ra[k]
        e = {"file": a["png"], "state": k[0], "width": k[1], "text": k[2], "sha256_before": a["sha256"], "sha256_after": b["sha256"]}
        ia, ib = np.asarray(Image.open(before / a["png"]).convert("RGB")), np.asarray(Image.open(after / b["png"]).convert("RGB"))
        pts = points(a, a, b)  # rule check only; a pair without pixel difference is simply identical
        if a["sha256"] == b["sha256"] or (ia.shape == ib.shape and not np.any(ia != ib)):
            e["kind"] = "IDENTICAL"; ident.append(e)
            files.append(e); continue
        first = 0
        if ia.shape != ib.shape:
            e["size_before"], e["size_after"] = list(ia.shape[:2]), list(ib.shape[:2])
            h = min(ia.shape[0], ib.shape[0]); ia, ib = ia[:h], ib[:h]
        if ia.shape == ib.shape:  # differing widths cannot be compared pixel by pixel: first changed row stays 0
            ys = np.where(np.any(ia != ib, axis=(1, 2)))[0]
            first = int(ys.min()) if len(ys) else (min(ia.shape[0], ib.shape[0]) if "size_before" in e else None)
        e["kind"] = "DIFF"; e["first_changed_row"] = first
        if pts:
            e["assigned"] = pts
            for p in pts: by_point[p].append(e)
        else:
            e["assigned"] = "UNEXPECTED"; unexpected.append(e)
        files.append(e)
    # measurements: horizontal overflow and words cut inside the word, before vs after
    def over(rows): return sorted(f"{r['state']} w{r['width']} t{r['text']}" for r in rows.values() if r["scrollWidth"] > r["clientWidth"])
    def cut(rows): return {f"{r['state']} w{r['width']} t{r['text']}": r["broken_words"] for r in rows.values() if r["broken_words"]}
    ev = {"method": "t02_before_after.py (Playwright 1.62.0 Chromium, synthetic prototype data); before = 0cd99f29, after = this change",
          "states": len(files), "identical_1to1": len(ident), "changed": len(files) - len(ident),
          "changed_by_point": {str(p): len(v) for p, v in by_point.items()},
          "point_labels": {"1": "navigation.css linked in RIDE and aktywnosci", "2": "OPERATIONS one column with enlarged text (overflow 2 px)",
                           "3": "pillar tiles keep whole words (COOPERATE, PROGRESS)", "4": "viewport-fit=cover and safe areas: no visible change, must stay identical"},
          "changed_screens_by_point": {str(p): sorted({e["state"] for e in v}) for p, v in by_point.items()},
          "unexpected": len(unexpected),
          "horizontal_overflow_before": over(rb), "horizontal_overflow_after": over(ra),
          "words_cut_before": cut(rb), "words_cut_after": cut(ra), "files": files}
    (out / "evidence-t02.json").write_text(json.dumps(ev, ensure_ascii=False, indent=1), encoding="utf-8")
    print({k: v for k, v in ev.items() if k not in ("files", "words_cut_before", "words_cut_after", "changed_screens_by_point")})
    from PIL import ImageDraw
    def montage(name, picks):
        cols = []
        for pick in picks:
            x, y = Image.open(before / f"{pick}.png").convert("RGB"), Image.open(after / f"{pick}.png").convert("RGB")
            H = 700; x, y = (im.resize((max(1, int(im.width * min(1, H / im.height))), int(im.height * min(1, H / im.height)))) for im in (x, y))
            c = Image.new("RGB", (x.width + y.width + 12, max(x.height, y.height) + 24), (255, 255, 255)); c.paste(x, (0, 24)); c.paste(y, (x.width + 12, 24))
            ImageDraw.Draw(c).text((4, 4), f"{pick}  PRZED | PO", fill=(0, 0, 0)); cols.append(c)
        m = Image.new("RGB", (sum(c.width for c in cols) + 16 * (len(cols) - 1), max(c.height for c in cols)), (200, 200, 200)); x0 = 0
        for c in cols: m.paste(c, (x0, 0)); x0 += c.width + 16
        m.save(out / name, optimize=True)
    montage("t02-p1-nawigacja.png", ["ride-today-w390-t100", "activity-today-w320-t100", "activity-today-w390-t200"])
    montage("t02-p2-operations.png", ["ops-w768-t200", "ops-w1280-t200"])
    montage("t02-p3-kafelki.png", ["r1f-today-w320-t100", "r1f-today-w360-t100", "r1f-filary-w390-t100", "r1f-today-w320-t200"])
    for e in unexpected[:8]: print("UNEXPECTED", e["file"], e.get("first_changed_row"))
    return 1 if unexpected else 0


if __name__ == "__main__":
    cmd = sys.argv[1]
    if cmd == "capture": capture(Path(sys.argv[2]), Path(sys.argv[3]))
    else: sys.exit(compare(Path(sys.argv[2]), Path(sys.argv[3]), Path(sys.argv[4])))
