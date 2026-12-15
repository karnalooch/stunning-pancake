"""Run from the e5-10 directory; Python playwright and Chromium required."""
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from urllib.parse import urlparse
import os

from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[2]
os.chdir(root)
server = ThreadingHTTPServer(("127.0.0.1", 0), SimpleHTTPRequestHandler)
Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/r1-b/"
out = Path(__file__).resolve().parents[1] / "previews"
out.mkdir(exist_ok=True)

def fill(page, name="testowy"):
    for label, value in [
        ("Nazwa użytkownika", name), ("Adres e-mail", "test@example.org"),
        ("Hasło", "Test-tylko-123"), ("Powtórz hasło", "Test-tylko-123")
    ]:
        page.get_by_label(label, exact=True).fill(value)

def open_form(page, query=""):
    page.goto(url + query)
    expect(page.get_by_role("heading", name="Każda jazda ma znaczenie.")).to_be_visible()
    page.get_by_role("button", name="Utwórz konto").click()
    expect(page.get_by_role("heading", name="Utwórz konto")).to_be_focused()

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROMIUM"), args=["--no-sandbox"])
    for width in [320, 390, 454]:
        page = browser.new_page(viewport={"width": width, "height": 780})
        page_errors = []
        non_get = []
        page.on("pageerror", lambda e: page_errors.append(str(e)))
        page.on("request", lambda r: non_get.append(r.url) if r.method != "GET" or urlparse(r.url).hostname != "127.0.0.1" else None)
        open_form(page)
        if width == 390:
            page.screenshot(path=str(out / "390-form.png"), full_page=True)
        page.keyboard.press("Tab")
        expect(page.get_by_label("Nazwa użytkownika")).to_be_focused()
        page.evaluate("document.documentElement.style.fontSize = '200%'")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), "overflow at 200%"
        page.evaluate("document.documentElement.style.fontSize = ''")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), "overflow at 100%"
        assert page.evaluate("document.fonts.ready.then(() => document.fonts.check('16px IS'))")
        page.get_by_role("button", name="Sprawdź rejestrację").click()
        expect(page.get_by_label("Nazwa użytkownika")).to_be_focused()
        expect(page.get_by_label("Nazwa użytkownika")).to_have_attribute("aria-invalid", "true")
        page.keyboard.press("Escape")
        expect(page.get_by_role("button", name="Utwórz konto")).to_be_focused()

        for fixture, msg in [
            ("login", "Konto utworzone. Nie udało się zalogować."),
            ("profile", "Konto utworzone. Nie udało się jeszcze potwierdzić dostępu."),
            ("timeout", "Nie udało się potwierdzić, czy konto zostało utworzone."),
            ("rejected", "Sprawdź dane i spróbuj ponownie."),
            ("ok", "Symulacja zakończona: konto i profil potwierdzone. Tutaj kończy się B."),
        ]:
            open_form(page, "?wynik=" + fixture)
            fill(page)
            # Dispatch twice in one browser tick to check the UI submission lock.
            page.locator("form").evaluate("(f) => { f.requestSubmit(); f.requestSubmit(); }")
            expect(page.get_by_role("status")).to_have_text(msg)
            expect(page.get_by_text("Dzisiaj", exact=True)).to_have_count(0)
            if fixture in ("login", "profile", "timeout"):
                expect(page.locator("form")).to_be_hidden()
                if width == 390 and fixture in ("login", "timeout"):
                    page.screenshot(path=str(out / ("390-" + fixture + ".png")), full_page=True)
                page.get_by_role("button", name="Przejdź do logowania").click()
                expect(page.get_by_role("heading", name="Mam już konto")).to_be_visible()
            if fixture == "rejected":
                expect(page.get_by_label("Nazwa użytkownika")).to_be_focused()
                page.get_by_label("Nazwa użytkownika").fill("inny-test")
                page.get_by_role("button", name="Sprawdź rejestrację").click()
                expect(page.get_by_role("status")).to_contain_text("Symulacja zakończona")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not page_errors, page_errors
        assert not non_get, non_get
        page.close()
        print(f"PASS {width}px: form, keyboard, 200%, five simulated outcomes, no external traffic")
    browser.close()
server.shutdown()
