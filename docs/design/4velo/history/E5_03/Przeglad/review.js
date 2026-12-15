const $=id=>document.getElementById(id),sizes={320:640,360:740,390:844,430:932,454:964},code=i=>'V'+String(i).padStart(2,'0'),titles=['','Dzisiaj','Cztery filary','EXPLORE · Mapa'],pref=matchMedia('(prefers-reduced-motion: reduce)'),key='4velo-e503-v1'
let i=1,back=1,origin='Mapa',votes={},timer
try{votes=JSON.parse(localStorage.getItem(key))||{}}catch{}
function info(n){
 const night=n>10,indoor=[10,14].includes(n),map=n<=6||n>=15,base=night?(map?15:11):(map?4:7)
 return {night,indoor,map,base,state:n-base}
}
for(let n=1;n<=17;n++){
 let {night,indoor,map,state}=info(n)
 if(n>3)titles[n]=(night?'Noc':'Dzień')+' · '+(indoor?'Indoor':(map?'Mapa':'Licznik')+' · '+['Zapis','Brak GPS','Pauza'][state])
 $('screenId').add(new Option(code(n)+'  '+titles[n],n))
}
for(let w in sizes)$('size').add(new Option(w+' × '+sizes[w]+(w==454?' · wzorzec':''),w))
function progress(){$('total').textContent=Object.values(votes).filter(v=>v.vote||v.note.trim()).length+' / 17 wpisów'}
function record(){
 votes[i]={vote:$('vote').value,note:$('comments').value}
 try{localStorage.setItem(key,JSON.stringify(votes))}catch{$('note').textContent='Brak lokalnego zapisu. Pobierz plik przed zamknięciem.'}
 progress()
}
$('comments').oninput=$('vote').onchange=record
$('save').onclick=()=>{
 const items=titles.slice(1).map((title,j)=>{
 const {vote='',note=''}=votes[j+1]||{}
 return {id:code(j+1),title,vote,note,decision:vote||(note.trim()?'Do omówienia':'Akceptuję domyślnie')}
 })
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({version:key,sizes,items},null,2)],{type:'application/json'}));a.download='4VELO_E5_03_oceny.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
function message(text){
 clearTimeout(timer);$('toast').textContent=text;timer=setTimeout(()=>$('toast').textContent='',3200)
}
function motion(){
 $('fx').replaceChildren();animate($('fx'),code(i),i<=3&&$('motion').checked&&!pref.matches)
}
function draw(n,focus){
 i=n
 const w=+$('size').value||(innerWidth>890?390:Math.max(320,...Object.keys(sizes).filter(v=>v<=document.documentElement.clientWidth))),h=sizes[w],s=w/454,d=h-964*s,personal=i<=3
 const {night,indoor,map,base,state}=info(i)
 $('view').src='assets/'+w+'-'+code(i)+'.png';$('view').alt=code(i)+' · '+titles[i]
 Object.assign($('device').style,{width:w+'px',height:h+'px'})
 $('screenId').value=i;$('count').textContent=code(i)+' / 17';$('dims').textContent=w+' × '+h+' px'
 $('vote').value=votes[i]?.vote||'';$('comments').value=votes[i]?.note||''
 $('motion').disabled=!personal||pref.matches
 $('theme').hidden=personal;$('theme').textContent=night?'Pokaż dzień':'Pokaż noc'
 $('theme').onclick=()=>draw(indoor?(night?10:14):(night?(map?4:7):(map?15:11))+state)
 $('note').textContent=personal?'Dotknij elementu lub użyj Tab i Enter. Trzy zakładki pokazują tylko zmianę zaznaczenia.':'Statyczne dane demonstracyjne. Pauza i zmiana widoku działają wyłącznie w podglądzie.'
 $('hits').replaceChildren();$('device').querySelector('.sample')?.remove();$('toast').textContent=''
 const list=[]
 function hit(label,x,y,width,height,action,id=label){
 const b=document.createElement('button')
 b.className='hit';b.dataset.key=id;b.dataset.n=list.push(label);b.setAttribute('aria-label',label)
 Object.assign(b.style,{left:Math.round(x-width/2)+'px',top:Math.round(y-height/2)+'px',width:Math.round(width)+'px',height:Math.round(height)+'px'})
 b.onclick=typeof action==='string'?()=>message(action):action
 $('hits').append(b)
 }
 if(personal){
 function explore(from){back=i;origin=from;draw(3,'Wróć')}
 if(i===1){
 hit('Rozpocznij jazdę',227*s,462*s+.31*d,405*s,74*s,'Dalej jest przygotowanie jazdy. Zapis pozostaje wyłączony.')
 hit('Ostatnie 7 dni',370*s,Math.max(536*s+.46*d,499*s+.31*d+26),136*s,48,'Próbka pokazuje okres siedmiu dni.')
 hit('Mapa',371*s,Math.min(691*s+.68*d,719*s+.72*d-25),124*s,48,()=>explore('Mapa'))
 }
 if(i===3)hit('Wróć',39*s,100*s+.22*d,68*s,Math.max(48,72*s),()=>draw(back,origin))
 else ['COMPETE','COOPERATE','EXPLORE','PROGRESS'].forEach((label,j)=>{
 const box=i===1?[(70+j*105)*s,767*s+.72*d,98*s,96*s]:[227*s,(258+169*j)*s+(.41+.13*j)*d,420*s,150*s]
 hit(label,...box,j===2?()=>explore(label):label+' · dostępny jest widok karty filaru.')
 })
 const offset=d*[0,.92,.90,.94][i]
 ;['Dzisiaj','Aktywności','Filary','Organizacje','Konto'].forEach((name,j)=>{
 hit(name,[58,147,231,316,402][j]*s,887*s+offset,80*s,Math.max(48,66*s),()=>{
 if(j===0||j===2)return draw(j===0?1:2,name)
 $('device').querySelector('.sample')?.remove()
 const img=new Image();img.className='sample';img.alt='';img.src='assets/P'+(j+1)+'.png'
 img.style.cssText='position:absolute;pointer-events:none;left:'+s+'px;top:'+(812*s+offset)+'px;width:'+452*s+'px'
 $('device').insertBefore(img,$('hits'));setTimeout(()=>img.remove(),2000);message(name+' · próbka zaznaczenia')
 })
 })
 }else{
 hit(state===2?'Wznów':'Pauza',116.5*s,813*s+.77*d,205*s,74*s,indoor?'Indoor pokazuje wyłącznie zapis.':state===1?'Brak wariantu pauzy bez GPS.':()=>draw(base+(state===2?0:2),'pause'),'pause')
 hit('Zakończ',337.5*s,813*s+.77*d,205*s,74*s,'Zakończenie wymaga sprawdzenia sesji. Próbka nie kończy jazdy.')
 if(!indoor)hit(map?'Pokaż licznik':'Pokaż mapę',w/2,h-Math.max(42,s*60),176,48,()=>draw(i+(map?(night?-4:3):(night?4:-3)),'switch'),'switch')
 }
 $('order').textContent=list.map((l,j)=>(j+1)+'. '+l).join(' → ')
 if(focus)Array.from($('hits').children).find(b=>b.dataset.key===focus)?.focus()
 motion()
}
$('touch').onchange=()=>{$('hits').classList.toggle('show',$('touch').checked);$('order').style.display=$('touch').checked?'block':'none'}
$('touch').onchange()
$('motion').onchange=motion
pref.onchange=()=>{$('motion').checked=!pref.matches;$('motion').disabled=pref.matches||i>3;motion()}
$('motion').checked=!pref.matches
$('prev').onclick=()=>draw(i===1?17:i-1)
$('next').onclick=()=>draw(i%17+1)
$('screenId').onchange=()=>{back=1;origin='Mapa';draw(+$('screenId').value)}
$('size').onchange=()=>draw(i)
let lastWidth=innerWidth
window.onresize=()=>{if(innerWidth!==lastWidth&&$('size').value==='0')draw(i);lastWidth=innerWidth}
progress();draw(1)
