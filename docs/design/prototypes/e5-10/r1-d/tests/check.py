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
url = f"http://127.0.0.1:{server.server_port}/r1-d/"
out = Path(__file__).resolve().parents[1] / "previews"
out.mkdir(exist_ok=True)

def start(page, fixture=""):
    page.goto(url + "?sesja=wazna" + fixture)
    page.get_by_role("button", name="Mam już konto").click()
    expect(page.get_by_role("heading", name="Sesja potwierdzona w symulacji")).to_be_visible()
    page.get_by_role("button", name="Przejdź do warunków").click()
    expect(page.get_by_role("heading", name="Warunki konta")).to_be_focused()

def accept(page, version, double=False):
    page.get_by_role("checkbox", name="Akceptuję testowe warunki konta · "+version).check()
    b = page.get_by_role("button", name="Potwierdź warunki")
    if double:
        b.evaluate("(b) => { b.click(); b.click(); }")
    else:
        b.click()

def no_access(page):
    expect(page.get_by_text("Dzisiaj",exact=True)).to_have_count(0)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"),args=["--no-sandbox"])
    for width in (320,390,454):
        page = browser.new_page(viewport={"width":width,"height":780})
        errors, traffic = [], []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("request", lambda r: traffic.append(r.url) if r.method != "GET" or urlparse(r.url).hostname != "127.0.0.1" else None)
        page.goto(url)
        page.get_by_role("button",name="Mam już konto").click()
        expect(page.get_by_role("button",name="Przejdź do warunków")).to_have_count(0)

        start(page)
        if width == 390:
            page.screenshot(path=str(out / "390-required.png"), full_page=True)
        page.keyboard.press("Tab")
        assert page.evaluate("document.activeElement.tagName") == "SUMMARY"
        page.keyboard.press("Enter")
        expect(page.get_by_text("Otwarcie nie oznacza akceptacji.",exact=False)).to_be_visible()
        expect(page.get_by_role("checkbox")).not_to_be_checked()
        expect(page.get_by_role("button",name="Potwierdź warunki")).to_be_disabled()
        page.evaluate("document.documentElement.style.fontSize = '200%'")
        no_access(page)
        page.evaluate("document.documentElement.style.fontSize = ''")
        page.get_by_role("button",name="Nie akceptuję").click()
        expect(page.get_by_role("heading",name="Krok nieukończony")).to_be_focused()
        expect(page.get_by_role("button",name="Dalej bez zgody")).to_have_count(0)
        page.get_by_role("button",name="Wróć do dokumentu").click()
        expect(page.get_by_role("checkbox")).not_to_be_checked()
        accept(page,"TEST-1",double=True)
        expect(page.get_by_role("heading",name="Dobrowolna zgoda")).to_be_focused()
        expect(page.get_by_role("checkbox")).to_have_count(0)
        if width == 390:
            page.screenshot(path=str(out / "390-optional.png"), full_page=True)
        page.get_by_role("button",name="Dalej bez zgody").click()
        expect(page.get_by_role("heading",name="Warunki potwierdzone")).to_be_focused()
        expect(page.get_by_text("Pominięto dobrowolną zgodę.",exact=False)).to_be_visible()
        no_access(page)

        start(page,"&warunki=zmiana")
        accept(page,"TEST-1",double=True)
        expect(page.get_by_role("status")).to_contain_text("Wersja zmieniła się na TEST-2")
        expect(page.get_by_role("status")).to_be_focused()
        expect(page.get_by_role("checkbox",name="Akceptuję testowe warunki konta · TEST-2")).not_to_be_checked()
        expect(page.get_by_role("button",name="Potwierdź warunki")).to_be_disabled()
        expect(page.get_by_role("heading",name="Dobrowolna zgoda")).to_have_count(0)
        if width == 390:
            page.screenshot(path=str(out / "390-version.png"), full_page=True)
        accept(page,"TEST-2")
        page.get_by_role("button",name="Zgadzam się w symulacji").click()
        expect(page.get_by_role("heading",name="Warunki potwierdzone")).to_be_focused()
        expect(page.get_by_text("Wybrano przykładową zgodę w symulacji.",exact=False)).to_be_visible()
        no_access(page)

        start(page,"&warunki=nieznany")
        accept(page,"TEST-1")
        expect(page.get_by_role("heading",name="Zapis niepotwierdzony")).to_be_focused()
        expect(page.get_by_role("button",name="Potwierdź warunki")).to_have_count(0)
        expect(page.get_by_role("heading",name="Dobrowolna zgoda")).to_have_count(0)
        no_access(page)
        page.get_by_role("button",name="Sprawdź status").click()
        expect(page.get_by_role("heading",name="Dobrowolna zgoda")).to_be_focused()
        assert not errors and not traffic, (errors, traffic)
        page.close()
        print(f"PASS {width}px · D-01–D-06, granica C→D, bez POST i ruchu zewnętrznego")
    browser.close()
server.shutdown()
