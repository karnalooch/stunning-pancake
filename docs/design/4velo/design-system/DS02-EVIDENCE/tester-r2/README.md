# DS02-EVIDENCE/tester-r2 · surowe wyniki Testera i pomiar krawędzi pressed (#423)

Baza: `5f9d1170` (Tester) i `4eebbad9`+ (pomiar poniżej). Chromium 148 (Playwright 1.62.0). Bez zmian stylów.

## Pliki Testera (kopie surowe, bez edycji)

`audit.cjs` (fokus, Tab, kontrast), `edgescan.cjs`, `pressed_calc.cjs`, `results-chromium.json`, `edge-rowscan.json`, `pressed-calc.txt`. Pochodzą z `%TEMP%\ds02r2\` Testera. Skrypty `.cjs` odwołują się do lokalnych kopii źródeł i `node_modules` Testera, więc nie uruchomią się z tego katalogu bez przygotowania.

## Pomiar pressed noc (`measure_pressed_edge.py`, `pressed-edge-measure.json`)

Krawędź przycisku mierzona z pikseli (`:active` przez mouse down), RIDE noc, próg 3:1 (WCAG 1.4.11):

| Viewport | Pauza/Wznów pressed | Zakończ pressed |
|---|---|---|
| 390×844 | 3,36:1 | 3,13:1 |
| 320×640 | 3,36:1 | 3,13:1 |
| 320×640 + html font-size 200% | 3,33:1 | 3,25:1 |

Zakres pomiaru: jeden przekrój poziomy przy lewej krawędzi przycisku, tło próbkowane 8 px dalej (w sąsiedztwie, nie w punkcie najgorszym), tylko Pauza i Zakończ (bez Wznów), skalowanie przez html font-size 200%, nie przez zoom przeglądarki. Wszystkie ≥ 3:1 w zmierzonych warunkach (tło przy przyciskach ≈ #15191c–#1c1c1c). Wartości 2,86:1 i 2,77:1 z audytu dotyczą teoretycznego tła #22272c (góra gradientu), na którym przyciski nie leżą w tych układach. Nie zmieniono stylu; brak wyniku < 3:1 w pomiarze, więc nic nie jest zgłaszane Adamowi jako naruszenie. Margines w pressed jest mały (3,13:1 najgorszy zmierzony).

## Dlaczego computed border-width = 1px, a `ride.css:24` deklaruje 2px

`.ride-actions button { border:2px solid … }` (`ride.css:24`, specyficzność 0,1,1) jest nadpisana przez `#dashboard .tile { border:1px solid var(--av-edge-light) … }` (`e5-10/r1-f/today.css:15`, specyficzność 1,1,0). Przyciski RIDE są renderowane jako `<button class="tile" data-ride=…>` (`ride.js:22–24`) wewnątrz `#dashboard`, więc dziedziczą regułę `.tile` z identyfikatorem. Kolor krawędzi nocy nadal działa, bo `#dashboard .ride-shell[data-night="true"] .ride-actions button { border-color:… }` (`ride.css:38`, 1,3,1) wygrywa z kolorem `.tile`. Szerokość pozostaje 1 px. Dowód: `border-rules` w `pressed-edge-measure.json` (reguły dopasowane przez CDP). Stylów nie zmieniono i nie sugeruje się zmiany. Jest to zgodne z `DS02-P01/README.md:11,13` (RIDE 1 px, most 2 px); sama reguła 2 px w `ride.css:24` jest w RIDE nieskuteczna.

## Weryfikacja

`sha256sum -c docs/design/4velo/design-system/DS02-EVIDENCE/tester-r2/MANIFEST.sha256` z korzenia repo.
