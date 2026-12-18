"""DS06 · axe-core na scenach stanów (lokalne narzędzie QA, sam wynik, bez naprawiania).

  python axe_states.py --root DIR_PROTOTYPES --axe PATH/axe.min.js --out FILE

Dla każdej sceny z state_shots.py (pusty, ładowanie, błąd, brak uprawnień, wyłączony, RIDE) przy 390 px i 320 px z tekstem 200 %
uruchamia axe.run() i zapisuje naruszenia (reguła, wpływ, liczba węzłów, selektor). Zegar zatrzymany, `reduce`. Kod 1 przy naruszeniach.
Kontrast i TalkBack to zakres DS-08; wynik axe nie jest deklaracją zgodności.
"""
import sys, json, argparse
from functools import partial
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from state_shots import SCENES, Q

ap = argparse.ArgumentParser(); ap.add_argument("--root", required=True); ap.add_argument("--axe", required=True); ap.add_argument("--out", required=True); a = ap.parse_args()
axe = Path(a.axe).read_text(encoding="utf-8")
srv = ThreadingHTTPServer(("127.0.0.1", 0), partial(Q, directory=a.root)); Thread(target=srv.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{srv.server_port}/"; rows = []; version = None
with sync_playwright() as pw:
    b = pw.chromium.launch(args=["--no-sandbox"])
    for name, (url, steps, kind) in SCENES.items():
        for cfg, w, z in (("w390-t100", 390, 100), ("w320-t200", 320, 200)):
            ctx = b.new_context(viewport={"width": w, "height": 844}, reduced_motion="reduce", locale="pl-PL"); p = ctx.new_page(); p.clock.install(time=0); p.goto(base + url)
            for st in steps:
                k = st[0]
                if k == "click": p.get_by_role("button", name=st[1], exact=True).click(timeout=5000)
                elif k == "fill": p.fill(st[1], st[2])
                elif k == "check": p.check(st[1])
                elif k == "select": p.select_option(st[1], st[2])
                elif k == "submit": p.eval_on_selector(st[1], "f=>f.requestSubmit()")
                elif k == "run": p.clock.run_for(st[1])
            if z != 100: p.evaluate("z=>document.documentElement.style.fontSize=z+'%'", z)
            p.clock.run_for(50); p.add_script_tag(content=axe)
            r = p.evaluate("axe.run()"); version = r["testEngine"]["version"]
            rows.append({"scene": name, "kind": kind, "config": cfg, "passes": len(r["passes"]),
                         "violations": [{"id": v["id"], "impact": v["impact"], "nodes": len(v["nodes"]), "target": v["nodes"][0]["target"]} for v in r["violations"]]})
            ctx.close()
    b.close()
bad = [r for r in rows if r["violations"]]
Path(a.out).write_text(json.dumps({"axe": version, "scenes": len(rows), "with_violations": len(bad), "rows": rows}, ensure_ascii=False, indent=1), encoding="utf-8")
print(f"axe {version}: {len(rows)} scene/config pairs, {len(bad)} with violations")
for r in bad: print(r["scene"], r["config"], [(v["id"], v["impact"], v["nodes"]) for v in r["violations"]])
sys.exit(1 if bad else 0)
