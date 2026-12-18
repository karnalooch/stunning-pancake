'use strict'
// Icon paths follow the R1 F dashboard.
function alpineNavigation(active, attribute='data-action') {
  const tabs = [
    ['Dzisiaj','today','home'],
    ['Aktywności','activities','activities-shared'],
    ['Filary','pillars','cup'], ['Organizacje','teams','team'],
    ['Konto','account','account'],
    ['Mapa','map','map']
  ].map(([label,id,ico])=>`<button type="button" ${attribute}="${id}" ${id===active?'aria-current="page"':''}>${avIcon(ico)}${label}</button>`)
  const map=tabs.pop()
  return `<nav aria-label="Nawigacja próbki" class="dash-nav"><div class="rail">${tabs.join('')}</div>${map}</nav>`
}
