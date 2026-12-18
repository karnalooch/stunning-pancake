# 4VELO · DS-03 · Końcowy checkpoint po formalnym odbiorze

- Data: 2026-12-18 · Issue: #423 · Design: ALPINE IVORY FROZEN
- Gałąź: `design/423-first-run` · stan kodu i dowodów: `8bd02163` (bez zmian kodu po D08)
- Status DS-03: **odebrany formalnie przez Adama (2026-12-18), z wariantem A dla P08 (DS03-D08).** Zamknięcie: [MASTER STATE DS-03 CLOSED](4VELO_MASTER_STATE_2026-12-18_DS-03_CLOSED.md).
- Rejestr decyzji: [DS-03_DECYZJE.md](DS-03_DECYZJE.md) · Dowody T02 i P0x: [DS03-T02](DS03-T02/README.md), [DS03-P0x](DS03-P0x/README.md) · Katalog: [DS03-T01](DS03-T01/README.md)

## Zakres

Jeden katalog komponentów aplikacji i OPERATIONS (przyciski, pola, checkbox, disclosure, kafel, karta, panel, chip, komunikaty, disabled) w `docs/design/prototypes/e5-10/shared/components.css` z tokenami COMPONENT w `tokens.css`. Etapy: T01 (katalog), T02 (refaktor 1:1), decyzje wyglądu D01–D12. Poza zakresem (bez zmian): nawigacja DS-01, ikony (DS-04), układy ekranów (DS-05), stany błędów poza komponentem (DS-06), animacje (DS-07), aplikacja mobilna, MVP, wdrożenia.

## Commity

| Commit | Treść |
|---|---|
| `7534bf17` | DS03-T02: wspólny arkusz komponentów, wygląd 1:1, kontrola `components_check.py` |
| `3a7f2752` | DS03-D02: pole dotyku min. 48 px |
| `441129a2` | DS03-D03: promienie przycisków 48 px / 16 px |
| `73237053` | DS03-D05: checkbox 1,4 rem, wspólny akcent, klikalna etykieta |
| `2da522f4` | DS03-D07: pole z błędem, ramka 2 px bez przesunięcia |
| `3a767014` | DS03-D10: odsunięcie fokusu 2 px |
| `e33d97ca` | kontrola `decisions_check.py` w workflow DS-01 |
| `e48dc866` | rejestr decyzji D01–D12, zrzuty przed/po, plansza P08, manifest tokenów |
| `0d38eab4` | evidence JSON, kontrola skalowania D03, OPS 320 px przy tekście 200 %, poprawki dokumentacji (po weryfikacji Milorda) |
| `4120eb07` | DS03-D08: trzy wzorce kart (kafel, karta, panel) |
| `8bd02163` | DS03-D08: rejestr decyzji, zrzuty przed/po, atrybucja P0x |

## CI

Workflow `4VELO DS-01`, wszystkie runy `completed / success`:

