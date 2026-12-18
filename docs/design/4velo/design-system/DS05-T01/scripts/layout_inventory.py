"""DS05-T01 · layout inventory of docs/design/prototypes (no prototype is changed by this script).

  layout_inventory.py [--prototypes DIR] [--out FILE]        write the static inventory (deterministic, no timestamps)
  layout_inventory.py --check [--prototypes DIR] [--out FILE]  exit 1 when FILE differs from a fresh scan (CI drift check, ignoring line numbers and the matrix)
  layout_inventory.py --matrix [--prototypes DIR] [--out FILE] add the measured screen x width x text-zoom matrix
                                                              (needs Playwright + Chromium; local evidence, not run in CI)

Static part: <meta viewport>, env(safe-area-*), container-type, @media/@container breakpoints, layout declarations
with their units, and the list of relative layout values that are not tokens yet (L11, input for DS05-T02).
Matrix part: for every entry screen and width 320/360/390/454/768/1280 at text zoom 100 % and 200 %, whether the
page scrolls horizontally. Synthetic prototype data only.
"""
import sys, re, json, hashlib, argparse
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEFAULT_PROTO = HERE.parents[3] / "prototypes"
DEFAULT_OUT = HERE.parent / "layout-inventory.json"
LAYOUT = re.compile(r"^(width|min-width|max-width|height|min-height|max-height|padding(-[a-z]+)?|margin(-[a-z]+)?|gap|row-gap|column-gap|"
                    r"inset(-[a-z]+)?|top|left|right|bottom|flex(-basis)?|grid-template-columns|grid-template-rows|aspect-ratio|"
                    r"container-type|position)$")
REL = re.compile(r"(\d*\.?\d+)(cqw|cqi|cqh|cqb|cqmin|cqmax|svh|svw|dvh|dvw|lvh|lvw|vh|vw|vmin|vmax|%)")
UNITS = ["cqw", "cqi", "cqh", "cqb", "svh", "dvh", "lvh", "vh", "vw", "vmin", "vmax", "rem", "em", "px", "%", "ch"]
SKIP = {"evidence", "previews", "assets", "node_modules"}
ENTRIES = {  # same entry points as the DS03-T02 harness
    "intro": "e5-10/index.html", "r1": "e5-10/r1/index.html", "r1b": "e5-10/r1-b/index.html",
    "r1c": "e5-10/r1-c/index.html?sesja=wazna", "r1d": "e5-10/r1-d/index.html?sesja=wazna&osoba=wraca",
    "r1e": "e5-10/r1-e/index.html?sesja=wazna&osoba=wraca", "r1f": "e5-10/r1-f/index.html?sesja=wazna&osoba=wraca",
    "ride": "e5-10/ride-flow/index.html?sesja=wazna&osoba=wraca", "activity": "e5-10/activity-flow/index.html?sesja=wazna&osoba=wraca",
    "bridge-compete": "e5-program-bridge/index.html?compete", "bridge-cooperate": "e5-program-bridge/index.html?cooperate",
    "ops": "e5-operations/index.html",
}
TODAY = ["Mam już konto", "Przejdź do Dzisiaj"]
EXTRA_STATES = {"r1f-today": ("r1f", TODAY), "ride-today": ("ride", TODAY), "activity-today": ("activity", TODAY)}
WIDTHS = [(320, 740), (360, 740), (390, 844), (454, 964), (768, 1024), (1280, 800)]


def source_files(proto):
    for p in sorted(proto.rglob("*")):
        if p.is_file() and p.suffix in (".css", ".html") and not (SKIP & set(p.relative_to(proto).parts)):
            yield p


def scan(proto):
    inv = {"viewport": [], "safe_area": [], "container_type": [], "breakpoints": [], "units": {}, "relative_layout_values": []}
    unit_count = {u: 0 for u in UNITS}
    for f in source_files(proto):
        rel = f.relative_to(proto).as_posix()
        in_style = f.suffix == ".css"
        for n, line in enumerate(f.read_text(encoding="utf-8").splitlines(), 1):
            if f.suffix == ".html":
                if "<style" in line: in_style = True
                m = re.search(r'<meta[^>]+name="viewport"[^>]*>', line)
                if m: inv["viewport"].append({"file": rel, "line": n, "tag": m.group(0)})
            if "env(safe-area-inset" in line:
                inv["safe_area"].append({"file": rel, "line": n, "uses": sorted(set(re.findall(r"safe-area-inset-[a-z]+", line))),
                                         "fallback": bool(re.search(r"env\(safe-area-inset-[a-z]+\s*,", line))})
            for m in re.finditer(r"@(media|container)\s*([^{]+)\{", line):
                inv["breakpoints"].append({"file": rel, "line": n, "at": m.group(1), "query": m.group(2).strip()})
            if in_style:
                for m in re.finditer(r"([a-z-]+)\s*:\s*([^;{}]+)", line):
                    prop, val = m.group(1), m.group(2).strip()
                    if prop == "container-type": inv["container_type"].append({"file": rel, "line": n, "value": val})
                    if not LAYOUT.match(prop) or prop in ("position", "container-type"): continue
                    for u in UNITS:
                        unit_count[u] += len(re.findall(r"(?<![\w-])-?\d*\.?\d+" + re.escape(u) + r"(?![a-z%])", val))
                    if REL.search(val):
                        inv["relative_layout_values"].append({"file": rel, "line": n, "property": prop, "value": val,
                                                              "token": "var(--av-" in val})
            if f.suffix == ".html" and "</style" in line: in_style = False
    inv["units"] = {u: c for u, c in unit_count.items() if c}
    inv["relative_layout_values_total"] = len(inv["relative_layout_values"])
    inv["relative_layout_values_by_file"] = {}
    for r in inv["relative_layout_values"]:
        inv["relative_layout_values_by_file"][r["file"]] = inv["relative_layout_values_by_file"].get(r["file"], 0) + 1
    inv["html_files_without_viewport"] = sorted(
        f.relative_to(proto).as_posix() for f in source_files(proto)
        if f.suffix == ".html" and not any(v["file"] == f.relative_to(proto).as_posix() for v in inv["viewport"]))
    inv["viewport_fit_cover"] = sum("viewport-fit=cover" in v["tag"] for v in inv["viewport"])
    return inv


