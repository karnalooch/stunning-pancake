"""DS03-T02 · no local component definitions outside shared/components.css.

Static check (no browser). A rule outside components.css, tokens.css and navigation.css (DS-01) fails when
 - its selector names a component (button, input, select, summary, details, progress, or one of the component classes below), and
 - it declares an appearance property (colour, background, border, radius, shadow, font, outline, cursor, opacity, accent-color, filter, text-decoration, appearance).
Layout properties (margin, padding, width, display, grid, flex, position, transform, gap, text-align...) stay allowed in screen sheets.
Allowed exceptions are listed in ALLOWED with their DS03-T02 register id (README, "Rejestr odstępstw").
Also checks that every prototype page except the first-run intro loads components.css right after tokens.css and declares its profile.
Run from docs/design/prototypes: python e5-10/shared/components_check.py"""
import re
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[2]

ELEMENTS = r"button|input|select|summary|details|textarea"
CLASSES = (r"primary|secondary|tile|card|ride-chip|badge|notice|registration-status|ride-status|ride-confirm|field-error|"
           r"ride-speed|document|pillars|access-link|bridge-back|av-[\w-]+")
COMPONENT = re.compile(rf"(?<![\w.#\[:-])({ELEMENTS})(?![\w-])|\.({CLASSES})(?![\w-])")
APPEARANCE = re.compile(r"^(color|background(-[a-z]+)?|border(-[a-z-]+)?|box-shadow|font(-[a-z-]+)?|accent-color|opacity|cursor|outline(-[a-z-]+)?|"
                        r"text-decoration(-[a-z-]+)?|filter|appearance)$")
SKIP = {"tokens.css", "components.css", "navigation.css"}  # navigation.css: DS-01, frozen

# (file relative to prototypes, selector regex, register id)
ALLOWED = [
    ("e5-10/first.css", r".*", "E-01"),            # first-run intro: #intro scope, absolute shell, tester panel
    ("e5-10/index.html <style>", r".*", "E-01"),   # shell + tester panel (L09), not product UI
]

def strip(text):
    return re.sub(r"/\*.*?\*/", "", text, flags=re.S)

def rules(text):
    """Yield (selector, {prop: value}) for every style rule, descending into @media/@container/@supports."""
    text = strip(text)
    text = re.sub(r"@font-face\s*\{[^}]*\}", "", text)
    pos, n = 0, len(text)
    def block(start):
        depth, i = 1, start
        while i < n and depth:
            depth += {"{": 1, "}": -1}.get(text[i], 0)
            i += 1
        return i
    out = []
    def parse(seg):
        i = 0
        while i < len(seg):
            j = seg.find("{", i)
            if j < 0: break
            head = seg[i:j].strip()
            depth, k = 1, j + 1
            while k < len(seg) and depth:
                depth += {"{": 1, "}": -1}.get(seg[k], 0)
                k += 1
            body = seg[j + 1:k - 1]
            if head.startswith("@"):
                if head.startswith(("@media", "@container", "@supports", "@layer")): parse(body)
            else:
                decls = {}
                for d in body.split(";"):
                    if ":" in d:
                        p, v = d.split(":", 1)
                        decls[p.strip().lower()] = v.strip()
                out.append((" ".join(head.split()), decls))
            i = k
    parse(text)
    return out

def violations(label, text):
    found = []
    for selector, decls in rules(text):
        for one in selector.split(","):
            subject = re.split(r"[\s>+~]+", one.strip())[-1]  # last compound: the element that is styled
            if COMPONENT.search(subject): break
        else:
            continue
        props = sorted(p for p in decls if APPEARANCE.match(p))
        if props: found.append((label, selector, props))
    return found

def allowed(label, selector):
    for f, rx, ident in ALLOWED:
        if f == label and re.fullmatch(rx, selector): return ident
    return None

# self-test: a local component definition must be reported, a layout-only override must not
bad = violations("x.css", ".card{background:red} .tile{margin:0}  button:disabled{opacity:.5} @media(x){#a select{border:0}}")
assert [v[1] for v in bad] == [".card", "button:disabled", "#a select"], bad
assert not violations("x.css", ".card{margin:0;padding:1px;display:grid} .primary:after{transform:none}")

sheets = []
for css in sorted(root.glob("e5-*/**/*.css")):
    if css.name in SKIP or "tests" in css.parts: continue
    sheets.append((css.relative_to(root).as_posix(), css.read_text(encoding="utf-8")))
html = (root / "e5-10/index.html").read_text(encoding="utf-8")
sheets.append(("e5-10/index.html <style>", html[html.index("<style>"):html.index("</style>")]))

failures, used = [], set()
for label, text in sheets:
    for _, selector, props in violations(label, text):
        ident = allowed(label, selector)
        if ident: used.add(ident)
        else: failures.append(f"{label}: {selector} -> {', '.join(props)}")
for label, rx, ident in ALLOWED:  # an allowed exception that no longer matches anything must be removed
    if not any(l == label and re.fullmatch(rx, s) for l, text in sheets if l == label for _, s, _ in violations(l, text)):
        failures.append(f"stale exception {ident}: {label} {rx}")

# pages: profile and sheet order
PAGES = {"app": ["e5-10/r1/index.html", "e5-10/r1-b/index.html", "e5-10/r1-c/index.html", "e5-10/r1-d/index.html", "e5-10/r1-e/index.html",
                 "e5-10/r1-f/index.html", "e5-10/ride-flow/index.html", "e5-10/activity-flow/index.html"],
         "ops": ["e5-operations/index.html", "e5-program-bridge/index.html"]}
for profile, pages in PAGES.items():
    for page in pages:
        text = (root / page).read_text(encoding="utf-8")
        sheets_in_page = re.findall(r'<link rel="stylesheet" href="([^"]+)"', text)
        if not re.search(rf'<html[^>]*data-av="(?:[\w ]* )?{profile}(?: [\w ]*)?"', text):
            failures.append(f'{page}: missing <html data-av="{profile}">')
        if len(sheets_in_page) < 2 or not sheets_in_page[0].endswith("shared/tokens.css") or not sheets_in_page[1].endswith("shared/components.css"):
            failures.append(f"{page}: tokens.css then components.css must be the first two stylesheets, got {sheets_in_page[:2]}")

if failures:
    print("FAIL local component definitions outside shared/components.css:")
    for f in failures: print("  ", f)
    sys.exit(1)
print(f"PASS {len(sheets)} sheets, no local component definitions; allowed exceptions {sorted(used)}; "
      f"{sum(len(p) for p in PAGES.values())} pages load components.css")
