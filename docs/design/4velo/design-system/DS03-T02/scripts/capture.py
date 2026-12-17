"""DS03-T02 · before/after harness.

  capture.py discover ROOT paths.json     crawl screens/states on ROOT, store the action paths
  capture.py shoot ROOT paths.json OUT    replay the paths on ROOT: screenshots (all configs),
                                          computed styles (every element), element states
  capture.py compare A B                  pixel + computed-style comparison of two OUT dirs

ROOT is a checkout containing docs/design/prototypes. Chromium (Playwright 1.62) only.
"""
import sys, os, json, hashlib
from functools import partial
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright

ENTRIES = {
 "intro-welcome": ("e5-10/index.html", []),
 "intro-known": ("e5-10/index.html", [("select", "#scenario", "known")]),
 "intro-resume": ("e5-10/index.html", [("select", "#scenario", "resume")]),
 "intro-pending": ("e5-10/index.html", [("select", "#scenario", "pending")]),
 "intro-revision": ("e5-10/index.html", [("select", "#scenario", "revision")]),
 "r1": ("e5-10/r1/index.html", []),
 "r1b": ("e5-10/r1-b/index.html", []),
 "r1c": ("e5-10/r1-c/index.html?sesja=wazna", []),
 "r1c-new": ("e5-10/r1-c/index.html", []),
 "r1d": ("e5-10/r1-d/index.html?sesja=wazna&osoba=wraca", []),
 "r1d-new": ("e5-10/r1-d/index.html", []),
 "r1e": ("e5-10/r1-e/index.html?sesja=wazna&osoba=wraca", []),
 "r1f": ("e5-10/r1-f/index.html?sesja=wazna&osoba=wraca", []),
 "r1f-new": ("e5-10/r1-f/index.html", []),
 "ride": ("e5-10/ride-flow/index.html?sesja=wazna&osoba=wraca", []),
 "ride-night": ("e5-10/ride-flow/index.html?sesja=wazna&osoba=wraca&tryb=noc", []),
 "activity": ("e5-10/activity-flow/index.html?sesja=wazna&osoba=wraca", []),
 "bridge": ("e5-program-bridge/index.html", []),
 "bridge-compete": ("e5-program-bridge/index.html?compete", []),
 "bridge-cooperate": ("e5-program-bridge/index.html?cooperate", []),
 "ops": ("e5-operations/index.html", []),
}
CONFIGS = [  # name, width, height, text-zoom %, device scale
 ("w320", 320, 740, 100, 1), ("w390", 390, 844, 100, 1), ("w454", 454, 964, 100, 1),
 ("w844", 844, 390, 100, 1), ("w1280", 1280, 800, 100, 1),
 ("t200-390", 390, 844, 200, 1), ("t200-320", 320, 740, 200, 1),
 ("zoom200", 195, 422, 100, 2),
]
PROPS = """color backgroundColor backgroundImage borderTopWidth borderRightWidth borderBottomWidth borderLeftWidth
borderTopStyle borderRightStyle borderBottomStyle borderLeftStyle borderTopColor borderRightColor borderBottomColor borderLeftColor
borderTopLeftRadius borderTopRightRadius borderBottomRightRadius borderBottomLeftRadius boxShadow fontFamily fontSize fontWeight
lineHeight letterSpacing textDecorationLine textTransform textAlign paddingTop paddingRight paddingBottom paddingLeft
marginTop marginRight marginBottom marginLeft minHeight width height opacity cursor accentColor filter transform display position
gap outlineStyle outlineWidth outlineColor outlineOffset appearance overflow""".split()
FILL = """() => { for (const e of document.querySelectorAll('input,select')) {
  if (e.type==='checkbox'||e.type==='radio') { e.checked = true; e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true})) }
  else if (e.tagName==='SELECT') { e.selectedIndex = e.options.length-1; e.dispatchEvent(new Event('change',{bubbles:true})) }
  else if (!e.value) { const t=(e.type+' '+(e.autocomplete||'')+' '+e.id);
    e.value = /email/.test(t)?'test@example.org':/password|haslo|pass/.test(t)?'Test-tylko-123':'testowy';
    e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true})) } } }"""
DETAILS = "() => document.querySelectorAll('details').forEach(d => d.open = true)"
CSSJS = """(props) => { const out=[]; const els=[...document.querySelectorAll('body *')];
  els.forEach((e,i)=>{ const r=e.getBoundingClientRect(); if(!r.width&&!r.height) return;
    const cs=getComputedStyle(e); const o={i,t:e.tagName.toLowerCase(),c:e.getAttribute('class')||'',id:e.id||''};
    for(const p of props) o[p]=cs[p];
    if(['BUTTON','A','SUMMARY','INPUT','SELECT'].includes(e.tagName)){ for(const ps of ['::before','::after']){ const c=getComputedStyle(e,ps);
      o[ps]=[c.content,c.width,c.height,c.right,c.left,c.top,c.borderTopWidth,c.borderRightWidth,c.transform,c.borderTopColor].join('|') } }
    out.push(o) }); return out }"""
