# 4VELO · DS-05 · Checkpoint (APPROVED / CLOSED)

- Data: 2026-12-18 · Issue: #423 · Design: ALPINE IVORY FROZEN
- Gałąź: `design/423-first-run` · stan kodu i dowodów DS-05: `829df4aa` (zielony run CI na tym SHA).
- Status DS-05: **APPROVED / CLOSED** (odebrane przez Adama, w tym wizualnie prawdziwy nocny RIDE: metryki w jednej kolumnie i zawijany chip „Zapis trwa” przy wąskim ekranie i tekście 200 %; 2026-12-18). MASTER STATE: [DS-05 CLOSED](4VELO_MASTER_STATE_2026-12-18_DS-05_CLOSED.md).
- Rejestr decyzji: [DS-05_DECYZJE.md](DS-05_DECYZJE.md) · Karta: [DS-05_KARTA.md](DS-05_KARTA.md) · Dowody: [DS05-T01](DS05-T01/README.md), [DS05-P0x](DS05-P0x/README.md), [DS05-T02](DS05-T02/README.md), [DS05-T02-FIX](DS05-T02-FIX/README.md), [DS05-T03](DS05-T03/README.md)

## Zakres

Układy ekranów, wąskie i szerokie okno, powiększony tekst i obszary bezpieczne w prototypach `docs/design/prototypes` (e5-10, most, operacje). Wykonane: T01, T02, T02-FIX, T03 i decyzje DS05-P01…P05. Poza zakresem (bez zmian): admin, mobile, MVP, wdrożenia, stany błędów (DS-06), animacje (DS-07), pomiar na urządzeniu (DS-08/DS-09).

## Etapy

| ID | Commit | Wynik | Status |
|---|---|---|---|
| T01 | `bb1c9d08` | spis układów, okien i obszarów bezpiecznych (`layout-inventory.json`, kontrola dryfu w CI), DS05-D04: pas nawigacji do krawędzi ekranu (kontrola `nav-edge`) | wykonane |
| T02 | `9410033e` | nawigacja w RIDE i aktywnościach, OPERATIONS jednokolumnowe przy tekście 200 %, kafelki filarów bez łamania słów, `viewport-fit=cover` i `shared/layout.css` (inset = 0 bez wycięcia), kontrola `layout_check.py`; zrzuty przed/po: 167 identycznych, 37 zmienionych (wszystkie przypisane), 0 nieprzypisanych | wykonane |
| T02-FIX | `6546880e`, `829df4aa` | RIDE (przygotowanie) przy tekście 200 % bez przewijania w bok i z pełnym „Rozpocznij”; etykiety mostów COMPETE i COOPERATE bez łamania słów (zdjęcie karty ukryte przy 200 %); **prawdziwy nocny RIDE** (patrz niżej); `layout_check.py`: 628 stanów, 0 naruszeń | wykonane |
| T03 | `7081afc2`, korekta nocna `1baeec1c`, `829df4aa` | generator i manifest wzorców zrzutów w jednym środowisku CI (Linux, Playwright 1.62.0): **316 zrzutów, 19 stanów**, każdy renderowany dwa razy (różnica = `UNSTABLE`), porównanie fail-closed, test kontraktowy routingu RUN i DEFER/SKIP; 0 zmian pikseli prototypów | wykonane |

### T02-FIX: tryb nocny nie był wcześniej sprawdzany

Stan `ride-night` w `layout_check.py`, w zrzutach T02-FIX i w pierwotnym manifeście T03 kończył się na ekranie „Przygotowanie jazdy”, który jest zawsze jasny. Tryb nocny (`data-night="true"`, ciemny gradient) włącza się dopiero na ekranie trwającej jazdy, po „Rozpocznij zapis”. Pierwotne 16 wpisów „nocnych” nie pokazywało więc nocy, a plansza `fix-d1-ride.png` pokazywała jasny ekran. Naprawa:

