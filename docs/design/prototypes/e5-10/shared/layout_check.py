"""DS05-T02 layout check (CI): no horizontal scrolling, no pillar word cut inside the word, controls and text inside the
emulated safe area, touch targets >= 48 px.

  python e5-10/shared/layout_check.py [--root DIR] [--out DIR] [--report-only]

States: the 12 prototype entry pages plus Dzisiaj in R1 F / RIDE / aktywności, R1 F Filary and the RIDE night screen (recording, data-night=true; the preparation screen has no night mode) and its end confirmation,
at 320, 360, 390, 454, 768, 1280 px, text 100 % and 200 % (html font-size), plus emulated insets (portrait 47/0/34/0 px,
landscape 568x320 with 0/47/21/47 px) through the --av-safe-* hooks of shared/layout.css.
env() itself cannot be set in a browser: the real notch and gesture bar are NOT MEASURED (L13).
DS05-T02-FIX adds a sweep (SWEEPS): RIDE preparation (day), RIDE recording in night mode (active ride and end confirmation) and both bridges (COMPETE, COOPERATE) at text 200 %, every
2 px from 320 to 454 px: no horizontal scroll, no word cut inside the word (the whole RIDE label "Rozpocznij zapis" included),
touch targets >= 48 px. No device measurement exists (L13).
DS08 focus visibility (FOCUS_STATES, focus_sweep): every Tab stop of the screens with the bottom navigation bar (R1 F Dzisiaj and Filary, RIDE and
activities Dzisiaj, the bridges COMPETE and COOPERATE with their sub-screens) at 320 and 390 px, text 100 % and 200 %: the focused element together
with its ring (outline width + offset) lies inside the viewport and, when it is above the bar, ends above the top edge of the bar (the bar is in flow
and painted over the ring otherwise). A screen without the bar or without stops fails (no vacuous pass).
Synthetic prototype data only. Exit 1 on any violation (unless --report-only).
"""
import sys, json, re, argparse
from functools import partial
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]  # docs/design/prototypes
TODAY = ("Mam już konto", "Przejdź do Dzisiaj")
STATES = {  # name: (url, clicks)
    "intro": ("e5-10/index.html", ()), "r1": ("e5-10/r1/index.html", ()), "r1b": ("e5-10/r1-b/index.html", ()),
    "r1c": ("e5-10/r1-c/index.html?sesja=wazna", ()), "r1d": ("e5-10/r1-d/index.html?sesja=wazna&osoba=wraca", ()),
    "r1e": ("e5-10/r1-e/index.html?sesja=wazna&osoba=wraca", ()),
    "r1f": ("e5-10/r1-f/index.html?sesja=wazna&osoba=wraca", ()),
    "r1f-today": ("e5-10/r1-f/index.html?sesja=wazna&osoba=wraca", TODAY),
    "r1f-filary": ("e5-10/r1-f/index.html?sesja=wazna&osoba=wraca", TODAY + ("Filary",)),
    "ride": ("e5-10/ride-flow/index.html?sesja=wazna&osoba=wraca", ()),
    "ride-today": ("e5-10/ride-flow/index.html?sesja=wazna&osoba=wraca", TODAY),
    # night mode (data-night) exists only on the recording screen, after "Rozpocznij zapis"; the preparation screen is always light
    "ride-night": ("e5-10/ride-flow/index.html?sesja=wazna&osoba=wraca&tryb=noc", TODAY + ("Rozpocznij jazdę", "Rozpocznij zapis")),
    "ride-night-confirm": ("e5-10/ride-flow/index.html?sesja=wazna&osoba=wraca&tryb=noc", TODAY + ("Rozpocznij jazdę", "Rozpocznij zapis", "Zakończ")),
    "activity": ("e5-10/activity-flow/index.html?sesja=wazna&osoba=wraca", ()),
    "activity-today": ("e5-10/activity-flow/index.html?sesja=wazna&osoba=wraca", TODAY),
    "bridge-compete": ("e5-program-bridge/index.html?compete", ()), "bridge-cooperate": ("e5-program-bridge/index.html?cooperate", ()),
    "ops": ("e5-operations/index.html", ()),
}
WIDTHS = [(320, 740), (360, 740), (390, 844), (454, 964), (768, 1024), (1280, 800)]
SWEEP_WIDTHS = range(320, 455, 2)  # every 2 px, 68 widths
SWEEPS = {  # name: (url, clicks); text 200 %, whole words, no horizontal scroll, touch targets >= 48 px
    "ride-prep-day": ("e5-10/ride-flow/index.html?sesja=wazna&osoba=wraca", TODAY + ("Rozpocznij jazdę",)),
    "ride-night": ("e5-10/ride-flow/index.html?sesja=wazna&osoba=wraca&tryb=noc", TODAY + ("Rozpocznij jazdę", "Rozpocznij zapis")),
    "ride-night-confirm": ("e5-10/ride-flow/index.html?sesja=wazna&osoba=wraca&tryb=noc", TODAY + ("Rozpocznij jazdę", "Rozpocznij zapis", "Zakończ")),
    "bridge-compete": ("e5-program-bridge/index.html?compete", ()), "bridge-cooperate": ("e5-program-bridge/index.html?cooperate", ()),
}
FOCUS_STATES = {  # name: (url, clicks); screens with the bottom navigation bar, every Tab stop
    "r1f-today": ("e5-10/r1-f/index.html?sesja=wazna&osoba=wraca", TODAY),
    "r1f-filary": ("e5-10/r1-f/index.html?sesja=wazna&osoba=wraca", TODAY + ("Filary",)),
    "ride-today": ("e5-10/ride-flow/index.html?sesja=wazna&osoba=wraca", TODAY),
    "activity-today": ("e5-10/activity-flow/index.html?sesja=wazna&osoba=wraca", TODAY),
    "bridge-compete": ("e5-program-bridge/index.html?compete", ()),
    "bridge-compete-wynik": ("e5-program-bridge/index.html?compete", ("Mój wynik",)),
    "bridge-compete-zasady": ("e5-program-bridge/index.html?compete", ("Zasady programu · V2",)),
    "bridge-compete-wynik-lista": ("e5-program-bridge/index.html?compete", ("Mój wynik", "Wróć do listy")),
    "bridge-compete-klasyfikacja": ("e5-program-bridge/index.html?compete", ("Mój wynik", "Klasyfikacja OPEN")),
    "bridge-cooperate": ("e5-program-bridge/index.html?cooperate", ()),
    "bridge-cooperate-zasady": ("e5-program-bridge/index.html?cooperate", ("Zasady programu",)),
    "bridge-cooperate-udzial": ("e5-program-bridge/index.html?cooperate", ("Mój udział",)),
    "bridge-cooperate-korekta": ("e5-program-bridge/index.html?cooperate", ("Mój udział", "Próbka · pokaż korektę jazdy")),
}
FOCUS_CONFIGS = [(w, h, z) for w, h in ((320, 740), (390, 844)) for z in (100, 200)]
FOCUS_PROBE = """() => { const e = document.activeElement; if (!e || e === document.body) return null
  const r = e.getBoundingClientRect(), s = getComputedStyle(e), nav = document.querySelector('.dash-nav')
  const reach = s.outlineStyle !== 'none' ? parseFloat(s.outlineWidth) + Math.max(parseFloat(s.outlineOffset) || 0, 0) : 0
  const inNav = !!nav && nav.contains(e), nr = nav ? nav.getBoundingClientRect() : null
  return {key: e.tagName + '|' + (e.innerText || e.id || e.getAttribute('aria-label') || '').trim().slice(0, 28), top: r.top, bottom: r.bottom, reach, inNav,
          above: !!nav && !inNav && !!(nav.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_PRECEDING), navTop: nr && nr.top, H: innerHeight, hasNav: !!nav} }"""
