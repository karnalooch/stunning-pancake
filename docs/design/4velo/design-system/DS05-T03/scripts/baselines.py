"""DS05-T03 · layout screenshot baselines in one CI environment (closes L05).

  python baselines.py --check  [--proto DIR] [--out DIR] [--manifest FILE]   CI: render twice, compare with the manifest
  python baselines.py --update [--proto DIR] [--out DIR] [--manifest FILE]   render twice and rewrite the manifest

Matrix (derived from the DS05-T02 layout check, not from an assumption): every state of e5-10/shared/layout_check.py STATES plus
the day RIDE preparation, at 320, 360, 390, 454, 768, 1280 px x text 100/200 % (full-page PNG), emulated safe-area portrait
(390x844, insets 47/0/34/0) and landscape (568x320, insets 0/47/21/47) at text 100/200 %, and the bottom navigation band
at device scale factor 1, 2 and 3 (390 px, element PNG, PNG icons style B). Theme: day, plus the RIDE night screens (recording and end confirmation; the theme label is asserted against data-night).
Fixed: Chromium of the pinned Playwright, prefers-reduced-motion: reduce, transitions/animations off after load, local fonts (Instrument Sans), synthetic data, no user data.

The manifest stores size and SHA-256 of every PNG. --check is fail-closed: a missing manifest, a missing/extra state, a different
hash, a different browser version or two renders of the same state that differ (non-determinism) give exit 1. Pixels depend on
the platform, so --check and --update only run on Linux (the CI image); elsewhere exit 2 (BLOCKED). --update is deliberate:
regenerate in CI, take the manifest from the artifact, commit it with the intended change attributed to a decision.
The real notch and gesture bar are NOT MEASURED (L13); insets are emulated through the --av-safe-* hooks.
"""
import sys, json, hashlib, argparse, platform
from functools import partial
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread

HERE = Path(__file__).resolve().parent
PROTO = HERE.parents[3] / "prototypes"
MANIFEST = HERE.parent / "manifest.json"
sys.path.insert(0, str(PROTO / "e5-10" / "shared"))
from layout_check import STATES as LC_STATES, WIDTHS, INSETS, TODAY  # noqa: E402  (single source of the state list)

EXTRA = {"ride-prep-day": ("e5-10/ride-flow/index.html?sesja=wazna&osoba=wraca", TODAY + ("Rozpocznij jazdę",))}
STATES = {**LC_STATES, **EXTRA}
NIGHT = {"ride-night", "ride-night-confirm"}  # RIDE recording / end confirmation with data-night=true (the preparation screen has no night mode)
NAV_STATES = ("r1f-today", "ride-today", "activity-today", "bridge-compete")
SCALES = (1, 2, 3)
BROWSER_ARGS = ["--no-sandbox", "--disable-gpu", "--force-color-profile=srgb", "--disable-lcd-text", "--num-raster-threads=1", "--disable-partial-raster"]
WIDTH_JOBS = [{"kind": "width", "w": w, "h": h, "zoom": z, "ins": None, "dsf": 1} for w, h in WIDTHS for z in (100, 200)]
INSET_JOBS = [{"kind": name, "w": w or 390, "h": h or 844, "zoom": z, "ins": list(ins), "dsf": 1} for name, w, h, ins in INSETS for z in (100, 200)]


class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


def job_id(state, j):
    if j["kind"] == "nav": return f"{state}-nav-390-dsf{j['dsf']}"
    return f"{state}-{j['kind']}-{j['w']}x{j['h']}-t{j['zoom']}" if j["kind"] != "width" else f"{state}-w{j['w']}-t{j['zoom']}"


def jobs():
    for state in STATES:
        for j in WIDTH_JOBS + INSET_JOBS: yield state, j
    for state in NAV_STATES:
        for s in SCALES: yield state, {"kind": "nav", "w": 390, "h": 844, "zoom": 100, "ins": None, "dsf": s}