- Kontrola i skrypt dowodowy klikają „Rozpocznij zapis” (stan `ride-night`, plus `ride-night-confirm` dla ekranu potwierdzenia) i mają asercję, że `data-night` jest aktywny (inaczej naruszenie lub błąd zrzutu). W T03 etykieta motywu każdego zrzutu jest sprawdzana względem faktycznego `data-night`.
- Prawdziwy nocny RIDE przy tekście 200 % przewijał się w bok (320 px: 65 px, 360 px: 27 px) i ciął godzinę „00:42:18” w środku słowa (320–402 px). Poprawka tylko CSS (`ride-flow/ride.css`): gdy kolumna `main` jest węższa niż 17,5 rem (tylko przy powiększonym tekście), cztery metryki układają się w jednej kolumnie, a chip „Zapis trwa” zawija się pod nagłówek. Przy tekście 100 % wygląd bez zmian.
- Wynik: stany z przewijaniem w bok 6 → 0, ucięte słowa 0; na bazie bez poprawek ta sama kontrola daje 296 naruszeń. Zrzuty przed/po: 196 identycznych, 20 zmienionych, 0 nieprzypisanych.
- Manifest T03 odtworzony z artefaktu CI Linux: 32 wpisy nocne (16 `ride-night` zmienionych, 16 `ride-night-confirm` nowych), 284 pozostałe bez zmian.

## Decyzje

| ID | Wariant | Skrót | Stan |
|---|---|---|---|
| DS05-P01 | A | `env(safe-area-inset-*)`, `viewport-fit=cover`, zapas 0 | wdrożone (T02), emulacja w CI |
| DS05-P02 | A | szerokie okno: jedna kolumna max 480 px | zapis; **niewdrożone** (kolumna nadal 454 px) |
| DS05-P03 | A | jedna kolumna, zawijanie, bez przewijania w bok do 320 px i przy 200 % | wdrożone (T02, T02-FIX), kontrola `layout_check.py` |
| DS05-P04 | B | tło dolnej nawigacji do krawędzi, kontrolki nad paskiem gestów, ≥ 48 px | wdrożone (T01), **punktowa zmiana DS-01** |
| DS05-P05 | C | orientacja pozioma poza zakresem (DS-09), w DS-05 kontrola 568×320 | zapis; kontrola w T03 |

Punktowa zmiana DS-01 (P04-B): wyłącznie pas `.dash-nav` (nieprzezroczyste tło `--av-bg-bottom`, linia `--av-line`, pas do lewej, prawej i dolnej krawędzi, odstęp `max(10 px, safe-area-inset-bottom)` przeniesiony do pasa); kształt, kolory, ikony, etykiety, fokus, aria i tokeny bez zmian. Szczegóły: [DS-05_DECYZJE.md](DS-05_DECYZJE.md), zrzuty: [DS05-P0x](DS05-P0x/README.md).

## L05: ZAMKNIĘTE

Kryterium (karta DS-05, pkt 5 kryteriów i sekcja 6): wzorce zrzutów generowane w jednym środowisku CI i porównywane. Dowody:

