'use strict'

const rideParams = new URLSearchParams(location.search)
let ride = { kind:'outdoor', phase:'ready', record:null }
function rideAttempt() {
  if (ride.phase !== 'ready') return
  ride.phase = rideParams.get('start') === 'brak' ? 'unknown' : 'active'
}
function stopRide() {
  if (!['active','paused'].includes(ride.phase)) return
  ride.record ??= { kind:ride.kind, received:false, processed:false }
  ride.phase = 'finished'
}
function readRideStatus() {
  if (!ride.record || rideParams.get('zapis') === 'offline') return
  if (!ride.record.received) ride.record.received = true
  else ride.record.processed = true
}
function rideLabel() {
  return ride.record.processed ? 'Przetworzono' : ride.record.received ? 'Przyjęto · trwa przetwarzanie' : 'Na urządzeniu · oczekuje na wysłanie'
}
function rideElement(id,title,css='tile') {
  return `<button type="button" class="${css}" data-ride="${id}">${title}</button>`
}
function mountRide(panel,view) {
  function title(label,note='') {
    return `<h1 tabindex="-1">${label}</h1>${note ? '<p>'+note+'</p>' : ''}`
  }
  const action = rideElement
  const head = '<header><img class="logo" src="../assets/logo.png" alt="4VELO"><span class="demo">Próbka</span></header>'
  let confirming = false
  let notice = ''
  function render(focus=false) {
    if (view === 'ride') {
      if (['active','paused'].includes(ride.phase)) view = 'meter'
      else if (ride.phase === 'finished') view = 'summary'
    }
    const blocked = ride.phase === 'unknown'
    if (view === 'meter') {
      const paused = ride.phase === 'paused'
      const indoor = ride.kind === 'indoor'
      const gpsMissing = rideParams.get('pomiar') === 'brak'
      const missing = indoor || gpsMissing
      const speed = missing ? '—' : paused ? '0,0' : '31,4'
      const state = paused ? 'Pauza' : 'Zapis trwa'
      function metric(name,value,unit,note='') {
        return `<div><dt>${name}</dt><dd>${value} <span>${unit}</span></dd><dd class="ride-note"><small>${note}</small></dd></div>`
      }
      panel.innerHTML = `<section class="ride-shell" data-night="${rideParams.get('tryb') === 'noc'}">
        <header><div><h1 tabindex="-1">Jazda</h1><div class="rule"></div></div><span class="ride-chip" data-paused="${paused}">${state}</span></header>
        <div class="ride-speed"><div>Prędkość</div><strong>${speed} <span>km/h</span></strong><p>${indoor ? 'Brak pomiaru prędkości' : gpsMissing ? 'Brak sygnału GPS' : paused ? 'Pomiar podczas postoju' : ''}</p></div>
        <dl class="ride-grid">
          ${metric('Dystans',indoor?'—':'19,6','km',indoor?'Brak pomiaru':gpsMissing?'Ostatni odczyt':'')}
          ${metric('Czas jazdy','00:42:18','')}
          ${metric('Śr. prędkość',indoor?'—':'27,8','km/h',indoor?'Brak pomiaru':gpsMissing?'Ostatni odczyt':'')}
          ${metric('Tętno',missing?'—':'146','ud./min',missing?'Brak pomiaru':'')}
        </dl>
        ${confirming ? '<div class="ride-confirm" role="status">Zakończyć tę sesję? Po potwierdzeniu przejdziesz do podsumowania próbki.</div>' : ''}
        <div class="ride-actions">${confirming
          ? action('keep','Wróć do jazdy')+action('finish','Potwierdź zakończenie')
          : action('pause',paused?'Wznów':'Pauza')+action('end','Zakończ')}</div></section>`
    } else {
      let body=''
      if (view === 'ride') {
        body = title('Przygotowanie jazdy','To symulacja bez GPS, czujników i zapisu prawdziwej jazdy.')
        if (blocked) body += '<p class="ride-status" role="status">Nie udało się potwierdzić rozpoczęcia. Nie uruchamiamy drugiej sesji.</p>'+action('check-start','Sprawdź stan','primary')
        else body += `<label for="ride-kind">Rodzaj jazdy</label><select class="av-field av-field--select-compact" id="ride-kind"><option value="outdoor"${ride.kind==='outdoor'?' selected':''}>Na zewnątrz</option><option value="indoor"${ride.kind==='indoor'?' selected':''}>Indoor</option></select><p class="ride-status">Dostępne pomiary w symulacji: ${ride.kind === 'indoor' ? 'czas; tętno niedostępne' : rideParams.get('pomiar')==='brak' ? 'czas; brak sygnału GPS' : 'GPS, czas i tętno'}. Zapis nie oznacza kwalifikacji.</p>`+action('start','Rozpocznij zapis','primary')
        if (notice) body += '<p class="ride-status" role="status">'+notice+'</p>'
        body += action('home','Wróć do Dzisiaj','secondary')
      } else if (view === 'summary') {
        body = title('Podsumowanie jazdy','Sesję zakończono w symulacji.') + stateCard()
          + (!ride.record.processed?action('check-sync','Sprawdź status','primary'):'')
          + action('history','Zobacz w historii','secondary')
      } else if (view === 'history') {
        body = title('Aktywności','Jedna testowa aktywność. Nie użyto prawdziwych danych.')
          + '<div data-record="RIDE-DEMO-1">'+action('detail','Jazda testowa · '+rideLabel())+'</div>'
          + action('home','Wróć do Dzisiaj','secondary')
      } else if (view === 'detail') {
        body = title('Jazda testowa','Typ: '+(ride.record.kind==='outdoor'?'na zewnątrz (GPS w scenariuszu)':'indoor'))
          + stateCard() + '<p>Stan zapisu nie jest informacją o wyniku w programie.</p>'
          + (!ride.record.processed?action('check-sync','Sprawdź status','primary'):'')
          + action('history','Wróć do historii','secondary')
      }
      panel.innerHTML = head + '<section class="dash-sub ride-review">'+body+'</section>'
    }
    if (focus) { window.scrollTo(0,0); panel.querySelector('h1')?.focus({preventScroll:true}) }
  }
  function stateCard() {
    return '<div class="tile" data-record="RIDE-DEMO-1"><strong>'+rideLabel()+'</strong><p>'
      + (ride.record.processed ? 'Potwierdzono przetworzenie danych w próbce. To nie jest wynik klasyfikacji.' : ride.record.received
        ? 'Potwierdzono przyjęcie. Wynik przetwarzania nie jest jeszcze znany.'
        : 'Zachowano na urządzeniu w scenariuszu. Wysłanie nie jest potwierdzone.')+'</p></div>'
  }
  panel.onchange = event=> {
    if (event.target.id === 'ride-kind' && ride.phase === 'ready') { ride.kind = event.target.value; render(); panel.querySelector('#ride-kind').focus() }
  }
  panel.onclick = event=> {
    const id=event.target.closest('button[data-ride]')?.dataset.ride
    if (!id) return
    if (id==='start' && view==='ride') {
      rideAttempt()
      if (ride.phase === 'active') view='meter'
    } else if (id==='check-start' && ride.phase==='unknown') {
      notice='Nadal brak potwierdzenia. Niczego nie wysłano ponownie.'
    } else if (id==='pause' && view==='meter') {
      ride.phase=ride.phase==='paused'?'active':'paused'
    } else if (id==='end' && view==='meter') {
      confirming=true
    } else if (id==='keep' && view==='meter') {
      confirming=false
    } else if (id==='finish' && view==='meter' && confirming) {
      stopRide()
      view='summary'
    } else if (id==='check-sync' && ['summary','detail'].includes(view)) {
      readRideStatus()
    } else if (id==='history' && ride.record) {
      draw('activities')
      return
    } else if (id==='detail' && ride.record) {
      view=id
    } else if (id==='home' && view!=='meter') {
      draw('today')
      return
    }
    render(true)
  }
  panel.onkeydown = event=>{
    if (event.key!=='Escape') return
    event.stopPropagation()
    if (view==='meter') { if (confirming) { confirming=false; render(true) } }
    else if (view==='detail') draw('activities')
    else if (view==='summary' || view==='history' || view==='ride') draw('today')
  }
  render()
}
