# DS05-T02-FIX · RIDE noc przy tekście 200 % i etykiety mostów

18 grudnia 2026 · design/423-first-run · #423 · baza `9410033e`

Korekta 18 grudnia 2026 (**tryb nocny**): wcześniejsza wersja tego dowodu nie sprawdzała prawdziwego trybu nocnego, patrz sekcja „Korekta: tryb nocny” poniżej.

Status: **wykonane i sprawdzone technicznie (lokalnie; wynik CI w raporcie zadania); bez odbioru wizualnego przez Adama i bez pomiaru na urządzeniu.** Zakres: dwie poprawki po T02 zatwierdzone przez Adama (rejestr odstępstw [DS05-T02](../DS05-T02/README.md), pkt 1 i 2). Tylko układ (CSS), bez zmian logiki GPS, zapisu jazdy, ikon (DS-04, osobny wykonawca) i tokenów. T03 nie zaczęte. Bez PR, merge, wdrożeń i wpisu do MASTER STATE.

## Co się zmieniło

| Decyzja | Zmiana | Plik |
|---|---|---|
| 1. RIDE (przygotowanie jazdy), tekst 200 %, 320–454 px, dzień i noc | Nagłówek „Przygotowanie jazdy” miał rozmiar najmniej 2 rem, co przy powiększonym tekście było szersze niż ekran (22–140 px przewijania w bok). Teraz rozmiar nie przekracza `10cqw`; poziome wewnętrzne odstępy przycisków akcji mają ograniczenie `7cqw` (rozmiar pisma bez zmian: `components_check.py` zabrania lokalnej reguły `font-size` dla `.primary`), więc „Rozpocznij” mieści się w całości (wcześniej „Rozpoczn / ij”). Przy tekście 100 % ograniczenia nie działają (wartości równe lub większe od dotychczasowych od 320 px), wygląd bez zmian | `e5-10/ride-flow/ride.css` (dopisane na końcu) |
| 2. Mosty COMPETE i COOPERATE, tekst 200 % | `main` jest kontenerem. Gdy kolumna treści jest węższa niż 17,5 rem (czyli tylko przy powiększonym tekście; przy 100 % ma ≥ 18 rem od 320 px): zdjęcie karty wyścigu jest ukryte, a tekst zajmuje całą szerokość; nagłówek ma rozmiar ograniczony do `12cqw`; wiersze klasyfikacji mogą zawinąć się na całych słowach; skala kroków `1000` jest mniejsza; zawijanie `break-word` zamiast `anywhere` (słowo łamie się tylko wtedy, gdy jest dłuższe niż linia). Ukrycie zdjęcia to świadoma zmiana wyglądu przy 200 %, do odbioru | `e5-program-bridge/bridge.css` (dopisane na końcu; współdzielone `ops.css` bez zmian) |

Poza tym `e5-10/shared/layout_check.py`: usunięty wpis KNOWN dla RIDE noc; nowa kontrola (sweep) co 2 px od 320 do 454 px (68 szerokości) przy tekście 200 % dla RIDE przygotowanie (dzień, noc) i obu mostów: brak poziomego przewijania, brak słowa uciętego w środku (cały tekst strony, w tym „Rozpocznij zapis”), pełny napis przycisku (`scrollWidth <= clientWidth`, tekst w obrębie przycisku), pola dotyku ≥ 48 px. Kontrola słów w macierzy obejmuje też `bridge-compete`, `bridge-cooperate` i `ride-night`. Workflow `4VELO DS-01` bez zmian (krok `layout` już istniał; czas lokalny ok. 110 s przy limicie 300 s).

Kontrola jest fail-closed: bez poprawek ta sama kontrola wykrywa naruszenia RIDE (dzień i noc) i mostów (296 stanów). Po poprawce: 628 stanów, 0 naruszeń (tryb nocny: patrz „Korekta”).

## Korekta: tryb nocny RIDE

Tryb nocny (`tryb=noc`) ustawia `data-night="true"` (ciemny gradient `.ride-shell[data-night="true"]`) wyłącznie na ekranie **trwającej jazdy** („Jazda”, po „Rozpocznij zapis”), tak jak w `DS02-P03/scripts/night.py`. Ekran „Przygotowanie jazdy” jest zawsze jasny. Wcześniejsze stany `ride-night` (zrzuty, `layout_check.py`, sweep `ride-prep-night`) kończyły się na ekranie przygotowania, więc **tryb nocny nie był sprawdzany**: plansza `fix-d1-ride.png` pokazywała jasny ekran w obu parach podpisanych „ride-night”.

Co poprawiono:

