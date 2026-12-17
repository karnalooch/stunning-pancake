// DS02 focus and Tab audit (adapted from DS02-EVIDENCE/tester-r2/audit.cjs, which only measured).
// Asserts for RIDE (day/night, each state), R1 welcome and the program bridge:
//   every visible, enabled interactive control is reached by Tab; Tab ends (no trap); every stop has :focus-visible
//   and a visible ring (outline or box-shadow); Shift+Tab walks the same stops back.
// Usage: node focus_tab_check.cjs [chromium|firefox]   (cwd-independent; serves docs/design/prototypes)
const pw=require('playwright-core'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http')
const engine=process.argv[2]||'chromium'
assert.ok(['chromium','firefox'].includes(engine))
const root=path.resolve(__dirname,'../..')
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.png':'image/png','.ttf':'font/ttf','.json':'application/json'}
const srv=http.createServer((q,r)=>{let p=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(!p.startsWith(root)){r.writeHead(403);return r.end()}
  if(fs.existsSync(p)&&fs.statSync(p).isDirectory())p=path.join(p,'index.html')
  if(!fs.existsSync(p)){r.writeHead(404);return r.end()}
  r.writeHead(200,{'content-type':mime[path.extname(p)]||'application/octet-stream'});fs.createReadStream(p).pipe(r)})
const results=[],failures=[]
const probe=()=>{const e=document.activeElement;if(!e||e===document.body)return {body:true}
  const s=getComputedStyle(e)
  return {key:e.tagName+'|'+(e.dataset.ride||e.dataset.action||e.id||e.innerText||e.type||'').trim().slice(0,40),
    fv:e.matches(':focus-visible'),ring:(s.outlineStyle!=='none'&&parseFloat(s.outlineWidth)>0)||s.boxShadow!=='none'}}
const interactive=()=>{const vis=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'&&!e.closest('[hidden],[inert]')}
  return [...document.querySelectorAll('button,a[href],input,select,textarea,summary,[tabindex]')].filter(e=>vis(e)&&!e.disabled&&e.tabIndex>=0)
    .map(e=>e.tagName+'|'+(e.dataset.ride||e.dataset.action||e.id||e.innerText||e.type||'').trim().slice(0,40))}
async function audit(page,label,max=80){
  const want=await page.evaluate(interactive)
  await page.evaluate(()=>{document.activeElement&&document.activeElement.blur();window.scrollTo(0,0)})
  const stops=[];let ended='limit'
  for(let i=0;i<max;i++){
    await page.keyboard.press('Tab')
    const s=await page.evaluate(probe)
    if(s.body){ended='body';break}
    if(stops.some(x=>x.key===s.key)){ended='wrap';break}
    stops.push(s)
  }
  const keys=stops.map(s=>s.key)
  const problems=[]
  if(ended==='limit')problems.push('Tab did not end within '+max+' presses')
  for(const w of want)if(!keys.includes(w))problems.push('not reached by Tab: '+w)
  for(const s of stops){if(!s.fv)problems.push('no :focus-visible: '+s.key);if(!s.ring)problems.push('no visible ring: '+s.key)}
  // Shift+Tab: return to the last stop with Tab (engine-agnostic start), then walk back through every earlier stop.
  await page.evaluate(()=>{document.activeElement&&document.activeElement.blur();window.scrollTo(0,0)})
  let at=null
  for(let i=0;i<keys.length+2&&at!==keys[keys.length-1];i++){await page.keyboard.press('Tab');at=(await page.evaluate(probe)).key}
  if(at!==keys[keys.length-1])problems.push('could not return to last stop for Shift+Tab: '+at)
  const back=[]
  for(let i=0;i<keys.length-1;i++){await page.keyboard.press('Shift+Tab');back.push((await page.evaluate(probe)).key)}
  if(JSON.stringify(back)!==JSON.stringify(keys.slice(0,-1).reverse()))problems.push('Shift+Tab order differs: '+JSON.stringify(back))
  results.push({label,tabs:keys.length,wanted:want.length,ended,problems})
  console.log(engine,label,'tabs',keys.length,'wanted',want.length,'ended',ended,problems.length?'FAIL':'ok')
  problems.forEach(p=>{console.log('  ',p);failures.push(label+': '+p)})
}
;(async()=>{
  await new Promise(r=>srv.listen(0,'127.0.0.1',r))
  const base=`http://127.0.0.1:${srv.address().port}`
  const br=await pw[engine].launch({executablePath:process.env[engine.toUpperCase()]||undefined})
  const mk=async()=>{const c=await br.newContext({viewport:{width:390,height:844}});return c.newPage()}
  const click=(p,n,exact)=>p.getByRole('button',{name:n,exact:!!exact}).click()
  for(const [mode,q] of [['day',''],['night','&tryb=noc']]){
    const page=await mk()
    await page.goto(`${base}/e5-10/ride-flow/?sesja=wazna&osoba=wraca${q}`)
    for(const n of ['Mam już konto','Przejdź do Dzisiaj','Rozpocznij jazdę','Rozpocznij zapis'])await click(page,n)
    await page.getByText('Zapis trwa',{exact:true}).waitFor()
    await audit(page,`ride-flow/${mode}/recording`)
    await click(page,'Pauza',1);await audit(page,`ride-flow/${mode}/paused`)
    await click(page,'Zakończ',1);await audit(page,`ride-flow/${mode}/confirm-end`)
    await click(page,'Wróć do jazdy');await click(page,'Wznów',1);await click(page,'Zakończ',1);await click(page,'Potwierdź zakończenie')
    await audit(page,`ride-flow/${mode}/summary`)
    await page.context().close()
  }
  {const page=await mk();await page.goto(`${base}/e5-10/r1/`);await audit(page,'r1/welcome');await page.context().close()}
  {const page=await mk();await page.goto(`${base}/e5-program-bridge/`);await page.waitForTimeout(500);await audit(page,'bridge/initial');await page.context().close()}
  await br.close();srv.close()
  fs.writeFileSync(path.join(process.cwd(),`results-focus-tab-${engine}.json`),JSON.stringify({engine,results,failures},null,1))
  if(failures.length){console.error('FAIL',failures.length);process.exit(1)}
  console.log('PASS',engine,results.length,'scenarios')
})().catch(e=>{console.error(e);process.exit(1)})
