"""DS07-T01 · pomiar ruchu w przeglądarce (computed style), dowód do raportu.

  python motion_probe.py --root DIR_PROTOTYPES --out FILE

Dla wybranych ekranów, przy prefers-reduced-motion: reduce i no-preference, zapisuje czas przejścia przycisków, animację ekranu intro
i animację pierścienia ładowania. Oczekiwane: reduce = wszędzie 0 / brak; no-preference = przyciski 0,12 s ease-out, intro 0,2 s,
pierścień obraca się, RIDE (przygotowanie i jazda w nocy) = 0 i brak animacji. Dane syntetyczne.
"""
import sys, json, argparse
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright

PROBE = """() => { const b = document.querySelector('button'); const cs = b && getComputedStyle(b)
  const s = document.querySelector('.screen'); const ss = s && getComputedStyle(s)
  const ring = document.querySelector('[data-state=loading]'); const rs = ring && getComputedStyle(ring, '::before')
  return {button_transition: cs && [cs.transitionProperty, cs.transitionDuration, cs.transitionTimingFunction],
    intro_screen_animation: ss && [ss.animationName, ss.animationDuration, ss.animationTimingFunction],
    loading_ring_animation: rs && [rs.animationName, rs.animationDuration], running_animations: document.getAnimations().length} }"""
LOGIN = [("click", "Mam już konto"), ("fill", "#c-identity", "x"), ("fill", "#c-password", "y"), ("click", "Sprawdź logowanie")]
TODAY = [("click", "Mam już konto"), ("click", "Przejdź do Dzisiaj")]
SCREENS = {"intro": ("e5-10/index.html", []), "r1f-login": ("e5-10/r1-f/index.html", []), "r1f-login-pending": ("e5-10/r1-f/index.html", LOGIN),
           "ops": ("e5-operations/index.html", []), "ride-prep": ("e5-10/ride-flow/index.html?sesja=wazna&osoba=wraca", TODAY + [("click", "Rozpocznij jazdę")]),
           "ride-night": ("e5-10/ride-flow/index.html?sesja=wazna&osoba=wraca&tryb=noc", TODAY + [("click", "Rozpocznij jazdę"), ("click", "Rozpocznij zapis")])}


class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


ap = argparse.ArgumentParser(); ap.add_argument("--root", required=True); ap.add_argument("--out", required=True); a = ap.parse_args()
srv = ThreadingHTTPServer(("127.0.0.1", 0), partial(Q, directory=a.root)); Thread(target=srv.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{srv.server_port}/"; rows = []
with sync_playwright() as pw:
    b = pw.chromium.launch(args=["--no-sandbox"])
    for name, (url, steps) in SCREENS.items():
        for motion in ("reduce", "no-preference"):
            ctx = b.new_context(viewport={"width": 390, "height": 844}, reduced_motion=motion, locale="pl-PL"); p = ctx.new_page(); p.clock.install(time=0); p.goto(base + url)
            for st in steps:
                if st[0] == "click": p.get_by_role("button", name=st[1], exact=True).click(timeout=5000)
                else: p.fill(st[1], st[2])
            p.clock.run_for(30)
            rows.append({"screen": name, "motion": motion, **p.evaluate(PROBE)}); ctx.close()
    b.close()
open(a.out, "w", encoding="utf-8").write(json.dumps({"rows": rows}, ensure_ascii=False, indent=1))
for r in rows: print(r["screen"], r["motion"], r["button_transition"] and r["button_transition"][1], r["intro_screen_animation"] and r["intro_screen_animation"][:2], r["loading_ring_animation"], r["running_animations"])
