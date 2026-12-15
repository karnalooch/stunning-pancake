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
url = f"http://127.0.0.1:{server.server_port}/activity-flow/"
out = Path(__file__).resolve().parents[1] / "previews"
out.mkdir(exist_ok=True)

def home(page, fixture=""):
    page.goto(url + "?sesja=wazna&osoba=wraca" + fixture)
    page.get_by_role("button", name="Mam już konto").click()
    page.get_by_role("button", name="Przejdź do Dzisiaj").click()
def file(page):
    page.get_by_role("button", name="Dodaj aktywność").click()
    page.get_by_role("button", name="Importuj plik FIT lub GPX").click()
def history(page):
    page.get_by_role("button", name="Aktywności",exact=True).click()

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"),args=["--no-sandbox"])
    for width in (320,360,390,430,454):
        page = browser.new_page(viewport={"width":width,"height":(640 if width==320 else 844)})
        errors, traffic = [], []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("request", lambda r: traffic.append(r.url) if r.method != "GET" or urlparse(r.url).hostname != "127.0.0.1" else None)
        home(page)
        history(page)
        file(page)
        expect(page.get_by_role("heading",name="Import FIT / GPX")).to_be_focused()
        page.keyboard.press("Tab")
        expect(page.get_by_label("Format przykładu")).to_be_focused()
        page.evaluate("document.documentElement.style.fontSize = '200%'")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.evaluate("document.documentElement.style.fontSize = ''")
        if width == 390:
            page.screenshot(path=str(out / "390-import.png"),full_page=True)
        page.get_by_label("Format przykładu").select_option("GPX")
        page.get_by_role("button",name="Sprawdź import").click()
        expect(page.get_by_role("status")).to_contain_text("Próba nie została wysłana")
        page.get_by_role("checkbox").check()
        page.get_by_role("button",name="Sprawdź import").click()
        expect(page.get_by_role("heading",name="Jazda z pliku GPX")).to_be_focused()
        expect(page.get_by_text("Przyjęto · oczekuje na przetworzenie",exact=True)).to_be_visible()
        expect(page.get_by_text("Tętno: brak danych",exact=True)).to_be_visible()
        if width == 390:
            page.screenshot(path=str(out / "390-accepted.png"),full_page=True)
        page.get_by_role("button",name="Sprawdź przetworzenie").click()
        expect(page.get_by_text("Przetworzono · bez decyzji o kwalifikacji",exact=True)).to_be_visible()
        page.get_by_role("button",name="Wróć do historii").click()
        expect(page.locator('[data-entry="GPX"]')).to_have_count(1)
        file(page)
        page.get_by_label("Format przykładu").select_option("GPX")
        page.get_by_role("checkbox").check()
        page.get_by_role("button",name="Sprawdź import").click()
        expect(page.get_by_role("heading",name="Ta aktywność już istnieje")).to_be_focused()
        page.get_by_role("button",name="Pokaż istniejącą aktywność").click()
        page.get_by_role("button",name="Wróć do historii").click()
        expect(page.locator('[data-entry="GPX"]')).to_have_count(1)

        page.get_by_role("button",name="Dodaj aktywność").click()
        page.get_by_role("button",name="Dodaj wpis ręcznie").click()
        expect(page.get_by_text("Brak śladu GPS.",exact=False)).to_be_visible()
        page.get_by_role("button",name="Dodaj przykładowy wpis").click()
        expect(page.get_by_text("Pochodzenie: Wpis ręczny · L0",exact=True)).to_be_visible()
        expect(page.get_by_text("Tętno: brak danych",exact=True)).to_be_visible()
        if width == 390:
            page.screenshot(path=str(out / "390-manual.png"),full_page=True)
        page.keyboard.press("Escape")
        expect(page.locator("[data-entry=manual]")).to_have_count(1)
        expect(page.locator('[data-entry="GPX"]')).to_have_count(1)

        home(page,"&przyklad=duplikat")
        history(page)
        file(page)
        page.get_by_role("checkbox").check()
        page.get_by_role("button",name="Sprawdź import").click()
        expect(page.get_by_role("heading",name="Ta aktywność już istnieje")).to_be_focused()
        page.get_by_role("button",name="Wróć do historii").click()
        expect(page.locator('[data-entry="FIT"]')).to_have_count(1)
        home(page,"&przyklad=format")
        history(page)
        file(page)
        page.get_by_role("checkbox").check()
        page.get_by_role("button",name="Sprawdź import").click()
        expect(page.get_by_role("status")).to_contain_text("Nie rozpoznano formatu")
        page.keyboard.press("Escape")
        page.get_by_role("button",name="Wróć do historii").click()
        expect(page.locator('[data-entry="FIT"]')).to_have_count(0)
        expect(page.locator('[data-entry="archive"]')).to_have_count(1)
        home(page)
        page.get_by_role("button",name="Rozpocznij jazdę").click()
        page.get_by_role("button",name="Rozpocznij zapis").click()
        page.get_by_role("button",name="Zakończ",exact=True).click()
        page.get_by_role("button",name="Potwierdź zakończenie").click()
        page.get_by_role("button",name="Zobacz w historii").click()
        expect(page.get_by_role("heading",name="Aktywności")).to_be_focused()
        expect(page.locator('[data-entry="ride"]')).to_have_count(1)
        expect(page.locator('[data-entry="archive"]')).to_have_count(1)
        page.locator('[data-entry="ride"]').get_by_role("button").click()
        expect(page.get_by_role("heading",name="Jazda testowa")).to_be_focused()
        page.get_by_role("button",name="Wróć do historii").click()
        expect(page.locator('[data-entry="ride"]')).to_have_count(1)
        assert not errors and not traffic, (errors, traffic)
        page.close()
        print(f"PASS {width}px · P1–P5, FIT/GPX/manual, brak POST i odczytu pliku")
    browser.close()
server.shutdown()
