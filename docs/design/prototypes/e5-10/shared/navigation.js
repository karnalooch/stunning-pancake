'use strict'
// Icon paths follow the R1 F dashboard.
const teamIcon='M12 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M6 20v-3a6 6 0 0 1 12 0v3H6z M5 10a2 2 0 1 0 0-4 M19 10a2 2 0 1 1 0-4 M5 12a4 4 0 0 0-3 4v2h2 M19 12a4 4 0 0 1 3 4v2h-2'
const cup='M7 3h10v5c0 3-2 5-5 5S7 11 7 8V3z M7 5H3v2c0 3 2 4 5 4 M17 5h4v2c0 3-2 4-5 4 M12 13v5 M8 21h8l-1-3H9z'
const icon=path=>`<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${path}"/></svg>`
function alpineNavigation(active, attribute='data-action') {
  const tabs = [
    ['Dzisiaj','today','M2 11l10-8 10 8 M5 10v11h5v-6h4v6h5V10'],
    ['Aktywności','activities','M5 22a3.75 3.75 0 1 0 0-7.5 3.75 3.75 0 0 0 0 7.5z M19 22a3.75 3.75 0 1 0 0-7.5 3.75 3.75 0 0 0 0 7.5z M5 18.25h6l-1.25-5z M16 13.25L11 18.25 M16 13.25l3 5 M15.5 11.75h1.5 M17.75 6.25a1.5 1.5 0 1 0 0 .01 M9.5 11l5.5-2.75 1 3.5 M9.5 11l3.75 2-1.75 5.25'],
    ['Filary','pillars',cup], ['Organizacje','teams',teamIcon],
    ['Konto','account','M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21a8 8 0 0 1 16 0'],
    ['Mapa','map','M3 5l6-3 6 3 6-3v17l-6 3-6-3-6 3V5z M9 2v17 M15 5v17']
  ].map(([label,id,svg])=>`<button type="button" ${attribute}="${id}" ${id===active?'aria-current="page"':''}>${icon(svg)}${label}</button>`)
  const map=tabs.pop()
  return `<nav aria-label="Nawigacja próbki" class="dash-nav"><div class="rail">${tabs.join('')}</div>${map}</nav>`
}
