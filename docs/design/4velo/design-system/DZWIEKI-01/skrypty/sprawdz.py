"""DZWIEKI-01: czy odsluch.html dziala. Uzycie: python skrypty/sprawdz.py <axe.min.js> [zrzut.png]  (Playwright + Chromium, jedna przegladarka, ok. 1,5 min)
Klika kazdy przycisk i mierzy sygnal na wyjsciu Web Audio. Mierzy prad w przegladarce, nie to, co slychac. Kod 1 = cos nie gra."""
import json, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
D = Path(__file__).resolve().parent.parent; P = json.loads((D/"pomiary.json").read_text(encoding="utf-8")); zle = []
def spodziewany(g):
    if g in P["obecne"]: return P["obecne"][g]["szczyt_dBTP"]
    return next(v for k, v in P.items() if k.startswith(g[0]+"-"))[g[1:]]["szczyt_dBTP"]
with sync_playwright() as pw:
    b = pw.chromium.launch(); p = b.new_page(viewport=dict(width=360, height=800), device_scale_factor=2); siec = []
    p.on("pageerror", lambda e: zle.append(f"blad JS {e}")); p.on("request", lambda r: r.url.startswith(("file:", "data:", "blob:")) or siec.append(r.url))
    p.add_init_script("""window.starty=[];const s=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(t){starty.push(t);return s.call(this,t)};navigator.vibrate=n=>{window.wibr=n;return true}""")
    p.goto((D/"odsluch.html").as_uri())
    for w in (320, 360, 412):
        p.set_viewport_size(dict(width=w, height=800))
        zle += [f"{w}: {x}" for x in p.evaluate("()=>{const o=[];if(document.documentElement.scrollWidth>innerWidth)o.push('przewijanie w bok');for(const b of document.querySelectorAll('button')){const r=b.getBoundingClientRect();if(r.height<48||r.width<48)o.push('dotyk '+b.textContent);if(b.scrollWidth>b.clientWidth+1)o.push('uciety '+b.textContent)}return o}")]
    p.set_viewport_size(dict(width=360, height=800)); p.evaluate(Path(sys.argv[1]).read_text(encoding="utf-8"))
    zle += ["axe "+v["id"] for v in p.evaluate("axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa']})")["violations"]]
    if len(sys.argv) > 2: p.screenshot(path=sys.argv[2], full_page=True)
    n = p.locator("button").count(); gralo = 0
    for i in range(n):
        q = p.locator("button").nth(i); g, j, t = q.get_attribute("data-g"), q.get_attribute("data-j"), q.inner_text()
        p.evaluate("starty.length=0"); q.click()
        if q.get_attribute("data-w"):
            if p.evaluate("[window.wibr,starty.length]") != [12, 0]: zle.append("wibracja")
            continue
        szczyt = p.evaluate("""async()=>{while(!document.querySelector('.gra'))await new Promise(r=>setTimeout(r,5));if(!window.an){an=ctx.createAnalyser();an.fftSize=32768;wyj.connect(an)}
          const a=new Float32Array(32768);let m=0;while(document.querySelector('.gra')){await new Promise(r=>setTimeout(r,100));an.getFloatTimeDomainData(a);for(const x of a)m=Math.max(m,Math.abs(x))}an.getFloatTimeDomainData(a);for(const x of a)m=Math.max(m,Math.abs(x));return 20*Math.log10(m+1e-9)}""")
        ids = [k for k in j.split(",") if k != "-"] if j else [g]; s = p.evaluate("starty"); cel = max(map(spodziewany, ids))
        ok = abs(szczyt-cel) < 1.5 and len(s) == len(ids) and all(1.4 < y-x < 3.2 for x, y in zip(s, s[1:])); gralo += ok
        if not ok: zle.append(f"{t}: {szczyt:.1f} dBFS zamiast {cel}, startow {len(s)}")
        p.wait_for_timeout(720)   # oproznia okno analizatora przed nastepnym
        p.evaluate("an.getFloatTimeDomainData(new Float32Array(32768))")
    # drugie dotkniecie zatrzymuje cala jazde
    q = p.locator(".cala").first; q.click(); p.wait_for_selector(".gra"); q.click(); p.wait_for_timeout(100)
    if p.locator(".gra").count() or p.inner_text("#stan") != "Zatrzymane.": zle.append("stop nie dziala")
    if siec: zle.append(f"siec {siec}")
    b.close()
print(f"przyciskow {n}, gra {gralo}, sama wibracja 1, zadan sieciowych {len(siec)}; problemy: {zle or 'brak'}"); sys.exit(bool(zle))
