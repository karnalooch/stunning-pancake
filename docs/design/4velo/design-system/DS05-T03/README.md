# DS05-T03 · Wzorce zrzutów w jednym środowisku CI (L05)

18 grudnia 2026 · design/423-first-run · #423 · baza `57462a00`

Status: **wykonane; wynik CI na dokładnym SHA w raporcie zadania. Bez odbioru wizualnego przez Adama i bez pomiaru na urządzeniu.** Zakres: [DS05-T03_PLAN](../DS-05_T03_PLAN.md) i [karta DS-05](../DS-05_KARTA.md). Zero zmian w prototypach, CSS i tokenach; zmienione są tylko dowody i krok CI. Bez PR, merge, wdrożeń i wpisu do MASTER STATE. Zgoda Adama na start T03: tak (18 grudnia 2026).

## Co powstało

| Element | Plik | Rola |
|---|---|---|
| Generator i porównanie | `scripts/baselines.py` | `--check` (CI): renderuje macierz dwa razy i porównuje z manifestem; `--update`: odtwarza manifest jednym poleceniem |
| Manifest | `manifest.json` | dla każdego zrzutu: stan, szerokość, wysokość okna, zoom tekstu, skala urządzenia, insety, motyw, rozmiar, SHA-256; wersje Playwright i Chromium |
| Kontrakt routingu | `scripts/routing_check.py` | RUN i DEFER/SKIP dla filtrów ścieżek workflow, jedyny trigger `push`, brak ciężkich buildów |
| Krok CI | `.github/workflows/4velo-ds01.yml` | kroki `routing` i `baselines` w istniejącym jobie `navigation`; bez nowych triggerów, bez APK/prebuild |

## Macierz (300 zrzutów, 18 stanów)

Stany bierze generator z `layout_check.py` (jedno źródło) plus RIDE przygotowanie w dniu. Ekrany: intro, r1, r1b, r1c, r1d, r1e, r1f, r1f-today, r1f-filary, ride, ride-today, ride-prep-day, ride-night, activity, activity-today, bridge-compete, bridge-cooperate, ops.

| Grupa | Zrzutów | Konfiguracja |
|---|---|---|
| szerokości | 216 | 18 stanów × 320, 360, 390, 454, 768, 1280 px × tekst 100 % i 200 % (cała strona) |
| obszar bezpieczny, pionowo | 36 | 390×844, emulowane insety 47/0/34/0 px × tekst 100/200 % |
| obszar bezpieczny, poziomo | 36 | 568×320, emulowane insety 0/47/21/47 px × tekst 100/200 % |
| dolna belka, ikony PNG B | 12 | 4 ekrany z belką (r1f-today, ride-today, activity-today, bridge-compete) × skala urządzenia 1, 2, 3 przy 390 px |

Motyw: 284 dzień, 16 noc (RIDE noc: 12 szerokości i 4 insety). Zoom 200 % to rozmiar tekstu (`html` font-size), nie zoom przeglądarki (ten pokrywa `ds01-zoom.py`).

## Stabilizacja i determinizm

Stała przeglądarka z przypiętego Playwrighta 1.62.0 (Chromium z manifestu), `prefers-reduced-motion: reduce`, przejścia i animacje wyłączone po załadowaniu, lokalne fonty (Instrument Sans), dane syntetyczne, bez metadanych użytkownika, oczekiwanie na dekodowanie obrazów i dwie klatki. Każdy bieg renderuje macierz **dwa razy**; różnica SHA-256 tego samego stanu to `UNSTABLE` i kod wyjścia 1. Bieg CI generujący manifest: 300 zrzutów × 2 przebiegi, 0 niestabilnych. Piksele zależą od platformy, więc `--check` i `--update` działają tylko na Linuksie (obraz CI); gdzie indziej kod 2 (`BLOCKED`), bo lokalny manifest byłby fałszywym wzorcem. Pierwszy lokalny bieg na Windows miał pojedyncze niestabilne piksele rasteryzacji; to potwierdza sens jednego środowiska (L05).

## Komendy

- Kontrola (CI): `python ../4velo/design-system/DS05-T03/scripts/baselines.py --check --out evidence/baselines` z `docs/design/prototypes` (wymaga `manifest.json`, brak lub różnica = exit 1).
- Odtworzenie wzorców (świadomie, po zmianie wyglądu lub wersji przeglądarki): ten sam polecenie z `--update` w środowisku Linux CI; manifest wziąć z artefaktu `evidence/baselines/manifest.json` i zatwierdzić z przypisaniem zmiany do decyzji (P0x lub DS-04). Artefakt zawiera też PNG pierwszego przebiegu.
- Routing: `python scripts/routing_check.py`.

## Porządki 1:1 i zmiany zamierzone

T03 nie zmienia pikseli żadnego prototypu: zmienione zrzuty względem bazy `57462a00` to **0**, zamierzone zmiany do przypisania: **0**. Powstaje pierwszy wzorzec (300 nowych wpisów). Wcześniejsze zrzuty z T02 i T02-FIX pochodzą z innego środowiska i nie są porównywalne bajt w bajt (to jest L05), więc nie są podstawą wzorców. Od teraz każda różnica SHA-256 w CI jest czerwona do czasu świadomego `--update` z wpisem decyzji.

## Routing CI (test kontraktowy)

RUN: zmiana `DS05-T03/scripts/**`, `DS05-T03/manifest.json`, prototypów (`e5-10/**`, `e5-program-bridge/**`) i workflow. DEFER/SKIP: `DS05-T03/README.md`, karty DS-05, README repo, pliki mobile i backend (workflow się nie uruchamia). Fail-closed: brak manifestu, brak kroku `baselines`, `|| true`, `continue-on-error` lub inny trigger niż `push` na `design/423-first-run` daje exit 1. Brak niewymaganego dowodu nie jest błędem.

## Ograniczenia

- **Brak pomiaru na fizycznym urządzeniu** (wycięcie, pasek gestów, zaokrąglone rogi, prawdziwy tekst systemowy 200 %; L13). Insety są emulowane przez `--av-safe-*`; zrzuty nie dowodzą zgodności z telefonem. Zalecana jedna sesja z telefonem w DS-08/DS-09.
- Manifest zawiera hasze, nie obrazy; obrazy są w artefakcie CI (7 dni). Wizualna ocena różnicy wymaga artefaktu z danego biegu.
- Kolumna 480 px, klasyfikacja L11 i orientacja pozioma poza 568×320 poza zakresem (DS05-D02, DS05-D05).
- Zmiana wersji Playwrighta/Chromium w workflow zmienia piksele i wymaga `--update`.
