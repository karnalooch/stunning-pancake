## Odbiór właściciela po każdym punkcie

Dokumentacja → zapisany i pokazany plan → ekrany → własna szczegółowa analiza, poprawki i ponowne testy → pokaz wyników → wyraźny odbiór właściciela → kolejny punkt. Po prezentacji zatrzymaj pracę nad następnym punktem do akceptacji. Uwagi wracają do bieżącego punktu. Zapisz zakres decyzji w dzienniku. Odbiór punktu nie zamyka automatycznie bramek formalnych.

# 4VELO · plan pracy E5

## Zasada właściciela obowiązująca przy każdym kroku

Przed rozpoczęciem każdego kroku zapisz poniższą kartę w dzienniku i pokaż właścicielowi krótki plan po polsku. Dotyczy też poprawek. Pracuj samodzielnie w ramach dotychczasowych bramek. Gdy zmienia się zakres, zaktualizuj i pokaż plan przed dalszą pracą.

1. **Cel i rezultat** — dla kogo, skąd wchodzi, co tworzymy, gdzie kończy, co zostaje poza zakresem.
2. **Podstawa** — odczytaj aktualny START, decyzje i właściwe wiersze z Rodziny, NAV, FLOW, REQ, DS i Stany. Wskaż identyfikatory, źródła, ograniczenia i braki. Sprawdź również zależności z sąsiednimi przebiegami.
3. **Przypadki** — wypisz ekrany, akcje i oczekiwane skutki, w tym błąd, odmowę, przerwanie i powrót tam, gdzie dotyczą zadania. Oddziel zachowanie prototypu od działania produktu.
4. **Sprawdzenie** — określ przed wykonaniem, jaki widok, test lub dokument potwierdzi każdy przypadek i co wstrzyma uznanie kroku za kompletny.
5. **Po wykonaniu** — porównaj wynik punkt po punkcie z planem. Wpisz wersję, dowody, luki i status do dziennika oraz właściwych wierszy kontroli. Pokaż PNG i działającą próbkę dla prac wizualnych. Osobno odnotuj testy sprzętowe i odbiór właściciela. Gdy brakuje dowodu, zostaw pozycję otwartą i wskaż, w którym kroku wróci.

## Dziennik · E5.10 R1 · pierwsze uruchomienie

**Stan** — przegląd dokumentacji wykonany w dostępnym zakresie. E5.10 to częściowa próbka. Projekt R1 przed wykonaniem. E5.11 czeka na ponowne porównanie wyniku z planem. Obowiązują bramki z Kontrola.md. Odbiór formalny 0/20.

**Zakres** — H-P1, H-P11, H-P12, H-P13, H-X1–5. TASK-07A-01 / FLOW-07B-01, NAV-07D-02 → 01 oraz niezależne wejścia 23 i 25. Pełny cykl konta pozostaje w FLOW-07B-27. Bez zmian aplikacji, serwera i publikacji.

| Krok | Co tworzymy | Co sprawdzamy przed zamknięciem |
|---|---|---|
| 0 · wymagania | Zestawienie źródeł i luk poniżej | Każde niepotwierdzone pole, warunek i sposób dostępu pozostaje jawnie otwarty. |
| A · powitanie | Plansza z wejściami „Utwórz konto” i „Mam już konto”, przewodnik, pomoc i prawa | Obie drogi widoczne od razu. Pominięcie i powrót działają bez przyznania dostępu. Przed kontem tylko dozwolona treść. REQ-07B-01–03, 16–18 i REQ-07D-78. |
| B · rejestracja | Ścieżka nowej osoby, formularz w zakresie potwierdzonych danych, walidacja i ponowienie | Osoba bez klubu, profilu, persony i CONNECT może kontynuować. Błąd lub nieznany skutek nie daje dostępu. REQ-07B-04–06 i API. |
| C · powrót | Logowanie, obsługa błędu, odzyskanie hasła według zakresu API, sesja ważna i wygasła | Dostęp po potwierdzeniu sesji i warunków. Bez utraty danych powracającej osoby. Osobno sprawdzić bezpieczny powrót z zewnętrznego logowania, jeśli dotyczy. |
| D · warunki | Informacja, wymagany dokument, opcjonalne wybory i zmiana wersji we właściwym miejscu przebiegu | SC-07B-03/04 i EDGE-07B-02. Odmowa opcjonalna pozwala korzystać z CORE. Niepotwierdzona wymagana akceptacja blokuje ukończenie. |
| E · przerwanie | Powrót po przerwaniu przewodnika oraz po przerwaniu operacji | SC-07B-11/12 i EDGE-07B-06. Aktualne warunki bez powtarzania przewodnika. Sam upływ czasu nie potwierdza operacji. |
| F · Dzisiaj | Połączenie dróg A–E z pierwszą dostępną czynnością i powrotem | REQ-07B-13–15. Pusta historia nowej osoby, zachowanie stanu powracającej osoby, brak przymusu jazdy. Sprawdzić cały przebieg od powitania. |

Kolejność prac nie narzuca kolejności ekranów. Przed każdym z A–F rozwiń wiersz w kartę. Zachowaj ALPINE IVORY, ASSEMBLY 03.6, własne kontrolki, redukcję ruchu, obie dłonie i opcjonalną haptykę. Sprawdź 320, 360, 390, 430 i 454 px, klawiaturę, fokus, większy tekst oraz obsługę bez wibracji. Dla formularzy uwzględnij klawiaturę ekranową.

### Wynik kroku 0

- [E2 v0.2](4VELO_PRODUCT-07E_E2_INVENTORY_v0.2.md) wiersze 209–212, 686, 707, 709, 731, 858–863 oraz REQ.csv rozdzielają konto i przewodnik. Kontrola E5.10 obejmuje tylko próbkę. W prototype/first.js wiersze 40–46, 81 i 103 pokazują konto demo i automatyczny sukces po 1,5 s. Brak ekranów rejestracji i logowania. Odświeżenie karty nie potwierdza sesji użytkownika.
- [Macierz mobilna](https://github.com/karnalooch/stunning-pancake/blob/acb6bd0fe6f71f31c7315c8b023328dff0569b99/docs/pl/design/MOBILE_REQUIREMENTS_TRACEABILITY_MATRIX.md#L71) wymienia logowanie, rejestrację, obsługę powrotu i błędów. [Playbook](https://github.com/karnalooch/stunning-pancake/blob/acb6bd0fe6f71f31c7315c8b023328dff0569b99/docs/pl/operations/MOBILE_FIX_FORWARD_PLAYBOOK.md#L81) obejmuje też odtworzenie sesji i wylogowanie. Wylogowanie sprawdzić przy cyklu konta.
- [API](https://github.com/karnalooch/stunning-pancake/blob/acb6bd0fe6f71f31c7315c8b023328dff0569b99/docs/pl/API.md#L42-L117) pokazuje username i password przy tokenie oraz username, email, password i tenant_id przy rejestracji. Nie ustalono obowiązkowości pól ani źródła tenant_id. Nie wymuszać wyboru klubu. API resetu nie określa pełnego przebiegu mobilnego.
- Otwarte przed finalizacją B–D pozostają potwierdzenie pól, metod logowania, zasad aktywacji, dokumentów i ich wersji. Brakuje pełnego MASTER STATE v2.19 i jego załącznika A. Nie dopisywać treści prawnych ani metod z domysłu. Nie sprawdzano działania backendu. Pełna weryfikacja 318 REQ pozostaje otwarta.
