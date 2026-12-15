**E5.10 R1 · A–D odebrane jako próbki, E–F sprawdzone technicznie** — [karty i wyniki](Plan.md). Kolumny rejestrów zawierają dowody częściowe, nie odbiór formalny. Poniżej historia. Bez zmiany bramek.

**Aktualizacja po E5.10** — przed każdym krokiem przeczytaj [plan i dziennik](Plan.md), zapisz zakres, źródła i kryteria sprawdzenia oraz pokaż plan właścicielowi. Po pracy porównaj wynik z planem i zapisz dowody oraz luki. Bieżące zadanie to E5.10 R1 A, powitanie z dwiema drogami dostępu. E5.11 wstrzymane. Poniżej zachowano wcześniejszy stan. **2026-12-15:** [odbiór właściciela A w zakresie MVP](Plan.md#e510-r1-a--odbiór-właściciela--2026-12-15). Odbiór dotyczy próbki, nie pełnych przebiegów, testów sprzętowych ani formalnych bramek. Kolumna dowodów A w rejestrach pozostaje zapisem stanu próbki w momencie prezentacji; aktualna decyzja jest w dzienniku.

# 4VELO · Kontrola kompletności po E5.09

Zakres obejmuje E2 v0.2, dokumenty odbioru E3–E4, rejestry i próbki E5.01–09. Brak dowodu oznacza brak w dostarczonym materiale. W pierwotnej dostawie pełny MASTER STATE v2.19 i jego załącznik A były niezweryfikowane. Aktualizacja 2026-12-15: [oba oryginały są dostępne i zweryfikowane](../sources/product-definition/). Nie jest to dowód kompletności wcześniejszych źródeł ani audyt aplikacji.

## Najbliższe decyzje

1. NAV-07D-02 i 01. Oddzielić wymagania konta od opcjonalnego przewodnika. Pokazać pominięcie, przerwanie i zmianę zasad po powrocie. REQ-07B-04–06 i 16–18. Splash i sześć plansz pozostają propozycją.
2. NAV-07D-03–06, 10 i 09. Przygotowanie, jedna aktywna sesja, zakończenie, wynik i odzyskanie. REQ-07D-28–30 i REQ-07B-46–48.
3. W E5 uzupełnić wspólne komponenty i reguły stanów. DS-07E-26–32 wiążą dostępność, responsywność i dowody z dalszymi etapami. Pełne rozliczenie P1–P6 przypada na E7/E8.

## Jak aktualizować

Po każdej dostawie dopisz wersję i dowód w odpowiednim CSV. Powiązania rodzin z REQ są zbiorcze u źródła. Nie dziedzicz odbioru wymagania z odbioru grafiki. Puste pole odbioru tutaj oznacza brak wpisu. Zasada pustych pozycji w zwróconych ocenach właściciela dotyczy osobnego formularza.

NAV.csv rozróżnia pięć celów z próbką treści, pięć z samym wejściem, trzy zastępniki i 26 bez osobnej próbki. To klasyfikacja robocza, bez procentu realizacji. FLOW.csv zawiera wyjątki 40 zadań. REQ.csv indeksuje 318 wymagań i 106 decyzji, bez indywidualnej oceny zgodności. DS.csv śledzi realizację 32 już przyjętych decyzji. Stany.csv obejmuje 13 kategorii. Numery wierszy odnoszą się do kopii E2.

## Rodziny robocze E2

### H-R1 · Przygotowanie zapisu
RIDE · NAV-07D 03

Informacja o dostępności pomiarów, typie i warunkach; start lub powrót do tej samej sesji.

C01 tylko zapowiada przygotowanie. Sprawdzić stan przed startem i powrót do trwającej sesji.

### H-R2 · Konsola licznika
RIDE · NAV-07D 04, 05

Outdoor/indoor, stałe pola, stan rejestracji, pauza, zero/brak/nieaktualne; istotny problem jako minimalny wariant.

V04–17 i E5.02 R1. Sprawdzić brak HR, pauzę indoor i pauzę bez GPS.

### H-R3 · Zakończenie i odzyskiwanie
RIDE → PERSONAL · NAV-07D 06, 10

Stan końca, zachowanie danych i odzyskanie; ograniczenia RIDE aż do faktycznego końca.

E5.03 kończy się komunikatem. Pokazać zapis lokalny, synchronizację, przetwarzanie i odzyskanie.

### H-P1 · Neutralny start i wprowadzenie
PERSONAL · NAV-07D 01, 02

Opcjonalne wprowadzenie, globalne konto, dostęp do zadań, bezpośrednia jazda.

V01 pokazuje Dzisiaj. Brakuje pierwszego wejścia, pominięcia i wznowienia.

### H-P2 · Historia i dodawanie
PERSONAL · NAV-07D 07, 08, 22

Lista Activity, FIT/GPX, manual; wspólne wejście, odrębne źródła i błędy.

E5.09 pokazuje zastępnik Aktywności. Sprawdzić duplikat po ponowieniu.

### H-P3 · Szczegóły Activity i przetwarzanie
PERSONAL · NAV-07D 09, 10, 14

Jedna Activity, metryki, źródło, rewizje, podsumowanie, niezależne kwalifikacje.

Brak odrębnego dowodu wizualnego w dostępnych materiałach.

### H-P4 · Centrum czterech filarów
PERSONAL · NAV-07D 01, 11

Cztery równorzędne wejścia; brak globalnego Score, feedu i wymuszonego wyboru.

V01 i V02. Pozostałe trzy filary wymagają drogi po wejściu.

### H-P5 · COMPETE
PERSONAL · NAV-07D 12

Klasyfikacja i wynik w dopuszczonym zakresie, wersja, metryka, kategoria, odwołanie.

Brak próbki wnętrza filaru.

### H-P6 · COOPERATE
PERSONAL · NAV-07D 13

Wspólny cel, kamienie, wkład i dopuszczony agregat; brak dodatkowego progu uczestników.

Brak próbki wnętrza filaru.

### H-P7 · EXPLORE
PERSONAL · NAV-07D 14

Miejsca, obszary i dowód odwiedzin, rzeczywisty GPS; brak turn-by-turn/TERRITORY.

V03 przedstawia miejsca. Sprawdzić dowód wizyty oraz dopuszczalność punktów.

### H-P8 · PROGRESS
PERSONAL · NAV-07D 15

Prywatne cele i statystyki, bez oficjalnej finalizacji i dostępu organizatora.

Brak próbki wnętrza filaru.

### H-P9 · Organizacje i własne członkostwa
PERSONAL · NAV-07D 16, 17, 27

Lista i szczegół, trzy polityki; także osobiste zgłoszenie organizacji, bez aktywacji przez siebie.

E5.09 pokazuje zastępnik Organizacji. Oddzielić członkostwo od udziału.

### H-P10 · Program i własny udział
PERSONAL · NAV-07D 12, 13, 18, 19

Wersja, warunki, okres, kategoria, reprezentacja, świadoma decyzja i stan uczestnictwa.

Brak odrębnego dowodu wizualnego w dostępnych materiałach.

### H-P11 · Konto i profil
PERSONAL · NAV-07D 02, 20

Dane globalne i opcjonalne, preferencje, niezależne wejścia do kontroli danych.

E5.09 pokazuje zastępnik Konta. Ustawienia próby są poza ekranem użytkownika.

### H-P12 · Prywatność i źródła
PERSONAL · NAV-07D 21, 22

Cztery osie, zgody, dokumenty, pochodzenie; CONNECT warunkowy i oddzielony.

Brak odrębnego dowodu wizualnego w dostępnych materiałach.

### H-P13 · Prawa osoby i pomoc
PERSONAL / zweryfikowana droga · NAV-07D 23, 25, 39

Cykl konta, wnioski, własne sprawy, odwołanie, status; także bez konta w dopuszczonym zakresie.

Brak odrębnego dowodu wizualnego w dostępnych materiałach.

### H-P14 · Komunikaty i preferencje
PERSONAL · NAV-07D 24

Klasy/priorytety 06C, odnośniki i rewalidacja, odroczenie podczas zapisu.

Brak odrębnego dowodu wizualnego w dostępnych materiałach.

### H-O1 · Kontekst pracy
OPERATIONS · NAV-07D 26, 30

Jawna organizacja, program/cykl lub zakres globalny, aktualne kompetencje, izolacja przy przełączaniu.

Brak odrębnego dowodu wizualnego w dostępnych materiałach.

### H-O2 · Organizacja i odpowiedzialność
OPERATIONS · NAV-07D 27, 28

Uprawniona aktywacja, przypisania, ciągłość, brak samozatwierdzenia lub następcy z domysłu.

Brak odrębnego dowodu wizualnego w dostępnych materiałach.

### H-O3 · Członkowie i uczestnicy
OPERATIONS · NAV-07D 29

Odrębne fakty członkostwa, Participation/Enrollment, CAT, reprezentacja i okres.

Brak odrębnego dowodu wizualnego w dostępnych materiałach.

### H-O4 · Programy i konfiguracja
OPERATIONS · NAV-07D 30, 31

Lista/roboczy program, TPL/PAR, parametry i dopuszczone kombinacje.

Brak odrębnego dowodu wizualnego w dostępnych materiałach.

### H-O5 · Publikacja i wersje
OPERATIONS · NAV-07D 32

Właściwe warunki, porównanie wersji, potwierdzenie tylko wymagane źródłowo.

Brak odrębnego dowodu wizualnego w dostępnych materiałach.

### H-O6 · Monitoring programu
OPERATIONS · NAV-07D 33

Dopuszczone wyniki i agregaty, bez prywatnego PROGRESS lub nowego BI.

Brak odrębnego dowodu wizualnego w dostępnych materiałach.

### H-O7 · Kwalifikacja i dowody
OPERATIONS · NAV-07D 34

Minimalny dowód, podstawa i kontekst, niekwalifikacja różna od naruszenia.

Brak odrębnego dowodu wizualnego w dostępnych materiałach.

### H-O8 · Rozliczenia i rewizje
OPERATIONS · NAV-07D 35, 36

Cykl, gotowość, finalizacja, korekta, częściowe skutki i ponowienie.

Brak odrębnego dowodu wizualnego w dostępnych materiałach.

### H-O9 · Sprawy
OPERATIONS · NAV-07D 37

Routing, priorytet sprawy, konflikt interesów, rozstrzygnięcie, odwołanie.

Brak odrębnego dowodu wizualnego w dostępnych materiałach.

### H-O10 · Administracja, incydenty, prawa osoby
OPERATIONS · NAV-07D 38, 39

Rzeczywisty rezultat przywracania, ślad, odrębna procedura praw osoby; brak uniwersalnego odczytu.

Brak odrębnego dowodu wizualnego w dostępnych materiałach.

### H-X1 · Nawigacja i kontrola dostępu
Przekrojowa · NAV-07D przekrojowo

Wejście, powrót, odnośnik, izolacja, utrata prawa, bezpieczny zakres; żadnego grantu przez UI.

E5.07–09 sprawdzają belkę. Zweryfikować utratę dostępu i powrót z odnośnika.

### H-X2 · Semantyka danych i stanów
Przekrojowa · NAV-07D 05

Jednostki, statusy, brak/zero, częściowość, przetwarzanie, wersja, niepewność; znaczenie niezależne od koloru.

Próbki licznika. Rozwinąć 13 kategorii z pliku Stany.csv.

### H-X3 · Czynności, skutki i potwierdzenia
Przekrojowa · NAV-07D przekrojowo

Kontekst, podstawa, wersja, skutek, aktualne prawa, wymagane potwierdzenia, ponowienie.

Pauza i wznowienie w E5.03. Rozróżnić skutek nieznany i potwierdzony.

### H-X4 · Wspólna tożsamość, dostępność i responsywność
Przekrojowa · NAV-07D przekrojowo

Dwa natężenia, czytelność, kontrola ruchu, klawiatura i fokus, mobile/desktop według zadań.

E5.01–09. Sprawdzić większy tekst, czytnik, kontrast, fokus, desktop i obsługę bez haptyki.

### H-X5 · Ochrona zakresu i danych
Przekrojowa · NAV-07D przekrojowo

Granice CORE/CONNECT, prywatność, minimalizacja, licencje, retencja, bez niezatwierdzonych obietnic.

Mapa demonstracyjna. Potrzebne podstawy ujawnienia i wariant bez danych chronionych.

## Bramki

E5 i PRODUCT-07E w toku. Odbiór formalny 0/20. E6–E8, 07F i 08 wstrzymane. SOURCE VERIFICATION INCOMPLETE. GAP-05F-12 i BL-06 OPEN. E5.04 zatwierdzono w zakresie układu 2 × 2. E5.09 uzyskało pozytywną opinię o kierunku XL. Pozostałe wcześniejsze decyzje i ograniczenia bez zmian.
