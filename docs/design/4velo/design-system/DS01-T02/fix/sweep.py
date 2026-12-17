from playwright.sync_api import sync_playwright
from pathlib import Path
import os
with sync_playwright() as pw:
 for engine in ['chromium','firefox']:
  browser=getattr(pw,engine).launch(executable_path=os.getenv(engine.upper()))
  p=browser.new_page()
  p.goto(Path('e5-program-bridge/index.html').resolve().as_uri()+'?cooperate')
  p.evaluate('document.fonts.ready.then(()=>true)')
  for width in [320,360,384,385,390,392,393,394,430,454]:
   p.set_viewport_size(dict(width=width,height=844))
   errors=p.evaluate("""()=>{let errors=[]
    for(let scale=100;scale<=200;scale+=5){
     document.documentElement.style.fontSize=scale+'%'
     for(let b of document.querySelectorAll('.dash-nav button')){
      let r=document.createRange();r.selectNodeContents(b.lastChild)
      if(r.getClientRects().length!==1 || b.getBoundingClientRect().width<48)errors.push([scale,b.innerText])
     }
    }return errors}""")
   print(engine,width,len(errors),errors[:4])
  browser.close()
