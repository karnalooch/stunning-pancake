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
url = f"http://127.0.0.1:{server.server_port}/ride-flow/"
out = Path(__file__).resolve().parents[1] / "previews"
out.mkdir(exist_ok=True)

def start_page(page, fixture=""):
    page.goto(url + "?sesja=wazna&osoba=wraca" + fixture)
    page.get_by_role("button", name="Mam już konto").click()
    page.get_by_role("button", name="Przejdź do Dzisiaj").click()
    page.get_by_role("button", name="Rozpocznij jazdę").click()
    expect(page.get_by_role("heading",name="Przygotowanie jazdy")).to_be_focused()

def finish(page):
    page.get_by_role("button",name="Zakończ",exact=True).click()
    expect(page.get_by_role("heading",name="Jazda",exact=True)).to_be_visible()
    expect(page.get_by_text("Zakończyć tę sesję?",exact=False)).to_be_visible()
    page.get_by_role("button",name="Potwierdź zakończenie").click()
    expect(page.get_by_role("heading",name="Podsumowanie jazdy")).to_be_focused()

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"),args=["--no-sandbox"])
    for width in (320,360,390,430,454):
        page = browser.new_page(viewport={"width":width,"height":(640 if width==320 else 844)})
        errors, traffic = [], []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("request", lambda r: traffic.append(r.url) if r.method != "GET" or urlparse(r.url).hostname != "127.0.0.1" else None)
        start_page(page)
        expect(page.get_by_text("Dostępne pomiary",exact=False)).to_contain_text("GPS")
        page.get_by_role("button",name="Rozpocznij zapis").click()
        expect(page.get_by_text("Zapis trwa",exact=True)).to_be_visible()
        expect(page.get_by_role("navigation")).to_have_count(0)
        if width == 390:
            page.screenshot(path=str(out / "390-ride-active.png"),full_page=True)
        page.keyboard.press("Tab")
        expect(page.get_by_role("button",name="Pauza",exact=True)).to_be_focused()
        page.keyboard.press("Enter")
        expect(page.get_by_text("0,0",exact=False)).to_be_visible()
        expect(page.get_by_text("Pomiar podczas postoju",exact=True)).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.evaluate("document.documentElement.style.fontSize = '200%'")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.evaluate("document.documentElement.style.fontSize = ''")
        page.get_by_role("button",name="Zakończ",exact=True).click()
        page.get_by_role("button",name="Wróć do jazdy").click()
        expect(page.get_by_role("button",name="Wznów",exact=True)).to_be_visible()
        page.get_by_role("button",name="Wznów",exact=True).click()
        expect(page.get_by_text("Zapis trwa",exact=True)).to_be_visible()
        finish(page)
        expect(page.locator('[data-record="RIDE-DEMO-1"]')).to_have_count(1)
        expect(page.get_by_text("oczekuje na wysłanie",exact=False)).to_be_visible()
        if width == 390:
            page.screenshot(path=str(out / "390-ride-summary.png"),full_page=True)
        page.get_by_role("button",name="Zobacz w historii").click()
        expect(page.locator('[data-record="RIDE-DEMO-1"]')).to_have_count(1)
        page.get_by_role("button",name="Jazda testowa",exact=False).click()
        page.get_by_role("button",name="Sprawdź status").click()
        expect(page.get_by_text("Przyjęto · trwa przetwarzanie",exact=True)).to_be_visible()
        page.get_by_role("button",name="Sprawdź status").click()
        expect(page.get_by_text("Przetworzono",exact=True)).to_be_visible()
        page.get_by_role("button",name="Wróć do historii").click()
        expect(page.locator('[data-record="RIDE-DEMO-1"]')).to_have_count(1)
        expect(page.get_by_role("button",name="Jazda testowa · Przetworzono")).to_be_visible()
        page.get_by_role("button",name="Wróć do Dzisiaj").click()
        page.get_by_role("button",name="Aktywności",exact=True).click()
        expect(page.locator('[data-record="RIDE-DEMO-1"]')).to_have_count(1)

        start_page(page,"&start=brak")
        page.get_by_role("button",name="Rozpocznij zapis").click()
        expect(page.get_by_text("Nie udało się potwierdzić rozpoczęcia.",exact=False)).to_be_visible()
        page.get_by_role("button",name="Sprawdź stan").click()
        expect(page.get_by_role("button",name="Rozpocznij zapis")).to_have_count(0)
        expect(page.get_by_text("Zapis trwa",exact=True)).to_have_count(0)

        start_page(page,"&pomiar=brak&tryb=noc&zapis=offline")
        page.get_by_role("button",name="Rozpocznij zapis").click()
        expect(page.get_by_text("Brak sygnału GPS",exact=True)).to_be_visible()
        expect(page.get_by_text("Brak pomiaru",exact=True)).to_be_visible()
        page.get_by_role("button",name="Pauza",exact=True).click()
        expect(page.get_by_text("0,0",exact=False)).to_have_count(0)
        pause = page.get_by_role("button",name="Wznów",exact=True)
        # DS02-P03: lighter night action fill, distinct Zakończ, light steel blue keyboard focus.
        assert pause.evaluate("(b) => getComputedStyle(b).backgroundColor") == "rgb(106, 79, 55)"
        end = page.get_by_role("button",name="Zakończ",exact=True)
        assert end.evaluate("(b) => getComputedStyle(b).backgroundColor") == "rgb(101, 50, 36)"
        # Keyboard focus must be reached and visible (light steel blue, 3px, offset 2px) on both Wznów and Zakończ.
        for name, button in (("Wznów", pause), ("Zakończ", end)):
            button.evaluate("(b) => b.blur()")
            for _ in range(40):
                page.keyboard.press("Tab")
                if button.evaluate("(b) => b === document.activeElement"): break
            assert button.evaluate("(b) => b === document.activeElement"), f"{name}: Tab did not reach the button"
            focus = button.evaluate("(b) => { const s = getComputedStyle(b); return [b.matches(':focus-visible'), s.outlineColor, s.outlineStyle, s.outlineWidth, s.outlineOffset] }")
            assert focus == [True, "rgb(142, 197, 236)", "solid", "3px", "2px"], (name, focus)
            button.evaluate("(b) => b.blur()")
        if width == 390:
            page.screenshot(path=str(out / "390-ride-offline.png"),full_page=True)
        finish(page)
        page.get_by_role("button",name="Sprawdź status").click()
        expect(page.get_by_text("oczekuje na wysłanie",exact=False)).to_be_visible()
        expect(page.get_by_text("Przetworzono",exact=True)).to_have_count(0)

        start_page(page)
        page.get_by_label("Rodzaj jazdy").select_option("indoor")
        expect(page.get_by_text("tętno niedostępne",exact=False)).to_be_visible()
        page.get_by_role("button",name="Rozpocznij zapis").click()
        expect(page.get_by_text("Brak pomiaru prędkości",exact=True)).to_be_visible()
        expect(page.get_by_text("Przetworzono",exact=True)).to_have_count(0)
        assert not errors and not traffic, (errors, traffic)
        page.close()
        print(f"PASS {width}px · R1–R6, RIDE→historia, zero vs brak, bez POST")
    browser.close()
server.shutdown()
