"""DS02 audit R2 - night pressed-button edge contrast, measured from rendered pixels (Chromium).

Usage: python -I measure_pressed_edge.py <prototypes-dir> <out.json>   (env CHROMIUM = browser executable, optional)
Measures idle and :active (mouse held) Pauza and Zakoncz in RIDE night mode at 390x844, 320x640 and 320x640 with
html font-size 200%. Edge = the first pixel of the button border found by a one-row pixel scan; contrast = WCAG
relative-luminance ratio edge:page background. Also reports the computed border width and the CSS rules that
set it (CDP matched styles). Read-only: changes no styles.
"""
import sys, os, json, base64
from functools import partial
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright

class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
root = Path(sys.argv[1]); out = Path(sys.argv[2])
srv = ThreadingHTTPServer(("127.0.0.1", 0), partial(Q, directory=root)); Thread(target=srv.serve_forever, daemon=True).start()
U = f"http://127.0.0.1:{srv.server_port}/e5-10/ride-flow/?sesja=wazna&osoba=wraca&tryb=noc"
def lum(c):
    f = lambda v: (v/255)/12.92 if v/255 <= .04045 else (((v/255)+.055)/1.055)**2.4
    return .2126*f(c[0]) + .7152*f(c[1]) + .0722*f(c[2])
def cr(a, b):
    x, y = lum(a), lum(b); return round((max(x, y)+.05)/(min(x, y)+.05), 2)
DECODE = """async b64 => {const i=new Image();i.src='data:image/png;base64,'+b64;await i.decode();
 const c=document.createElement('canvas');c.width=i.width;c.height=1;const g=c.getContext('2d');g.drawImage(i,0,0);
 const d=g.getImageData(0,0,i.width,1).data;const o=[];for(let x=0;x<i.width;x++)o.push([d[x*4],d[x*4+1],d[x*4+2]]);return o}"""
res = []
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"), args=["--no-sandbox"])
    dec = b.new_page()
    for label, vp, zoom in (("390x844", (390, 844), False), ("320x640", (320, 640), False), ("320x640+font200", (320, 640), True)):
        for name in ("Pauza", "Zakończ"):
            p = b.new_page(viewport={"width": vp[0], "height": vp[1]})
            p.goto(U)
            for n in ("Mam już konto", "Przejdź do Dzisiaj", "Rozpocznij jazdę", "Rozpocznij zapis"): p.get_by_role("button", name=n).click()
            if zoom: p.evaluate("document.documentElement.style.fontSize='200%'")
            el = p.get_by_role("button", name=name, exact=True); el.scroll_into_view_if_needed()
            if name == "Pauza" and label == "390x844":
                cdp = p.context.new_cdp_session(p); cdp.send("DOM.enable"); cdp.send("CSS.enable")
                doc = cdp.send("DOM.getDocument")["root"]["nodeId"]
                nid = cdp.send("DOM.querySelector", {"nodeId": doc, "selector": ".ride-actions button"})["nodeId"]
                m = cdp.send("CSS.getMatchedStylesForNode", {"nodeId": nid})["matchedCSSRules"]
                bw = [{"selector": r["rule"]["selectorList"]["text"], "origin": r["rule"]["origin"], "source": (r["rule"].get("style", {}).get("styleSheetId")),
                       "props": [f"{q['name']}:{q['value']}" for q in r["rule"]["style"]["cssProperties"] if q["name"].startswith("border") and q.get("value")]}
                      for r in m if any(q["name"].startswith("border") and q.get("value") for q in r["rule"]["style"]["cssProperties"])]
                res.append({"kind": "border-rules", "note": "matched rules touching border, in cascade order (last wins unless specificity/!important)", "rules": bw,
                            "computed_border_top_width": el.evaluate("b=>getComputedStyle(b).borderTopWidth"), "dpr": p.evaluate("devicePixelRatio")})
            bb = el.bounding_box(); y = round(bb["y"] + bb["height"]/2)
            for state in ("idle", "pressed"):
                if state == "pressed":
                    p.mouse.move(bb["x"]+bb["width"]/2, bb["y"]+bb["height"]/2); p.mouse.down(); p.wait_for_timeout(150)
                else:
                    p.mouse.move(0, 0)
                x0 = max(0, int(bb["x"])-8)
                png = p.screenshot(clip={"x": x0, "y": y, "width": 16, "height": 1})
                row = dec.evaluate(DECODE, base64.b64encode(png).decode())
                if state == "pressed": p.mouse.move(0, 0); p.mouse.up()
                bg = row[0]
                # edge = pixel at the button's left border: first pixel whose luminance exceeds the surrounding rows' halo
                idx = next((i for i in range(len(row)-1) if x0+i >= int(bb["x"])), 8)
                edge = max(row[max(0, idx-1):idx+3], key=lambda c: abs(lum(c)-lum(bg)))
                res.append({"viewport": label, "button": name, "state": state, "bg": bg, "edge": edge, "edge_vs_bg": cr(edge, bg),
                            "row": ['#%02x%02x%02x' % tuple(c) for c in row], "threshold": 3.0, "meets_3_1": cr(edge, bg) >= 3.0,
                            "computed_border_top_width": el.evaluate("b=>getComputedStyle(b).borderTopWidth")})
            p.close()
    b.close()
out.write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8", newline="\n")
for r in res:
    if "viewport" in r: print(r["viewport"], r["button"], r["state"], "edge", r["edge"], "bg", r["bg"], r["edge_vs_bg"], "OK" if r["meets_3_1"] else "BELOW 3:1", r["computed_border_top_width"])
    else: print(json.dumps(r, ensure_ascii=False))