| Run | Stan | Uwaga |
|---|---|---|
| [50208326437](https://github.com/karnalooch/stunning-pancake/actions/runs/50208326437) | `7534bf17` (T02) | |
| [50214248316](https://github.com/karnalooch/stunning-pancake/actions/runs/50214248316) | `e48dc866` | stan weryfikowany przez Milorda, 14/14 kroków |
| [50226093765](https://github.com/karnalooch/stunning-pancake/actions/runs/50226093765) | `0d38eab4` | po poprawkach z weryfikacji |
| [50242067283](https://github.com/karnalooch/stunning-pancake/actions/runs/50242067283) | `8bd02163` | stan odbioru, z D08 |

CI nie porównuje zrzutów T02/P0x; porównanie pikselowe i computed style wykonano harnessem lokalnie ([evidence-t02-p0x.json](DS03-P0x/evidence-t02-p0x.json)). `decisions_check.py` próbkuje: D05, pierwsze pole D07, do 14 Tab na ekran dla D10.

## Wynik T02: 7283/7285 identycznych zrzutów

Porównano 7285 zrzutów (stan przed T02 `d5ced57c` vs T02), 7283 identyczne w pierwszym przebiegu. Computed style: 405 stanów, 10794 elementów, 0 różnic. Dwie różnice, obie to artefakty harnessu, nie zmiana wyglądu:

1. `bridge-01-zoom200.png` (most, zoom 200 %): różnica rozmiaru, 390×1418 przed vs 390×1348 po. Przyczyna wg README T02: przerwane żądanie arkusza w trakcie zrzutu. Nie jest zmianą wyglądu: ponowny przebieg `bridge` dał 603/603 identycznych.
2. `r1d-20-el0-active.png` (R1-D, stan `:active`): różnica pikseli w prostokącie `[0, 29, 326, 60]`. Przyczyna wg README: timing stanu `:active` w harnessie. Nie jest zmianą wyglądu: ponowny przebieg `r1d` dał 438/438 identycznych.

Plik `evidence-t02-p0x.json` zawiera obie różnice i oba czyste ponowne przebiegi (`reruns`). Osobno 321 stanów intro (znane 73, welcome 63, revision 63, resume 62, pending 60) jest niestabilnych jednakowo przed i po i nie wchodzi do liczb; plików intro T02 nie zmieniał.

## Decyzje D01–D12 (każda zatwierdzona przez Adama na rekomendację Doradcy)

| ID | Decyzja | Status | Uwaga |
|---|---|---|---|
| D01 | wspólny wygląd disabled | odłożone → DS-06 | bez wdrożenia w DS-03 |
| D02 | pole dotyku min. 48 px | wdrożone | OPERATIONS 320 px przy tekście 200 %: brak przewijania poziomego (kontrola scrollWidth) |
| D03 | promienie 48 px / 16 px | wdrożone | 16 px = `1rem`, przy tekście 200 % daje 32 px (zamierzone, skaluje się) |
| D04 | OPERATIONS płaskie | zapis | bez zmiany wyglądu |
| D05 | checkbox 1,4 rem, akcent, etykieta | wdrożone | |
| D06 | select OPERATIONS odrębny wariant | zapis | bez zmiany wyglądu |
| D07 | pole z błędem 2 px | wdrożone | bez przesunięcia tekstu |
| D08 | trzy wzorce: kafel, karta, panel (wariant A) | wdrożone | 266/7285 zrzutów zmienionych (R1 lista, karty intro); RIDE panel, OPERATIONS, most bez zmian; wdrożone po weryfikacji Milorda |
| D09 | bez globalnego przyciemniania pressed | zapis | |
| D10 | fokus: odsunięcie 2 px | wdrożone | poza nawigacją DS-01 |
| D11 | profile komunikatu 3 px / 4 px | zapis | |
| D12 | widoczny fokus dla select, checkbox, summary | odłożone → DS-08 | bez wdrożenia w DS-03 |

Łącznie T02 → D08: 1608 zmienionych zrzutów z 7285, wszystkie przypisane do decyzji (nieprzypisanych: 0).

## 🟡 Weryfikacja Milorda (stan `e48dc866`, tylko odczyt): ocena ogólna 🟡, poprawki w `0d38eab4`

| # | Uwaga | Poprawka |
|---|---|---|
| 1 | 🔴 D03 16 px w RIDE/OPS przy tekście 200 % daje 32 px; kontrola sprawdzała tylko 390/100 % | bez zmiany CSS: rejestr doprecyzowuje, że 16 px to `1rem` i skaluje się; `decisions_check.py` sprawdza 16 px przy 100 % i 32 px przy 200 %; CI 50226093765 success |
| 2 | 🟡 OPS 320 px przy tekście 200 % bez poziomego przewijania niepotwierdzone | `decisions_check.py` sprawdza `scrollWidth <= clientWidth` na 7 ekranach OPS |
| 3 | 🟡 liczby T02/P0x nieodtwarzalne bez surowych danych | `evidence-t02-p0x.json` i `evidence.py` z atrybucją do decyzji; obrazy par pominięte (ok. 166 MB, po D08 ok. 236 MB); poprawiono README P0x (intro zmieniają tylko D05 i D10) |
| 4 | 🟡 README T02: błędne zdanie o zmianie `first.css`, E-07 do doprecyzowania, E-09 zbyt szerokie | README poprawione; E-09 zawężone w `capture.py` do udokumentowanych checkboxów z kontrolą `appearance` |
| 5 | 🟢 po T02 wygląd zmieniają tylko D02/D03/D05/D07/D10; D01/D12 odłożone; MASTER STATE, `navigation.css`, manifest DS-02 bez zmian | |
| 6 | 🟢 CI 14/14 na `e48dc866`, zabezpieczenia CI zachowane | |

D08 wdrożono po weryfikacji Milorda; Adam odebrał DS-03 bez kolejnego pełnego audytu, więc D08 ma weryfikację CI (run 50242067283) i dowody w [DS03-P0x](DS03-P0x/README.md).

## L15: ZAMKNIĘTE

L15 („komponenty nadal mają warianty lokalne”, rejestr w [DS02_RAPORT_ODBIOROWY.md](DS02_RAPORT_ODBIOROWY.md#rejestr-ograniczeń)) zamknięte wg kryteriów gotowości z [karty DS-03](DS-03_KARTA_PROPOZYCJA.md):

| Kryterium | Dowód | Wynik |
|---|---|---|
| Żaden komponent nie jest zdefiniowany lokalnie poza katalogiem (kontrola w CI) | `components_check.py`, krok `check components` w `4velo-ds01.yml`; allowlista tylko z udokumentowanymi odstępstwami; runy 50208326437, 50214248316, 50226093765, 50242067283 success | spełnione |
| Zrzuty z T02 identyczne przed i po | 7283/7285, 2 artefakty harnessu z czystymi ponownymi przebiegami, computed style 0 różnic ([evidence-t02-p0x.json](DS03-P0x/evidence-t02-p0x.json)) | spełnione (dowód lokalny, CI zrzutów nie porównuje) |
| Wszystkie kontrole CI zielone, w tym fokus i Tab | 14/14 na `e48dc866`; runy po poprawkach i po D08 success; `focus-chromium`, `focus-firefox` w workflow | spełnione |
| Każde odstępstwo zapisane w rejestrze | E-01…E-09 w [DS03-T02/README.md](DS03-T02/README.md); D01, D12 odłożone w [DS-03_DECYZJE.md](DS-03_DECYZJE.md); D04, D06, D11 jako świadome warianty | spełnione |

Zakres zamknięcia: wspólny katalog i kontrola dla komponentów z katalogu T01. Świadome, udokumentowane warianty (E-01 intro i panel testera, E-04, E-05, E-07, D04, D06, D11) nie są wadą L15. Wyłączony przycisk (D01) i fokus (D12) to osobne pozycje odłożone; L08 (disabled R1-B…F) pozostaje w DS-06.

## Ograniczenia bez zmian

L01–L14 i L16–L17 jak w rejestrze DS-02 (L08 → DS-06, L12–L13 otwarte itd.). Znane i poza zakresem DS-03: guard `check_docs_freshness.py` zgłasza FAIL dla `docs/*/operations/README.md` (nie dotyczy plików DS-03).
