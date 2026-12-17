'use strict'

const returningExample = new URLSearchParams(location.search).get('osoba') === 'wraca'
const alreadyAcceptedExample = () => returningExample && !pendingConditions()
  && !conditionsFixtures.has('warunki') && !recoveryFixture
const pillars = [
  ['COMPETE',cup],
  ['COOPERATE',teamIcon],
  ['EXPLORE','M12 22S5 15 5 9a7 7 0 0 1 14 0c0 6-7 13-7 13z M12 12a3 3 0 1 1 0-6 3 3 0 0 1 0 6z'],
  ['PROGRESS','M3 21h18 M4 17v-4h3v4z M10 17V9h3v8z M16 17V5h3v12z']
]
let todayAllowed = false
function openToday() {
  todayAllowed = true
  draw('today')
}
function mountDashboard(panel, view) {
  const button = (label,id,style='tile',body='') => `<button type="button" class="${style}" data-id="${id}"${view === id ? ' aria-current="page"' : ''}>${label}${body}</button>`
  const header = '<header><img class="logo" src="../assets/logo.png" alt="4VELO"><span class="demo">Próbka</span></header>'
  const nav = alpineNavigation(/^pillar[0-3]$/.test(view) ? 'pillars' : view, 'data-id')
  const historyTitle = returningExample ? 'Jazda testowa' : 'Jeszcze bez przejazdów'
  const historyDesc = returningExample ? 'Przykładowy wpis zachowany dla wracającej osoby.' : 'Tu zobaczysz swoje zapisane jazdy.'
  const hero = '<div class="today-hero"><h1 tabindex="-1">Gotowy<br>na jazdę?</h1><div class="rule"></div><p>Trenuj, odkrywaj i jedź razem z innymi.</p></div>'
  const pCards = '<div class="pillars">' + pillars.map(([label,svg],i)=>button(label,'pillar'+i,'tile','').replace('>'+label,'><svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+svg+'"></path></svg>'+label)).join('') + '</div>'
  if (view === 'today') {
    panel.innerHTML = header + hero + '<div class="today-body">' + button('Rozpocznij jazdę','ride','primary','<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 2l16 10L5 22z"></path></svg>') + '<h2>Twoja aktywność</h2>' + button(historyTitle,'activities','tile','<span>'+historyDesc+'</span>') + '<h2>Cztery filary 4VELO</h2>' + pCards + '</div>' + nav
  } else {
    const pages = {
      ride:['Przygotowanie jazdy','Tutaj zaczyna się przygotowanie. Próbka nie uruchamia zapisu i nie tworzy aktywności.'],
      activities:['Aktywności','Historia w próbce nie pobiera ani nie modyfikuje prawdziwych danych.'],
      pillars:['Cztery filary 4VELO','Wybierz filar. Żaden nie jest warunkiem korzystania z podstawowych funkcji.'],
      teams:['Organizacje','Próbka kończy się przed listą organizacji. Klub nie jest wymagany.'],
      account:['Konto','Próbka kończy się przed ustawieniami konta.'],
      map:['Mapa','Próbka kończy się przed mapą.']
    }
    const selected = view.match(/^pillar([0-3])$/)
    const [title,desc] = selected ? [pillars[Number(selected[1])][0],'Wejście do filaru. Próbka nie tworzy programu ani wyniku.'] : pages[view]
    const extra = view === 'activities' ? '<div class="tile"><strong>'+historyTitle+'</strong><p>'+historyDesc+'</p></div>' : view === 'pillars' ? pCards : ''
    panel.innerHTML = header + '<section class="dash-sub"><h1 tabindex="-1">'+title+'</h1><p>'+desc+'</p>'+extra+button('Wróć do Dzisiaj','today','secondary')+'</section>'+nav
  }
}
function dashboardView(id) {
  return ['today','activities','pillars','teams','account','map','ride','pillar0','pillar1','pillar2','pillar3'].includes(id)
}
