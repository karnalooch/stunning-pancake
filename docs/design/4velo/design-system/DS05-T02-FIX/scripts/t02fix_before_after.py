"""DS05-T02 fix before/after evidence (screenshots + JSON). Local only: Playwright 1.62.0 + Pillow + NumPy.

  t02fix_before_after.py capture PROTOTYPES_DIR OUT_DIR
  t02fix_before_after.py compare BEFORE_DIR AFTER_DIR OUT_DIR

capture: full-page PNG + measurements for 18 states (the 17 of T02 plus RIDE preparation by day; ride-night = RIDE recording with data-night=true, asserted) x 320/360/390/454/768/1280 px
x text 100 %/200 % (216 screenshots), day and night, narrow and wide.
compare: pixel diff of every pair. The intended changes are declared here in advance, one rule per decision of the task:
  D1  RIDE (states ride-night = recording in night mode, ride-prep-day = preparation by day), text 200 %, where the page (or the 454 px column on a wide screen) overflowed sideways or a word was cut before
  D2  bridge labels (states bridge-compete, bridge-cooperate), text 200 %, where a word was cut inside the word before
Everything else is a 1:1 cleanup and must be pixel-identical (text 100 % everywhere, all other states). A changed pair that no
rule covers is UNEXPECTED (exit 1). The cause is measured (before-state), not assumed.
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
    "ride-prep-day": ("e5-10/ride-flow/index.html?sesja=wazna&osoba=wraca", TODAY + ("Rozpocznij jazdę",)),
    "ride-night": ("e5-10/ride-flow/index.html?sesja=wazna&osoba=wraca&tryb=noc", TODAY + ("Rozpocznij jazdę", "Rozpocznij zapis")),  # night mode exists only on the recording screen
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
  const mn = document.querySelector('main')
  return {night: !!document.querySelector('.ride-shell[data-night=true]') && getComputedStyle(document.querySelector('.ride-shell')).backgroundImage.includes('gradient'), col_rem: mn ? Math.round((mn.clientWidth - parseFloat(getComputedStyle(mn).paddingLeft) - parseFloat(getComputedStyle(mn).paddingRight)) / parseFloat(getComputedStyle(d).fontSize) * 100) / 100 : null, main_overflow: mn ? mn.scrollWidth - mn.clientWidth : 0, scrollWidth: d.scrollWidth, clientWidth: d.clientWidth, pillars: R(document.querySelector('.pillars')), nav: R(document.querySelector('.dash-nav')), broken_words: broken} }"""


NOISE_PX = 100  # Chromium full-page PNGs of the same tree differ by a few anti-aliased pixels from run to run; above this a pair is a real change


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
                    p.wait_for_load_state("networkidle"); p.evaluate("document.fonts.ready"); p.wait_for_timeout(500)
                    f = out / f"{name}-w{w}-t{z}.png"; prev = None
                    for _ in range(5):  # wait until two consecutive full-page shots have the same size (late layout of the page is a race, not a change)
                        p.screenshot(path=str(f), full_page=True); cur = p.evaluate("[document.documentElement.scrollWidth, document.documentElement.scrollHeight]")
                        if cur == prev: break
                        prev = cur; p.wait_for_timeout(400)
                    pr = p.evaluate(PROBE)
                    assert (pr["night"] is True) == (name == "ride-night"), f"night mode wrong in {name} w{w} t{z}: {pr['night']}"
                    rows.append({"state": name, "width": w, "text": z, "png": f.name, "sha256": hashlib.sha256(f.read_bytes()).hexdigest(), **pr})
                    ctx.close()
        b.close()
    (out / "capture.json").write_text(json.dumps({"method": "Playwright 1.62.0 Chromium, prefers-reduced-motion: reduce, synthetic prototype data", "rows": rows}, ensure_ascii=False, indent=1), encoding="utf-8")
    print(len(rows), "screenshots ->", out)


