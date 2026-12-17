import sys,os,json
from functools import partial
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright
class Q(SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
root=Path(sys.argv[1]); out=Path(sys.argv[2]); out.mkdir(parents=True,exist_ok=True)
srv=ThreadingHTTPServer(("127.0.0.1",0),partial(Q,directory=root)); Thread(target=srv.serve_forever,daemon=True).start()
U=f"http://127.0.0.1:{srv.server_port}/"
def ride(p,q=""):
    p.goto(U+"e5-10/ride-flow/?sesja=wazna&osoba=wraca"+q)
    for n in ("Mam już konto","Przejdź do Dzisiaj","Rozpocznij jazdę","Rozpocznij zapis"): p.get_by_role("button",name=n).click()
def ride_pause(p): ride(p); p.get_by_role("button",name="Pauza",exact=True).click()
def ride_night_pause(p): ride(p,"&tryb=noc"); p.get_by_role("button",name="Pauza",exact=True).click()
def ride_night_confirm(p): ride(p,"&tryb=noc"); p.get_by_role("button",name="Zakończ",exact=True).click()
def today(p):
    p.goto(U+"e5-10/r1-f/?sesja=wazna&osoba=wraca")
    for n in ("Mam już konto","Przejdź do Dzisiaj"): p.get_by_role("button",name=n).click()
def bridge_join(p):
    p.goto(U+"e5-program-bridge/index.html")
    for n in ("Organizator","Sprawdź publikację","Potwierdź publikację w próbce","Zawodnik · COMPETE"): p.get_by_role("button",name=n,exact=True).click()
    p.get_by_role("button",name="Zobacz zasady programu").click()
    p.get_by_role("button",name="Przejdź do zapisu").click()
def bridge_join_ok(p): bridge_join(p); p.locator("#join-check").check()
def r1d(p):
    p.goto(U+"e5-10/r1-d/?sesja=wazna")
    for n in ("Mam już konto","Przejdź do warunków"): p.get_by_role("button",name=n).click()
def r1d_ok(p): r1d(p); p.get_by_role("checkbox").first.check()
C=[("Dzisiaj · wzorzec A",today,"Rozpocznij jazdę",["default","pressed","focus"]),
   ("RIDE · Pauza",ride,"Pauza",["default","pressed","focus"]),
   ("RIDE · Zakończ",ride,"Zakończ",["default","pressed","focus"]),
   ("RIDE · Wznów",ride_pause,"Wznów",["default","pressed","focus"]),
   ("RIDE noc · Pauza",lambda p:ride(p,"&tryb=noc"),"Pauza",["default","pressed","focus"]),
   ("COMPETE · Mój wynik",lambda p:p.goto(U+"e5-program-bridge/index.html?compete"),"Mój wynik",["default","pressed","focus"]),
   ("COOPERATE · Zasady programu",lambda p:p.goto(U+"e5-program-bridge/index.html?cooperate"),"Zasady programu",["default","pressed","focus"]),
   ("Most · Potwierdź udział",bridge_join,"Potwierdź udział",["disabled"]),
   ("Most · Potwierdź udział",bridge_join_ok,"Potwierdź udział",["default","pressed","focus"]),
   ("R1-D · Potwierdź warunki (wzorzec disabled)",r1d,"Potwierdź warunki",["disabled"]),
   ("R1-D · Potwierdź warunki (wzorzec disabled)",r1d_ok,"Potwierdź warunki",["default"]),
   ("RIDE noc · Zakończ",lambda p:ride(p,"&tryb=noc"),"Zakończ",["default","pressed","focus"]),
   ("RIDE noc · Wznów",lambda p:ride_night_pause(p),"Wznów",["default","pressed","focus"]),
   ("RIDE noc · Wróć do jazdy",lambda p:ride_night_confirm(p),"Wróć do jazdy",["default","pressed","focus"]),
   ("RIDE noc · Potwierdź zakończenie",lambda p:ride_night_confirm(p),"Potwierdź zakończenie",["default","pressed","focus"])]
meta=[]
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ["CHROMIUM"],args=["--no-sandbox"])
    for i,(title,setup,name,states) in enumerate(C):
        for st in states:
            ctx=b.new_context(viewport={"width":390,"height":844},reduced_motion="reduce",device_scale_factor=2)
            p=ctx.new_page(); setup(p)
            el=p.get_by_role("button",name=name,exact=True).first
            el.scroll_into_view_if_needed(); p.evaluate("document.fonts.ready")
            if st=="focus":
                el.evaluate("e=>e.blur()")
                for _ in range(60):
                    p.keyboard.press("Tab")
                    if el.evaluate("e=>e===document.activeElement"): break
                assert el.evaluate("e=>e.matches(':focus-visible')"),(title,st)
            if st=="disabled": assert el.is_disabled()
            box=el.bounding_box()
            if st=="pressed":
                p.mouse.move(box["x"]+box["width"]/2,box["y"]+box["height"]/2); p.mouse.down()
                assert el.evaluate("e=>e.matches(':active')"),(title,st)
            p.wait_for_timeout(150)
            clip=dict(x=max(0,box["x"]-14),y=max(0,box["y"]-14),width=min(390,box["width"]+28),height=box["height"]+28)
            f=f"{i:02d}-{st}.png"; p.screenshot(path=str(out/f),clip=clip,animations="disabled",caret="hide")
            meta.append(dict(file=f,title=title,state=st))
            if st=="pressed": p.mouse.up()
            ctx.close()
    b.close()
json.dump(meta,open(out/"meta.json","w"),ensure_ascii=False,indent=1)
print(len(meta),"shots")
