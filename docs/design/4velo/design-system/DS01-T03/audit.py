from playwright.sync_api import sync_playwright
from pathlib import Path
import os,json
rows=[]
with sync_playwright() as pw:
 for engine in ['chromium','firefox']:
  browser=getattr(pw,engine).launch(executable_path=os.getenv(engine.upper()))
  for w,h in [(390,844),(844,390),(320,640)]:
   for i in range(3):
    page=browser.new_page(viewport=dict(width=w,height=h),has_touch=True,offline=True)
    page.set_default_timeout(4500)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.goto(Path('4VELO_DS01.html').resolve().as_uri())
    page.locator('a').nth(i).tap()
    if not i:
     for label in ['Mam już konto','Przejdź do Dzisiaj','Filary']:
      page.get_by_role('button',name=label,exact=True).tap()
    nav=page.locator('.dash-nav')
    nav.wait_for()
    page.evaluate('document.fonts.ready.then(()=>true)')
    if engine=='chromium' and w==390:
     page.screenshot(path=f'screen{i}.png',full_page=True)
    row=nav.evaluate("""n=>({fonts:[...document.fonts].filter(f=>f.status=='loaded').length,assets:[...document.images].every(i=>i.naturalWidth>0),height:document.documentElement.scrollHeight,fit:document.documentElement.scrollWidth<=innerWidth,clear:n.getBoundingClientRect().top>=n.previousElementSibling.getBoundingClientRect().bottom-1})""")
    row.update(engine=engine,width=w,context=i)
    if w==390:
     page.add_script_tag(path=os.environ['AXE'])
     row['axe']=page.evaluate("""async()=>{const r=await axe.run('.dash-nav');return {version:axe.version,passed:r.passes.length,violations:r.violations.map(v=>v.id),manual:r.incomplete.map(v=>v.id)}}""")
    nav.get_by_role('button',name='Mapa').tap()
    page.get_by_role('button',name=['Wróć do Dzisiaj','Wróć do klasyfikacji','Wróć do celu'][i]).tap()
    assert nav.locator('[aria-current]').inner_text()==('Filary' if i else 'Dzisiaj')
    page.go_back()
    page.locator('a').first.wait_for()
    assert not errors,errors
    rows.append(row)
    Path('audit.json').write_text(json.dumps(rows,indent=2))
    print(row,flush=True)
    page.close()
  browser.close()
