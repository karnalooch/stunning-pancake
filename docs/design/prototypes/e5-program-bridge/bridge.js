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

const demo=params.has('compete')
if(demo) {
  perspective='athlete'
  version=participation='V2'
  route='standings'
}
const hasResult=['tymczasowy','finalny'].includes(historical)
const zero=params.get('wartosc')==='zero'
const amount=zero?'0,0 km':'19,6 km'
const resultVersion=historical==='finalny'?'V1':null

function b(id,label,cls='') {
  return `<button type="button" class="${cls}" data-action="${id}">${label}</button>`
}
function facts(ver) {
  return `<dl><div><dt>Wersja zasad</dt><dd>${ver}</dd></div><div><dt>Okres</dt><dd>${dateRange}</dd></div><div><dt>Metryka</dt><dd>Dystans (MET-01)</dd></div><div><dt>Kategoria programu</dt><dd>OPEN (CAT-01)</dd></div></dl>`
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
function athlete() {
  let title='Programy'
  let body='<p>W tej próbce można wejść do programu z filaru albo z organizacji.</p>'
  if (!access || !version) {
    title='Programy'
    body=state('Brak dostępnych programów','Nie ma teraz programu, który można tu pokazać.')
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
      body=`<p>${program} · ${dateRange}</p>
        <section class="board"><p class="eyebrow">${resultVersion?'Historia · wynik finalny':'Klasyfikacja tymczasowa'} · ${snapshot}</p>
        <h2>Dystans <small>MET-01 · CAT-01</small></h2>
        <ol>${rows.map(([name,value])=>`<li class="${name==='Ty'?'mine':''}">${name} <strong>${value}</strong></li>`).join('')}</ol></section>
        <section class="card"><h2>${hasResult?'Twój wynik kwalifikuje się':'Brak wyniku'}</h2>
        <p>${hasResult?'W tej wersji programu Twój dystans zaliczono do kategorii OPEN.':'Masz potwierdzony udział. Bez wyniku nie przypisujemy miejsca ani 0 km.'}</p>
        ${resultVersion?'<p>To zapis V1. Aktualne zasady V2 dotyczą osobnej klasyfikacji.</p>':''}
        <div class="group">${b('details','Zasady programu · '+version,'primary')}${b('result','Mój wynik')}${hasResult?b('appeal','Odwołaj się od wyniku'):''}</div></section>`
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
      ? state(historical==='finalny'?'Wynik finalny · historia':'Wynik tymczasowy',amount+' · wartość testowa. Przypisanie w tym wyniku: OPEN (CAT-01). Bez przeniesienia do nowszej wersji.')
      : state('Brak wyniku','Udział jest potwierdzony, ale nie ma jeszcze wyniku do pokazania. To nie jest 0 km.')}</section>`
    if(entrance==='COMPETE') body+=b('standings','Klasyfikacja OPEN','primary')
    body+='<div class="group">'+b('details','Wróć do programu')+'</div>'
  }
  if (access && version && route!=='list') body+='<div class="bridge-back">'+b('list','Wróć do listy')+'</div>'
  return `<div class="frame athlete"><main><p class="eyebrow">PERSONAL</p><h1 tabindex="-1">${title}</h1>${body}</main></div>`
}
function render(focus=false, targetSelector='h1') {
  root.innerHTML=`
    <header><img src="../e5-10/assets/logo.png" alt="4VELO"><p class="eyebrow">Próbka projektowa · bez rzeczywistych danych</p></header>
    <div class="switcher" aria-label="Sterowanie testem"><span class="eyebrow">Perspektywa w próbce</span>
      <button type="button" data-action="ops" aria-pressed="${perspective==='ops'}">Organizator</button>
      <button type="button" data-action="compete" aria-pressed="${perspective==='athlete' && entrance==='COMPETE'}">Zawodnik · COMPETE</button>
      <button type="button" data-action="organization" aria-pressed="${perspective==='athlete' && entrance!=='COMPETE'}">Zawodnik · Organizacja</button>
    </div>
    ${perspective==='ops'?ops():athlete()}`
  if (focus) root.querySelector(targetSelector)?.focus()
}
root.onchange=e=> {
  if(e.target.id!=='join-check') return
  const confirm=root.querySelector('[data-action=confirm]')
  if (confirm) confirm.disabled=!e.target.checked
}
root.onclick=e=>{
  const id=e.target.closest('button[data-action]')?.dataset.action
  if(!id) return
  if(id==='ops') perspective='ops'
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
