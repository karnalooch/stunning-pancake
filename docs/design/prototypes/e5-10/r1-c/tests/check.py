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
url = f"http://127.0.0.1:{server.server_port}/r1-c/"
out = Path(__file__).resolve().parents[1] / "previews"
out.mkdir(exist_ok=True)

def open_login(page, fixture=""):
    page.goto(url + fixture)
    page.get_by_role("button", name="Mam już konto").click()
    expect(page.get_by_role("heading", level=1)).to_be_focused()

def credentials(page):
    page.get_by_label("Identyfikator konta").fill("test@example.org")
    page.get_by_label("Hasło", exact=True).fill("Haslo-fikcyjne-123")

def check_no_access(page):
    expect(page.get_by_text("Dzisiaj", exact=True)).to_have_count(0)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"), args=["--no-sandbox"])
    for width in (320,390,454):
        page = browser.new_page(viewport={"width":width,"height":780})
        errors, traffic = [], []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("request", lambda r: traffic.append(r.url) if r.method != "GET" or urlparse(r.url).hostname != "127.0.0.1" else None)
        open_login(page)
        if width == 390:
            page.screenshot(path=str(out / "390-login.png"), full_page=True)
        page.keyboard.press("Tab")
        expect(page.get_by_label("Identyfikator konta")).to_be_focused()
        page.evaluate("document.documentElement.style.fontSize = '200%'")
        check_no_access(page)
        page.evaluate("document.documentElement.style.fontSize = ''")
        page.get_by_role("button",name="Sprawdź logowanie").click()
        expect(page.get_by_label("Identyfikator konta")).to_have_attribute("aria-invalid","true")
        credentials(page)
        page.locator("form").evaluate("(f)=>{f.requestSubmit();f.requestSubmit()}")
        expect(page.get_by_role("heading",name="Sesja potwierdzona w symulacji")).to_be_visible()
        check_no_access(page)

        for result, msg in (
            ("odmowa","Nie udało się zalogować. Sprawdź identyfikator i hasło."),
            ("brak","Nie udało się potwierdzić logowania. Sprawdź połączenie i spróbuj ponownie."),
            ("profil","Nie udało się potwierdzić profilu. Dostęp nie jest otwarty."),
        ):
            open_login(page, "?logowanie=" + result)
            credentials(page)
            page.locator("form").evaluate("(f)=>{f.requestSubmit();f.requestSubmit()}")
            expect(page.get_by_role("status")).to_contain_text(msg)   # DS08-P03: komunikat + przycisk „Spróbuj ponownie” w tym samym regionie
            expect(page.get_by_role("button",name="Spróbuj ponownie")).to_have_count(1)
            expect(page.get_by_label("Hasło",exact=True)).to_have_value("")
            expect(page.get_by_label("Identyfikator konta")).to_have_value("test@example.org")
            check_no_access(page)
            page.get_by_role("button",name="Spróbuj ponownie").click()
            expect(page.get_by_role("button",name="Spróbuj ponownie")).to_have_count(0)
            expect(page.get_by_label("Hasło",exact=True)).to_be_focused()
            expect(page.get_by_label("Identyfikator konta")).to_have_value("test@example.org")
            open_login(page, "?logowanie=" + result)
            credentials(page)
            page.locator("form").evaluate("(f)=>{f.requestSubmit();f.requestSubmit()}")
            expect(page.get_by_role("status")).to_contain_text(msg)
            if width == 390 and result == "brak":
                page.screenshot(path=str(out / "390-no-response.png"), full_page=True)
            credentials(page)
            page.get_by_role("button",name="Sprawdź logowanie").click()
            expect(page.get_by_role("heading",name="Sesja potwierdzona w symulacji")).to_be_visible()

        open_login(page, "?sesja=wazna")
        expect(page.get_by_role("heading",name="Sesja potwierdzona w symulacji")).to_be_visible()
        check_no_access(page)
        open_login(page, "?sesja=wygasla")
        expect(page.get_by_role("status")).to_contain_text("Sesja wygasła")
        expect(page.get_by_label("Hasło",exact=True)).to_have_value("")
        check_no_access(page)

        msgs = []
        for address in ("konto@example.org","brak-konta@example.org"):
            open_login(page, "?link=wygasly")
            page.get_by_role("button",name="Nie pamiętam hasła").click()
            expect(page.get_by_role("heading",name="Odzyskaj dostęp")).to_be_focused()
            page.get_by_label("Adres e-mail").fill(address)
            page.get_by_role("button",name="Sprawdź prośbę o reset").click()
            expect(page.get_by_role("heading", name="Sprawdź skrzynkę")).to_be_focused()
            msgs.append(page.get_by_text("Jeśli istnieje konto",exact=False).inner_text())
            check_no_access(page)
        assert msgs[0] == msgs[1]
        if width == 390:
            page.screenshot(path=str(out / "390-reset.png"), full_page=True)
        page.get_by_role("button",name="Otwórz symulowany link").click()
        expect(page.get_by_role("heading",name="Link już nie działa")).to_be_focused()
        page.get_by_role("button",name="Poproś o nowy link").click()
        page.get_by_label("Adres e-mail").fill("test@example.org")
        page.get_by_role("button",name="Sprawdź prośbę o reset").click()
        page.get_by_role("button",name="Otwórz symulowany link").click()
        page.get_by_label("Nowe hasło",exact=True).fill("Nowe-fikcyjne-123")
        page.get_by_label("Powtórz nowe hasło").fill("Nowe-fikcyjne-123")
        page.get_by_role("button",name="Sprawdź zmianę hasła").click()
        expect(page.get_by_role("heading",name="Hasło zmienione w symulacji")).to_be_focused()
        check_no_access(page)
        page.get_by_role("button",name="Wróć do logowania").click()
        expect(page.get_by_label("Hasło",exact=True)).to_have_value("")

        page.goto(url + "?wynik=login")
        page.get_by_role("button",name="Utwórz konto").click()
        page.get_by_label("Nazwa użytkownika").fill("testowy")
        page.get_by_label("Adres e-mail").fill("test@example.org")
        page.get_by_label("Hasło",exact=True).fill("Fikcyjne-123")
        page.get_by_label("Powtórz hasło",exact=True).fill("Fikcyjne-123")
        page.get_by_role("button",name="Sprawdź rejestrację").click()
        page.get_by_role("button",name="Przejdź do logowania").click()
        expect(page.get_by_role("heading",name="Zaloguj się")).to_be_focused()
        expect(page.get_by_label("Identyfikator konta")).to_have_value("")
        expect(page.get_by_label("Hasło",exact=True)).to_have_value("")
        page.get_by_role("button",name="Nie pamiętam hasła").click()
        page.keyboard.press("Escape")
        expect(page.get_by_role("heading",name="Zaloguj się")).to_be_focused()
        assert not errors and not traffic, (errors, traffic)
        page.close()
        print(f"PASS {width}px · C-01–C-06, profil, klawiatura, 200%, B→C; bez ruchu zewnętrznego")
    browser.close()
server.shutdown()
