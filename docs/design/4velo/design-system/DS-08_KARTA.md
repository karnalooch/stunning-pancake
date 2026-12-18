# DS-08 · Karta etapu · Dostępność i ergonomia · W TOKU

> Status: **W TOKU (start 2026-12-18).** Decyzje DS08-P01…P04 zatwierdzone przez Adama na rekomendację Doradcy ([DS-08_DECYZJE.md](DS-08_DECYZJE.md)). Bez PR, merge, MASTER STATE i wdrożeń.
> Data: 2026-12-18 · Podstawa: wiersz DS-08 w [DS-04-12_KARTY_PROPOZYCJA.md](DS-04-12_KARTY_PROPOZYCJA.md), [DS-06-07_KARTA.md](DS-06-07_KARTA.md), [checkpoint DS-06/07](4VELO_DS-06-07_CHECKPOINT_2026-12-18.md), [DS-03_DECYZJE.md](DS-03_DECYZJE.md) (DS03-D12). Wzór struktury: [DS-06-07_KARTA.md](DS-06-07_KARTA.md).

## 1. Cel

Dostępność i ergonomia: klawiatura, czytnik ekranu, dotyk, kontrast, zoom. Zamyka L01, L04, L06, L07, L16 i część L13 (rejestr: [DS02_RAPORT_ODBIOROWY.md](DS02_RAPORT_ODBIOROWY.md#rejestr-ograniczeń)). Przejmuje DS03-D12 (widoczny fokus) oraz ograniczenia przeniesione z DS-06/07 (sekcja 3). Wielkość: duży. Część w przeglądarce wykona wykonawca, część wymaga Adama z telefonem (**brak pomiaru na urządzeniu**).

## 2. Zakres i poza zakresem

**Zakres:** nawigacja klawiaturą i kolejność fokusu, widoczny fokus (D12), nazwy i role dla czytnika, rozmiary pól dotyku (rękawiczki), kontrast tekstu i elementów informacyjnych, zoom 200 % i systemowy rozmiar tekstu, naprawa problemów axe z DS-06/07, test na fizycznym urządzeniu (TalkBack).

**Poza zakresem:** układy (DS-05, zamknięte), nowe stany (DS-06), ruch (DS-07), jazda w terenie, słońce i noc (DS-09), wydajność i energia (DS-10), aplikacja mobilna, MVP, wdrożenia.

## 3. Wejście z DS-06/07 (do rozstrzygnięcia w DS-08)

| Pozycja | Opis | Źródło |
|---|---|---|
| axe: `region` | umiarkowane, 1 węzeł, widoki mostu: `bridge-empty`, `bridge-denied`, `bridge-join-disabled` | [axe-after-final.json](DS06-T02/axe/axe-after-final.json) |
| axe: `definition-list` | poważne, 1 węzeł, RIDE noc | [axe-after-final.json](DS06-T02/axe/axe-after-final.json) |
| Wyjątek R1-C | brak „Spróbuj ponownie”, bo test wymaga dokładnego tekstu komunikatu; docelowo poprawić test i dodać akcję | [DS06-P04](DS06-P0x/P04/README.md) |
| Ruch i haptyka na telefonie | brak pomiaru (z DS-07); część z DS-09 | [DS07-T01](DS07-T01/README.md) |
| DS03-D12 | widoczny fokus | [DS-03_DECYZJE.md](DS-03_DECYZJE.md) |

Łącznie 8 par scen axe z naruszeniami (3 mosty × 2 konfiguracje = 6 `region`; RIDE noc × 2 = 2 `definition-list`); każda po poprawce musi dać 0 naruszeń w tym samym narzędziu (axe-core 4.14.1).

## 4. Zadania (jeden właściciel całości)

| ID | Zadanie | Wynik | Zmienia prototypy |
|---|---|---|---|
| DS08-T01 | Spis dostępności w `e5-10`: kolejność fokusu, nazwy, role, pola dotyku, kontrast, zoom; baza axe 28 par | `DS08-T01/README.md` + JSON generowany skryptem | nie |
| DS08-T02 | Poprawki 1:1 bez zmiany wyglądu: `region` w moście, `definition-list` w RIDE noc, etykiety; test R1-C i akcja | zrzuty przed/po identyczne, axe 0 naruszeń na 28 parach | tak, tylko semantyka |
| DS08-P0x | Zmiany wyglądu wybrane przez Adama (sekcja 7), w tym D12 | `DS08-P0x/README.md`, osobny commit na decyzję | tak, po decyzji |
| DS08-DEV | Test na fizycznym urządzeniu: TalkBack, zoom systemowy, rękawiczki, ruch i haptyka | protokół i wynik, wykonuje Adam z wykonawcą | nie |
| DS-08-ZAM | Zamknięcie: raport, rejestr odstępstw, suma SHA-256, MASTER STATE | Archiwista | nie |

Kolejność: T01 → T02 → P0x → DEV → ZAM. Pliki wspólne zamrożone wg zasad DS-06/07 (jedna kolejka zmian).

## 5. Kryteria odbioru

1. Wszystkie elementy interaktywne dostępne z klawiatury, z widocznym fokusem (D12) i logiczną kolejnością.
2. axe-core: 0 naruszeń na 28 parach scen (8 istniejących naprawione) oraz brak nowych w pozostałych ekranach.
3. Każdy element ma nazwę i rolę; stan nie jest niesiony tylko kolorem (DS00-08).
4. Pola dotyku ≥ 44/48 px zgodnie z decyzją DS-03; kontrast zgodny z WCAG AA (1.4.3, 1.4.11).
5. Zoom 200 % bez utraty treści (kontrola `layout_check.py` zielona).
6. R1-C: test poprawiony i dostępna akcja „Spróbuj ponownie” albo udokumentowane odstępstwo.
7. Zrzuty T02 identyczne przed i po; zmiany P0x tylko w zatwierdzonych miejscach; wszystkie dotychczasowe kontrole CI zielone; guardy `check_docs_*` PASS.
8. **Test na fizycznym urządzeniu (TalkBack, zoom systemowy, rękawiczki, ruch, haptyka): brak pomiaru na urządzeniu**, dopóki Adam nie wykona protokołu; do tego czasu nie deklarować zgodności.

## 6. Ryzyka

| Ryzyko | Skutek | Mitygacja |
|---|---|---|
| Brak telefonu lub czasu Adama | część DS-08 niezamknięta | rozdzielić DS08-DEV; zamknąć część przeglądarkową z jawnym statusem |
| Poprawka `region`/`definition-list` zmienia strukturę mostu i RIDE | regresja układu i zrzutów | T02 1:1, zrzuty przed/po, `layout_check.py`; RIDE tylko semantyka |
| Zmiana testu R1-C | osłabienie kontroli | test poprawiany świadomie, z opisem w DS08-T02 |
| Kontrast wymusza zmianę tokenów | zmiana wyglądu, kolizja z DS-02 | tylko przez P0x i jedną kolejkę, odnowienie sum tokenów |

## 7. Paczka decyzji DS08-P · do zatwierdzenia przez Adama

Bez wdrażania. Rekomendacja Doradcy oznaczona ★.

| ID | Pytanie | A | B | C | Rekomendacja i uzasadnienie |
|---|---|---|---|---|---|
| DS08-P01 | Widoczny fokus (DS03-D12) | Jeden wspólny pierścień 3 px z odstępem, kontrast ≥ 3:1 | Fokus bez zmian, różny w ekranach | Pogrubiona ramka zmieniająca układ | ★ **A**: jedno rozwiązanie, bez przesunięć układu; B zostawia niespójność |
| DS08-P02 | 8 problemów axe (most, RIDE noc) | Naprawa semantyki 1:1 w DS-08, bez zmiany wyglądu | Zostawić jako znane odstępstwo | Naprawa razem z przeprojektowaniem mostu | ★ **A**: małe zmiany struktury, mierzalne axe; C rozszerza zakres |
| DS08-P03 | Wyjątek R1-C | Poprawić test i dodać „Spróbuj ponownie” | Zostawić wyjątek na stałe | Usunąć wariant R1-C | ★ **A**: spójność z DS06-P04; B pozostawia lukę, C poza zakresem |
| DS08-P04 | Test na urządzeniu | Protokół Adam + wykonawca (TalkBack, zoom, rękawice, ruch, haptyka) w jednej sesji | Tylko emulacja w przeglądarce | Odłożyć do DS-09 | ★ **A**: tylko to zamyka L13 i daje pomiar ruchu i haptyki; B nie jest pomiarem na urządzeniu |

**Do odpowiedzi:** czy zatwierdzasz DS08-P01…P04 na rekomendację (A, A, A, A) albo podajesz wyjątki. Zatwierdzenie decyzji nie startuje etapu; start wymaga osobnej zgody.

## 8. Status

**W TOKU (2026-12-18).** Rejestr: [DS-08_DECYZJE.md](DS-08_DECYZJE.md). Wykonane (technicznie, bez odbioru wizualnego): DS08-T01 ([spis](DS08-T01/README.md)), DS08-T02 ([semantyka 1:1](DS08-T02/README.md): axe 28 par 0 naruszeń, 56 zrzutów identycznych), DS08-P01 ([pierścień fokusu](DS08-P0x/P01/README.md)), DS08-P03 ([R1-C](DS08-P0x/P03/README.md)), krok `a11y` w `4VELO DS-01`. DS08-DEV: przygotowany [protokół](DS08-DEV/PROTOKOL.md), **niewykonany; brak pomiaru na urządzeniu, L13 otwarte**. Zostaje: sesja DEV (Adam z wykonawcą), DS-08-ZAM (Archiwista).
