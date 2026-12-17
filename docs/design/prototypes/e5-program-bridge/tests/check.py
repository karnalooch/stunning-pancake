from functools import partial
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from urllib.parse import urlparse
import os

from playwright.sync_api import sync_playwright, expect

here = Path(__file__).resolve().parents[1]
server = ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory=here.parent))
Thread(target=server.serve_forever,daemon=True).start()
url=f"http://127.0.0.1:{server.server_port}/{here.name}/"
out=here/"previews"
out.mkdir(exist_ok=True)
def role(page,name):
    page.get_by_role("button",name=name,exact=True).click()
def publish(page):
    role(page,"Organizator")
    page.get_by_role("button",name="Sprawdź publikację").click()
    expect(page.get_by_role("heading",name="Kontrola publikacji")).to_be_focused()
    page.get_by_role("button",name="Potwierdź publikację w próbce").click()
    expect(page.get_by_role("heading",name="Program opublikowany w symulacji")).to_be_focused()
def details(page, perspective="Zawodnik · COMPETE"):
    role(page,perspective)
    page.get_by_role("button",name="Zobacz zasady programu").click()
    expect(page.get_by_role("heading",name="Klubowe kilometry")).to_be_focused()
def tab_stops(page,count):
    """Press Tab `count` times from the focused heading; return [(name, focus-visible, outline-visible)]."""
    probe="""e=>{const s=getComputedStyle(e);
        return [e.getAttribute('aria-label')||e.textContent.trim()||e.type||e.tagName,
                e.matches(':focus-visible'),
                (s.outlineStyle!=='none'&&parseFloat(s.outlineWidth)>0)||s.boxShadow!=='none']}"""
    stops=[]
    for _ in range(count):
        page.keyboard.press("Tab")
        stops.append(page.evaluate(f"()=>({probe})(document.activeElement)"))
    return stops
def assert_tab_order(page,expected):
    """DS02 audit gap: Tab reaches the controls in this order and each stop shows a visible keyboard focus."""
    page.locator("main h1").focus()
    stops=tab_stops(page,len(expected))
    assert [s[0] for s in stops]==expected, stops
    assert all(s[1] and s[2] for s in stops), ("focus not visible",stops)
    # Shift+Tab walks the same stops backwards and focus stays visible.
    back=[]
    for _ in range(len(expected)-1):
        page.keyboard.press("Shift+Tab")
        back.append(page.evaluate("()=>{const e=document.activeElement,s=getComputedStyle(e);return [e.getAttribute('aria-label')||e.textContent.trim()||e.type||e.tagName,e.matches(':focus-visible')&&((s.outlineStyle!=='none'&&parseFloat(s.outlineWidth)>0)||s.boxShadow!=='none')]}"))
    assert [b[0] for b in back]==expected[-2::-1] and all(b[1] for b in back), ("shift+tab",back)
def join(page,ver="V2"):
    page.get_by_role("button",name="Przejdź do zapisu").click()
    expect(page.get_by_role("heading",name="Zapis do programu")).to_be_focused()
    expect(page.get_by_role("button",name="Potwierdź udział")).to_be_disabled()
    # DS02-P02: the inactive state is visibly distinct (flat face, no shadow) and outside the tab order.
    look="b=>{const s=getComputedStyle(b);return [s.backgroundImage,s.backgroundColor,s.boxShadow,s.color,b.tabIndex,b.matches(':disabled')]}"
    off=page.get_by_role("button",name="Potwierdź udział").evaluate(look)
    assert off[0]=="none" and off[2]=="none" and off[5], off
    # Disabled confirm is skipped by Tab; checkbox -> Nie teraz -> Wróć do listy.
    assert_tab_order(page,["checkbox","Nie teraz","Wróć do listy"])
    page.get_by_role("checkbox",name=f"Chcę wziąć udział według zasad {ver}").check()
    on=page.get_by_role("button",name="Potwierdź udział").evaluate(look)
    assert on[0]!="none" and on[2]!="none" and on[3]!=off[3] and not on[5], on
    # Once enabled, confirm joins the tab order between the checkbox and Nie teraz.
    assert_tab_order(page,["checkbox","Potwierdź udział","Nie teraz"])
    page.get_by_role("button",name="Potwierdź udział").click()
def result(page):
    page.get_by_role("button",name="Zobacz mój wynik").click()
    expect(page.get_by_role("heading",name="Mój wynik")).to_be_focused()
def no_program(page):
    expect(page.get_by_text("Brak dostępnych programów",exact=True)).to_be_visible()
    expect(page.get_by_text("Klubowe kilometry",exact=False)).to_have_count(0)
    expect(page.get_by_role("button",name="Zobacz mój wynik")).to_have_count(0)
