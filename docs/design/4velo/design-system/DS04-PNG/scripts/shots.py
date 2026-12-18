#!/usr/bin/env python3
"""DS04-PNG: zrzuty ekranów prototypów do dowodów przed/po (lokalnie, nie w CI).

  python shots.py PROTOTYPES_DIR OUT_DIR      # zapisuje PNG + shots.json (nazwa -> sha256)
  python shots.py --compare A_DIR B_DIR --stage ID --decisions "D08,D01-odstępstwo" [--json wynik.json]

Stany: 17 ekranów jak w layout_check.py + ride-day (ten sam ekran RIDE w dzień, para do nocy), szerokości 320 i 1280 px,
tekst 100 % i 200 % (font-size html). Zrzut = cała strona (full page), dane syntetyczne prototypów.
Porównanie: nazwa po nazwie, sha256 pikseli; różne = zmiana zamierzona (przypisana do decyzji etapu), równe = identyczne (porządek 1:1)."""
import argparse, hashlib, json
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread

TODAY = ("Mam już konto", "Przejdź do Dzisiaj")
S = "?sesja=wazna&osoba=wraca"
STATES = {
    "intro": ("e5-10/index.html", ()), "r1": ("e5-10/r1/index.html", ()), "r1b": ("e5-10/r1-b/index.html", ()),
    "r1c": ("e5-10/r1-c/index.html?sesja=wazna", ()), "r1d": ("e5-10/r1-d/index.html" + S, ()),
    "r1e": ("e5-10/r1-e/index.html" + S, ()), "r1f": ("e5-10/r1-f/index.html" + S, ()),
    "r1f-today": ("e5-10/r1-f/index.html" + S, TODAY),
    "r1f-filary": ("e5-10/r1-f/index.html" + S, TODAY + ("Filary",)),
    "ride": ("e5-10/ride-flow/index.html" + S, ()),
    "ride-today": ("e5-10/ride-flow/index.html" + S, TODAY),
    "ride-day": ("e5-10/ride-flow/index.html" + S, TODAY + ("Rozpocznij jazdę",)),
    "ride-night": ("e5-10/ride-flow/index.html" + S + "&tryb=noc", TODAY + ("Rozpocznij jazdę",)),
    "activity": ("e5-10/activity-flow/index.html" + S, ()),
    "activity-today": ("e5-10/activity-flow/index.html" + S, TODAY),
    "bridge-compete": ("e5-program-bridge/index.html?compete", ()),
    "bridge-cooperate": ("e5-program-bridge/index.html?cooperate", ()),
    "ops": ("e5-operations/index.html", ()),
}
SIZES = {"waski": (320, 740), "szeroki": (1280, 800)}
ZOOM = {"t100": "100%", "t200": "200%"}


class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


def capture(root, out):
    from playwright.sync_api import sync_playwright
    out.mkdir(parents=True, exist_ok=True)
    srv = ThreadingHTTPServer(("127.0.0.1", 0), partial(Q, directory=root))
    Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_port}/"
    res = {}
    with sync_playwright() as pw:
        br = pw.chromium.launch(args=["--no-sandbox"])
        for name, (url, clicks) in STATES.items():
            for sz, (w, h) in SIZES.items():
                for z, fs in ZOOM.items():
                    pg = br.new_page(viewport={"width": w, "height": h}, device_scale_factor=1)
                    pg.goto(base + url)
                    for c in clicks:
                        pg.get_by_role("button", name=c, exact=True).first.click()
                    pg.add_style_tag(content=f"html{{font-size:{fs} !important}}")
                    pg.wait_for_timeout(250)
                    key = f"{name}__{sz}__{z}"
                    png = pg.screenshot(full_page=True)
                    (out / f"{key}.png").write_bytes(png)
                    res[key] = hashlib.sha256(png).hexdigest()
                    pg.close()
        br.close()
    (out / "shots.json").write_text(json.dumps(res, indent=1, sort_keys=True), encoding="utf-8")
    print(f"{len(res)} zrzutów w {out}")


def compare(a, b, stage, decisions, jout):
    ja = json.loads((a / "shots.json").read_text(encoding="utf-8"))
    jb = json.loads((b / "shots.json").read_text(encoding="utf-8"))
    changed = sorted(k for k in jb if ja.get(k) != jb[k])
    same = sorted(k for k in jb if ja.get(k) == jb[k])
    r = {"stage": stage, "decisions": [d for d in decisions.split(",") if d], "from": str(a.name), "to": str(b.name),
         "total": len(jb), "changed_intended": changed, "identical_1to1": same}
    print(f"{stage}: zmienione zamierzone {len(changed)} ({decisions}), identyczne {len(same)}, razem {len(jb)}")
    if jout:
        Path(jout).write_text(json.dumps(r, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("a"); ap.add_argument("b"); ap.add_argument("--compare", action="store_true")
    ap.add_argument("--stage", default=""); ap.add_argument("--decisions", default=""); ap.add_argument("--json")
    n = ap.parse_args()
    if n.compare: compare(Path(n.a), Path(n.b), n.stage, n.decisions, n.json)
    else: capture(Path(n.a), Path(n.b))