SIG = """() => document.body.innerText + '|' + [...document.querySelectorAll('button,input,select,details')].map(e=>
  e.tagName+(e.disabled?'D':'')+(e.open?'O':'')+(e.getAttribute('aria-pressed')||'')+(e.getAttribute('aria-invalid')||'')+(e.hidden?'H':'')+(e.checked?'C':'')+(e.value||'')).join(',')"""
VISBTN = "button:visible:not([disabled])"

class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

def serve(root):
    srv = ThreadingHTTPServer(("127.0.0.1", 0), partial(Q, directory=str(Path(root) / "docs/design/prototypes")))
    Thread(target=srv.serve_forever, daemon=True).start()
    return f"http://127.0.0.1:{srv.server_port}/"

def settle(p):
    p.evaluate("document.fonts.ready"); p.wait_for_timeout(120)

def apply(p, act):
    k = act[0]
    if k == "l":
        p.get_by_role("button", name=act[1], exact=True).click(timeout=4000)
    elif k == "b":
        p.locator(VISBTN).nth(act[1]).click(timeout=4000)
    elif k == "fill": p.evaluate(FILL)
    elif k == "details": p.evaluate(DETAILS)
    elif k == "select": p.select_option(act[1], act[2])
    settle(p)

def open_entry(b, base, entry, w=390, h=844, scale=1):
    url, pre = ENTRIES[entry]
    ctx = b.new_context(viewport={"width": w, "height": h}, reduced_motion="reduce", device_scale_factor=scale)
    p = ctx.new_page(); p.goto(base + url); settle(p)
    for a in pre: apply(p, a)
    return ctx, p

def replay(p, acts):
    for a in acts: apply(p, a)

RIDE = ["Mam już konto", "Przejdź do Dzisiaj", "Rozpocznij jazdę"]
EXTRA = {
 "ride": [RIDE, RIDE + ["Rozpocznij zapis"], RIDE + ["Rozpocznij zapis", "Pauza"], RIDE + ["Rozpocznij zapis", "Pauza", "Wznów"],
          RIDE + ["Rozpocznij zapis", "Zakończ"], RIDE + ["Rozpocznij zapis", "Zakończ", "Potwierdź zakończenie"]],
 "ride-night": [RIDE + ["Rozpocznij zapis"], RIDE + ["Rozpocznij zapis", "Pauza"], RIDE + ["Rozpocznij zapis", "Zakończ"],
                RIDE + ["Rozpocznij zapis", "Zakończ", "Potwierdź zakończenie"]],
 "bridge": [["Organizator", "Sprawdź publikację", "Potwierdź publikację w próbce", "Zawodnik · COMPETE", "Zobacz zasady programu", "Przejdź do zapisu"]],
 "r1d": [["Mam już konto", "Przejdź do warunków"]],
}

def discover(root, out, only=None):
    base = serve(root); res = {}
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=["--no-sandbox"])
        for entry in ENTRIES:
            if only and entry not in only: continue
            seen = {}; queue = [[]]; paths = []
            while queue and len(paths) < 26:
                acts = queue.pop(0)
                ctx, p = open_entry(b, base, entry)
                try: replay(p, acts); sig = hashlib.md5(p.evaluate(SIG).encode()).hexdigest()
                except Exception as e:
                    ctx.close(); continue
                if sig in seen: ctx.close(); continue
                seen[sig] = 1; paths.append(acts)
                if len(acts) < 6:
                    n = p.locator(VISBTN).count()
                    nxt = [("b", i) for i in range(n)] + [("fill",), ("details",)]
                    if p.locator("select").count() and not entry.startswith("intro"): nxt.append(("select", "select", "__last__"))
                    queue += [acts + [a] for a in nxt if a[0] != "select"]
                ctx.close()
            for lab in EXTRA.get(entry, []):
                for cut in ([None] if entry != 'bridge' and entry != 'r1d' else [None]):
                    paths.append([('l', x) for x in lab]); paths.append([('l', x) for x in lab] + [('fill',)]); paths.append([('l', x) for x in lab] + [('details',), ('fill',)])
            res[entry] = paths; print(entry, len(paths), flush=True)
        b.close()
    Path(out).write_text(json.dumps(res))

