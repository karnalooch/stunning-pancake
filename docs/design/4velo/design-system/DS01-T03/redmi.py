from playwright.sync_api import sync_playwright
from pathlib import Path
import json,os
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
 p=b.new_page()
 p.goto(Path('4VELO_DS01.html').resolve().as_uri())
 p.locator('a').first.click()
 p.locator('main').wait_for()
 p.reload()
 for name in ['Mam już konto','Przejdź do Dzisiaj']:
  p.get_by_role('button',name=name,exact=True).click(timeout=4000)
 p.evaluate('document.fonts.ready.then(()=>true)')
 rows=[]
 for w,h in [(390,844),(454,964),(510,1020),(510,780),(780,390)]:
  p.set_viewport_size(dict(width=w,height=h))
  row=p.evaluate("""()=>{let box=s=>document.querySelector(s).getBoundingClientRect(),m=box('main'),nav=box('.dash-nav'),cards=box('.pillars');return {width:innerWidth,height:innerHeight,left:m.left,right:innerWidth-m.right,main:m.width,space:nav.top-cards.bottom,below:innerHeight-m.bottom,scrollY,overflow:document.documentElement.scrollWidth>innerWidth}}""")
  print(row)
  assert row['left']==row['right'] and row['main']==min(454,w) and not row['overflow']
  rows.append(row)
 Path('redmi.json').write_text(json.dumps(rows,indent=2))
 b.close()
