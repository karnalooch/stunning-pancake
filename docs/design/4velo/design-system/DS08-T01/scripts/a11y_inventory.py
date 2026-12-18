"""DS08-T01 · spis dostępności prototypów (lokalne narzędzie QA, sam pomiar, bez naprawiania).

  python a11y_inventory.py --root DIR_PROTOTYPES --axe PATH/axe.min.js --out FILE.json

Dla każdej sceny z DS06-T02/scripts/state_shots.py (14 scen) i każdej strony startowej (11 stron) przy 390 px oraz 320 px z tekstem 200 %:
  axe       axe.run() (reguły, wpływ, liczba węzłów, selektor) = baza 28 par scen (14 × 2 konfiguracje)
  controls  elementy interaktywne: rola, nazwa (przybliżona: aria-label/labelledby/label/alt/tekst/title), rozmiar pola dotyku (44/48 px), disabled
  tab       kolejność Tab (do 80 kroków, bez pułapki), pierścień fokusu: styl, grubość, odstęp, kolor, kontrast wobec tła pod pierścieniem
  zoom      brak przewijania poziomego przy 320 px z tekstem 200 %
Zegar zatrzymany, `reduce`, dane syntetyczne. Pierścień fokusu: z DOM (styl, grubość, odstęp, kolor); kontrast wobec tła z pikseli (zrzut wokół pola),
gdy dostępny Pillow: `px_outer` = pierścień vs piksel tuż za pierścieniem, `px_inner` = pierścień vs piksel między polem a pierścieniem (lub wnętrze pola przy odstępie ≤ 0);
bez Pillow (CI) tylko DOM i kontrast wobec jednolitego tła przodka. Cel dotyku: większe z pola i jego etykiety. Wynik nie jest deklaracją zgodności WCAG ani pomiarem na urządzeniu.
Kod 1 przy naruszeniach axe, brakującej nazwie, pułapce Tab, przewijaniu poziomym albo (--ring) pierścieniu innym niż wspólny 3 px / odstęp 2 px / kontrast ≥ 3:1.
"""
import sys, io, json, argparse
from functools import partial
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright
try:
    from PIL import Image
except ImportError:  # CI: bez pikseli
    Image = None

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "DS06-T02" / "scripts"))
from state_shots import SCENES, Q  # noqa: E402

PAGES = ["e5-10/index.html", "e5-10/r1/index.html", "e5-10/r1-b/index.html", "e5-10/r1-c/index.html", "e5-10/r1-d/index.html",
         "e5-10/r1-e/index.html", "e5-10/r1-f/index.html", "e5-10/ride-flow/index.html", "e5-10/activity-flow/index.html",
         "e5-program-bridge/index.html", "e5-operations/index.html"]
CONFIGS = (("w390-t100", 390, 100), ("w320-t200", 320, 200))

COLLECT = r"""() => {
  const SEL = 'a[href],button,input:not([type=hidden]),select,textarea,summary,[tabindex]:not([tabindex="-1"]),[role=button],[role=link]';
  const vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && !e.closest('[hidden],[inert]') && !(e.closest('details:not([open])') && !(e.tagName === 'SUMMARY' && e.parentElement === e.closest('details:not([open])'))); };
  const role = e => e.getAttribute('role') || ({A:'link',BUTTON:'button',SELECT:'combobox',TEXTAREA:'textbox',SUMMARY:'button',
    INPUT:({checkbox:'checkbox',radio:'radio',submit:'button',button:'button'})[e.type] || 'textbox'})[e.tagName] || e.tagName.toLowerCase();
  const name = e => { const t = x => (x || '').replace(/\s+/g, ' ').trim();
    if (e.getAttribute('aria-label')) return t(e.getAttribute('aria-label'));
    const lb = e.getAttribute('aria-labelledby'); if (lb) return t(lb.split(/\s+/).map(i => document.getElementById(i)?.textContent).join(' '));
    if (e.labels && e.labels.length) return t([...e.labels].map(l => l.textContent).join(' '));
    const img = e.querySelector('img[alt]'); const txt = t(e.textContent); if (txt) return txt; if (img) return t(img.alt);
    return t(e.getAttribute('title')); };
  const key = e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.dataset && (e.dataset.action || e.dataset.id || e.dataset.ride) ? '[' + (e.dataset.action || e.dataset.id || e.dataset.ride) + ']' : '');
  window.__a11y = {vis, role, name, key};
  return [...document.querySelectorAll(SEL)].filter(vis).map(e => { const r = e.getBoundingClientRect();
    const l = e.labels && e.labels[0] ? e.labels[0].getBoundingClientRect() : null;
    return {key: key(e), role: role(e), name: name(e), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10,
            tw: Math.round(Math.max(r.width, l ? l.width : 0) * 10) / 10, th: Math.round(Math.max(r.height, l ? l.height : 0) * 10) / 10,
            disabled: e.matches(':disabled') || e.getAttribute('aria-disabled') === 'true'}; });
}"""

