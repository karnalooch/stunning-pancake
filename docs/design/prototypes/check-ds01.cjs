const pw=require('playwright-core'), assert=require('node:assert/strict'),path=require('node:path'),url=require('node:url'),fs=require('node:fs')
;(async()=>{
const browser=await pw[process.argv[2]||'chromium'].launch()
try{
const pages=[]
for(const [i,q] of ['e5-10/r1-f/index.html?osoba=wraca&sesja=wazna','e5-program-bridge/index.html?compete&wynik=tymczasowy','e5-program-bridge/index.html?cooperate'].entries()){
 const p=await browser.newPage();pages.push(p);p.setDefaultTimeout(60000)
 p.on('pageerror',e=>console.error(e.message))
 await p.route("**/*",r=>{const f=decodeURI(new URL(r.request().url()).pathname.slice(1));return fs.existsSync(f)?r.fulfill({path:f}):r.abort()});await p.goto('https://prototype.invalid/'+q.split('?')[0]+'?'+q.split('?')[1])
 if(!i)for(const name of ['Mam już konto','Przejdź do Dzisiaj','Filary'])await p.getByRole('button',{name,exact:true}).click()
 await p.evaluate(()=>document.fonts.ready.then(()=>true))
}
const log=[]
for(const width of [320,360,390,430,454,844])for(const scale of [100,200]){
 let ref
 for(const [i,p] of pages.entries()){
 await p.setViewportSize({width,height:width===844?390:844})
 await p.evaluate(s=>document.documentElement.style.fontSize=s+'%',scale)
 const nav=p.locator('.dash-nav')
 const dims=await nav.evaluate(n=>[n.scrollWidth<=n.clientWidth, ...Array.from(n.querySelectorAll('button'),b=>[b.clientWidth,b.clientHeight,b.scrollWidth<=b.clientWidth])])
 const style=await p.addStyleTag({content:'.dash-nav{position:fixed;top:0;left:0;width:'+Math.round(width*.98)+'px;margin:0!important;background:#f7ecdd;z-index:10}'})
 const png=await nav.screenshot({timeout:60000})
 if(!ref)ref=png
 if(!i&&width===320)fs.writeFileSync('nav'+scale+'.png',png)
 log.push({width,scale,i,dims,equal:ref.equals(png)})
 await style.evaluate(e=>e.remove())
 }}
for(const [i,p] of pages.entries()){
 await p.setViewportSize({width:390,height:844})
 const nav=p.locator('.dash-nav')
 for(const name of ['Dzisiaj','Aktywności','Filary','Organizacje','Konto','Mapa','Mapa','Dzisiaj']){
 const b=nav.getByRole('button',{name,exact:true});await b.focus();await p.keyboard.press(name==='Mapa'?'Space':'Enter')
 assert.equal(await nav.locator('[aria-current]').innerText(),name)
 const active=()=>p.evaluate(()=>[document.activeElement.tagName,document.activeElement.innerText.slice(0,40)])
 const focus=await active();assert.equal(focus[0],'H1');await p.keyboard.press('Tab');const next=await active()
 assert.equal(next[0],'BUTTON')
 if(name==='Mapa'){
 const probe=async()=>{await b.focus();return b.evaluate(e=>[e.matches(':focus-visible'),getComputedStyle(e).outline])}
 const before=await probe()
 const fix=await p.addStyleTag({content:':is(.athlete,#dashboard) .dash-nav>button[aria-current]:focus-visible,.dash-nav button:focus-visible{outline:3px solid #174c73;outline-offset:-3px}'})
 const after=await probe()
 await fix.evaluate(e=>e.remove())
 log.push({i,before,after});console.log(before,after)
 }
 log.push({i,name,focus,next})
 if(name==='Mapa')console.log(i,focus,next)
 }}
fs.writeFileSync('results-'+(process.argv[2]||'chromium')+'.json',JSON.stringify(log,null,1))
console.log('issues',log.filter(x=>x.dims&&(!x.equal||!x.dims[0]||x.dims.slice(1).some(([w,h,f])=>w<48||h<48||!f))).map(x=>[x.width,x.scale,x.i]))
}finally{await browser.close()}
})()