def fit(page):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"),args=["--no-sandbox"])
    for width in (320,360,390,430,454):
        page=browser.new_page(viewport={"width":width,"height":844})
        page.set_default_timeout(2500)
        page.goto(url+"?cooperate")
        nav=page.locator(".dash-nav")
        expect(nav.locator(".rail button")).to_have_count(5)
        expect(nav.locator(":scope > button")).to_have_text("Mapa")
        assert nav.evaluate("""n => {
            const tabs=[...n.querySelectorAll('button')]
            const box=n.getBoundingClientRect()
            return Math.abs(box.bottom-innerHeight)<20 &&
              tabs.every(t=>t.clientHeight>=48 && t.scrollWidth<=t.clientWidth &&
                Math.abs(t.getBoundingClientRect().top-tabs[0].getBoundingClientRect().top)<5 &&
                t.clientHeight < 75)
        }""")
        for tab in ("Dzisiaj","Aktywności","Organizacje","Konto","Mapa","Filary"):
            role(page,tab)
            expect(nav.locator('[aria-current="page"]')).to_have_text(tab)
        role(page,"Wróć do celu")
        if width==390:
            page.locator("main").screenshot(path=str(out/"390-cooperate.png"))
        role(page,"Filary")
        role(page,"COOPERATE · Współpracuj")
        page.add_style_tag(content="html{font-size:200%}")
        fit(page)
        expect(page.locator("progress")).to_have_attribute("value","760")
        expect(page.locator(".done")).to_have_count(3)
        role(page,"Zasady programu")
        fit(page)
        role(page,"Mój udział")
        fit(page)
        page.locator("[data-action=correction]").focus()
        page.keyboard.press("Enter")
        expect(page.locator("h1")).to_be_focused()
        for _ in range(2):
            expect(page.locator(".distance")).to_have_text("20 km")
            role(page,"Wróć do celu")
            expect(page.locator("progress")).to_have_attribute("value","740")
            expect(page.locator(".done")).to_have_count(2)
            expect(page.locator(".qualify")).to_contain_text("10 km")
            role(page,"Mój udział")
        role(page,"Filary")
        role(page,"COMPETE · Rywalizuj")
        expect(page.locator("h1")).to_have_text("Klasyfikacja OPEN")
        for case,value in [("brak","Brak danych"),("zero","0 km"),("prywatny","40 km"),("utrata","40 km")]:
            page.goto(url+"?cooperate&przyklad="+case)
            expect(page.locator(".own strong")).to_have_text(value)
            if case=="prywatny":
                expect(page.locator("progress")).to_have_count(0)
                expect(page.locator("main")).not_to_contain_text("760")
            if case=="utrata":
                role(page,"Mój udział")
                no_program(page)
                expect(page.locator("main")).not_to_contain_text("km")
        page.close()
        print("PASS COOPERATE",width)
    for width in (320,360,390,430,454):
        page=browser.new_page(viewport={"width":width,"height":844})
        for query,position in (("",0),("&wynik=tymczasowy",2),("&wynik=tymczasowy&wartosc=zero",3),("&wynik=finalny",2)):
            page.goto(url+"?compete"+query)
            expect(page.locator("h1")).to_have_text("Klasyfikacja OPEN")
            assert "MET-01" not in page.locator("main").inner_text()
            role(page,"Filary")
            role(page,"Wróć do klasyfikacji")
            expect(page.locator(".mine")).to_have_count(int(bool(position)))
            if position:
                expect(page.locator(f"li:nth-child({position})")).to_contain_text("Ty")
                expect(page.locator(".board")).to_contain_text("V1" if "finalny" in query else "V2")
            if width==390 and query=="&wynik=tymczasowy":
                page.locator("main").screenshot(path=str(out/"390-compete.png"))
            page.add_style_tag(content="html{font-size:200%}")
            fit(page)
            if position:
                page.locator("[data-action=appeal]").focus()
                page.keyboard.press("Enter")
                expect(page.locator("h1")).to_be_focused()
                expect(page.locator("h1")).to_have_text("Pomoc i własna sprawa")
                fit(page)
                role(page,"Wróć do klasyfikacji")
                role(page,"Zasady programu · V2")
                result(page)
                role(page,"Klasyfikacja OPEN")
            else:
                expect(page.locator("[data-action=appeal]")).to_have_count(0)
        page.goto(url+"?compete&wynik=tymczasowy&przyklad=utrata")
        role(page,"Odwołaj się od wyniku")
        expect(page.locator("main")).not_to_contain_text("km")
        page.close()
        print("PASS COMPETE",width)
    for width,height in ((320,700),(390,844),(960,740),(1280,800)):
        page=browser.new_page(viewport={"width":width,"height":height})
        errors,traffic=[],[]
        page.on("pageerror",lambda e: errors.append(str(e)))
        page.on("request",lambda r: traffic.append(r.url) if r.method!="GET" or urlparse(r.url).hostname!="127.0.0.1" else None)
        page.goto(url)
        role(page,"Zawodnik · COMPETE")
        no_program(page)
        role(page,"Organizator")
        page.get_by_role("button",name="Sprawdź publikację").click()
        role(page,"Zawodnik · Organizacja")
        no_program(page)
        role(page,"Organizator")
        page.get_by_role("button",name="Potwierdź publikację w próbce").click()
        expect(page.get_by_role("heading",name="Program opublikowany w symulacji")).to_be_focused()
        details(page)
        rules=page.locator("main dl").inner_text()
        details(page,"Zawodnik · Organizacja")
        assert page.locator("main dl").inner_text()==rules
        page.keyboard.press("Tab")
        expect(page.get_by_role("button",name="Przejdź do zapisu")).to_be_focused()
        page.evaluate("document.documentElement.style.fontSize = '200%'")
        fit(page)
        page.evaluate("document.documentElement.style.fontSize = ''")
        join(page)
        expect(page.get_by_text("Udział potwierdzony",exact=True)).to_be_visible()
        expect(page.get_by_text("Członkostwo bez zmian.",exact=False)).to_be_visible()
        expect(page.get_by_role("button",name="Przejdź do zapisu")).to_have_count(0)
        if width==390:
            page.screenshot(path=str(out/"390-joined.png"),full_page=True)
        result(page)
        expect(page.get_by_text("Brak wyniku",exact=True)).to_be_visible()
        role(page,"Organizator")
        expect(page.get_by_text("Potwierdzony udział w symulacji: 1.",exact=True)).to_be_visible()
        expect(page.get_by_text("Mój wynik",exact=True)).to_have_count(0)

        page.goto(url+"?przyklad=wersja")
        publish(page)
        details(page)
        join(page)
        expect(page.get_by_text("Zasady mają nową wersję",exact=True)).to_be_visible()
        expect(page.get_by_text("Udział potwierdzony",exact=True)).to_have_count(0)
        expect(page.get_by_role("button",name="Zobacz mój wynik")).to_have_count(0)
        assert page.locator("main dl").get_by_text("V3",exact=True).count()==1
        if width==390:
            page.screenshot(path=str(out/"390-new-version.png"),full_page=True)
        join(page,"V3")
        expect(page.get_by_text("Twoje zgłoszenie dotyczy V3.",exact=False)).to_be_visible()

        page.goto(url+"?przyklad=nieznany")
        publish(page)
        details(page)
        join(page)
        page.get_by_role("button",name="Sprawdź status zgłoszenia").click()
        expect(page.get_by_text("Nadal brak potwierdzenia.",exact=False)).to_be_visible()
        expect(page.get_by_role("button",name="Przejdź do zapisu")).to_have_count(0)
        expect(page.get_by_role("button",name="Zobacz mój wynik")).to_have_count(0)

        page.goto(url+"?przyklad=utrata&wynik=finalny")
        publish(page)
        details(page)
        join(page)
        no_program(page)
        role(page,"Zawodnik · Organizacja")
        no_program(page)
        page.goto(url+"?przyklad=brak-prawa")
        publish(page)
        role(page,"Zawodnik · COMPETE")
        no_program(page)

        page.goto(url+"?wynik=tymczasowy&wartosc=zero")
        publish(page)
        details(page)
        join(page)
        result(page)
        expect(page.get_by_text("Wynik tymczasowy",exact=True)).to_be_visible()
        expect(page.get_by_text("0,0 km",exact=False)).to_be_visible()
        expect(page.get_by_text("Brak wyniku",exact=True)).to_have_count(0)
        page.goto(url+"?wynik=finalny")
        publish(page)
        details(page)
        join(page)
        result(page)
        expect(page.get_by_text("Wynik finalny · historia",exact=True)).to_be_visible()
        expect(page.get_by_text("V1 · zapis historyczny",exact=True)).to_be_visible()
        expect(page.locator("main").get_by_text("V2",exact=True)).to_have_count(0)
        if width==390:
            page.screenshot(path=str(out/"390-history.png"),full_page=True)
        fit(page)
        assert not errors and not traffic, (errors,traffic)
        page.close()
        print(f"PASS {width}px · J1–J6, dwa wejścia, prawa/wersja/wynik, bez POST")
    browser.close()
server.shutdown()
