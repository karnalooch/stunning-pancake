const main=document.querySelector('main')
const topics=[
 ['COMPETE','Rywalizuj','Sprawdź swoją kategorię i porównaj wyniki w zawodach, w których bierzesz udział.'],
 ['COOPERATE','Działaj razem','Zobacz, jak Twoja jazda przybliża drużynę do wspólnego celu.'],
 ['EXPLORE','Odkrywaj miejsca','Znajdź na mapie miejsce, które chcesz odwiedzić. Samo wyświetlenie punktu nie zalicza wizyty.'],
 ['PROGRESS','Śledź postępy','Ustal własny cel i sprawdzaj, ile już udało Ci się osiągnąć. Twoje postępy są prywatne.']
]
const pages={
 help:['Pomoc bez konta','Jak zacząć?','Pierwszy raz w 4VELO? Wybierz „Utwórz konto”. Jeśli wracasz, wybierz „Mam już konto”.','W prototypie nie można wysłać zgłoszenia ani sprawdzić stanu sprawy.'],
 rights:['Dostęp bez konta','Prawa osoby','W sprawie swoich danych możesz skorzystać z osobnej ścieżki bez zakładania konta i bez udziału klubu.','Prototyp kończy się przed weryfikacją. Nie wysłano wniosku.']
}
const button=(id,label,style='')=>`<button data-id="${id}" class="${style}">${label}</button>`
const links='<div class="links">'+button('help','Pomoc')+button('rights','Prawa osoby')+'</div>'
const art=i=>`<i aria-hidden="true" class="art" style="--y:${[23.5,41.8,60.1,78.5][i]}%"></i>`
const guide=id=>/^(tour|p[0-3])$/.test(id)
let seen=new Set(),resume='',origin='home',current='home'
try{const saved=sessionStorage.getItem('4velo-A');if(guide(saved))resume=saved}catch{}
function draw(id,focus){
 current=id
 if (dashboardView(id)) {
  if (!todayAllowed) return draw('home')
  main.innerHTML='<div id="dashboard"></div>'
  mountDashboard(main.querySelector('#dashboard'),id)
  window.scrollTo(0,0)
  main.querySelector('h1').focus({preventScroll:true})
  return
 }
 if(guide(id))resume=id
 try{sessionStorage.setItem('4velo-A',resume)}catch{}
 let visual='',body='',actions=''
 const title=(tag,name,...lines)=>`<section>${tag?'<small>'+tag+'</small>':''}<h1 tabindex="-1">${name}</h1>${lines.map(line=>'<p>'+line+'</p>').join('')}</section>`
 if(id==='home'){
  visual='<img class="hero" alt="Kolarz na alpejskiej drodze nad jeziorem" src="../assets/hero.png">'
  body=title('Witaj w 4VELO','Każda jazda<br>ma znaczenie.','Zapisuj jazdy, odkrywaj miejsca i realizuj cele razem z innymi.')
  actions=button('B','Utwórz konto','primary')+button('C','Mam już konto','secondary')+button(resume||'tour',resume?'Wznów przewodnik':'Poznaj 4VELO')+(pendingConditions()?button('C','Wróć do przerwanej próby','access-link'):'')+links
 }else if(guide(id)){
  if(id==='tour'){
   body=title('Przewodnik','Cztery filary 4VELO')+'<div class="list">'+topics.map(([name,desc],i)=>button('p'+i,name+'<span>'+desc+'</span>'+art(i))).join('')+'</div>'
  }else{
   const i=Number(id[1]),[name,desc,copy]=topics[i]
   seen.add(id)
   visual='<div class="scene">'+art(i)+'</div>'
   body=title(name,desc,copy)
   actions=button('tour','Wróć do filarów','secondary')
  }
  actions+=button('skip',seen.size===4?'Zakończ przewodnik':'Pomiń przewodnik','primary')+button('pause','Przerwij i wróć później')
 }else{
  if(id==='B'){
   main.innerHTML='<img class="logo" src="../assets/logo.png" alt="4VELO"><div id="registration"></div>'
   mountRegistration(main.querySelector('#registration'))
   window.scrollTo(0,0)
   main.querySelector('h1').focus({preventScroll:true})
   return
  }
  if(id==='C'){
   main.innerHTML='<img class="logo" src="../assets/logo.png" alt="4VELO"><div id="registration"></div>'
   mountAccess(main.querySelector('#registration'))
   window.scrollTo(0,0)
   main.querySelector('h1').focus({preventScroll:true})
   return
  }
  if(id==='D'){
   main.innerHTML='<img class="logo" src="../assets/logo.png" alt="4VELO"><div id="registration"></div>'
   mountConditions(main.querySelector('#registration'))
   window.scrollTo(0,0)
   main.querySelector('h1').focus({preventScroll:true})
   return
  }
  visual='<img class="hero" alt="" src="../assets/hero.png">'
  body=title(...pages[id])
  actions=button('back','Wróć','primary')+(['B','C'].includes(id)?links:'')
 }
 main.innerHTML='<img class="logo" src="../assets/logo.png" alt="4VELO">'+visual+body+'<footer>'+actions+'</footer>'
 window.scrollTo(0,0)
 const target=focus&&main.querySelector('[data-id="'+focus+'"]')
 if(target)target.focus()
 else main.querySelector('h1').focus({preventScroll:true})
}
function move(id){
 if(id==='skip'||id==='pause'){
  if(id==='skip'){resume='';seen.clear()}
  draw('home',resume||'tour')
 }else if(id==='back'){
  draw(['help','rights'].includes(current)?origin:'home',current)
 }else{
  if(['help','rights'].includes(id))origin=current
  draw(id,id==='tour'&&current.startsWith('p')?current:null)
 }
}
main.onclick=e=>{const b=e.target.closest('button[data-id]');if(b)move(b.dataset.id)}
document.onkeydown=e=>{if(e.key==='Escape'&&current!=='home') { if(dashboardView(current)){ if(current!=='today') draw('today') } else move(guide(current)?'pause':'back') }}
draw('home')