def shoot(root, pj, out, only=None):
    base = serve(root); out = Path(out); out.mkdir(parents=True, exist_ok=True)
    paths = json.loads(Path(pj).read_text()); styles = {}; n = 0
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=["--no-sandbox"])
        for entry, plist in paths.items():
            if only and entry not in only: continue
            for k, acts in enumerate(plist):
                acts = [tuple(a) for a in acts]
                for name, w, h, zoom, scale in CONFIGS:
                    if name in ("w844", "w1280", "t200-320", "zoom200") and len(acts) > 3 and k % 3: continue
                    ctx, p = open_entry(b, base, entry, w, h, scale)
                    try:
                        replay(p, acts)
                        if zoom != 100: p.evaluate("z=>document.documentElement.style.fontSize=z+'%'", zoom)
                        settle(p)
                        p.screenshot(path=str(out / f"{entry}-{k:02d}-{name}.png"), full_page=True, animations="disabled", caret="hide")
                        if name == "w390":
                            styles[f"{entry}-{k:02d}"] = p.evaluate(CSSJS, PROPS)
                            states(p, out, f"{entry}-{k:02d}")
                        n += 1
                    except Exception as e:
                        print("ERR", entry, k, name, str(e).splitlines()[0], flush=True)
                    ctx.close()
            print(entry, len(plist), flush=True)
        b.close()
    (out / ("styles-%s.json" % ("-".join(only) if only else "all"))).write_text(json.dumps(styles, sort_keys=True))
    print("screenshots", n)

def states(p, out, tag):
    """hover / pressed / keyboard focus for the first few controls."""
    ctrl = p.locator("button:visible, input:visible, select:visible, summary:visible")
    cnt = min(ctrl.count(), 8)
    for i in range(cnt):
        el = ctrl.nth(i)
        try:
            box = el.bounding_box()
            if not box or box["width"] < 4: continue
            clip = {"x": max(box["x"] - 6, 0), "y": max(box["y"] - 6, 0), "width": box["width"] + 12, "height": box["height"] + 12}
            if clip["y"] + clip["height"] > 3000: continue
            el.scroll_into_view_if_needed(); box = el.bounding_box()
            clip = {"x": max(box["x"] - 6, 0), "y": max(box["y"] - 6, 0), "width": box["width"] + 12, "height": box["height"] + 12}
            p.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
            p.screenshot(path=str(out / f"{tag}-el{i}-hover.png"), clip=clip, animations="disabled")
            p.mouse.down(); p.screenshot(path=str(out / f"{tag}-el{i}-active.png"), clip=clip, animations="disabled"); p.mouse.up()
            p.mouse.move(0, 0)
            p.keyboard.press("Escape")
            el.evaluate("e=>e.blur()")
            for _ in range(80):
                p.keyboard.press("Tab")
                if el.evaluate("e=>e===document.activeElement"): break
            b2 = el.bounding_box()
            clip = {"x": max(b2["x"] - 8, 0), "y": max(b2["y"] - 8, 0), "width": b2["width"] + 16, "height": b2["height"] + 16}
            p.screenshot(path=str(out / f"{tag}-el{i}-focus.png"), clip=clip, animations="disabled")
            el.evaluate("e=>e.blur()")
        except Exception as e:
            pass

def compare(a, b):
    from PIL import Image, ImageChops
    a, b = Path(a), Path(b); total = same = 0; diffs = []
    for f in sorted(a.glob("*.png")):
        g = b / f.name; total += 1
        if not g.exists(): diffs.append((f.name, "MISSING")); continue
        x, y = Image.open(f).convert("RGB"), Image.open(g).convert("RGB")
        if x.size != y.size: diffs.append((f.name, f"SIZE {x.size} {y.size}")); continue
        bb = ImageChops.difference(x, y).getbbox()
        if bb: diffs.append((f.name, f"DIFF {bb}"))
        else: same += 1
    extra = [f.name for f in b.glob("*.png") if not (a / f.name).exists()]
    sa, sb = {}, {}
    for f in a.glob("styles-*.json"): sa.update(json.loads(f.read_text()))
    for f in b.glob("styles-*.json"): sb.update(json.loads(f.read_text()))
    sd = []; nel = 0
    for key in sa:
        if key not in sb: sd.append((key, "MISSING")); continue
        if len(sa[key]) != len(sb[key]): sd.append((key, "ELEMENT COUNT")); continue
        for ea, eb in zip(sa[key], sb[key]):
            nel += 1
            for p_ in ea:
                if p_ in ("c",): continue
                if ea[p_] != eb.get(p_): sd.append((key, ea["t"], ea["c"], p_, ea[p_], eb.get(p_)))
    print(f"PIXELS total={total} identical={same} different={len(diffs)} extra_in_b={len(extra)}")
    for d in diffs[:40]: print("  ", *d)
    print(f"COMPUTED states={len(sa)} elements={nel} differences={len(sd)}")
    for d in sd[:40]: print("  ", *d)
    sys.exit(1 if diffs or sd or extra else 0)

if __name__ == "__main__":
    m = sys.argv[1]
    if m == "discover": discover(sys.argv[2], sys.argv[3], sys.argv[4].split(",") if len(sys.argv) > 4 else None)
    elif m == "shoot": shoot(sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5].split(",") if len(sys.argv) > 5 else None)
    elif m == "compare": compare(sys.argv[2], sys.argv[3])
