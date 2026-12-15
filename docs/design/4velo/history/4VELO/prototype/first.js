const intro = $('#intro'), scenario = $('#scenario')
let step = 'welcome', previous = step, returnStep = step, verified = false
const logo = '<img class="logo" src="assets/logo.png" alt="4VELO">'
const medal = '<img class="medal" src="assets/medal.png" alt="">'
const help = ['Pomoc i prawa osoby','help','minor']
const skip = ['Pomiń wprowadzenie','skip']
const heading = (tag,title,body) => '<div class="tag">'+tag+'</div><h2 tabindex="-1">'+title+'</h2><p>'+body+'</p>'
const card = (title,body) => '<div class="card"><strong>'+title+'</strong><p>'+body+'</p></div>'
const actions = (...buttons) => '<div class="actions">'+buttons.map(([label,target,style],i)=>
 '<button class="'+(style || (i===0?'primary':'secondary'))+'" data-next="'+target+'">'+label+'</button>').join('')+'</div>'

const topics=[
 ['COMPETE','Porównuj wyniki w wybranych zawodach. Zanim wystartujesz, sprawdź zasady i kategorię.'],
 ['COOPERATE','Wspólnie pracujcie na jeden wynik. Zobacz, jak Twoja jazda przybliża grupę do celu.'],
 ['EXPLORE','Odkrywaj miejsca na mapie. Zobaczenie punktu na mapie nie oznacza jeszcze zaliczenia wizyty.'],
 ['PROGRESS','Ustal własny cel i sprawdzaj swoje postępy. Ten widok jest prywatny.']
]
function content(key){
 if(key.startsWith('pillar')){
  const i=Number(key.slice(-1))
  return logo+'<div class="topic" style="--offset:-'+(42.4+i*33.85)+'cqw"><img src="assets/guide.png" alt=""></div>'+
   heading('Cztery filary',...topics[i])+actions(['Wróć do filarów','tour'],skip)
 }
 switch(key){
 case 'welcome':
  return logo+'<img class="panorama" alt="Kolarz na alpejskiej drodze nad jeziorem" src="assets/hero.png"><div class="copy">'+
   heading('Witaj w 4VELO'.toUpperCase(),'Każda jazda<br>ma znaczenie.','Jedź po swojemu. Odkrywaj nowe trasy i śledź swoje postępy.')+'</div>'+
   actions(['Poznaj 4VELO','tour'],skip,help)
 case 'tour':
  return '<div class="tag">01　/　02</div><h2 tabindex="-1">Cztery filary 4VELO</h2>'+
   '<div class="cards"><img src="assets/guide.png" alt="COMPETE — rywalizuj. COOPERATE — działaj razem. EXPLORE — odkrywaj trasy. PROGRESS — śledź własne postępy.">'+topics.map(([name],i)=>'<button aria-label="Poznaj '+name+'" data-next="pillar'+i+'"></button>').join('')+'</div>'+
   actions(['Dalej','hands'],skip)
 case 'hands':
  return logo+heading('02　/　02','Którą dłonią<br>obsługujesz telefon?','Przycisk Mapy pojawi się bliżej Twojego kciuka.')+
   '<div class="preferences"><div class="choices">'+['left','right','both'].map((h,i)=>'<button data-hand="'+h+'" aria-pressed="'+(h===hand)+'">'+['Lewą','Prawą','Obiema'][i]+'</button>').join('')+'</div>'+
   '<img class="barDemo" src="assets/'+w+'-'+(hand==='left'?'l':'p')+'0.png" alt="Podgląd dolnej belki">'+
   '<div class="card"><label><input id="haptic" type="checkbox" '+(vib.checked?'checked':'')+'>Wibracje przy wyborze</label>'+
   '<p id="feedback">'+(typeof navigator.vibrate==='function'?'Krótki impuls przy zmianie zakładki.':'Ta przeglądarka nie obsługuje wibracji.')+'</p></div></div>'+
   actions(['Dalej','skip'],['Wróć','tour'])
 case 'account':
  return logo+medal+heading('Konto demonstracyjne','Twoje konto','Tu sprawdzisz warunki dostępu. W tej próbie nie podajesz żadnych danych.')+
   card('Ty decydujesz','Profil, klub i połączenie z innymi usługami są opcjonalne.')+
   actions(['Sprawdź konto demo','check'],['Warunki konta','document'],help)
 case 'document':
  return logo+heading('Konto demonstracyjne','Warunki konta','Wymagany dokument jest oddzielony od przewodnika i opcjonalnych ustawień.')+
   card('Podgląd bez zgody','Ta próba nie zawiera treści prawnej. Nie akceptujesz dokumentu ani nie zakładasz konta.')+
   actions(['Wróć do konta','account'],help)
 case 'pending':
  return logo+medal+heading('Weryfikacja przerwana','Wracasz po przerwie','Nie ma potwierdzenia, że poprzednia operacja się zakończyła.')+
   card('Sprawdź stan konta','Nie musisz powtarzać przewodnika.')+
   actions(['Sprawdź ponownie','check'],help)
 case 'revision':
  return logo+medal+heading('Konto demonstracyjne','Zasady się zmieniły','Od ostatniej wizyty pojawiła się nowa wersja dokumentu.')+
   card('Wymagany dokument','Poprzedni stan nie potwierdza spełnienia aktualnych warunków.')+
   actions(['Sprawdź zmiany','changed'],help)
 case 'changed':
  return logo+heading('Zmiana wersji','Aktualne warunki','W prawdziwej aplikacji zobaczysz tu treść dokumentu i zakres zmian.')+
   card('Symulacja','Brakuje treści źródłowej. Następny krok symuluje potwierdzony stan konta bez składania oświadczeń.')+
   actions(['Sprawdź konto demo','check'],['Wróć','revision'],help)
 case 'check':
  return logo+medal+heading('Symulacja','Sprawdzamy konto…','Czekamy na potwierdzenie bieżących warunków.')+
   actions(['Przerwij sprawdzanie','pending','secondary'])
 case 'help':
  return logo+heading('Dostęp bez logowania','Pomoc i prawa osoby','Z tych dróg możesz skorzystać również bez aktywnego konta.')+
   card('Pomoc','Zgłoszenie problemu lub sprawdzenie własnej sprawy.')+
   card('Twoje dane','Wniosek dotyczący danych wymaga sprawdzenia tożsamości. W prototypie niczego nie wysyłasz.')+
   actions(['Wróć','previous'])
 case 'pause':
  return logo+medal+heading('Symulacja przerwy','Próba wstrzymana','Po powrocie sprawdzimy bieżący stan. Nie musisz zaczynać od nowa.')+
   actions(['Wróć do 4VELO','resume'],['Zasady zmieniły się','revision'])
 case 'ride':
  return logo+medal+heading('Podgląd','Przygotowanie jazdy','Tu kończy się próba pierwszego uruchomienia. Zapis jazdy jest wyłączony.')+
   actions(['Wróć do Dzisiaj','today'])
 }
}
let timer
function show(key,focus=true){
 clearTimeout(timer)
 if(key==='help')previous=step
 if(key==='previous')key=previous
 if(key==='skip')key=verified?'today':'account'
 if(key==='today'&&!verified)key='account'
 if(key==='revision'||key==='pending')verified=false
 step=key
 // Session-only checkpoint. Never persist authentication or confirmation.
 const checkpoint=key==='check'?'pending':key==='changed'?'revision':key==='pause'?returnStep:key==='help'?previous:key
 try{sessionStorage.setItem('velo10',checkpoint)}catch{}
 const home=step==='today'
 intro.hidden=home
 nav.inert=area.inert=!home
 $('#trace').disabled=!home
 $('#pauseDemo').disabled=step==='pause'
 $('#stage').textContent=home?'Puste konto. Sprawdź Mapę i gesty na belce.':step==='check'?'Symulacja trwa 1,5 s. Możesz ją przerwać.':'Przewodnik jest opcjonalny. Warunki konta sprawdzamy oddzielnie.'
 if(home){
  intro.replaceChildren();tab=0;map=false;render(focus?'Rozpocznij jazdę':null)
  if(focus)phone.scrollIntoView({block:'nearest'})
  return
 }
 intro.innerHTML='<div class="screen '+step+'">'+content(step)+'</div>'
 intro.scrollTop=0
 $('#now').textContent=$('#intro h2').innerText.replaceAll('\n',' ')
 if(focus){phone.scrollIntoView({block:'nearest'});$('#intro h2').focus({preventScroll:true})}
 if(step==='check')timer=setTimeout(()=>{verified=true;show('today')},1500)
}
function start(value){
 if(tracing)traceMode(false)
 stopScrub();scrolls={};current=null;tab=0;map=false
 verified=value==='known'
 show(value==='known'?'today':value==='resume'?'account':value,false)
}
intro.onclick=e=>{
 const b=e.target.closest('button')
 if(!b)return
 if(b.dataset.hand){
  choose(b.dataset.hand)
  intro.querySelectorAll('[data-hand]').forEach(x=>x.setAttribute('aria-pressed',x===b))
  $('#intro .barDemo').src='assets/'+w+'-'+(hand==='left'?'l':'p')+'0.png'
  signal('Wybór dłoni',8);return
 }
 let next=b.dataset.next
 if(next==='resume')next=returnStep
 show(next)
}
intro.onchange=e=>{
 if(e.target.id!=='haptic')return
 vib.checked=e.target.checked;vib.onchange()
 if(vib.checked)signal('Próba',16)
 $('#feedback').textContent=pulse.textContent
}
scenario.onchange=()=>start(scenario.value)
$('#restart').onclick=()=>{
 scenario.value='welcome'
 start('welcome')
 phone.scrollIntoView({block:'start'})
}
$('#pauseDemo').onclick=()=>{
 if(tracing)traceMode(false)
 returnStep=step==='check'?'pending':step.startsWith('pillar')||['tour','hands'].includes(step)?'account':step==='help'?previous:step
 show('pause')
}
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&step==='help')show('previous')
})
let checkpoint
try{checkpoint=sessionStorage.getItem('velo10')}catch{}
const resumeAt=checkpoint==='pending'||checkpoint==='revision'?checkpoint:
 ['account','document','hands','tour','today','ride'].includes(checkpoint)||checkpoint?.startsWith('pillar')?'resume':'welcome'
scenario.value=resumeAt
start(resumeAt)
