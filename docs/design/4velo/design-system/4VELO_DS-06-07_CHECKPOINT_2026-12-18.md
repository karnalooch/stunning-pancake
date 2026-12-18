# 4VELO · DS-06 + DS-07 · Checkpoint (APPROVED / CLOSED)

- Data: 2026-12-18 · Issue: #423 · Design: ALPINE IVORY FROZEN
- Gałąź: `design/423-first-run` · stan kodu i dowodów DS-06/07: `5a7bac75` (zielony run CI na tym SHA); kolejne commity `d6e8a2a7` i `f2d3a8b9` zmieniają wyłącznie dokumentację i dowody axe.
- Status DS-06/07: **APPROVED / CLOSED** (odebrane przez Adama na rekomendację Doradcy, 2026-12-18), z ograniczeniami z sekcji „Ograniczenia i wyjątki”. MASTER STATE: [DS-06/07 CLOSED](4VELO_MASTER_STATE_2026-12-18_DS-06-07_CLOSED.md).
- Rejestr decyzji: [DS-06-07_DECYZJE.md](DS-06-07_DECYZJE.md) · Karta: [DS-06-07_KARTA.md](DS-06-07_KARTA.md) · Dowody: [DS06-T01](DS06-T01/README.md), [DS06-T02](DS06-T02/README.md), [DS06-P0x](DS06-P0x/P01/README.md), [DS07-T01](DS07-T01/README.md)

## Zakres

Jednolite stany ekranu (pusty, ładowanie, błąd, brak uprawnień, wyłączony; L08, DS03-D01) oraz ruch i zasady haptyki w prototypach `docs/design/prototypes/e5-10`. Wykonane: DS06-T01, DS06-T02, DS06-P01…P05, DS07-T01. Poza zakresem (bez zmian): admin, mobile, MVP, wdrożenia, stany w RIDE (błąd GPS, brak uprawnień do lokalizacji), pomiar na urządzeniu (DS-08/DS-09), wydajność i energia (DS-10).

## Zadania i commity

| ID | Commit | Wynik | Status |
|---|---|---|---|
| start | `cbdd0775` | rejestr decyzji P01…P07, karta W TOKU | wykonane |
| DS06-T01 | `f9d5b3ad` | spis stanów, ruchu i haptyki (`states-inventory.json`), kontrola `states-inventory` w 4VELO DS-01 | wykonane |
| DS06-T02 | `4b66ce67` | porządki 1:1: `shared/states.css` (`reduce`), `aria-busy`, `alert` w OPERATIONS, kontrola `states`; zrzuty identyczne przed/po | wykonane |
| DS06-P01 | `e113fa4c` | jeden wygląd wyłączonego przycisku („płaski kamień”, DS03-D01) z powodem tekstem | wykonane |
| DS06-P02 | `4f8896df` | stan pusty: tekst + jedna akcja (OPERATIONS, most) | wykonane |
| DS06-P03 | `987d7b30` | ładowanie: animowany pierścień, statyczny przy `reduce`, RIDE statyczny | wykonane |
| DS06-P04 | `9c16ad2f` | błąd: ramka + przyczyna + „Spróbuj ponownie” w logowaniu (R1 D–F) | wykonane |
| DS06-P05 | `2e2e102f` | brak uprawnień: wyjaśnienie i ścieżka (OPERATIONS, most); RIDE tylko opis | wykonane (RIDE: zaprojektowane, niewdrożone) |
| DS07-T01 | `73f039d5` | `shared/motion.css` (≤ 200 ms, `ease-out`), RIDE statyczny, kontrola `motion`, zasady haptyki (zapis) | wykonane |
| odświeżenie | `5a7bac75` | `states-inventory` i `layout-inventory`, status P07 | wykonane |
| axe | `d6e8a2a7` | axe-core na 14 scenach stanów, przed/po | wykonane |
| karta | `f2d3a8b9` | lista wykonanych zadań, ZAM oczekuje | wykonane |

## Decyzje