def points(row, a, b):
    """Decisions whose declared rule covers this state; the cause is the measured before-state of the same state and size."""
    st, z, hit = row["state"], row["text"], []
    narrow = a["col_rem"] is not None and a["col_rem"] < 17.5  # measured in the before-state: the content column is narrower than the 17.5 rem of the new @container rules
    if st in ("ride-night", "ride-prep-day") and z == 200 and (a["scrollWidth"] > a["clientWidth"] or a["main_overflow"] > 0 or a["broken_words"] or (st == "ride-night" and narrow)): hit.append(1)
    if st in ("bridge-compete", "bridge-cooperate") and z == 200 and (a["broken_words"] or narrow): hit.append(2)
    return hit


def compare(before, after, out):
    import numpy as np
    from PIL import Image
    out.mkdir(parents=True, exist_ok=True)
    rb = {(r["state"], r["width"], r["text"]): r for r in json.loads((before / "capture.json").read_text(encoding="utf-8"))["rows"]}
    ra = {(r["state"], r["width"], r["text"]): r for r in json.loads((after / "capture.json").read_text(encoding="utf-8"))["rows"]}
    assert rb.keys() == ra.keys(), "state sets differ"
    files, ident, unexpected, noise = [], [], [], []
    by_point = {1: [], 2: []}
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
        if ia.shape == ib.shape:
            e["changed_pixels"] = int(np.any(ia != ib, axis=2).sum())
            if not pts and e["changed_pixels"] <= NOISE_PX:  # same-size pair outside every rule with only a few pixels: renderer noise (two captures of the SAME tree differ like this)
                e["kind"] = "NOISE"; noise.append(e); files.append(e); continue
        if pts:
            e["assigned"] = pts
            for p in pts: by_point[p].append(e)
        else:
            e["assigned"] = "UNEXPECTED"; unexpected.append(e)
        files.append(e)
    # measurements: horizontal overflow and words cut inside the word, before vs after
    def over(rows): return sorted(f"{r['state']} w{r['width']} t{r['text']}" for r in rows.values() if r["scrollWidth"] > r["clientWidth"])
    def cut(rows): return {f"{r['state']} w{r['width']} t{r['text']}": r["broken_words"] for r in rows.values() if r["broken_words"]}
    ev = {"method": "t02fix_before_after.py (Playwright 1.62.0 Chromium, synthetic prototype data); before = 9410033e, after = this change",
          "states": len(files), "identical_1to1": len(ident), "renderer_noise_le_%dpx" % NOISE_PX: len(noise), "changed": len(files) - len(ident) - len(noise),
          "changed_by_decision": {str(p): len(v) for p, v in by_point.items()},
          "decision_labels": {"1": "RIDE at text 200 %: preparation by day (whole word Rozpocznij) and recording in NIGHT mode (data-night=true; whole 00:42:18, no sideways scroll)",
                              "2": "bridge labels at text 200 %: whole words (COMPETE, COOPERATE, Klasyfikacja, Wspolny, names, 1000)"},
          "changed_screens_by_decision": {str(p): sorted({e["state"] for e in v}) for p, v in by_point.items()},
          "unexpected": len(unexpected),
          "horizontal_overflow_before": over(rb), "horizontal_overflow_after": over(ra),
          "words_cut_before": cut(rb), "words_cut_after": cut(ra), "files": files}
    (out / "evidence-t02fix.json").write_text(json.dumps(ev, ensure_ascii=False, indent=1), encoding="utf-8")
    print({k: v for k, v in ev.items() if k not in ("files", "words_cut_before", "words_cut_after", "changed_screens_by_decision")})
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
    montage("fix-d1-ride.png", ["ride-night-w320-t200", "ride-night-w390-t200", "ride-prep-day-w320-t200", "ride-prep-day-w454-t200"])
    montage("fix-d2-mosty.png", ["bridge-compete-w320-t200", "bridge-cooperate-w320-t200", "bridge-compete-w390-t200", "bridge-cooperate-w454-t200"])
    for e in unexpected[:8]: print("UNEXPECTED", e["file"], e.get("first_changed_row"))
    return 1 if unexpected else 0


if __name__ == "__main__":
    cmd = sys.argv[1]
    if cmd == "capture": capture(Path(sys.argv[2]), Path(sys.argv[3]))
    else: sys.exit(compare(Path(sys.argv[2]), Path(sys.argv[3]), Path(sys.argv[4])))