RING = r"""() => { const e = document.activeElement; if (!e || e === document.body) return null; const {vis, role, name, key} = window.__a11y;
  const s = getComputedStyle(e); const c = v => { const m = v.match(/[\d.]+/g); return m ? m.map(Number) : null; };
  let b = e.parentElement, bg = null, grad = false;
  while (b) { const t = getComputedStyle(b); if (t.backgroundImage !== 'none') { grad = true; break; } const k = c(t.backgroundColor); if (k && (k.length < 4 || k[3] === 1)) { bg = k.slice(0, 3); break; } b = b.parentElement; }
  const lum = k => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(k[0]) + .7152 * f(k[1]) + .0722 * f(k[2]); };
  const ring = c(s.outlineColor), w = parseFloat(s.outlineWidth) || 0, has = s.outlineStyle !== 'none' && w > 0;
  let ratio = null; if (has && bg && ring) { const a = lum(ring), d = lum(bg); ratio = Math.round((Math.max(a, d) + .05) / (Math.min(a, d) + .05) * 100) / 100; }
  const r = e.getBoundingClientRect();
  return {key: key(e), role: role(e), name: name(e), fv: e.matches(':focus-visible'), ring: has, outline: s.outlineStyle + ' ' + w + 'px', offset: parseFloat(s.outlineOffset) || 0,
          color: s.outlineColor, backdrop: grad ? 'gradient' : bg ? 'rgb(' + bg.join(',') + ')' : null, ratio, inView: r.bottom > 0 && r.top < innerHeight, whole: r.left >= 8 && r.top >= 8 && r.right <= innerWidth - 8 && r.bottom <= innerHeight - 8,
          rect: [r.left, r.top, r.width, r.height], width: w}; }"""


def lum(c):
    f = lambda v: (v / 255 / 12.92) if v / 255 <= .03928 else ((v / 255 + .055) / 1.055) ** 2.4
    return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2])


def ratio(a, b):
    x, y = lum(a), lum(b)
    return round((max(x, y) + .05) / (min(x, y) + .05), 2)


