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
    const cs=getComputedStyle(e); const o={i,t:e.tagName.toLowerCase(),c:e.getAttribute('class')||'',id:e.id||'',ty:e.type||''};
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
    p.evaluate("document.fonts.ready"); p.clock.run_for(60); p.wait_for_timeout(80)  # flush frame callbacks on the fake clock

def apply(p, act):
    k = act[0]
    if k == "l":
        p.get_by_role("button", name=act[1], exact=True).click(timeout=4000)
    elif k == "b":
        p.locator(VISBTN).nth(act[1]).click(timeout=4000)
    elif k == "t": p.clock.run_for(5000)
    elif k == "fill": p.evaluate(FILL)
    elif k == "details": p.evaluate(DETAILS)
    elif k == "select": p.select_option(act[1], act[2])
    settle(p)

def open_entry(b, base, entry, w=390, h=844, scale=1):
    url, pre = ENTRIES[entry]
    ctx = b.new_context(viewport={"width": w, "height": h}, reduced_motion="reduce", device_scale_factor=scale)
    p = ctx.new_page(); p.clock.install(time=T0)
    for attempt in range(6):  # Windows ephemeral-port exhaustion (ERR_NO_BUFFER_SPACE) is transient; every stylesheet must have loaded
        try:
            p.goto(base + url)
            if p.evaluate("[...document.querySelectorAll('link[rel=stylesheet]')].every(l => l.sheet && l.sheet.cssRules.length)"): break
        except Exception:
            if attempt == 5: raise
        p.wait_for_timeout(1500)
    p.clock.pause_at(T0 + 5000); settle(p)
    for a in pre: apply(p, a)
    return ctx, p

def replay(p, acts):
    for a in acts: apply(p, a)

# deterministic raster: software rendering, no LCD text, no font hinting, fixed colour profile
BROWSER_ARGS = ["--no-sandbox", "--disable-gpu", "--disable-lcd-text", "--font-render-hinting=none", "--force-color-profile=srgb", "--disable-partial-raster", "--disable-threaded-animation"]
T0 = 1700000000000  # fake clock: timers only fire on explicit run_for, so every state is deterministic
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
        b = pw.chromium.launch(args=BROWSER_ARGS)
        for entry in ENTRIES:
            if only and entry not in only: continue
            seen = {}; queue = [[]]; paths = []
            while queue and len(paths) < 24:
                acts = queue.pop(0)
                ctx, p = open_entry(b, base, entry)
                try: replay(p, acts); sig = hashlib.md5(p.evaluate(SIG).encode()).hexdigest()
                except Exception as e:
                    ctx.close(); continue
                if sig in seen: ctx.close(); continue
                seen[sig] = 1; paths.append(acts)
                if len(acts) < 6:
                    n = p.locator(VISBTN).count()
                    nxt = [("b", i) for i in range(n)] + [("t",), ("fill",), ("details",)]
                    if p.locator("select").count() and not entry.startswith("intro"): nxt.append(("select", "select", "__last__"))
                    queue += [acts + [a] for a in nxt if a[0] != "select"]
                ctx.close()
            for lab in EXTRA.get(entry, []):
                for cut in ([None] if entry != 'bridge' and entry != 'r1d' else [None]):
                    paths.append([('l', x) for x in lab]); paths.append([('l', x) for x in lab] + [('t',)]); paths.append([('l', x) for x in lab] + [('fill',)]); paths.append([('l', x) for x in lab] + [('details',), ('fill',)])
            res[entry] = paths; print(entry, len(paths), flush=True)
        b.close()
    Path(out).write_text(json.dumps(res))

def replay_stable(b, base, entry, acts, w, h, scale, expect=None):
    """Replay a path until the page reaches the expected state signature (races under load are retried, never ignored)."""
    last = None
    for _ in range(8):
        try:
            ctx, p = open_entry(b, base, entry, w, h, scale)
        except Exception:
            continue
        try:
            replay(p, acts)
            sig = hashlib.md5(p.evaluate(SIG).encode()).hexdigest()
        except Exception:
            ctx.close(); continue
        if expect is None:
            if last is None: last = sig; ctx.close(); continue  # base run: two replays must agree
            if sig == last: return ctx, p, sig
        elif sig == expect: return ctx, p, sig
        last = sig; ctx.close()
    return None, None, None

