# DS08-P01-FIX · fokus w pełni widoczny nad dolnym paskiem nawigacji

18 grudnia 2026 · #423 · poprawka po odbiorze wizualnym DS-08 przez Adama · część [DS08-P01](../P01/README.md) (wspólny pierścień fokusu) · [rejestr](../../DS-08_DECYZJE.md)

Status: **wdrożone i sprawdzone technicznie w przeglądarce; bez pomiaru na urządzeniu (L13).**

## Problem

Przy 320 px i tekście 200 % (oraz w kilku stanach przy 390 px i 100 %) pierścień fokusu (3 px + odstęp 2 px = 5 px) był przycięty w dwóch miejscach:

1. **Pasek leży w przepływie i jest malowany po treści.** Element tuż nad paskiem (np. „Wróć do listy”, „Mój udział”, „Zasady programu · V2” w moście) kończył się na górnej krawędzi paska, więc dolne 5 px pierścienia zakrywał pasek.
2. **Tab przewija element tylko do krawędzi okna**, więc pierścień elementu przy dolnej krawędzi (w tym przyciski samego paska i „Mapa”) był ucięty przez okno.

## Zmiana (tylko układ, `e5-10/shared/navigation.css`)

| Reguła | Skutek |
|---|---|
| `html{--nav-ring-reach:5px; scroll-padding-bottom:calc(var(--nav-ring-reach) + var(--av-inset-b,0px))}` | Tab zostawia w oknie miejsce na pierścień i dolny pasek systemowy (strefa bezpieczna z `layout.css`) |
| `:is(.athlete,#dashboard) :has(+ .dash-nav){margin-bottom:var(--nav-ring-reach)}` | element tuż przed paskiem zostawia 5 px; przy wolnym miejscu pasek nadal przylega do dołu ekranu (`margin-top:auto`), więc zmiana widoczna tylko tam, gdzie treść dotykała paska |

Wygląd w spoczynku nie zmienia się poza stanami, w których treść dotykała paska (5 px odstępu). Pierścień (3 px / 2 px) i jego kolory bez zmian.

## Kontrola w CI (`e5-10/shared/layout_check.py`, `focus_sweep`)

Istniejący krok `layout` workflow `4VELO DS-01` (bez nowego kroku i triggera). Dla 13 ekranów z paskiem (R1 F Dzisiaj i Filary, RIDE i aktywności Dzisiaj, mosty COMPETE i COOPERATE z podekranami) × 320 i 390 px × tekst 100 % i 200 % = **52 konfiguracje, 476 przystanków Tab**: element z fokusem razem z pierścieniem (szerokość + odstęp obrysu) leży w oknie i, gdy jest nad paskiem, kończy się nad jego górną krawędzią. Ekran bez paska albo bez przystanków kończy się błędem (brak pustego PASS). Bez poprawki kontrola wykrywa **64 naruszenia** (42 × poza oknem, 23 × pierścień pod paskiem; 36 przy 320 px/200 %, 22 przy 390 px/200 %, 6 przy 320 px/100 %), po poprawce 0.

## Zrzuty przed/po ([evidence-ds08-p01-fix.json](evidence-ds08-p01-fix.json), [focus_nav_shots.py](scripts/focus_nav_shots.py))

Dolne 220 px okna w każdym z 64 przystanków z naruszeniem, ta sama przeglądarka (Chromium, Playwright 1.62.0, Windows), kolumna lewa = przed, prawa = po: [320 px, tekst 200 %](ds08-p01-fix-pasek-w320-t200.png) (36), [390 px, tekst 200 %](ds08-p01-fix-pasek-w390-t200.png) (22), [320 px, tekst 100 %](ds08-p01-fix-pasek-w320-t100.png) (6). JSON zawiera dla każdego przystanku położenie elementu, pierścień, górę paska i przewinięcie przed i po. 476 przystanków przed, 476 po, 0 bez pary, naruszenia przed 64, po 0.

## Zrzuty spoczynkowe i wzorce

- **Spoczynek** (56 stanów DS06-T02, [evidence-rest-ds08-p01-fix.json](evidence-rest-ds08-p01-fix.json)): 53 identyczne, **3 zmienione, wszystkie `bridge-join-disabled`** (320/100, 390/200, 1280/100: treść dotykała paska, dodane 5 px; [montaż](ds08-p01-fix-rest-bridge-join-disabled.png)), 0 niespodziewanych.
- **Wzorce `baselines.py`** (Linux, tylko CI): pierwszy przebieg CI dla b232d5f9 zgłosił 71 z 316 różnic, **wyłącznie w stanach z dolnym paskiem** (r1f-today 11, r1f-filary 16, ride-today 12, activity-today 12, bridge-compete 11, bridge-cooperate 9: strony dłuższe od okna, gdzie treść dotykała paska, +5 px); żaden stan bez paska (intro, R1, RIDE, noc, OPS, aktywność bez paska) się nie zmienił, środowisko wzorców bez zmian (Playwright, Chromium, platforma). Manifest `DS05-T03/manifest.json` odtworzony z artefaktu tego przebiegu (kandydat z `--check`), zgodnie z procedurą DS05-T03. Dwa stany (`ride-today-w454-t100`, `activity-today-w390-t100`) miały w tym przebiegu dwa różne rendery tej samej strony (różnica ≤ 4 poziomy kanału, rozmycie gradientów; pierwszy przebieg oznaczył je jako niestabilne); w kolejnym przebiegu CI oba przebiegi dały ten sam wariant, który powtórzył się w 3 z 4 renderów, więc ten wariant został w manifeście.

## Kontrole lokalne (Windows, Chromium, Playwright 1.62.0)

`layout_check.py` (680 stanów, 0 naruszeń, 16 znanych `intro` poza zakresem), `nav_edge_check.py` (98 stanów, 0), `focus_tab_check.cjs chromium`, `check-ds01.cjs chromium`, `tokens_check.py`, `components_check.py`, `states_check.py`, `decisions_check.py`, `check.py`, `r1-f`, `ride-flow`, `bridge`, `motion_check.py`, `routing_check.py`, `layout_inventory.py --check`, `states_inventory.py --check`: PASS. `a11y_inventory.py --ring` (wymaga axe-core), Firefox i `baselines.py`: tylko w CI.

## Poza zakresem

Pomiar na telefonie (DS08-DEV, protokół [PROTOKOL.md](../../DS08-DEV/PROTOKOL.md) sekcja 3 i 7); prawdziwy pasek gestów i wcięcia nie są mierzone (L13).
