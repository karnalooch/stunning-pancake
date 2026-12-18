const pw=require('playwright-core'), assert=require('node:assert/strict'),fs=require('node:fs')
;(async()=>{
const engine=process.argv[2]||'chromium'
assert.ok(['chromium','firefox'].includes(engine))
const log=[], errors=[]
const output='results-'+engine+'.json'
const save=()=>fs.writeFileSync(output,JSON.stringify({status:'WIP',log,errors},null,2))
const record=x=>{log.push(x);save()}
save()
let browser
try{
browser=await pw[engine].launch({executablePath:process.env[engine.toUpperCase()]})
record({engine,version:browser.version()})
const pages=[]
for(const [i,q] of ['e5-10/r1-f/index.html?osoba=wraca&sesja=wazna','e5-program-bridge/index.html?compete&wynik=tymczasowy','e5-program-bridge/index.html?cooperate'].entries()){
 const p=await browser.newPage();pages.push(p);p.setDefaultTimeout(60000)
 p.on('pageerror',e=>{errors.push(e.message);save()})
 await p.route("**/*",r=>{const f=decodeURI(new URL(r.request().url()).pathname.slice(1));return fs.existsSync(f)?r.fulfill({path:f}):r.abort()});await p.goto('https://prototype.invalid/'+q.split('?')[0]+'?'+q.split('?')[1])
 if(!i)for(const name of ['Mam już konto','Przejdź do Dzisiaj','Filary'])await p.getByRole('button',{name,exact:true}).click()
 const fonts=await p.evaluate(async()=>{await document.fonts.ready;return [...document.fonts].map(f=>({family:f.family,weight:f.weight,status:f.status}))})
 record({i,fonts}); if(!['400','700'].every(w=>fonts.some(f=>f.family==='IS' && ({normal:'400',bold:'700'}[f.weight]||f.weight)===w && f.status==='loaded'))||fonts.some(f=>f.status==='error'))errors.push('Font loading not verified in context '+i);save()
}
for(const width of [320,360,390,430,454,844])for(const scale of [100,200]){
 let ref
 for(const [i,p] of pages.entries()){
 await p.setViewportSize({width,height:width===844?390:844})
 await p.evaluate(s=>document.documentElement.style.fontSize=s+'%',scale)
 const nav=p.locator('.dash-nav')
 assert.deepEqual(await nav.locator('button').allInnerTexts(),['Dzisiaj','Aktywności','Filary','Organizacje','Konto','Mapa'])
 assert.equal(await nav.locator('[aria-current="page"]').innerText(),'Filary')
 assert.ok(await nav.locator('button').evaluateAll(bs=>bs.every(b=>getComputedStyle(b).fontFamily.split(',')[0]==='IS')))
 const lines=await nav.locator('button').evaluateAll(bs=>bs.map(b=>{
   const range=document.createRange()
   range.selectNodeContents(b.lastChild)
   return range.getClientRects().length
 }))
 record({width,scale,i,lines})
 const dims=await nav.evaluate(n=>[n.scrollWidth<=n.clientWidth, ...Array.from(n.querySelectorAll('button'),b=>[b.getBoundingClientRect().width,b.getBoundingClientRect().height,b.scrollWidth<=b.clientWidth && b.scrollHeight<=b.clientHeight])])
 record({width,scale,i,buttons:dims,natural:await nav.evaluate(n=>{const r=n.getBoundingClientRect();return {left:r.left,right:r.right,width:r.width,viewport:innerWidth}})})
 await nav.screenshot({path:`natural-${engine}-${width}-${scale}-${i}.png`,timeout:60000})
 const style=await p.addStyleTag({content:'.dash-nav{position:fixed;top:0;left:0;width:'+Math.round(width*.98)+'px;margin:0!important;padding:0!important;box-shadow:none;background:#f7ecdd;z-index:10}'})
 // Match shared/check.py: compare every complete CSS pixel inside the bar.
 const box=await nav.boundingBox()
 assert.equal(box.x,0)
 assert.equal(box.y,0)
 assert.equal(box.width,Math.round(width*.98))
 const png=await p.screenshot({clip:{x:0,y:0,width:box.width,height:Math.floor(box.height)}})
 if(!ref)ref=png
 fs.writeFileSync(`normalized-${engine}-${width}-${scale}-${i}.png`,png)
 record({width,scale,i,dims,box,equal:ref.equals(png)})
 await style.evaluate(e=>e.remove())
 }}
for(const scale of [100,200])for(const [i,p] of pages.entries()){
 await p.evaluate(s=>document.documentElement.style.fontSize=s+'%',scale)
 await p.setViewportSize({width:390,height:844})
 const nav=p.locator('.dash-nav')
 let maps=0
 for(const name of ['Dzisiaj','Aktywności','Filary','Organizacje','Konto','Mapa','Mapa','Dzisiaj']){
 const b=nav.getByRole('button',{name,exact:true});await b.focus();await p.keyboard.press(name==='Mapa'?'Space':'Enter')
 assert.equal(await nav.locator('[aria-current]').innerText(),name)
 const active=()=>p.evaluate(()=>[document.activeElement.tagName,document.activeElement.innerText.trim().replace(/\s+/g,' ')])
 const focus=await active();record({i,scale,name,focus});assert.equal(focus[0],'H1');await p.keyboard.press('Tab');const next=await active();record({i,scale,name,next})
 assert.equal(next[0],'BUTTON')
 if(name==='Mapa'){
 const probe=async()=>{await b.focus();return b.evaluate(e=>[e.matches(':focus-visible'),...['outlineColor','outlineStyle','outlineWidth','outlineOffset'].map(k=>getComputedStyle(e)[k])])}
 const before=await probe()
 record({i,scale,mapFocus:before});assert.deepEqual(before,[true,'rgb(23, 76, 115)','solid','3px','-3px'])
 assert.equal(focus[1],'Mapa')
 assert.equal(next[1],['Wróć do Dzisiaj','Wróć do klasyfikacji','Wróć do celu'][i])
 if(++maps===2){
   await p.getByRole('button',{name:next[1],exact:true}).focus()
   await p.keyboard.press('Enter')
   const returned=await active()
   record({i,scale,returned})
   assert.deepEqual(returned,['H1',['Gotowy na jazdę?','Klasyfikacja OPEN','Wspólny cel'][i]])
   assert.equal(await nav.locator('[aria-current="page"]').innerText(),i?'Filary':'Dzisiaj')
 }
 }
 record({i,scale,name,focus,next})
 if(name==='Mapa')console.log(i,focus,next)
 }}
const issues=log.filter(x=>x.lines&&x.lines.some(n=>n!==1)||x.dims&&(!x.equal||!x.dims[0]||x.dims.slice(1).some(([w,h,f])=>w<48||h<48||!f))||x.natural&&(x.natural.left<0||x.natural.right>x.natural.viewport+1))
assert.equal(log.filter(x=>x.dims).length,36)
assert.equal(log.filter(x=>x.name&&x.focus&&x.next).length,48)
assert.equal(log.filter(x=>x.returned).length,6)
assert.equal(errors.length,0,JSON.stringify(errors))
assert.equal(issues.length,0,JSON.stringify(issues))
fs.writeFileSync(output,JSON.stringify({status:'PASS',log,errors},null,2))
}catch(e){errors.push(String(e));fs.writeFileSync(output,JSON.stringify({status:'FAIL',log,errors},null,2));throw e}finally{if(browser)await browser.close()}
})()
