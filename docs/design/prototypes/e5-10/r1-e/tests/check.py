from functools import partial
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from urllib.parse import urlparse
import os

from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[2]
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=root))
Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/r1-e/"
out = Path(__file__).resolve().parents[1] / "previews"
out.mkdir(exist_ok=True)

def go_conditions(page):
    page.get_by_role("button", name="Mam już konto").click()
    expect(page.get_by_role("heading",name="Sesja potwierdzona w symulacji")).to_be_visible()
    page.get_by_role("button", name="Przejdź do warunków").click()
    expect(page.get_by_role("heading",name="Warunki konta")).to_be_focused()

def start_interrupted(page, fixture):
    page.goto(url + "?sesja=wazna&powrot=" + fixture)
    go_conditions(page)
    page.get_by_role("checkbox").check()
    page.get_by_role("button",name="Potwierdź warunki").click()
    expect(page.get_by_role("status")).to_contain_text("Sprawdzam potwierdzenie")
    page.get_by_role("button",name="Wróć później").click()
    expect(page.get_by_role("heading",name="Każda jazda ma znaczenie.")).to_be_visible()
    page.reload()
    page.get_by_role("button",name="Wróć do przerwanej próby").click()
    expect(page.get_by_role("heading",name="Sesja potwierdzona w symulacji")).to_be_visible()
    page.get_by_role("button",name="Przejdź do sprawdzenia próby").click()
    expect(page.get_by_role("heading",name="Przerwana próba")).to_be_focused()
    expect(page.get_by_role("button",name="Potwierdź warunki")).to_have_count(0)

def bounded(page):
    expect(page.get_by_text("Dzisiaj",exact=True)).to_have_count(0)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"),args=["--no-sandbox"])
    for width in (320,360,390,430,454):
        page = browser.new_page(viewport={"width":width,"height":780})
        errors, traffic = [], []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("request", lambda r: traffic.append(r.url) if r.method != "GET" or urlparse(r.url).hostname != "127.0.0.1" else None)
        page.goto(url)
        page.get_by_role("button",name="Poznaj 4VELO").click()
        page.get_by_role("button",name="EXPLORE",exact=False).click()
        expect(page.get_by_role("heading",name="Odkrywaj miejsca")).to_be_visible()
        page.get_by_role("button",name="Przerwij i wróć później").click()
        page.reload()
        expect(page.get_by_role("heading",name="Każda jazda ma znaczenie.")).to_be_visible()
        if width == 390:
            page.screenshot(path=str(out / "390-guide.png"), full_page=True)
        page.get_by_role("button",name="Wznów przewodnik").click()
        expect(page.get_by_role("heading",name="Odkrywaj miejsca")).to_be_focused()
        page.get_by_role("button",name="Pomiń przewodnik").click()
        expect(page.get_by_role("button",name="Poznaj 4VELO")).to_be_focused()
        page.get_by_role("button",name="Utwórz konto").click()
        expect(page.get_by_role("heading",name="Utwórz konto")).to_be_visible()

        start_interrupted(page,"oczekuje")
        if width == 390:
            page.screenshot(path=str(out / "390-recovery.png"), full_page=True)
        page.keyboard.press("Tab")
        expect(page.get_by_role("button",name="Sprawdź status")).to_be_focused()
        page.evaluate("document.documentElement.style.fontSize = '200%'")
        bounded(page)
        page.evaluate("document.documentElement.style.fontSize = ''")
        page.keyboard.press("Enter")
        expect(page.get_by_role("status")).to_contain_text("Nadal nie ma potwierdzenia")
        expect(page.get_by_role("heading",name="Dobrowolna zgoda")).to_have_count(0)
        bounded(page)

        page.goto(url + "?sesja=wygasla&powrot=oczekuje")
        page.get_by_role("button",name="Wróć do przerwanej próby").click()
        expect(page.get_by_role("status")).to_contain_text("Sesja wygasła")
        expect(page.get_by_role("button",name="Sprawdź status")).to_have_count(0)

        page.goto(url + "?sesja=wazna&powrot=potwierdzony")
        page.get_by_role("button",name="Wróć do przerwanej próby").click()
        page.get_by_role("button",name="Przejdź do sprawdzenia próby").click()
        page.get_by_role("button",name="Sprawdź status").click()
        expect(page.get_by_role("heading",name="Dobrowolna zgoda")).to_be_focused()
        page.get_by_role("button",name="Dalej bez zgody").click()
        bounded(page)
        page.get_by_role("button",name="Wróć do powitania").click()
        expect(page.get_by_role("button",name="Wróć do przerwanej próby")).to_have_count(0)

        # Hard reload while an operation is pending, without the explicit pause action.
        page.goto(url + "?sesja=wazna&powrot=zmiana")
        go_conditions(page)
        page.get_by_role("checkbox").check()
        page.get_by_role("button",name="Potwierdź warunki").click()
        page.reload()
        page.get_by_role("button",name="Wróć do przerwanej próby").click()
        page.get_by_role("button",name="Przejdź do sprawdzenia próby").click()
        page.get_by_role("button",name="Sprawdź status").click()
        expect(page.get_by_role("status")).to_contain_text("Aktualna wersja to TEST-2")
        expect(page.get_by_role("checkbox",name="Akceptuję testowe warunki konta · TEST-2")).not_to_be_checked()
        expect(page.get_by_role("button",name="Potwierdź warunki")).to_be_disabled()
        if width == 390:
            page.screenshot(path=str(out / "390-current.png"), full_page=True)
        bounded(page)

        page.get_by_role("checkbox").check()
        page.get_by_role("button",name="Potwierdź warunki").click()
        expect(page.get_by_role("heading",name="Dobrowolna zgoda")).to_be_focused()
        bounded(page)

        page.add_init_script('Object.defineProperty(window,"sessionStorage",{get(){throw Error("unavailable")}})')
        page.goto(url + "?sesja=wazna&powrot=oczekuje")
        expect(page.get_by_role("button",name="Wróć do przerwanej próby")).to_have_count(0)
        go_conditions(page)
        page.get_by_role("checkbox").check()
        page.get_by_role("button",name="Potwierdź warunki").click()
        expect(page.get_by_role("status")).to_contain_text("Nie rozpoczęto próby")
        expect(page.get_by_role("button",name="Wróć później")).to_have_count(0)
        assert not errors and not traffic, (errors, traffic)
        page.close()
        print(f"PASS {width}px · E-01–E-06, sesja wygasła, twarde odświeżenie, bez POST")
    browser.close()
server.shutdown()