def matrix(proto):
    from functools import partial
    from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
    from threading import Thread
    from playwright.sync_api import sync_playwright

    class Q(SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    srv = ThreadingHTTPServer(("127.0.0.1", 0), partial(Q, directory=str(proto)))
    Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_port}/"
    states = {k: (v, []) for k, v in ENTRIES.items()}
    for k, (e, clicks) in EXTRA_STATES.items(): states[k] = (ENTRIES[e], clicks)
    rows = []
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=["--no-sandbox"])
        for name, (url, clicks) in sorted(states.items()):
            for w, h in WIDTHS:
                for zoom in (100, 200):
                    p = b.new_page(viewport={"width": w, "height": h})
                    p.goto(base + url)
                    for c in clicks: p.get_by_role("button", name=c, exact=True).click(timeout=5000)
                    if zoom != 100: p.evaluate("z=>document.documentElement.style.fontSize=z+'%'", zoom)
                    p.evaluate("document.fonts.ready"); p.wait_for_timeout(100)
                    m = p.evaluate("""() => { const d = document.documentElement
                      return {scrollWidth: d.scrollWidth, clientWidth: d.clientWidth, bodyScrollWidth: document.body.scrollWidth,
                        overflowX: d.scrollWidth > d.clientWidth, height: d.scrollHeight} }""")
                    rows.append({"screen": name, "width": w, "text_zoom": zoom, **m})
                    p.close()
        b.close()
    over = [r for r in rows if r["overflowX"]]
    return {"method": "Playwright 1.62.0 Chromium, text zoom = html font-size 100%/200%; browser zoom is covered by ds01-zoom.py",
            "states": len(rows), "horizontal_overflow": len(over), "overflow_list": [
                {k: r[k] for k in ("screen", "width", "text_zoom", "scrollWidth", "clientWidth")} for r in over], "rows": rows}


def canon(x):
    """Drop line numbers (a rebase of unrelated edits must not turn the drift check red) and the measured matrix."""
    if isinstance(x, dict): return {k: canon(v) for k, v in x.items() if k not in ("line", "matrix")}
    if isinstance(x, list): return [canon(v) for v in x]
    return x


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--prototypes", default=str(DEFAULT_PROTO)); ap.add_argument("--out", default=str(DEFAULT_OUT))
    ap.add_argument("--check", action="store_true"); ap.add_argument("--matrix", action="store_true")
    a = ap.parse_args()
    proto, out = Path(a.prototypes), Path(a.out)
    inv = {"scope": "docs/design/prototypes (*.css, *.html <style>); DS05-T01, no prototype changed by this script", "static": scan(proto)}
    if a.matrix:
        inv["matrix"] = matrix(proto)
        text = json.dumps(inv, ensure_ascii=False, indent=1) + "\n"
        out.write_text(text, encoding="utf-8", newline="\n")
        print(f"matrix: {inv['matrix']['states']} states, {inv['matrix']['horizontal_overflow']} with horizontal overflow")
        return
    keep = json.loads(out.read_text(encoding="utf-8")) if out.exists() else {}
    if "matrix" in keep: inv["matrix"] = keep["matrix"]  # measured part is regenerated only with --matrix
    text = json.dumps(inv, ensure_ascii=False, indent=1) + "\n"
    if a.check:
        ok = out.exists() and canon(json.loads(out.read_text(encoding="utf-8"))) == canon(inv)
        print("layout inventory:", "UP TO DATE" if ok else f"DRIFT, regenerate with: python {Path(__file__).name}")
        sys.exit(0 if ok else 1)
    out.write_text(text, encoding="utf-8", newline="\n")
    s = inv["static"]
    print(f"viewport tags {len(s['viewport'])} (viewport-fit=cover: {s['viewport_fit_cover']}), env(safe-area) {len(s['safe_area'])}, "
          f"container-type {len(s['container_type'])}, breakpoints {len(s['breakpoints'])}, relative values {s['relative_layout_values_total']}")


if __name__ == "__main__":
    main()
