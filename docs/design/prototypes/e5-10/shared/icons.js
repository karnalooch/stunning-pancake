'use strict'
// DS04-T02: jedno źródło ikon liniowych (siatka 24, ID jak w DS04-T01/README.md). Ścieżki 1:1 ze stanu sprzed T02.
// Wszystkie ikony są ozdobne (aria-hidden): nazwę niesie widoczna etykieta obok. Znacznik svg występuje tylko tutaj (kontrola icons_check.py).
// Decyzja DS04-D06: SVG jest wycofywane z UI 4VELO (docelowo PNG); nowych SVG nie dodawać (kontrola svg_freeze_check.py).
const AV_ICONS = Object.freeze({
  home: 'M2 11l10-8 10 8 M5 10v11h5v-6h4v6h5V10',
  'activities-shared': 'M5 22a3.75 3.75 0 1 0 0-7.5 3.75 3.75 0 0 0 0 7.5z M19 22a3.75 3.75 0 1 0 0-7.5 3.75 3.75 0 0 0 0 7.5z M5 18.25h6l-1.25-5z M16 13.25L11 18.25 M16 13.25l3 5 M15.5 11.75h1.5 M17.75 6.25a1.5 1.5 0 1 0 0 .01 M9.5 11l5.5-2.75 1 3.5 M9.5 11l3.75 2-1.75 5.25',
  'activities-flow': 'M5 19a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M19 19a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M5 15l4-7 4 7h6l-4-10h3 M7 8h4',
  cup: 'M7 3h10v5c0 3-2 5-5 5S7 11 7 8V3z M7 5H3v2c0 3 2 4 5 4 M17 5h4v2c0 3-2 4-5 4 M12 13v5 M8 21h8l-1-3H9z',
  team: 'M12 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M6 20v-3a6 6 0 0 1 12 0v3H6z M5 10a2 2 0 1 0 0-4 M19 10a2 2 0 1 1 0-4 M5 12a4 4 0 0 0-3 4v2h2 M19 12a4 4 0 0 1 3 4v2h-2',
  account: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21a8 8 0 0 1 16 0',
  map: 'M3 5l6-3 6 3 6-3v17l-6 3-6-3-6 3V5z M9 2v17 M15 5v17',
  explore: 'M12 22S5 15 5 9a7 7 0 0 1 14 0c0 6-7 13-7 13z M12 12a3 3 0 1 1 0-6 3 3 0 0 1 0 6z',
  progress: 'M3 21h18 M4 17v-4h3v4z M10 17V9h3v8z M16 17V5h3v12z',
  play: 'M5 2l16 10L5 22z'
})
function avIcon(name) {
  if (!(name in AV_ICONS)) throw new Error('Nieznana ikona: ' + name)
  return '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + AV_ICONS[name] + '"></path></svg>'
}