def shoot(root, pj, out, only=None):
    base = serve(root); out = Path(out); out.mkdir(parents=True, exist_ok=True)
    paths = json.loads(Path(pj).read_text()); styles = {}; n = 0; sigs = {}
    expected = {}
    only_keys = set(json.loads(Path(os.environ["KEYS"]).read_text())) if os.environ.get("KEYS") else None  # KEYS=file.json: shoot only these entry-NN keys
    if os.environ.get("BASESIGS"):
        for f in Path(os.environ["BASESIGS"]).glob("sigs-*.json"): expected.update(json.loads(f.read_text()))
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=BROWSER_ARGS)
        for entry, plist in paths.items():
            if only and entry not in only: continue
            for k, acts in enumerate(plist):
                acts = [tuple(a) for a in acts]; key = f"{entry}-{k:02d}"
                if only_keys is not None and key not in only_keys: continue
                canon = expected.get(key)
                for name, w, h, zoom, scale in CONFIGS:
                    if os.environ.get('QUICK') and name != 'w390': continue
                    if name in ("w454", "w844", "w1280", "t200-320", "zoom200") and k > 3 and k % 3: continue
                    ctx, p, sig = replay_stable(b, base, entry, acts, w, h, scale, canon)
                    if p is None:
                        print("UNSTABLE", key, name, flush=True); continue
                    canon = canon or sig; sigs[key] = canon
                    try:
                        if zoom != 100: p.evaluate("z=>document.documentElement.style.fontSize=z+'%'", zoom)
                        p.evaluate("window.scrollTo(0, 0)"); settle(p)
                        p.screenshot(path=str(out / f"{key}-{name}.png"), full_page=True, animations="disabled", caret="hide")
                        if name == "w390":
                            styles[key] = p.evaluate(CSSJS, PROPS)
                            if not os.environ.get('QUICK'): states(p, out, key)
                        n += 1
                    except Exception as e:
                        print("ERR", key, name, str(e).splitlines()[0], flush=True)
                    ctx.close()
            print(entry, len(plist), flush=True)
        b.close()
    tag = "-".join(only) if only else "all"
    (out / f"styles-{tag}.json").write_text(json.dumps(styles, sort_keys=True))
    (out / f"sigs-{tag}.json").write_text(json.dumps(sigs, sort_keys=True))
    print("screenshots", n)

def states(p, out, tag):
    """hover / pressed / keyboard focus for the first few controls (instant scrolling, frames flushed on the fake clock)."""
    ctrl = p.locator("button:visible, input:visible, select:visible, summary:visible")
    cnt = min(ctrl.count(), 6)
    def frame(): p.clock.run_for(60); p.wait_for_timeout(40)
    def clip_of(el, pad):
        box = el.bounding_box()
        return {"x": max(box["x"] - pad, 0), "y": max(box["y"] - pad, 0), "width": box["width"] + 2 * pad, "height": box["height"] + 2 * pad}, box
    for i in range(cnt):
        el = ctrl.nth(i)
        try:
            box = el.bounding_box()
            if not box or box["width"] < 4: continue
            el.evaluate("e => e.scrollIntoView({block: 'center', inline: 'nearest', behavior: 'instant'})"); frame()
            clip, box = clip_of(el, 6)
            p.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2); frame()
            for _ in range(20):
                if el.evaluate("e => e.matches(':hover')"): break
                frame()
            p.screenshot(path=str(out / f"{tag}-el{i}-hover.png"), clip=clip, animations="disabled")
            p.mouse.down(); frame()
            for _ in range(20):
                if el.evaluate("e => e.matches(':active')"): break
                frame()
            p.screenshot(path=str(out / f"{tag}-el{i}-active.png"), clip=clip, animations="disabled"); p.mouse.up()
            p.mouse.move(0, 0); p.keyboard.press("Escape")
            el.evaluate("e => e.blur()")
            for _ in range(80):
                p.keyboard.press("Tab")
                if el.evaluate("e => e === document.activeElement"): break
            el.evaluate("e => e.scrollIntoView({block: 'center', inline: 'nearest', behavior: 'instant'})"); frame()
            clip, _ = clip_of(el, 8)
            p.screenshot(path=str(out / f"{tag}-el{i}-focus.png"), clip=clip, animations="disabled")
            el.evaluate("e => e.blur()")
        except Exception as e:
            pass

NATIVE = set("""color backgroundColor borderTopColor borderRightColor borderBottomColor borderLeftColor fontFamily fontSize fontWeight lineHeight
letterSpacing outlineColor ::before ::after borderTopWidth borderRightWidth borderBottomWidth borderLeftWidth borderTopStyle borderRightStyle borderBottomStyle borderLeftStyle
borderTopLeftRadius borderTopRightRadius borderBottomRightRadius borderBottomLeftRadius paddingTop paddingRight paddingBottom paddingLeft textAlign""".split())
# NATIVE: properties of a native checkbox that do not render. They are ignored only for the documented checkbox below (the former
# `#registration input` rule leaked them onto #accept-conditions in r1-d / r1-e, E-09) and only while appearance is `auto` before and after;
# any other checkbox, any other property or a custom appearance still counts as a computed-style difference.
DOCUMENTED_CHECKBOXES = {"accept-conditions"}

def native_only(ea, eb, prop):
    return (ea.get("ty") == "checkbox" and ea.get("id") in DOCUMENTED_CHECKBOXES and prop in NATIVE
            and ea.get("appearance") == "auto" and eb.get("appearance") == "auto")

def norm(v):
    import re
    return re.sub(r"127\.0\.0\.1:\d+", "HOST", v) if isinstance(v, str) else v

def compare(a, b):
    from PIL import Image, ImageChops
    a, b = Path(a), Path(b); total = same = 0; diffs = []
    for f in sorted(a.glob("*.png")):
        g = b / f.name; total += 1
        if not g.exists():
            if os.environ.get('QUICK'): continue
            diffs.append((f.name, "MISSING")); continue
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
                va, vb = norm(ea[p_]), norm(eb.get(p_))
                if va != vb and not native_only(ea, eb, p_):
                    sd.append((key, ea["t"], ea["c"], p_, va, vb))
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
