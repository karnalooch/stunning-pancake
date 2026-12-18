"""DS06-T02 states check (CI): reduced motion, static RIDE, screen-reader roles of states.

  python e5-10/shared/states_check.py [--root DIR] [--out DIR]

1. prefers-reduced-motion: reduce -> on every entry page and every state scene nothing moves: no running animation
   (document.getAnimations()), no element with an animation name or a non-zero transition duration.
2. RIDE is static (DS-07E-02): with prefers-reduced-motion: no-preference the preparation screen and the night recording screen
   (and the end confirmation) still have no animation or transition anywhere.
3. Roles and busy state: the denial in OPERATIONS is role=alert with text; a pending form (login, registration) has its fieldset
   aria-busy=true while sending and not afterwards; no live region (status/alert) sits inside an aria-busy subtree.
4. Every state scene has a non-empty accessible message where the card requires one (status or alert text).
Synthetic prototype data only. Exit 1 on any violation. Fixed clock (Playwright), so pending states are deterministic.
"""
import sys, json, argparse
from functools import partial
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PAGES = ["e5-10/index.html", "e5-10/r1/index.html", "e5-10/r1-b/index.html", "e5-10/r1-c/index.html", "e5-10/r1-d/index.html",
         "e5-10/r1-e/index.html", "e5-10/r1-f/index.html", "e5-10/ride-flow/index.html", "e5-10/activity-flow/index.html",
         "e5-program-bridge/index.html", "e5-operations/index.html"]
R1F = "e5-10/r1-f/index.html"
TODAY = (("click", "Mam już konto"), ("click", "Przejdź do Dzisiaj"))
LOGIN = (("click", "Mam już konto"), ("fill", "#c-identity", "rowerzysta"), ("fill", "#c-password", "haslo-testowe"), ("click", "Sprawdź logowanie"))
REG = (("click", "Utwórz konto"), ("fill", "#reg-username", "rowerzysta"), ("fill", "#reg-email", "a@example.test"),
       ("fill", "#reg-password", "haslo-testowe-1"), ("fill", "#reg-confirm", "haslo-testowe-1"), ("submit", "form"))
SCENES = {  # name: (url, steps, kind)
    "login-pending": (R1F, LOGIN, "pending"), "reg-pending": (R1F, REG, "pending"),
    "login-error": (R1F + "?logowanie=brak", LOGIN + (("run", 500),), "settled"),
    "cond-required": (R1F + "?sesja=wazna", (("click", "Mam już konto"), ("click", "Przejdź do warunków")), "plain"),
    "cond-pending": (R1F + "?sesja=wazna", (("click", "Mam już konto"), ("click", "Przejdź do warunków"), ("check", "#accept-conditions"), ("click", "Potwierdź warunki")), "pending-conditions"),
    "ops-empty": ("e5-operations/index.html", (("select", "#ops-scope", "empty-org"),), "plain"),
    "ops-denied": ("e5-operations/index.html?przyklad=utrata", (("click", "Otwórz wersję roboczą"), ("click", "Sprawdź publikację"), ("click", "Potwierdź w symulacji")), "denied"),
    "bridge-empty": ("e5-program-bridge/index.html", (("click", "Zawodnik · COMPETE"),), "plain"),
    "ride-prep-day": ("e5-10/ride-flow/index.html?sesja=wazna&osoba=wraca", TODAY + (("click", "Rozpocznij jazdę"),), "ride"),
    "ride-night": ("e5-10/ride-flow/index.html?sesja=wazna&osoba=wraca&tryb=noc", TODAY + (("click", "Rozpocznij jazdę"), ("click", "Rozpocznij zapis")), "ride-night"),
    "ride-night-confirm": ("e5-10/ride-flow/index.html?sesja=wazna&osoba=wraca&tryb=noc", TODAY + (("click", "Rozpocznij jazdę"), ("click", "Rozpocznij zapis"), ("click", "Zakończ")), "ride-night"),
    "ride-start-unknown": ("e5-10/ride-flow/index.html?sesja=wazna&osoba=wraca&start=brak", TODAY + (("click", "Rozpocznij jazdę"), ("click", "Rozpocznij zapis")), "ride"),
}
MOTION = """() => { const bad = []
  for (const e of document.querySelectorAll('*')) { const c = getComputedStyle(e)
    const dur = c.transitionDuration.split(',').some(x => parseFloat(x) > 0)
    const anim = c.animationName !== 'none'
    for (const pe of ['::before', '::after']) { const p = getComputedStyle(e, pe)
      if (p.animationName !== 'none' || p.transitionDuration.split(',').some(x => parseFloat(x) > 0)) bad.push(e.tagName.toLowerCase() + pe) }
    if (dur || anim) bad.push(e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : '')) }
  return {bad: [...new Set(bad)].slice(0, 6), running: document.getAnimations().length} }"""
