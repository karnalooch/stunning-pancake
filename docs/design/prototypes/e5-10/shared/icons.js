'use strict'
// DS04-T02: jedno źródło ikon (siatka 24, ID jak w DS04-T01/README.md). Wszystkie ikony są ozdobne (alt="" aria-hidden): nazwę niesie widoczna etykieta obok.
// Decyzja DS04-D06: w UI 4VELO nie ma SVG; nowych SVG nie dodawać (kontrola svg_freeze_check.py, tryb --post-migration).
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
  check: 'ui-check',
  play: 'ui-play',
  explore: 'ui-explore',
  progress: 'ui-progress'
})
const AV_ICON_BASE = (document.currentScript && document.currentScript.src) ? new URL('../assets/icons/', document.currentScript.src).href : ''
function avIcon(name, theme) {
  if (name in AV_PNG) {
    const dir = AV_ICON_BASE + (theme === 'night' ? 'night/' : 'day/'), stem = AV_PNG[name]
    return '<img class="av-icon" src="' + dir + stem + '.png" srcset="' + dir + stem + '.png 1x, ' + dir + stem + '@2x.png 2x, ' + dir + stem + '@3x.png 3x" width="24" height="24" alt="" aria-hidden="true">'
  }
  throw new Error('Nieznana ikona: ' + name)
}