| ID | Wariant | Skrót | Stan |
|---|---|---|---|
| DS06-P01 | A | wyłączony przycisk: jeden wspólny „płaski kamień” z powodem | wdrożone |
| DS06-P02 | A | stan pusty: tekst + jedna akcja, bez ilustracji i ikony | wdrożone |
| DS06-P03 | B | ładowanie: animowany wskaźnik CSS, statyczny przy `reduce`, `role=status` | wdrożone |
| DS06-P04 | A | błąd: przyczyna + „Spróbuj ponownie”, kolor + tekst + ramka | wdrożone, z wyjątkiem R1-C |
| DS06-P05 | A | brak uprawnień: wyjaśnienie + ścieżka | wdrożone poza RIDE; RIDE zaprojektowane |
| DS07-P06 | A | ruch ≤ 200 ms, `ease-out`, wyłączany przy `reduce`; RIDE statyczny | wdrożone |
| DS07-P07 | A | haptyka: tylko zapis zasad | zapisane, bez wdrożenia, bez pomiaru na urządzeniu |

Decyzje A, A, B, A, A, A, A zatwierdzone przez Adama na rekomendację Doradcy ([rejestr](DS-06-07_DECYZJE.md)).

## Zrzuty wg decyzji

Zrzuty przed/po i montaże: [P01](DS06-P0x/P01/README.md) (wyłączony), [P02](DS06-P0x/P02/README.md) (pusty), [P03](DS06-P0x/P03/README.md) (ładowanie), [P04](DS06-P0x/P04/README.md) (błąd; 52 zrzuty: 8 zmienionych, wszystkie P04, 44 identyczne, niespodziewane 0), [P05](DS06-P0x/P05/README.md) (brak uprawnień). DS07-T01: 56 stanów, 56 identycznych przed i po (ruch nie jest widoczny na zrzutach statycznych); pomiar computed style w [motion-probe.json](DS07-T01/motion-probe.json). Odbiór wizualny przez Adama na rekomendację Doradcy, bez osobnego przeglądu zrzutów.

## CI

Workflow `4VELO DS-01`, run [50294922469](https://github.com/karnalooch/stunning-pancake/actions/runs/50294922469) na dokładnym SHA `5a7bac75`: **success** (odczytane przez `gh run view`). Commity `d6e8a2a7` i `f2d3a8b9` (docs i JSON axe) nie mają własnego odczytanego runu; ten checkpoint nie deklaruje ich zielonego CI.

## Ograniczenia i wyjątki

1. **Brak lokalizacji w RIDE → DS-09.** Stan „Lokalizacja jest wyłączona” jest zaprojektowany ([P05](DS06-P0x/P05/README.md)), niewdrożony; wdrożenie po osobnej zgodzie i pomiarze na urządzeniu w DS-09. Dziś RIDE pokazuje tylko „Brak sygnału GPS”.
2. **8 istniejących problemów axe → DS-08.** axe-core 4.14.1, 14 scen × 2 konfiguracje = 28 par; przed (`2dc5625e`) i po identyczne: 8 par z naruszeniami, 0 nowych, 0 naprawionych. `region` (umiarkowane) w widokach mostu (`bridge-empty`, `bridge-denied`, `bridge-join-disabled`) i `definition-list` (poważne) w RIDE noc. Oba istniały przed etapem. Pliki: [przed](DS06-T02/axe/axe-before-2dc5625e.json), [po](DS06-T02/axe/axe-after-final.json). Wynik axe nie jest deklaracją zgodności.
3. **Wyjątek R1-C (bez „Spróbuj ponownie”).** Starszy wariant R1-C nie dostał przycisku, bo jego test wymaga dokładnego tekstu komunikatu. Docelowo poprawić test i dodać akcję (DS-08). Pozostałe stany błędu mają akcję odzyskania.
4. **Ruch i haptyka na telefonie → DS-08/DS-09.** Brak pomiaru na urządzeniu (czas przejść, energia, odczucie, wibracje). Haptyka tylko jako zasady; ekrany robocze jej nie mają.
5. **Odbiór bez osobnego przeglądu wizualnego** każdego zrzutu: Adam odebrał etap na rekomendację Doradcy.
6. Freshness na `main`: `check_docs_freshness.py` zgłaszał FAIL dla `docs/{pl,en}/operations/README.md` (poza zakresem DS-06/07); wynik na tej gałęzi w MASTER STATE.
7. Pozostałe L01–L17: bez zmian poza L08 (zamknięte przez P01); L11 nadal otwarte.

## Decyzje właścicielskie (odbiór)

- **DS-06/07 odebrane przez Adama na rekomendację Doradcy**, z ograniczeniami powyżej.
- Następny krok: [DS-08 (karta, NIEROZPOCZĘTE)](DS-08_KARTA.md); start wymaga odrębnej decyzji Adama.
