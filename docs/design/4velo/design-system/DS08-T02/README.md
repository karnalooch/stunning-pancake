# DS08-T02 · poprawki semantyki 1:1 (bez zmiany wyglądu)

18 grudnia 2026 · design/423-first-run · #423 · decyzja DS08-P02 (A) · [rejestr](../DS-08_DECYZJE.md)

Status: **wdrożone i sprawdzone technicznie; bez odbioru wizualnego i bez pomiaru na urządzeniu.** Baza: [DS08-T01](../DS08-T01/README.md).

## Zmiany

| Plik | Zmiana | Wpływ na wygląd |
|---|---|---|
| `e5-program-bridge/bridge.js` | pasek „Sterowanie testem” (`.switcher`): dodane `role="region"` przy istniejącym `aria-label` (był zwykłym `div` poza krajobrazem; `aria-label` bez roli jest niedozwolone) | brak |
| `e5-10/ride-flow/ride.js`, `e5-10/activity-flow/ride.js` | metryki RIDE: notatka (`<small>`) była bezpośrednim dzieckiem `div` w `dl` (nieprawidłowa lista definicji); teraz jest w drugim `<dd class="ride-note">` w tym samym `div` | brak (reguła poniżej) |
| `e5-10/ride-flow/ride.css` | `.ride-grid dd.ride-note`: zerowy margines, font i wysokość wiersza jak dawny `small` w `div` | brak |

Notatka ma zawsze `<dd>`, także pustą: dawny pusty `<small>` zajmował wiersz, więc pominięcie `<dd>` przesuwało drugi rząd metryk o kilka pikseli (wykryte w pierwszej próbie; zrzuty RIDE noc różniły się, po poprawce 0).

## Dowody

- **Zrzuty przed/po: 56 stanów (14 scen × 4 konfiguracje), 56 identycznych, 0 zmienionych, 0 niespodziewanych** ([evidence-t02.json](evidence-t02.json), narzędzia DS06-T02: `state_shots.py`, `shots_compare.py`; to samo środowisko). Dodatkowo 8 zrzutów RIDE brak GPS/dzień i aktywności noc/GPS, 390 px i 320 px z tekstem 200 %: 8 identycznych ([evidence-extra.json](evidence-extra.json), [extra_shots.py](scripts/extra_shots.py)).
- **axe-core 4.14.1, 28 par scen: przed 8 z naruszeniami, po 0** ([axe-before-0eeef4ac.json](axe/axe-before-0eeef4ac.json), [axe-after-t02.json](axe/axe-after-t02.json); [axe_states.py](../DS06-T02/scripts/axe_states.py)). Strona startowa mostu: `region` naprawiony tą samą zmianą.
- Lokalnie po zmianie: `states_check.py` (29 stanów, 0), `components_check.py`, `ride-flow` i `bridge` (PASS), `states_inventory.py --check`, `layout_inventory.py --check`.
- Stały pilnujący CI: krok `a11y` w `4VELO DS-01` (axe 28 par = 0 naruszeń; patrz [DS08-P0x/P01](../DS08-P0x/P01/README.md)).
