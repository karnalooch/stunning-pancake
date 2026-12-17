'use strict'
const root=document.querySelector('#bridge')
const params=new URLSearchParams(location.search)
const fixture=params.get('przyklad')
const historical=params.get('wynik')
const program='Klubowe kilometry'
const organization='Organizacja testowa A'
const dateRange='10–17 maja'
let perspective='ops'
let route='list'
let opsPage='draft'
let version=''
let reviewed=''
let participation=''
let access=fixture!=='brak-prawa'
let applied=false
let changed=false
let entrance='COMPETE'

const demo=params.has('compete') || params.has('cooperate')
if(demo) {
  perspective='athlete'
  version=participation='V2'
  route=params.has('cooperate')?'goal':'standings'
}
const hasResult=['tymczasowy','finalny'].includes(historical)
const zero=params.get('wartosc')==='zero'
const amount=zero?'0,0 km':'19,6 km'
const resultVersion=historical==='finalny'?'V1':null

function b(id,label,cls='') {
  return `<button type="button" class="${cls}" data-action="${id}">${label}</button>`
}
function facts(ver) {
  return `<dl><div><dt>Wersja zasad</dt><dd>${ver}</dd></div><div><dt>Okres</dt><dd>${dateRange}</dd></div><div><dt>Metryka</dt><dd>Dystans${perspective==='ops'?' (MET-01)':''}</dd></div><div><dt>Kategoria programu</dt><dd>OPEN${perspective==='ops'?' (CAT-01)':''}</dd></div></dl>`
}
function state(label,body) {
  return `<div class="notice" role="status"><strong>${label}</strong><p>${body}</p></div>`
}
function ops() {
  const title={draft:'Szkic programu',review:'Kontrola publikacji',published:'Program opublikowany w symulacji'}[opsPage]
  let body=`<section class="card"><h2>${program}</h2><p>TPL-01 · wydarzenie z klasyfikacją</p>`
  if (opsPage==='draft') body+=facts('V2 · robocza')+'<p>Ten szkic nie jest widoczny dla zawodnika.</p><div class="group">'+b('review','Sprawdź publikację','primary')+'</div>'
  if (opsPage==='review') body+=facts('V2 · robocza')+'<p>Potwierdzenie zasymuluje publikację V2. Sam podgląd niczego nie publikuje.</p><div class="group">'+b('publish','Potwierdź publikację w próbce','primary')+b('draft','Wróć do szkicu')+'</div>'
  if (opsPage==='published') body+=facts(version)+'<h2>Dopuszczony przegląd</h2><p>Potwierdzony udział w symulacji: '+(participation?'1':'0')+'.</p><p>Prywatne statystyki i dane zawodnika nie są pokazywane w tym widoku.</p>'
  return `<div class="frame"><aside><p class="tiny">OPERATIONS</p><p>${organization}</p><p class="scope-note">Uprawniony organizator w scenariuszu.</p></aside><main><h1 tabindex="-1">${title}</h1>${body}</section></main></div>`
}
// Icon paths follow the R1 F dashboard.
const teamIcon='M12 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M6 20v-3a6 6 0 0 1 12 0v3H6z M5 10a2 2 0 1 0 0-4 M19 10a2 2 0 1 1 0-4 M5 12a4 4 0 0 0-3 4v2h2 M19 12a4 4 0 0 1 3 4v2h-2'
const cup='M7 3h10v5c0 3-2 5-5 5S7 11 7 8V3z M7 5H3v2c0 3 2 4 5 4 M17 5h4v2c0 3-2 4-5 4 M12 13v5 M8 21h8l-1-3H9z'
const icon=path=>`<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${path}"/></svg>`
const sections={today:'Dzisiaj',activities:'Aktywności',pillars:'Cztery filary 4VELO',teams:'Organizacje',account:'Konto',map:'Mapa'}
function navigation() {
  const active=sections[route]?route:entrance==='COMPETE'?'pillars':'teams'
  const tabs = [
    ['Dzisiaj','today','M2 11l10-8 10 8 M5 10v11h5v-6h4v6h5V10'],
    ['Aktywności','activities','M5 19a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M19 19a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M5 15l4-7 4 7h6l-4-10h3 M7 8h4'],
    ['Filary','pillars',cup], ['Organizacje','teams',teamIcon],
    ['Konto','account','M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21a8 8 0 0 1 16 0'],
    ['Mapa','map','M3 5l6-3 6 3 6-3v17l-6 3-6-3-6 3V5z M9 2v17 M15 5v17']
  ].map(([label,id,svg])=>`<button data-action="${id}" ${id===active?'aria-current="page"':''}>${icon(svg)}${label}</button>`)
  const map=tabs.pop()
  return `<nav aria-label="Nawigacja próbki" class="dash-nav"><div class="rail">${tabs.join('')}</div>${map}</nav>`
}
// Independent fixture. Replacing the same ride never adds a second contribution.
const sharedRoutes=['goal','rules','contribution']
let shared=route==='goal'
let corrected=fixture==='korekta'
function cooperation() {
  const aggregate=fixture!=='prywatny'
  const own=fixture==='brak'?null:fixture==='zero'?0:corrected?20:40
  const total=720+(own??0)
  const target=1000
  const steps=[250,500,750,target]
  const next=steps.find(km=>km>total)
  const context='<p class="eyebrow">Razem przez Alpy</p><div class="period">1–31 maja · V1</div>'
  const value=own===null?'Brak danych':own+' km'
  if(route==='rules') return ['Zasady programu',`<section class="board">${context}
    <h2>Wspólnie pokonajmy 1 000 km</h2>
    <p>Sumujemy zaliczone kilometry z jazd w maju. Każdy przejazd liczy się raz.</p>
    <p>Co 250 km osiągamy kolejny etap. Liczy się łączny dystans, niezależnie od liczby osób.</p>
    <p>Korekta zmienia tylko wskazany wkład i sumę. Etap może ponownie być przed nami.</p></section>
    <div class="group">${b('contribution','Mój udział','primary')}${b('goal','Wróć do celu')}</div>`]
  if(route==='contribution') return ['Mój udział',`<section class="board">${context}
    <h2>Udział potwierdzony</h2><p>Twój wkład</p><strong class="distance">${value}</strong>
    ${own===null?'<p>Nie mamy jeszcze danych o zaliczonych przejazdach.</p>':own===0?'<p>Potwierdzony dystans wynosi 0 km.</p>':
    '<p>12 maja · Jazda rowerowa</p>'+(corrected?'<p role="status">Po korekcie zaliczono 20 km zamiast 40 km. Pozostałe wkłady bez zmian.</p>':'<p>Zaliczono 40 km.</p>')}</section>
    <div class="group">${b('goal','Wróć do celu','primary')}${own>0 && !corrected?b('correction','Próbka · pokaż korektę jazdy','link'):''}</div>`]
  const progress=aggregate?`<p class="distance">${total} <small>z 1 000 km</small></p>
    <progress aria-label="Wspólny dystans w kilometrach" value="${total}" max="${target}"></progress>
    <div class="steps">${steps.map(km=>`<span class="${total>=km?'done':''}">${total>=km?'✓ ':''}${km}</span>`).join('')}</div>
    <p class="qualify">Do ${next===target?'celu':'etapu '+next+' km'} brakuje ${next-total} km</p>`
    :'<h2>Cel grupy · 1 000 km</h2><p>Nie masz dostępu do łącznego dystansu grupy.</p>'
  return ['Wspólny cel',`<section class="board">${context}${progress}
    <div class="own">Twój wkład <strong>${value}</strong></div>
    ${corrected && own>0?'<p>Po korekcie jazdy z 12 maja.</p>':''}</section>
    <div class="group">${b('rules','Zasady programu','primary')}${b('contribution','Mój udział')}</div>`]
}
function athlete() {
  let title='Programy'
  let body='<p>W tej próbce można wejść do programu z filaru albo z organizacji.</p>'
  if (!access || !version) {
    title='Programy'
    body=state('Brak dostępnych programów','Nie ma teraz programu, który można tu pokazać.')
  } else if (sharedRoutes.includes(route)) {
    const view=cooperation()
    title=view[0]
    body=view[1]
  } else if (sections[route]) {
    title=sections[route]
    const destination=shared?'goal':participation && entrance==='COMPETE'?'standings':'list'
    body=route==='pillars'
      ? '<p>Rywalizuj, współpracuj, odkrywaj i rozwijaj się.</p><div class="group">'+b('compete','COMPETE · Rywalizuj','primary')+(demo?b('goal','COOPERATE · Współpracuj'):'<p>COOPERATE</p>')+'<p>EXPLORE · PROGRESS</p></div>'
      : '<p>W tej próbce dostępne są programy i wyniki zawodnika.</p>'
    body+='<div class="group">'+b(destination,shared?'Wróć do celu':destination==='standings'?'Wróć do klasyfikacji':'Programy')+'</div>'
  } else if (route==='list') {
    body+=`<section class="card"><p class="eyebrow">Przez ${entrance}</p><h2>${program}</h2><p>${organization}</p><span class="badge">${version}</span><div class="group">${b('details','Zobacz zasady programu','primary')}</div></section>`
    if(entrance==='COMPETE' && participation) body+=b('standings','Klasyfikacja OPEN')
  } else if (route==='standings' || route==='appeal') {
    const snapshot=resultVersion || participation
    const context=program+' · '+snapshot+' · '+dateRange+' · OPEN'
    if(route==='appeal') {
      title='Pomoc i własna sprawa'
      body=`<section class="card"><h2>Odwołanie od wyniku</h2><p>${context}</p><strong>Dystans · ${amount}</strong><p>Wskaż, co wymaga sprawdzenia w Twoim wyniku. Członkostwo w klubie nie jest wymagane.</p><p>To podgląd. Niczego nie wysłano ani nie zmieniono.</p></section>${b('standings','Wróć do klasyfikacji')}`
    } else {
      title='Klasyfikacja OPEN'
      const rows=[['Sosna','28,4 km'],['Brzoza','12,1 km']]
      if(hasResult) rows.splice(zero?2:1,0,['Ty',amount])
      const status=resultVersion?'Wynik finalny · historia':'Wynik tymczasowy'
      body=`<section class="board">
        <p class="eyebrow">${program}</p>
        <div class="period">${dateRange} · ${snapshot}</div>
        <div class="summary"><div><small>Twoje miejsce</small><strong>${hasResult?(zero?'3.':'2.'):'—'}</strong></div>
        <div><small>Twój dystans</small><strong>${hasResult?amount:'—'}</strong></div></div>
        <p class="qualify">${hasResult?status+' · Zaliczono do OPEN':'Brak wyniku · Udział potwierdzony'}</p>
        <ol>${rows.map(([name,value],i)=>`<li class="${name==='Ty'?'mine':''}"><span>${i+1}.</span> ${name} <strong>${value}</strong></li>`).join('')}</ol></section>
        ${!hasResult?'<p>Bez wyniku nie przypisujemy miejsca ani 0 km.</p>':''}
        ${resultVersion?'<p>To zapis V1. Aktualne zasady V2 dotyczą osobnej klasyfikacji.</p>':''}
        <div class="group">${b('result','Mój wynik','primary')}${b('details','Zasady programu · '+version)}${hasResult?b('appeal','Odwołaj się od wyniku','link'):''}</div>`
    }
  } else if (route==='details') {
    title=program
    body=`<p>${organization} · ${entrance}</p><section class="card"><h2>Zasady programu</h2>${facts(version)}<p>Sam udział w programie nie oznacza członkostwa ani kwalifikacji wyniku.</p></section>`
    if (changed) body+=state('Zasady mają nową wersję','Przeczytaj V3 i zdecyduj na nowo. Zgłoszenie z V2 nie zostało zapisane.')
    if (participation) {
      body+=state('Udział potwierdzony',`Twoje zgłoszenie dotyczy ${participation}. Członkostwo bez zmian.`)
      body+='<div class="group">'+b('result','Zobacz mój wynik','primary')+'</div>'
    } else if (applied) {
      body+=state('Udział niepotwierdzony','Nie utworzono potwierdzonego udziału. Nie ponawiaj zgłoszenia bez sprawdzenia statusu.')
      body+='<div class="group">'+b('status','Sprawdź status zgłoszenia','primary')+'</div>'
    } else {
      body+='<div class="group">'+b('join','Przejdź do zapisu','primary')+'</div>'
    }
  } else if (route==='join') {
    title='Zapis do programu'
    body=`<section class="card"><h2>${program}</h2>${facts(version)}<p>Wybór dotyczy tylko tego programu. Nie zmienia członkostwa w organizacji.</p><label class="check"><input type="checkbox" id="join-check">Chcę wziąć udział według zasad ${version}</label><div class="group"><button type="button" class="primary" data-action="confirm" disabled>Potwierdź udział</button>${b('details','Nie teraz')}</div></section>`
  } else if (route==='result') {
    title='Mój wynik'
    const result = historical === 'tymczasowy' || historical === 'finalny'
    const ver=historical === 'finalny' ? 'V1 · zapis historyczny' : participation

    body=`<section class="card"><h2>${program}</h2>${facts(ver)}${result
      ? state(historical==='finalny'?'Wynik finalny · historia':'Wynik tymczasowy',amount+' · Zaliczono do kategorii OPEN w tej wersji programu.')
      : state('Brak wyniku','Udział jest potwierdzony, ale nie ma jeszcze wyniku do pokazania. To nie jest 0 km.')}</section>`
    if(entrance==='COMPETE') body+=b('standings','Klasyfikacja OPEN','primary')
    body+='<div class="group">'+b('details','Wróć do programu')+'</div>'
  }
  if (!shared && access && version && route!=='list' && !sections[route] && route!=='standings') body+='<div class="bridge-back">'+b('list','Wróć do listy')+'</div>'
  const hero=['standings','goal'].includes(route) && access
  const label=sections[route]?'4VELO':shared?'COOPERATE':entrance
  return `<div class="frame athlete ${shared?'coop':''}"><main>
    <div class="brand"><img src="../e5-10/assets/logo.png" alt="4VELO"><span>Próbka</span></div>
    <div class="${hero?'race':'heading'}"><p class="eyebrow">${label==='COMPETE'?icon(cup):label==='COOPERATE'?icon(teamIcon):''}${label}</p>
    <h1 tabindex="-1">${title}</h1></div>
    ${body}${access && version?navigation():''}</main></div>`
}
function render(focus=false, targetSelector='h1') {
  document.getElementById('ops-style').media=perspective==='ops'?'all':'not all'
  root.innerHTML=demo?athlete():`
    <header><img src="../e5-10/assets/logo.png" alt="4VELO"><p class="eyebrow">Próbka projektowa · bez rzeczywistych danych</p></header>
    <div class="switcher" aria-label="Sterowanie testem"><span class="eyebrow">Perspektywa w próbce</span>
      <button type="button" data-action="ops" aria-pressed="${perspective==='ops'}">Organizator</button>
      <button type="button" data-action="compete" aria-pressed="${perspective==='athlete' && entrance==='COMPETE'}">Zawodnik · COMPETE</button>
      <button type="button" data-action="organization" aria-pressed="${perspective==='athlete' && entrance!=='COMPETE'}">Zawodnik · Organizacja</button>
    </div>
    ${perspective==='ops'?ops():athlete()}`
  if (focus) {
    root.querySelector(targetSelector)?.focus({preventScroll:true})
    root.querySelector('main')?.scrollIntoView()
  }
}
root.onchange=e=> {
  if(e.target.id!=='join-check') return
  const confirm=root.querySelector('[data-action=confirm]')
  if (confirm) confirm.disabled=!e.target.checked
}
root.onclick=e=>{
  const id=e.target.closest('button[data-action]')?.dataset.action
  if(!id) return
  if(perspective==='athlete' && access && Object.hasOwn(sections,id)) route=id
  else if(demo && access && sharedRoutes.includes(id)) {
    shared=true
    route=id
    if(fixture==='utrata' && id==='contribution') access=false
  } else if(shared && access && route==='contribution' && id==='correction') {
    corrected=true
  } else if(demo && access && id==='compete') {
    shared=false
    route='standings'
  } else if(id==='ops') perspective='ops'
  else if(['compete','organization'].includes(id)) {
    perspective='athlete'; entrance=id==='compete'?'COMPETE':'Organizacja'; route='list'
  } else if(perspective==='ops') {
    if(id==='review' && opsPage==='draft') opsPage='review'
    else if(id==='draft' && opsPage==='review') opsPage='draft'
    else if(id==='publish' && opsPage==='review') { version='V2'; opsPage='published' }
  } else if(access && version) {
    if(id==='join' && route==='details' && !participation && !applied) {
      route='join'; reviewed=version
    } else if(id==='confirm' && route==='join' && root.querySelector('#join-check')?.checked) {
      route='details'
      if(fixture==='utrata') { access=false; route='list' }
      else if(fixture==='wersja' && !changed) { version='V3'; changed=true }
      else if(fixture==='nieznany') applied=true
      else if(reviewed===version && !participation) { participation=reviewed; changed=false }
    } else if(['list','details'].includes(id)) route=id
    else if(id==='standings' && participation) route='standings'
    else if(id==='appeal' && route==='standings' && hasResult) {
      if(fixture==='utrata') { access=false; route='list' }
      else route='appeal'
    }
    else if(id==='result' && participation) route='result'
    else if(id==='status' && applied) {
      render(false)
      const msg=root.querySelector('[role=status] p')
      msg.textContent='Nadal brak potwierdzenia. Niczego nie zgłoszono ponownie.'
      const status=msg.parentElement
      status.tabIndex=-1
      status.focus()
      return
    }
  }
  render(true)
}
render()