- `layout_check.py` i `t02fix_before_after.py`: stan `ride-night` klika też „Rozpocznij zapis” (w `layout_check.py` dodatkowo `ride-night-confirm`, ekran potwierdzenia po „Zakończ”); sweep `ride-prep-night` zastąpiony sweepem `ride-night` i `ride-night-confirm`. Kontrola wymaga, by `.ride-shell[data-night=true]` miał ciemny gradient (inaczej naruszenie „night mode not active”); skrypt dowodowy ma analogiczną asercję (`night` w pomiarze, błąd zrzutu gdy tryb nie jest aktywny). Sweep dla przygotowania pozostał dla dnia (`ride-prep-day`; pełny napis „Rozpocznij”).
- Prawdziwy nocny RIDE przy tekście 200 % **przewijał się w bok** (320 px: 65 px, 360 px: 27 px; w sweepie 320–386 px) i **cięło godzinę „00:42:18”** w środku słowa (320–402 px). Poprawka tylko CSS (`e5-10/ride-flow/ride.css`, na końcu): gdy kolumna treści `main` jest węższa niż 17,5 rem (czyli tylko przy powiększonym tekście), cztery metryki układają się w jednej kolumnie, a chip „Zapis trwa” zawija się pod nagłówek. Bez zmian GPS, zapisu i tokenów; przy tekście 100 % wygląd bez zmian (zrzuty 1:1).
- Wynik `layout_check.py` po poprawce: 628 stanów, 0 naruszeń (w tym 68 szerokości × 2 stany nocne, pola dotyku ≥ 48 px, `scrollWidth <= clientWidth`, pełne słowa). Na bazie bez poprawek ta sama kontrola: 296 naruszeń (nocne: 8 w macierzy, 84 w sweepie).
- Zrzuty: `evidence-t02fix.json` i montaże odtworzone na nowych stanach. „Przed” = prototypy z HEAD `6546880e` z usuniętymi blokami `DS05-T02-FIX` w `ride.css` i `bridge.css` (zmiany DS-04 w ikonach zostają po obu stronach; porównanie nie miesza ich z poprawką). W `compare` przyczyna zmiany nocnego RIDE jest mierzona w stanie „przed” (przewijanie, słowo ucięte albo kolumna węższa niż 17,5 rem), a pary tego samego rozmiaru poza regułami z ≤ 100 różnymi pikselami są liczone osobno jako szum renderera (`renderer_noise_le_100px`; w ostatnim przebiegu 0). `capture` czeka na stały rozmiar strony między dwoma zrzutami.

## Dowody przed/po (zrzuty + JSON)

[evidence-t02fix.json](evidence-t02fix.json): 216 zrzutów (18 stanów × 320, 360, 390, 454, 768, 1280 px × tekst 100/200 %, dzień i noc, wąski i szeroki, Chromium 1.62.0, `prefers-reduced-motion: reduce`, dane syntetyczne), każdy z SHA-256 przed i po. Zamierzone zmiany są rozdzielone od porządków 1:1 regułami z góry w skrypcie (stan + zmierzona przyczyna w stanie „przed”); zrzut zmieniony poza regułą = `UNEXPECTED`, kod wyjścia 1.

| Grupa | Zrzutów | Uwagi |
|---|---|---|
| **identyczne (1:1)** | **196** | cały tekst 100 %, wszystkie pozostałe stany, mosty przy 768 i 1280 px |
| zmienione, decyzja 1 (RIDE) | 12 | `ride-night` 6 i `ride-prep-day` 6, tekst 200 %, wszystkie szerokości (przy 768/1280 kolumna 454 px też jest węższa niż 17,5 rem) |
| zmienione, decyzja 2 (mosty) | 8 | `bridge-compete` 4 i `bridge-cooperate` 4, tekst 200 %, 320–454 px |
| zmienione bez przypisania (`UNEXPECTED`) | **0** | |
| **zmienionych łącznie** | **20** | |

Pomiar (te same 216 stanów, `ride-night` = prawdziwy ekran nocny): stany z poziomym przewijaniem 6 → 0 (nocny RIDE 320 i 360 px oraz RIDE przygotowanie dzień 320–454 px); stany ze słowem uciętym w środku: 0 po poprawce (lista „przed” w JSON). Montaże (lewy = przed, prawy = po; pierwsze dwie pary to **nocny ekran jazdy** przy 320 i 390 px, tekst 200 %): [fix-d1-ride.png](fix-d1-ride.png), [fix-d2-mosty.png](fix-d2-mosty.png).

## Uwagi i ryzyka

- **Brak pomiaru na fizycznym urządzeniu.** Wszystkie wyniki pochodzą z Chromium i emulacji szerokości oraz rozmiaru tekstu (`html` font-size 200 %); rzeczywisty tekst systemowy 200 %, wycięcie i pasek gestów nie były mierzone (L13). Zalecana jedna sesja na telefonie w DS-08/DS-09.
- W moście COOPERATE przy 320 px liczba „1 000 km” może zawinąć się na spacji tysięcy (cały „1” i „000”, bez cięcia w słowie); do oceny wizualnej.
- Ukrycie zdjęcia na karcie wyścigu mostów przy 200 % wymaga odbioru Adama.
- Zrzuty przed/po wymagają Pillow i NumPy lokalnie; w CI pracuje tylko `layout_check.py`.

## Odtworzenie

`python scripts/t02fix_before_after.py capture DIR_PROTOTYPOW OUT` (przed: worktree `9410033e`, po: ta zmiana), potem `compare BEFORE AFTER OUT`. Kontrola CI: `python e5-10/shared/layout_check.py [--out DIR]` (Playwright 1.62.0).
