"""Run from docs/design/prototypes. Real Firefox per-site zoom in a temporary profile."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from tempfile import TemporaryDirectory
from pathlib import Path
import sqlite3
import json
from playwright.sync_api import sync_playwright

paths = ['e5-10/r1-f/index.html?osoba=wraca&sesja=wazna',
         'e5-program-bridge/index.html?compete&wynik=tymczasowy',
         'e5-program-bridge/index.html?cooperate']
out = Path('evidence/hits')
out.mkdir(parents=True, exist_ok=True)
rows = []
with ThreadingHTTPServer(('127.0.0.1',0),SimpleHTTPRequestHandler) as server, sync_playwright() as pw, TemporaryDirectory() as profile:
    Thread(target=server.serve_forever,daemon=True).start()
    origin = f'http://127.0.0.1:{server.server_port}/'
    for zoom in [1,2]:
        if zoom == 2:
            db = sqlite3.connect(Path(profile)/'content-prefs.sqlite')
            with db:
                group = db.execute("INSERT INTO groups(name) VALUES ('127.0.0.1')").lastrowid
                setting = db.execute("INSERT INTO settings(name) VALUES ('browser.content.full-zoom')").lastrowid
                db.execute("INSERT INTO prefs(groupID,settingID,value,timestamp) VALUES (?,?,2.0,strftime('%s','now'))",(group,setting))
            db.close()
        browser = pw.firefox.launch_persistent_context(profile, no_viewport=True, args=['--width=780','--height=844'])
        page = browser.pages[0]
        for i,path in enumerate(paths):
            page.goto(origin+path)
            page.wait_for_function('z=>devicePixelRatio===z',arg=zoom,timeout=5000)
            if i == 0:
                target = page.get_by_role('button',name='Mam już konto',exact=True)
                target.scroll_into_view_if_needed()
                print('welcome',zoom,target.evaluate("""b=>{let r=b.getBoundingClientRect();return [r.toJSON(),document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.innerText]}"""))
                for name in ['Mam już konto','Przejdź do Dzisiaj','Filary']:
                    page.get_by_role('button',name=name,exact=True).press('Enter',timeout=4000)
            page.wait_for_function('z=>devicePixelRatio===z',arg=zoom,timeout=5000)
            page.evaluate('document.fonts.ready.then(()=>true)')
            nav = page.locator('.dash-nav')
            nav.scroll_into_view_if_needed()
            row = nav.evaluate("""n=>({width:innerWidth,ratio:devicePixelRatio,root:getComputedStyle(document.documentElement).fontSize,
                current:n.querySelector('[aria-current]').innerText,overflow:n.scrollWidth>n.clientWidth,
                buttons:[...n.querySelectorAll('button')].map(b=>{let r=b.getBoundingClientRect()
                return [r.width,r.height,b.scrollWidth<=b.clientWidth && r.left>=0 && r.right<=innerWidth]})})""")
            row['hits']=nav.evaluate('''n=>[...n.querySelectorAll('button')].map(b=>{b.scrollIntoView({block:'center',behavior:'instant'});let r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})''')
            assert all(row['hits'])
            row.update(context=i,zoom=zoom)
            rows.append(row)
            (out/'zoom.json').write_text(json.dumps(rows,indent=2))
            nav.screenshot(path=out/f'{zoom}-{i}.png')
            assert row['current']=='Filary' and not row['overflow'] and len(row['buttons'])==6
            assert all(min(w,h)>=48 and fit for w,h,fit in row['buttons'])
            assert abs(rows[i]['width']-row['width']*zoom)<=1 and rows[i]['root']==row['root']
            print('PASS',zoom,i,row['width'],row['ratio'])
        browser.close()
    server.shutdown()
