import os,sys
from functools import partial
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright
class Q(SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
root=sys.argv[1]; out=Path(sys.argv[2]); out.mkdir(parents=True,exist_ok=True)
s=ThreadingHTTPServer(("127.0.0.1",0),partial(Q,directory=root)); Thread(target=s.serve_forever,daemon=True).start()
U=f"http://127.0.0.1:{s.server_port}/e5-10/ride-flow/?sesja=wazna&osoba=wraca&tryb=noc"
V=[("focus-0-obecny","",True),("focus-1-blekit","#dashboard .ride-shell[data-night=true] button:focus-visible{outline-color:#8ec5ec}",True),
   ("focus-2-kosc","#dashboard .ride-shell[data-night=true] button:focus-visible{outline-color:#fff5e6}",True),
   ("fill-0-obecny","",False),("fill-1-5c4430","#dashboard .ride-shell[data-night=true] .ride-actions button:not([data-ride=end]){background:#5c4430}",False),
   ("fill-2-6a4f37","#dashboard .ride-shell[data-night=true] .ride-actions button:not([data-ride=end]){background:#6a4f37}",False)]
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ["CHROMIUM"],args=["--no-sandbox"])
    for name,css,focus in V:
        p=b.new_page(viewport={"width":390,"height":844},device_scale_factor=2); p.goto(U)
        for n in ("Mam już konto","Przejdź do Dzisiaj","Rozpocznij jazdę","Rozpocznij zapis"): p.get_by_role("button",name=n).click()
        if css: p.add_style_tag(content=css)
        el=p.get_by_role("button",name="Pauza",exact=True)
        if focus:
            for _ in range(40):
                p.keyboard.press("Tab")
                if el.evaluate("e=>e===document.activeElement"): break
        bx=p.locator(".ride-actions").bounding_box()
        p.wait_for_timeout(100)
        p.screenshot(path=str(out/f"{name}.png"),clip=dict(x=0,y=bx["y"]-20,width=390,height=bx["height"]+40))
        p.close()
    b.close()