def render(base, out, browser):
    """One full pass: returns {id: row}. Every state gets a fresh context, so passes are independent."""
    rows = {}
    for state, j in jobs():
        ctx = browser.new_context(viewport={"width": j["w"], "height": j["h"]}, device_scale_factor=j["dsf"], reduced_motion="reduce")
        ctx.add_init_script("""{
            let seed = 423;
            Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
        }""")
        p = ctx.new_page(); url, clicks = STATES[state]; p.goto(base + url)
        p.add_style_tag(content="*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}")  # settled state only
        for c in clicks: p.get_by_role("button", name=c, exact=True).click(timeout=5000)
        if j["zoom"] != 100: p.evaluate("z=>document.documentElement.style.fontSize=z+'%'", j["zoom"])
        if j["ins"]: p.add_style_tag(content=":root{--av-safe-top:%dpx;--av-safe-right:%dpx;--av-safe-bottom:%dpx;--av-safe-left:%dpx}" % tuple(j["ins"]))
        # Invalidate the whole page once resources have settled. A partial repaint after
        # navigation can leave different antialiased edge pixels on identical dashboards.
        p.evaluate("""async () => {
            const frames = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            document.documentElement.getBoundingClientRect();
            await Promise.all([document.fonts.ready, ...Array.from(document.images, i => i.decode())]);
            const blank = document.createElement('style');
            blank.textContent = '* { visibility: hidden !important }';
            document.head.append(blank);
            await frames();
            blank.remove();
            await document.fonts.ready;
            await frames();
        }""")
        jid = job_id(state, j); f = out / f"{jid}.png"
        night = p.evaluate("()=>{const s=document.querySelector('.ride-shell[data-night=true]');return !!s&&getComputedStyle(s).backgroundImage.includes('gradient')}")
        if night != (state in NIGHT): raise SystemExit(f"FAIL: {jid} is declared {'night' if state in NIGHT else 'day'} but the night mode is {'active' if night else 'not active'}")  # the theme label must be true
        if j["kind"] == "nav": p.locator(".dash-nav").first.screenshot(path=str(f))
        else: p.screenshot(path=str(f), full_page=True)
        data = f.read_bytes()
        rows[jid] = {"state": state, "kind": j["kind"], "width": j["w"], "height": j["h"], "text_zoom": j["zoom"], "device_scale": j["dsf"],
                     "insets": j["ins"], "theme": "night" if state in NIGHT else "day", "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}
        ctx.close()
    return rows


def dashboard_diffs(rows):
    """The three routes show the same Today dashboard, even when updating baselines."""
    for state, j in jobs():
        if state != "activity-today": continue
        keys = [job_id(route, j) for route in ("r1f-today", "ride-today", "activity-today")]
        if len({rows[k]["sha256"] for k in keys}) != 1:
            yield ", ".join(keys)


def main():
    ap = argparse.ArgumentParser(); g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--check", action="store_true"); g.add_argument("--update", action="store_true")
    ap.add_argument("--proto", default=str(PROTO)); ap.add_argument("--out", default="baselines-out"); ap.add_argument("--manifest", default=str(MANIFEST))
    a = ap.parse_args()
    if platform.system() != "Linux":
        print("BLOCKED: baselines are defined for the Linux CI image only (pixels differ per platform); run in CI, take the manifest from the artifact"); sys.exit(2)
    from playwright.sync_api import sync_playwright
    from importlib import metadata
    out = Path(a.out); (out / "pass1").mkdir(parents=True, exist_ok=True); (out / "pass2").mkdir(parents=True, exist_ok=True)
    srv = ThreadingHTTPServer(("127.0.0.1", 0), partial(Q, directory=a.proto)); Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_port}/"
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=BROWSER_ARGS); env = {"playwright": metadata.version("playwright"), "chromium": b.version, "platform": "linux", "reduced_motion": True}
        r1, r2 = render(base, out / "pass1", b), render(base, out / "pass2", b); b.close()
    unstable = sorted(k for k in r1 if r1[k]["sha256"] != r2[k]["sha256"])
    for k in r1:  # keep the artifact small: the second pass is kept only for unstable states
        if k not in unstable: (out / "pass2" / f"{k}.png").unlink(missing_ok=True)
    new = {"scope": "DS05-T03 layout baselines (docs/design/prototypes), synthetic data, no device measurement (L13)", "environment": env,
           "states": len(r1), "screenshots": dict(sorted(r1.items()))}
    (out / "manifest.json").write_text(json.dumps(new, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"rendered {len(r1)} screenshots x 2 passes; non-deterministic: {len(unstable)}")
    for k in unstable: print("  UNSTABLE", k)
    for label, rows in (("pass1", r1), ("pass2", r2)):
        mismatches = list(dashboard_diffs(rows))
        if mismatches:
            raise SystemExit(f"FAIL: {label} inconsistent Today routes: {mismatches}")
    if a.update:
        if unstable: print("FAIL: refusing to write a manifest from a non-deterministic render"); sys.exit(1)
        Path(a.manifest).write_text(json.dumps(new, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n"); print("manifest written:", a.manifest); return
    mp = Path(a.manifest)
    if not mp.exists(): print("FAIL: no manifest (fail-closed). Candidate:", out / "manifest.json"); sys.exit(1)
    old = json.loads(mp.read_text(encoding="utf-8")); bad = []
    for k in ("playwright", "chromium", "platform", "reduced_motion"):
        if old["environment"].get(k) != env[k]: bad.append(f"environment {k}: manifest {old['environment'].get(k)!r}, now {env[k]!r}")
    os_, ns = old["screenshots"], new["screenshots"]
    bad += [f"missing in render: {k}" for k in sorted(os_.keys() - ns.keys())] + [f"not in manifest: {k}" for k in sorted(ns.keys() - os_.keys())]
    bad += [f"DIFF {k}: {os_[k]['sha256'][:12]} -> {ns[k]['sha256'][:12]}" for k in sorted(os_.keys() & ns.keys()) if os_[k]["sha256"] != ns[k]["sha256"]]
    for x in bad[:40]: print("  ", x)
    print(f"baselines: {len(ns)} states, {len(unstable)} unstable, {len(bad)} differences from manifest")
    sys.exit(1 if (bad or unstable) else 0)


if __name__ == "__main__":
    main()
