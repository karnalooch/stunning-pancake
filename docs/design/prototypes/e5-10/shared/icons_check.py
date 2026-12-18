"""DS04-T02 · jedno źródło ikon i dostępność ikon.

Statycznie: znak `<svg` występuje tylko w shared/icons.js; każdy szablon <svg> tam ma aria-hidden="true"; każde użycie
avIcon('x') wskazuje ikonę z katalogu. W przeglądarce (Chromium): na ekranie Dzisiaj (R1-F, aktywności, RIDE) i w moście
każda <svg> jest aria-hidden, stoi w przycisku z widoczną etykietą albo aria-label (ikona nie jest jedynym nośnikiem znaczenia),
a przycisk z samą ikoną musi mieć aria-label.
Uruchomienie z docs/design/prototypes: python e5-10/shared/icons_check.py   (CHROMIUM opcjonalnie)"""
import os
import re
import sys
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread

root = Path(__file__).resolve().parents[2]
fail = []

def bad(msg):
    fail.append(msg)
    print("FAIL", msg)

icons_js = root / "e5-10/shared/icons.js"
src = icons_js.read_text(encoding="utf-8")
catalog = set(re.findall(r"^\s*'?([\w-]+)'?:\s*'M", src, flags=re.M))
if len(catalog) < 10:
    bad(f"katalog ikon: znaleziono {len(catalog)} nazw, oczekiwano co najmniej 10")
templates = re.findall(r"<svg\b[^>]*>", src)
if len(templates) != 1 or 'aria-hidden="true"' not in templates[0]:
    bad("icons.js: oczekiwano jednego szablonu <svg aria-hidden=\"true\">")

used = set()
for f in sorted(root.rglob("*")):
    rel = f.relative_to(root).as_posix()
    if f.suffix not in {".js", ".html", ".css"} or "/previews/" in rel or "/tests/" in rel or f == icons_js:
        continue
    text = f.read_text(encoding="utf-8")
    if re.search(r"<svg\b|<symbol\b", text):
        bad(f"{rel}: lokalna ikona (<svg) poza shared/icons.js")
    for name in re.findall(r"avIcon\(\s*'([^']+)'", text):
        used.add(name)
        if name not in catalog:
            bad(f"{rel}: avIcon('{name}') poza katalogiem")
    # pary [etykieta, nazwa ikony] w tablicach nawigacji i filarów
    for name in re.findall(r"\[\s*'[^']+'\s*,\s*(?:'[\w-]+'\s*,\s*)?'([\w-]+)'\s*\]", text):
        if name in catalog:
            used.add(name)
unused = catalog - used
if unused:
    bad("ikony katalogu bez użycia: " + ", ".join(sorted(unused)))

CHECK = """() => [...document.querySelectorAll('svg')].map(s => {
  const b = s.closest('button, a');
  const label = b ? [...b.childNodes].filter(n => n.nodeType === 3 || (n.nodeType === 1 && n.tagName !== 'svg' && n.tagName !== 'SVG')).map(n => n.textContent).join('').trim() : '';
  return {hidden: s.getAttribute('aria-hidden') === 'true', hasButton: !!b, label, aria: b ? (b.getAttribute('aria-label') || '') : ''}
})"""

def audit(page, where, minimum):
    items = page.evaluate(CHECK)
    if len(items) < minimum:
        bad(f"{where}: {len(items)} ikon, oczekiwano co najmniej {minimum}")
    for i, it in enumerate(items):
        if not it["hidden"]:
            bad(f"{where}: ikona {i} bez aria-hidden")
        if it["hasButton"] and not (it["label"] or it["aria"]):
            bad(f"{where}: ikona {i} jest jedynym nośnikiem znaczenia przycisku (brak etykiety i aria-label)")
    print(f"{where}: {len(items)} ikon")

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=root))
Thread(target=server.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{server.server_port}/"

from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"), args=["--no-sandbox"])
    for entry in ("e5-10/r1-f/", "e5-10/activity-flow/", "e5-10/ride-flow/"):
        page = browser.new_page(viewport={"width": 390, "height": 844})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(base + entry + "?sesja=wazna&osoba=wraca")
        page.get_by_role("button", name="Mam już konto").click()
        page.get_by_role("button", name="Przejdź do Dzisiaj").click()
        page.get_by_role("button", name="Rozpocznij jazdę").wait_for()
        audit(page, entry + " Dzisiaj", 11)  # 6 zakładek, 4 filary, przycisk jazdy
        if errors:
            bad(f"{entry}: błędy strony {errors}")
        page.close()
    for query, minimum in (("", 0), ("?compete", 7), ("?cooperate", 7)):
        page = browser.new_page(viewport={"width": 390, "height": 844})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(base + "e5-program-bridge/" + query)
        audit(page, "most" + query, minimum)
        if errors:
            bad(f"most{query}: błędy strony {errors}")
        page.close()
    browser.close()

print("icons check:", "FAIL" if fail else "PASS", f"(katalog {len(catalog)} ikon)")
sys.exit(1 if fail else 0)
