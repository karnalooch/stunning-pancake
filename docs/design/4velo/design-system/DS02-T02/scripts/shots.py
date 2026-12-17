import sys,os
from functools import partial
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright, expect
class Q(SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
root=Path(sys.argv[1]); out=Path(sys.argv[2]); out.mkdir(parents=True,exist_ok=True)
srv=ThreadingHTTPServer(("127.0.0.1",0),partial(Q,directory=root)); Thread(target=srv.serve_forever,daemon=True).start()
U=f"http://127.0.0.1:{srv.server_port}/"
def ride(page,q=""):
    page.goto(U+"e5-10/ride-flow/?sesja=wazna&osoba=wraca"+q)
    page.get_by_role("button", name="Mam już konto").click()
    page.get_by_role("button", name="Przejdź do Dzisiaj").click()
    page.get_by_role("button", name="Rozpocznij jazdę").click()
def ride_active(page,q=""):
    ride(page,q); page.get_by_role("button",name="Rozpocznij zapis").click()
def ride_pause(page,q=""):
    ride_active(page,q); page.get_by_role("button",name="Pauza",exact=True).click()
def today(page):
    page.goto(U+"e5-10/r1-f/?sesja=wazna&osoba=wraca")
    page.get_by_role("button", name="Mam już konto").click()
    page.get_by_role("button", name="Przejdź do Dzisiaj").click()
cases={
 "intro":lambda p:p.goto(U+"e5-10/index.html"),
 "r1":lambda p:p.goto(U+"e5-10/r1/index.html"),
 "r1b":lambda p:p.goto(U+"e5-10/r1-b/index.html"),
 "r1c":lambda p:p.goto(U+"e5-10/r1-c/index.html?sesja=wazna"),
 "r1d":lambda p:p.goto(U+"e5-10/r1-d/index.html?sesja=wazna&osoba=wraca"),
 "r1f-start":lambda p:p.goto(U+"e5-10/r1-f/?sesja=wazna&osoba=wraca"),
 "today":today,
 "ride-ready":ride,
 "ride-active":ride_active,
 "ride-pause":ride_pause,
 "ride-night":lambda p:ride_active(p,"&tryb=noc"),
 "activity":lambda p:p.goto(U+"e5-10/activity-flow/?sesja=wazna&osoba=wraca"),
 "bridge-ops":lambda p:p.goto(U+"e5-program-bridge/index.html"),
 "bridge-compete":lambda p:p.goto(U+"e5-program-bridge/index.html?compete"),
 "bridge-coop":lambda p:p.goto(U+"e5-program-bridge/index.html?cooperate"),
 "ops":lambda p:p.goto(U+"e5-operations/index.html"),
}
only=sys.argv[3].split(',') if len(sys.argv)>3 else None
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ["CHROMIUM"],args=["--no-sandbox"])
    for name,fn in cases.items():
        if only and name not in only: continue
        w=1280 if name in("ops","bridge-ops") else 390
        ctx=b.new_context(viewport={"width":w,"height":844},reduced_motion="reduce",device_scale_factor=int(os.environ.get("DSF","1")))
        p=ctx.new_page()
        try:
            fn(p); p.wait_for_load_state("load"); p.evaluate("document.fonts.ready"); p.wait_for_timeout(250)
            p.screenshot(path=str(out/f"{name}.png"),full_page=True,animations="disabled",caret="hide")
            print("ok",name)
        except Exception as e: print("ERR",name,str(e).splitlines()[0])
        ctx.close()
    b.close()
