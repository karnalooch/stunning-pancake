"""DS02-T02 · every var(--av-*) used by an entry page resolves on :root (tokens.css loaded first)."""
import os
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[2]
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args): pass
# Served over HTTP: file:// stylesheets hide cssRules from scripts.
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=root))
Thread(target=server.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{server.server_port}/"
entries = ["e5-10/index.html", "e5-10/r1/index.html", "e5-10/r1-b/index.html", "e5-10/r1-c/index.html",
           "e5-10/r1-d/index.html", "e5-10/r1-e/index.html", "e5-10/r1-f/index.html", "e5-10/ride-flow/index.html",
           "e5-10/activity-flow/index.html", "e5-operations/index.html", "e5-program-bridge/index.html"]
JS = """() => {
  const used = new Set(), sheets = [...document.styleSheets];
  for (const s of sheets) for (const r of s.cssRules) for (const m of r.cssText.matchAll(/var\\((--av-[\\w-]+)\\)/g)) used.add(m[1]);
  const cs = getComputedStyle(document.documentElement);
  const first = document.querySelector('link[rel=stylesheet]');
  return {used:[...used], missing:[...used].filter(n => !cs.getPropertyValue(n).trim()),
          first: first && first.getAttribute('href')};
}"""
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"), args=["--no-sandbox"])
    page = browser.new_page()
    total = 0
    for entry in entries:
        page.goto(base + entry)
        r = page.evaluate(JS)
        assert r["first"] and r["first"].endswith("shared/tokens.css"), (entry, r["first"])
        assert not r["missing"], (entry, r["missing"])
        total += len(r["used"])
        print("PASS", entry, len(r["used"]), "tokens")
    assert total > 0
    browser.close()
server.shutdown()