- Manifest `DS05-T03/manifest.json`: 316 zrzutów z jednego środowiska (CI Linux, Playwright 1.62.0, wersja Chromium w manifeście), SHA-256 każdego.
- Krok `baselines` w `4VELO DS-01` (`baselines.py --check`): renderuje macierz dwa razy i porównuje z manifestem; brak manifestu lub różnica = czerwone; lokalnie poza Linuksem kod `BLOCKED`. Wynik na dokładnym SHA `829df4aa`: [50282498513](https://github.com/karnalooch/stunning-pancake/actions/runs/50282498513), `baselines 0` i `routing 0`, job `navigation` success.
- Test kontraktowy routingu (`routing_check.py`): RUN i DEFER/SKIP, bez ciężkich buildów.

L05 zamykam, bo kryterium jest spełnione (jedno środowisko, porównanie w CI, zielony run na dokładnym SHA). **Zastrzeżenie:** manifest zawiera hasze, nie obrazy (obrazy w artefakcie CI, 7 dni), a każda zmiana wersji Playwrighta/Chromium wymaga świadomego `--update`. L11 (klasyfikacja 133 wartości względnych) **pozostaje otwarte**: T02 i T03 jej nie obejmowały.

## CI

Workflow `4VELO DS-01`:

| Run | Stan | Wynik |
|---|---|---|
| [50249354922](https://github.com/karnalooch/stunning-pancake/actions/runs/50249354922) | `bb1c9d08` (T01) | success |
| [50257742988](https://github.com/karnalooch/stunning-pancake/actions/runs/50257742988) | `9410033e` (T02) | success |
| [50264223712](https://github.com/karnalooch/stunning-pancake/actions/runs/50264223712) | `627b4615` (T02-FIX) | failure, naprawione w `6546880e` |
| [50265632677](https://github.com/karnalooch/stunning-pancake/actions/runs/50265632677) | `6546880e` (T02-FIX) | success |
| [50273420414](https://github.com/karnalooch/stunning-pancake/actions/runs/50273420414) | `cbfb2ca4` (T03, generator) | failure (limity czasu generatora, poprawione w kolejnych commitach) |
| [50275650660](https://github.com/karnalooch/stunning-pancake/actions/runs/50275650660) | `c91c0d55` | cancelled (zastąpiony) |
| [50275678488](https://github.com/karnalooch/stunning-pancake/actions/runs/50275678488) | `8a5fb0e7` | failure (artefakt, poprawione w `7081afc2`) |
| [50277577943](https://github.com/karnalooch/stunning-pancake/actions/runs/50277577943) | `7081afc2` (manifest 300) | success (przed korektą nocną) |
| [50280738553](https://github.com/karnalooch/stunning-pancake/actions/runs/50280738553) | `1baeec1c` (korekta nocna) | failure: manifest jeszcze bez nowych wzorców nocnych (`not in manifest`) i jedno `UNSTABLE` (`activity-today-w454-t100`) |
| [50282498513](https://github.com/karnalooch/stunning-pancake/actions/runs/50282498513) | `829df4aa` (wzorce nocne z CI Linux) | **success** (`baselines 0`, `routing 0`) |

`3c98f4e6` (T02-FIX, nocny RIDE) nie ma własnego runu; pokrywają go runy `1baeec1c` i `829df4aa`. Przyczyny czerwonych runów T03 i korekt opisują commity i [DS05-T03](DS05-T03/README.md).

## Znane ograniczenia

1. **Brak pomiaru na fizycznym urządzeniu** (L13): wycięcie, pasek gestów, zaokrąglone rogi i rzeczywisty tekst systemowy 200 % nie były mierzone; insety są emulowane (`--av-safe-*`), rozmiar tekstu przez `html` font-size. Sesja na telefonie: DS-08/DS-09.
2. **Migotanie `activity-today-w454-t100`:** w runie `1baeec1c` ten zrzut był raz `UNSTABLE` (różnica SHA między dwoma przebiegami); w `829df4aa` stabilny. Przy nawrocie: zbadać stabilizację tego stanu w `baselines.py`, nie poluzowywać porównania.
3. **Freshness na `main`:** `check_docs_freshness.py` zgłasza FAIL dla `docs/{pl,en}/operations/README.md` (przegląd 197 dni, SLA 180); istniejący problem poza zakresem DS-05.
4. **Nocne PNG belki nie są używane w RIDE** (istnieją w katalogu i manifeście ikon); osobna decyzja o ich użyciu nadal otwarta.
5. Niewdrożone w DS-05 (poza zakresem T01–T03): DS05-D02 (kolumna 480 px) i klasyfikacja L11. Do rozstrzygnięcia przez Adama, czy przenieść je do kolejnego etapu.
6. Ukrycie zdjęcia karty wyścigu w mostach przy tekście 200 % i możliwe zawinięcie „1 000 km” w COOPERATE przy 320 px: zmiany odebrane razem z DS-05.
7. Pozostałe L01–L17 z rejestru DS-02: bez zmian poza L05 (zamknięte).

## Decyzje właścicielskie (odbiór)

- **DS-05 odebrane** przez Adama, w tym wizualnie prawdziwy nocny RIDE (metryki w jednej kolumnie, zawijany chip przy wąskim ekranie i tekście 200 %).
- Następny krok przed DS-06/07: przegląd i usprawnienie pracy botów 4VELO, potem MIG-MOBILE-SVG i DS-06/07 ([MASTER STATE](4VELO_MASTER_STATE_2026-12-18_DS-05_CLOSED.md)).
