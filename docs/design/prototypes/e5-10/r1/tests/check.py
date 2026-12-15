from playwright.sync_api import sync_playwright
from pathlib import Path
import sys
url=sys.argv[1] if len(sys.argv)>1 else 'http://localhost:3000/r1/'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium')
 for w,h in [(320,640),(360,740),(390,844),(430,932),(454,964)]:
  p=b.new_page(viewport=dict(width=w,height=h),has_touch=True,reduced_motion="reduce")
  errors=[]
  p.on("pageerror",lambda e:errors.append(str(e)))
  p.set_default_timeout(2000)
  p.goto(url)
  def btn(id):return p.locator('[data-id="'+id+'"]')
  def go(id):btn(id).evaluate('b=>b.click()')
  def check(id):
   p.evaluate('document.fonts.ready')
   if w in (320,390):p.screenshot(path=f'previews/{w}-{id}.png',full_page=True)
   print(w,id,p.evaluate('document.body.scrollHeight')) if w==320 else None
   assert p.evaluate('document.body.scrollWidth<=innerWidth && [...document.querySelectorAll("button")].every(b=>b.offsetHeight>=48 && b.scrollWidth<=b.offsetWidth+1)')
  check('home')
  for id in ['B','C','help','rights']:
   btn(id).tap()
   check(id)
   if id in ['B','C']:
    go('help');go('back');assert id in p.locator('small').inner_text()
   go('back')
   assert btn(id).evaluate('b=>document.activeElement===b')
  go('tour');check('tour')
  for i in range(4):
   go('p'+str(i));check('p'+str(i));go('tour')
  go('p2');go('pause');p.reload();btn('p2').tap();go('skip');assert btn('tour').count()
  assert btn('C').bounding_box()['y']+btn('C').bounding_box()['height']<=h
  go('C');p.wait_for_timeout(1650);assert 'C' in p.locator('small').inner_text();go('back')
  p.reload();p.keyboard.press('Tab');assert btn('B').evaluate('b=>document.activeElement===b')
  p.keyboard.press('Enter');p.wait_for_timeout(1650);assert 'B' in p.locator('small').inner_text()
  p.keyboard.press('Escape');assert btn('B').is_visible()
  p.add_style_tag(content='html{font-size:200%}')
  for action in ['home','B','back','C','back','tour','p1','pause','p1','skip','rights','back','help']:
   if action!='home':go(action)
   assert p.evaluate('document.body.scrollWidth<=innerWidth'),(w,action)
  p.add_init_script('Object.defineProperty(window, "sessionStorage",{get(){throw Error()}})');p.reload();go('tour');go('pause');p.reload();assert btn('B').is_visible()
  assert not errors,errors
  print('PASS',w,h,flush=True)
  p.close()