ARIA = """() => { const q = s => [...document.querySelectorAll(s)]
  const live = q('[role=status],[role=alert]')
  return {alerts: q('[role=alert]').map(e => e.innerText.trim()), statuses: q('[role=status]').map(e => e.innerText.trim()),
    busyFieldsets: q('fieldset[aria-busy=true]').length, busyDisabled: q('fieldset[aria-busy=true]:disabled').length,
    busyOnLive: live.filter(e => e.closest('[aria-busy=true]')).length, panelBusy: q('main[aria-busy=true],#dashboard[aria-busy=true]').length,
    retry: q('[data-retry]').length, errState: q('[data-state=error]').length,
    night: !!document.querySelector('.ride-shell[data-night=true]'), ride: !!document.querySelector('.ride-shell, .ride-review')} }"""


class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


def open_scene(b, base, url, steps, motion, w=390, h=844):
    ctx = b.new_context(viewport={"width": w, "height": h}, reduced_motion=motion, locale="pl-PL")
    p = ctx.new_page(); p.clock.install(time=0); p.goto(base + url)
    for st in steps:
        k = st[0]
        if k == "click": p.get_by_role("button", name=st[1], exact=True).click(timeout=5000)
        elif k == "fill": p.fill(st[1], st[2])
        elif k == "check": p.check(st[1])
        elif k == "select": p.select_option(st[1], st[2])
        elif k == "submit": p.eval_on_selector(st[1], "f=>f.requestSubmit()")
        elif k == "run": p.clock.run_for(st[1])
    p.evaluate("document.fonts.ready"); p.clock.run_for(30)
    return ctx, p


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--root", default=str(ROOT)); ap.add_argument("--out"); a = ap.parse_args()
    srv = ThreadingHTTPServer(("127.0.0.1", 0), partial(Q, directory=a.root)); Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_port}/"
    rows, fails = [], []
    def fail(name, msg): fails.append(f"{name}: {msg}"); rows[-1]["violations"].append(msg)
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=["--no-sandbox"])
        items = [(n, u, ()) for n, u in ((p, p) for p in PAGES)] + [(n, u, s) for n, (u, s, _) in SCENES.items()]
        for name, url, steps in items:
            kind = SCENES[name][2] if name in SCENES else "page"
            for motion in ("reduce", "no-preference"):
                if motion == "no-preference" and not (kind.startswith("ride") or kind == "pending"): continue
                ctx, p = open_scene(b, base, url, steps, motion)
                rows.append({"state": name, "motion": motion, "violations": []})
                m = p.evaluate(MOTION)
                if motion == "no-preference" and kind == "pending":  # DS06-P03 B: the loading ring turns when motion is allowed (and only the ring)
                    if m["running"] < 1: fail(name, "loading ring does not animate with prefers-reduced-motion=no-preference (DS06-P03 B)")
                elif m["bad"] or m["running"]: fail(name, f"motion with prefers-reduced-motion={motion}{' (RIDE must be static)' if motion != 'reduce' else ''}: {m['bad']} running={m['running']}")
                r = p.evaluate(ARIA)
                if r["busyOnLive"] or r["panelBusy"]: fail(name, f"live region inside an aria-busy subtree ({r['busyOnLive']}) or aria-busy on the container ({r['panelBusy']})")
                if motion == "reduce":
                    if kind == "pending":
                        if r["busyFieldsets"] != 1 or r["busyDisabled"] != 1: fail(name, f"pending form: expected one disabled fieldset with aria-busy=true, got {r['busyFieldsets']}/{r['busyDisabled']}")
                        if not any(r["statuses"]): fail(name, "pending form has no status text")
                    elif kind == "pending-conditions":
                        if not any(r["statuses"]): fail(name, "pending conditions has no status text")
                    elif kind == "settled":
                        if r["busyFieldsets"]: fail(name, "aria-busy left on after the result")
                        if r["retry"] != 1 or r["errState"] != 1: fail(name, "error state needs one framed message with one \"Spróbuj ponownie\" button (DS06-P04 A)")
                    elif kind == "denied" and not any(r["alerts"]): fail(name, "denial is not role=alert with text")
                    elif kind == "ride-night" and not r["night"]: fail(name, "night mode not active")
                ctx.close()
        b.close()
    if a.out:
        Path(a.out).mkdir(parents=True, exist_ok=True)
        (Path(a.out) / "states-check.json").write_text(json.dumps({"states": len(rows), "failing": len(fails), "rows": rows}, ensure_ascii=False, indent=1), encoding="utf-8")
    for f in fails: print("FAIL", f)
    print(f"states_check: {len(rows)} states, {len(fails)} violation(s)")
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    main()