def sample(p, r):
    """Kontrast pierścienia z pikseli: pierścień vs tuż za nim i vs między polem a pierścieniem (4 boki, wartość najgorsza)."""
    x, y, w, h = r["rect"]; off, rw = r["offset"], r["width"]; pad = int(max(off, 0) + rw + 6)
    cx0, cy0 = max(0, int(x) - pad), max(0, int(y) - pad)
    clip = {"x": cx0, "y": cy0, "width": min(int(w) + 2 * pad, 2000), "height": min(int(h) + 2 * pad, 2000)}
    try: im = Image.open(io.BytesIO(p.screenshot(clip=clip, animations="disabled"))).convert("RGB")
    except Exception: return {}
    ox, oy = x - cx0, y - cy0
    def at(px, py):
        px, py = min(max(int(round(px)), 0), im.width - 1), min(max(int(round(py)), 0), im.height - 1); return im.getpixel((px, py))
    inner_ds = (off * .25, off * .75) if off > 0 else (off - 2,)   # odstęp: dwa punkty szczeliny (lepszy z nich); bez odstępu: wnętrze pola
    outs, ins = [], []
    for fx, fy, nx, ny in ((.5, 0, 0, -1), (.5, 1, 0, 1), (0, .5, -1, 0), (1, .5, 1, 0)):   # boki: środek krawędzi, normalna na zewnątrz
        bx, by = ox + fx * w, oy + fy * h
        ring = at(bx + nx * (off + rw / 2), by + ny * (off + rw / 2))
        outs.append(ratio(ring, at(bx + nx * (off + rw + 2), by + ny * (off + rw + 2))))
        ins.append(max(ratio(ring, at(bx + nx * d, by + ny * d)) for d in inner_ds))
    return {"px_outer": min(outs), "px_inner": min(ins)}


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--root", required=True); ap.add_argument("--axe", required=True); ap.add_argument("--out", required=True); ap.add_argument("--ring", action="store_true", help="wymagaj wspólnego pierścienia (DS08-P01)"); a = ap.parse_args()
    axe = Path(a.axe).read_text(encoding="utf-8")
    srv = ThreadingHTTPServer(("127.0.0.1", 0), partial(Q, directory=a.root)); Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_port}/"
    targets = [(n, u, s, "scena") for n, (u, s, _) in SCENES.items()] + [("page:" + p.split("/")[-2] if p.endswith("index.html") and "/" in p else p, p, (), "strona") for p in PAGES]
    rows, version = [], None
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=["--no-sandbox"])
        for name, url, steps, kind in targets:
            for cfg, w, z in CONFIGS:
                if kind == "strona" and cfg != "w390-t100": continue
                ctx = b.new_context(viewport={"width": w, "height": 844}, reduced_motion="reduce", locale="pl-PL"); p = ctx.new_page(); p.clock.install(time=0); p.goto(base + url)
                for st in steps:
                    k = st[0]
                    if k == "click": p.get_by_role("button", name=st[1], exact=True).click(timeout=5000)
                    elif k == "fill": p.fill(st[1], st[2])
                    elif k == "check": p.check(st[1])
                    elif k == "select": p.select_option(st[1], st[2])
                    elif k == "submit": p.eval_on_selector(st[1], "f=>f.requestSubmit()")
                    elif k == "run": p.clock.run_for(st[1])
                if z != 100: p.evaluate("z=>document.documentElement.style.fontSize=z+'%'", z)
                p.clock.run_for(50)
                controls = p.evaluate(COLLECT)
                hscroll = p.evaluate("document.documentElement.scrollWidth > innerWidth")
                tab, seen, trap = [], set(), False
                p.evaluate("(()=>{const s=document.createElement('span');s.id='__start';s.tabIndex=-1;document.body.prepend(s);s.focus()})()")
                for _ in range(80):
                    p.keyboard.press("Tab"); p.clock.run_for(30); r = p.evaluate(RING)
                    if r is None: break
                    if Image and r["ring"] and r["whole"]:
                        r.update(sample(p, r))
                        if min(r.get("px_outer", 9), r.get("px_inner", 9)) < 3:   # powtórka po ustaniu przewijania
                            p.clock.run_for(300); r2 = p.evaluate(RING)
                            if r2 and r2["key"] == r["key"] and r2["whole"]: r2.update(sample(p, r2)); r = r2
                    if r["key"] + r["name"] in seen and tab and r["key"] == tab[0]["key"] and r["name"] == tab[0]["name"]: break
                    seen.add(r["key"] + r["name"]); tab.append(r)
                else: trap = True
                p.evaluate("document.getElementById('__start')?.remove()"); p.add_script_tag(content=axe); ax = p.evaluate("axe.run()"); version = ax["testEngine"]["version"]
                tabbed = {(t["key"], t["name"]) for t in tab}
                rows.append({"scene": name, "kind": kind, "config": cfg,
                    "axe": [{"id": v["id"], "impact": v["impact"], "nodes": len(v["nodes"]), "target": v["nodes"][0]["target"]} for v in ax["violations"]],
                    "controls": controls,
                    "no_name": [c["key"] for c in controls if not c["name"]],
                    "small_44": [c["key"] + " " + str(c["tw"]) + "x" + str(c["th"]) for c in controls if min(c["tw"], c["th"]) < 44],
                    "small_48": sum(1 for c in controls if min(c["tw"], c["th"]) < 48),
                    "not_in_tab": [c["key"] for c in controls if not c["disabled"] and (c["key"], c["name"]) not in tabbed],
                    "tab_order": tab, "tab_trap": trap, "hscroll_at_200": bool(hscroll) if z == 200 else None,
                    "ring_issues": [t["key"] for t in tab if t["inView"] and (not t["fv"] or not t["ring"] or (t["ratio"] is not None and t["ratio"] < 3))],
                    "ring_not_common": [t["key"] for t in tab if t["inView"] and (t["outline"] != "solid 3px" or t["offset"] != 2)],
                    "ring_low_px": [t["key"] for t in tab if t["inView"] and any(t.get(k) is not None and t[k] < 3 for k in ("px_outer", "px_inner"))]})
                ctx.close()
        b.close()
    sc = [r for r in rows if r["kind"] == "scena"]
    summary = {"axe": version, "pairs_scenes": len(sc), "pairs_with_axe_violations": sum(1 for r in sc if r["axe"]),
               "pages": len(rows) - len(sc), "pages_with_axe_violations": sum(1 for r in rows if r["kind"] == "strona" and r["axe"]),
               "controls_total": sum(len(r["controls"]) for r in rows), "no_name": sum(len(r["no_name"]) for r in rows),
               "tab_traps": sum(r["tab_trap"] for r in rows), "hscroll_at_200": sum(1 for r in rows if r["hscroll_at_200"]),
               "rows_with_ring_issues": sum(1 for r in rows if r["ring_issues"]), "ring_issues": sum(len(r["ring_issues"]) for r in rows),
               "ring_not_common": sum(len(r["ring_not_common"]) for r in rows), "ring_low_px": sum(len(r["ring_low_px"]) for r in rows),
               "rows_with_targets_below_44": sum(1 for r in rows if r["small_44"])}
    Path(a.out).write_text(json.dumps({"tool": "a11y_inventory.py", "summary": summary, "rows": rows}, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=1))
    bad = summary["pairs_with_axe_violations"] or summary["pages_with_axe_violations"] or summary["no_name"] or summary["tab_traps"] or summary["hscroll_at_200"]
    if a.ring: bad = bad or summary["ring_not_common"] or summary["ring_issues"] or summary["ring_low_px"]
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
