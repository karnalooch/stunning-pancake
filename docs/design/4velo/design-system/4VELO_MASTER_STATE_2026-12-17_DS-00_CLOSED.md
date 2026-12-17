# 4VELO · MASTER STATE · DS-00 CLOSED

17 grudnia 2026 · ALPINE IVORY · aktualny checkpoint Design System

## Decyzja właściciela

**DS-00 v0.1 · APPROVED / FROZEN / CLOSED.** Zatwierdzono 12/12 zasad DS00-01–12, 6/6 scenariuszy PW-01–06 oraz kierunek DS-00–12. Uwagi właściciela — brak. Scenariusze są kryteriami przyszłego odbioru. Nie potwierdzają działania portalu ani odbioru kolejnych etapów.

Zachowano wcześniejsze decyzje produktowe, ograniczenia źródłowe i ALPINE IVORY. PERSONAL Web pozostaje opcjonalnym kanałem sportowca. Zakres MVP bez zmian. Termin i zakres wydania portalu pozostają otwarte.

## Stan do wznowienia

- **Branch / PR / SHA** — design/423-first-run, bez nowego PR i merge. [Baza zatwierdzonej wersji b22b104](https://github.com/karnalooch/stunning-pancake/commit/b22b10484d48afee938a9d009764b99257a3b56b). Commit zamknięcia wskazuje historia tego pliku.
- **DONE** — odbiór i zamrożenie [DS-00 v0.1](DS-00_v0.1.md). SHA-256 oryginału i załącznika A wynosi `61e45dc826749d74623f2a38083ef1da03bbfb73ab804869466a423193f3e2c8`. Zmiany wymagają kolejnej wersji z zachowaniem oryginału.
- **W toku** — brak rozpoczętej formalnej rewalidacji DS-01. [Wcześniejszy audyt E5-DS-01](../Kontrola_E5/E5-DS-01.md) i prototypy zachowują status dowodów technicznych. EXPLORE pozostaje wstrzymany.
- **CI i dowody** — kontrola dokumentacyjna obejmuje sumę, identyfikatory i identyczność załącznika. Zdalne CI zamknięcia niezweryfikowane. Wcześniejsze testy Chromium dotyczą prototypów. Próby urządzeniowe i integracja testu belki z CI pozostają otwarte.
- **Ograniczenia** — SOURCE VERIFICATION INCOMPLETE, GAP-05F-12, BL-06 oraz PRODUCT-07E 0/20 bez zmian. Checkpoint uzupełnia [MASTER STATE produktu v2.19](../sources/product-definition/README.md) i późniejsze [ustalenia E5](../Kontrola_E5/Plan.md). Nie zastępuje historii produktu.
- **Czego nie powtarzać** — nie odtwarzać DS-00 ani wspólnej belki. Nie zmieniać tras aplikacji, kodu produkcyjnego ani zakresu MVP. Przed implementacją pozostają audyty i plan migracji.
- **Jeden następny krok** — formalna rewalidacja DS-01. Porównać istniejące dowody z DS-07E-16, E5.10 i przyjętymi zasadami, wskazać luki do odbioru. Nie zakładać akceptacji wizualnej.

## Załącznik A · niezmieniony DS-00 v0.1

Poniższe 9360 bajtów od nagłówka oryginału do końca pliku stanowi przyjętą wersję. Określenia „projekt” i „OTWARTE” w załączniku zachowują historyczne brzmienie. Aktualny status wyznacza decyzja powyżej.

# 4VELO · ALPINE IVORY · DS-00 v0.1

17 grudnia 2026 · projekt do decyzji właściciela · baza f8c729d9e698717a03ed4d9fcd31f1dd876c17f9

## Cel i granice

Każdy projektant, programista i agent ma móc ustalić, który wzorzec zastosować, co może zmienić i jak wykazać zgodność. Dokument porządkuje projektowanie. Nie nadaje uprawnień, nie otwiera implementacji ani nie zmienia zatwierdzonego zakresu produktu. Dotychczasowe akceptacje zachowują swój zakres.

## Co rozstrzyga spór

1. Funkcje, dane, kompetencje i MVP wynikają z zatwierdzonych decyzji produktowych. [MASTER STATE v2.19 i PRODUCT-07D](../sources/product-definition/README.md) potwierdzają zamknięcie 07D. Późniejsze decyzje stosujemy tylko w ich udokumentowanym zakresie.
2. [Zamrożona plansza ALPINE IVORY](../history/source/Zrodla/4VELO_ALPINE_IVORY_FROZEN_REFERENCE.png) oraz [odbiór E3](../history/source/4VELO_E3_CHECKPOINT_APPROVED_2026-12-14.md) określają wygląd. Przykładowa mapa, liczba przycisków czy wartości na planszy nie ustanawiają funkcji.
3. [Plan i odbiory E5](../Kontrola_E5/Plan.md) opisują stan wykonania. Zatwierdzony komponent i jego wersja są podstawą ponownego użycia. Kod zastany, działająca demonstracja i zielony test same nie ustanawiają standardu.
4. Przy konflikcie chronimy dane i możliwość bezpiecznego wykonania zadania. Zapisujemy kolidujące źródła, ograniczamy zmianę do spornej części i pokazujemy właścicielowi warianty wraz z konsekwencjami. Przykład stanowi większy tekst, przy którym dopuszczamy dodatkowy rząd zamiast obcięcia etykiet.

## Powierzchnie i odpowiedzialność

| Powierzchnia | Punkt odniesienia | Główne zadanie | Granica |
|---|---|---|---|
| PERSONAL Mobile | IF-07A-02 | Konto, historia, filary, uczestnictwo | Podstawowe zadania dostępne bez komputera |
| RIDE Mobile | IF-07A-01 | Przygotowanie, zapis, przerwy i odzyskanie jazdy | Priorytet czytelności i ciągłości zapisu. Bez automatycznego dziedziczenia belki |
| PERSONAL Web | IF-07A-02, NAV-07D-07 i 09 | Opcjonalny przegląd własnych jazd na komputerze | Kierunek właściciela. Zakres wydania otwarty |
| OPERATIONS Web | IF-07A-03–06, NAV-07D-26 | Organizacja, program, rozliczenie i sprawy | Wyłącznie aktualny kontekst i kompetencja |
| PLATFORM Web | IF-07A-07, NAV-07D-38 | Administracja i incydenty w OPERATIONS | Nazwa robocza widoku. Brak automatycznego dostępu do wszystkich danych |

IF-07A-08 i 09 pozostają osobnymi granicami widoków publicznych i integracji. Nie łączymy ich z prywatną historią. Widok w przeglądarce nie zmienia roli. Dostęp do organizacji nie wymaga drugiego konta. Wspólny język wizualny dopuszcza różne układy i osobne implementacje dla platform.

## PERSONAL Web · pierwszy scenariusz do zaprojektowania

Po treningu zawodnik otwiera na komputerze własną historię, wybiera jazdę, odczytuje dostępne dane i wraca do tej samej pozycji listy. Proponowany początek to odczyt. Włączenie do pilotażu wymaga odrębnej decyzji. Nie zakładamy obowiązkowego portalu, aplikacji instalowanej, nagrywania GPS z komputera, edycji ani pełnej parytetowej wersji wszystkich funkcji.

| ID | Próba | Oczekiwany rezultat |
|---|---|---|
| PW-01 | Ta sama jazda otwarta na telefonie i komputerze po synchronizacji | Ta sama aktywność, rewizja, źródło, jednostki po przeliczeniu i znaczenie statusu. Bez drugiej kopii |
| PW-02 | Brak jazd, brak pomiaru, pomiar równy zero | Trzy rozróżnialne komunikaty. Brak danych nie zmienia się w zero |
| PW-03 | Zapis wyłącznie lokalny na telefonie lub opóźnienie synchronizacji | Przeglądarka nie obiecuje dostępu do lokalnego pliku. Odróżnia brak danych na serwerze od błędu pobrania |
| PW-04 | Zawodnik jest też organizatorem. Otwiera cudzy adres szczegółów lub traci sesję | Żadnych cudzych metryk ani trasy. Po wylogowaniu powrót nie odsłania poprzedniej historii |
| PW-05 | Mysz, sama klawiatura, powiększenie 200%, wąskie okno i szeroki monitor | Widoczny fokus, logiczna kolejność, powrót do wybranego wiersza. Dane osiągalne bez wskazywania kursorem i bez polegania na kolorze |
| PW-06 | Brak uprawnionej geometrii albo niedostępna mapa | Pozostałe dozwolone szczegóły są czytelne. Brak odtwarzania ukrytej trasy. Jeżeli występuje wykres, udostępnić równoważne wartości tekstowo |

Kalendarz, porównania, zaawansowane wykresy, integracje i pełna obsługa filarów w przeglądarce pozostają propozycjami do sprawdzenia. Żaden przypadek PW nie jest wynikiem testu działającego portalu.

## Rejestr zasad i macierz odbioru

Każdy wiersz stanowi osobną pozycję do przyjęcia. Status wszystkich pozycji to OTWARTE. Właściciel zatwierdza zasady, wykonawca dokumentuje dowody. Akceptacja reguły nie potwierdza jeszcze wykonania wszystkich przyszłych prób.

| ID | Reguła | Źródło i dowód wymagany przy stosowaniu |
|---|---|---|
| DS00-01 | Rozdzielić reguły produktu, wygląd i wykonanie | 07D, E3, E5. Wskazać właściwe źródło dla każdej zmiany |
| DS00-02 | Jeden użytkownik, jawny kontekst i minimalny zakres danych | IF-07A-02–07. Próba odmowy, wygaśnięcia i zmiany kontekstu |
| DS00-03 | PERSONAL Web jako opcjonalny kanał sportowca | REQ-07A-16–18, REQ-07D-88. Scenariusze PW-01–06 oraz odrębna decyzja wydaniowa |
| DS00-04 | Stałe znaczenie, dostępna nazwa, kolejność i stan komponentu w danym profilu | DS-07E-16. Zestawić wersje przy zwykłym i powiększonym tekście |
| DS00-05 | Zmienne dane, aktywny widok, dopuszczone stany i układ zależny od miejsca | E5-DS-01. Wypróbować wąski widok, długie etykiety, brak uprawnień i błędy |
| DS00-06 | Najpierw wyszukać komponent, potem wariant, na końcu proponować nowy | Rejestr DS01-01–09. Podać odbiorców, wersję, pliki, przykłady i przyczynę braku ponownego użycia |
| DS00-07 | Oddzielić RIDE od przeglądania i operacji | IF-07A-01, REQ-07A-17. Sprawdzić ciągłość jazdy i powrót na urządzeniu przed wdrożeniem |
| DS00-08 | Zapewnić dostępność i odporność na błędy | PW-02–06. Dołączyć próby klawiatury, czytnika, powiększenia, utraty danych i alternatywy tekstowe adekwatne do komponentu |
| DS00-09 | Rozdzielić wynik techniczny od akceptacji wizualnej | Dla UI przechować wzorzec, zrzuty, listę różnic i wyniki testów. Dla zasad zachować macierz i źródła |
| DS00-10 | Rejestrować odstępstwa | Numer, zakres, powód, ryzyko, właściciel, rozwiązanie zastępcze, decyzja i warunek ponownej kontroli. Brak milczącego wyjątku |
| DS00-11 | Wersjonować i zamrażać po decyzji | Zachować poprzednią treść, SHA-256, listę zmian, wpływ na odbiorców i plan cofnięcia. Zmiana zatwierdzonego wzorca wymaga ponownego odbioru zmienionego zakresu |
| DS00-12 | Chronić granicę implementacji | Przed migracją audyty funkcji, architektury i jakości oraz plan migracji. Bez podmiany tras i rozszerzania MVP w DS |

## Przebieg zmiany

Audyt → wymagania → decyzje → projekt → walidacja → odbiór → zamrożenie → MASTER STATE. Przy małej korekcie można zapisać przebieg w jednym wpisie. Nie powtarzać zaakceptowanych prób niezwiązanych ze zmianą. Zmiana wspólnego komponentu wymaga kontroli jego odbiorców.

Wniosek o zmianę wskazuje identyfikator, źródło, obecny i oczekiwany rezultat, zakres, właściciela oraz dowód. Statusy to projekt, sprawdzone technicznie, przyjęte, zamrożone i zastąpione. Blokada dotyczy wskazanego zakresu. SHA-256 zapisujemy obok dokumentu, aby decyzja nie zmieniała zatwierdzanych bajtów. Przy odmowie zachowujemy ostatnią zatwierdzoną wersję.

## Rejestr prac

| Etap | Zakres | Stan wejściowy |
|---|---|---|
| DS-00 | Zasady i źródła | Niniejsza wersja do decyzji |
| DS-01 | Nawigacja | [Dowody techniczne](../Kontrola_E5/E5-DS-01.md) do rewalidacji. Bez formalnego odbioru |
| DS-02 | Kolory, typografia, odstępy, gradienty i cienie | Do audytu |
| DS-03 | Przyciski, pola, karty i kontrolki | Do audytu |
| DS-04 | Ikony i pixel art | Do audytu |
| DS-05 | Układy, okna, obszary bezpieczne | Uwzględnić PW-05 |
| DS-06 | Stany, błędy i odzyskiwanie | Uwzględnić PW-02–04 |
| DS-07 | Ruch i haptyka | Uwzględnić ograniczenie animacji |
| DS-08 | Dostępność i ergonomia | Klawiatura, czytnik, dotyk |
| DS-09 | Jazda | Odrębny kontekst RIDE |
| DS-10 | Wydajność i energia | Pomiary na urządzeniu |
| DS-11 | Regresja i CI | Osobno wzorzec i zgodność między ekranami |
| DS-12 | Zgodność i gotowość | Wejście do audytów technicznych |

## Źródła i ograniczenia

- [Archiwum 04dfaf9](https://github.com/karnalooch/stunning-pancake/tree/04dfaf9902cf19a91709e570340c4226c0484c6f/docs/product/archive/2026-12-15) · ZRODLA/4VELO_PRODUCT-07A_v0.1_SPECIFICATION.md · SHA-256 a8446cfb2c3a12046830cd451265413b329bec584fb4e77abb235b8eadef1982. IF-07A-02 określa „Mobile-first; bez obowiązkowego portalu desktopowego.”
- Specyfikacja PRODUCT-07D v0.1 i MASTER STATE v2.19 zgodne z sumami w indeksie źródeł. Zakres weryfikacji obejmuje wskazane wymagania i interfejsy. Zachowane SOURCE VERIFICATION INCOMPLETE, GAP-05F-12, BL-06 i PRODUCT-07E 0/20.
- Wcześniejsza tabela uprawnień z rozmowy nie jest macierzą dostępu. Brak podstaw do przyznania administratorowi automatycznego wglądu w prywatne jazdy.
