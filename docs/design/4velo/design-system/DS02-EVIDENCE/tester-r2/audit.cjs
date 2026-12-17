// Tester DS-02 round 2: focus visibility, Tab order, pressed contrast. Read-only against exported copy of 5f9d1170.
const {chromium}=require('./node/node_modules/playwright-core');
const http=require('http'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'src/docs/design/prototypes');
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.png':'image/png','.ttf':'font/ttf','.json':'application/json','.cjs':'text/javascript'};
const srv=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]));let p=f;if(fs.existsSync(p)&&fs.statSync(p).isDirectory())p=path.join(p,'index.html');if(!fs.existsSync(p)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':mime[path.extname(p)]||'application/octet-stream'});fs.createReadStream(p).pipe(r)});
const lum=c=>{const f=v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(c[0])+.7152*f(c[1])+.0722*f(c[2])};
const cr=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
const hex=c=>'#'+c.map(v=>v.toString(16).padStart(2,'0')).join('');
const {PNG}=(()=>{try{return require('pngjs')}catch(e){return {}}})();
const out={};
const px=async(page,clip)=>{ // mean-free: return dict of pixel getter from canvas via screenshot decoded in page
  const buf=await page.screenshot({clip});return buf};
async function sample(page,points){ // points: [{x,y}] CSS px in viewport -> rgb via screenshot decoded in browser
  const buf=await page.screenshot();const b64=buf.toString('base64');
  const p2=await page.context().newPage();
  const res=await p2.evaluate(async([b64,pts])=>{const i=new Image();i.src='data:image/png;base64,'+b64;await i.decode();const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const g=c.getContext('2d');g.drawImage(i,0,0);return pts.map(p=>Array.from(g.getImageData(Math.round(p.x),Math.round(p.y),1,1).data.slice(0,3)))},[b64,points]);
  await p2.close();return res}
async function focusAudit(page,label,maxTabs=60){
  const interactive=await page.evaluate(()=>{const vis=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'&&!e.closest('[hidden],[inert]')};
    return [...document.querySelectorAll('button,a[href],input,select,textarea,summary,[tabindex]')].filter(e=>vis(e)&&!e.disabled&&e.tabIndex>=0).map(e=>({tag:e.tagName.toLowerCase(),name:(e.getAttribute('aria-label')||e.innerText||e.value||e.id||'').trim().slice(0,40),id:e.dataset.ride||e.dataset.id||e.id||''}))});
  await page.evaluate(()=>{document.activeElement&&document.activeElement.blur();window.scrollTo(0,0)});
  await page.mouse.move(0,0);
  const visited=[];const seen=new Set();let trap=false;
  for(let i=0;i<maxTabs;i++){
    await page.keyboard.press('Tab');
    const info=await page.evaluate(()=>{const e=document.activeElement;if(!e||e===document.body)return {body:true};e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect(),s=getComputedStyle(e);return {tag:e.tagName.toLowerCase(),name:(e.getAttribute('aria-label')||e.innerText||e.value||e.id||'').trim().slice(0,40),id:e.dataset.ride||e.dataset.id||e.id||'',fv:e.matches(':focus-visible'),outline:{style:s.outlineStyle,width:s.outlineWidth,color:s.outlineColor,offset:s.outlineOffset},boxShadow:s.boxShadow==='none'?'':s.boxShadow.slice(0,60),rect:{x:r.x,y:r.y,w:r.width,h:r.height},vw:innerWidth,vh:innerHeight,key:e.tagName+'|'+(e.dataset.ride||e.dataset.id||e.id||e.innerText||'').slice(0,40)}});
    if(info.body){visited.push({body:true});break}
    if(seen.has(info.key)){visited.push({wrap:info.key});break}
    seen.add(info.key);
    // contrast of focus ring vs adjacent background (just outside ring) and ring pixel
    const m=/rgba?\((\d+), (\d+), (\d+)/.exec(info.outline.color);
    if(m&&info.outline.style!=='none'){
      const ow=parseFloat(info.outline.width),off=parseFloat(info.outline.offset)||0;const r=info.rect;
      const cx=Math.min(Math.max(r.x+r.w/2,1),info.vw-2);
      const pts=[{x:cx,y:r.y-off-ow/2},{x:cx,y:r.y-off-ow-3},{x:cx,y:r.y+r.h+off+ow/2},{x:cx,y:r.y+r.h+off+ow+3}].filter(p=>p.y>=0&&p.y<info.vh);
      if(pts.length){const px=await sample(page,pts);info.ringPixels=px.map(hex);info.ringVsOutside=[];for(let k=0;k+1<px.length;k+=2)info.ringVsOutside.push(+cr(px[k],px[k+1]).toFixed(2));
        info.declaredRingRGB=hex([+m[1],+m[2],+m[3]])}}
    visited.push(info);
  }
  const vn=new Set(visited.filter(v=>v.key).map(v=>v.tag+'|'+v.name));
  const unreached=interactive.filter(e=>!vn.has(e.tag+'|'+e.name));
  const noRing=visited.filter(v=>v.key&&(!v.fv||v.outline.style==='none'||parseFloat(v.outline.width)<2)&&!v.boxShadow);
  const lowRing=visited.filter(v=>v.ringVsOutside&&Math.min(...v.ringVsOutside)<3);
  out[label]={interactiveCount:interactive.length,tabCount:visited.filter(v=>v.key).length,trap:trap,endedBy:visited[visited.length-1],unreached,noFocusIndicator:noRing.map(v=>v.tag+':'+v.name),ringBelow3:lowRing.map(v=>({c:v.tag+':'+v.name,ring:v.declaredRingRGB,vs:v.ringVsOutside})),visited:visited.map(v=>v.key?{t:v.tag,n:v.name,id:v.id,ring:v.outline&&v.outline.style+' '+v.outline.width+' '+v.declaredRingRGB+' off'+v.outline.offset,vs:v.ringVsOutside,inView:v.rect.y>=-1&&v.rect.y+v.rect.h<=v.vh+1}:v)};
  console.log(label,'interactive',interactive.length,'tabbed',visited.filter(v=>v.key).length,'unreached',unreached.map(u=>u.tag+':'+u.name).join(';')||'-','noRing',noRing.length,'ring<3',lowRing.length)
}
async function pressed(page,label,sel){
  const els=await page.locator(sel).all();const res=[];
  for(const el of els){
    await el.scrollIntoViewIfNeeded();await page.mouse.move(0,0);
    const meta=await el.evaluate(e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();const par=(()=>{let p=e.parentElement;while(p){const b=getComputedStyle(p).backgroundColor;if(b!=='rgba(0, 0, 0, 0)')return b;p=p.parentElement}return ''})();return {name:e.innerText.trim(),color:s.color,bg:s.backgroundColor,bgImage:s.backgroundImage.slice(0,80),border:s.borderTopColor,bw:s.borderTopWidth,r:{x:r.x,y:r.y,w:r.width,h:r.height},par,vw:innerWidth,vh:innerHeight}});
    const b=await el.boundingBox();
    const shot=async()=>{const buf=await page.screenshot({clip:{x:Math.max(b.x-12,0),y:Math.max(b.y-12,0),width:b.width+24,height:b.height+24}});return buf};
    const grab=async(buf)=>{const p2=await page.context().newPage();const r=await p2.evaluate(async([b64])=>{const i=new Image();i.src='data:image/png;base64,'+b64;await i.decode();const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const g=c.getContext('2d');g.drawImage(i,0,0);const d=g.getImageData(0,0,i.width,i.height).data;return {w:i.width,h:i.height,d:Array.from(d)}},[buf.toString('base64')]);await p2.close();return r};
    const mkpx=(g)=>(x,y)=>{const i=(Math.round(y)*g.w+Math.round(x))*4;return [g.d[i],g.d[i+1],g.d[i+2]]};
    const idle=await grab(await shot());
    await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.waitForTimeout(150);
    const down=await grab(await shot());
    await page.mouse.move(0,0);await page.mouse.up();
    const bw=parseFloat(meta.bw)||0;
    const pts={outside:[6,12+b.height/2],edge:[12+bw/2,12+b.height/2],face:[12+bw+8,12+b.height/2]};
    const get=(g)=>{const f=mkpx(g);return {outside:f(...pts.outside),edge:f(...pts.edge),face:f(...pts.face)}};
    const I=get(idle),D=get(down);
    // text colour: pixel in button interior most distant from face colour
    const textPx=(g,face)=>{let best=face,bd=0;for(let y=Math.round(12+b.height*.25);y<12+b.height*.75;y++)for(let x=Math.round(12+b.width*.2);x<12+b.width*.8;x++){const f=mkpx(g)(x,y);const d=Math.abs(lum(f)-lum(face));if(d>bd){bd=d;best=f}}return best};
    const tI=textPx(idle,I.face),tD=textPx(down,D.face);
    res.push({button:meta.name,computed:{color:meta.color,bg:meta.bg,border:meta.border,borderWidth:meta.bw,pageBg:meta.par},idle:{edge:hex(I.edge),face:hex(I.face),outside:hex(I.outside),text:hex(tI),edgeVsOutside:+cr(I.edge,I.outside).toFixed(2),edgeVsFace:+cr(I.edge,I.face).toFixed(2),textVsFace:+cr(tI,I.face).toFixed(2),faceVsOutside:+cr(I.face,I.outside).toFixed(2)},pressed:{edge:hex(D.edge),face:hex(D.face),outside:hex(D.outside),text:hex(tD),edgeVsOutside:+cr(D.edge,D.outside).toFixed(2),edgeVsFace:+cr(D.edge,D.face).toFixed(2),textVsFace:+cr(tD,D.face).toFixed(2),faceVsOutside:+cr(D.face,D.outside).toFixed(2)}});
  }
  out[label]=res;console.log(label);res.forEach(r=>console.log(' ',r.button,'idle edge/out',r.idle.edgeVsOutside,'face/out',r.idle.faceVsOutside,'text',r.idle.textVsFace,'| pressed edge/out',r.pressed.edgeVsOutside,'face/out',r.pressed.faceVsOutside,'edge/face',r.pressed.edgeVsFace,'text',r.pressed.textVsFace))
}
(async()=>{
  await new Promise(r=>srv.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${srv.address().port}`;
  const exe=process.env.CHROMIUM||undefined;const br=await chromium.launch(exe?{executablePath:exe}:{});
  const mk=async(w,h=844)=>{const c=await br.newContext({viewport:{width:w,height:h}});return c.newPage()};
  const toRide=async(page,q)=>{await page.goto(`${base}/e5-10/ride-flow/?sesja=wazna&osoba=wraca${q}`);await page.getByRole('button',{name:'Mam już konto'}).click();await page.getByRole('button',{name:'Przejdź do Dzisiaj'}).click();await page.getByRole('button',{name:'Rozpocznij jazdę'}).click();await page.getByRole('button',{name:'Rozpocznij zapis'}).click();await page.getByText('Zapis trwa',{exact:true}).waitFor()};
  for(const [mode,q] of [['day',''],['night','&tryb=noc']]){
    const page=await mk(390);
    await toRide(page,q);
    await focusAudit(page,`ride-flow/${mode}/recording`);
    await pressed(page,`pressed/ride-flow/${mode}/recording`,'.ride-actions button');
    await page.getByRole('button',{name:'Pauza',exact:true}).click();
    await focusAudit(page,`ride-flow/${mode}/paused(Wznów,Zakończ)`);
    await pressed(page,`pressed/ride-flow/${mode}/paused`,'.ride-actions button');
    await page.getByRole('button',{name:'Zakończ',exact:true}).click();
    await focusAudit(page,`ride-flow/${mode}/confirm-end`);
    await pressed(page,`pressed/ride-flow/${mode}/confirm`,'.ride-confirm button, .ride-actions button');
    await page.getByRole('button',{name:'Wróć do jazdy'}).click();await page.getByRole('button',{name:'Wznów',exact:true}).click();
    await page.getByRole('button',{name:'Zakończ',exact:true}).click();await page.getByRole('button',{name:'Potwierdź zakończenie'}).click();
    await focusAudit(page,`ride-flow/${mode}/summary`);
    await page.context().close();
  }
  // R1 welcome
  { const page=await mk(390);await page.goto(`${base}/e5-10/r1/`);await focusAudit(page,'r1/welcome');await pressed(page,'pressed/r1/welcome','button');await page.context().close(); }
  // bridge
  { const page=await mk(390);await page.goto(`${base}/e5-program-bridge/`);await page.waitForTimeout(500);await focusAudit(page,'bridge/initial',80);await pressed(page,'pressed/bridge/primary','button.primary');await page.context().close(); }
  fs.writeFileSync(path.join(__dirname,'out/results-chromium.json'),JSON.stringify(out,null,1));
  await br.close();srv.close();
})().catch(e=>{console.error(e);process.exit(1)});
