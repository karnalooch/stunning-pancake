"""DS08-T02 · dodatkowe zrzuty przed/po dla RIDE (brak GPS, dzień, noc) i aktywności; użycie: python extra_shots.py ROOT_PROTOTYPES OUT_DIR (lokalnie, Playwright 1.62.0)."""
import sys, hashlib
from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright
root, out = sys.argv[1], Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
class Q(SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv = ThreadingHTTPServer(("127.0.0.1",0), partial(Q, directory=root)); Thread(target=srv.serve_forever,daemon=True).start()
base=f"http://127.0.0.1:{srv.server_port}/"
TODAY=("Mam już konto","Przejdź do Dzisiaj")
U={"ride-night-gps":"e5-10/ride-flow/index.html?sesja=wazna&osoba=wraca&tryb=noc&pomiar=brak","ride-day":"e5-10/ride-flow/index.html?sesja=wazna&osoba=wraca",
   "act-night":"e5-10/activity-flow/index.html?sesja=wazna&osoba=wraca&tryb=noc","act-gps":"e5-10/activity-flow/index.html?sesja=wazna&osoba=wraca&pomiar=brak"}
with sync_playwright() as pw:
    b=pw.chromium.launch(args=["--no-sandbox"])
    for n,u in U.items():
        for w,z in ((390,100),(320,200)):
            c=b.new_context(viewport={"width":w,"height":844},reduced_motion="reduce",locale="pl-PL");p=c.new_page();p.clock.install(time=0);p.goto(base+u)
            for t in TODAY: p.get_by_role("button",name=t,exact=True).click()
            p.get_by_role("button",name="Rozpocznij jazdę",exact=True).click()
            p.get_by_role("button",name="Rozpocznij zapis",exact=True).click(timeout=3000) if p.get_by_role("button",name="Rozpocznij zapis",exact=True).count() else None
            if z!=100:p.evaluate("z=>document.documentElement.style.fontSize=z+'%'",z)
            p.clock.run_for(50); (out/f"{n}-{w}-{z}.png").write_bytes(p.screenshot(full_page=True,animations="disabled")); print(n,w,z,p.locator('dl').count()); c.close()
    b.close()
