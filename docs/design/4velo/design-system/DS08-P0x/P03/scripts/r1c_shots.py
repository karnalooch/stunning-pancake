"""DS08-P03 · zrzuty błędu logowania R1-C (odmowa, brak połączenia, niepotwierdzony profil) do porównania przed/po.

  python r1c_shots.py --root DIR_PROTOTYPES --out DIR

Konfiguracje i format results.json jak w DS06-T02/state_shots.py (wejście dla shots_compare.py). Zegar zatrzymany, `reduce`, dane syntetyczne.
"""
import sys, json, hashlib, argparse
from functools import partial
from pathlib import Path
from http.server import ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "DS06-T02" / "scripts"))
from state_shots import Q, CONFIGS  # noqa: E402

ap = argparse.ArgumentParser(); ap.add_argument("--root", required=True); ap.add_argument("--out", required=True); a = ap.parse_args()
out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
srv = ThreadingHTTPServer(("127.0.0.1", 0), partial(Q, directory=a.root)); Thread(target=srv.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{srv.server_port}/"; rows = []
with sync_playwright() as pw:
    b = pw.chromium.launch(args=["--no-sandbox"])
    for result in ("odmowa", "brak", "profil"):
        for cfg, w, h, z in CONFIGS:
            ctx = b.new_context(viewport={"width": w, "height": h}, reduced_motion="reduce", locale="pl-PL"); p = ctx.new_page(); p.clock.install(time=0)
            p.goto(f"{base}e5-10/r1-c/?logowanie={result}"); p.get_by_role("button", name="Mam już konto", exact=True).click()
            p.get_by_label("Identyfikator konta").fill("rowerzysta"); p.get_by_label("Hasło", exact=True).fill("haslo-testowe")
            p.locator("form").evaluate("f=>f.requestSubmit()"); p.clock.run_for(600)
            if z != 100: p.evaluate("z=>document.documentElement.style.fontSize=z+'%'", z)
            p.clock.run_for(50); data = p.screenshot(full_page=True, animations="disabled"); ctx.close()
            f = f"r1c-error-{result}-{cfg}.png"; (out / f).write_bytes(data)
            rows.append({"scene": f"r1c-error-{result}", "kind": "błąd", "config": cfg, "png": f, "sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data)})
    b.close()
(out / "results.json").write_text(json.dumps({"tool": "r1c_shots.py", "playwright": "1.62.0", "motion": "reduce", "rows": rows}, ensure_ascii=False, indent=1), encoding="utf-8")
print(f"r1c_shots: {len(rows)} screenshots in {out}")
