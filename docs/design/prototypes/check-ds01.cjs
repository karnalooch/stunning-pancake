const pw=require('playwright-core'), assert=require('node:assert/strict'),path=require('node:path'),url=require('node:url'),fs=require('node:fs')
;(async()=>{
const engine=process.argv[2]||'chromium'
const log=[], errors=[]
const output='results-'+engine+'.json'
const save=()=>fs.writeFileSync(output,JSON.stringify({status:'WIP',log,errors},null,2))
const record=x=>{log.push(x);save()}
save()
let browser
try{
browser=await pw[engine].launch()
const pages=[]
for(const [i,q] of ['e5-10/r1-f/index.html?osoba=wraca&sesja=wazna','e5-program-bridge/index.html?compete&wynik=tymczasowy','e5-program-bridge/index.html?cooperate'].entries()){
 const p=await browser.newPage();pages.push(p);p.setDefaultTimeout(60000)
 p.on('pageerror',e=>{errors.push(e.message);save()})
 await p.route("**/*",r=>{const f=decodeURI(new URL(r.request().url()).pathname.slice(1));return fs.existsSync(f)?r.fulfill({path:f}):r.abort()});await p.goto('https://prototype.invalid/'+q.split('?')[0]+'?'+q.split('?')[1])
 if(!i)for(const name of ['Mam już konto','Przejdź do Dzisiaj','Filary'])await p.getByRole('button',{name,exact:true}).click()
 const fonts=await p.evaluate(async()=>{await document.fonts.ready;return [...document.fonts].map(f=>({family:f.family,status:f.status}))})
 record({i,fonts}); if(!fonts.some(f=>f.status==='loaded')||fonts.some(f=>f.status==='error'))errors.push('Font loading not verified in context '+i);save()
}
for(const width of [320,360,390,430,454,844])for(const scale of [100,200]){
 let ref
 for(const [i,p] of pages.entries()){
 await p.setViewportSize({width,height:width===844?390:844})
 await p.evaluate(s=>document.documentElement.style.fontSize=s+'%',scale)
 const nav=p.locator('.dash-nav')
 const dims=await nav.evaluate(n=>[n.scrollWidth<=n.clientWidth, ...Array.from(n.querySelectorAll('button'),b=>[b.getBoundingClientRect().width,b.getBoundingClientRect().height,b.scrollWidth<=b.clientWidth])])
 record({width,scale,i,natural:await nav.evaluate(n=>{const r=n.getBoundingClientRect();return {left:r.left,right:r.right,width:r.width,viewport:innerWidth}})})
 await nav.screenshot({path:`natural-${engine}-${width}-${scale}-${i}.png`,timeout:60000})
 const style=await p.addStyleTag({content:'.dash-nav{position:fixed;top:0;left:0;width:'+Math.round(width*.98)+'px;margin:0!important;background:#f7ecdd;z-index:10}'})
 const png=await nav.screenshot({timeout:60000})
 if(!ref)ref=png
 fs.writeFileSync(`normalized-${engine}-${width}-${scale}-${i}.png`,png)
 record({width,scale,i,dims,equal:ref.equals(png)})
 await style.evaluate(e=>e.remove())
 }}
for(const scale of [100,200])for(const [i,p] of pages.entries()){
 await p.evaluate(s=>document.documentElement.style.fontSize=s+'%',scale)
 await p.setViewportSize({width:390,height:844})
 const nav=p.locator('.dash-nav')
 for(const name of ['Dzisiaj','Aktywności','Filary','Organizacje','Konto','Mapa','Mapa','Dzisiaj']){
 const b=nav.getByRole('button',{name,exact:true});await b.focus();await p.keyboard.press(name==='Mapa'?'Space':'Enter')
 assert.equal(await nav.locator('[aria-current]').innerText(),name)
 const active=()=>p.evaluate(()=>[document.activeElement.tagName,document.activeElement.innerText.slice(0,40)])
 const focus=await active();record({i,scale,name,focus});assert.equal(focus[0],'H1');await p.keyboard.press('Tab');const next=await active();record({i,scale,name,next})
 assert.equal(next[0],'BUTTON')
 if(name==='Mapa'){
 const probe=async()=>{await b.focus();return b.evaluate(e=>[e.matches(':focus-visible'),getComputedStyle(e).outline])}
 const before=await probe()
 record({i,scale,mapFocus:before});assert.equal(before[0],true);assert.equal(before[1],'rgb(23, 76, 115) solid 3px')
 assert.equal(next[1],['Wróć do Dzisiaj','Wróć do klasyfikacji','Wróć do celu'][i])
 }
 record({i,scale,name,focus,next})
 if(name==='Mapa')console.log(i,focus,next)
 }}
const issues=log.filter(x=>x.dims&&(!x.equal||!x.dims[0]||x.dims.slice(1).some(([w,h,f])=>w<48||h<48||!f))||x.natural&&(x.natural.left<0||x.natural.right>x.natural.viewport+1))
assert.equal(errors.length,0,JSON.stringify(errors))
assert.equal(issues.length,0,JSON.stringify(issues))
fs.writeFileSync(output,JSON.stringify({status:'PASS',log,errors},null,2))
}catch(e){errors.push(String(e));fs.writeFileSync(output,JSON.stringify({status:'FAIL',log,errors},null,2));throw e}finally{if(browser)await browser.close()}
})()
