'use strict'

const target = document.querySelector('#ops')
const fixture = new URLSearchParams(location.search).get('przyklad')
let scope = 'ride-org'
let stage = 'list'
let lost = false
let published = false
const identity = 'Organizacja testowa A'
const program = 'Jazda klubowa · przykład'
const template = 'TPL-01 · wydarzenie bez wyniku'

function button(action,label,cls='') {
  return `<button type="button" class="${cls}" data-action="${action}">${label}</button>`
}
function render(focus=false) {
  const valid = scope === 'ride-org' && !lost
  if (lost && scope==='ride-org') stage='denied'
  const context = valid ? `<li>${identity}</li>${stage !== 'list' ? `<li>${program}</li><li>${published ? 'V2 · obowiązuje' : 'V2 · robocza'}</li>` : ''}` : (scope==='empty-org' ? '<li>Organizacja testowa B</li>' : '')
  const titles = {list:'Programy',draft:'Wersja robocza',review:'Kontrola publikacji',published:'Publikacja potwierdzona',conflict:'Nie opublikowano',denied:'Brak dostępu'}
  const fields = `<dl><div><dt>Szablon w scenariuszu</dt><dd>${template}</dd></div><div><dt>Wersja robocza</dt><dd>V2</dd></div><div><dt>Wersja obowiązująca</dt><dd>${published ? 'V2' : 'V1'}</dd></div></dl>`
  let card=''
  if (stage==='denied') {
    card='<div role="alert" class="notice">Uprawnienie do działania nie jest już potwierdzone. Nie wykonano publikacji.</div><section class="card"><p>Publikacja zmienia program widoczny dla innych, dlatego wymaga aktualnego uprawnienia organizatora. To nie jest awaria. Nic nie zostało zmienione.</p><div class="group">'+button('choose-scope','Wybierz inny zakres','primary')+'</div></section>'
  } else if (stage==='list' && !valid) {
    card='<section class="card"><h2>Brak programów w tym zakresie</h2><p>To dozwolona, pusta organizacja w scenariuszu. Nie pokazujemy listy z poprzedniego kontekstu.</p><div class="group">'+button('scope-a','Przejdź do organizacji testowej A','primary')+'</div></section>'
  } else if (stage==='list') {
    card=`<section class="card"><span class="badge">${published ? 'Obowiązuje V2' : 'Obowiązuje V1 · szkic V2'}</span><h2>${program}</h2><p>${template}</p><div class="group">${published ? button('result','Sprawdź publikację') : button('draft','Otwórz wersję roboczą','primary')}</div></section>`
  } else if (stage==='draft') {
    card=`<section class="card"><h2>Konfiguracja przykładu</h2>${fields}<p>Szkic nie jest publikacją. W próbce nie dodajemy parametrów do katalogu.</p><div class="group">${button('review','Sprawdź publikację','primary')}${button('list','Wróć do programów')}</div></section>`
  } else if (stage==='review') {
    card=`<section class="card"><h2>Skutek potwierdzenia</h2>${fields}<p>Wersja V2 stanie się bieżąca tylko po potwierdzonym skutku. Wersja V1 pozostanie w historii. W próbce nic nie jest wysyłane.</p><div class="group">${button('confirm','Potwierdź w symulacji','primary')}${button('draft','Wróć do szkicu')}</div></section>`
  } else if (stage==='published') {
    card=`<section class="card"><h2>V2 obowiązuje w symulacji</h2><p>V1 pozostaje w historii. Nic nie opublikowano w prawdziwym systemie.</p>${fields}<div class="group">${button('list','Wróć do programów','primary')}</div></section>`
  } else if (stage==='conflict') {
    card=`<section class="card"><h2>Konflikt wersji</h2><p>Wersja V1 nadal obowiązuje. Sprawdź bieżący stan przed ponowną decyzją.</p>${fields}<div class="group">${button('list','Wróć do programów','primary')}</div></section>`
  }
  target.innerHTML=`
    <header><img src="../e5-10/assets/logo.png" alt="4VELO"><p class="eyebrow">OPERATIONS · Próbka projektowa</p></header>
    <div class="frame"><aside><p class="tiny">Kontekst pracy</p>
      <label for="ops-scope">Organizacja</label>
      <select id="ops-scope"><option value="ride-org" ${scope==='ride-org'?'selected':''} ${lost?'disabled':''}>${lost ? 'Wybierz zakres' : 'Testowa A'}</option><option value="empty-org" ${scope==='empty-org'?'selected':''}>Testowa B</option></select>
      <p class="scope-note">Zakres i uprawnienia są scenariuszem, nie prawdziwymi danymi.</p>
    </aside>
    <main>
     <ul class="context" aria-label="Bieżący kontekst operacji">${context}</ul>
     <h1 tabindex="-1">${titles[stage]}</h1>
     <p>${valid ? 'Organizacja → program → wersja' : 'Panel organizatora'}</p>
     ${card}
    </main></div>`
  if (focus) target.querySelector('h1')?.focus({preventScroll:true})
}
target.onchange=event=>{
  if(event.target.id!=='ops-scope') return
  scope=event.target.value
  stage='list'
  render()
  target.querySelector('#ops-scope').focus()
}
target.onclick=event=>{
  const id=event.target.closest('button[data-action]')?.dataset.action
  if (id==='choose-scope') {
    target.querySelector('#ops-scope').focus()
    return
  }
  if (id==='scope-a' && scope==='empty-org') {
    scope='ride-org'; stage='list'; render(true)
    return
  }
  if (!id || scope!=='ride-org' || lost) return
  if (id==='confirm' && stage==='review') {
    if (fixture==='utrata') { lost=true; stage='denied' }
    else if (fixture==='konflikt') stage='conflict'
    else { published=true; stage='published' }
  } else if (['list','draft','review'].includes(id)) stage=id
  else if (id==='result' && published) stage='published'
  render(true)
}
render()