# (label, width, height, (top, right, bottom, left)) - values of the emulated safe area
INSETS = [("portrait", None, None, (47, 0, 34, 0)), ("landscape", 568, 320, (0, 47, 21, 47))]
# KNOWN: found by this check, outside the DS05 scope, listed in the output and in the JSON but not counted.
# (state, config regex, violation regex, reason). A new violation anywhere else still fails the check.
KNOWN = [
    ("intro", r"portrait|landscape", r"bottom inset",
     "e5-10/index.html is a demo phone frame (#phone, scrolling inside #intro), not an app screen; its bottom edge is not the page edge"),
]
CONTROLS = "button, a[href], select, textarea, input:not([type=hidden]), [role=button]"
PROBE = """([ctl, insets]) => {
  const W = document.documentElement.clientWidth, H = document.documentElement.scrollHeight
  const vis = e => { const r = e.getBoundingClientRect(); const c = getComputedStyle(e)
    return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && c.display !== 'none' && c.opacity !== '0' && !e.closest('[hidden]') }
  const label = e => (e.innerText || e.getAttribute('aria-label') || e.value || e.tagName).trim().slice(0, 28)
  const out = {scrollX: document.documentElement.scrollWidth - W, W, H, bad: [], broken: [], small: []}
  const [t, r, b, l] = insets || [0, 0, 0, 0]
  const rects = []
  for (const e of document.querySelectorAll(ctl)) { if (!vis(e)) continue
    let rc = e.getBoundingClientRect()
    if (e.matches('input[type=checkbox],input[type=radio]') && e.labels && e.labels[0]) rc = e.labels[0].getBoundingClientRect()
    rects.push(['control', label(e), rc])
    if (rc.height < 47.99 || rc.width < 47.99) out.small.push(label(e) + ' ' + Math.round(rc.width * 10) / 10 + 'x' + Math.round(rc.height * 10) / 10) }
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n
  while (n = walker.nextNode()) { const p = n.parentElement; if (!p || !n.nodeValue.trim() || p.closest('script,style') || !vis(p)) continue
    const rg = document.createRange(); rg.selectNodeContents(n); const rc = rg.getBoundingClientRect()
    if (rc.width > 0) rects.push(['text', n.nodeValue.trim().slice(0, 28), rc]) }
  if (insets) for (const [k, s, rc] of rects) {
    if (rc.left < l - .5 || rc.right > W - r + .5) out.bad.push(k + ' "' + s + '" x ' + Math.round(rc.left) + '..' + Math.round(rc.right) + ' outside ' + l + '..' + (W - r))
    if (rc.top < t - .5 + window.scrollY) out.bad.push(k + ' "' + s + '" y ' + Math.round(rc.top) + ' above top inset ' + t)
    if (rc.bottom + window.scrollY > H - b + .5 && k === 'control') out.bad.push(k + ' "' + s + '" bottom ' + Math.round(rc.bottom) + ' inside bottom inset ' + b) }
  const pil = [...document.querySelectorAll('.pillars button')]
  for (const btn of pil) for (const nd of btn.childNodes) { if (nd.nodeType !== 3 || !nd.nodeValue.trim()) continue
    const rg = document.createRange(); rg.selectNodeContents(nd)
    if (new Set([...rg.getClientRects()].map(x => Math.round(x.top / 4))).size > 1) out.broken.push(nd.nodeValue.trim()) }
  out.cut = []; const w2 = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let m
  while (m = w2.nextNode()) { const p = m.parentElement; if (!p || p.closest('script,style') || !vis(p)) continue
    const re = /[^\\s\\-\\u2013\\u2014/]{3,}/g; let x
    while (x = re.exec(m.nodeValue)) { const g = document.createRange(); g.setStart(m, x.index); g.setEnd(m, x.index + x[0].length)
      if (new Set([...g.getClientRects()].map(q => Math.round(q.top / 4))).size > 1) out.cut.push(x[0]) } }
  out.night = document.querySelector('.ride-shell[data-night=true]') ? getComputedStyle(document.querySelector('.ride-shell')).backgroundImage.includes('gradient') : null
  const rp = document.querySelector('[data-ride=start]')
  out.startOk = !rp || (rp.scrollWidth <= rp.clientWidth && (() => { const g = document.createRange(); g.selectNodeContents(rp); const q = g.getBoundingClientRect(), b = rp.getBoundingClientRect(); return q.left >= b.left - .5 && q.right <= b.right + .5 })())
  return out }"""


