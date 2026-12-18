# DS-05 · rejestr decyzji wyglądu DS05-D01…D05

18 grudnia 2026 · design/423-first-run · #423

Decyzja Adama z 2026-12-18: zatwierdza DS05-P01…P05 w wariantach **A, A, A, B, C** (rekomendacje Doradcy z [karty DS-05](DS-05_KARTA.md), sekcja 9) i zgadza się na start **wyłącznie DS05-T01**. Zgoda obejmuje DS05-P04-B i wynikającą z niej punktową zmianę DS-01 (patrz niżej). Nie obejmuje DS05-T02, T03 ani innych zmian wyglądu.

| ID | Z | Decyzja | Status | Data | Adnotacja |
|---|---|---|---|---|---|
| DS05-D01 | P01 A | Treść i nawigacja respektują `env(safe-area-inset-*)`, tło pełnoekranowe sięga krawędzi (`viewport-fit=cover`), wartość zapasowa 0 gdy brak wycięcia. Meta `viewport-fit=cover` dopiero w DS05-T02. | wdrożone (DS05-T02), emulacja safe-area w CI; brak pomiaru na urządzeniu | 2026-12-18 | zatwierdzone przez Adama na rekomendację Doradcy |
| DS05-D02 | P02 A | Szerokie okno (powyżej ok. 480 px): jedna kolumna max 480 px wyśrodkowana, tło pełne. Dziś kolumna ma 454 px (`r1/style.css`); ujednolicenie wartości w DS05-T02, bez układu dwukolumnowego. | zapis (wdrożenie: DS05-T02) | 2026-12-18 | zatwierdzone przez Adama na rekomendację Doradcy |
| DS05-D03 | P03 A | Wąskie okno i powiększony tekst: przepływ w jednej kolumnie, zawijanie, brak poziomego przewijania do 320 px i przy 200 %; wyjątki tylko jawnie w rejestrze. | zapis (kontrola: macierz DS05-T01, CI: `layout_check.py`, DS05-T02; wyjątek ride-night 200 % usunięty w [DS05-T02-FIX](DS05-T02-FIX/README.md); poprawka RIDE i etykiet mostów zatwierdzona przez Adama 2026-12-18) | 2026-12-18 | zatwierdzone przez Adama na rekomendację Doradcy |
| DS05-D04 | P04 B | Tło dolnej nawigacji sięga krawędzi ekranu, kontrolki zostają ponad paskiem gestów (`safe-area-inset-bottom`), pole dotyku co najmniej 48 px. Punktowa zmiana DS-01, nic więcej w DS-01. | wdrożone (DS05-T01) | 2026-12-18 | zatwierdzone przez Adama na rekomendację Doradcy |
| DS05-D05 | P05 C | Orientacja pozioma poza zakresem DS-05 (zapis do DS-09); w DS-05 tylko kontrola braku ucięcia przy 568×320 (nawigacja ma ją od DS05-T01). | zapis | 2026-12-18 | zatwierdzone przez Adama na rekomendację Doradcy |

## DS05-D04 · co dokładnie zmieniono w DS-01

Zmiana dotyczy wyłącznie pasa nawigacji dolnej (`.dash-nav`), pliki `shared/navigation.css` i reguła safe-area w `e5-program-bridge/bridge.css`:

- pas ma nieprzezroczyste tło (`--av-bg-bottom`, ten sam kolor co dół ekranu) i cienką linię u góry (`--av-line`, `inset` bez zmiany wysokości); sięga lewej, prawej i dolnej krawędzi ekranu (dawniej: pływająca belka 1 % od boków i 10 px nad krawędzią, tło strony pod spodem);
- odstęp pod kontrolkami `max(10 px, safe-area-inset-bottom)` (most: `max(.75rem, …)`) przeniesiono z `main` do pasa; kontrolki nie zmieniły położenia (różnica ≤ 0,1 px zaokrąglenia procentów w moście), rozmiary i pola dotyku bez zmian (≥ 48 px);
- hak `--av-safe-bottom` pozwala CI wstrzyknąć inset (przeglądarka nie pozwala ustawić `env()`); bez haka działa `env(safe-area-inset-bottom, 0px)`;
- bez zmian: kształt, kolory i cienie belki i przycisków, ikony, etykiety, kolejność, fokus i aria (DS-01), tokeny (`tokens.css`, `components.css` bez zmian, `DS-03_TOKENS.sha256` nadal aktualna).

Zrzuty przed/po, liczby i przypisanie: [DS05-P0x](DS05-P0x/README.md). Kontrola CI: `e5-10/shared/nav_edge_check.py` (tło do krawędzi, kontrolki nad safe-area, 48 px).

Granice: `viewport-fit=cover` nie jest jeszcze ustawione w żadnym `<meta viewport>` (DS05-T02), więc na urządzeniu `env(safe-area-inset-bottom)` przyjmuje dziś 0, a efekt zmiany to pas do krawędzi bez uniesienia ponad pasek gestów. Fizyczny pomiar na wycięciu i pasku gestów: **brak pomiaru na urządzeniu** (L13).
