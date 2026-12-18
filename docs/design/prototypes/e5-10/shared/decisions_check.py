"""DS03 · decisions DS03-D02, D03, D05, D07, D08, D10 hold on the prototypes (Chromium).

D02 touch targets >= 48 px (OPERATIONS and bridge too), also at 320 px and 200 % text.
D03 button radius: 48 px personal, 16 px RIDE and OPERATIONS. The 16 px is the base text size (1rem): 16 px at 100 % text, 32 px at 200 % (accessible scaling, no CSS change).
OPS 320 px at 200 % text: no horizontal overflow (scrollWidth <= clientWidth) on every OPERATIONS screen.
D05 checkbox 1.4 rem, one accent colour, label click toggles the box.
D07 invalid field: 2 px edge without moving the field (1 px border + 1 px inset ring), focus ring still outside the edge.
D08 three card patterns (P08 variant A): tile = interactive element (Today .tile and R1 .list button: 18 px, edge-light, shadow e2), card = content (intro .card: 18 px, edge-light, card shadow),
    panel = RIDE speed (26 px, 2 px edge, day and night as before); OPERATIONS card keeps its own profile colours.
D10 focus ring offset 2 px outside navigation, night colour kept, ring not clipped by an overflow ancestor.
Run from docs/design/prototypes: python e5-10/shared/decisions_check.py (CHROMIUM may point to the browser)."""
import os
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[2]
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args): pass
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=root))
Thread(target=server.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{server.server_port}/"

def click(page, *names):
    for name in names: page.get_by_role("button", name=name, exact=True).click()

def ride(page, night=False, *more):
    page.goto(BASE + "e5-10/ride-flow/index.html?sesja=wazna&osoba=wraca" + ("&tryb=noc" if night else ""))
    click(page, "Mam już konto", "Przejdź do Dzisiaj", "Rozpocznij jazdę", "Rozpocznij zapis", *more)

def bridge_join(page):
    page.goto(BASE + "e5-program-bridge/index.html")
    click(page, "Organizator", "Sprawdź publikację", "Potwierdź publikację w próbce", "Zawodnik · COMPETE")
    click(page, "Zobacz zasady programu", "Przejdź do zapisu")

def conditions(page):
    page.goto(BASE + "e5-10/r1-d/index.html?sesja=wazna")
    click(page, "Mam już konto", "Przejdź do warunków")

def activity_form(page):
    page.goto(BASE + "e5-10/activity-flow/index.html?sesja=wazna&osoba=wraca")
    click(page, "Mam już konto", "Przejdź do Dzisiaj")
    page.get_by_role("button", name="Aktywności", exact=True).click()
    click(page, "Dodaj aktywność", "Importuj plik FIT lub GPX")

def registration(page):
    page.goto(BASE + "e5-10/r1-b/index.html")
    click(page, "Utwórz konto")

SCREENS = {  # name -> (setup, profile)
    "ops": (lambda p: p.goto(BASE + "e5-operations/index.html"), "ops"),
    "bridge-organizer": (lambda p: p.goto(BASE + "e5-program-bridge/index.html"), "ops"),
    "bridge-compete": (lambda p: p.goto(BASE + "e5-program-bridge/index.html?compete"), "ops"),
    "bridge-join": (bridge_join, "ops"),
    "r1": (lambda p: p.goto(BASE + "e5-10/r1/index.html"), "app"),
    "registration": (registration, "app"),
    "conditions": (conditions, "app"),
    "ride": (lambda p: ride(p), "app"),
    "ride-night": (lambda p: ride(p, True), "app"),
    "intro": (lambda p: p.goto(BASE + "e5-10/index.html"), "intro"),
}
INTERACTIVE = "button, select, summary, input:not([type=checkbox]), label:has(input[type=checkbox])"
JS_TARGETS = """(sel) => [...document.querySelectorAll(sel)].filter(e => {
  const r = e.getBoundingClientRect(); const cs = getComputedStyle(e);
  return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && !e.closest('.dash-nav, nav, #bodyArea, #foot, #status, aside, [hidden]');
}).map(e => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e);
  return {tag: e.tagName.toLowerCase(), text: (e.innerText || e.id || e.className || '').slice(0, 30), h: r.height, radius: cs.borderTopLeftRadius,
          cls: e.className, inRide: !!e.closest('.ride-actions')} })"""
JS_FOCUS = """() => { const e = document.activeElement; if (!e || e === document.body) return null; const cs = getComputedStyle(e);
  if (!e.matches(':focus-visible') || e.closest('.dash-nav, nav, aside, #bodyArea')) return {skip: true};
  const r = e.getBoundingClientRect(); const ring = parseFloat(cs.outlineOffset) + parseFloat(cs.outlineWidth);
  const box = {l: r.left - ring, t: r.top - ring, r: r.right + ring, b: r.bottom + ring};
  let clipped = null;
  for (let p = e.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
    const o = getComputedStyle(p); if (o.overflowX === 'visible' && o.overflowY === 'visible') continue;
    const pr = p.getBoundingClientRect();
    if (box.l < pr.left - .5 || box.r > pr.right + .5 || (o.overflowY !== 'visible' && o.overflowY !== 'auto' && (box.t < pr.top - .5 || box.b > pr.bottom + .5))) { clipped = p.className || p.tagName; break }
  }
  return {offset: cs.outlineOffset, style: cs.outlineStyle, width: cs.outlineWidth, color: cs.outlineColor, tag: e.tagName.toLowerCase(), text: (e.innerText || e.id || '').slice(0, 30), clipped} }"""

failures = []
def check(cond, msg):
    if not cond: failures.append(msg)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"), args=["--no-sandbox"])
    for view, (width, height, zoom) in {"320": (320, 740, 100), "200%": (390, 844, 200), "1280": (1280, 800, 100)}.items():
        for name, (setup, profile) in SCREENS.items():
            if view == "1280" and profile == "app": continue
            ctx = browser.new_context(viewport={"width": width, "height": height}, reduced_motion="reduce")
            page = ctx.new_page(); setup(page); page.evaluate("document.fonts.ready")
            if zoom != 100: page.evaluate("z => document.documentElement.style.fontSize = z + '%'", zoom)
            if name == "intro":  # first-run intro: only the product part (#intro), not the tester panel
                targets = page.evaluate(JS_TARGETS.replace("document.querySelectorAll(sel)", "document.querySelectorAll('#intro button, #intro label')"), INTERACTIVE)
            else:
                targets = page.evaluate(JS_TARGETS, INTERACTIVE)
            check(targets, f"{name} {view}: no interactive elements found")
            for t in targets:
                where = f"{name} {view} {t['tag']} '{t['text']}'"
                if t["cls"] != "cards" and not (name == "intro" and t["h"] < 48):
                    check(t["h"] >= 47.9, f"D02 {where}: height {t['h']:.1f} < 48")
                if view == "320" and profile == "ops" and t["tag"] == "button":
                    check(t["radius"] in ("16px", "48px"), f"D03 {where}: radius {t['radius']}")
            ctx.close()

    # D03 radii: RIDE actions 16 px, OPERATIONS 16 px, personal primary 48 px, intro primary 48 px, athlete bridge 48 px
    def radii(page, selector):
        return page.evaluate("s => [...document.querySelectorAll(s)].filter(e => e.getBoundingClientRect().width && !e.closest('.dash-nav')).map(e => getComputedStyle(e).borderTopLeftRadius)", selector)
    page = browser.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
    ride(page); check(set(radii(page, ".ride-actions button")) == {"16px"}, f"D03 RIDE actions: {radii(page, '.ride-actions button')}")
    page.goto(BASE + "e5-operations/index.html"); check(set(radii(page, "button")) == {"16px"}, f"D03 OPERATIONS: {radii(page, 'button')}")
    bridge_join(page); check(set(radii(page, ".athlete button")) == {"48px"}, f"D03 bridge athlete: {radii(page, '.athlete button')}")
    page.goto(BASE + "e5-10/r1/index.html"); check(set(radii(page, ".primary, .secondary")) == {"48px"}, f"D03 R1: {radii(page, '.primary, .secondary')}")
    page.goto(BASE + "e5-10/index.html"); check(set(radii(page, "#intro .primary")) == {"48px"}, f"D03 intro: {radii(page, '#intro .primary')}")
    page.close()

    # D03 scaling: 16 px is 1rem, so RIDE and OPERATIONS radii follow the text size (16 px at 100 %, 32 px at 200 %)
    def scaled(page, zoom):
        page.evaluate("z => document.documentElement.style.fontSize = z + '%'", zoom)
    page = browser.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
    for label, goto, selector in (("RIDE actions", lambda: ride(page), ".ride-actions button"), ("OPERATIONS", lambda: page.goto(BASE + "e5-operations/index.html"), "button")):
        goto()
        for zoom, expected in ((100, "16px"), (200, "32px")):
            scaled(page, zoom); got = radii(page, selector)
            check(got and set(got) == {expected}, f"D03 {label} at {zoom} % text: radius {sorted(set(got))}, expected {expected}")
    page.close()

    # OPS at 320 px and 200 % text: every screen fits the width (no horizontal scrolling)
    OPS_SCREENS = {
        "list": lambda p: p.goto(BASE + "e5-operations/index.html"),
        "draft": lambda p: (p.goto(BASE + "e5-operations/index.html"), click(p, "Otwórz wersję roboczą")),
        "review": lambda p: (p.goto(BASE + "e5-operations/index.html"), click(p, "Otwórz wersję roboczą", "Sprawdź publikację")),
        "published": lambda p: (p.goto(BASE + "e5-operations/index.html"), click(p, "Otwórz wersję roboczą", "Sprawdź publikację", "Potwierdź w symulacji")),
        "conflict": lambda p: (p.goto(BASE + "e5-operations/index.html?przyklad=konflikt"), click(p, "Otwórz wersję roboczą", "Sprawdź publikację", "Potwierdź w symulacji")),
        "denied": lambda p: (p.goto(BASE + "e5-operations/index.html?przyklad=utrata"), click(p, "Otwórz wersję roboczą", "Sprawdź publikację", "Potwierdź w symulacji")),
        "empty-org": lambda p: (p.goto(BASE + "e5-operations/index.html"), p.get_by_label("Organizacja").select_option("empty-org")),
    }
    for name, setup in OPS_SCREENS.items():
        ctx = browser.new_context(viewport={"width": 320, "height": 740}, reduced_motion="reduce")
        page = ctx.new_page(); setup(page); page.evaluate("document.fonts.ready"); scaled(page, 200)
        widths = page.evaluate("() => [document.documentElement, document.body].map(e => [e.scrollWidth, e.clientWidth])")
        check(page.locator("h1").count() == 1, f"OPS 320 px 200 % {name}: screen not reached")
        for scroll, client in widths: check(scroll <= client, f"OPS 320 px 200 % {name}: scrollWidth {scroll} > clientWidth {client}")
        ctx.close()

    # D05 checkbox: 1.4 rem, shared accent, clickable label
    accent = None
    for name, setup, box in (("conditions", conditions, "#accept-conditions"), ("bridge", bridge_join, "#join-check"), ("activity", activity_form, "#file-rights")):
        page = browser.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
        try: setup(page)
        except Exception as error: failures.append(f"D05 {name}: cannot reach the form ({str(error).splitlines()[0]})"); page.close(); continue
        el = page.locator(box)
        if not el.count(): failures.append(f"D05 {name}: checkbox {box} not found"); page.close(); continue
        info = el.evaluate("e => { const cs = getComputedStyle(e), l = e.closest('label'); return {w: e.getBoundingClientRect().width, h: e.getBoundingClientRect().height, accent: cs.accentColor, cursor: l && getComputedStyle(l).cursor} }")
        check(abs(info["w"] - 22.4) < .05 and abs(info["h"] - 22.4) < .05, f"D05 {name}: size {info['w']}x{info['h']}")
        accent = accent or info["accent"]; check(info["accent"] == accent, f"D05 {name}: accent {info['accent']} != {accent}")
        check(info["cursor"] == "pointer", f"D05 {name}: label cursor {info['cursor']}")
        before = el.is_checked(); page.locator("label:has(" + box + ")").click(position={"x": 120, "y": 12}); check(el.is_checked() != before, f"D05 {name}: label click did not toggle")
        page.close()
    page = browser.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce"); page.goto(BASE + "e5-10/index.html")
    info = page.evaluate("() => [...document.querySelectorAll('input[type=checkbox]')].map(e => [e.getBoundingClientRect().width, getComputedStyle(e).accentColor])")
    check(info and all(abs(w - 22.4) < .05 and a == accent for w, a in info), f"D05 intro/tester checkboxes: {info} accent {accent}")
    page.close()

    # D07 invalid field: 1 px border + 1 px inset ring, the field does not move or resize
    page = browser.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce"); registration(page)
    field = page.locator("input").first; box0 = field.bounding_box()
    click(page, "Sprawdź rejestrację")
    check(field.get_attribute("aria-invalid") == "true", "D07: submit did not mark the first field invalid")
    box1 = field.bounding_box(); cs = field.evaluate("e => { const s = getComputedStyle(e); return {w: s.borderTopWidth, shadow: s.boxShadow, color: s.borderTopColor, x: s.paddingLeft} }")
    check(box0["x"] == box1["x"] and box0["y"] == box1["y"] and box0["width"] == box1["width"] and box0["height"] == box1["height"], f"D07: field moved or resized {box0} -> {box1}")
    check(cs["w"] == "1px" and "inset" in cs["shadow"] and "0px 0px 0px 1px" in cs["shadow"], f"D07: edge {cs}")
    field.focus(); page.keyboard.press("Shift+Tab"); page.keyboard.press("Tab")
    ring = field.evaluate("e => { const s = getComputedStyle(e); return [s.outlineStyle, s.outlineWidth, s.outlineOffset] }")
    check(ring == ["solid", "3px", "2px"], f"D07: focus ring on an invalid field {ring}")
    page.close()

    # D08 card patterns (P08 variant A): tile (interactive), card (content), panel (RIDE speed); OPERATIONS keeps its profile
    def resolved(page, prop, value):
        return page.evaluate("([p, v]) => { const e = document.createElement('div'); e.style.setProperty(p, v); document.body.appendChild(e); const r = getComputedStyle(e)[p === 'border-radius' ? 'borderTopLeftRadius' : p === 'box-shadow' ? 'boxShadow' : p === 'background' ? 'backgroundImage' : 'borderTopColor']; e.remove(); return r }", [prop, value])
    FIELDS = "e => { const s = getComputedStyle(e); return {w: s.borderTopWidth, st: s.borderTopStyle, c: s.borderTopColor, r: s.borderTopLeftRadius, sh: s.boxShadow, bg: s.backgroundImage, bgc: s.backgroundColor} }"
    def visible(page, selector):
        return page.locator(selector + ":visible").first
    seen = {}
    def card_checks(label, page, selector, radius, edge, shadow, face):
        el = visible(page, selector)
        if not el.count(): failures.append(f"D08 {label}: {selector} not found"); return None
        g = el.evaluate(FIELDS)
        check(g["w"] == "1px" and g["st"] == "solid" and g["c"] == resolved(page, "border-color", edge), f"D08 {label}: edge {g['w']} {g['st']} {g['c']}")
        check(g["r"] == radius, f"D08 {label}: radius {g['r']} != {radius}")
        check(g["sh"] == resolved(page, "box-shadow", shadow), f"D08 {label}: shadow {g['sh']}")
        if face: check(g["bg"] == resolved(page, "background", face), f"D08 {label}: face {g['bg']}")
        seen[label] = (g["r"], g["sh"]); return g
    TILE = "var(--av-shadow-e2)"; CARD = "var(--av-card-shadow)"; EDGE = "var(--av-edge-light)"; FACE = "var(--av-card-face)"
    for width in (320, 390):
        page = browser.new_page(viewport={"width": width, "height": 844}, reduced_motion="reduce")
        page.goto(BASE + "e5-10/r1/index.html"); click(page, "Poznaj 4VELO"); page.evaluate("document.fonts.ready")
        card_checks(f"R1 list tile {width}", page, ".list button", "18px", EDGE, TILE, FACE)
        page.goto(BASE + "e5-10/ride-flow/index.html?sesja=wazna&osoba=wraca"); click(page, "Mam już konto", "Przejdź do Dzisiaj")
        card_checks(f"Today tile {width}", page, ".tile", "18px", EDGE, TILE, FACE)
        page.goto(BASE + "e5-10/index.html"); click(page, "Poznaj 4VELO", "Dalej"); page.evaluate("document.fonts.ready")
        card_checks(f"intro card {width}", page, "#intro .card", "18px", EDGE, CARD, FACE)
        page.close()
    check(seen["R1 list tile 390"] == seen["Today tile 390"], f"D08: the two tiles differ {seen['R1 list tile 390']} vs {seen['Today tile 390']}")
    check(seen["intro card 390"][0] == seen["Today tile 390"][0] and seen["intro card 390"][1] != seen["Today tile 390"][1], "D08: card has the tile radius but its own (content) shadow")
    # OPERATIONS card keeps its profile: own edge colour, own shadow, flat ivory face
    page = browser.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
    page.goto(BASE + "e5-operations/index.html"); click(page, "Otwórz wersję roboczą")
    ops = card_checks("OPERATIONS card", page, ".card", "18px", "var(--av-line-ops)", "var(--av-ops-card-shadow)", None)
    if ops: check(ops["bgc"] == resolved(page, "border-color", "var(--av-ivory-fffcf6)") and ops["c"] != resolved(page, "border-color", EDGE), f"D08 OPERATIONS card lost its profile: {ops}")
    page.close()
    # RIDE speed panel unchanged, day and night
    PANEL = {"day": ("linear-gradient(var(--av-ivory-fffbf6),var(--av-sand-efe2cf))", "var(--av-edge-light)", "0 3px 4px var(--av-shade-50391b65)"),
             "night": ("var(--av-graphite-272e33)", "var(--av-graphite-4b514e)", "0 3px 4px var(--av-shade-0008)")}
    for mode, (face, edge, shadow) in PANEL.items():
        page = browser.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce"); ride(page, mode == "night")
        g = visible(page, ".ride-speed").evaluate("e => { const s = getComputedStyle(e); return {w: s.borderTopWidth, st: s.borderTopStyle, c: s.borderTopColor, r: s.borderTopLeftRadius, sh: s.boxShadow, bg: s.backgroundImage, bgc: s.backgroundColor} }")
        check(g["w"] == "2px" and g["st"] == "solid" and g["c"] == resolved(page, "border-color", edge), f"D08 RIDE panel {mode}: edge {g['w']} {g['c']}")
        check(g["r"] == "26px", f"D08 RIDE panel {mode}: radius {g['r']}")
        check(g["sh"] == resolved(page, "box-shadow", shadow), f"D08 RIDE panel {mode}: shadow {g['sh']}")
        check((g["bg"] == resolved(page, "background", face)) if mode == "day" else (g["bgc"] == resolved(page, "border-color", face)), f"D08 RIDE panel {mode}: face {g['bg']} {g['bgc']}")
        seen[f"RIDE panel {mode}"] = (g["r"], g["sh"]); page.close()
    check({r for r, _ in seen.values()} == {"18px", "26px"}, f"D08: radii {sorted({r for r, _ in seen.values()})}, expected only 18 px (tile, card) and 26 px (panel)")

    # D10 focus ring: offset 2 px, night colour, not clipped
    NIGHT = "rgb(142, 197, 236)"
    exceptions = {}
    for name, (setup, profile) in SCREENS.items():
        for width in (320, 390):
            ctx = browser.new_context(viewport={"width": width, "height": 844}, reduced_motion="reduce")
            page = ctx.new_page(); setup(page); page.evaluate("document.fonts.ready")
            if name == "intro": page.locator("#intro button").first.focus(); page.keyboard.press("Shift+Tab"); page.keyboard.press("Tab")
            seen = 0
            for _ in range(14):
                page.keyboard.press("Tab")
                f = page.evaluate(JS_FOCUS)
                if not f or f.get("skip"): continue
                seen += 1
                where = f"{name} {width} {f['tag']} '{f['text']}'"
                check(f["style"] != "none" and f["offset"] == "2px", f"D10 {where}: outline {f['style']} offset {f['offset']}")
                if name == "ride-night": check(f["color"] == NIGHT, f"D10 {where}: night ring colour {f['color']}")
                if f["clipped"]: exceptions.setdefault(f["clipped"], set()).add(f"{name} {f['tag']} '{f['text']}'")
            check(seen, f"D10 {name} {width}: no focusable element reached")
            ctx.close()
    for clipper, who in exceptions.items():
        failures.append(f"D10 focus ring clipped by .{clipper}: {sorted(who)[:3]}")
    browser.close()

if failures:
    print("FAIL")
    for f in sorted(set(failures)): print("  ", f)
    raise SystemExit(1)
print("PASS D02 touch 48 px (320 px, 200 %, 1280 px), D03 radii (16 px at 100 %, 32 px at 200 %), OPS 320 px at 200 % without overflow, D05 checkbox, D07 invalid edge, D08 card patterns, D10 focus ring")
