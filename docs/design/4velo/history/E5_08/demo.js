const $=s=>document.querySelector(s),phone=$('#phone'),area=$('#bodyArea'),nav=$('nav'),size=$('#size'),names=['Dzisiaj','Aktywności','Filary','Organizacje','Konto'],reduce=matchMedia('(prefers-reduced-motion: reduce)')
let w,c,topY,bottomY,tab=0,map=false,drag,origin='Mapa',blocked=0
for(let n in cfg)size.add(new Option(n+' × '+cfg[n].h,n))
size.value=innerWidth>850?390:Math.max(320,...Object.keys(cfg).filter(x=>+x<=innerWidth))
function pic(id,y=0){return '<img alt="" draggable="false" style="top:'+y+'px" src="assets/'+w+'-'+id+'.png">'}
function box(el,x,y,width,height){Object.assign(el.style,{left:x+'px',top:y+'px',width:width+'px',height:height+'px'})}
function hit(parent,name,x,y,width,height,act){
 const b=document.createElement('button');b.setAttribute('aria-label',name);box(b,x,y,width,height);parent.append(b)
 b.onclick=e=>{if(parent===area&&e.detail&&performance.now()<blocked)return;act(e.detail===0)}
 return b
}
function sheet(i){
 const el=document.createElement('div');el.className='sheet'
 if(i===0||i===2||i===5)el.innerHTML=pic(i===0?'v0':i===2?'v1':'v2',-topY)
 else el.innerHTML='<small>4VELO　/　PERSONAL</small><b>'+names[i]+'</b><p>Próbka nawigacji<br>Przesuń do sąsiedniej zakładki.</p>'
 return el
}
const exp={320:[14,505,141,50],360:[14,590,161,52],390:[198,637,84,82],430:[219,695,93,91],454:[231,719,98,96]}
const cards={320:[12,341,296,106],360:[13,397,333,119],390:[15,458,361,129],430:[16,506,398,142],454:[17,521,420,150]}
function render(focus){
 stopScrub();drag=null
 area.replaceChildren(sheet(map?5:tab));area.style.touchAction=map?'auto':'pan-y pinch-zoom'
 if(map)hit(area,'Wróć do poprzedniego widoku',0,0,Math.max(48,w*.15),Math.max(48,w*.15),back)
 else if(tab===0||tab===2){
 let [x,y,a,b]=(tab?cards:exp)[w];hit(area,'EXPLORE',x,y-topY,a,b,key=>openMap('EXPLORE',key))
 }
 nav.innerHTML=bar(map?5:tab)
 names.forEach((s,i)=>{const b=hit(nav,s,c.xs[i]+shift(),6,c.ws[i],c.H,key=>go(i,key));if(i===(map?2:tab))b.setAttribute('aria-current','page')})
 hit(nav,map?'Wróć':'Mapa',hand==='left'?6:c.X,6,c.M,c.H,map?back:key=>openMap('Mapa',key))
 $('#now').textContent=map?'EXPLORE · Mapa　/　Powrót do '+names[tab]:names[tab]+'　·　'+(tab+1)+' z 5'
 if(focus)phone.querySelector('[aria-label="'+focus+'"]')?.focus({preventScroll:true})
}
function openMap(from,key){signal('Mapa',16);origin=from;map=true;render(key?'Wróć do poprzedniego widoku':null)}
function back(key){signal('Powrót',16);map=false;render(key?origin:null)}
function go(n,key=false){
 if(n<0||n>4)return
 if(tab!==n||map)signal(names[n],16)
 const prev=tab,slide=!map&&Math.abs(n-prev)===1&&!reduce.matches
 tab=n;map=false;render(key?names[n]:null)
 if(slide)area.firstChild.animate([{transform:'translateX('+Math.sign(n-prev)*12+'%)'},{transform:'translateX(0)'}],{duration:155,easing:'ease-out'})
}
function setup(){
 w=+size.value;c=cfg[w];topY=Math.round(w*.12);bottomY=c.Y-6
 box(phone,0,0,w,c.h);box($('#status'),0,0,w,topY);$('#status').innerHTML=pic('v0')
 box(area,0,topY,w,bottomY-topY);box(nav,0,bottomY,w,c.H+12)
 let y=bottomY+c.H+12;box($('#foot'),0,y,w,c.h-y);$('#foot').innerHTML=pic('v0',-y)
 for(let id of ['v0','v1','v2','p0','p1','p2','p3','p4','p5']){let im=new Image();im.src='assets/'+w+'-'+id+'.png'}
 render()
}
area.onpointerdown=e=>{
 const x=e.clientX-area.getBoundingClientRect().left
 if(area.firstChild.getAnimations().length)return
 if(!e.isPrimary){if(drag)render();return}
 if(map||e.button||x<24||x>w-24)return
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,t:performance.now()}
}
area.onpointermove=e=>{
 const d=drag;if(!d||d.id!==e.pointerId)return
 const dx=e.clientX-d.x,dy=e.clientY-d.y
 if(!d.lock){
 if(Math.hypot(dx,dy)<10)return
 if(Math.abs(dx)<1.4*Math.abs(dy)){drag=null;return}
 d.lock=true;area.setPointerCapture(e.pointerId)
 }
 const dir=-Math.sign(dx),n=tab+dir
 if(d.next!==n){d.preview?.remove();d.next=n;d.preview=null
 if(n>=0&&n<=4&&dir){d.preview=sheet(n);area.append(d.preview)}}
 d.offset=d.preview?Math.sign(dx)*Math.min(w,Math.abs(dx)):dx*.1
 area.firstChild.style.transform='translateX('+d.offset+'px)'
 if(d.preview)d.preview.style.transform='translateX('+(d.offset+dir*w)+'px)'
}
area.onpointerup=e=>{
 const d=drag;if(!d||d.id!==e.pointerId)return
 drag=null;if(!d.lock)return
 blocked=performance.now()+240
 const a=Math.abs(d.offset),ok=d.preview&&(a>=w*.24||(a>=40&&a/(performance.now()-d.t)>.55))
 const dest=ok?Math.sign(d.offset)*w:0
 if(reduce.matches){if(ok){tab=d.next;signal(names[tab],16)}render();return}
 const first=area.firstChild
 function glide(el,x){return el.animate([{transform:el.style.transform},{transform:'translateX('+x+'px)'}],{duration:160,easing:'ease-out',fill:'forwards'})}
 if(d.preview)glide(d.preview,dest+(d.next-tab)*w)
 glide(first,dest).onfinish=()=>{if(area.firstChild===first&&!drag){if(ok){tab=d.next;signal(names[tab],16)}render()}}
}
area.onpointercancel=()=>{if(drag)render()}
window.addEventListener('keydown',e=>{
 if(tracing){if(e.key==="Escape")traceMode(false);return}
 if(e.target===size||e.altKey||e.ctrlKey||e.metaKey)return
 if(map){if(e.key==='Escape')back(true);return}
 if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();go(tab+(e.key==='ArrowRight'?1:-1),true)}
})
let hand='right',scrub=null,tracing=false,lastTick=-100,painting=null
const vib=$('#vib'),pulse=$('#pulse'),lift=$('#lift'),trail=$('#trail'),trace=$('#trace'),ctx=trail.getContext('2d')
const shift=()=>hand==='left'?c.M+6:0
function bar(i){return pic((hand==='left'?'l':'p')+i)}
function describe(){
 pulse.textContent=typeof navigator.vibrate!=='function'?'Brak obsługi wibracji w tej przeglądarce. Działa podgląd wyboru.':vib.checked?'Wibracje włączone. Sprawdź odczucie na telefonie.':'Wibracje wyłączone. Podgląd wyboru działa zawsze.'
}
function signal(label,ms,force=false){
 if(!force&&!vib.checked)return
 if(typeof navigator.vibrate!=='function'){describe();return}
 if(ms===8&&performance.now()-lastTick<55)return
 lastTick=performance.now()
 let sent=false
 try{sent=navigator.vibrate(ms)}catch{}
 pulse.textContent=label+' · '+(sent?'Wysłano impuls '+ms+' ms.':'Przeglądarka odrzuciła impuls.')
}
vib.onchange=()=>{if(!vib.checked)try{navigator.vibrate?.(0)}catch{}describe()}
$('#test').onclick=()=>signal('Próba',25,true)
function choose(h){
 if(tracing)traceMode(false)
 hand=h
 for(let id of ['left','right','both'])$('#'+id).setAttribute('aria-pressed',String(id===h))
 $('#guide').textContent=h==='both'?'Przesuwaj palec bezpośrednio po zakładkach.':h==='left'?'Zacznij na „Dzisiaj” i przesuń kciuk w prawo. Co 30 px wybierzesz kolejną zakładkę.':'Zacznij na „Konto” i przesuń kciuk w lewo. Co 30 px wybierzesz kolejną zakładkę.'
 setup()
}
for(let id of ['left','right','both'])$('#'+id).onclick=()=>choose(id)
function preview(i){
 const img=nav.querySelector('img')
 const tmp=document.createElement('div');tmp.innerHTML=bar(i)
 img.src=tmp.firstChild.src
 const cx=c.xs[i]+shift()+c.ws[i]/2,zoom=39/(c.H*.55)
 lift.hidden=false
 $('#lift b').textContent=names[i]
 $('#lens').innerHTML=bar(i)
 Object.assign($('#lens img').style,{top:-(6+c.H*.047)*zoom+'px',left:31-cx*zoom+'px',transform:'scale('+zoom+')'})
 let x=Math.max(6,Math.min(w-6-lift.offsetWidth,cx-lift.offsetWidth/2))
 lift.style.left=x+'px';lift.style.top=bottomY-lift.offsetHeight-9+'px'
 lift.style.setProperty('--tip',(cx-x-6)+'px')
 if(!reduce.matches)lift.animate([{opacity:.84,transform:'translateY(4px)'},{opacity:1,transform:'translateY(0)'}],{duration:90})
 signal(names[i],8)
}
function stopScrub(){
 if(scrub?.moved){
 const tmp=document.createElement('div');tmp.innerHTML=bar(map?5:tab)
 nav.querySelector('img').src=tmp.firstChild.src
 }
 lift.hidden=true;scrub=null
}
nav.addEventListener('click',e=>{if(e.detail!==0)e.stopImmediatePropagation()},true)
nav.onpointerdown=e=>{
 if(!e.isPrimary||e.button||tracing){stopScrub();return}
 const i=[...nav.querySelectorAll('button')].indexOf(e.target)
 if(i<0)return
 scrub={i,at:i,x:e.clientX,y:e.clientY,id:e.pointerId}
 nav.setPointerCapture(e.pointerId)
}
function track(e){
 const d=scrub;if(!d||d.id!==e.pointerId)return
 const r=nav.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top,dx=e.clientX-d.x
 if(x<0||x>w||y<0||y>r.height||((d.i===5||map)&&Math.hypot(dx,e.clientY-d.y)>10)){stopScrub();return}
 if(map||d.i===5||(!d.moved&&Math.abs(dx)<11))return
 if(hand==='left'?x<6+c.M:x>c.X){stopScrub();return}
 let i=d.at
 if(hand==='both')i=c.xs.slice(1).findIndex(end=>x<end)
 if(hand==='both'&&i<0)i=4
 if(hand!=='both'){
 const offset=dx-(i-d.i)*30
 if(Math.abs(offset)>18)i=Math.max(0,Math.min(4,d.i+Math.round(dx/30)))
 }
 if(!d.moved||i!==d.at){d.moved=true;d.at=i;preview(i)}
}
nav.onpointermove=track
nav.onpointerup=e=>{
 track(e)
 const d=scrub;if(!d||d.id!==e.pointerId)return
 stopScrub()
 if(d.i===5){if(map)back(false);else openMap('Mapa',false)}
 else go(d.at)
}
nav.onpointercancel=nav.onlostpointercapture=stopScrub
window.addEventListener('blur',stopScrub)
function traceMode(on){
 tracing=on;stopScrub();painting=null;nav.inert=area.inert=on
 trail.hidden=!on;trail.width=w;trail.height=c.h
 trace.setAttribute('aria-pressed',String(on))
 trace.textContent=on?'Zakończ i usuń ślad':'Sprawdź zasięg kciuka'
 $('#reach').textContent=on?'Narysuj łuk bez zmiany chwytu. Przyciski są wyłączone. Kreski poniżej pokazują kroki wyboru.':'Na postoju zakreśl kciukiem wygodny obszar. Po próbie ślad znika.'
 if(!on)return
 ctx.fillStyle='#fffcf67a';ctx.fillRect(0,0,w,bottomY)
 ctx.fillStyle='#233b30';ctx.beginPath();ctx.roundRect(16,54,w-32,54,15);ctx.fill()
 ctx.fillStyle='white';ctx.textAlign='center';ctx.font='bold 15px IS';ctx.fillText('Przesuń kciuk bez zmiany chwytu',w/2,77);ctx.font='13px IS';ctx.fillText('Ślad pozostanie tylko na tej planszy',w/2,95)
 let start=hand==='left'?c.xs[0]+shift()+c.ws[0]/2:c.xs[4]+c.ws[4]/2
 for(let i=0;i<5;i++){
 let X=hand==='both'?c.xs[i]+c.ws[i]/2:start+(hand==='left'?1:-1)*30*i
 ctx.fillStyle='#234d41';ctx.beginPath();ctx.arc(X,bottomY-10,9,0,Math.PI*2);ctx.fill();ctx.fillStyle='white';ctx.font='bold 11px IS';ctx.fillText(i+1,X,bottomY-6)
 }
}
trace.onclick=()=>traceMode(!tracing)
trail.onpointerdown=e=>{if(e.isPrimary){painting=e.pointerId;trail.setPointerCapture(painting);ctx.beginPath();ctx.moveTo(e.offsetX,e.offsetY);ctx.lineCap='round';ctx.lineWidth=15;ctx.strokeStyle='#197456'}}
trail.onpointermove=e=>{if(painting===e.pointerId){ctx.lineTo(e.offsetX,e.offsetY);ctx.stroke()}}
trail.onpointerup=trail.onpointercancel=()=>painting=null
size.onchange=()=>{traceMode(false);setup()}
choose('right');describe()
