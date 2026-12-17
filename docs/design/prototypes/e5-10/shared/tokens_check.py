"""DS02-T02 · token tiers are clean and every var(--av-*) used by an entry page resolves (tokens.css loaded first)."""
import os
import re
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

# Tier rules: BASE holds raw values only; SEMANTIC and COMPONENT hold no raw colours and
# SEMANTIC refers to BASE only. Stylesheets outside tokens.css keep no raw hex colours.
text = (root/"e5-10/shared/tokens.css").read_text(encoding="utf-8")
tiers = {"BASE": [], "SEMANTIC": [], "COMPONENT": []}
tier = None
for line in text.splitlines():
    head = re.search(r"/\* (BASE|SEMANTIC|COMPONENT)\b", line)
    if head: tier = head.group(1)
    for name, value in re.findall(r"(--av-[\w-]+):([^;]+);", line):
        tiers[tier].append((name, value))
names = {tier: {n for n, _ in items} for tier, items in tiers.items()}
HEX = re.compile(r"#[0-9a-fA-F]{3,8}\b")
assert all(tiers.values()), {k: len(v) for k, v in tiers.items()}
assert all("var(" not in v for _, v in tiers["BASE"]), "BASE must not reference tokens"
for tier in ("SEMANTIC", "COMPONENT"):
    for name, value in tiers[tier]:
        assert not HEX.search(value), (tier, name, value)
        refs = set(re.findall(r"var\((--av-[\w-]+)\)", value))
        allowed = names["BASE"] | (names["SEMANTIC"] if tier == "COMPONENT" else set())
        assert refs and refs <= allowed, (tier, name, refs - allowed)
# DS02-T03: colours, typography, spacing and radii come from tokens in every stylesheet
# and in the inline <style> of e5-10/index.html.
LEN = re.compile(r"(?<![\w.#-])-?(?:\d+\.?\d*|\.\d+)(?:rem|px|em)(?![\w%])")
PROPS = re.compile(r"^(font-size|line-height|letter-spacing|font-family|font|border-radius|(margin|padding)(-[a-z-]+)?|(row-|column-)?gap)$")
DECL = re.compile(r"(?<=[{;])\s*([a-z-]+)\s*:([^;{}]+?)(?=\s*[;}])")
sources = [c for c in sorted(root.glob("e5-*/**/*.css")) if c.name != "tokens.css" and "tests" not in c.parts]
html = (root/"e5-10/index.html").read_text(encoding="utf-8")
blocks = [(c, c.read_text(encoding="utf-8")) for c in sources]
blocks.append(("e5-10/index.html <style>", html[html.index("<style>"):html.index("</style>")]))
for where, body in blocks:
    body = re.sub(r"/\*.*?\*/", "", body, flags=re.S)
    body = re.sub(r"@font-face\s*\{[^}]*\}", "", body)
    assert not HEX.search(body), (where, HEX.search(body).group())
    for prop, value in DECL.findall(body):
        if PROPS.match(prop):
            raw = re.sub(r"var\(--av-[\w-]+\)", "", value)
            assert not LEN.search(raw) and "IS" not in raw, (where, prop, value)
# DS02 closure: scripts take colours from tokens too (no hex or named canvas colours).
for js in sorted(root.glob("e5-*/**/*.js")):
    if "tests" in js.parts: continue
    code = js.read_text(encoding="utf-8")
    assert not HEX.search(code), (js, HEX.search(code).group())
    assert not re.search(r"(fill|stroke)Style\s*=\s*['\"]", code), js
print("PASS tiers", {k: len(v) for k, v in tiers.items()})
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