class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


def sweep(b, base):
    """Dense width sweep at text 200 %. Returns rows like the matrix; a violation fails the check."""
    rows = []
    for name, (url, clicks) in SWEEPS.items():
        p = b.new_page(viewport={"width": 320, "height": 844}); p.goto(base + url)
        for c in clicks: p.get_by_role("button", name=c, exact=True).click(timeout=5000)
        p.evaluate("document.documentElement.style.fontSize='200%'"); p.evaluate("document.fonts.ready")
        for w in SWEEP_WIDTHS:
            p.set_viewport_size({"width": w, "height": 844}); p.wait_for_timeout(60)
            r = p.evaluate(PROBE, [CONTROLS, None]); v = []
            if name.startswith("ride-night") and r["night"] is not True: v.append("night mode not active (.ride-shell[data-night=true] with a dark gradient is missing)")
            if r["scrollX"] > 0: v.append(f"horizontal scroll {r['scrollX']}px")
            v += [f"word cut inside the word: {x}" for x in sorted(set(r["cut"]))]
            if not r["startOk"]: v.append("label of the start button not fully visible")
            v += [f"touch target < 48 px: {x}" for x in r["small"]]
            rows.append({"state": name + "-sweep", "config": f"w{w}-t200", "violations": v})
        p.close()
    return rows


