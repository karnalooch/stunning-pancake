# DS08-P01 (A) · wspólny pierścień fokusu (DS03-D12)

18 grudnia 2026 · #423 · zatwierdzone przez Adama na rekomendację Doradcy · [rejestr](../../DS-08_DECYZJE.md)

Status: **wdrożone i sprawdzone technicznie; bez odbioru wizualnego i bez pomiaru na urządzeniu.**

## Zasada

Jeden pierścień dla każdego elementu, który można sfokusować klawiaturą: `outline: 3px solid var(--av-focus); outline-offset: 2px` (kolor dzienny `#073e61`; noc RIDE bez zmian: `--av-night-focus` `#8ec5ec`). Obrys nie zajmuje miejsca w układzie, więc fokus niczego nie przesuwa. Elementy fokusowane tylko programowo (`tabindex=-1`: nagłówki, granice) nadal bez obrysu.

## Zmiany

| Plik | Zmiana |
|---|---|
| `e5-10/shared/components.css` | jedna reguła `:where(a[href],button,input,select,textarea,summary,[role=button],[tabindex]:not([tabindex="-1"])):focus-visible` zastępuje cztery kopie (przyciski, pole tekstowe, `summary`, OPS); `select` i pole wyboru dostają pierścień (miały domyślny przeglądarki, kontrast 1,0–1,2) |
| `e5-10/shared/navigation.css` | pasek nawigacji: pierścień wspólny zamiast wewnętrznego (−3 px, `#174c73`) |
| `e5-10/first.css` | usunięta kopia (reguła wspólna) |
| `e5-10/index.html` (makieta gestu) | `select`, `summary`, pola i przyciski poza paskiem makiety: pierścień wspólny; **wyjątek: przyciski paska nawigacji makiety zostają z pierścieniem wewnętrznym 3 px (ten sam kolor) z jasnym odstępem 2 px w środku**, bo pasek ma `overflow:hidden` i pierścień zewnętrzny byłby przycięty |
| `check-ds01.cjs` | oczekiwany pierścień przycisku „Mapa”: `rgb(7, 62, 97) solid 3px`, odstęp `2px` (było `rgb(23, 76, 115)`, `-3px`) |

## Dowody

- **Zrzuty przed/po** ([evidence-ds08-p01.json](evidence-ds08-p01.json), [focus_shots.py](scripts/focus_shots.py)): 122 stany fokusu (14 scen i makieta × 390 px oraz 320 px z tekstem 200 %, wycinek ±36 px): 90 identycznych, **32 zmienione, wszystkie z powodu zmiany pierścienia** (pole wyboru, `select`, `summary`, pasek nawigacji, przyciski makiety poza paskiem), 0 niespodziewanych. Montaże: [390 px](ds08-p01-fokus-w390-t100.png), [320 px, tekst 200 %](ds08-p01-fokus-w320-t200.png).
- **Bez przesunięć układu:** w każdym z 122 stanów rozmiary i położenie wszystkich elementów interaktywnych oraz rozmiar dokumentu są takie same z pierścieniem i bez niego (0 przesunięć). Zrzuty spoczynkowe 56 stanów DS06-T02 po P01 (z P03 i T02): 56 identycznych z bazą sprzed DS-08 ([evidence-rest-ds08-p01.json](evidence-rest-ds08-p01.json)).
- **Kontrast ≥ 3:1:** [a11y-inventory-p01.json](a11y-inventory-p01.json) (narzędzie [DS08-T01](../../DS08-T01/README.md)): 0 przystanków poza wspólnym pierścieniem (przed: 23), kontrast z pikseli (pierścień vs tło za nim i w szczelinie) ≥ 3:1 we wszystkich próbkach poza 2: (a) „Aktywności” w pasku mostu, 390 px, (b) „Wróć do listy”, 320 px z tekstem 200 %. Oba pierścienie są na zrzutach widoczne; (a) to artefakt próbkowania przy zaokrąglonym przycisku, (b) pierścień jest od dołu częściowo zasłonięty przez dolny pasek nawigacji (istniejące zachowanie, niezmienione przez P01; zgłoszone do DS08 jako uwaga o zasłanianiu fokusu; poprawione w [P01-FIX](../P01-FIX/README.md)). Kontrast tokenów: `#073e61` względem jasnych powierzchni 8,5–11:1, `#8ec5ec` względem nocnej powierzchni RIDE (kontrola `night.py` w CI).
- Stały pilnujący: krok `a11y` w `4VELO DS-01` (`a11y_inventory.py --ring`): każdy przystanek Tab ma pierścień 3 px / 2 px, kontrast względem jednolitego tła ≥ 3:1, 0 naruszeń axe, 0 pułapek.
- Lokalnie po zmianie: `check-ds01.cjs chromium`, `focus_tab_check.cjs chromium`, `tokens_check.py`, `components_check.py`, `states_check.py`, `check.py`, `r1`, `r1-f`, `ride-flow`, `bridge`, `nav_edge_check.py`, `layout_check.py`, `layout_inventory.py --check`, `states_inventory.py --check`, `routing_check.py`, `decisions_check.py` (D10 pierścień), `night.py`, `ds01-zoom.py`: PASS (Windows, Chromium, Playwright 1.62.0). Firefox i wzorce `baselines.py` tylko w CI.
