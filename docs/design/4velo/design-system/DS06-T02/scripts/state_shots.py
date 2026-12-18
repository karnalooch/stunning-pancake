"""DS06 · zrzuty stanów (pusty, ładowanie, błąd, brak uprawnień, wyłączony) i kontroli RIDE, do porównań przed/po.

  python state_shots.py --root DIR_PROTOTYPES --out DIR [--scenes a,b] [--motion reduce|no-preference]

Dla każdej sceny i konfiguracji zapisuje PNG całej strony oraz results.json (SHA-256, rozmiar). Zegar jest zatrzymany
(Playwright clock), więc stany „w trakcie” (wysyłka) są deterministyczne; domyślnie prefers-reduced-motion: reduce.
Konfiguracje: wąski 320, 390, 390 z tekstem 200 % (html font-size), szeroki 1280. Noc istnieje tylko w RIDE (sceny ride-night*).
Dane syntetyczne prototypów. Uruchamiane lokalnie (Playwright 1.62.0); piksele zależą od platformy, więc porównuje się
zrzuty z TEGO SAMEGO środowiska (wzorce CI Linux: DS05-T03).
"""
import sys, json, hashlib, argparse
from functools import partial
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright

R1F = "e5-10/r1-f/index.html"
TODAY = ("click", "Mam już konto"), ("click", "Przejdź do Dzisiaj")
LOGIN = (("click", "Mam już konto"), ("fill", "#c-identity", "rowerzysta"), ("fill", "#c-password", "haslo-testowe"), ("click", "Sprawdź logowanie"))
OPS_DENIED = (("click", "Otwórz wersję roboczą"), ("click", "Sprawdź publikację"), ("click", "Potwierdź w symulacji"))
SCENES = {  # name: (url, steps, state kind)
    "cond-required": (R1F + "?sesja=wazna", (("click", "Mam już konto"), ("click", "Przejdź do warunków")), "wyłączony"),
    "cond-pending": (R1F + "?sesja=wazna", (("click", "Mam już konto"), ("click", "Przejdź do warunków"), ("check", "#accept-conditions"), ("click", "Potwierdź warunki")), "ładowanie, wyłączony"),
    "login-pending": (R1F, LOGIN, "ładowanie, wyłączony"),
    "login-error-brak": (R1F + "?logowanie=brak", LOGIN + (("run", 500),), "błąd"),
    "login-error-odmowa": (R1F + "?logowanie=odmowa", LOGIN + (("run", 500),), "błąd"),
    "reg-pending": (R1F, (("click", "Utwórz konto"), ("fill", "#reg-username", "rowerzysta"), ("fill", "#reg-email", "a@example.test"),
                          ("fill", "#reg-password", "haslo-testowe-1"), ("fill", "#reg-confirm", "haslo-testowe-1"), ("submit", "form")), "ładowanie, wyłączony"),
    "ops-empty": ("e5-operations/index.html", (("select", "#ops-scope", "empty-org"),), "pusty"),
    "ops-denied": ("e5-operations/index.html?przyklad=utrata", OPS_DENIED, "brak uprawnień"),
    "bridge-empty": ("e5-program-bridge/index.html", (("click", "Zawodnik · COMPETE"),), "pusty"),
    "bridge-denied": ("e5-program-bridge/index.html?przyklad=brak-prawa", (("click", "Zawodnik · COMPETE"),), "brak uprawnień"),
    "bridge-join-disabled": ("e5-program-bridge/index.html", (("click", "Organizator"), ("click", "Sprawdź publikację"), ("click", "Potwierdź publikację w próbce"),
                             ("click", "Zawodnik · COMPETE"), ("click", "Zobacz zasady programu"), ("click", "Przejdź do zapisu")), "wyłączony"),
    "ride-prep-day": ("e5-10/ride-flow/index.html?sesja=wazna&osoba=wraca", TODAY + (("click", "Rozpocznij jazdę"),), "kontrola RIDE (dzień)"),
    "ride-night": ("e5-10/ride-flow/index.html?sesja=wazna&osoba=wraca&tryb=noc", TODAY + (("click", "Rozpocznij jazdę"), ("click", "Rozpocznij zapis")), "kontrola RIDE (noc)"),
    "ride-start-unknown": ("e5-10/ride-flow/index.html?sesja=wazna&osoba=wraca&start=brak", TODAY + (("click", "Rozpocznij jazdę"), ("click", "Rozpocznij zapis")), "kontrola RIDE (stan błędu, bez zmian)"),
}
CONFIGS = [("w320-t100", 320, 740, 100), ("w390-t100", 390, 844, 100), ("w390-t200", 390, 844, 200), ("w1280-t100", 1280, 800, 100)]
NIGHT = {"ride-night"}


class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


def run_scene(b, base, name, url, steps, w, h, z, motion):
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
    if z != 100: p.evaluate("z=>document.documentElement.style.fontSize=z+'%'", z)
    p.evaluate("document.fonts.ready"); p.clock.run_for(50)
    night = p.evaluate("!!document.querySelector('.ride-shell[data-night=true]')")
    if (name in NIGHT) != night: raise SystemExit(f"FAIL {name}: night mode expected={name in NIGHT} actual={night}")
    data = p.screenshot(full_page=True, animations="disabled" if motion == "reduce" else "allow")
    ctx.close(); return data


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--root", required=True); ap.add_argument("--out", required=True)
    ap.add_argument("--scenes"); ap.add_argument("--motion", default="reduce", choices=["reduce", "no-preference"]); a = ap.parse_args()
    out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    srv = ThreadingHTTPServer(("127.0.0.1", 0), partial(Q, directory=a.root)); Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_port}/"
    names = a.scenes.split(",") if a.scenes else list(SCENES)
    rows = []
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=["--no-sandbox"])
        for name in names:
            url, steps, kind = SCENES[name]
            for cfg, w, h, z in CONFIGS:
                data = run_scene(b, base, name, url, steps, w, h, z, a.motion)
                f = f"{name}-{cfg}.png"; (out / f).write_bytes(data)
                rows.append({"scene": name, "kind": kind, "config": cfg, "png": f, "sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data)})
        b.close()
    (out / "results.json").write_text(json.dumps({"tool": "state_shots.py", "playwright": "1.62.0", "motion": a.motion, "rows": rows}, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"state_shots: {len(rows)} screenshots in {out}")


if __name__ == "__main__":
    main()
