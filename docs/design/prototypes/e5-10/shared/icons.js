'use strict'
// DS04-T02: jedno źródło ikon liniowych (siatka 24, ID jak w DS04-T01/README.md). Ścieżki 1:1 ze stanu sprzed T02.
// Wszystkie ikony są ozdobne (aria-hidden): nazwę niesie widoczna etykieta obok. Znacznik svg występuje tylko tutaj (kontrola icons_check.py).
// Decyzja DS04-D06: SVG jest wycofywane z UI 4VELO (docelowo PNG); nowych SVG nie dodawać (kontrola svg_freeze_check.py).
const AV_ICONS = Object.freeze({
  explore: 'M12 22S5 15 5 9a7 7 0 0 1 14 0c0 6-7 13-7 13z M12 12a3 3 0 1 1 0-6 3 3 0 0 1 0 6z',
  progress: 'M3 21h18 M4 17v-4h3v4z M10 17V9h3v8z M16 17V5h3v12z',
  play: 'M5 2l16 10L5 22z'
})
// DS04-D06 / DS04-D08: ikony PNG wariantu B (kreska 1,5 px, 24 px na siatce, srcset 1x/2x/3x), kopia z design-system/DS04-PNG/icons.
// Nazwa ikony w katalogu -> nazwa pliku. Obraz jest ozdobny (alt="" aria-hidden): nazwę niesie widoczna etykieta przycisku.
const AV_PNG = Object.freeze({
  home: 'nav-today',
  'activities-shared': 'nav-activity',
  'activities-flow': 'nav-activity',
  cup: 'nav-pillars',
  team: 'nav-teams',
  account: 'nav-account',
  map: 'nav-map',
  check: 'ui-check'
})
const AV_ICON_BASE = (document.currentScript && document.currentScript.src) ? new URL('../assets/icons/', document.currentScript.src).href : ''
function avIcon(name, theme) {
  if (name in AV_PNG) {
    const dir = AV_ICON_BASE + (theme === 'night' ? 'night/' : 'day/'), stem = AV_PNG[name]
    return '<img class="av-icon" src="' + dir + stem + '.png" srcset="' + dir + stem + '.png 1x, ' + dir + stem + '@2x.png 2x, ' + dir + stem + '@3x.png 3x" width="24" height="24" alt="" aria-hidden="true">'
  }
  if (!(name in AV_ICONS)) throw new Error('Nieznana ikona: ' + name)
  return '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + AV_ICONS[name] + '"></path></svg>'
}
