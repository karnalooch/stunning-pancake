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
url = f"http://127.0.0.1:{server.server_port}/r1-f/"
out = Path(__file__).resolve().parents[1] / "previews"
out.mkdir(exist_ok=True)
def register(page):
    page.get_by_role("button",name="Utwórz konto").click()
    for label,value in (
        ("Nazwa użytkownika","testowy"),("Adres e-mail","test@example.org"),
        ("Hasło","Fikcyjne-123"),("Powtórz hasło","Fikcyjne-123")
    ):
        page.get_by_label(label,exact=True).fill(value)
    page.get_by_role("button",name="Sprawdź rejestrację").click()

def confirm(page):
    page.get_by_role("checkbox").check()
    page.get_by_role("button",name="Potwierdź warunki").click()
def gate(page):
    expect(page.get_by_role("heading",name="Gotowy na jazdę?")).to_have_count(0)
    expect(page.get_by_role("button",name="Rozpocznij jazdę")).to_have_count(0)
def today(page):
    expect(page.get_by_role("heading",name="Gotowy na jazdę?")).to_be_focused()

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"),args=["--no-sandbox"])
    for width in (320,360,390,430,454):
        page = browser.new_page(viewport={"width":width,"height":(640 if width==320 else 844)})
        errors, traffic = [], []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("request", lambda r: traffic.append(r.url) if r.method != "GET" or urlparse(r.url).hostname != "127.0.0.1" else None)
        page.goto(url)
        register(page)
        gate(page)
        page.get_by_role("button",name="Przejdź do warunków").click()
        gate(page)
        page.get_by_role("button",name="Nie akceptuję").click()
        gate(page)
        page.get_by_role("button",name="Wróć do dokumentu").click()
        confirm(page)
        page.get_by_role("button",name="Dalej bez zgody").click()
        today(page)
        expect(page.get_by_role("button",name="Jeszcze bez przejazdów",exact=False)).to_be_visible()
        expect(page.get_by_role("button",name="COMPETE",exact=True)).to_be_visible()
        if width == 390:
            page.screenshot(path=str(out / "390-new.png"),full_page=True)
        page.keyboard.press("Tab")
        expect(page.get_by_role("button",name="Rozpocznij jazdę")).to_be_focused()
        page.evaluate("document.documentElement.style.fontSize = '200%'")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.evaluate("document.documentElement.style.fontSize = ''")
        page.get_by_role("button",name="Jeszcze bez przejazdów",exact=False).click()
        expect(page.get_by_role("heading",name="Aktywności")).to_be_focused()
        expect(page.get_by_text("Jeszcze bez przejazdów",exact=True)).to_be_visible()
        page.get_by_role("button",name="Wróć do Dzisiaj").click()
        page.get_by_role("button",name="Rozpocznij jazdę").click()
        expect(page.get_by_role("heading",name="Przygotowanie jazdy")).to_be_focused()
        expect(page.get_by_text("Próbka nie uruchamia zapisu",exact=False)).to_be_visible()
        if width == 390:
            page.screenshot(path=str(out / "390-ride-boundary.png"),full_page=True)
        page.keyboard.press("Escape")
        today(page)

        page.goto(url+"?osoba=wraca&sesja=wazna")
        page.get_by_role("button",name="Mam już konto").click()
        page.get_by_role("button",name="Przejdź do Dzisiaj").click()
        today(page)
        expect(page.get_by_role("button",name="Jazda testowa",exact=False)).to_be_visible()
        if width == 390:
            page.screenshot(path=str(out / "390-returning.png"),full_page=True)
        page.get_by_role("button",name="Jazda testowa",exact=False).click()
        expect(page.get_by_text("Jazda testowa",exact=True)).to_be_visible()
        page.get_by_role("button",name="Wróć do Dzisiaj").click()
        expect(page.get_by_role("button",name="Jazda testowa",exact=False)).to_be_visible()

        page.goto(url+"?osoba=wraca&sesja=wygasla")
        page.get_by_role("button",name="Mam już konto").click()
        expect(page.get_by_role("status")).to_contain_text("Sesja wygasła")
        gate(page)
        page.goto(url+"?wynik=login")
        register(page)
        page.get_by_role("button",name="Przejdź do logowania").click()
        expect(page.get_by_role("heading",name="Zaloguj się")).to_be_focused()
        gate(page)
        page.goto(url+"?sesja=wazna&warunki=zmiana")
        page.get_by_role("button",name="Mam już konto").click()
        page.get_by_role("button",name="Przejdź do warunków").click()
        confirm(page)
        expect(page.get_by_role("status")).to_contain_text("Wersja zmieniła się")
        expect(page.get_by_role("checkbox")).not_to_be_checked()
        gate(page)

        page.goto(url+"?sesja=wazna&powrot=oczekuje")
        page.get_by_role("button",name="Mam już konto").click()
        page.get_by_role("button",name="Przejdź do warunków").click()
        confirm(page)
        page.reload()
        page.get_by_role("button",name="Wróć do przerwanej próby").click()
        page.get_by_role("button",name="Przejdź do sprawdzenia próby").click()
        page.get_by_role("button",name="Sprawdź status").click()
        expect(page.get_by_role("status")).to_contain_text("Nadal nie ma potwierdzenia")
        gate(page)
        page.goto(url+"?sesja=wazna&powrot=potwierdzony")
        page.get_by_role("button",name="Wróć do przerwanej próby").click()
        page.get_by_role("button",name="Przejdź do sprawdzenia próby").click()
        page.get_by_role("button",name="Sprawdź status").click()
        page.get_by_role("button",name="Dalej bez zgody").click()
        today(page)

        assert not errors and not traffic, (errors, traffic)
        page.close()
        print(f"PASS {width}px · F-01–F-05, bez POST i uruchomienia zapisu")
    browser.close()
server.shutdown()