def focus_sweep(b, base):
    """DS08: the element in focus, with its ring, is fully visible above the bottom navigation bar at every Tab stop."""
    rows = []
    for name, (url, clicks) in FOCUS_STATES.items():
        for w, h, z in FOCUS_CONFIGS:
            p = b.new_page(viewport={"width": w, "height": h}, reduced_motion="reduce"); p.goto(base + url)
            for c in clicks: p.get_by_role("button", name=c, exact=True).click(timeout=5000)
            if z != 100: p.evaluate("z=>document.documentElement.style.fontSize=z+'%'", z)
            p.evaluate("document.fonts.ready"); p.wait_for_timeout(120)
            p.evaluate("document.activeElement&&document.activeElement.blur();window.scrollTo(0,0)")
            v, seen = [], []
            for _ in range(80):
                p.keyboard.press("Tab"); p.wait_for_timeout(40)
                f = p.evaluate(FOCUS_PROBE)
                if not f or f["key"] in seen: break
                seen.append(f["key"])
                if not f["hasNav"]: v.append("screen has no bottom navigation bar"); break
                lab = f["key"]
                if f["top"] - f["reach"] < -.5 or f["bottom"] + f["reach"] > f["H"] + .5:
                    v.append(f"focus not fully inside the viewport: {lab} {round(f['top'])}..{round(f['bottom'])} ring {f['reach']:g} px, viewport {f['H']}")
                if f["above"] and f["bottom"] + f["reach"] > f["navTop"] + .5:
                    v.append(f"focus ring covered by the navigation bar: {lab} bottom {round(f['bottom'], 1)} + ring {f['reach']:g} px > bar top {round(f['navTop'], 1)}")
            if not seen and not v: v.append("no Tab stop reached")
            p.close()
            rows.append({"state": "focus-" + name, "config": f"w{w}-t{z}", "stops": len(seen), "violations": v})
    return rows


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=str(ROOT)); ap.add_argument("--out"); ap.add_argument("--report-only", action="store_true")
    a = ap.parse_args()
    srv = ThreadingHTTPServer(("127.0.0.1", 0), partial(Q, directory=a.root)); Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_port}/"
    configs = [(f"w{w}-t{z}", w, h, z, None, None) for w, h in WIDTHS for z in (100, 200)]
    configs += [(f"{name}-{w or 390}-t{z}", w or 390, h or 844, z, ins, name) for name, w, h, ins in INSETS for z in (100, 200)]
    rows, fails = [], []
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=["--no-sandbox"])
        for name, (url, clicks) in STATES.items():
            for cfg, w, h, z, ins, _ in configs:
                p = b.new_page(viewport={"width": w, "height": h}); p.goto(base + url)
                for c in clicks: p.get_by_role("button", name=c, exact=True).click(timeout=5000)
                if z != 100: p.evaluate("z=>document.documentElement.style.fontSize=z+'%'", z)
                if ins: p.add_style_tag(content=":root{--av-safe-top:%dpx;--av-safe-right:%dpx;--av-safe-bottom:%dpx;--av-safe-left:%dpx}" % ins)
                p.evaluate("document.fonts.ready"); p.wait_for_timeout(120)
                r = p.evaluate(PROBE, [CONTROLS, ins]); p.close()
                v = []
                if name.startswith("ride-night") and r["night"] is not True: v.append("night mode not active (.ride-shell[data-night=true] with a dark gradient is missing)")
                if r["scrollX"] > 0: v.append(f"horizontal scroll {r['scrollX']}px")
                v += [f"word cut inside tile: {x}" for x in r["broken"]]
                v += [f"outside safe area: {x}" for x in r["bad"][:5]]
                v += [f"touch target < 48 px: {x}" for x in r["small"]]
                if name in ("bridge-compete", "bridge-cooperate", "ride-night", "ride-night-confirm"): v += [f"word cut inside the word: {x}" for x in sorted(set(r["cut"]))]
                known = [x for x in v if any(name == k[0] and re.search(k[1], cfg) and re.search(k[2], x) for k in KNOWN)]
                v = [x for x in v if x not in known]
                rows.append({"state": name, "config": cfg, "violations": v, **({"known": known} if known else {})})
                if v: fails.append((name, cfg, v))
        rows += sweep(b, base); fails += [(r["state"], r["config"], r["violations"]) for r in rows[-len(SWEEPS) * len(SWEEP_WIDTHS):] if r["violations"]]
        fr = focus_sweep(b, base); rows += fr; fails += [(r["state"], r["config"], r["violations"]) for r in fr if r["violations"]]
        b.close()
    if a.out:
        Path(a.out).mkdir(parents=True, exist_ok=True)
        (Path(a.out) / "layout-check.json").write_text(json.dumps({"states": len(rows), "failing": len(fails), "rows": rows}, ensure_ascii=False, indent=1), encoding="utf-8")
    for name, cfg, v in fails: print(name, cfg, *v, sep="\n   ")
    nk = sum(len(r.get("known", [])) for r in rows)
    print(f"layout_check: {len(rows)} states, {len(fails)} failing; KNOWN (outside scope, not counted): {nk} finding(s) in {sorted({r['state'] for r in rows if r.get('known')}) or 'none'}")
    sys.exit(0 if (a.report_only or not fails) else 1)


if __name__ == "__main__":
    main()
