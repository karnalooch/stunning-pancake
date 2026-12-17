# DS02-T02 · tokenizacja 1:1 w trzech warstwach

17 grudnia 2026 · ALPINE IVORY FROZEN · design/423-first-run · #423 · baza 9313a59, kod a78c762

Status: **sprawdzone technicznie, bez zmian wizualnych.** Polecenie właściciela 17.12.2026 15:00 UTC: tokenizacja 1:1, bez redukcji kolorów, cieni i typografii, rozdział tokenów bazowych, semantycznych i komponentowych.

## Wynik

- Plik [`e5-10/shared/tokens.css`](../../../prototypes/e5-10/shared/tokens.css), ładowany jako pierwszy arkusz na wszystkich 11 stronach wejściowych prototypów.
- **BASE 142** (140 kolorów, nazwa = rodzina + dokładny hex, np. `--av-sand-f7ecdd`, oraz 2 rozmiary). Bez łączenia podobnych odcieni.
- **SEMANTIC 23** (tło, karta, pole, tekst, etykieta, błąd, linie, fokus, cztery filary, cień e2 i ramy, promienie pola i karty). Odwołują się wyłącznie do BASE.
- **COMPONENT 19** (przycisk A, przycisk drugorzędny R1, akcje i Zakończ w RIDE, przycisk i karta OPERATIONS, przycisk mostu, szyna, aktywna pozycja i Mapa nawigacji, tła ekranów, kafel). Odwołują się do SEMANTIC lub BASE.
- W pozostałych 11 arkuszach nie ma już surowych kolorów hex. Celowe różnice zostały: osobne tokeny dla przycisków R1, RIDE, mostu i OPERATIONS.
- Poza zakresem tej transzy: typografia i odstępy (wartości bez zmian, tokeny do decyzji o kolejności), kolory wstawione w `e5-10/index.html` (blok `<style>`) i w JS. Przycisk A w RIDE i moście odłożony jako [DS02-P01](proposal-button-A/README.md).

## Dowody 1:1

| Kontrola | Wynik |
|---|---|
| Rozwinięcie każdego `var(--av-*)` w 11 arkuszach względem 9313a59 | 11/11 identyczne (bez rozróżniania wielkości liter hex) · log `expand_check.log` niedostępny (nie zachowano w git ani CI) · [skrypt](scripts/expand_check.py) |
| Zrzuty 16 stanów (intro, R1–R1 F, Dzisiaj, RIDE gotowość/zapis/pauza/noc, aktywności, most ×3, OPERATIONS), Chromium, przed i po | 16/16 identyczne pikselowo · log `screens-16.log` niedostępny (nie zachowano w git ani CI) · [skrypt](scripts/shots.py) |
| Obrazy harnessu DS01 (`check-ds01.cjs chromium`, naturalne i znormalizowane, 320–844 px, 100/200%) | 72/72 identyczne · log `ds01-72.log` niedostępny (nie zachowano w git ani CI) |
| `tokens_check.py` (nowy, w CI): warstwy czyste, brak hex poza tokens.css, każdy token rozwiązany, tokens.css pierwszy | PASS · test negatywny (usunięty token) FAIL zgodnie z oczekiwaniem |
| 9 regresji `tests/check.py`, `shared/check.py`, DS01 Chromium | wszystkie exit 0 · log `regressions-tail.log` niedostępny (nie zachowano w git ani CI) |
| `e5-10/r1/tests/check.py` | NOT RUN lokalnie: skrypt ma zaszytą ścieżkę `/usr/bin/chromium`. Nie jest w CI. Bez zmian |
| Firefox (`check-ds01.cjs firefox`) i `ds01-zoom.py` | Lokalnie NOT RUN (brak Firefoksa i przeglądarki dla Python Playwright w sesji). W CI SUCCESS: [50082064464](https://github.com/karnalooch/stunning-pancake/actions/runs/50082064464) dla c1b7fe6 i [50083982726](https://github.com/karnalooch/stunning-pancake/actions/runs/50083982726) dla a78c762 (Chromium, Firefox, zoom, tokens, trzy check.py) |

Zrzuty porównawcze lokalne (Chromium 1243 w sesji). Zapisane podglądy `previews/*.png` pochodzą z innego środowiska i różnią się od lokalnych niezależnie od zmiany, dlatego nie były nadpisywane.

## Zasady utrzymania

Nowa wartość koloru trafia najpierw do BASE, rola do SEMANTIC, część komponentu do COMPONENT. Zmiana wartości tokenu to zmiana wizualna: wymaga zrzutów przed/po i odbioru właściciela (DS00-09, DS00-11).
