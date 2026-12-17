"""Full Chromium site zoom via a temporary extension restricted to one test tab."""
import json, tempfile
from pathlib import Path
from threading import Thread
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

routes = ['e5-10/r1-f/index.html?osoba=wraca&sesja=wazna',
          'e5-program-bridge/index.html?compete&wynik=tymczasowy',
          'e5-program-bridge/index.html?cooperate']
out = Path('evidence/chrome-zoom')
out.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw, ThreadingHTTPServer(('127.0.0.1',0),SimpleHTTPRequestHandler) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    ext = Path(tmp)/'zoom'
    ext.mkdir()
    (ext/'manifest.json').write_text(json.dumps(dict(manifest_version=3,name='DS01 zoom',version='1.0',background={'service_worker':'worker.js'})))
    (ext/'worker.js').write_text('chrome.runtime.onInstalled.addListener(()=>{})')
    ctx = pw.chromium.launch_persistent_context(str(Path(tmp)/'profile'), channel='chromium',
        no_viewport=True,args=['--window-size=780,900',f'--disable-extensions-except={ext}',f'--load-extension={ext}'])
    worker = next(iter(ctx.service_workers),None) or ctx.wait_for_event('serviceworker',timeout=15000)
    p = ctx.pages[0]
    rows = []
    for i,route in enumerate(routes):
        p.goto(f'http://127.0.0.1:{server.server_port}/'+route)
        if not i:
            for label in ['Mam już konto','Przejdź do Dzisiaj','Filary']:
                p.get_by_role('button',name=label,exact=True).click(timeout=5000)
        for z in (1,2):
            actual=worker.evaluate("""async z=>{const [tab]=await chrome.tabs.query({active:true,lastFocusedWindow:true})
              await chrome.tabs.setZoom(tab.id,z)
              return chrome.tabs.getZoom(tab.id)}""",z)
            assert actual==z
            p.wait_for_function('z=>devicePixelRatio===z',arg=z,timeout=5000)
            nav=p.locator('.dash-nav')
            nav.screenshot(path=out/f'{i}-{z}.png')
            row=nav.evaluate("""n=>({width:innerWidth,scale:devicePixelRatio,fit:n.scrollWidth<=n.clientWidth,
              buttons:[...n.querySelectorAll('button')].map(b=>{let r=b.getBoundingClientRect()
              return [r.width,r.height,b.scrollWidth<=b.clientWidth && r.left>=0 && r.right<=innerWidth]})})""")
            rows.append(row)
            (out/'results.json').write_text(json.dumps(rows,indent=2))
            print(i,actual,row,flush=True)
            assert row['fit'] and len(row['buttons'])==6 and all(min(w,h)>=48 and fit for w,h,fit in row['buttons'])
            if z==2:
                assert abs(row['width']*2-rows[-2]['width'])<=1
    ctx.close()
    server.shutdown()
