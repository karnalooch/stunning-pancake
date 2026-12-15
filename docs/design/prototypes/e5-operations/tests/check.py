from functools import partial
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from urllib.parse import urlparse
import os

from playwright.sync_api import sync_playwright, expect

here = Path(__file__).resolve().parents[1]
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=here.parent))
Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/{here.name}/"
out = here / "previews"
out.mkdir(exist_ok=True)

def review(page, query=""):
    page.goto(url + query)
    expect(page.get_by_role("heading",name="Programy")).to_be_visible()
    page.get_by_role("button",name="Otwórz wersję roboczą").click()
    expect(page.get_by_role("heading",name="Wersja robocza")).to_be_focused()
    expect(page.get_by_text("V1",exact=True)).to_be_visible()
    page.get_by_role("button",name="Sprawdź publikację").click()
    expect(page.get_by_role("heading",name="Kontrola publikacji")).to_be_focused()
    expect(page.get_by_role("list",name="Bieżący kontekst operacji")).to_contain_text("Organizacja testowa A")
    expect(page.get_by_role("list",name="Bieżący kontekst operacji")).to_contain_text("Jazda klubowa")
    expect(page.get_by_role("list",name="Bieżący kontekst operacji")).to_contain_text("V2 · robocza")
    expect(page.get_by_role("heading",name="Publikacja potwierdzona")).to_have_count(0)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"),args=["--no-sandbox"])
    for width,height in ((1280,800),(960,740),(390,844)):
        page=browser.new_page(viewport={"width":width,"height":height})
        errors, traffic=[],[]
        page.on("pageerror",lambda e: errors.append(str(e)))
        page.on("request",lambda r: traffic.append(r.url) if r.method != "GET" or urlparse(r.url).hostname != "127.0.0.1" else None)
        review(page)
        if width==1280:
            page.screenshot(path=str(out / "1280-review.png"),full_page=True)
        page.keyboard.press("Tab")
        expect(page.get_by_role("button",name="Potwierdź w symulacji")).to_be_focused()
        page.evaluate("document.documentElement.style.fontSize = '200%'")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.evaluate("document.documentElement.style.fontSize = ''")
        page.keyboard.press("Enter")
        expect(page.get_by_role("heading",name="Publikacja potwierdzona")).to_be_focused()
        expect(page.get_by_text("V2 obowiązuje w symulacji",exact=True)).to_be_visible()
        expect(page.get_by_text("V1 pozostaje w historii.",exact=False)).to_be_visible()
        page.get_by_role("button",name="Wróć do programów").click()
        expect(page.get_by_text("Obowiązuje V2",exact=True)).to_be_visible()
        page.get_by_label("Organizacja").select_option("empty-org")
        expect(page.get_by_role("heading",name="Brak programów w tym zakresie")).to_be_visible()
        expect(page.get_by_text("Jazda klubowa",exact=False)).to_have_count(0)
        expect(page.get_by_role("button",name="Sprawdź publikację")).to_have_count(0)

        review(page,"?przyklad=utrata")
        page.get_by_role("button",name="Potwierdź w symulacji").click()
        expect(page.get_by_role("heading",name="Brak dostępu")).to_be_focused()
        expect(page.get_by_text("Jazda klubowa",exact=False)).to_have_count(0)
        expect(page.get_by_role("button",name="Potwierdź w symulacji")).to_have_count(0)
        if width==1280:
            page.screenshot(path=str(out / "1280-denied.png"),full_page=True)
        page.get_by_label("Organizacja").select_option("empty-org")
        expect(page.get_by_role("heading",name="Brak programów w tym zakresie")).to_be_visible()
        expect(page.get_by_role("option",name="Wybierz zakres")).to_be_disabled()

        review(page,"?przyklad=konflikt")
        page.get_by_role("button",name="Potwierdź w symulacji").click()
        expect(page.get_by_role("heading",name="Nie opublikowano")).to_be_focused()
        expect(page.get_by_text("Wersja V1 nadal obowiązuje.",exact=False)).to_be_visible()
        if width==1280:
            page.screenshot(path=str(out / "1280-conflict.png"),full_page=True)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not errors and not traffic, (errors, traffic)
        page.close()
        print(f"PASS {width}px · O1–O5, klawiatura i tekst 200%, bez POST")
    browser.close()
server.shutdown()
