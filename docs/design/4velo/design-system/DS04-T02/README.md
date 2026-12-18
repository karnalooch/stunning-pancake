# DS04-T02 · porządki ikon 1:1 (bez zmiany wyglądu)

18 grudnia 2026 · design/423-first-run · #423 · baza `3b840cb9` · decyzje: [DS-04_DECYZJE.md](../DS-04_DECYZJE.md)

Status: **WYKONANE.** Wygląd bez zmian: 7285 zrzutów, 7276 identycznych w pierwszym przebiegu, 9 różnic wyjaśnionych jako artefakty harnessu (czysty ponowny przebieg: 887 z 887 identycznych), computed style 0 różnic. Wdrożenie roweru Antigravity 2 i jakiegokolwiek nowego SVG wstrzymane decyzją DS04-D06 (wycofanie SVG).

## Co zrobiono

- Jedno źródło ikon: [shared/icons.js](../../../prototypes/e5-10/shared/icons.js) (`AV_ICONS`, `avIcon(name)`): 10 kształtów z katalogu T01 (`home`, `activities-shared`, `activities-flow`, `cup`, `team`, `account`, `map`, `explore`, `progress`, `play`), jeden szablon `<svg aria-hidden="true">`. Ścieżki 1:1 ze stanu sprzed T02.
- Usunięte kopie definicji w `shared/navigation.js`, `r1-f/today.js`, `activity-flow/today.js`, `ride-flow/today.js` i `e5-program-bridge/bridge.js` (9 miejsc `<svg` w 5 plikach → 1 szablon w 1 pliku). Dodany `<script src=".../icons.js">` w czterech `index.html` (tylko ta linia).
- Kształt ikony Aktywności **nie** został ujednolicony (D07): `activities-shared` i `activities-flow` zostają osobno.
- Nowa kontrola CI [icons_check.py](../../../prototypes/e5-10/shared/icons_check.py) (krok `icons` w `4velo-ds01.yml`): `<svg` tylko w `icons.js`, wszystkie ikony `aria-hidden`, żadna nie jest jedynym nośnikiem znaczenia przycisku (etykieta albo `aria-label`), nazwy z katalogu, w przeglądarce na Dzisiaj (R1-F, aktywności, RIDE: 11 ikon) i moście (0 / 7 / 7). Test negatywny: dopisanie `<svg` poza `icons.js` daje FAIL, kod 1.
- Nowa kontrola CI [svg_freeze_check.py](../../../prototypes/e5-10/shared/svg_freeze_check.py) (krok `svg-freeze`): blokuje nowe SVG (pliki `.svg`, `<svg`, `data:image/svg`, `image/svg+xml`, odwołania `.svg`) względem zamrożonej listy [svg_frozen.json](../../../prototypes/e5-10/shared/svg_frozen.json) (1 użycie w 1 pliku); `--post-migration` wymaga zera. Testy lokalne: PASS, nowy plik z `.svg` FAIL (1), `--post-migration` FAIL (1) dopóki istnieje `icons.js`.
- Nie dodano `shared/icons.css` ani klas rozmiaru: reguły rozmiaru ikon leżą w plikach zamrożonych (`navigation.css`, `components.css`) albo w CSS ekranów; ich przeniesienie lub ujednolicenie to zmiana D01/D02 (24 px, kreska 2 px), obecnie podporządkowana D06 (PNG).

## Zamiana ✓ i strzałek

**Nie zamieniono** (warunek: identyczne renderowanie i zachowana dostępność nie jest spełnialny). Uzasadnienie i otwarta decyzja: [DS-04_DECYZJE.md](../DS-04_DECYZJE.md#zamiana--i-strzałek-osobna-decyzja-po-t02).

## Dowód 1:1

Harness [capture.py](../DS03-T02/scripts/capture.py) (Playwright 1.62.0, Chromium, sztuczny zegar; 21 wejść, szerokości 320/390/454/844/1280, tekst 200 %, zoom 200 %, hover/active/focus, dzień i noc RIDE). Stan przed: worktree `3b840cb9`; po: drzewo robocze z T02. Surowe wyniki: [evidence-t02.json](evidence-t02.json), generator [evidence.py](scripts/evidence.py).

| Pomiar | Wynik |
|---|---|
| Zrzuty pikseli | 7285 porównanych, 7276 identycznych, **0 zmienionych zrzutów** po wyjaśnieniu 9 artefaktów |
| 9 różnic | `bridge-cooperate-01-t200-320` (zoom 200 %) i 8 zrzutów stanów `r1f-new-16` (hover/active/focus); po ponownym przebiegu obu wejść na obu stanach 887/887 identycznych, computed style 45 stanów, 1242 elementów, 0 różnic |
| Computed style | 405 stanów, 10794 elementów, 0 różnic |
| Stany niestabilne | 321 przed i 321 po, ta sama lista (intro, jak w DS03) |

## Weryfikacja dokumentacji

SSOT: karta DS-04, rejestr decyzji, DS04-T01 (liczby `svg_sites` 9 → 1 w nowym skanie; migawka T01 `inventory.json` celowo bez zmian jako dowód stanu sprzed T02, kontrola CI raportuje różnicę jako NOTE). Zakres SVG poza prototypami: [SVG_ZAKRES.md](SVG_ZAKRES.md).
