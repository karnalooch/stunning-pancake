# DS05-T02-FIX · RIDE noc przy tekście 200 % i etykiety mostów

18 grudnia 2026 · design/423-first-run · #423 · baza `9410033e`

Status: **wykonane i sprawdzone technicznie (lokalnie; wynik CI w raporcie zadania); bez odbioru wizualnego przez Adama i bez pomiaru na urządzeniu.** Zakres: dwie poprawki po T02 zatwierdzone przez Adama (rejestr odstępstw [DS05-T02](../DS05-T02/README.md), pkt 1 i 2). Tylko układ (CSS), bez zmian logiki GPS, zapisu jazdy, ikon (DS-04, osobny wykonawca) i tokenów. T03 nie zaczęte. Bez PR, merge, wdrożeń i wpisu do MASTER STATE.

## Co się zmieniło

| Decyzja | Zmiana | Plik |
|---|---|---|
| 1. RIDE (przygotowanie jazdy), tekst 200 %, 320–454 px, dzień i noc | Nagłówek „Przygotowanie jazdy” miał rozmiar najmniej 2 rem, co przy powiększonym tekście było szersze niż ekran (22–140 px przewijania w bok). Teraz rozmiar nie przekracza `10cqw`; poziome wewnętrzne odstępy przycisków akcji mają ograniczenie `7cqw` (rozmiar pisma bez zmian: `components_check.py` zabrania lokalnej reguły `font-size` dla `.primary`), więc „Rozpocznij” mieści się w całości (wcześniej „Rozpoczn / ij”). Przy tekście 100 % ograniczenia nie działają (wartości równe lub większe od dotychczasowych od 320 px), wygląd bez zmian | `e5-10/ride-flow/ride.css` (dopisane na końcu) |
| 2. Mosty COMPETE i COOPERATE, tekst 200 % | `main` jest kontenerem. Gdy kolumna treści jest węższa niż 17,5 rem (czyli tylko przy powiększonym tekście; przy 100 % ma ≥ 18 rem od 320 px): zdjęcie karty wyścigu jest ukryte, a tekst zajmuje całą szerokość; nagłówek ma rozmiar ograniczony do `12cqw`; wiersze klasyfikacji mogą zawinąć się na całych słowach; skala kroków `1000` jest mniejsza; zawijanie `break-word` zamiast `anywhere` (słowo łamie się tylko wtedy, gdy jest dłuższe niż linia). Ukrycie zdjęcia to świadoma zmiana wyglądu przy 200 %, do odbioru | `e5-program-bridge/bridge.css` (dopisane na końcu; współdzielone `ops.css` bez zmian) |

Poza tym `e5-10/shared/layout_check.py`: usunięty wpis KNOWN dla RIDE noc; nowa kontrola (sweep) co 2 px od 320 do 454 px (68 szerokości) przy tekście 200 % dla RIDE przygotowanie (dzień, noc) i obu mostów: brak poziomego przewijania, brak słowa uciętego w środku (cały tekst strony, w tym „Rozpocznij zapis”), pełny napis przycisku (`scrollWidth <= clientWidth`, tekst w obrębie przycisku), pola dotyku ≥ 48 px. Kontrola słów w macierzy obejmuje też `bridge-compete`, `bridge-cooperate` i `ride-night`. Workflow `4VELO DS-01` bez zmian (krok `layout` już istniał; czas lokalny ok. 110 s przy limicie 300 s).

Kontrola jest fail-closed: na bazie `9410033e` z tą samą kontrolą wykrywa naruszenia RIDE (136 stanów sweepu z poziomym przewijaniem, 18 z ucięciem „Rozpocznij”) i mostów (323 stany z uciętym słowem). Po poprawce: 544 stany, 0 naruszeń.

## Dowody przed/po (zrzuty + JSON)

[evidence-t02fix.json](evidence-t02fix.json): 216 zrzutów (18 stanów × 320, 360, 390, 454, 768, 1280 px × tekst 100/200 %, dzień i noc, wąski i szeroki, Chromium 1.62.0, `prefers-reduced-motion: reduce`, dane syntetyczne), każdy z SHA-256 przed i po. Zamierzone zmiany są rozdzielone od porządków 1:1 regułami z góry w skrypcie (stan + zmierzona przyczyna w stanie „przed”); zrzut zmieniony poza regułą = `UNEXPECTED`, kod wyjścia 1.

| Grupa | Zrzutów | Uwagi |
|---|---|---|
| **identyczne (1:1)** | **196** | cały tekst 100 %, wszystkie pozostałe stany, mosty przy 768 i 1280 px |
| zmienione, decyzja 1 (RIDE) | 12 | `ride-night` 6 i `ride-prep-day` 6, tekst 200 %, wszystkie szerokości (przy 768/1280 kolumna 454 px też przepełniała) |
| zmienione, decyzja 2 (mosty) | 8 | `bridge-compete` 4 i `bridge-cooperate` 4, tekst 200 %, 320–454 px |
| zmienione bez przypisania (`UNEXPECTED`) | **0** | |
| **zmienionych łącznie** | **20** | |

Pomiar (te same 216 stanów): stany z poziomym przewijaniem 8 → 0; stany ze słowem uciętym w środku: 0 po poprawce (lista „przed” w JSON). Montaże (lewy = przed, prawy = po): [fix-d1-ride.png](fix-d1-ride.png), [fix-d2-mosty.png](fix-d2-mosty.png).

## Uwagi i ryzyka

- **Brak pomiaru na fizycznym urządzeniu.** Wszystkie wyniki pochodzą z Chromium i emulacji szerokości oraz rozmiaru tekstu (`html` font-size 200 %); rzeczywisty tekst systemowy 200 %, wycięcie i pasek gestów nie były mierzone (L13). Zalecana jedna sesja na telefonie w DS-08/DS-09.
- W moście COOPERATE przy 320 px liczba „1 000 km” może zawinąć się na spacji tysięcy (cały „1” i „000”, bez cięcia w słowie); do oceny wizualnej.
- Ukrycie zdjęcia na karcie wyścigu mostów przy 200 % wymaga odbioru Adama.
- Zrzuty przed/po wymagają Pillow i NumPy lokalnie; w CI pracuje tylko `layout_check.py`.

## Odtworzenie

`python scripts/t02fix_before_after.py capture DIR_PROTOTYPOW OUT` (przed: worktree `9410033e`, po: ta zmiana), potem `compare BEFORE AFTER OUT`. Kontrola CI: `python e5-10/shared/layout_check.py [--out DIR]` (Playwright 1.62.0).
