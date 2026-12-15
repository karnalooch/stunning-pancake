# 4VELO — PRODUCT-07E / E2 v0.2
## Uzupełnienie inwentaryzacji i kontrola gotowości do odbioru

**Baza:** MASTER STATE v2.19; E1 APPROVED 32/32 B; E2 v0.1 zachowany bez edycji.  
**Status:** E2 READY FOR OWNER REVIEW — kompletna alokacja robocza, nie odbiór formalny ani potwierdzenie użyteczności.  
**PRODUCT-07E:** IN PROGRESS; formalny odbiór 0/20. E3 NOT STARTED; 07F ON HOLD; 08 NOT STARTED.  
**SOURCE VERIFICATION INCOMPLETE** — obowiązuje tryb pragmatyczny.

## 15. Delta względem v0.1 i pierwszeństwo statusu

Niniejsza część stanowi uzupełnienie, nie ponowne głosowanie ani zmianę źródeł. Załącznik na końcu to niezmienione bajty v0.1, włącznie z historycznymi oznaczeniami PENDING. Aktualny stan alokacji wyznacza część v0.2. Oryginał v0.1: SHA-256 `08cc9ad8fdd08cfceecb0f0fd92b4965b310df6813300b3463ee24cb741563d4` — ponownie obliczony na rzeczywistym pliku i zgodny. SHA/BYTE MATCH wcześniejszych checkpointów nie powtórzono. W tym kroku ponownie odczytano tekst źródłowy 06F A §8 (AC-21–32), 07B A §11, 07C A §11 i 07D A §9 oraz 07A A §§8–10, 07B/07C A §§7–9 i 07D A §§6–8 (zakresy wycinków odpowiadają pełnym sekcjom tych rejestrów). Wykorzystano poprzednie pełne odczyty tekstowe checkpointów; żadnych nowych dowodów surowych bajtów. Wnioski są projekcją projektową, nie nową semantyką źródłową. Nie odtwarza się brakujących AUTH ani nie modyfikuje 48 macierzy historycznych.

Wszystkie skróty przypadków w poniższych tabelach są roboczymi opisami wariantów demonstracyjnych, a nie zamiennikami normatywnych SC/EDGE/AC. H to rodzina projektowa, P to pakiet prototypowy. Nie nadano nowych ID domenowych. Nie projektowano konkretnych ekranów ani komponentów. Wszędzie obowiązuje APPROVED / NOT RUN dla źródeł; nowa alokacja oczekuje na odbiór.

## 16. Uzupełnienie MX-07E-11: AC-06F-21–32

Dopełnienie 20 wierszy w v0.1 §9.1. Każdy numer k zachowuje powiązanie ze źródłowym SC-06F-k i EDGE-06F-k. Dla każdej pozycji część prezentacyjna to bezpośredni zakres E2, a rzeczywisty dowód skutku, praw, obliczeń i działania pozostaje zależnością (I). Żaden dowód techniczny nie jest wykonany; wszystkie testy NOT RUN. Nie zamykać żadnej luki przy demonstracji makiety.

| AC-06F | Temat | Rodziny H | Pakiet P | Wariant i obowiązek projektowy | Wymagany rzeczywisty dowód poza prototypem |
| --- | --- | --- | --- | --- | --- |
| AC-06F-21 | Aktywacja organizacji i utrata odpowiedzialności | H-P9,H-O1,H-O2,H-P13,H-O10,H-X1 | P4,P5,P6 | Zgłoszenie, decyzja, aktywacja i przypisanie osobno; brak następcy, prawa osoby niezależne | Decyzja aktywacji, okresy ról, ślad prób i realizacji praw |
| AC-06F-22 | Publikacja, współorganizacja i konflikt wersji | H-O4,H-O5,H-O2,H-X1,H-X3 | P5 | Konflikt wersji i zmiana kompetencji po kontroli blokują dotkniętą publikację; brak nowych parametrów | Katalogi, wersje, test konfiguracji, dowód autoryzacji i publikacji |
| AC-06F-23 | Uczestnictwo i historyczna reprezentacja | H-P9,H-P10,H-O3,H-O7,H-X2 | P3,P5,P6 | Historyczny wkład, oddzielne udziały, niejasny transfer nierozstrzygnięty; brak podwójnej reprezentacji/osobodnia | Okresy, wersje, ContributionAttribution i ślad rozstrzygnięcia |
| AC-06F-24 | COMPETE: wynik i finalizacja | H-P5,H-O6,H-O8,H-O9,H-X2 | P3,P6 | Spór blokuje dotknięty cykl; niezależny po wykazaniu warunków; przyjęcie w SUBMISSION a późniejsze przetworzenie osobno | Osiem dowodów gotowości, snapshoty, wersje i czasy, dowód finalizacji |
| AC-06F-25 | Korekta po finalizacji i świadczenie | H-P5,H-P3,H-O8,H-O9,H-X3 | P3,P6 | Rewizja na właściwej podstawie, wersje i świadczenie osobno; spóźniony import bez wyjątku nie otwiera cyklu | Podstawa, SettlementCase/Decision/Revision, wynik, informacja i odrębny fakt świadczenia |
| AC-06F-26 | COOPERATE: wspólny cel i korekta | H-P6,H-P3,H-O6,H-O8,H-P14 | P3,P6 | Jeden warunek, kamienie tej metryki, jedna Activity/wkład per kontekst; MET-07 to osobodzień, nie osoba; brak rankingu wymuszonego | Activity, wkłady, GoalProgress, kamienie, dowód korekty i powiadomienia |
| AC-06F-27 | PROGRESS: prywatny cel i korekta historii | H-P8,H-P3,H-P2,H-O6,H-X5 | P2,P3,P6 | Korekta prywatna bez udziału/cyklu/rankingu; aktywność sprzed effective_start nie zalicza się przez późny import; brak wglądu klubu | Statystyki przed/po, daty i filtr, próby obcego odczytu, brak oficjalnego cyklu |
| AC-06F-28 | MULTI-CORE: niezależność filarów | H-P4,H-P5,H-P6,H-P7,H-P8,H-P3,H-X2 | P2,P3 | Jedna Activity, odrębne wyniki; brak danych/praw w jednym filarze nie blokuje innych ani nie oznacza zera | Cztery niezależne przebiegi, porównanie skutków i test odmowy udziału |
| AC-06F-29 | Operacje zbiorcze i częściowa naprawa | H-O8,H-O10,H-X1,H-X3 | P6 | A wykonane, B niepotwierdzone; po utracie prawa do B nie ponawiaj; brak zbiorczego grantu | Stan per cykl, próby ponowienia, ślad skutków, prawa i komunikaty |
| AC-06F-30 | Incydent i przywracanie po usunięciu | H-O10,H-P13,H-P12,H-R3,H-X5 | P1,P4,P6 | Kopia nie odtwarza niedozwolonych danych/praw; nadal niedostępny dostawca nie blokuje własnego GPS | Kontrolowana próba odtworzenia, testy praw, zapis GPS, dowód skutku i retencji kopii |
| AC-06F-31 | Ślad, informacja operacyjna i ryzyko | H-O10,H-O6,H-O9,H-X3,H-X5 | P5,P6 | Minimalny ślad, brak surowego pola bez podstawy; bez nowego BI lub uniwersalnej dwuosobowej akceptacji | Dopuszczony ślad, testy izolacji, karta retencji, dowód skutku |
| AC-06F-32 | Granica MVP i bramka wydania | H-X1,H-X5,H-P12 | P2,P4,P5 | CONNECT częściowo spełnia warunki: nadal warunkowy; brak aktywacji BACKLOG/TARGET i technicznego PASS z dokumentacji | Macierz scope, źródła, statusy GATE/BL, rzeczywiste dowody przed wydaniem |

**Wynik alokacji:** 32/32 AC-06F (20 zachowanych + 12 uzupełnionych). Wszystkie 101 decyzji 06A–E pozostają rozliczone tematycznie w §9 v0.1; nie jest to indywidualna regresja domenowa. GAP-05F-12/BL-06 pozostają OPEN.

## 17. Uzupełnienie MX-07E-10: 60 przebiegów zintegrowanych

Numery porządkowe odpowiadają kolejności w źródle, nie nowym ID. FLOW podano jako pełne ID; B §11 odwołuje się do rodzin JRN, C §11 do AC, D §9 do NAV. Zachowano tę odmienność zamiast wymyślać dodatkowe relacje. H/P są projekcją wynikającą z zachowanej macierzy TASK/FLOW w v0.1 (suma rodzin i pakietów właściwych ścieżek), nie liczbą finalnych widoków. Wariant opisuje obserwowalny rezultat przewidziany do demonstracji. Przy przepływie między perspektywami nie następuje przekazanie kompetencji. Dodatkowe przypadki negatywne pozostają w §18; brak faktycznego dowodu wykonania nie jest PASS.

### 17.1. PRODUCT-07B — 20/20
| Lp. źródła | Przebieg | FLOW | Dodatkowe powiązanie źródłowe | Rodziny H z FLOW | Pakiety P | Wariant do prototypu / obserwacja |
| --- | --- | --- | --- | --- | --- | --- |
| 01 | Nowy bez klubu | FLOW-07B-01, FLOW-07B-02, FLOW-07B-23 | JRN-07B-01, JRN-07B-02, JRN-07B-05, JRN-07B-19, JRN-07B-25 | H-P1, H-P11, H-P12, H-P4, H-P8 | P2, P3, P4 | Konto i opcjonalny profil → prywatny cel bez klubu/dostawcy |
| 02 | Pominięcie onboardingu | FLOW-07B-01, FLOW-07B-11 | JRN-07B-02, JRN-07B-05, JRN-07B-06 | H-P1, H-P11, H-P2, H-P3, H-P4, H-R3 | P2 | Potwierdzone wymagania konta, pominięcie wprowadzenia → import |
| 03 | Bez CONNECT | FLOW-07B-01, FLOW-07B-11, FLOW-07B-15 | JRN-07B-02, JRN-07B-09, JRN-07B-17 | H-P1, H-P11, H-P12, H-P2, H-P3, H-P4, H-R3 | P2, P4 | Niedostępny dostawca, alternatywa CORE i historia |
| 04 | Odmowa GPS | FLOW-07B-04, FLOW-07B-11 | JRN-07B-04, JRN-07B-10, JRN-07B-17 | H-P1, H-P2, H-P3, H-P4, H-R1, H-R3 | P1, P2 | Ograniczenie zapisu zależnego od GPS, dopuszczony plik bez fikcyjnego śladu |
| 05 | Pierwszy outdoor | FLOW-07B-04, FLOW-07B-05, FLOW-07B-06, FLOW-07B-09, FLOW-07B-13 | JRN-07B-10, JRN-07B-11, JRN-07B-12, JRN-07B-15, JRN-07B-18 | H-P1, H-P2, H-P3, H-P4, H-R1, H-R2, H-R3, H-X2 | P1, P2 | Start, pomiar, koniec, zachowanie, synchronizacja i historia osobno |
| 06 | Indoor bez HR | FLOW-07B-04, FLOW-07B-07, FLOW-07B-12, FLOW-07B-24 | JRN-07B-10, JRN-07B-14, JRN-07B-17, JRN-07B-25 | H-P1, H-P2, H-P3, H-P4, H-P8, H-R1, H-R2, H-X2 | P1, P2, P3 | L0 osobno, brak oficjalnego L1/L2 bez rzeczywistego HR |
| 07 | Utrata HR | FLOW-07B-07, FLOW-07B-08, FLOW-07B-09, FLOW-07B-29 | JRN-07B-12, JRN-07B-13, JRN-07B-14, JRN-07B-15, JRN-07B-26 | H-P13, H-P3, H-R2, H-R3, H-X2 | P1, P2, P4 | Brak pomiaru, ocena niezależna, pomoc bez oskarżenia |
| 08 | Utrata internetu | FLOW-07B-05, FLOW-07B-08, FLOW-07B-09, FLOW-07B-10 | JRN-07B-11, JRN-07B-13, JRN-07B-15, JRN-07B-16 | H-P2, H-P3, H-R1, H-R2, H-R3, H-X2 | P1, P2 | Rozróżnienie lokalnego zapisu i potwierdzenia, bez gwarancji odzyskania |
| 09 | Ponowny import | FLOW-07B-10, FLOW-07B-11, FLOW-07B-13 | JRN-07B-16, JRN-07B-17, JRN-07B-18 | H-P2, H-P3, H-R3 | P1, P2 | Jedna Activity, brak podwójnego wkładu |
| 10 | Jedna jazda, wiele filarów | FLOW-07B-09, FLOW-07B-13, FLOW-07B-17, FLOW-07B-19, FLOW-07B-20, FLOW-07B-22, FLOW-07B-24 | JRN-07B-03, JRN-07B-14, JRN-07B-15, JRN-07B-18, JRN-07B-22, JRN-07B-23, JRN-07B-24, JRN-07B-25 | H-P10, H-P2, H-P3, H-P4, H-P5, H-P6, H-P7, H-P8, H-R2, H-R3 | P1, P2, P3 | Niezależne wyniki, w tym odmienna kategoria, dowód miejsca i prywatny cel; brak Score |
| 11 | Wiele organizacji | FLOW-07B-16, FLOW-07B-17, FLOW-07B-18, FLOW-07B-19 | JRN-07B-19, JRN-07B-20, JRN-07B-21, JRN-07B-22 | H-P10, H-P4, H-P5, H-P9 | P3 | Kontekst, okres i reprezentacja osobno; brak łączenia praw |
| 12 | Zmiana reprezentacji | FLOW-07B-16, FLOW-07B-18, FLOW-07B-19 | JRN-07B-19, JRN-07B-21, JRN-07B-22 | H-P10, H-P4, H-P5, H-P9 | P3 | Historyczne przypisania bez przepisywania, konflikt chronologii jawny |
| 13 | Prywatna aktywność | FLOW-07B-17, FLOW-07B-19, FLOW-07B-25, FLOW-07B-26 | JRN-07B-08, JRN-07B-20, JRN-07B-22 | H-P10, H-P11, H-P12, H-P3, H-P4, H-P5 | P3, P4 | Wkład bez wymuszenia publikacji śladu |
| 14 | Niewystarczający dowód | FLOW-07B-21, FLOW-07B-22, FLOW-07B-29 | JRN-07B-14, JRN-07B-17, JRN-07B-24, JRN-07B-26 | H-P10, H-P13, H-P3, H-P4, H-P7 | P3, P4 | Brak automatycznej wizyty, CAL kandydaci, właściwa ocena |
| 15 | Brak zainteresowania rankingiem | FLOW-07B-01, FLOW-07B-20, FLOW-07B-21, FLOW-07B-22, FLOW-07B-23, FLOW-07B-24 | JRN-07B-01, JRN-07B-03, JRN-07B-05, JRN-07B-23, JRN-07B-24, JRN-07B-25 | H-P1, H-P10, H-P11, H-P2, H-P3, H-P4, H-P6, H-P7, H-P8 | P2, P3 | Pozostałe trzy filary niezależne od COMPETE |
| 16 | Korekta finalnego wyniku | FLOW-07B-14, FLOW-07B-19, FLOW-07B-29 | JRN-07B-18, JRN-07B-22, JRN-07B-26 | H-P10, H-P13, H-P2, H-P3, H-P4, H-P5, H-R3 | P2, P3, P4, P6 | Osobista korekta nie nadpisuje finalnego wyniku; właściwy cykl i rewizja |
| 17 | Cofnięcie zgody | FLOW-07B-25, FLOW-07B-26, FLOW-07B-28 | JRN-07B-08, JRN-07B-16, JRN-07B-26 | H-P10, H-P11, H-P12, H-P14, H-P3 | P1, P3, P4 | Ponowna ocena praw, zatrzymanie niedopuszczonego użycia i komunikacji |
| 18 | Zgłoszenie i odwołanie | FLOW-07B-19, FLOW-07B-22, FLOW-07B-29 | JRN-07B-22, JRN-07B-24, JRN-07B-26 | H-P10, H-P13, H-P3, H-P4, H-P5, H-P7 | P3, P4 | Przedmiot i kompetencja, bez rozstrzygnięcia z liczby zgłoszeń |
| 19 | Prawa osoby | FLOW-07B-27, FLOW-07B-29 | JRN-07B-08, JRN-07B-26 | H-P11, H-P13 | P4 | Wniosek, stan konta, wykonanie, ograniczenia rozdzielone; BL-06 OPEN |
| 20 | Komunikat motywacyjny przy zapisie | FLOW-07B-05, FLOW-07B-06, FLOW-07B-07, FLOW-07B-08, FLOW-07B-28 | JRN-07B-11, JRN-07B-12, JRN-07B-13, JRN-07B-26 | H-P11, H-P14, H-R1, H-R2, H-R3, H-X2 | P1, P4 | Problem zapisu ma priorytet, odroczony komunikat po rewalidacji bez zmiany terminu |

### 17.2. PRODUCT-07C — 20/20
| Lp. źródła | Przebieg | FLOW | Dodatkowe powiązanie źródłowe | Rodziny H z FLOW | Pakiety P | Wariant do prototypu / obserwacja |
| --- | --- | --- | --- | --- | --- | --- |
| 01 | Utworzenie i ręczna aktywacja organizacji | FLOW-07C-30, FLOW-07C-31 | AC-07C-04, AC-07C-05, AC-07C-29, AC-07C-30 | H-O1, H-O2, H-P9 | P2, P5 | Zgłoszenie → właściwa decyzja → aktywacja i przypisanie; brak samozatwierdzenia |
| 02 | Użytkownik działający w dwóch organizacjach | FLOW-07C-31, FLOW-07C-32, FLOW-07C-34 | AC-07C-01, AC-07C-02, AC-07C-12, AC-07C-27 | H-O1, H-O2, H-O3, H-O4, H-O5, H-P9 | P5 | A z kompetencją, B bez; brak odziedziczonych praw i wycieku |
| 03 | Odejście osoby odpowiedzialnej za program | FLOW-07C-31, FLOW-07C-39, FLOW-07C-40 | AC-07C-05, AC-07C-06, AC-07C-28 | H-O1, H-O10, H-O2, H-O7, H-O9, H-P13, H-P9 | P4, P5, P6 | Brak następcy nie blokuje prawa osoby, dotknięte działania nierozstrzygnięte |
| 04 | Członkostwo według istniejącej polityki | FLOW-07C-32 | AC-07C-07, AC-07C-08, AC-07C-29 | H-O1, H-O2, H-O3, H-P9 | P5 | Wniosek, decyzja i stan; widoczność nie akceptacja ani udział |
| 05 | Niezależne uczestnictwo w programie | FLOW-07C-32, FLOW-07C-34 | AC-07C-07, AC-07C-08, AC-07C-14 | H-O1, H-O2, H-O3, H-O4, H-O5, H-P9 | P5 | Indywidualny udział bez nieuzasadnionego klubu lub domniemanej zgody |
| 06 | Przygotowanie programu z zatwierdzonego szablonu | FLOW-07C-33, FLOW-07C-34 | AC-07C-10, AC-07C-11, AC-07C-13 | H-O1, H-O4, H-O5 | P5 | Robocza konfiguracja, właściwe TPL/PAR, brak publikacji z samej konfiguracji |
| 07 | Publikacja z udziałem współorganizatora | FLOW-07C-31, FLOW-07C-33, FLOW-07C-34 | AC-07C-12, AC-07C-13, AC-07C-14, AC-07C-30 | H-O1, H-O2, H-O4, H-O5, H-P9 | P5 | Wiodący i przypisania, właściwa wersja bez łączenia praw |
| 08 | Konflikt wersji lub brak warunku publikacji | FLOW-07C-33, FLOW-07C-34 | AC-07C-02, AC-07C-11, AC-07C-12, AC-07C-13, AC-07C-14 | H-O1, H-O4, H-O5 | P5 | Brak publikacji po konflikcie lub utracie prawa; brak last-write-wins |
| 09 | Zmiana kategorii i reprezentacji | FLOW-07C-32, FLOW-07C-36, FLOW-07C-37 | AC-07C-09, AC-07C-17, AC-07C-20 | H-O1, H-O2, H-O3, H-O6, H-O7, H-O8, H-O9, H-P9 | P5, P6 | Jazda przed transferem: historyczne przypisanie, brak podwójnego osobodnia |
| 10 | Niejednoznaczna chronologia transferu | FLOW-07C-32, FLOW-07C-37, FLOW-07C-39 | AC-07C-09, AC-07C-20, AC-07C-25 | H-O1, H-O2, H-O3, H-O6, H-O7, H-O8, H-O9, H-P9 | P5, P6 | GAP-05F-14 OPEN; właściwa ocena bez nowego tie-breakera |
| 11 | COMPETE — klasyfikacja i finalizacja | FLOW-07C-35, FLOW-07C-36, FLOW-07C-37 | AC-07C-15, AC-07C-17, AC-07C-20, AC-07C-21 | H-O1, H-O4, H-O6, H-O7, H-O8, H-O9 | P5, P6 | Monitoring, kwalifikacja, gotowość, finalizacja; właściwe CAT/MET i wersja |
| 12 | COOPERATE — wspólny cel i korekta wkładu | FLOW-07C-35, FLOW-07C-36, FLOW-07C-38 | AC-07C-11, AC-07C-15, AC-07C-19, AC-07C-22, AC-07C-23 | H-O1, H-O4, H-O6, H-O7, H-O8, H-O9 | P5, P6 | Jeden warunek, kamienie, korekta bez mnożenia wkładów i rankingu |
| 13 | EXPLORE — ocena dowodu odwiedzin | FLOW-07C-35, FLOW-07C-36, FLOW-07C-39 | AC-07C-15, AC-07C-17, AC-07C-18, AC-07C-24 | H-O1, H-O4, H-O6, H-O7, H-O9 | P5, P6 | Niepewny GPS, minimalny dowód bez fikcyjnej wizyty i sankcji |
| 14 | PROGRESS — ochrona prywatnego rozwoju | FLOW-07C-35, FLOW-07C-38, FLOW-07C-39 | AC-07C-15, AC-07C-16, AC-07C-22, AC-07C-27, AC-07C-28 | H-O1, H-O4, H-O6, H-O7, H-O8, H-O9 | P5, P6 | Odczyt wyniku programu nie daje dostępu do prywatnego celu ani cyklu |
| 15 | Indoor bez HR i zgłoszenie podejrzenia | FLOW-07C-36, FLOW-07C-39 | AC-07C-17, AC-07C-18, AC-07C-19, AC-07C-24, AC-07C-29 | H-O1, H-O7, H-O9 | P6 | Brak oficjalnego L1/L2 nie oznacza winy; właściwy dowód i komunikat |
| 16 | Nierozstrzygnięty spór przed finalizacją | FLOW-07C-37, FLOW-07C-39 | AC-07C-20, AC-07C-21, AC-07C-24, AC-07C-25 | H-O1, H-O6, H-O7, H-O8, H-O9 | P6 | A niegotowy; B wyłącznie po wykazaniu niezależności i warunków |
| 17 | Kontrolowane ponowne otwarcie wyniku | FLOW-07C-37, FLOW-07C-38, FLOW-07C-39 | AC-07C-21, AC-07C-22, AC-07C-25, AC-07C-29, AC-07C-30 | H-O1, H-O6, H-O7, H-O8, H-O9 | P6 | Podstawa, rewizja, komunikat; zachowanie wersji, świadczenie osobno |
| 18 | Konflikt interesów i odwołanie | FLOW-07C-39 | AC-07C-02, AC-07C-18, AC-07C-24, AC-07C-25, AC-07C-30 | H-O1, H-O7, H-O9 | P6 | Przekazanie minimalnego materiału, ocena lub nierozstrzygnięcie bez nowej instancji |
| 19 | Częściowe wykonanie operacji i ponowienie | FLOW-07C-38, FLOW-07C-40 | AC-07C-19, AC-07C-22, AC-07C-23, AC-07C-26, AC-07C-30 | H-O1, H-O10, H-O8, H-O9, H-P13 | P4, P6 | Ponowienie tylko dopuszczonego B po weryfikacji praw, bez duplikatu A |
| 20 | Incydent po utracie praw do danych | FLOW-07C-40, FLOW-07C-39 | AC-07C-03, AC-07C-26, AC-07C-27, AC-07C-28, AC-07C-29, AC-07C-30 | H-O1, H-O10, H-O7, H-O9, H-P13 | P4, P6 | Kopia nie przywraca praw, niezależny CORE, komunikat nie wymusza reakcji RIDE |

### 17.3. PRODUCT-07D — 20/20
| Lp. źródła | Przebieg | FLOW | Dodatkowe powiązanie źródłowe | Rodziny H z FLOW | Pakiety P | Wariant do prototypu / obserwacja |
| --- | --- | --- | --- | --- | --- | --- |
| 01 | Samodzielny pierwszy start | FLOW-07B-01, FLOW-07B-02, FLOW-07B-04, FLOW-07B-05, FLOW-07B-09, FLOW-07B-13 | NAV-07D-01, NAV-07D-02, NAV-07D-03, NAV-07D-04, NAV-07D-06, NAV-07D-07, NAV-07D-09, NAV-07D-10, NAV-07D-20, NAV-07D-21 | H-P1, H-P11, H-P12, H-P2, H-P3, H-P4, H-R1, H-R2, H-R3 | P1, P2, P4 | Konto bez klubu i CONNECT → zapis → historia; bez obowiązkowego profilu |
| 02 | Indoor bez HR | FLOW-07B-04, FLOW-07B-07, FLOW-07B-08, FLOW-07B-09, FLOW-07B-24 | NAV-07D-01, NAV-07D-03, NAV-07D-04, NAV-07D-05, NAV-07D-06, NAV-07D-07, NAV-07D-09, NAV-07D-10, NAV-07D-15 | H-P1, H-P2, H-P3, H-P4, H-P8, H-R1, H-R2, H-R3, H-X2 | P1, P2, P3 | Brak HR, L0 odrębne od L1/L2, brak oskarżenia |
| 03 | Wznowienie rejestracji | FLOW-07B-05, FLOW-07B-06, FLOW-07B-08, FLOW-07B-10 | NAV-07D-03, NAV-07D-04, NAV-07D-05, NAV-07D-06, NAV-07D-08, NAV-07D-09, NAV-07D-10 | H-P2, H-P3, H-R1, H-R2, H-R3, H-X2 | P1, P2 | Ta sama Activity, brak podwójnego startu; nieznany stan oznaczony |
| 04 | Offline i import duplikatu | FLOW-07B-09, FLOW-07B-10, FLOW-07B-11, FLOW-07B-13 | NAV-07D-04, NAV-07D-06, NAV-07D-07, NAV-07D-08, NAV-07D-09, NAV-07D-10 | H-P2, H-P3, H-R2, H-R3 | P1, P2 | Koniec offline i późniejszy import tej samej jazdy, jedna historia |
| 05 | Ręczny wpis i eksploracja | FLOW-07B-12, FLOW-07B-22, FLOW-07B-24 | NAV-07D-07, NAV-07D-08, NAV-07D-09, NAV-07D-14, NAV-07D-15 | H-P2, H-P3, H-P7, H-P8 | P2, P3 | Ręczny L0 i PROGRESS bez fizycznego EXPLORE |
| 06 | Odłączenie dostawcy | FLOW-07B-15, FLOW-07B-13, FLOW-07B-25, FLOW-07B-27 | NAV-07D-07, NAV-07D-09, NAV-07D-20, NAV-07D-21, NAV-07D-22, NAV-07D-23, NAV-07D-25 | H-P11, H-P12, H-P13, H-P2, H-P3 | P2, P4 | Warunkowe odłączenie, prawa do wcześniejszych danych, CORE niezależny |
| 07 | Jedna jazda, cztery filary | FLOW-07B-13, FLOW-07B-19, FLOW-07B-20, FLOW-07B-22, FLOW-07B-24 | NAV-07D-07, NAV-07D-09, NAV-07D-11, NAV-07D-12, NAV-07D-13, NAV-07D-14, NAV-07D-15, NAV-07D-18, NAV-07D-19 | H-P10, H-P2, H-P3, H-P4, H-P5, H-P6, H-P7, H-P8 | P2, P3 | Jedna Activity, niezależne kwalifikacje, prywatny PROGRESS, brak Score |
| 08 | Własna korekta i oficjalny wynik | FLOW-07B-14, FLOW-07B-19, FLOW-07B-29, FLOW-07C-38 | NAV-07D-07, NAV-07D-09, NAV-07D-10, NAV-07D-11, NAV-07D-12, NAV-07D-18, NAV-07D-19, NAV-07D-25, NAV-07D-35, NAV-07D-36, NAV-07D-37 | H-O8, H-O9, H-P10, H-P13, H-P2, H-P3, H-P4, H-P5, H-R3 | P2, P3, P4, P6 | Korekta osobista bez podmiany FINALIZED; sprawa/rewizja i aktualne prawa |
| 09 | Członkostwo i udział | FLOW-07B-16, FLOW-07B-17, FLOW-07B-18, FLOW-07C-32 | NAV-07D-16, NAV-07D-17, NAV-07D-18, NAV-07D-19, NAV-07D-26, NAV-07D-27, NAV-07D-29 | H-O1, H-O2, H-O3, H-P10, H-P9 | P3, P5 | Dołączenie nie tworzy udziału; kategoria/okres i historia odrębnie |
| 10 | Historyczny transfer | FLOW-07B-18, FLOW-07B-19, FLOW-07C-32, FLOW-07C-37 | NAV-07D-11, NAV-07D-12, NAV-07D-18, NAV-07D-19, NAV-07D-26, NAV-07D-27, NAV-07D-29, NAV-07D-33, NAV-07D-35 | H-O1, H-O2, H-O3, H-O6, H-O8, H-P10, H-P4, H-P5, H-P9 | P3, P5, P6 | Dawny wynik w swoim kontekście, konflikt bez reguły IA |
| 11 | Prywatny PROGRESS a operator | FLOW-07B-23, FLOW-07B-24, FLOW-07B-25, FLOW-07C-35 | NAV-07D-07, NAV-07D-09, NAV-07D-11, NAV-07D-15, NAV-07D-20, NAV-07D-21, NAV-07D-26, NAV-07D-30, NAV-07D-33 | H-O1, H-O4, H-O6, H-P11, H-P12, H-P2, H-P3, H-P4, H-P8 | P2, P3, P4, P5, P6 | Właściciel widzi cel, operator tylko dopuszczone dane bez wycieku liczności |
| 12 | Komunikat podczas jazdy | FLOW-07B-05, FLOW-07B-08, FLOW-07B-28, FLOW-07C-34 | NAV-07D-03, NAV-07D-04, NAV-07D-05, NAV-07D-06, NAV-07D-20, NAV-07D-24, NAV-07D-30, NAV-07D-31, NAV-07D-32 | H-O1, H-O4, H-O5, H-P11, H-P14, H-R1, H-R2, H-R3, H-X2 | P1, P4, P5 | Odroczenie organizacyjnego, istotny problem zgodnie z 06C, rewalidacja linku po końcu |
| 13 | Prawa osoby bez członkostwa | FLOW-07B-16, FLOW-07B-26, FLOW-07B-27, FLOW-07B-29, FLOW-07C-39 | NAV-07D-16, NAV-07D-17, NAV-07D-18, NAV-07D-20, NAV-07D-21, NAV-07D-23, NAV-07D-25, NAV-07D-26, NAV-07D-34, NAV-07D-37 | H-O1, H-O7, H-O9, H-P10, H-P11, H-P12, H-P13, H-P9 | P3, P4, P6 | Zweryfikowana procedura bez aktywnego konta, bez obietnicy eksportu |
| 14 | Aktywacja organizacji | FLOW-07B-01, FLOW-07C-30, FLOW-07C-31 | NAV-07D-01, NAV-07D-02, NAV-07D-16, NAV-07D-26, NAV-07D-27, NAV-07D-28 | H-O1, H-O2, H-P1, H-P11, H-P4, H-P9 | P2, P5 | Osobiste zgłoszenie, właściwa ręczna decyzja, bez samozatwierdzenia |
| 15 | Dwie organizacje i utrata praw | FLOW-07C-31, FLOW-07C-32, FLOW-07C-33, FLOW-07C-35 | NAV-07D-26, NAV-07D-27, NAV-07D-28, NAV-07D-29, NAV-07D-30, NAV-07D-31, NAV-07D-33 | H-O1, H-O2, H-O3, H-O4, H-O6, H-P9 | P5, P6 | A→B bez przeniesienia danych; utrata B przed skutkiem blokuje tylko dotkniętą czynność |
| 16 | Współorganizacja i publikacja | FLOW-07C-31, FLOW-07C-33, FLOW-07C-34, FLOW-07C-35 | NAV-07D-26, NAV-07D-27, NAV-07D-28, NAV-07D-30, NAV-07D-31, NAV-07D-32, NAV-07D-33 | H-O1, H-O2, H-O4, H-O5, H-O6, H-P9 | P5, P6 | Właściwy zakres i TPL/PAR, konflikt blokuje publikację |
| 17 | Dowód i konflikt interesów | FLOW-07C-36, FLOW-07C-39, FLOW-07B-29 | NAV-07D-25, NAV-07D-26, NAV-07D-34, NAV-07D-37 | H-O1, H-O7, H-O9, H-P13 | P4, P6 | Minimalny materiał, przekazanie przy konflikcie, właściwe odwołanie |
| 18 | Finalizacja i częściowa naprawa | FLOW-07C-37, FLOW-07C-38, FLOW-07C-35 | NAV-07D-26, NAV-07D-30, NAV-07D-33, NAV-07D-35, NAV-07D-36, NAV-07D-37 | H-O1, H-O4, H-O6, H-O8, H-O9 | P5, P6 | Warunki, rewizja, częściowy rezultat i ponowienie, niezależne cykle i świadczenie |
| 19 | Incydent po usunięciu konta | FLOW-07B-27, FLOW-07C-39, FLOW-07C-40 | NAV-07D-20, NAV-07D-23, NAV-07D-25, NAV-07D-26, NAV-07D-34, NAV-07D-37, NAV-07D-38, NAV-07D-39 | H-O1, H-O10, H-O7, H-O9, H-P11, H-P13 | P4, P6 | Przywrócenie bez utraconych praw lub niedozwolonych danych |
| 20 | Nieważny odnośnik i urządzenie | FLOW-07B-28, FLOW-07C-35, FLOW-07C-36, FLOW-07C-40 | NAV-07D-20, NAV-07D-24, NAV-07D-26, NAV-07D-30, NAV-07D-33, NAV-07D-34, NAV-07D-37, NAV-07D-38, NAV-07D-39 | H-O1, H-O10, H-O4, H-O6, H-O7, H-O9, H-P11, H-P13, H-P14 | P1, P4, P5, P6 | Stary link lub nieodpowiednie urządzenie: bez wycieku i obejścia, bezpieczna droga |

## 18. MX-07E-08/09: szczegółowa projekcja SC, EDGE i AC

Każdy wiersz zawiera odrębny wariant dla konkretnego ID, jego rodzinę docelową H (wspólna alokacja z zatwierdzonymi powiązaniami źródłowymi i v0.1 §7) i sposób przyszłej obserwacji. Nie narzuca finalnego komponentu ani liczby makiet. Rodzina H wskazuje dopuszczalny zbiór powierzchni projektowych; w E4–E7 należy wskazać konkretne VIEW/CMP/STATE/PROTO i ograniczyć zbiór do rzeczywiście użytych. Nie oznacza, że każdy H musi obsłużyć każdą odmianę. AC wymaga osobnego sprawdzenia trzech REQ, dwóch SC i EDGE, nie tylko odczytania statusu. W 07F weryfikujemy zrozumienie, odnajdywalność, dostępność, bezpieczeństwo i pokrycie projektu w warunkach symulowanych; rzeczywisty skutek domenowy, autoryzacja, retencja, arytmetyka i runtime GPS pozostają do odrębnej walidacji. Metody i kryteria poniżej nie są wykonaniem 07F ani nowym progiem użyteczności.

Wiersze SC: przygotować stan startowy i docelowy oraz obserwować rozpoznanie właściwego faktu/czynności. EDGE: przygotować wariant negatywny i obserwować bezpieczną reakcję oraz brak niedopuszczonego skutku/ujawnienia. AC: sprawdzić kompletność źródłowych REQ i trzech wariantów, zebrać dowód projektu i obserwacji użytkownika; jeżeli kryterium obejmuje działanie systemu, dołączyć później rzeczywisty dowód właściwego skutku. Nie oznaczać PASS w razie braku takiego dowodu. W każdym przypadku obowiązują pełne warunki, FAIL i wymagane dowody z dokumentu źródłowego.

### 18.1. PRODUCT-07A
| Źródłowy ID | Rodzina H | Konkretna odmiana / plan obserwacji | Tryb dowodu |
| --- | --- | --- | --- |
| SC-07A-01 | H-P1,H-O1,H-X1 | Konto bez profilu i etykiety persony | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07A-02 | H-P1,H-O1,H-X1 | Jedno konto operatora i kolarza, osobne perspektywy | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07A-01 | H-P1,H-O1,H-X1 | Brak pasującej persony nie blokuje zadań | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07A-01 | H-P1,H-O1,H-X1 | Model person: porównaj SC-07A-01, SC-07A-02 i EDGE-07A-01; sprawdź REQ-07A-01, REQ-07A-02, REQ-07A-03. Obserwacja: Konto bez profilu i etykiety persony; Jedno konto operatora i kolarza, osobne perspektywy; Brak pasującej persony nie blokuje zadań. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07A-03 | H-P1,H-P3,H-P4,H-O1,H-X1 | Jedna jazda prywatna i oficjalna, różne wyniki | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07A-04 | H-P1,H-P3,H-P4,H-O1,H-X1 | Zmiana EXPLORE na PROGRESS bez utraty historii | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07A-02 | H-P1,H-P3,H-P4,H-O1,H-X1 | Rola A nie daje praw w B | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07A-02 | H-P1,H-P3,H-P4,H-O1,H-X1 | Łączenie person: porównaj SC-07A-03, SC-07A-04 i EDGE-07A-02; sprawdź REQ-07A-04, REQ-07A-05, REQ-07A-06. Obserwacja: Jedna jazda prywatna i oficjalna, różne wyniki; Zmiana EXPLORE na PROGRESS bez utraty historii; Rola A nie daje praw w B. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07A-05 | H-P4,H-P5,H-P6,H-P7,H-P8,H-O6 | Wspólny cel bez rankingu | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07A-06 | H-P4,H-P5,H-P6,H-P7,H-P8,H-O6 | Odwiedziny bez wymogu innego filaru | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07A-03 | H-P4,H-P5,H-P6,H-P7,H-P8,H-O6 | Brak programów: samodzielny PROGRESS | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07A-03 | H-P4,H-P5,H-P6,H-P7,H-P8,H-O6 | Cztery filary: porównaj SC-07A-05, SC-07A-06 i EDGE-07A-03; sprawdź REQ-07A-07, REQ-07A-08, REQ-07A-09. Obserwacja: Wspólny cel bez rankingu; Odwiedziny bez wymogu innego filaru; Brak programów: samodzielny PROGRESS. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07A-07 | H-P1,H-P11,H-P9,H-P2,H-P8 | Jazda i historia bez klubu/CONNECT | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07A-08 | H-P1,H-P11,H-P9,H-P2,H-P8 | Odejście z klubu: historia zachowana w dozwolonym zakresie | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07A-04 | H-P1,H-P11,H-P9,H-P2,H-P8 | Dezaktywacja organizacji: CORE i pomoc niezależne | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07A-04 | H-P1,H-P11,H-P9,H-P2,H-P8 | Niezależny sportowiec: porównaj SC-07A-07, SC-07A-08 i EDGE-07A-04; sprawdź REQ-07A-10, REQ-07A-11, REQ-07A-12. Obserwacja: Jazda i historia bez klubu/CONNECT; Odejście z klubu: historia zachowana w dozwolonym zakresie; Dezaktywacja organizacji: CORE i pomoc niezależne. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07A-09 | H-R1,H-R2,H-R3,H-P1,H-O1,H-X1 | Obowiązek klubowy w RIDE odroczony | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07A-10 | H-R1,H-R2,H-R3,H-P1,H-O1,H-X1 | Po końcu zapisu odrębna kwalifikacja | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07A-05 | H-R1,H-R2,H-R3,H-P1,H-O1,H-X1 | Postój/pauza nadal ograniczona | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07A-05 | H-R1,H-R2,H-R3,H-P1,H-O1,H-X1 | Rozdzielenie kontekstów: porównaj SC-07A-09, SC-07A-10 i EDGE-07A-05; sprawdź REQ-07A-13, REQ-07A-14, REQ-07A-15. Obserwacja: Obowiązek klubowy w RIDE odroczony; Po końcu zapisu odrębna kwalifikacja; Postój/pauza nadal ograniczona. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07A-11 | H-R2,H-P1,H-P2,H-P13,H-X4 | Podstawowe zadania na telefonie | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07A-12 | H-R2,H-P1,H-P2,H-P13,H-X4 | Odczyt w słońcu bez drobnej dekoracji | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07A-06 | H-R2,H-P1,H-P2,H-P13,H-X4 | Słaby internet: faktyczny stan offline | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07A-06 | H-R2,H-P1,H-P2,H-P13,H-X4 | Interfejs sportowy: porównaj SC-07A-11, SC-07A-12 i EDGE-07A-06; sprawdź REQ-07A-16, REQ-07A-17, REQ-07A-18. Obserwacja: Podstawowe zadania na telefonie; Odczyt w słońcu bez drobnej dekoracji; Słaby internet: faktyczny stan offline. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07A-13 | H-O1,H-O4,H-O5,H-O8,H-O9,H-X4 | Rozliczenie desktop: zakres i stan | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07A-14 | H-O1,H-O4,H-O5,H-O8,H-O9,H-X4 | Telefon administratora bez dodatkowych praw | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07A-07 | H-O1,H-O4,H-O5,H-O8,H-O9,H-X4 | Złożona operacja na małym ekranie bez obejścia kontroli | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07A-07 | H-O1,H-O4,H-O5,H-O8,H-O9,H-X4 | Interfejs operacyjny: porównaj SC-07A-13, SC-07A-14 i EDGE-07A-07; sprawdź REQ-07A-19, REQ-07A-20, REQ-07A-21. Obserwacja: Rozliczenie desktop: zakres i stan; Telefon administratora bez dodatkowych praw; Złożona operacja na małym ekranie bez obejścia kontroli. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07A-15 | H-O1,H-O3,H-P9,H-P10,H-X1 | Dwa kluby: okres i program osobno | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07A-16 | H-O1,H-O3,H-P9,H-P10,H-X1 | Podobne nazwy programów: rozróżnij organizację i wersję | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07A-08 | H-O1,H-O3,H-P9,H-P10,H-X1 | Odebranie kompetencji blokuje odczyt i skutek | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07A-08 | H-O1,H-O3,H-P9,H-P10,H-X1 | Wiele organizacji: porównaj SC-07A-15, SC-07A-16 i EDGE-07A-08; sprawdź REQ-07A-22, REQ-07A-23, REQ-07A-24. Obserwacja: Dwa kluby: okres i program osobno; Podobne nazwy programów: rozróżnij organizację i wersję; Odebranie kompetencji blokuje odczyt i skutek. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07A-17 | H-R1,H-R2,H-R3 | Faktyczny start własnego zapisu | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07A-18 | H-R1,H-R2,H-R3 | Koniec zapisu bez obietnicy kwalifikacji | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07A-09 | H-R1,H-R2,H-R3 | Niepotwierdzony zapis bez sukcesu | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07A-09 | H-R1,H-R2,H-R3 | Charakter RIDE: porównaj SC-07A-17, SC-07A-18 i EDGE-07A-09; sprawdź REQ-07A-25, REQ-07A-26, REQ-07A-27. Obserwacja: Faktyczny start własnego zapisu; Koniec zapisu bez obietnicy kwalifikacji; Niepotwierdzony zapis bez sukcesu. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07A-19 | H-R2,H-P3,H-X2,H-X4 | Prędkość dostępna, HR brak: nie zero | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07A-20 | H-R2,H-P3,H-X2,H-X4 | Jednostka pomiaru jawna | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07A-10 | H-R2,H-P3,H-X2,H-X4 | Stary GPS nie jest aktualny | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07A-10 | H-R2,H-P3,H-X2,H-X4 | Hierarchia informacji: porównaj SC-07A-19, SC-07A-20 i EDGE-07A-10; sprawdź REQ-07A-28, REQ-07A-29, REQ-07A-30. Obserwacja: Prędkość dostępna, HR brak: nie zero; Jednostka pomiaru jawna; Stary GPS nie jest aktualny. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07A-21 | H-R2,H-P14 | Problem zapisu ważniejszy od osiągnięcia | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07A-22 | H-R2,H-P14 | Odroczony wynik po ponownej ocenie praw | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07A-11 | H-R2,H-P14 | Minął termin: nie wymuszaj starej akcji | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07A-11 | H-R2,H-P14 | Komunikacja w jeździe: porównaj SC-07A-21, SC-07A-22 i EDGE-07A-11; sprawdź REQ-07A-31, REQ-07A-32, REQ-07A-33. Obserwacja: Problem zapisu ważniejszy od osiągnięcia; Odroczony wynik po ponownej ocenie praw; Minął termin: nie wymuszaj starej akcji. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07A-23 | H-R1,H-R2,H-P2,H-P3,H-O7 | Indoor bez HR: L0 osobno od L1/L2 | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07A-24 | H-R1,H-R2,H-P2,H-P3,H-O7 | Zanik HR podczas zapisu bez oskarżenia | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07A-12 | H-R1,H-R2,H-P2,H-P3,H-O7 | Szacowane HR z importu nie jest wymaganym dowodem | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07A-12 | H-R1,H-R2,H-P2,H-P3,H-O7 | Indoor Assurance: porównaj SC-07A-23, SC-07A-24 i EDGE-07A-12; sprawdź REQ-07A-34, REQ-07A-35, REQ-07A-36. Obserwacja: Indoor bez HR: L0 osobno od L1/L2; Zanik HR podczas zapisu bez oskarżenia; Szacowane HR z importu nie jest wymaganym dowodem. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07A-25 | H-P12,H-P10,H-O7,H-O6,H-X5 | Prywatna jazda: widoczność a użycie | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07A-26 | H-P12,H-P10,H-O7,H-O6,H-X5 | Usuwanie konta podczas sporu: fakty wniosku | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07A-13 | H-P12,H-P10,H-O7,H-O6,H-X5 | Cofnięcie zgody zatrzymuje niedozwolone użycie | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07A-13 | H-P12,H-P10,H-O7,H-O6,H-X5 | Prywatność w UX: porównaj SC-07A-25, SC-07A-26 i EDGE-07A-13; sprawdź REQ-07A-37, REQ-07A-38, REQ-07A-39. Obserwacja: Prywatna jazda: widoczność a użycie; Usuwanie konta podczas sporu: fakty wniosku; Cofnięcie zgody zatrzymuje niedozwolone użycie. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07A-27 | H-P3,H-R3,H-O7,H-O8,H-X2 | FIT przyjęty, przetwarzanie trwa | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07A-28 | H-P3,H-R3,H-O7,H-O8,H-X2 | Rewizja FINALIZED z właściwym śladem | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07A-14 | H-P3,H-R3,H-O7,H-O8,H-X2 | Jedna Activity, dwa z trzech kontekstów kwalifikują się | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07A-14 | H-P3,H-R3,H-O7,H-O8,H-X2 | Stany aktywności i wyników: porównaj SC-07A-27, SC-07A-28 i EDGE-07A-14; sprawdź REQ-07A-40, REQ-07A-41, REQ-07A-42. Obserwacja: FIT przyjęty, przetwarzanie trwa; Rewizja FINALIZED z właściwym śladem; Jedna Activity, dwa z trzech kontekstów kwalifikują się. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07A-29 | H-P13,H-O9,H-O7 | Wątpliwy wynik: właściwa sprawa | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07A-30 | H-P13,H-O9,H-O7 | Pomoc konta bez klubu | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07A-15 | H-P13,H-O9,H-O7 | Powtarzane zgłoszenia i nowy dowód bez automatycznej winy | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07A-15 | H-P13,H-O9,H-O7 | Obsługa spraw: porównaj SC-07A-29, SC-07A-30 i EDGE-07A-15; sprawdź REQ-07A-43, REQ-07A-44, REQ-07A-45. Obserwacja: Wątpliwy wynik: właściwa sprawa; Pomoc konta bez klubu; Powtarzane zgłoszenia i nowy dowód bez automatycznej winy. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07A-31 | H-O1,H-O5,H-O8,H-O9,H-O10,H-X3 | Brak warunków publikacji: blokada | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07A-32 | H-O1,H-O5,H-O8,H-O9,H-O10,H-X3 | Częściowa korekta: zakres i ponowienie | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07A-16 | H-O1,H-O5,H-O8,H-O9,H-O10,H-X3 | Konflikt interesów/utrata kompetencji: właściwa eskalacja | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07A-16 | H-O1,H-O5,H-O8,H-O9,H-O10,H-X3 | Operacje administracyjne: porównaj SC-07A-31, SC-07A-32 i EDGE-07A-16; sprawdź REQ-07A-46, REQ-07A-47, REQ-07A-48. Obserwacja: Brak warunków publikacji: blokada; Częściowa korekta: zakres i ponowienie; Konflikt interesów/utrata kompetencji: właściwa eskalacja. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07A-33 | H-P12,H-P2,H-P3,H-X5 | Odłączenie dostawcy: CORE niezależny | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07A-34 | H-P12,H-P2,H-P3,H-X5 | Brak licencji: brak aktywnego połączenia | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07A-17 | H-P12,H-P2,H-P3,H-X5 | FIT i CONNECT: jedna Activity | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07A-17 | H-P12,H-P2,H-P3,H-X5 | Dostępność CONNECT: porównaj SC-07A-33, SC-07A-34 i EDGE-07A-17; sprawdź REQ-07A-49, REQ-07A-50, REQ-07A-51. Obserwacja: Odłączenie dostawcy: CORE niezależny; Brak licencji: brak aktywnego połączenia; FIT i CONNECT: jedna Activity. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07A-35 | H-R2,H-P4,H-P3,H-O1,H-X4 | Czytelne liczby RIDE, brak animacji | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07A-36 | H-R2,H-P4,H-P3,H-O1,H-X4 | Podsumowanie: dekoracja nie zasłania danych | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07A-18 | H-R2,H-P4,H-P3,H-O1,H-X4 | Redukcja ruchu i znaczenie bez sprite’a | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07A-18 | H-R2,H-P4,H-P3,H-O1,H-X4 | Oprawa wizualna: porównaj SC-07A-35, SC-07A-36 i EDGE-07A-18; sprawdź REQ-07A-52, REQ-07A-53, REQ-07A-54. Obserwacja: Czytelne liczby RIDE, brak animacji; Podsumowanie: dekoracja nie zasłania danych; Redukcja ruchu i znaczenie bez sprite’a. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07A-37 | H-X1,H-X2,H-X3,H-X4 | Tymczasowy wynik: właściwy powód | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07A-38 | H-X1,H-X2,H-X3,H-X4 | Znaczenie statusu bez koloru | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07A-19 | H-X1,H-X2,H-X3,H-X4 | Chronione istnienie obiektu: bez ujawnienia | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07A-19 | H-X1,H-X2,H-X3,H-X4 | Złożoność interfejsów: porównaj SC-07A-37, SC-07A-38 i EDGE-07A-19; sprawdź REQ-07A-55, REQ-07A-56, REQ-07A-57. Obserwacja: Tymczasowy wynik: właściwy powód; Znaczenie statusu bez koloru; Chronione istnienie obiektu: bez ujawnienia. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07A-39 | H-X5,H-X1 | AND/OR jako TARGET, brak aktywnej konfiguracji | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07A-40 | H-X5,H-X1 | TERRITORY pozostaje BACKLOG | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07A-20 | H-X5,H-X1 | Nieznane AUTH/prawa: BLOCKED, nie domysł | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07A-20 | H-X5,H-X1 | Granica projektowania: porównaj SC-07A-39, SC-07A-40 i EDGE-07A-20; sprawdź REQ-07A-58, REQ-07A-59, REQ-07A-60. Obserwacja: AND/OR jako TARGET, brak aktywnej konfiguracji; TERRITORY pozostaje BACKLOG; Nieznane AUTH/prawa: BLOCKED, nie domysł. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |

### 18.2. PRODUCT-07B
| Źródłowy ID | Rodzina H | Konkretna odmiana / plan obserwacji | Tryb dowodu |
| --- | --- | --- | --- |
| SC-07B-01 | H-P1,H-P4,H-P10 | Brak zainteresowania wyścigami: 4 filary | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07B-02 | H-P1,H-P4,H-P10 | Przed kontem tylko dopuszczona informacja publiczna | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07B-01 | H-P1,H-P4,H-P10 | Brak programu jednego filaru: bez fikcyjnego wydarzenia | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07B-01 | H-P1,H-P4,H-P10 | Wartość 4VELO: porównaj SC-07B-01, SC-07B-02 i EDGE-07B-01; sprawdź REQ-07B-01, REQ-07B-02, REQ-07B-03. Obserwacja: Brak zainteresowania wyścigami: 4 filary; Przed kontem tylko dopuszczona informacja publiczna; Brak programu jednego filaru: bez fikcyjnego wydarzenia. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07B-03 | H-P1,H-P11,H-P12 | Konto bez klubu/dostawcy | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07B-04 | H-P1,H-P11,H-P12 | Odmowa opcjonalnej zgody nie blokuje CORE | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07B-02 | H-P1,H-P11,H-P12 | Niepotwierdzona wymagana akceptacja: brak deklaracji ukończenia | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07B-02 | H-P1,H-P11,H-P12 | Obowiązkowy onboarding: porównaj SC-07B-03, SC-07B-04 i EDGE-07B-02; sprawdź REQ-07B-04, REQ-07B-05, REQ-07B-06. Obserwacja: Konto bez klubu/dostawcy; Odmowa opcjonalnej zgody nie blokuje CORE; Niepotwierdzona wymagana akceptacja: brak deklaracji ukończenia. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07B-05 | H-P1,H-P4,H-X1 | Wybór EXPLORE i PROGRESS nie ukrywa pozostałych | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07B-06 | H-P1,H-P4,H-X1 | Pominięcie motywacji bez persony | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07B-03 | H-P1,H-P4,H-X1 | Prywatny cel i oficjalna rywalizacja odrębnie | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07B-03 | H-P1,H-P4,H-X1 | Motywacje: porównaj SC-07B-05, SC-07B-06 i EDGE-07B-03; sprawdź REQ-07B-07, REQ-07B-08, REQ-07B-09. Obserwacja: Wybór EXPLORE i PROGRESS nie ukrywa pozostałych; Pominięcie motywacji bez persony; Prywatny cel i oficjalna rywalizacja odrębnie. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07B-07 | H-R1,H-P1,H-X3 | Odmowa GPS: niezależny import | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07B-08 | H-R1,H-P1,H-X3 | Przywrócenie uprawnienia: aktualny stan | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07B-04 | H-R1,H-P1,H-X3 | Utrata uprawnienia w RIDE: minimalna informacja bez obietnicy śladu | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07B-04 | H-R1,H-P1,H-X3 | Uprawnienia urządzenia: porównaj SC-07B-07, SC-07B-08 i EDGE-07B-04; sprawdź REQ-07B-10, REQ-07B-11, REQ-07B-12. Obserwacja: Odmowa GPS: niezależny import; Przywrócenie uprawnienia: aktualny stan; Utrata uprawnienia w RIDE: minimalna informacja bez obietnicy śladu. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07B-09 | H-P1,H-P2,H-P4,H-P8,H-R1 | Pierwsza wartość: własny FIT | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07B-10 | H-P1,H-P2,H-P4,H-P8,H-R1 | Cel bez aktywności: rzeczywisty brak danych | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07B-05 | H-P1,H-P2,H-P4,H-P8,H-R1 | Niedostępne zadanie: bezpieczne alternatywy | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07B-05 | H-P1,H-P2,H-P4,H-P8,H-R1 | Pierwsza wartościowa czynność: porównaj SC-07B-09, SC-07B-10 i EDGE-07B-05; sprawdź REQ-07B-13, REQ-07B-14, REQ-07B-15. Obserwacja: Pierwsza wartość: własny FIT; Cel bez aktywności: rzeczywisty brak danych; Niedostępne zadanie: bezpieczne alternatywy. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07B-11 | H-P1,H-X3 | Pominięcie wprowadzenia po spełnieniu wymagań konta | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07B-12 | H-P1,H-X3 | Przerwana wymagana czynność: rzeczywisty stan | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07B-06 | H-P1,H-X3 | Zmiana wersji zasad podczas przerwy: rewalidacja | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07B-06 | H-P1,H-X3 | Pomijanie onboardingu: porównaj SC-07B-11, SC-07B-12 i EDGE-07B-06; sprawdź REQ-07B-16, REQ-07B-17, REQ-07B-18. Obserwacja: Pominięcie wprowadzenia po spełnieniu wymagań konta; Przerwana wymagana czynność: rzeczywisty stan; Zmiana wersji zasad podczas przerwy: rewalidacja. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07B-13 | H-P11,H-P12,H-P9,H-P10 | Historia bez profilu | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07B-14 | H-P11,H-P12,H-P9,H-P10 | Dopuszczone dane przy udziale nie tworzą kwalifikacji | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07B-07 | H-P11,H-P12,H-P9,H-P10 | Zmiana danych po rozliczeniu: historyczne przypisanie | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07B-07 | H-P11,H-P12,H-P9,H-P10 | Profil sportowca: porównaj SC-07B-13, SC-07B-14 i EDGE-07B-07; sprawdź REQ-07B-19, REQ-07B-20, REQ-07B-21. Obserwacja: Historia bez profilu; Dopuszczone dane przy udziale nie tworzą kwalifikacji; Zmiana danych po rozliczeniu: historyczne przypisanie. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07B-15 | H-P12,H-P13,H-P10,H-X5 | Prywatna jazda kwalifikuje się bez ujawnienia GPS | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07B-16 | H-P12,H-P13,H-P10,H-X5 | Cofnięcie zgody przy oczekującej czynności | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07B-08 | H-P12,H-P13,H-P10,H-X5 | Usunięcie podczas sporu: oddziel wniosek, konto, dowód, wykonanie | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07B-08 | H-P12,H-P13,H-P10,H-X5 | Prywatność, zgody i regulaminy: porównaj SC-07B-15, SC-07B-16 i EDGE-07B-08; sprawdź REQ-07B-22, REQ-07B-23, REQ-07B-24. Obserwacja: Prywatna jazda kwalifikuje się bez ujawnienia GPS; Cofnięcie zgody przy oczekującej czynności; Usunięcie podczas sporu: oddziel wniosek, konto, dowód, wykonanie. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07B-17 | H-P2,H-P12,H-P3 | Dostawca niedostępny: plik lub własny zapis | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07B-18 | H-P2,H-P12,H-P3 | Odłączenie: ocena wcześniejszych danych | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07B-09 | H-P2,H-P12,H-P3 | Niepotwierdzona autoryzacja: CONNECT nieaktywny | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07B-09 | H-P2,H-P12,H-P3 | Źródła i CONNECT: porównaj SC-07B-17, SC-07B-18 i EDGE-07B-09; sprawdź REQ-07B-25, REQ-07B-26, REQ-07B-27. Obserwacja: Dostawca niedostępny: plik lub własny zapis; Odłączenie: ocena wcześniejszych danych; Niepotwierdzona autoryzacja: CONNECT nieaktywny. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07B-19 | H-R1,H-P7 | Outdoor: wymagania dowodu miejsca przed startem | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07B-20 | H-R1,H-P7 | Indoor bez HR: osobisty L0 możliwy | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07B-10 | H-R1,H-P7 | Niepotwierdzony pomiar przed startem jawny | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07B-10 | H-R1,H-P7 | Przygotowanie do jazdy: porównaj SC-07B-19, SC-07B-20 i EDGE-07B-10; sprawdź REQ-07B-28, REQ-07B-29, REQ-07B-30. Obserwacja: Outdoor: wymagania dowodu miejsca przed startem; Indoor bez HR: osobisty L0 możliwy; Niepotwierdzony pomiar przed startem jawny. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07B-21 | H-R1,H-R2,H-R3 | Świadomy start: faktyczny RIDE | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07B-22 | H-R1,H-R2,H-R3 | Nieudany start: brak fałszywego sukcesu | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07B-11 | H-R1,H-R2,H-R3 | Podwójna próba przy niepewnym stanie: jedna Activity | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07B-11 | H-R1,H-R2,H-R3 | Rozpoczęcie i stan: porównaj SC-07B-21, SC-07B-22 i EDGE-07B-11; sprawdź REQ-07B-31, REQ-07B-32, REQ-07B-33. Obserwacja: Świadomy start: faktyczny RIDE; Nieudany start: brak fałszywego sukcesu; Podwójna próba przy niepewnym stanie: jedna Activity. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07B-23 | H-R2,H-X4,H-X2 | Zero prędkości przechodzi w brak | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07B-24 | H-R2,H-X4,H-X2 | Własny indoor: rzeczywiste HR bez oceny uczciwości | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07B-12 | H-R2,H-X4,H-X2 | Postój/pauza: nie uruchamiaj dekoracji | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07B-12 | H-R2,H-X4,H-X2 | Doświadczenie podczas jazdy: porównaj SC-07B-23, SC-07B-24 i EDGE-07B-12; sprawdź REQ-07B-34, REQ-07B-35, REQ-07B-36. Obserwacja: Zero prędkości przechodzi w brak; Własny indoor: rzeczywiste HR bez oceny uczciwości; Postój/pauza: nie uruchamiaj dekoracji. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07B-25 | H-R2,H-R3,H-P14 | Utrata GPS: brak fikcyjnego śladu | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07B-26 | H-R2,H-R3,H-P14 | Kamień milowy i problem: pierwszeństwo problemu | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07B-13 | H-R2,H-R3,H-P14 | Odroczony komunikat nieaktualny/utrata praw: nie pokazuj | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07B-13 | H-R2,H-R3,H-P14 | Problemy rejestracji: porównaj SC-07B-25, SC-07B-26 i EDGE-07B-13; sprawdź REQ-07B-37, REQ-07B-38, REQ-07B-39. Obserwacja: Utrata GPS: brak fikcyjnego śladu; Kamień milowy i problem: pierwszeństwo problemu; Odroczony komunikat nieaktualny/utrata praw: nie pokazuj. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07B-27 | H-R1,H-R2,H-P3,H-O7 | Indoor bez HR: historia L0, brak oficjalnego L1/L2 | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07B-28 | H-R1,H-R2,H-P3,H-O7 | Rzeczywiste HR bez automatycznej kwalifikacji lub fizycznej wizyty | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07B-14 | H-R1,H-R2,H-P3,H-O7 | Urwany HR: niepewność bez nowych tolerancji | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07B-14 | H-R1,H-R2,H-P3,H-O7 | Indoor Assurance: porównaj SC-07B-27, SC-07B-28 i EDGE-07B-14; sprawdź REQ-07B-40, REQ-07B-41, REQ-07B-42. Obserwacja: Indoor bez HR: historia L0, brak oficjalnego L1/L2; Rzeczywiste HR bez automatycznej kwalifikacji lub fizycznej wizyty; Urwany HR: niepewność bez nowych tolerancji. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07B-29 | H-R3,H-P3 | Koniec online: odrębne fakty zapisu i przetworzenia | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07B-30 | H-R3,H-P3 | Koniec offline: brak gwarancji serwera | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07B-15 | H-R3,H-P3 | Koniec potwierdzony, zachowanie danych nie: ścieżka odzyskania | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07B-15 | H-R3,H-P3 | Zakończenie aktywności: porównaj SC-07B-29, SC-07B-30 i EDGE-07B-15; sprawdź REQ-07B-43, REQ-07B-44, REQ-07B-45. Obserwacja: Koniec online: odrębne fakty zapisu i przetworzenia; Koniec offline: brak gwarancji serwera; Koniec potwierdzony, zachowanie danych nie: ścieżka odzyskania. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07B-31 | H-R3,H-P2,H-P3,H-P13,H-X2 | Utrata sieci: jawny stan przesłania po powrocie | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07B-32 | H-R3,H-P2,H-P3,H-P13,H-X2 | Niejasna odpowiedź importu: rozpoznaj tę samą Activity | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07B-16 | H-R3,H-P2,H-P3,H-P13,H-X2 | Cofnięte prawa w odzyskiwaniu nie wracają z kopii | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07B-16 | H-R3,H-P2,H-P3,H-P13,H-X2 | Offline, awarie i odzyskiwanie: porównaj SC-07B-31, SC-07B-32 i EDGE-07B-16; sprawdź REQ-07B-46, REQ-07B-47, REQ-07B-48. Obserwacja: Utrata sieci: jawny stan przesłania po powrocie; Niejasna odpowiedź importu: rozpoznaj tę samą Activity; Cofnięte prawa w odzyskiwaniu nie wracają z kopii. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07B-33 | H-P2,H-P3 | GPX: dopiero właściwa ocena dowodu | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07B-34 | H-P2,H-P3 | Ręczny indoor L0 bez fizycznej wizyty/L1/L2 | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07B-17 | H-P2,H-P3 | Ponowny import z innym źródłem: jedna Activity | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07B-17 | H-P2,H-P3 | FIT/GPX i manual: porównaj SC-07B-33, SC-07B-34 i EDGE-07B-17; sprawdź REQ-07B-49, REQ-07B-50, REQ-07B-51. Obserwacja: GPX: dopiero właściwa ocena dowodu; Ręczny indoor L0 bez fizycznej wizyty/L1/L2; Ponowny import z innym źródłem: jedna Activity. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07B-35 | H-P2,H-P3,H-O8,H-P13 | Wiele źródeł: kanoniczna historia, brak Active nie zero | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07B-36 | H-P2,H-P3,H-O8,H-P13 | Korekta prywatna i oficjalna: odrębne skutki | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07B-18 | H-P2,H-P3,H-O8,H-P13 | Częściowa korekta: kontekst oczekujący nie jest naprawiony | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07B-18 | H-P2,H-P3,H-O8,H-P13 | Historia i korekty: porównaj SC-07B-35, SC-07B-36 i EDGE-07B-18; sprawdź REQ-07B-52, REQ-07B-53, REQ-07B-54. Obserwacja: Wiele źródeł: kanoniczna historia, brak Active nie zero; Korekta prywatna i oficjalna: odrębne skutki; Częściowa korekta: kontekst oczekujący nie jest naprawiony. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07B-37 | H-P9,H-P10 | Kontrolowane członkostwo: wniosek nie udział | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07B-38 | H-P9,H-P10 | Odejście z A przy członkostwie B: niezależność | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07B-19 | H-P9,H-P10 | Zmiana polityki/dostępności w trakcie: rewalidacja | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07B-19 | H-P9,H-P10 | Organizacje: porównaj SC-07B-37, SC-07B-38 i EDGE-07B-19; sprawdź REQ-07B-55, REQ-07B-56, REQ-07B-57. Obserwacja: Kontrolowane członkostwo: wniosek nie udział; Odejście z A przy członkostwie B: niezależność; Zmiana polityki/dostępności w trakcie: rewalidacja. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07B-39 | H-P10,H-P5,H-P6,H-P7 | Program indywidualny bez wymogu klubu | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07B-40 | H-P10,H-P5,H-P6,H-P7 | Członkostwo nie tworzy udziału | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07B-20 | H-P10,H-P5,H-P6,H-P7 | Zmiana zasad przed decyzją: właściwa wersja | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07B-20 | H-P10,H-P5,H-P6,H-P7 | Program i uczestnictwo: porównaj SC-07B-39, SC-07B-40 i EDGE-07B-20; sprawdź REQ-07B-58, REQ-07B-59, REQ-07B-60. Obserwacja: Program indywidualny bez wymogu klubu; Członkostwo nie tworzy udziału; Zmiana zasad przed decyzją: właściwa wersja. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07B-41 | H-P10,H-O3,H-X2 | Zmiana reprezentacji między okresami: historia | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07B-42 | H-P10,H-O3,H-X2 | Dwie organizacje, jedna reprezentacja według zasad | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07B-21 | H-P10,H-O3,H-X2 | Niejasny transfer: właściwa ocena, bez tie-breakera | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07B-21 | H-P10,H-O3,H-X2 | Kategorie i reprezentacja: porównaj SC-07B-41, SC-07B-42 i EDGE-07B-21; sprawdź REQ-07B-61, REQ-07B-62, REQ-07B-63. Obserwacja: Zmiana reprezentacji między okresami: historia; Dwie organizacje, jedna reprezentacja według zasad; Niejasny transfer: właściwa ocena, bez tie-breakera. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07B-43 | H-P5,H-P10,H-P13 | Remis 1,2,2,4, nie kolejność importu | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07B-44 | H-P5,H-P10,H-P13 | Jedna Activity różnie kwalifikowana w programach | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07B-22 | H-P5,H-P10,H-P13 | Spór o finalny wynik: kontrolowana rewizja, świadczenie osobno | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07B-22 | H-P5,H-P10,H-P13 | COMPETE: porównaj SC-07B-43, SC-07B-44 i EDGE-07B-22; sprawdź REQ-07B-64, REQ-07B-65, REQ-07B-66. Obserwacja: Remis 1,2,2,4, nie kolejność importu; Jedna Activity różnie kwalifikowana w programach; Spór o finalny wynik: kontrolowana rewizja, świadczenie osobno. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07B-45 | H-P6,H-P10,H-O6 | Wspólny wkład bez rywalizacji | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07B-46 | H-P6,H-P10,H-O6 | Korekta progu: właściwy postęp i komunikat | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07B-23 | H-P6,H-P10,H-O6 | Agregat jednoosobowy: ograniczenie bez zmiany arytmetyki | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07B-23 | H-P6,H-P10,H-O6 | COOPERATE: porównaj SC-07B-45, SC-07B-46 i EDGE-07B-23; sprawdź REQ-07B-67, REQ-07B-68, REQ-07B-69. Obserwacja: Wspólny wkład bez rywalizacji; Korekta progu: właściwy postęp i komunikat; Agregat jednoosobowy: ograniczenie bez zmiany arytmetyki. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07B-47 | H-P7,H-P3,H-P10 | Rzeczywisty GPS, unikalność wizyt w zakresie | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07B-48 | H-P7,H-P3,H-P10 | Wirtualna trasa: brak fizycznego EXPLORE | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07B-24 | H-P7,H-P3,H-P10 | Niejasny GPS przy granicy: bez nowych tolerancji | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07B-24 | H-P7,H-P3,H-P10 | EXPLORE: porównaj SC-07B-47, SC-07B-48 i EDGE-07B-24; sprawdź REQ-07B-70, REQ-07B-71, REQ-07B-72. Obserwacja: Rzeczywisty GPS, unikalność wizyt w zakresie; Wirtualna trasa: brak fizycznego EXPLORE; Niejasny GPS przy granicy: bez nowych tolerancji. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07B-49 | H-P8,H-P2,H-P3 | Dwa prywatne cele i effective_start | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07B-50 | H-P8,H-P2,H-P3 | L0 indoor, brak metryki nie zero | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07B-25 | H-P8,H-P2,H-P3 | REG: dwa przejazdy łącznie dają jeden dzień | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07B-25 | H-P8,H-P2,H-P3 | PROGRESS: porównaj SC-07B-49, SC-07B-50 i EDGE-07B-25; sprawdź REQ-07B-73, REQ-07B-74, REQ-07B-75. Obserwacja: Dwa prywatne cele i effective_start; L0 indoor, brak metryki nie zero; REG: dwa przejazdy łącznie dają jeden dzień. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07B-51 | H-P13,H-P14,H-O9,H-X1 | Zgłoszenie i nowy dowód bez automatycznej zmiany wyniku | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07B-52 | H-P13,H-P14,H-O9,H-X1 | Prawa osoby bez klubu/CONNECT, wniosek i wykonanie osobno | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07B-26 | H-P13,H-P14,H-O9,H-X1 | Stary link: aktualna kontrola bez wycieku | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07B-26 | H-P13,H-P14,H-O9,H-X1 | Pomoc i wyjaśnienia: porównaj SC-07B-51, SC-07B-52 i EDGE-07B-26; sprawdź REQ-07B-76, REQ-07B-77, REQ-07B-78. Obserwacja: Zgłoszenie i nowy dowód bez automatycznej zmiany wyniku; Prawa osoby bez klubu/CONNECT, wniosek i wykonanie osobno; Stary link: aktualna kontrola bez wycieku. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |

### 18.3. PRODUCT-07C
| Źródłowy ID | Rodzina H | Konkretna odmiana / plan obserwacji | Tryb dowodu |
| --- | --- | --- | --- |
| SC-07C-01 | H-O1,H-X1,H-X3 | Operator A, członek B: brak odziedziczonego prawa | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07C-02 | H-O1,H-X1,H-X3 | Zmiana cyklu: aktualna ocena zakresu | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07C-01 | H-O1,H-X1,H-X3 | Niejednoznaczny przedmiot: brak skutku i wycieku | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07C-01 | H-O1,H-X1,H-X3 | Kontekst organizacyjny: porównaj SC-07C-01, SC-07C-02 i EDGE-07C-01; sprawdź REQ-07C-01, REQ-07C-02, REQ-07C-03. Obserwacja: Operator A, członek B: brak odziedziczonego prawa; Zmiana cyklu: aktualna ocena zakresu; Niejednoznaczny przedmiot: brak skutku i wycieku. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07C-03 | H-O1,H-X1,H-X3 | Zwykły członek zna ID: nie uzyskuje prawa | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07C-04 | H-O1,H-X1,H-X3 | Utrata kompetencji w toku przygotowania: brak skutku | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07C-02 | H-O1,H-X1,H-X3 | Niepełne AUTH: nie domniemywać | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07C-02 | H-O1,H-X1,H-X3 | Dostępność czynności: porównaj SC-07C-03, SC-07C-04 i EDGE-07C-02; sprawdź REQ-07C-04, REQ-07C-05, REQ-07C-06. Obserwacja: Zwykły członek zna ID: nie uzyskuje prawa; Utrata kompetencji w toku przygotowania: brak skutku; Niepełne AUTH: nie domniemywać. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07C-05 | H-O4,H-O5,H-O7,H-O8,H-O9,H-X4,H-R2 | Porównanie wersji desktop w dopuszczonym zakresie | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07C-06 | H-O4,H-O5,H-O7,H-O8,H-O9,H-X4,H-R2 | Telefon podczas RIDE: brak wymuszonej reakcji | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07C-03 | H-O4,H-O5,H-O7,H-O8,H-O9,H-X4,H-R2 | Telefon bez niezbędnej informacji: brak obejścia, prawa osoby niezależne | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07C-03 | H-O4,H-O5,H-O7,H-O8,H-O9,H-X4,H-R2 | Urządzenia: porównaj SC-07C-05, SC-07C-06 i EDGE-07C-03; sprawdź REQ-07C-07, REQ-07C-08, REQ-07C-09. Obserwacja: Porównanie wersji desktop w dopuszczonym zakresie; Telefon podczas RIDE: brak wymuszonej reakcji; Telefon bez niezbędnej informacji: brak obejścia, prawa osoby niezależne. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07C-07 | H-P9,H-O2 | Zgłoszenie organizacji: aktywacja po decyzji | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07C-08 | H-P9,H-O2 | Oczekiwanie bez automatycznych kompetencji | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07C-04 | H-P9,H-O2 | Kompetencja w innej organizacji nie daje prawa aktywacji | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07C-04 | H-P9,H-O2 | Aktywacja organizacji: porównaj SC-07C-07, SC-07C-08 i EDGE-07C-04; sprawdź REQ-07C-10, REQ-07C-11, REQ-07C-12. Obserwacja: Zgłoszenie organizacji: aktywacja po decyzji; Oczekiwanie bez automatycznych kompetencji; Kompetencja w innej organizacji nie daje prawa aktywacji. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07C-09 | H-O1,H-O2,H-X3 | Właściwa zmiana przypisania i ślad | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07C-10 | H-O1,H-O2,H-X3 | Współorganizator poza zakresem: blokada | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07C-05 | H-O1,H-O2,H-X3 | Obowiązek bez potwierdzonego AUTH nie jest grantem | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07C-05 | H-O1,H-O2,H-X3 | Odpowiedzialność: porównaj SC-07C-09, SC-07C-10 i EDGE-07C-05; sprawdź REQ-07C-13, REQ-07C-14, REQ-07C-15. Obserwacja: Właściwa zmiana przypisania i ślad; Współorganizator poza zakresem: blokada; Obowiązek bez potwierdzonego AUTH nie jest grantem. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07C-11 | H-O2,H-O1,H-P13,H-X1 | Odejście jedynego organizatora: brak automatycznego następcy | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07C-12 | H-O2,H-O1,H-P13,H-X1 | Usunięcie konta nie zależy od następcy | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07C-06 | H-O2,H-O1,H-P13,H-X1 | Brak osoby do finalizacji: bez fałszywej gotowości | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07C-06 | H-O2,H-O1,H-P13,H-X1 | Utrata odpowiedzialności: porównaj SC-07C-11, SC-07C-12 i EDGE-07C-06; sprawdź REQ-07C-16, REQ-07C-17, REQ-07C-18. Obserwacja: Odejście jedynego organizatora: brak automatycznego następcy; Usunięcie konta nie zależy od następcy; Brak osoby do finalizacji: bez fałszywej gotowości. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07C-13 | H-O3,H-P9 | Wniosek członkowski: rzeczywisty stan | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07C-14 | H-O3,H-P9 | Odejście z A: B i konto niezależne | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07C-07 | H-O3,H-P9 | Publiczna organizacja nie oznacza akceptacji | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07C-07 | H-O3,H-P9 | Członkostwo: porównaj SC-07C-13, SC-07C-14 i EDGE-07C-07; sprawdź REQ-07C-19, REQ-07C-20, REQ-07C-21. Obserwacja: Wniosek członkowski: rzeczywisty stan; Odejście z A: B i konto niezależne; Publiczna organizacja nie oznacza akceptacji. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07C-15 | H-O3,H-P10 | Członek bez udziału: nie jest uczestnikiem | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07C-16 | H-O3,H-P10 | Indywidualny udział bez klubu zgodnie z zasadami | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07C-08 | H-O3,H-P10 | Odczyt regulaminu nie jest akceptacją | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07C-08 | H-O3,H-P10 | Uczestnictwo: porównaj SC-07C-15, SC-07C-16 i EDGE-07C-08; sprawdź REQ-07C-22, REQ-07C-23, REQ-07C-24. Obserwacja: Członek bez udziału: nie jest uczestnikiem; Indywidualny udział bez klubu zgodnie z zasadami; Odczyt regulaminu nie jest akceptacją. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07C-17 | H-O3,H-P10,H-O7 | Jazda przed transferem: historyczny wkład | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07C-18 | H-O3,H-P10,H-O7 | Niejasna chronologia: brak wyboru z domysłu | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07C-09 | H-O3,H-P10,H-O7 | Nakładające się przypisania: brak podwójnego osobodnia | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07C-09 | H-O3,H-P10,H-O7 | Kategorie, reprezentacja i transfery: porównaj SC-07C-17, SC-07C-18 i EDGE-07C-09; sprawdź REQ-07C-25, REQ-07C-26, REQ-07C-27. Obserwacja: Jazda przed transferem: historyczny wkład; Niejasna chronologia: brak wyboru z domysłu; Nakładające się przypisania: brak podwójnego osobodnia. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07C-19 | H-O4,H-O5,H-P8 | TPL współpracy bez wymuszenia rankingu | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07C-20 | H-O4,H-O5,H-P8 | TPL-06 nie jest klubowym obowiązkiem | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07C-10 | H-O4,H-O5,H-P8 | Brak TPL: bramka zakresu, nie kreator | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07C-10 | H-O4,H-O5,H-P8 | Tworzenie programu: porównaj SC-07C-19, SC-07C-20 i EDGE-07C-10; sprawdź REQ-07C-28, REQ-07C-29, REQ-07C-30. Obserwacja: TPL współpracy bez wymuszenia rankingu; TPL-06 nie jest klubowym obowiązkiem; Brak TPL: bramka zakresu, nie kreator. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07C-21 | H-O4,H-O5 | Robocza konfiguracja zgodna z katalogiem | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07C-22 | H-O4,H-O5 | AND/OR CORE niedopuszczone | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07C-11 | H-O4,H-O5 | Parametr istnieje, ale nie dla TPL: blokada | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07C-11 | H-O4,H-O5 | Konfiguracja programu: porównaj SC-07C-21, SC-07C-22 i EDGE-07C-11; sprawdź REQ-07C-31, REQ-07C-32, REQ-07C-33. Obserwacja: Robocza konfiguracja zgodna z katalogiem; AND/OR CORE niedopuszczone; Parametr istnieje, ale nie dla TPL: blokada. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07C-23 | H-O1,H-O4,H-O5 | Wiodący i współorganizatorzy: własne zakresy | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07C-24 | H-O1,H-O4,H-O5 | Próba zmiany poza przypisaniem: blokada | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07C-12 | H-O1,H-O4,H-O5 | Sprzeczne kopie: brak last-write-wins | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07C-12 | H-O1,H-O4,H-O5 | Współorganizacja: porównaj SC-07C-23, SC-07C-24 i EDGE-07C-12; sprawdź REQ-07C-34, REQ-07C-35, REQ-07C-36. Obserwacja: Wiodący i współorganizatorzy: własne zakresy; Próba zmiany poza przypisaniem: blokada; Sprzeczne kopie: brak last-write-wins. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07C-25 | H-O5,H-O4,H-X3 | Kompletna konfiguracja: rzeczywista skuteczna wersja | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07C-26 | H-O5,H-O4,H-X3 | Zmiana prawa/konfiguracji po kontroli: ponowna ocena | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07C-13 | H-O5,H-O4,H-X3 | Brak dowodu kombinacji/akceptacji: brak publikacji | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07C-13 | H-O5,H-O4,H-X3 | Kontrola publikacji: porównaj SC-07C-25, SC-07C-26 i EDGE-07C-13; sprawdź REQ-07C-37, REQ-07C-38, REQ-07C-39. Obserwacja: Kompletna konfiguracja: rzeczywista skuteczna wersja; Zmiana prawa/konfiguracji po kontroli: ponowna ocena; Brak dowodu kombinacji/akceptacji: brak publikacji. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07C-27 | H-O5,H-P10,H-P14 | Zmiana zasad i wymagana ponowna akceptacja | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07C-28 | H-O5,H-P10,H-P14 | Próba retroaktywnej podmiany reguły: odmowa | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07C-14 | H-O5,H-P10,H-P14 | Konflikt kopii: zachowaj skuteczne zasady | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07C-14 | H-O5,H-P10,H-P14 | Zmiany po publikacji: porównaj SC-07C-27, SC-07C-28 i EDGE-07C-14; sprawdź REQ-07C-40, REQ-07C-41, REQ-07C-42. Obserwacja: Zmiana zasad i wymagana ponowna akceptacja; Próba retroaktywnej podmiany reguły: odmowa; Konflikt kopii: zachowaj skuteczne zasady. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07C-29 | H-O6,H-P5,H-P6,H-P7,H-P8 | Jeden warunek współpracy i wiele kamieni | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07C-30 | H-O6,H-P5,H-P6,H-P7,H-P8 | Activity oficjalna i prywatna: brak dostępu do PROGRESS | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07C-15 | H-O6,H-P5,H-P6,H-P7,H-P8 | Brak widoczności nie jest zerem ani podstawą wnioskowania | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07C-15 | H-O6,H-P5,H-P6,H-P7,H-P8 | Monitoring: porównaj SC-07C-29, SC-07C-30 i EDGE-07C-15; sprawdź REQ-07C-43, REQ-07C-44, REQ-07C-45. Obserwacja: Jeden warunek współpracy i wiele kamieni; Activity oficjalna i prywatna: brak dostępu do PROGRESS; Brak widoczności nie jest zerem ani podstawą wnioskowania. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07C-31 | H-O6,H-X5 | Partner widzi wyłącznie dopuszczony wynik | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07C-32 | H-O6,H-X5 | Różnica agregatów zdradza wkład: ograniczenie | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07C-16 | H-O6,H-X5 | Jednoosobowy agregat nie jest anonimowy z definicji | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07C-16 | H-O6,H-X5 | Informacje operacyjne i partnerskie: porównaj SC-07C-31, SC-07C-32 i EDGE-07C-16; sprawdź REQ-07C-46, REQ-07C-47, REQ-07C-48. Obserwacja: Partner widzi wyłącznie dopuszczony wynik; Różnica agregatów zdradza wkład: ograniczenie; Jednoosobowy agregat nie jest anonimowy z definicji. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07C-33 | H-O7,H-P3,H-O9 | Indoor bez HR: L0 osobno od L1/L2, bez winy | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07C-34 | H-O7,H-P3,H-O9 | Import przyjęty, kwalifikacja oczekuje | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07C-17 | H-O7,H-P3,H-O9 | Dostępny HR nie jest samodzielnym dowodem | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07C-17 | H-O7,H-P3,H-O9 | Kwalifikacja: porównaj SC-07C-33, SC-07C-34 i EDGE-07C-17; sprawdź REQ-07C-49, REQ-07C-50, REQ-07C-51. Obserwacja: Indoor bez HR: L0 osobno od L1/L2, bez winy; Import przyjęty, kwalifikacja oczekuje; Dostępny HR nie jest samodzielnym dowodem. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07C-35 | H-O7,H-O9,H-X5 | Niepewny dowód wizyty: brak zaliczenia i publikacji trasy | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07C-36 | H-O7,H-O9,H-X5 | Operator bez prawa do surowego HR: minimalny zakres | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07C-18 | H-O7,H-O9,H-X5 | Załącznik zdradza zgłaszającego: ograniczenie ujawnienia | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07C-18 | H-O7,H-O9,H-X5 | Dowody sportowe: porównaj SC-07C-35, SC-07C-36 i EDGE-07C-18; sprawdź REQ-07C-52, REQ-07C-53, REQ-07C-54. Obserwacja: Niepewny dowód wizyty: brak zaliczenia i publikacji trasy; Operator bez prawa do surowego HR: minimalny zakres; Załącznik zdradza zgłaszającego: ograniczenie ujawnienia. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07C-37 | H-O7,H-O8,H-O9,H-X3 | Lokalna odmowa w A nie zmienia B i historii | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07C-38 | H-O7,H-O8,H-O9,H-X3 | Potwierdzony globalny problem: ocena per kontekst | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07C-19 | H-O7,H-O8,H-O9,H-X3 | Różne kompetencje per cykl: brak globalnego przycisku | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07C-19 | H-O7,H-O8,H-O9,H-X3 | Zakres skutków: porównaj SC-07C-37, SC-07C-38 i EDGE-07C-19; sprawdź REQ-07C-55, REQ-07C-56, REQ-07C-57. Obserwacja: Lokalna odmowa w A nie zmienia B i historii; Potwierdzony globalny problem: ocena per kontekst; Różne kompetencje per cykl: brak globalnego przycisku. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07C-39 | H-O8,H-O6 | Przyjęte w terminie, jeszcze nieprzetworzone: brak gotowości | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07C-40 | H-O8,H-O6 | Spór A, niezależny B: osobna ocena | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07C-20 | H-O8,H-O6 | Termin odwołania trwa: brak gotowości | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07C-20 | H-O8,H-O6 | Przygotowanie rozliczenia: porównaj SC-07C-39, SC-07C-40 i EDGE-07C-20; sprawdź REQ-07C-58, REQ-07C-59, REQ-07C-60. Obserwacja: Przyjęte w terminie, jeszcze nieprzetworzone: brak gotowości; Spór A, niezależny B: osobna ocena; Termin odwołania trwa: brak gotowości. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07C-41 | H-O8,H-X3 | Osiem warunków spełnione: właściwa wersja finalna | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07C-42 | H-O8,H-X3 | Nierozstrzygnięty spór blokuje dotknięty cykl | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07C-21 | H-O8,H-X3 | Automatyzacja po utracie gotowości nie upoważnia do finalizacji | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07C-21 | H-O8,H-X3 | Finalizacja: porównaj SC-07C-41, SC-07C-42 i EDGE-07C-21; sprawdź REQ-07C-61, REQ-07C-62, REQ-07C-63. Obserwacja: Osiem warunków spełnione: właściwa wersja finalna; Nierozstrzygnięty spór blokuje dotknięty cykl; Automatyzacja po utracie gotowości nie upoważnia do finalizacji. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07C-43 | H-O8,H-O9,H-P3,H-P8 | Istotny błąd FINALIZED: kontrolowana rewizja | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07C-44 | H-O8,H-O9,H-P3,H-P8 | Niezadowolenie z wyniku nie jest podstawą | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07C-22 | H-O8,H-O9,H-P3,H-P8 | Utrata podstawy danych po FINALIZED: ocena prawa i 04E | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07C-22 | H-O8,H-O9,H-P3,H-P8 | Korekta wyniku: porównaj SC-07C-43, SC-07C-44 i EDGE-07C-22; sprawdź REQ-07C-64, REQ-07C-65, REQ-07C-66. Obserwacja: Istotny błąd FINALIZED: kontrolowana rewizja; Niezadowolenie z wyniku nie jest podstawą; Utrata podstawy danych po FINALIZED: ocena prawa i 04E. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07C-45 | H-O8,H-O10,H-X3 | A wykonane, B niepotwierdzone: ponów tylko B | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07C-46 | H-O8,H-O10,H-X3 | Utrata prawa przed ponowieniem: brak skutku | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07C-23 | H-O8,H-O10,H-X3 | Inna organizacja: brak zbiorczego grantu | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07C-23 | H-O8,H-O10,H-X3 | Operacje zbiorcze: porównaj SC-07C-45, SC-07C-46 i EDGE-07C-23; sprawdź REQ-07C-67, REQ-07C-68, REQ-07C-69. Obserwacja: A wykonane, B niepotwierdzone: ponów tylko B; Utrata prawa przed ponowieniem: brak skutku; Inna organizacja: brak zbiorczego grantu. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07C-47 | H-O9,H-P13 | Sprawa EXPLORE i konto: różne drogi | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07C-48 | H-O9,H-P13 | Wiele zgłoszeń: nie mnożyć sankcji | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07C-24 | H-O9,H-P13 | Niepełne AUTH: brak rozstrzygnięcia z domysłu | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07C-24 | H-O9,H-P13 | Zgłoszenia: porównaj SC-07C-47, SC-07C-48 i EDGE-07C-24; sprawdź REQ-07C-70, REQ-07C-71, REQ-07C-72. Obserwacja: Sprawa EXPLORE i konto: różne drogi; Wiele zgłoszeń: nie mnożyć sankcji; Niepełne AUTH: brak rozstrzygnięcia z domysłu. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07C-49 | H-O9,H-O7,H-P13 | Konflikt interesów: przekazanie minimalnego materiału | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07C-50 | H-O9,H-O7,H-P13 | Odwołanie nie zmienia automatycznie wyniku | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07C-25 | H-O9,H-O7,H-P13 | Brak niezależnego rozpatrującego: nierozstrzygnięcie | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07C-25 | H-O9,H-O7,H-P13 | Konflikt interesów i odwołania: porównaj SC-07C-49, SC-07C-50 i EDGE-07C-25; sprawdź REQ-07C-73, REQ-07C-74, REQ-07C-75. Obserwacja: Konflikt interesów: przekazanie minimalnego materiału; Odwołanie nie zmienia automatycznie wyniku; Brak niezależnego rozpatrującego: nierozstrzygnięcie. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07C-51 | H-O10,H-P2,H-P13 | Awaria CONNECT nie blokuje CORE | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07C-52 | H-O10,H-P2,H-P13 | Kopia sprzed cofnięcia praw: nie przywraca dostępu | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07C-26 | H-O10,H-P2,H-P13 | Naprawa jednego zakresu nie potwierdza innych | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07C-26 | H-O10,H-P2,H-P13 | Incydenty i przywracanie: porównaj SC-07C-51, SC-07C-52 i EDGE-07C-26; sprawdź REQ-07C-76, REQ-07C-77, REQ-07C-78. Obserwacja: Awaria CONNECT nie blokuje CORE; Kopia sprzed cofnięcia praw: nie przywraca dostępu; Naprawa jednego zakresu nie potwierdza innych. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07C-53 | H-P12,H-O1,H-O7,H-O10,H-X5 | Cofnięcie zgody w toku operacji: zatrzymaj użycie | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07C-54 | H-P12,H-O1,H-O7,H-O10,H-X5 | Dawny dostęp operatora nie daje aktualnego prawa | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07C-27 | H-P12,H-O1,H-O7,H-O10,H-X5 | Wygasła podstawa po finalizacji: ocena prawa, bez samodzielnej korekty | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07C-27 | H-P12,H-O1,H-O7,H-O10,H-X5 | Aktualne prawa do danych: porównaj SC-07C-53, SC-07C-54 i EDGE-07C-27; sprawdź REQ-07C-79, REQ-07C-80, REQ-07C-81. Obserwacja: Cofnięcie zgody w toku operacji: zatrzymaj użycie; Dawny dostęp operatora nie daje aktualnego prawa; Wygasła podstawa po finalizacji: ocena prawa, bez samodzielnej korekty. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07C-55 | H-P13,H-O10,H-O9 | Były członek żąda własnych danych | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07C-56 | H-P13,H-O10,H-O9 | Usunięcie podczas sporu: brak automatycznej blokady/retencji | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07C-28 | H-P13,H-O10,H-O9 | Brak podstawy retencji: TO VALIDATE | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07C-28 | H-P13,H-O10,H-O9 | Prawa osoby: porównaj SC-07C-55, SC-07C-56 i EDGE-07C-28; sprawdź REQ-07C-82, REQ-07C-83, REQ-07C-84. Obserwacja: Były członek żąda własnych danych; Usunięcie podczas sporu: brak automatycznej blokady/retencji; Brak podstawy retencji: TO VALIDATE. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07C-57 | H-P14,H-R2,H-O5,H-O9 | Zmiana wersji: informacja nie jest akceptacją | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07C-58 | H-P14,H-R2,H-O5,H-O9 | Niepilna klasyfikacja podczas RIDE odroczona | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07C-29 | H-P14,H-R2,H-O5,H-O9 | Zmiana praw po przygotowaniu komunikatu: bez podglądu | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07C-29 | H-P14,H-R2,H-O5,H-O9 | Komunikacja: porównaj SC-07C-57, SC-07C-58 i EDGE-07C-29; sprawdź REQ-07C-85, REQ-07C-86, REQ-07C-87. Obserwacja: Zmiana wersji: informacja nie jest akceptacją; Niepilna klasyfikacja podczas RIDE odroczona; Zmiana praw po przygotowaniu komunikatu: bez podglądu. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07C-59 | H-O10,H-O8,H-O9,H-X3 | Publikacja: ślad podstawy, wersji i skutku | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07C-60 | H-O10,H-O8,H-O9,H-X3 | Częściowe niepowodzenie: rozdziel skutki | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07C-30 | H-O10,H-O8,H-O9,H-X3 | Surowy GPS bez celu nie trafia do śladu | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07C-30 | H-O10,H-O8,H-O9,H-X3 | Ślad operacji: porównaj SC-07C-59, SC-07C-60 i EDGE-07C-30; sprawdź REQ-07C-88, REQ-07C-89, REQ-07C-90. Obserwacja: Publikacja: ślad podstawy, wersji i skutku; Częściowe niepowodzenie: rozdziel skutki; Surowy GPS bez celu nie trafia do śladu. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |

### 18.4. PRODUCT-07D
| Źródłowy ID | Rodzina H | Konkretna odmiana / plan obserwacji | Tryb dowodu |
| --- | --- | --- | --- |
| SC-07D-01 | H-X1,H-P1,H-R1,H-O1 | Niezależny kolarz dociera do własnego zadania | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07D-02 | H-X1,H-P1,H-R1,H-O1 | Operator otwiera program we właściwym kontekście | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07D-01 | H-X1,H-P1,H-R1,H-O1 | Wybór kontekstu nie daje roli | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07D-01 | H-X1,H-P1,H-R1,H-O1 | Organizacja nawigacji: porównaj SC-07D-01, SC-07D-02 i EDGE-07D-01; sprawdź REQ-07D-01, REQ-07D-02, REQ-07D-03. Obserwacja: Niezależny kolarz dociera do własnego zadania; Operator otwiera program we właściwym kontekście; Wybór kontekstu nie daje roli. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07D-03 | H-X1,H-X2,H-X3 | Historia do jednej Activity z jej źródłem i stanem | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07D-04 | H-X1,H-X2,H-X3 | Program do właściwego cyklu: warunki przed decyzją | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07D-02 | H-X1,H-X2,H-X3 | Wydarzenie bez wyniku nie ma sztucznego cyklu | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07D-02 | H-X1,H-X2,H-X3 | Hierarchia informacji: porównaj SC-07D-03, SC-07D-04 i EDGE-07D-02; sprawdź REQ-07D-04, REQ-07D-05, REQ-07D-06. Obserwacja: Historia do jednej Activity z jej źródłem i stanem; Program do właściwego cyklu: warunki przed decyzją; Wydarzenie bez wyniku nie ma sztucznego cyklu. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07D-05 | H-P1,H-P4 | Nowe konto: neutralny start i wybór zadań | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07D-06 | H-P1,H-P4 | Prywatny cel nie ukrywa innych filarów | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07D-03 | H-P1,H-P4 | Wznowienie przy zapisie wraca do istniejącej rejestracji | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07D-03 | H-P1,H-P4 | Miejsce startowe: porównaj SC-07D-05, SC-07D-06 i EDGE-07D-03; sprawdź REQ-07D-07, REQ-07D-08, REQ-07D-09. Obserwacja: Nowe konto: neutralny start i wybór zadań; Prywatny cel nie ukrywa innych filarów; Wznowienie przy zapisie wraca do istniejącej rejestracji. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07D-07 | H-P1,H-P2,H-P4,H-P9,H-P11,H-P13,H-P14 | Historia i prywatność bez klubu | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07D-08 | H-P1,H-P2,H-P4,H-P9,H-P11,H-P13,H-P14 | Program, własny udział i bezpieczny powrót | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07D-04 | H-P1,H-P2,H-P4,H-P9,H-P11,H-P13,H-P14 | Brak CONNECT nie usuwa CORE ani pomocy | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07D-04 | H-P1,H-P2,H-P4,H-P9,H-P11,H-P13,H-P14 | Nawigacja PERSONAL: porównaj SC-07D-07, SC-07D-08 i EDGE-07D-04; sprawdź REQ-07D-10, REQ-07D-11, REQ-07D-12. Obserwacja: Historia i prywatność bez klubu; Program, własny udział i bezpieczny powrót; Brak CONNECT nie usuwa CORE ani pomocy. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07D-09 | H-X1,H-R2,H-O1 | Szczegóły Activity do historii w tym samym kontekście | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07D-10 | H-X1,H-R2,H-O1 | Dowód do właściwej sprawy po kontroli praw | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07D-05 | H-X1,H-R2,H-O1 | Historia nawigacji nie przywraca utraconego dostępu | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07D-05 | H-X1,H-R2,H-O1 | Powrót w aplikacji: porównaj SC-07D-09, SC-07D-10 i EDGE-07D-05; sprawdź REQ-07D-13, REQ-07D-14, REQ-07D-15. Obserwacja: Szczegóły Activity do historii w tym samym kontekście; Dowód do właściwej sprawy po kontroli praw; Historia nawigacji nie przywraca utraconego dostępu. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07D-11 | H-R1,H-R2,H-P1 | Bezpośredni start outdoor bez klubu | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07D-12 | H-R1,H-R2,H-P1 | Indoor: dostępność HR i wymagania | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07D-06 | H-R1,H-R2,H-P1 | Ponowne wejście bez drugiego zapisu | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07D-06 | H-R1,H-R2,H-P1 | Wejście RIDE: porównaj SC-07D-11, SC-07D-12 i EDGE-07D-06; sprawdź REQ-07D-16, REQ-07D-17, REQ-07D-18. Obserwacja: Bezpośredni start outdoor bez klubu; Indoor: dostępność HR i wymagania; Ponowne wejście bez drugiego zapisu. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07D-13 | H-R2,H-X2 | Outdoor: pomiar bez nawigacji po filarach | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07D-14 | H-R2,H-X2 | Pauza: wiadomość o klasyfikacji odroczona | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07D-07 | H-R2,H-X2 | Niezaimportowana sesja zewnętrzna nie jest własnym zapisem | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07D-07 | H-R2,H-X2 | Nawigacja podczas rejestracji: porównaj SC-07D-13, SC-07D-14 i EDGE-07D-07; sprawdź REQ-07D-19, REQ-07D-20, REQ-07D-21. Obserwacja: Outdoor: pomiar bez nawigacji po filarach; Pauza: wiadomość o klasyfikacji odroczona; Niezaimportowana sesja zewnętrzna nie jest własnym zapisem. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07D-15 | H-R2,H-R3,H-P14 | Utrata GPS: brak i minimalna reakcja | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07D-16 | H-R2,H-R3,H-P14 | Brak HR: fakt bez oskarżenia, szczegóły później | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07D-08 | H-R2,H-R3,H-P14 | Odroczony komunikat nieaktualny: brak automatycznej akcji | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07D-08 | H-R2,H-R3,H-P14 | Problemy rejestracji: porównaj SC-07D-15, SC-07D-16 i EDGE-07D-08; sprawdź REQ-07D-22, REQ-07D-23, REQ-07D-24. Obserwacja: Utrata GPS: brak i minimalna reakcja; Brak HR: fakt bez oskarżenia, szczegóły później; Odroczony komunikat nieaktualny: brak automatycznej akcji. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07D-17 | H-R3,H-P3 | Koniec offline: lokalne dane i niepotwierdzona synchronizacja | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07D-18 | H-R3,H-P3 | Po przetworzeniu odrębne kwalifikacje | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07D-09 | H-R3,H-P3 | Niepotwierdzony koniec: bez dekoracyjnego sukcesu | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07D-09 | H-R3,H-P3 | Zakończenie rejestracji: porównaj SC-07D-17, SC-07D-18 i EDGE-07D-09; sprawdź REQ-07D-25, REQ-07D-26, REQ-07D-27. Obserwacja: Koniec offline: lokalne dane i niepotwierdzona synchronizacja; Po przetworzeniu odrębne kwalifikacje; Niepotwierdzony koniec: bez dekoracyjnego sukcesu. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07D-19 | H-R2,H-R3,H-X1 | Wznowienie aplikacji do tej samej rejestracji | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07D-20 | H-R2,H-R3,H-X1 | Zakłócenie: faktyczny stan i odzyskanie | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07D-10 | H-R2,H-R3,H-X1 | Nieznany stan: brak drugiego startu | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07D-10 | H-R2,H-R3,H-X1 | Powrót do aktywności: porównaj SC-07D-19, SC-07D-20 i EDGE-07D-10; sprawdź REQ-07D-28, REQ-07D-29, REQ-07D-30. Obserwacja: Wznowienie aplikacji do tej samej rejestracji; Zakłócenie: faktyczny stan i odzyskanie; Nieznany stan: brak drugiego startu. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07D-21 | H-P4,H-P5,H-P6,H-P7,H-P8 | COOPERATE bez COMPETE | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07D-22 | H-P4,H-P5,H-P6,H-P7,H-P8 | EXPLORE i PROGRESS we wspólnym obszarze | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07D-11 | H-P4,H-P5,H-P6,H-P7,H-P8 | Brak programów w jednym filarze nie usuwa pozostałych | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07D-11 | H-P4,H-P5,H-P6,H-P7,H-P8 | Dostęp do filarów: porównaj SC-07D-21, SC-07D-22 i EDGE-07D-11; sprawdź REQ-07D-31, REQ-07D-32, REQ-07D-33. Obserwacja: COOPERATE bez COMPETE; EXPLORE i PROGRESS we wspólnym obszarze; Brak programów w jednym filarze nie usuwa pozostałych. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07D-23 | H-P1,H-P4,H-X1 | Wybór eksploracji bez ukrywania pozostałych | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07D-24 | H-P1,H-P4,H-X1 | Zmiana motywacji nie zmienia wyniku historycznego | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07D-12 | H-P1,H-P4,H-X1 | Brak motywacji: neutralne wejście | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07D-12 | H-P1,H-P4,H-X1 | Prezentacja motywacji: porównaj SC-07D-23, SC-07D-24 i EDGE-07D-12; sprawdź REQ-07D-34, REQ-07D-35, REQ-07D-36. Obserwacja: Wybór eksploracji bez ukrywania pozostałych; Zmiana motywacji nie zmienia wyniku historycznego; Brak motywacji: neutralne wejście. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07D-25 | H-P2,H-P3,H-P5,H-P6,H-P7,H-P8 | Jedna Activity z rywalizacji i współpracy | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07D-26 | H-P2,H-P3,H-P5,H-P6,H-P7,H-P8 | Z PROGRESS do własnych metryk | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07D-13 | H-P2,H-P3,H-P5,H-P6,H-P7,H-P8 | Publiczny link do wyniku nie ujawnia prywatnej Activity | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07D-13 | H-P2,H-P3,H-P5,H-P6,H-P7,H-P8 | Historia: porównaj SC-07D-25, SC-07D-26 i EDGE-07D-13; sprawdź REQ-07D-37, REQ-07D-38, REQ-07D-39. Obserwacja: Jedna Activity z rywalizacji i współpracy; Z PROGRESS do własnych metryk; Publiczny link do wyniku nie ujawnia prywatnej Activity. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07D-27 | H-P2,H-P12 | Import: przyjęcie, przetworzenie, deduplikacja | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07D-28 | H-P2,H-P12 | Jawny wpis ręczny L0 | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07D-14 | H-P2,H-P12 | Ponowny import: brak nowej Activity/wkładu | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07D-14 | H-P2,H-P12 | Dodawanie aktywności: porównaj SC-07D-27, SC-07D-28 i EDGE-07D-14; sprawdź REQ-07D-40, REQ-07D-41, REQ-07D-42. Obserwacja: Import: przyjęcie, przetworzenie, deduplikacja; Jawny wpis ręczny L0; Ponowny import: brak nowej Activity/wkładu. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07D-29 | H-P3,H-P10,H-O7,H-X1 | Jedna Activity: dwa różne wyniki programów | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07D-30 | H-P3,H-P10,H-O7,H-X1 | Z wyniku do własnej jazdy i pomocy | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07D-15 | H-P3,H-P10,H-O7,H-X1 | Niekwalifikacja nie jest sankcją ani globalną odmową | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07D-15 | H-P3,H-P10,H-O7,H-X1 | Wyniki kwalifikacji: porównaj SC-07D-29, SC-07D-30 i EDGE-07D-15; sprawdź REQ-07D-43, REQ-07D-44, REQ-07D-45. Obserwacja: Jedna Activity: dwa różne wyniki programów; Z wyniku do własnej jazdy i pomocy; Niekwalifikacja nie jest sankcją ani globalną odmową. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07D-31 | H-P8,H-P2,H-P3,H-X5 | Prywatny cel bez organizacji | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07D-32 | H-P8,H-P2,H-P3,H-X5 | Operator nie uzyskuje wglądu w cel | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07D-16 | H-P8,H-P2,H-P3,H-X5 | Odejście z klubu: prywatny postęp niezależny | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07D-16 | H-P8,H-P2,H-P3,H-X5 | Prywatny PROGRESS: porównaj SC-07D-31, SC-07D-32 i EDGE-07D-16; sprawdź REQ-07D-46, REQ-07D-47, REQ-07D-48. Obserwacja: Prywatny cel bez organizacji; Operator nie uzyskuje wglądu w cel; Odejście z klubu: prywatny postęp niezależny. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07D-33 | H-P9,H-X1 | Dwie organizacje i osobne członkostwa | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07D-34 | H-P9,H-X1 | Organizacja do programu bez nadania kompetencji | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07D-17 | H-P9,H-X1 | Odejście: własna historia i prawa dostępne | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07D-17 | H-P9,H-X1 | Organizacje: porównaj SC-07D-33, SC-07D-34 i EDGE-07D-17; sprawdź REQ-07D-49, REQ-07D-50, REQ-07D-51. Obserwacja: Dwie organizacje i osobne członkostwa; Organizacja do programu bez nadania kompetencji; Odejście: własna historia i prawa dostępne. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07D-35 | H-P10,H-P4,H-P9 | COMPETE i organizacja prowadzą do właściwego programu | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07D-36 | H-P10,H-P4,H-P9 | Monitoring tego samego programu w innym zakresie | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07D-18 | H-P10,H-P4,H-P9 | Niedostępny program: link nie ujawnia danych | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07D-18 | H-P10,H-P4,H-P9 | Programy sportowe: porównaj SC-07D-35, SC-07D-36 i EDGE-07D-18; sprawdź REQ-07D-52, REQ-07D-53, REQ-07D-54. Obserwacja: COMPETE i organizacja prowadzą do właściwego programu; Monitoring tego samego programu w innym zakresie; Niedostępny program: link nie ujawnia danych. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07D-37 | H-P9,H-P10,H-O3 | Dołączenie do klubu nie tworzy udziału | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07D-38 | H-P9,H-P10,H-O3 | Operator rozróżnia politykę i uczestnictwo | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07D-19 | H-P9,H-P10,H-O3 | Odmowa udziału nie usuwa członkostwa ani innych udziałów | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07D-19 | H-P9,H-P10,H-O3 | Członkostwo i uczestnictwo: porównaj SC-07D-37, SC-07D-38 i EDGE-07D-19; sprawdź REQ-07D-55, REQ-07D-56, REQ-07D-57. Obserwacja: Dołączenie do klubu nie tworzy udziału; Operator rozróżnia politykę i uczestnictwo; Odmowa udziału nie usuwa członkostwa ani innych udziałów. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07D-39 | H-P10,H-O3 | Zmiana klubu: historyczny wynik w dawnym kontekście | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07D-40 | H-P10,H-O3 | Rozliczenie: CAT i okres | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07D-20 | H-P10,H-O3 | Niejasna kolejność transferu: właściwa ocena | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07D-20 | H-P10,H-O3 | Kategorie i reprezentacja: porównaj SC-07D-39, SC-07D-40 i EDGE-07D-20; sprawdź REQ-07D-58, REQ-07D-59, REQ-07D-60. Obserwacja: Zmiana klubu: historyczny wynik w dawnym kontekście; Rozliczenie: CAT i okres; Niejasna kolejność transferu: właściwa ocena. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07D-41 | H-O1,H-O2,H-P9,H-X1 | Zgłoszenie organizacji bez samozatwierdzenia | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07D-42 | H-O1,H-O2,H-P9,H-X1 | Operator widzi właściwy zakres programu | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07D-21 | H-O1,H-O2,H-P9,H-X1 | Partner z wynikiem nie zyskuje roli | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07D-21 | H-O1,H-O2,H-P9,H-X1 | Wejście OPERATIONS: porównaj SC-07D-41, SC-07D-42 i EDGE-07D-21; sprawdź REQ-07D-61, REQ-07D-62, REQ-07D-63. Obserwacja: Zgłoszenie organizacji bez samozatwierdzenia; Operator widzi właściwy zakres programu; Partner z wynikiem nie zyskuje roli. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07D-43 | H-O1,H-X1,H-X3 | Zmiana A→B: tylko dopuszczone dane B | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07D-44 | H-O1,H-X1,H-X3 | Zmiana kontekstu w roboczej konfiguracji nie publikuje | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07D-22 | H-O1,H-X1,H-X3 | Utrata prawa B: bezpieczny powrót, brak ujawnienia | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07D-22 | H-O1,H-X1,H-X3 | Zmiana organizacji: porównaj SC-07D-43, SC-07D-44 i EDGE-07D-22; sprawdź REQ-07D-64, REQ-07D-65, REQ-07D-66. Obserwacja: Zmiana A→B: tylko dopuszczone dane B; Zmiana kontekstu w roboczej konfiguracji nie publikuje; Utrata prawa B: bezpieczny powrót, brak ujawnienia. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07D-45 | H-O1,H-O2,H-O4,H-O7,H-O8,H-O9,H-O10 | Konfiguracja i publikacja odnajdywalne w programach | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07D-46 | H-O1,H-O2,H-O4,H-O7,H-O8,H-O9,H-O10 | Sprawa: właściwy routing bez sztucznego cyklu | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07D-23 | H-O1,H-O2,H-O4,H-O7,H-O8,H-O9,H-O10 | Wydarzenie bez wyniku: brak obowiązkowej finalizacji | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07D-23 | H-O1,H-O2,H-O4,H-O7,H-O8,H-O9,H-O10 | Struktura OPERATIONS: porównaj SC-07D-45, SC-07D-46 i EDGE-07D-23; sprawdź REQ-07D-67, REQ-07D-68, REQ-07D-69. Obserwacja: Konfiguracja i publikacja odnajdywalne w programach; Sprawa: właściwy routing bez sztucznego cyklu; Wydarzenie bez wyniku: brak obowiązkowej finalizacji. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07D-47 | H-X1,H-O1,H-P13 | Utrata roli podczas rozliczenia: bez finalizacji | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07D-48 | H-X1,H-O1,H-P13 | Były operator: własna historia i pomoc | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07D-24 | H-X1,H-O1,H-P13 | Brak następcy: nierozstrzygnięcie lub właściwa droga | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07D-24 | H-X1,H-O1,H-P13 | Utrata kompetencji: porównaj SC-07D-47, SC-07D-48 i EDGE-07D-24; sprawdź REQ-07D-70, REQ-07D-71, REQ-07D-72. Obserwacja: Utrata roli podczas rozliczenia: bez finalizacji; Były operator: własna historia i pomoc; Brak następcy: nierozstrzygnięcie lub właściwa droga. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07D-49 | H-X3,H-O4,H-O5,H-O7,H-O8,H-O9,H-O10 | Publikacja: TPL/PAR i kontrola wersji | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07D-50 | H-X3,H-O4,H-O5,H-O7,H-O8,H-O9,H-O10 | Częściowe rozliczenie: zakres i ponowienie | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07D-25 | H-X3,H-O4,H-O5,H-O7,H-O8,H-O9,H-O10 | Zmiana praw lub wersji przed skutkiem: blokada | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07D-25 | H-X3,H-O4,H-O5,H-O7,H-O8,H-O9,H-O10 | Złożone czynności operacyjne: porównaj SC-07D-49, SC-07D-50 i EDGE-07D-25; sprawdź REQ-07D-73, REQ-07D-74, REQ-07D-75. Obserwacja: Publikacja: TPL/PAR i kontrola wersji; Częściowe rozliczenie: zakres i ponowienie; Zmiana praw lub wersji przed skutkiem: blokada. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07D-51 | H-P13,H-O10,H-X1 | Prawa osoby po odejściu z klubu | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07D-52 | H-P13,H-O10,H-X1 | Zweryfikowana droga bez aktywnego konta | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07D-26 | H-P13,H-O10,H-X1 | Spór/usunięcie nie nadaje dostępu do materiału | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07D-26 | H-P13,H-O10,H-X1 | Pomoc i prawa osoby: porównaj SC-07D-51, SC-07D-52 i EDGE-07D-26; sprawdź REQ-07D-76, REQ-07D-77, REQ-07D-78. Obserwacja: Prawa osoby po odejściu z klubu; Zweryfikowana droga bez aktywnego konta; Spór/usunięcie nie nadaje dostępu do materiału. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07D-53 | H-P14,H-R2,H-X1 | Komunikat o wyniku: właściwa wersja i aktualne prawa | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07D-54 | H-P14,H-R2,H-X1 | Organizacyjna wiadomość nie zasłania RIDE | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07D-27 | H-P14,H-R2,H-X1 | Komunikat do niedostępnego programu bez wycieku | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07D-27 | H-P14,H-R2,H-X1 | Komunikaty: porównaj SC-07D-53, SC-07D-54 i EDGE-07D-27; sprawdź REQ-07D-79, REQ-07D-80, REQ-07D-81. Obserwacja: Komunikat o wyniku: właściwa wersja i aktualne prawa; Organizacyjna wiadomość nie zasłania RIDE; Komunikat do niedostępnego programu bez wycieku. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07D-55 | H-X1,H-P14,H-O1 | Aktualny link do własnej Activity | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07D-56 | H-X1,H-P14,H-O1 | Operator przechodzi do sprawy po kontroli zakresu | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07D-28 | H-X1,H-P14,H-O1 | Stary link po utracie członkostwa nie przywraca danych | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07D-28 | H-X1,H-P14,H-O1 | Odnośniki: porównaj SC-07D-55, SC-07D-56 i EDGE-07D-28; sprawdź REQ-07D-82, REQ-07D-83, REQ-07D-84. Obserwacja: Aktualny link do własnej Activity; Operator przechodzi do sprawy po kontroli zakresu; Stary link po utracie członkostwa nie przywraca danych. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07D-57 | H-X1,H-X2,H-X5 | Brak HR nie zero, brak wyniku nie odmowa | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07D-58 | H-X1,H-X2,H-X5 | Operator bez prawa do dowodu: bezpieczna droga | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07D-29 | H-X1,H-X2,H-X5 | Chroniona liczność nie jest wyświetlana | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07D-29 | H-X1,H-X2,H-X5 | Informacje niedostępne: porównaj SC-07D-57, SC-07D-58 i EDGE-07D-29; sprawdź REQ-07D-85, REQ-07D-86, REQ-07D-87. Obserwacja: Brak HR nie zero, brak wyniku nie odmowa; Operator bez prawa do dowodu: bezpieczna droga; Chroniona liczność nie jest wyświetlana. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |
| SC-07D-59 | H-X4,H-R2,H-O1 | Telefon: własne dane i prawa osoby | Stan i przejście; obserwacja właściwego rezultatu |
| SC-07D-60 | H-X4,H-R2,H-O1 | Desktop: złożone porównanie wersji o tej samej semantyce | Odrębny stan/przebieg; obserwacja właściwego rezultatu |
| EDGE-07D-30 | H-X4,H-R2,H-O1 | Telefon bez złożonej operacji: brak obejścia, prawa osoby niezależne | Próba negatywna; blokada/bezpieczny wynik i brak nieuprawnionego skutku |
| AC-07D-30 | H-X4,H-R2,H-O1 | Spójność między urządzeniami: porównaj SC-07D-59, SC-07D-60 i EDGE-07D-30; sprawdź REQ-07D-88, REQ-07D-89, REQ-07D-90. Obserwacja: Telefon: własne dane i prawa osoby; Desktop: złożone porównanie wersji o tej samej semantyce; Telefon bez złożonej operacji: brak obejścia, prawa osoby niezależne. | Inspekcja projektu + trzy przypadki w 07F; dowód faktycznego skutku zgodnie z AC źródłowym, jeśli wymagany |

## 19. Bramka robocza E2 — kontrola kompletności

| Obszar | Wynik | Znaczenie |
| --- | ---: | --- |
| DS-07E | 32/32 | Decyzje zatwierdzone E1, alokacja v0.1 |
| NAV, TASK, FLOW | 39/39; 40/40; 40/40 | Zachowana inwentaryzacja i drogi; NAV ≠ ekran |
| PER, CTX, IF | 17/17; 12/12; 9/9 | Zachowana alokacja v0.1 |
| Decyzje i REQ 07A–D | 106/106; 318/318 | Wstępna alokacja na poziomie rodzin; bez nowej pełnej regresji |
| SC / EDGE / AC 07A–D | 212/212; 106/106; 106/106 | 424 indywidualne wiersze wariantów i metod dowodu w §18; nie testy |
| Przebiegi zintegrowane | 60/60 | 20+20+20, pełne odrębne pozycje i pakiety; bez nowych ID źródłowych |
| AC-06F | 32/32 | 20 zachowanych + 12 uzupełnionych |
| Polityki 06A–E | 101/101 | Zachowana wstępna alokacja tematyczna |
| Pokrycie fizycznym projektem | NOT STARTED | Nie istnieją jeszcze finalne VIEW/CMP/STATE/PROTO |
| Testy i dowody runtime | NOT RUN | Nie wykonano 07F ani bramek technicznych |

Kontrola programowa nowego dokumentu obejmuje dokładne zbiory ID z §18, brak duplikatów definicji w tej tabeli, poprawność liczności 60 przebiegów i 12 AC, poprawność odwołań FLOW do istniejącej inwentaryzacji. Kontrola strukturalna PASS w tym zakresie. Nie jest to nowe porównanie fizycznych bajtów źródeł ani pełna regresja semantyczna. Mapowania są redakcyjną projekcją E2; wymagają przeglądu właściciela, a później wskazania rzeczywistych artefaktów. Żadne nieweryfikowalne AUTH, licencje, retencja, progi i procedury nie zostały ustalone.

### 19.1. Stan 15 macierzy

MX-01–07: zachowana alokacja v0.1. MX-08/09: uzupełnione warianty i metoda obserwacji, finalne artefakty i wykonanie PENDING. MX-10: 60/60 alokacja do H/P, prototypy PENDING. MX-11: 101 decyzji i 32 AC-06F alokowane, dowody PENDING. MX-12–14: zachowane granice, ryzyka, brief stanów i dostępności; weryfikacja per artefakt PENDING. MX-15: PENDING, ponieważ REQ-07E i VIEW/CMP/STATE/PROTO jeszcze nie nadano. Żadna macierz nie jest finalnie odebrana w E8. 20 FA nadal 0/20.

### 19.2. Odbiór E2 — PENDING

- [ ] Zachowanie zatwierdzonej bazy i v0.1 oraz wszystkich ograniczeń.
- [ ] Alokacja 39 NAV, 40 TASK/FLOW, 17 PER, 12 CTX, 9 IF; bez narzucenia liczby ekranów.
- [ ] 106 decyzji i 318 REQ; 424 odrębne projekcje SC/EDGE/AC.
- [ ] 60 przebiegów zintegrowanych oraz 32 AC-06F; odrębne poziomy dowodu.
- [ ] Zachowanie 32 DS B, granicy MVP, SOURCE VERIFICATION INCOMPLETE i wszystkich GAP/BL/RISK/GATE.
- [ ] Akceptacja rodzin roboczych H oraz przekazania do E3, bez zamknięcia 07E.

**Status: 0/6 PENDING — gotowe do przedstawienia do odbioru E2.** Te sześć punktów jest pomocniczym protokołem pakietu roboczego, nie zmianą zatwierdzonych 20 FA całego 07E.

## 20. Przygotowanie E3 — brief Figma, bez rozpoczęcia projektowania

Po odbiorze E2 utworzyć jeden edytowalny plik projektowy Figma dla próbki kierunku, nie finalny design system. Trzy wzorce: (1) jeden dekoracyjny kolarz pixel art, bez mechaniki awatara ani nowych nagród, (2) jedna przykładowa odznaka/ilustracja istniejącego osiągnięcia, bez ustanowienia nowych reguł nagradzania, (3) jeden wzorzec licznika RIDE z rzeczywistymi semantycznie danymi demonstracyjnymi i wariantem braku pomiaru/pauzy. Dodatkowo zestawienie tej samej tożsamości w funkcjonalnym i ekspresyjnym natężeniu, z neutralną typografią liczb. Wspólna geometria, akcent, semantyka statusów; dekoracja nie przykrywa danych. RIDE: bez animacji dekoracyjnej, stałe pola, jednostki, brak danych nie zero. OPERATIONS: późniejsze użycie tych samych fundamentów w precyzyjnej formie. Nie tworzyć wszystkich ekranów ani finalnych tokenów w E3. PixelLab pierwszy kandydat, alternatywy wyłącznie w ramach porównania stylu i sprawdzenia licencji; nie zakładać dostępności narzędzia lub praw. Dane syntetyczne. Figma: natywne edytowalne warstwy dla struktury i tekstu; raster tylko dla ilustracji, jeśli uzasadniony. Przyszłe decyzje o palecie, fontach, siatce i finalnych komponentach pozostają do projektowania w E3–E5. Odbiór kierunku to ocena spójności, czytelności i granic projektu, nie wykonana walidacja 07F. W tej sesji nie utworzono ani nie zmieniono pliku Figma.

## 21. Stan końcowy i zachowanie ograniczeń

MASTER STATE v2.19 pozostaje nadrzędny. E1 APPROVED; E2 READY FOR OWNER REVIEW; E3–E8 NOT STARTED. PRODUCT-07E IN PROGRESS; 07F ON HOLD, 08 NOT STARTED, Product Definition Gate NOT REACHED. SOURCE VERIFICATION INCOMPLETE, pełne AUTH NOT VERIFIED, GAP-05F-12/BL-06 OPEN, pozostałe GAP/BL/INT/RISK/GATE bez zmian. Nie dodano ról, kompetencji, domenowych obiektów, relacji, kardynalności, procedur, funkcji MVP. 0 audytów repozytorium, 0 zmian kodu aplikacji, 0 migracji, 0 nowych PR. 39 NAV i 32 rodziny robocze nie przesądzają liczby ekranów.

**Następny krok:** formalny odbiór E2 przez właściciela, potem rozpoczęcie E3 wyłącznie zgodnie z briefem. Nie powtarzać decyzji E1 ani zakończonych rekonstrukcji.

## Załącznik A — niezmienione wydanie E2 v0.1

Historyczne statusy PENDING wewnątrz zachowano literalnie. Aktualizacja wyłącznie przez nadrzędny tekst v0.2.

<!-- BEGIN IMMUTABLE E2 v0.1 -->
# 4VELO — PRODUCT-07E / E2 v0.1
## Inwentaryzacja projektowa i alokacja wymagań

**Baza:** MASTER STATE v2.19, PRODUCT-07A–D i PRODUCT-06F.  
**Mandat:** plan E1 i DS-07E-01–32 B APPROVED; E2 autoryzowany.  
**Status dokumentu:** E2 WORKING INVENTORY / REVIEW PENDING.  
**PRODUCT-07E:** IN PROGRESS; formalny odbiór całego 07E nadal PENDING 0/20.  
**Stan dokumentacyjny:** SOURCE VERIFICATION INCOMPLETE (tryb pragmatyczny).  
**Zakres:** wyłącznie dokumentacyjna projekcja zatwierdzonego zakresu do przyszłych artefaktów projektowych. Brak finalnych makiet, systemu komponentów i prototypów. Nie rozpoczyna E3, 07F ani 08.

## 1. Mandat i zasada pierwszeństwa

Właściciel zatwierdził szczegółowy plan 07E, wszystkie 32 decyzje DS w B, 15 planowanych macierzy i 20 warunków formalnego odbioru; uwagi: brak. Autoryzował rozpoczęcie E2. Decyzje A/C nie obowiązują. Nie jest to zatwierdzenie rezultatów E2 ani odbiór 07E. Zachowane PRODUCT-00–06, REC-04F/05A–C, 07A–D CLOSED / APPROVED; wcześniejsze SC/EDGE/AC APPROVED / NOT RUN. Nie powtarza się akceptacji. W razie kolizji z zatwierdzonym źródłem obowiązuje źródło; zablokować konkretny skutek, przedstawić diff, nie nadpisywać reguł przez UX.

### 1.1. Źródła i dowody

W otwarciu 07E w tej rozmowie odczytano v2.19 (2457/2457), v2.18 (2839/2839), v2.17 (2804/2804), v2.16 (2008/2008), v2.15 (2302/2302) z załącznikami A oraz notatkę 4VELO_UIUX_PIXEL_ART_I_LICZNIK.md (17/17). W E2 ponownie odczytano wybrane zakresy tych dokumentów, w szczególności 07D A §3–5 (NAV, IA, FLOW), 07A A §3–6 (UX, PER, CTX, IF), 07B i 07C A §4 (JRN/REQ), 06F A §3 (indeks polityk) i fragment §8. Wcześniejsze dokumenty v2.5–v2.14 i rekonstrukcje: częściowe odczyty i historyczne dowody według v2.19. Żaden dokument nie został edytowany.

TEXT READ to pełny odczyt reprezentacji tekstowej, PARTIAL TEXT READ to wycinek, TEXT MATCH to porównanie dostępnego tekstu, REPORT READ to odczyt raportu, SHA MATCH to obliczenie hasha oryginalnych bajtów i zgodność z oczekiwanym, BYTE MATCH to porównanie fizycznych reprezentacji. W otwarciu odmówiono surowej materializacji plików projektu. Nie uzyskano nowego SHA/BYTE MATCH v2.19 ani 07D; samodzielny 07D nie został niezależnie odczytany w całości. Oczekiwane SHA (nieprzeliczone):

- v2.19: `e0a5cbae14d89ea18c3c3fa001b839886774bf5b9c8043087b9a53313b44f7d1`.
- 07D v0.1: `097a1877df39644a403eb2c6b3ba12d6cd5e8a5074c6bc208616de05595c871c`.

Zachować historyczne wyniki SHA/BYTE i TEXT MATCH z v2.19 §2.1; nie są nową weryfikacją. Pełne AUTH-001–058 NOT VERIFIED. Wnioski poniżej to nowe propozycje alokacji, nie rekonstrukcja brakujących oryginałów ani pełna regresja domenowa.

### 1.2. Bilans nadrzędny

106 decyzji, 1005 ID, 318 REQ, 212 SC, 106 EDGE, 106 AC, 48 MX, 64/64 formalnego odbioru, 17 PER, 12 CTX, 9 IF, 40 TASK, 40 FLOW (29+11), 39 NAV, 60 zintegrowanych przebiegów. Nie są ponownie dodawane do bilansu. 32 nowe decyzje DS zatwierdzono w E1; rejestry finalnych VIEW/CMP/STATE/PROTO/REQ-07E jeszcze nie są nadane.

## 2. Metoda E2

Jednostką pracy jest potrzeba prezentacyjna i interakcyjna, nie ekran. Robocze rodziny H-* służą wyłącznie do alokacji i mogą być scalane, dzielone i reprezentowane przez widok, sekcję, stan, panel lub warstwę. Nie są nowymi NAV, technicznymi trasami, rolami ani obiektami. Nie oznaczają określonej liczby finalnych ekranów. Numeracja NAV/FLOW pozostaje bez zmian. RIDE/PERSONAL/OPERATIONS to konteksty jednej tożsamości. Jedna rodzina może mieć różne warianty o wspólnym znaczeniu; 27 ma osobne perspektywy osobistą i operacyjną. 39 nie jest nowym modułem. Prawa osoby mają także zweryfikowaną drogę bez aktywnego konta; nie tworzyć wymogu logowania dla każdej czynności.

**Statusy inwentaryzacji:** ALLOCATED = wskazano docelową rodzinę i obowiązek projektowy; I = punkt styku, wymaga zależności domenowej/technicznej; O = nie stanowi powierzchni projektowej, pozostaje obowiązujące. ALLOCATED nie oznacza zaprojektowanego ekranu, wykonanego testu ani dowodu autoryzacji. Brak podstawy/niezweryfikowane AUTH dotkniętego skutku = BLOCKED/NOT VERIFIED, nie domyślna zgoda. Prototypy później użyją wyłącznie danych demonstracyjnych.

## 3. Rodziny robocze powierzchni projektowych

Rodziny są celowo niezależne od liczby NAV. H-X to wzorce przekrojowe bez własnego miejsca nawigacji. Wiersze poniżej to brief do E4–E6, nie makiety.

| Rodzina robocza | Kontekst | Potrzeba | Zakres projektowy |
| --- | --- | --- | --- |
| H-R1 | RIDE | Przygotowanie zapisu | Informacja o dostępności pomiarów, typie i warunkach; start lub powrót do tej samej sesji. |
| H-R2 | RIDE | Konsola licznika | Outdoor/indoor, stałe pola, stan rejestracji, pauza, zero/brak/nieaktualne; istotny problem jako minimalny wariant. |
| H-R3 | RIDE → PERSONAL | Zakończenie i odzyskiwanie | Stan końca, zachowanie danych i odzyskanie; ograniczenia RIDE aż do faktycznego końca. |
| H-P1 | PERSONAL | Neutralny start i wprowadzenie | Opcjonalne wprowadzenie, globalne konto, dostęp do zadań, bezpośrednia jazda. |
| H-P2 | PERSONAL | Historia i dodawanie | Lista Activity, FIT/GPX, manual; wspólne wejście, odrębne źródła i błędy. |
| H-P3 | PERSONAL | Szczegóły Activity i przetwarzanie | Jedna Activity, metryki, źródło, rewizje, podsumowanie, niezależne kwalifikacje. |
| H-P4 | PERSONAL | Centrum czterech filarów | Cztery równorzędne wejścia; brak globalnego Score, feedu i wymuszonego wyboru. |
| H-P5 | PERSONAL | COMPETE | Klasyfikacja i wynik w dopuszczonym zakresie, wersja, metryka, kategoria, odwołanie. |
| H-P6 | PERSONAL | COOPERATE | Wspólny cel, kamienie, wkład i dopuszczony agregat; brak dodatkowego progu uczestników. |
| H-P7 | PERSONAL | EXPLORE | Miejsca, obszary i dowód odwiedzin, rzeczywisty GPS; brak turn-by-turn/TERRITORY. |
| H-P8 | PERSONAL | PROGRESS | Prywatne cele i statystyki, bez oficjalnej finalizacji i dostępu organizatora. |
| H-P9 | PERSONAL | Organizacje i własne członkostwa | Lista i szczegół, trzy polityki; także osobiste zgłoszenie organizacji, bez aktywacji przez siebie. |
| H-P10 | PERSONAL | Program i własny udział | Wersja, warunki, okres, kategoria, reprezentacja, świadoma decyzja i stan uczestnictwa. |
| H-P11 | PERSONAL | Konto i profil | Dane globalne i opcjonalne, preferencje, niezależne wejścia do kontroli danych. |
| H-P12 | PERSONAL | Prywatność i źródła | Cztery osie, zgody, dokumenty, pochodzenie; CONNECT warunkowy i oddzielony. |
| H-P13 | PERSONAL / zweryfikowana droga | Prawa osoby i pomoc | Cykl konta, wnioski, własne sprawy, odwołanie, status; także bez konta w dopuszczonym zakresie. |
| H-P14 | PERSONAL | Komunikaty i preferencje | Klasy/priorytety 06C, odnośniki i rewalidacja, odroczenie podczas zapisu. |
| H-O1 | OPERATIONS | Kontekst pracy | Jawna organizacja, program/cykl lub zakres globalny, aktualne kompetencje, izolacja przy przełączaniu. |
| H-O2 | OPERATIONS | Organizacja i odpowiedzialność | Uprawniona aktywacja, przypisania, ciągłość, brak samozatwierdzenia lub następcy z domysłu. |
| H-O3 | OPERATIONS | Członkowie i uczestnicy | Odrębne fakty członkostwa, Participation/Enrollment, CAT, reprezentacja i okres. |
| H-O4 | OPERATIONS | Programy i konfiguracja | Lista/roboczy program, TPL/PAR, parametry i dopuszczone kombinacje. |
| H-O5 | OPERATIONS | Publikacja i wersje | Właściwe warunki, porównanie wersji, potwierdzenie tylko wymagane źródłowo. |
| H-O6 | OPERATIONS | Monitoring programu | Dopuszczone wyniki i agregaty, bez prywatnego PROGRESS lub nowego BI. |
| H-O7 | OPERATIONS | Kwalifikacja i dowody | Minimalny dowód, podstawa i kontekst, niekwalifikacja różna od naruszenia. |
| H-O8 | OPERATIONS | Rozliczenia i rewizje | Cykl, gotowość, finalizacja, korekta, częściowe skutki i ponowienie. |
| H-O9 | OPERATIONS | Sprawy | Routing, priorytet sprawy, konflikt interesów, rozstrzygnięcie, odwołanie. |
| H-O10 | OPERATIONS | Administracja, incydenty, prawa osoby | Rzeczywisty rezultat przywracania, ślad, odrębna procedura praw osoby; brak uniwersalnego odczytu. |
| H-X1 | Przekrojowa | Nawigacja i kontrola dostępu | Wejście, powrót, odnośnik, izolacja, utrata prawa, bezpieczny zakres; żadnego grantu przez UI. |
| H-X2 | Przekrojowa | Semantyka danych i stanów | Jednostki, statusy, brak/zero, częściowość, przetwarzanie, wersja, niepewność; znaczenie niezależne od koloru. |
| H-X3 | Przekrojowa | Czynności, skutki i potwierdzenia | Kontekst, podstawa, wersja, skutek, aktualne prawa, wymagane potwierdzenia, ponowienie. |
| H-X4 | Przekrojowa | Wspólna tożsamość, dostępność i responsywność | Dwa natężenia, czytelność, kontrola ruchu, klawiatura i fokus, mobile/desktop według zadań. |
| H-X5 | Przekrojowa | Ochrona zakresu i danych | Granice CORE/CONNECT, prywatność, minimalizacja, licencje, retencja, bez niezatwierdzonych obietnic. |

## 4. Alokacja 39 NAV (MX-07E-05 — szkic E2)

Źródło: v2.19, A §3. Numery CTX/IF odnoszą się do CTX-07A/IF-07A. Ostatnia kolumna opisuje obowiązek projektowy, nie nową funkcję. H-X1–5 stosować przekrojowo stosownie do kontekstu. Wszystkie wpisy ALLOCATED; finalne VIEW/CMP/STATE nie istnieją.

| NAV-07D | Nazwa źródłowa | Rodzina robocza | CTX-07A | IF-07A | Obowiązek projektowy |
| --- | --- | --- | --- | --- | --- |
| 01 | Dzisiaj | H-P1,H-P4 | 05 | 02 | Neutralne wejście i bezpośredni start; brak feedu. |
| 02 | Wprowadzenie i konto | H-P1,H-P11 | 05 | 02,08 | Opcjonalne wprowadzenie, przed logowaniem tylko dopuszczona treść. |
| 03 | Przygotowanie zapisu | H-R1 | 01 | 01 | Outdoor/indoor, fakty dostępności i warunki; bez gwarancji kwalifikacji. |
| 04 | Aktywna rejestracja | H-R2 | 02,03 | 01 | Warianty outdoor/indoor, pauza i fakty pomiarów; brak dekoracji. |
| 05 | Istotny problem zapisu | H-R2,H-X2 | 02,03,04 | 01 | Minimalny komunikat i potrzebna czynność; długa diagnostyka odroczona. |
| 06 | Zakończenie i odzyskiwanie | H-R3 | 04 | 01 | Stan końca/zachowania/odzyskania, bez gwarancji; RIDE aż do rzeczywistego końca. |
| 07 | Aktywności | H-P2 | 06 | 02 | Jedna historia, dopuszczone źródła, stan przetworzenia. |
| 08 | Dodawanie aktywności | H-P2 | 06 | 02 | Odrębne FIT/GPX i manual, prawa, L0 i deduplikacja. |
| 09 | Szczegóły aktywności | H-P3 | 06 | 02 | Źródło, metryki, wersja, korekta i kwalifikacja per kontekst. |
| 10 | Podsumowanie i stan przetwarzania | H-P3,H-R3 | 06 | 02 | Przyjęcie, zachowanie i przetworzenie nie są kwalifikacją. |
| 11 | Cztery filary | H-P4 | 07,08 | 02 | Równa ranga, wyróżnienie kontekstowe bez ukrywania. |
| 12 | COMPETE | H-P5,H-P10 | 07 | 02,08 | Dopuszczone wyniki, aktualna wersja, odwołanie. |
| 13 | COOPERATE | H-P6,H-P10 | 07 | 02,08 | Cel, niezależne wkłady, kamienie i dopuszczony postęp. |
| 14 | EXPLORE | H-P7,H-P3 | 07,08 | 02,08 | Miejsca/obszary i dowód; brak nawigacji drogowej. |
| 15 | PROGRESS | H-P8 | 08 | 02 | Własne cele i statystyki; prywatność, brak oficjalnej finalizacji. |
| 16 | Organizacje | H-P9 | 07 | 02 | Dopuszczony zakres i własne członkostwa; brak nadania praw. |
| 17 | Członkostwo | H-P9 | 07 | 02 | Trzy polityki niezależne od widoczności. |
| 18 | Program i zasady | H-P10 | 07 | 02,08 | Wersja, okres i warunki; to samo znaczenie z filaru lub organizacji. |
| 19 | Własne uczestnictwo | H-P10 | 07 | 02 | Udział, kategoria, reprezentacja i historia odrębnie. |
| 20 | Konto | H-P11 | 05,09 | 02 | Globalne konto i opcjonalny profil. |
| 21 | Prywatność i zgody | H-P12 | 09 | 02 | Cztery osie PRIV, podstawa i cel, wersje, skutki. |
| 22 | Źródła i integracje | H-P12,H-P2 | 06,09 | 02,09 | Źródła CORE; IF-09 tylko CONNECT warunkowy; odłączenie i wcześniejsze dane. |
| 23 | Prawa osoby i cykl konta | H-P13 | 09 | 02,06 | Także zweryfikowana droga bez konta; brak domysłów retencji. |
| 24 | Komunikaty i preferencje | H-P14 | 09 | 02 | Klasy i priorytety, preferencje, bezpieczne linki. |
| 25 | Pomoc i własna sprawa | H-P13 | 09 | 02,06 | Zgłoszenie, dopuszczone śledzenie i odwołanie niezależne od klubu. |
| 26 | Kontekst OPERATIONS | H-O1 | 10,11,12 | 03,04,05,06,07 | Jawna kompetencja, organizacja/program/cykl lub zakres globalny; izolacja. |
| 27 | Organizacja i aktywacja | H-P9 / H-O2 | 07,10 | 02,03,07 | Dwie osobne perspektywy: zgłaszający i uprawniony operator; brak automatycznego przejścia. |
| 28 | Odpowiedzialność i ciągłość | H-O2 | 10 | 03,07 | Istniejąca odpowiedzialność i eskalacja bez nowych ról. |
| 29 | Członkowie i uczestnicy | H-O3 | 10,11 | 03,04 | Odrębne członkostwo, Participation/Enrollment, CAT, okres i reprezentacja. |
| 30 | Programy operacyjne | H-O4,H-O1 | 11 | 04 | Programy, organizator wiodący i współorganizatorzy. |
| 31 | Konfiguracja programu | H-O4 | 11 | 04 | TPL/PAR, dopuszczone kombinacje, wersja robocza. |
| 32 | Publikacja i wersje | H-O5 | 11 | 04 | Warunki, podstawa, wersja, skutek; brak edycji historii. |
| 33 | Monitoring programu | H-O6 | 11 | 04,05 | Dopuszczone agregaty i wyniki, bez PROGRESS i BI. |
| 34 | Kwalifikacja i dowody | H-O7 | 11,12 | 05,06 | Minimalny dowód, L0/L1/L2, GPS, odpowiedzialność odrębna. |
| 35 | Rozliczenia | H-O8 | 11 | 05 | Cykl, warunki gotowości/finalizacji, niezależne skutki. |
| 36 | Korekty i ponowne otwarcie | H-O8 | 11,12 | 05,06 | Rewizja, podstawa, częściowe skutki, ponowienie. |
| 37 | Obsługa spraw | H-O9 | 12 | 06 | Routing, dowody, konflikt interesów, odwołanie. |
| 38 | Administracja i incydenty | H-O10 | 12 | 07 | Właściwa lokalna/globalna kompetencja, incydent i ślad. |
| 39 | Operacyjna realizacja praw osoby | H-O10,H-P13 (punkt styku) | 12 | 07,06 | Istniejąca procedura, odrębny skutek i podstawa; nie nowy moduł. |

## 5. Alokacja 40 TASK → FLOW → NAV (MX-07E-04 — szkic E2)

Źródło: v2.19 A §5 i MX-07D-04; zachowana droga logiczna, a nie obowiązkowa sekwencja ekranów. Kolumna P oznacza planowane pakiety prototypowe z E1: P1 RIDE, P2 PERSONAL, P3 MOTIVATION, P4 PRIVACY, P5 OPERATIONS, P6 INTEGRITY. Współdzielone pakiety nie oznaczają duplikacji FLOW. Wyjątki są obowiązkami projektowymi, nie nowymi stanami domenowymi. Przy FLOW-30 odcinek 27→26 jest punktem styku dwóch odrębnych perspektyw, nie grantem ani obligatoryjnym przejściem jednej osoby. NAV-05 przy FLOW-06/07 jest warunkowy. Wszystkie 40 wierszy ALLOCATED; prototypy jeszcze nie istnieją.

| TASK | FLOW | Zadanie | NAV-07D | Rodziny robocze | Pakiet P | Wymagany wariant/wyjątek |
| --- | --- | --- | --- | --- | --- | --- |
| TASK-07A-01 | FLOW-07B-01 | Rozpoznanie możliwości konta | 02 → 01 | H-P1, H-P11, H-P4 | P2 | Pominięcie wprowadzenia; niezależne prawa 23/25, brak obowiązkowej persony. |
| TASK-07A-02 | FLOW-07B-02 | Zarządzanie własnym profilem | 20 → 21 | H-P11, H-P12 | P2,P4 | Odmowa opcjonalnej danej nie blokuje konta. |
| TASK-07A-03 | FLOW-07B-03 | Odczyt dopuszczonych informacji o programie | 11 → 18 | H-P4, H-P10 | P3 | Wejście również 16; brak prawa nie ujawnia chronionego programu. |
| TASK-07A-04 | FLOW-07B-04 | Sprawdzenie warunków własnego zapisu | 01 → 03 | H-P1, H-P4, H-R1 | P1 | Brak pomiaru, L0 odrębne, brak gwarancji kwalifikacji. |
| TASK-07A-05 | FLOW-07B-05 | Rozpoczęcie i rozpoznanie stanu rejestracji | 03 → 04 | H-R1, H-R2 | P1 | Powrót do tego samego zapisu, bez drugiej sesji i fałszywego sukcesu. |
| TASK-07A-06 | FLOW-07B-06 | Odczyt dostępnych pomiarów outdoor | 04 → 05 | H-R2, H-X2 | P1 | Zero, brak, nieaktualność; GPS i minimum uwagi. |
| TASK-07A-07 | FLOW-07B-07 | Odczyt pomiarów indoor i HR | 04 → 05 | H-R2, H-X2 | P1 | Brak HR nie jest winą, brak oceny uczciwości na żywo lub podglądu niezaimportowanej sesji. |
| TASK-07A-08 | FLOW-07B-08 | Obsługa istotnego problemu rejestracji | 04 → 05 → 06 | H-R2, H-X2, H-R3 | P1 | NOT-06C-18, szczegóły odroczone, zmiana widoku nie kończy zapisu. |
| TASK-07A-09 | FLOW-07B-09 | Zakończenie i sprawdzenie zachowania zapisu | 04 → 06 → 10 → 09 | H-R2, H-R3, H-P3 | P1,P2 | Odrębne fakty końca/zachowania/synchronizacji/przetworzenia/kwalifikacji; pauza nadal RIDE. |
| TASK-07A-10 | FLOW-07B-10 | Odzyskiwanie lub ponowienie zapisu/importu | 06 → 10 → 08 → 09 | H-R3, H-P3, H-P2 | P1,P2 | Bez duplikacji; rzeczywisty stan lokalny/potwierdzony; pomoc 25. |
| TASK-07A-11 | FLOW-07B-11 | Import pliku FIT/GPX | 07 → 08 → 10 → 09 | H-P2, H-P3, H-R3 | P2 | Prawa do pliku, format, błąd/duplikat; przyjęcie nie oznacza kwalifikacji. |
| TASK-07A-12 | FLOW-07B-12 | Wpis ręczny | 07 → 08 → 09 | H-P2, H-P3 | P2 | Jawny manual i L0, brak fizycznego dowodu/obejścia indoor. |
| TASK-07A-13 | FLOW-07B-13 | Odczyt historii i szczegółów aktywności | 07 → 09 | H-P2, H-P3 | P2 | Źródło, wersja i braki; ponowna ocena praw. |
| TASK-07A-14 | FLOW-07B-14 | Dopuszczona korekta własnych danych | 07 → 09 → 10 | H-P2, H-P3, H-R3 | P2,P6 | Zakres i wpływ na konteksty; oficjalny wynik nieedytowalny; sprawa 25. |
| TASK-07A-15 | FLOW-07B-15 | Połączenie/odłączenie dostawcy | 20 → 22 → 07 | H-P11, H-P12, H-P2 | P2,P4 | CONNECT warunkowy, brak połączenia nie blokuje CORE, bez automatycznego kasowania. |
| TASK-07A-16 | FLOW-07B-16 | Członkostwo i opuszczenie organizacji | 16 → 17 | H-P9 | P3 | Polityka i bieżące prawa; niezależna historia i udział. |
| TASK-07A-17 | FLOW-07B-17 | Świadomy udział w programie | 18 → 19 | H-P10 | P3 | Wersja, warunki i świadomy wybór; brak podstawy nie tworzy udziału. |
| TASK-07A-18 | FLOW-07B-18 | Odczyt kategorii i reprezentacji | 18 → 19 | H-P10 | P3 | CAT, okres, historia; konflikt transferu bez nowej reguły. |
| TASK-07A-19 | FLOW-07B-19 | COMPETE: sprawdzenie klasyfikacji | 11 → 12 → 18 → 19 | H-P4, H-P5, H-P10 | P3 | Wynik i kwalifikacja, brak wglądu w GPS rywali; odwołanie 25. |
| TASK-07A-20 | FLOW-07B-20 | COOPERATE: sprawdzenie celu i wkładu | 11 → 13 → 18 → 19 | H-P4, H-P6, H-P10 | P3 | Jeden główny warunek, niezależny wkład i kamienie; bez AND/OR CORE. |
| TASK-07A-21 | FLOW-07B-21 | EXPLORE: poznanie miejsc i obszarów | 11 → 14 → 18 | H-P4, H-P7, H-P3, H-P10 | P3 | Warunki fizyczności, brak wirtualnego zaliczenia/turn-by-turn/TERRITORY. |
| TASK-07A-22 | FLOW-07B-22 | EXPLORE: odczyt dowodu i postępu odwiedzin | 14 → 09 | H-P7, H-P3 | P3 | Właściwy rzeczywisty GPS i niezależna kwalifikacja; bez publikacji surowego śladu. |
| TASK-07A-23 | FLOW-07B-23 | PROGRESS: konfiguracja prywatnego celu | 11 → 15 | H-P4, H-P8 | P3 | Właściciel, effective_start, CFG-08; brak cyklu, Score, publikacji. |
| TASK-07A-24 | FLOW-07B-24 | PROGRESS: odczyt statystyk i postępu | 15 → 07 → 09 | H-P8, H-P2, H-P3 | P3,P2 | Własne statystyki L0, korekta historii bez rankingu. |
| TASK-07A-25 | FLOW-07B-25 | Kontrola widoczności i wykorzystania | 20 → 21 → 09 | H-P11, H-P12, H-P3 | P4 | Cztery osie; ponowna kontrola praw przed ujawnieniem i skutkiem. |
| TASK-07A-26 | FLOW-07B-26 | Zgody, regulaminy i zmiany praw | 20 → 21 → 18 | H-P11, H-P12, H-P10 | P4,P3 | Wersja i podstawa; brak zgody blokuje tylko dotknięty skutek. |
| TASK-07A-27 | FLOW-07B-27 | Cykl konta i realizacja praw osoby | 20 → 23 → 25 | H-P11, H-P13 | P4 | Także zweryfikowana droga bez konta; brak obietnic retencji/eksportu/usunięcia. |
| TASK-07A-28 | FLOW-07B-28 | Odczyt komunikatów i preferencje | 24 → 20 | H-P14, H-P11 | P4,P1 | W zapisie tylko dopuszczone 05; ponowna ocena po odroczeniu. |
| TASK-07A-29 | FLOW-07B-29 | Pomoc, zgłoszenie i własne odwołanie | 25 | H-P13 | P4 | Właściwa procedura, brak nowej instancji lub dostępu do cudzych akt. |
| TASK-07A-30 | FLOW-07C-30 | Zgłoszenie i kontrolowana aktywacja organizacji | 16 → 27 → 26 | H-P9, H-O2, H-O1 | P5,P2 | Dwa aktorzy/perspektywy; przyjęcie nie jest aktywacją, zgłaszający nie otrzymuje OPERATIONS. |
| TASK-07A-31 | FLOW-07C-31 | Przypisanie odpowiedzialności i ciągłość | 26 → 27 → 28 | H-O1, H-P9, H-O2 | P5 | Utrata odpowiedzialności; nie tworzyć następcy z domysłu. |
| TASK-07A-32 | FLOW-07C-32 | Zarządzanie członkostwem/uczestnictwem | 26 → 27 → 29 | H-O1, H-P9, H-O2, H-O3 | P5 | Odrębność Participation/Enrollment i CAT; brak transferu historii. |
| TASK-07A-33 | FLOW-07C-33 | Przygotowanie programu z katalogu | 26 → 30 → 31 | H-O1, H-O4 | P5 | TPL/PAR, brak kombinacji blokuje publikację. |
| TASK-07A-34 | FLOW-07C-34 | Publikacja i zmiana po publikacji | 30 → 31 → 32 | H-O4, H-O1, H-O5 | P5 | Wersja, skutek, warunki; konflikt blokuje, bez wstecznej edycji. |
| TASK-07A-35 | FLOW-07C-35 | Monitorowanie programu i dopuszczonych rezultatów | 26 → 30 → 33 | H-O1, H-O4, H-O6 | P5,P6 | Minimalne agregaty, brak prawa i prywatny PROGRESS nie ujawniane. |
| TASK-07A-36 | FLOW-07C-36 | Ocena kwalifikacji i dowodów | 26 → 34 → 37 | H-O1, H-O7, H-O9 | P6 | Dowód minimalny, kwalifikacja odrębna od sankcji, brak dowodu nie oznacza winy. |
| TASK-07A-37 | FLOW-07C-37 | Przygotowanie i finalizacja rozliczenia | 26 → 35 → 33 | H-O1, H-O8, H-O6 | P6 | Warunki 04E i aktualna kompetencja; brak podstawy blokuje, świadczenie odrębne. |
| TASK-07A-38 | FLOW-07C-38 | Korekta, ponowne otwarcie i ponowienie zbiorcze | 35 → 36 → 37 | H-O8, H-O9 | P6 | Podstawa, rewizja, częściowy skutek, bez powielenia/scalania cykli. |
| TASK-07A-39 | FLOW-07C-39 | Rozpatrzenie sprawy i przekazanie | 26 → 37 → 34 | H-O1, H-O9, H-O7 | P6 | Routing, konflikt interesów, właściwe odwołanie, brak sztucznego cyklu. |
| TASK-07A-40 | FLOW-07C-40 | Incydent, przywracanie i ślad operacji | 26 → 38 → 39 | H-O1, H-O10, H-P13 | P6,P4 | Rzeczywisty stan, bez przywrócenia utraconych praw/danych bez podstawy i bez gwarancji RPO/RTO. |

## 6. Persony, konteksty i rodzaje interfejsów (MX-07E-02/03 — szkic E2)

Źródło: v2.16 A §4–6. Poniższe alokacje są dodatkowymi projekcjami do rodzin H; nie zastępują pierwotnych macierzy PER/TASK i CTX/IF/NAV. Nie są rolami, grantami ani obowiązkowym wyborem persony. Partner nie otrzymuje nowych uprawnień.

| PER-07A | Persona | Rodziny | Wymagany warunek |
| --- | --- | --- | --- |
| 01 | Nowy użytkownik | H-P1,H-P11,H-P4 | Opcjonalność profilu, zgód, klubu i CONNECT. |
| 02 | Niezależny kolarz | H-R1,H-R2,H-R3,H-P2,H-P3,H-P8 | Niezależne konto, historia i cele. |
| 03 | Zawodnik | H-P5,H-P10,H-P3,H-P13 | Właściwe wyniki, brak dostępu do surowych danych rywala. |
| 04 | Uczestnik społeczności | H-P6,H-P10 | Wkłady bez wymuszenia rankingu. |
| 05 | Eksplorator | H-P7,H-P3 | Dowód rzeczywistego GPS bez nawigacji. |
| 06 | Sportowiec nastawiony na rozwój | H-P8,H-P2,H-P3 | Prywatny postęp bez publicznego porównania. |
| 07 | Kolarz indoor | H-R1,H-R2,H-P2,H-P3 | L0 vs L1/L2, fakty HR; L3 nierozstrzygnięte. |
| 08 | Użytkownik wielu źródeł | H-P2,H-P3,H-P12 | Kanoniczna historia, pochodzenie, błędy, duplikaty. |
| 09 | Reprezentant organizacji | H-P9,H-P10 | Udział, CAT, okres i historia niezależnie od członkostwa. |
| 10 | Użytkownik skoncentrowany na prywatności | H-P11,H-P12,H-P13,H-P14 | Odrębne cztery osie, prawa osoby, preferencje. |
| 11 | Zarządzający organizacją | H-O1,H-O2,H-O3 | Ciągłość bez automatycznych praw platformy. |
| 12 | Organizator programu | H-O1,H-O4,H-O5,H-O6,H-O8 | TPL/PAR i właściwy zakres. |
| 13 | Współorganizator | H-O1,H-O4,H-O5,H-O6 | Wiodący organizator i przypisany zakres, nie wspólne prawa. |
| 14 | Osoba odpowiedzialna za rozliczenia | H-O7,H-O8 | Gotowość, rozstrzygnięcie, rewizja, nie ręczny wynik. |
| 15 | Osoba obsługująca zgłoszenia | H-O9,H-O7,H-P13 | Routing, konflikt interesów, dowody i odwołanie. |
| 16 | Administrator platformy | H-O1,H-O2,H-O10,H-O9 | Istniejące operacje globalne bez uniwersalnego wglądu. |
| 17 | Przedstawiciel partnera lub instytucji | H-O6 (tylko gdy istnieje prawo),H-P5,H-P6,H-P7 (tylko zatwierdzona widoczność) | Minimalne dopuszczone rezultaty i agregaty; żadnego nowego modułu ani roli. |

| CTX-07A | Kontekst | Rodziny | Warunki wariantu |
| --- | --- | --- | --- |
| 01 | RIDE: przygotowanie | H-R1 | Telefon, wymagania i dostępność pomiarów. |
| 02 | RIDE: outdoor | H-R2 | Słońce/noc, rękawiczki, drgania, deszcz; pauza nadal RIDE. |
| 03 | RIDE: indoor | H-R2 | Zmęczenie, utrata czujnika, dostępne HR, brak nowego protokołu. |
| 04 | RIDE: zakończenie/odzyskiwanie | H-R3,H-R2 | Offline i niepewność, ograniczenia aktywnego zapisu. |
| 05 | PERSONAL: konto | H-P1,H-P11 | Mobile-first, dopuszczone publiczne informacje. |
| 06 | PERSONAL: historia/źródła | H-P2,H-P3,H-P12 | Mobile-first, pochodzenie i CONNECT warunkowy. |
| 07 | PERSONAL: programy/udział | H-P4,H-P5,H-P6,H-P7,H-P9,H-P10 | Mobile-first, właściwa wersja i reprezentacja. |
| 08 | PERSONAL: rozwój/eksploracja | H-P4,H-P7,H-P8 | Mobile-first, prywatność i GPS/L0. |
| 09 | PERSONAL: prywatność/pomoc | H-P11,H-P12,H-P13,H-P14 | Mobile-first, również zweryfikowana droga bez konta. |
| 10 | OPERATIONS: organizacja | H-O1,H-O2,H-O3 | Desktop-first złożone; dopuszczone proste mobilne. |
| 11 | OPERATIONS: program/rozliczenie | H-O1,H-O3,H-O4,H-O5,H-O6,H-O7,H-O8 | Desktop-first, kontekst i wersja, brak ręcznej podmiany. |
| 12 | OPERATIONS: sprawy/administracja | H-O1,H-O7,H-O8,H-O9,H-O10 | Desktop-first, aktualna kompetencja i minimalizacja. |

| IF-07A | Interfejs | Rodziny | Granica |
| --- | --- | --- | --- |
| 01 | Mobilny interfejs aktywności | H-R1,H-R2,H-R3 | CORE-02; bez nowych alarmów i nawigacji. |
| 02 | Osobisty interfejs sportowy | H-P1–H-P14 | CORE-01–09 w osobistym zakresie, mobile-first. |
| 03 | Interfejs organizacji | H-O1,H-O2,H-O3 | CORE-01/04/09; istniejąca kompetencja. |
| 04 | Interfejs organizatora | H-O1,H-O3,H-O4,H-O5,H-O6 | CORE-03/04/05/06/07/09, katalog TPL/PAR. |
| 05 | Interfejs rozliczeń | H-O1,H-O6,H-O7,H-O8 | CORE-05/06/07/09 w odpowiednim cyklu; brak sztucznego cyklu. |
| 06 | Interfejs obsługi spraw | H-P13,H-O1,H-O7,H-O8,H-O9,H-O10 | CORE-01/09; własna droga mobile-first, złożona obsługa desktop-first. |
| 07 | Interfejs administracji | H-O1,H-O2,H-O10 | CORE-01/09, istniejące operacje, brak uniwersalnego wglądu. |
| 08 | Dopuszczone widoki publiczne | H-P1,H-P5,H-P6,H-P7,H-P10 (wyłącznie dopuszczony wariant) | CORE; nie nowy portal ani publiczny PROGRESS. |
| 09 | Interfejs integracji | H-P12,H-P2 | CONNECT warunkowy, brak domyślnego dostępu lub obowiązku wdrożenia. |

## 7. Indywidualna alokacja 318 REQ i 106 decyzji źródłowych (MX-07E-06/07)

W każdej rodzinie decyzji trzy odrębne obowiązki projektowe mają własny źródłowy identyfikator REQ. Kolumna H wskazuje wspólne rodziny docelowe dla tych trzech obowiązków, nie oznacza, że każdy H realizuje wszystkie trzy REQ. Skróty treści są projekcją E2; pełne normatywne brzmienie i powiązania pozostają w źródłach. W szczególności nie przyznają praw, nie ustanawiają nowych warunków kwalifikacji i nie określają technicznej metody wykonania.

W tym kroku sprawdzono 106/106 wierszy źródłowych macierzy głównych (MX-07A/B/C/D-12): każda decyzja k odsyła dokładnie do REQ 3k−2, 3k−1, 3k, SC 2k−1 i 2k, EDGE k i AC k. Weryfikacja wykonana na dostępnej reprezentacji tekstowej macierzy, nie na fizycznych bajtach. Dlatego w ostatniej kolumnie zachowujemy źródłowe odwołania SC/EDGE/AC do tej rodziny; to wstępna alokacja na poziomie rodzin (MX-08/09), nie indywidualna kontrola semantyki 212 SC/106 EDGE/106 AC. Przypadki i testy nadal NOT RUN.

### 7.1. PRODUCT-07A

| Decyzja źródłowa | Temat | Rodziny H (zbiorczo) | Obowiązek 1 | Obowiązek 2 | Obowiązek 3 | Zachowana rodzina dowodów NOT RUN |
| --- | --- | --- | --- | --- | --- | --- |
| UX-07A-01 | Model person | H-P1,H-O1,H-X1 | REQ-07A-01: Potrzeby/zadania, brak deklaracji persony. | REQ-07A-02: Udokumentowane potrzeby, konteksty i zadania do walidacji. | REQ-07A-03: Perspektywa nie jest rolą, istniejący AUTH. | SC-07A-01, SC-07A-02, EDGE-07A-01, AC-07A-01 |
| UX-07A-02 | Łączenie person | H-P1,H-P3,H-P4,H-O1,H-X1 | REQ-07A-04: Jedna tożsamość bez kopii konta i historii. | REQ-07A-05: Zmiana motywacji bez utraty osiągnięć lub zmiany zgód/udziału. | REQ-07A-06: Nie łączyć kompetencji i danych kontekstów. | SC-07A-03, SC-07A-04, EDGE-07A-02, AC-07A-02 |
| UX-07A-03 | Cztery filary | H-P4,H-P5,H-P6,H-P7,H-P8,H-O6 | REQ-07A-07: Samodzielne zadania CORE. | REQ-07A-08: Wyróżnienie celu nie ukrywa pozostałych. | REQ-07A-09: Bez globalnego Score, sztucznego rankingu/cyklu prywatnego. | SC-07A-05, SC-07A-06, EDGE-07A-03, AC-07A-03 |
| UX-07A-04 | Niezależny sportowiec | H-P1,H-P11,H-P9,H-P2,H-P8 | REQ-07A-10: Konto, opcjonalny profil i członkostwo odrębnie. | REQ-07A-11: Brak organizacji nie blokuje niezależnego CORE. | REQ-07A-12: Odejście nie usuwa historii i konta; bieżące prawa osobno. | SC-07A-07, SC-07A-08, EDGE-07A-04, AC-07A-04 |
| UX-07A-05 | Rozdzielenie kontekstów | H-R1,H-R2,H-R3,H-P1,H-O1,H-X1 | REQ-07A-13: RIDE przygotowanie, zapis, koniec; NOT-06C-18. | REQ-07A-14: PERSONAL poza zapisem, własne zgody i pomoc. | REQ-07A-15: OPERATIONS aktualny zakres; przejście nie zmienia faktu domenowego. | SC-07A-09, SC-07A-10, EDGE-07A-05, AC-07A-05 |
| UX-07A-06 | Interfejs sportowy | H-R2,H-P1,H-P2,H-P13,H-X4 | REQ-07A-16: Smartfon priorytet, bez wymogu osobnej aplikacji desktopowej. | REQ-07A-17: Czytelność własnego zapisu w ograniczonej uwadze. | REQ-07A-18: Osobiste zadania, prywatność i pomoc bez komputera. | SC-07A-11, SC-07A-12, EDGE-07A-06, AC-07A-06 |
| UX-07A-07 | Interfejs operacyjny | H-O1,H-O4,H-O5,H-O8,H-O9,H-X4 | REQ-07A-19: Złożone zestawienia i porównania desktop-first. | REQ-07A-20: Kontekst, podstawa i skutek; urządzenie nie nadaje kompetencji. | REQ-07A-21: Proste mobilne bez wymogu parytetu; prawa osoby niezależne. | SC-07A-13, SC-07A-14, EDGE-07A-07, AC-07A-07 |
| UX-07A-08 | Wiele organizacji | H-O1,H-O3,H-P9,H-P10,H-X1 | REQ-07A-22: Jawna organizacja, program, cykl. | REQ-07A-23: Członkostwo, uczestnictwo, reprezentacja i kompetencja odrębnie. | REQ-07A-24: Ponowna ocena praw po zmianie zakresu lub utracie. | SC-07A-15, SC-07A-16, EDGE-07A-08, AC-07A-08 |
| UX-07A-09 | Charakter RIDE | H-R1,H-R2,H-R3 | REQ-07A-25: Stan rejestracji, łatwy odczyt i minimum interakcji. | REQ-07A-26: Pomiary przed dekoracją, bez nowej nawigacji i alarmów. | REQ-07A-27: Przygotowanie/podsumowanie bez zadań PERSONAL w zapisie. | SC-07A-17, SC-07A-18, EDGE-07A-09, AC-07A-09 |
| UX-07A-10 | Hierarchia informacji | H-R2,H-P3,H-X2,H-X4 | REQ-07A-28: Jednostka, typ i stan dostępności zatwierdzonego pomiaru. | REQ-07A-29: Zero, brak, nieaktualny różne; brak nieuprawnionej estymacji. | REQ-07A-30: Czytelność słońce/noc/drgania przed gęstością. | SC-07A-19, SC-07A-20, EDGE-07A-10, AC-07A-10 |
| UX-07A-11 | Komunikacja w jeździe | H-R2,H-P14 | REQ-07A-31: 7 klas/4 priorytety i dopuszczone kanały; minimalny istotny komunikat. | REQ-07A-32: Motywacyjne i pozostałe nie wymuszają interakcji podczas zapisu. | REQ-07A-33: Po końcu rewalidacja praw, aktualności, preferencji i terminów. | SC-07A-21, SC-07A-22, EDGE-07A-11, AC-07A-11 |
| UX-07A-12 | Indoor Assurance | H-R1,H-R2,H-P2,H-P3,H-O7 | REQ-07A-34: L0/L1/L2 i wymagany rzeczywisty HR w oficjalnym indoor. | REQ-07A-35: Fakty dostępnych pomiarów; brak live oceny dla importu i kwalifikacji z samego HR. | REQ-07A-36: Odrębne dowody, kwalifikacja i odpowiedzialność; L3/CAL nierozstrzygnięte. | SC-07A-23, SC-07A-24, EDGE-07A-12, AC-07A-12 |
| UX-07A-13 | Prywatność w UX | H-P12,H-P10,H-O7,H-O6,H-X5 | REQ-07A-37: Konto domyślnie prywatne, cztery osie PRIV. | REQ-07A-38: Zakres i wersja, odrębna zgoda opcjonalna i regulamin. | REQ-07A-39: GPS/HR/agregat tylko aktualne prawo i cel; bez nowych okresów retencji. | SC-07A-25, SC-07A-26, EDGE-07A-13, AC-07A-13 |
| UX-07A-14 | Stany aktywności i wyników | H-P3,H-R3,H-O7,H-O8,H-X2 | REQ-07A-40: Przyjęcie, zapis, przetworzenie, kwalifikacja i wynik rozdzielone. | REQ-07A-41: Bieżący/tymczasowy/finalny/rewizja według istniejących stanów. | REQ-07A-42: Niepewność i brak nie są sukcesem, zerem lub winą; bezpieczne wyjaśnienie. | SC-07A-27, SC-07A-28, EDGE-07A-14, AC-07A-14 |
| UX-07A-15 | Obsługa spraw | H-P13,H-O9,H-O7 | REQ-07A-43: Pomoc i prawa osoby niezależnie od klubu/CONNECT. | REQ-07A-44: Przedmiot i kategoria, przyjęcie/ocena/rozstrzygnięcie/wykonanie. | REQ-07A-45: Ochrona dowodu i zgłaszającego, odrębne skutki, właściwe odwołanie. | SC-07A-29, SC-07A-30, EDGE-07A-15, AC-07A-15 |
| UX-07A-16 | Operacje administracyjne | H-O1,H-O5,H-O8,H-O9,H-O10,H-X3 | REQ-07A-46: Kontekst, kompetencja, wersja, zakres skutku przed operacją. | REQ-07A-47: Źródłowe warunki publikacji/finalizacji/korekty/odwołania, bez nadpisania. | REQ-07A-48: Częściowy skutek per zakres, bez duplikacji lub przywrócenia praw. | SC-07A-31, SC-07A-32, EDGE-07A-16, AC-07A-16 |
| UX-07A-17 | Dostępność CONNECT | H-P12,H-P2,H-P3,H-X5 | REQ-07A-49: Warunki dostawcy/praw/autoryzacji; niezależny CORE. | REQ-07A-50: Stan połączenia/importu, odłączenie nie kasuje automatycznie historii. | REQ-07A-51: Własny GPS/FIT/GPX/manual w zatwierdzonym zakresie, bez BACKLOG. | SC-07A-33, SC-07A-34, EDGE-07A-17, AC-07A-17 |
| UX-07A-18 | Oprawa wizualna | H-R2,H-P4,H-P3,H-O1,H-X4 | REQ-07A-52: RIDE zwykła typografia, kontrast, stałe pola, brak dekoracyjnego ruchu. | REQ-07A-53: PERSONAL pixel art tylko bez zasłaniania danych; redukcja ruchu. | REQ-07A-54: Wspólna tożsamość, OPERATIONS precyzyjne, brak nowych mechanik gry. | SC-07A-35, SC-07A-36, EDGE-07A-18, AC-07A-18 |
| UX-07A-19 | Złożoność interfejsów | H-X1,H-X2,H-X3,H-X4 | REQ-07A-55: Fakt/kontekst/decyzja przed szczegółami, nic wymaganego nie ukrywać. | REQ-07A-56: Znaczenie nie tylko przez kolor, ikonę, ruch lub gest. | REQ-07A-57: Brak, oczekiwanie, błąd, niedostępność i brak prawa bez wycieku. | SC-07A-37, SC-07A-38, EDGE-07A-19, AC-07A-19 |
| UX-07A-20 | Granica projektowania | H-X5,H-X1 | REQ-07A-58: Ślad źródła i klasyfikacja zakresu; 9 CORE. | REQ-07A-59: CONNECT/COND warunkowe, TARGET/BACKLOG nieaktywne. | REQ-07A-60: Konflikt/nowa potrzeba do rejestru i bramki, nie implementacji. | SC-07A-39, SC-07A-40, EDGE-07A-20, AC-07A-20 |

### 7.2. PRODUCT-07B

| Decyzja źródłowa | Temat | Rodziny H (zbiorczo) | Obowiązek 1 | Obowiązek 2 | Obowiązek 3 | Zachowana rodzina dowodów NOT RUN |
| --- | --- | --- | --- | --- | --- | --- |
| JRN-07B-01 | Wartość 4VELO | H-P1,H-P4,H-P10 | REQ-07B-01: Wyjaśnić rejestrację, społeczność i cztery wartości bez dominacji rankingu. | REQ-07B-02: Przykład istniejącego zadania każdego filaru, nie niedostępny program. | REQ-07B-03: Przed kontem tylko potwierdzona widoczność, brak grantu. | SC-07B-01, SC-07B-02, EDGE-07B-01, AC-07B-01 |
| JRN-07B-02 | Obowiązkowy onboarding | H-P1,H-P11,H-P12 | REQ-07B-04: Warunki konta źródłowe, bez klubu/persony/profilu/CONNECT/opcjonalnej zgody. | REQ-07B-05: Informacja, wymagany dokument i opcjonalne wprowadzenie oddzielnie; bez nowych pól/logowania. | REQ-07B-06: Po spełnieniu wymagań konta dostępne zadania bez kończenia wprowadzenia. | SC-07B-03, SC-07B-04, EDGE-07B-02, AC-07B-02 |
| JRN-07B-03 | Motywacje | H-P1,H-P4,H-X1 | REQ-07B-07: Opcjonalna motywacja ukierunkowuje wyjaśnienie, nie trwały profil. | REQ-07B-08: Wiele potrzeb, żadna lub zmiana bez utraty praw/historii. | REQ-07B-09: Brak wnioskowania o zgodzie, roli, poziomie, kategorii i rekomendacji. | SC-07B-05, SC-07B-06, EDGE-07B-03, AC-07B-03 |
| JRN-07B-04 | Uprawnienia urządzenia | H-R1,H-P1,H-X3 | REQ-07B-10: Wyjaśnić potrzebę przy zadaniu; uprawnienie urządzenia różne od AUTH/zgody. | REQ-07B-11: Odmowa ogranicza wyłącznie zależne zadanie; alternatywy CORE. | REQ-07B-12: Rewalidacja po zmianie, bez obietnicy tła lub nowych protokołów. | SC-07B-07, SC-07B-08, EDGE-07B-04, AC-07B-04 |
| JRN-07B-05 | Pierwsza wartościowa czynność | H-P1,H-P2,H-P4,H-P8,H-R1 | REQ-07B-13: Dowolne dopuszczone zadanie CORE jako pierwszy krok. | REQ-07B-14: Brak przymusu jazdy, udziału, zgody opcjonalnej, motywacji i CONNECT. | REQ-07B-15: Pusta historia/program niedostępny to fakt, brak fikcyjnych wyników. | SC-07B-09, SC-07B-10, EDGE-07B-05, AC-07B-05 |
| JRN-07B-06 | Pomijanie onboardingu | H-P1,H-X3 | REQ-07B-16: Pominięcie/przerwanie wprowadzenia nie warunkuje konta. | REQ-07B-17: Po powrocie aktualne warunki bez powtarzania przewodnika. | REQ-07B-18: Przerwane wyjaśnienie inne niż przerwana operacja, bez udawania wykonania. | SC-07B-11, SC-07B-12, EDGE-07B-06, AC-07B-06 |
| JRN-07B-07 | Profil sportowca | H-P11,H-P12,H-P9,H-P10 | REQ-07B-19: Konto i opcjonalny profil oddzielne, wymagane dane per kontekst. | REQ-07B-20: Wyłącznie dopuszczone niezbędne dane, brak opcjonalnych nie blokuje CORE. | REQ-07B-21: Zmiana własnych danych nie przepisuje historii, zgód, wyników, CAT. | SC-07B-13, SC-07B-14, EDGE-07B-07, AC-07B-07 |
| JRN-07B-08 | Prywatność, zgody i regulaminy | H-P12,H-P13,H-P10,H-X5 | REQ-07B-22: Domyślnie prywatne konto i cztery osie PRIV. | REQ-07B-23: Informacja, akceptacja wersji, zgoda, udział i prawa odrębne. | REQ-07B-24: Rzeczywiste skutki zmian, bez obietnic retencji/usunięcia. | SC-07B-15, SC-07B-16, EDGE-07B-08, AC-07B-08 |
| JRN-07B-09 | Źródła i CONNECT | H-P2,H-P12,H-P3 | REQ-07B-25: Własny GPS/FIT/GPX/manual z niezależną kwalifikacją. | REQ-07B-26: Warunkowe prawa/dostępność/autoryzacja CONNECT, CORE niezależny. | REQ-07B-27: Autoryzacja/połączenie/przyjęcie/import osobno; odłączenie i ocena wcześniejszych danych. | SC-07B-17, SC-07B-18, EDGE-07B-09, AC-07B-09 |
| JRN-07B-10 | Przygotowanie do jazdy | H-R1,H-P7 | REQ-07B-28: Rodzaj i dostępne pomiary bez nowych konfiguracji. | REQ-07B-29: Możliwość zapisu ≠ kwalifikacja, Indoor i rzeczywisty GPS. | REQ-07B-30: Brak pomiaru i faktyczne konieczne działanie, bez gwarancji. | SC-07B-19, SC-07B-20, EDGE-07B-10, AC-07B-10 |
| JRN-07B-11 | Rozpoczęcie i stan | H-R1,H-R2,H-R3 | REQ-07B-31: Świadomy start, aktywny stan tylko na podstawie rzeczywistego faktu. | REQ-07B-32: Zamiar, zapis i koniec różne; bez drugiej Activity. | REQ-07B-33: Ograniczenia RIDE/NOT-06C-18 aż do końca, również w pauzie. | SC-07B-21, SC-07B-22, EDGE-07B-11, AC-07B-11 |
| JRN-07B-12 | Doświadczenie podczas jazdy | H-R2,H-X4,H-X2 | REQ-07B-34: Kluczowe pomiary, jednostki, stan; brak/zero/estymacja/nieaktualność różne. | REQ-07B-35: Czytelność słońce/noc/drgania/rękawiczki/zmęczenie, minimum interakcji. | REQ-07B-36: Bez osobistych zadań, dekoracji, nowych pól, alarmów i live kwalifikacji. | SC-07B-23, SC-07B-24, EDGE-07B-12, AC-07B-12 |
| JRN-07B-13 | Problemy rejestracji | H-R2,H-R3,H-P14 | REQ-07B-37: Tylko istotny problem zgodny z klasą/priorytetem; rzeczywisty zakres. | REQ-07B-38: Odroczyć diagnostykę i decyzje PERSONAL. | REQ-07B-39: Po końcu rewalidacja aktualności/praw/terminów, brak zmiany wyniku przez komunikat. | SC-07B-25, SC-07B-26, EDGE-07B-13, AC-07B-13 |
| JRN-07B-14 | Indoor Assurance | H-R1,H-R2,H-P3,H-O7 | REQ-07B-40: Wymagania L0/L1/L2, rzeczywisty przebieg HR dla oficjalnego indoor. | REQ-07B-41: Rzeczywiste dostępne pomiary i aktualność HR; brak oceny uczciwości live. | REQ-07B-42: Dowód, kwalifikacja, historia, odpowiedzialność odrębnie; L3 i AC-063–068 PROPOSED. | SC-07B-27, SC-07B-28, EDGE-07B-14, AC-07B-14 |
| JRN-07B-15 | Zakończenie aktywności | H-R3,H-P3 | REQ-07B-43: Koniec, zachowanie danych, synchronizacja, przetworzenie odrębnie. | REQ-07B-44: Kwalifikacja/wkład per kontekst, oczekiwanie ≠ odmowa/finalizacja. | REQ-07B-45: Metryki/braki/jednostki, bez autopublikacji lub niepotwierdzonego sukcesu. | SC-07B-29, SC-07B-30, EDGE-07B-15, AC-07B-15 |
| JRN-07B-16 | Offline, awarie i odzyskiwanie | H-R3,H-P2,H-P3,H-P13,H-X2 | REQ-07B-46: Tylko zatwierdzony offline, bez pełnego CORE offline/gwarancji. | REQ-07B-47: Ta sama Activity, brak powielonych wkładów i odtworzenia dawnych praw. | REQ-07B-48: Częściowy rezultat, niedostępność, oczekiwanie i potwierdzona utrata odrębnie. | SC-07B-31, SC-07B-32, EDGE-07B-16, AC-07B-16 |
| JRN-07B-17 | FIT/GPX i manual | H-P2,H-P3 | REQ-07B-49: Format/prawa, przyjęcie ≠ normalizacja/deduplikacja/kwalifikacja. | REQ-07B-50: Jawny manual L0, nie fizyczny GPS i nie obejście Indoor. | REQ-07B-51: Błąd, brak pomiaru, duplikat bez podstawiania zera. | SC-07B-33, SC-07B-34, EDGE-07B-17, AC-07B-17 |
| JRN-07B-18 | Historia i korekty | H-P2,H-P3,H-O8,H-P13 | REQ-07B-52: Kanoniczna Activity, pochodzenie, jednostki i braki. | REQ-07B-53: Zakres, dotknięte konteksty i rzeczywisty rezultat korekty/rewizji. | REQ-07B-54: Korekta własna ≠ oficjalna, PROGRESS lub odwołanie; brak ręcznego wyniku. | SC-07B-35, SC-07B-36, EDGE-07B-18, AC-07B-18 |
| JRN-07B-19 | Organizacje | H-P9,H-P10 | REQ-07B-55: Dopuszczona organizacja i trzy polityki niezależne od widoczności. | REQ-07B-56: Wniosek, członkostwo, udział odrębnie, brak sumowania praw. | REQ-07B-57: Opuszczenie i bieżące skutki; konto/historia niezależne. | SC-07B-37, SC-07B-38, EDGE-07B-19, AC-07B-19 |
| JRN-07B-20 | Program i uczestnictwo | H-P10,H-P5,H-P6,H-P7 | REQ-07B-58: Właściwa widoczność, AUTH, wersja, warunki i okres przed udziałem. | REQ-07B-59: Świadomy udział według istniejących warunków odrębnie od członkostwa/zgody. | REQ-07B-60: Próba, udział, kwalifikacja i wynik, zmiany tylko w zatwierdzonym procesie. | SC-07B-39, SC-07B-40, EDGE-07B-20, AC-07B-20 |
| JRN-07B-21 | Kategorie i reprezentacja | H-P10,H-O3,H-X2 | REQ-07B-61: Kategoria, okres, organizacja i reprezentacja per program. | REQ-07B-62: Wynik historyczny zachowuje przypisanie; brak domyślnej CAT. | REQ-07B-63: Konflikt chronologii lub kompetencji do właściwej eskalacji; GAP OPEN. | SC-07B-41, SC-07B-42, EDGE-07B-21, AC-07B-21 |
| JRN-07B-22 | COMPETE | H-P5,H-P10,H-P13 | REQ-07B-64: Wersja, MET, CAT, okres i kwalifikacja; niezależny filar. | REQ-07B-65: Wynik, brak/zero, tymczasowy/finalny/rewizja, remisy 1,2,2,4. | REQ-07B-66: Właściwe wyjaśnienie/odwołanie, bez GPS rywala i ręcznej korekty wyniku. | SC-07B-43, SC-07B-44, EDGE-07B-22, AC-07B-22 |
| JRN-07B-23 | COOPERATE | H-P6,H-P10,H-O6 | REQ-07B-67: Jeden główny warunek, metryka, okres, kamienie; bez AND/OR CORE. | REQ-07B-68: Wspólny postęp i własny wkład bez rankingu/publikacji/progu osób. | REQ-07B-69: Korekta bez duplikacji i fałszywego kamienia/spamu; agregat nie zawsze anonimowy. | SC-07B-45, SC-07B-46, EDGE-07B-23, AC-07B-23 |
| JRN-07B-24 | EXPLORE | H-P7,H-P3,H-P10 | REQ-07B-70: Dopuszczony GEO/EXP i dowód, brak turn-by-turn i nowej geometrii. | REQ-07B-71: Rzeczywisty GPS z dwóch źródeł; virtual/manual/indoor bez fizycznego dowodu nie zalicza; CAL kandydaci. | REQ-07B-72: Brak dowodu/ocena/zaliczenie, unikalność i ochrona GPS, brak ręcznej wizyty. | SC-07B-47, SC-07B-48, EDGE-07B-24, AC-07B-24 |
| JRN-07B-25 | PROGRESS | H-P8,H-P2,H-P3 | REQ-07B-73: Prywatne niezależne cele, jeden warunek każdy, effective_start i okres; bez retroaktywności/finalizacji. | REQ-07B-74: MET/REG/CFG, brak/zero, agregacja przed zaokrągleniem, L0 i czas, brak rankingu. | REQ-07B-75: Dopuszczona korekta osobistego postępu z historią i prywatnością; bez planu treningowego/Score/nagród. | SC-07B-49, SC-07B-50, EDGE-07B-25, AC-07B-25 |
| JRN-07B-26 | Pomoc i wyjaśnienia | H-P13,H-P14,H-O9,H-X1 | REQ-07B-76: Komunikaty/preferencje/pomoc/prawa niezależne; rozróżnić fakty doręczenia i retencji. | REQ-07B-77: Przedmiot, stan i zakres; zgłoszenie/sygnał/niekwalifikacja/rozstrzygnięcie/wykonanie różne. | REQ-07B-78: Właściwe odwołanie i zweryfikowane prawa osoby, ochrona dowodu/tożsamości, bez nowych SLA. | SC-07B-51, SC-07B-52, EDGE-07B-26, AC-07B-26 |

### 7.3. PRODUCT-07C

| Decyzja źródłowa | Temat | Rodziny H (zbiorczo) | Obowiązek 1 | Obowiązek 2 | Obowiązek 3 | Zachowana rodzina dowodów NOT RUN |
| --- | --- | --- | --- | --- | --- | --- |
| JRN-07C-01 | Kontekst organizacyjny | H-O1,H-X1,H-X3 | REQ-07C-01: Jawna organizacja/program/cykl bez ujawniania chronionych obiektów. | REQ-07C-02: Zmiana wymaga ponownej oceny praw i wersji, bez przeniesienia. | REQ-07C-03: Niejasny kontekst blokuje skutek, bezpieczna droga ustalenia zakresu. | SC-07C-01, SC-07C-02, EDGE-07C-01, AC-07C-01 |
| JRN-07C-02 | Dostępność czynności | H-O1,H-X1,H-X3 | REQ-07C-04: Czynność z kompetencji, nie persony/urządzenia/klubu. | REQ-07C-05: Wyjaśnienie ograniczeń bez wycieku, brak danych różny od braku prawa. | REQ-07C-06: Rewalidacja przed skutkiem; przycisk nie jest autoryzacją. | SC-07C-03, SC-07C-04, EDGE-07C-02, AC-07C-02 |
| JRN-07C-03 | Urządzenia | H-O4,H-O5,H-O7,H-O8,H-O9,H-X4,H-R2 | REQ-07C-07: Złożone zadania desktop-first, wspólne natężenia, dostępność i ujawnianie stopniowe. | REQ-07C-08: Mobilne czynności bez obejścia kompetencji, skutku i potwierdzeń, brak parytetu. | REQ-07C-09: RIDE minimum uwagi, PERSONAL mobile-first, bez wymuszania operacji podczas zapisu. | SC-07C-05, SC-07C-06, EDGE-07C-03, AC-07C-03 |
| JRN-07C-04 | Aktywacja organizacji | H-P9,H-O2 | REQ-07C-10: Zgłaszający poznaje wymagane dane; konto niezależne. | REQ-07C-11: Przyjęcie, decyzja i aktywacja odrębnie, brak samozatwierdzenia. | REQ-07C-12: Bezpieczny status odmowy/oczekiwania i dalsza droga. | SC-07C-07, SC-07C-08, EDGE-07C-04, AC-07C-04 |
| JRN-07C-05 | Odpowiedzialność | H-O1,H-O2,H-X3 | REQ-07C-13: Przypisanie per organizacja/program, rola i obowiązek różne. | REQ-07C-14: Zmiana tylko przy właściwej kompetencji/podstawie, bez samonadawania. | REQ-07C-15: Faktyczne przypisanie, nie zamiar; dopuszczona historia. | SC-07C-09, SC-07C-10, EDGE-07C-05, AC-07C-05 |
| JRN-07C-06 | Utrata odpowiedzialności | H-O2,H-O1,H-P13,H-X1 | REQ-07C-16: Dotknięte obowiązki i aktualna kompetencja, brak dawnego dostępu. | REQ-07C-17: Brak następcy → nierozstrzygnięcie lub właściwe przekazanie. | REQ-07C-18: Prawa osoby/konto/historia i niezależne procesy nie zależą od następcy. | SC-07C-11, SC-07C-12, EDGE-07C-06, AC-07C-06 |
| JRN-07C-07 | Członkostwo | H-O3,H-P9 | REQ-07C-19: Polityka i aktualny stan odrębne od widoczności. | REQ-07C-20: Źródłowe przejścia i wyjątki bez dodatkowej akceptacji. | REQ-07C-21: Odejście nie kasuje konta/historii ani nie nadaje cudzych praw. | SC-07C-13, SC-07C-14, EDGE-07C-07, AC-07C-07 |
| JRN-07C-08 | Uczestnictwo | H-O3,H-P10 | REQ-07C-22: Członkostwo, Participation/Enrollment, okres i wersja odrębnie. | REQ-07C-23: Faktyczne warunki i akceptacje, brak zgody z odczytu. | REQ-07C-24: Odmowa udziału nie usuwa członkostwa ani niezależnego udziału. | SC-07C-15, SC-07C-16, EDGE-07C-08, AC-07C-08 |
| JRN-07C-09 | Kategorie, reprezentacja i transfery | H-O3,H-P10,H-O7 | REQ-07C-25: CAT, reprezentacja, okres i wersja w dopuszczonym zakresie. | REQ-07C-26: Historyczne ContributionAttribution i czas [start,end), START_TIME; warianty TARGET poza CORE. | REQ-07C-27: Konflikt chronologii do oceny, brak tie-breakera. | SC-07C-17, SC-07C-18, EDGE-07C-09, AC-07C-09 |
| JRN-07C-10 | Tworzenie programu | H-O4,H-O5,H-P8 | REQ-07C-28: Cel i zatwierdzony TPL przed konfiguracją. | REQ-07C-29: Roboczy ≠ opublikowany, brak TPL blokuje publikację. | REQ-07C-30: TPL-06 prywatny; wydarzenie bez wyniku bez sztucznego cyklu. | SC-07C-19, SC-07C-20, EDGE-07C-10, AC-07C-10 |
| JRN-07C-11 | Konfiguracja programu | H-O4,H-O5 | REQ-07C-31: MET/REG/CAT/CFG/GEO/EXP/czas/PAR wynikają z TPL i wersji. | REQ-07C-32: LOCKED/RESTRICTABLE/OVERRIDABLE/INHERITED wyjaśnione bez obejścia. | REQ-07C-33: Brak podstawy/parametru blokuje; bez MET-09, AND/OR CORE i nowych progów. | SC-07C-21, SC-07C-22, EDGE-07C-11, AC-07C-11 |
| JRN-07C-12 | Współorganizacja | H-O1,H-O4,H-O5 | REQ-07C-34: Jeden organizator wiodący i przypisany zakres współorganizatorów. | REQ-07C-35: Właściwy program, aktualna wersja, własna odpowiedzialność; brak przejęcia cudzych danych. | REQ-07C-36: Konflikt zakresu/wersji do istniejącej procedury bez arbitralnego scalenia. | SC-07C-23, SC-07C-24, EDGE-07C-12, AC-07C-12 |
| JRN-07C-13 | Kontrola publikacji | H-O5,H-O4,H-X3 | REQ-07C-37: TPL/PAR, wersja, udział, czas, kwalifikacja, prawa i rozliczenie gdy wymagane. | REQ-07C-38: Braki i skutek; tylko źródłowe potwierdzenia, bez dodatkowej dwuosobowej akceptacji. | REQ-07C-39: Rewalidacja wersji/praw/podstawy; sukces tylko faktycznie skuteczny. | SC-07C-25, SC-07C-26, EDGE-07C-13, AC-07C-13 |
| JRN-07C-14 | Zmiany po publikacji | H-O5,H-P10,H-P14 | REQ-07C-40: Opublikowana RuleSetVersion i chwila skuteczności, właściwa podstawa. | REQ-07C-41: Redakcyjna vs zmiana zasad/praw, ponowne akceptacje, komunikat ≠ akceptacja. | REQ-07C-42: Historia i wynik chronione, bez wstecznej edycji; 06C. | SC-07C-27, SC-07C-28, EDGE-07C-14, AC-07C-14 |
| JRN-07C-15 | Monitoring | H-O6,H-P5,H-P6,H-P7,H-P8 | REQ-07C-43: COMPETE MET/CAT/remisy/agregacja; COOPERATE wariant A i niezależne wkłady. | REQ-07C-44: EXPLORE rzeczywiste odwiedziny; brak prywatnego PROGRESS w OPERATIONS. | REQ-07C-45: Jedna Activity, niezależne kwalifikacje; bez Score, nowych MET i sztucznego cyklu. | SC-07C-29, SC-07C-30, EDGE-07C-15, AC-07C-15 |
| JRN-07C-16 | Informacje operacyjne i partnerskie | H-O6,H-X5 | REQ-07C-46: Dopuszczony cel, zakres i widoczność, partner nie jest rolą. | REQ-07C-47: Agregat bez wycieku różnicą/małą grupą; kanoniczna arytmetyka bez zmian. | REQ-07C-48: Bez nowego BI, eksportu, akt i świadczeń; raport nie jest dowodem anonimizacji. | SC-07C-31, SC-07C-32, EDGE-07C-16, AC-07C-16 |
| JRN-07C-17 | Kwalifikacja | H-O7,H-P3,H-O9 | REQ-07C-49: Przyjęcie/przetworzenie/integralność/kwalifikacja/wkład odrębnie. | REQ-07C-50: Podstawa, HR L1/L2 i fizyczny GPS z dopuszczonych źródeł; brak ręcznego wyniku. | REQ-07C-51: Podejrzenie, błąd, niekwalifikacja, naruszenie różne; właściwa procedura. | SC-07C-33, SC-07C-34, EDGE-07C-17, AC-07C-17 |
| JRN-07C-18 | Dowody sportowe | H-O7,H-O9,H-X5 | REQ-07C-52: Cel, aktualna kompetencja, podstawa i minimum; udział ≠ pełne GPS/HR. | REQ-07C-53: Wyjaśnienie z dopuszczoną podstawą bez zbędnych danych lub pełnych akt. | REQ-07C-54: Niepełny dowód/niepewność/fakt odrębne; utrata prawa wymaga oceny; bez nowych progów/retencji. | SC-07C-35, SC-07C-36, EDGE-07C-18, AC-07C-18 |
| JRN-07C-19 | Zakres skutków | H-O7,H-O8,H-O9,H-X3 | REQ-07C-55: Lokalny skutek w konkretnym kontekście, nie automatycznie globalny. | REQ-07C-56: Globalny problem oceniany w zależnych kontekstach bez kopiowania praw. | REQ-07C-57: Kwalifikacja, konsekwencja i FINALIZED odrębnie; proporcjonalność i istniejące środki, bez taryfikatora. | SC-07C-37, SC-07C-38, EDGE-07C-19, AC-07C-19 |
| JRN-07C-20 | Przygotowanie rozliczenia | H-O8,H-O6 | REQ-07C-58: SettlementCycle, okna, wersja, podstawa i stan danych/spraw. | REQ-07C-59: 8 warunków 04E i dopuszczone wyjaśnienia; brak dowodu ≠ gotowość. | REQ-07C-60: Gotowość ≠ finalizacja/świadczenie; brak ręcznego wyniku/sztucznego cyklu. | SC-07C-39, SC-07C-40, EDGE-07C-20, AC-07C-20 |
| JRN-07C-21 | Finalizacja | H-O8,H-X3 | REQ-07C-61: Warunki 04E i aktualna kompetencja; bez dodatkowej ręcznej akceptacji, jeśli automat dopuszczony. | REQ-07C-62: Oficjalny wynik z wersją i faktycznym skutkiem; tymczasowy ≠ FINALIZED. | REQ-07C-63: Świadczenie osobno; spór blokuje tylko dotknięty zakres przy wykazanej niezależności. | SC-07C-41, SC-07C-42, EDGE-07C-21, AC-07C-21 |
| JRN-07C-22 | Korekta wyniku | H-O8,H-O9,H-P3,H-P8 | REQ-07C-64: Podstawa 04E, kompetencja, wersja i wpływ przed korektą. | REQ-07C-65: Rewizja zamiast nadpisania FINALIZED, historia i uzasadnienie/komunikacja. | REQ-07C-66: Prywatna korekta/świadczenie odrębnie, bez prywatnego cyklu lub automatycznego cofnięcia świadczenia. | SC-07C-43, SC-07C-44, EDGE-07C-22, AC-07C-22 |
| JRN-07C-23 | Operacje zbiorcze | H-O8,H-O10,H-X3 | REQ-07C-67: Dotknięte zakresy, aktualne prawa, wersje i działania per zakres. | REQ-07C-68: Wykonane/niewykonane/nierozstrzygnięte oddzielnie. | REQ-07C-69: Ponowienie tylko właściwego niewykonanego skutku, bez duplikacji i odtworzenia dostępu. | SC-07C-45, SC-07C-46, EDGE-07C-23, AC-07C-23 |
| JRN-07C-24 | Zgłoszenia | H-O9,H-P13 | REQ-07C-70: Przedmiot, kategoria, priorytet i kompetencja; nie każda sprawa SettlementCase. | REQ-07C-71: Przyjęcie/ocena/rozstrzygnięcie/wykonanie, deduplikacja i nowy dowód; nadużycie nie odcina automatycznie pomocy. | REQ-07C-72: Dopuszczone uzasadnienie i status; priorytet sprawy ≠ komunikatu. | SC-07C-47, SC-07C-48, EDGE-07C-24, AC-07C-24 |
| JRN-07C-25 | Konflikt interesów i odwołania | H-O9,H-O7,H-P13 | REQ-07C-73: Właściwa kompetencja, konflikt, minimalne przekazanie. | REQ-07C-74: Istniejąca procedura/terminy/podstawa, bez nowych instancji/SLA. | REQ-07C-75: Brak niezależnego rozpatrzenia = nierozstrzygnięte i eskalacja, bez nieuprawnionego śladu. | SC-07C-49, SC-07C-50, EDGE-07C-25, AC-07C-25 |
| JRN-07C-26 | Incydenty i przywracanie | H-O10,H-P2,H-P13 | REQ-07C-76: Problem lub jawna niepewność, zakres i ograniczenia, CORE niezależny. | REQ-07C-77: Rzeczywisty dowód przywrócenia i aktualne prawa; kopia nie odtwarza cofniętych praw/danych. | REQ-07C-78: Próba/częściowa/potwierdzona naprawa odrębnie; bez SLA/RPO/RTO. | SC-07C-51, SC-07C-52, EDGE-07C-26, AC-07C-26 |
| JRN-07C-27 | Aktualne prawa do danych | H-P12,H-O1,H-O7,H-O10,H-X5 | REQ-07C-79: Cztery osie, odczyt ≠ każde użycie. | REQ-07C-80: Rewalidacja przy odczycie/ujawnieniu/skutku/ponowieniu, cofnięcie blokuje użycie. | REQ-07C-81: Retencja/podstawa/cel i ochrona cache/linków/podglądów/śladu, bez nowych okresów i eksportu. | SC-07C-53, SC-07C-54, EDGE-07C-27, AC-07C-27 |
| JRN-07C-28 | Prawa osoby | H-P13,H-O10,H-O9 | REQ-07C-82: Właściwy podmiot i weryfikacja, także bez członkostwa. | REQ-07C-83: Przyjęcie/ocena/wykonanie/wyjątek odrębnie; spór nie wstrzymuje automatycznie wszystkich praw. | REQ-07C-84: Dane własne bez cudzych, brak sportowego eksportu/niezwalidowanej retencji/automatycznego kasowania. | SC-07C-55, SC-07C-56, EDGE-07C-28, AC-07C-28 |
| JRN-07C-29 | Komunikacja | H-P14,H-R2,H-O5,H-O9 | REQ-07C-85: Istniejące klasy/priorytety/kanały, wersja i odbiorca; brak grantu przez komunikat. | REQ-07C-86: Deduplikacja, preferencje, minimum; ograniczenia RIDE również w pauzie. | REQ-07C-87: Rozróżnić sześć faktów 06C; wysłanie ≠ doręczenie, bez nowej kampanii. | SC-07C-57, SC-07C-58, EDGE-07C-29, AC-07C-29 |
| JRN-07C-30 | Ślad operacji | H-O10,H-O8,H-O9,H-X3 | REQ-07C-88: Przedmiot, wykonawca/proces, czas, podstawa, wersja, zakres, skutek jeśli właściwe. | REQ-07C-89: Ślad nie daje prawa do surowego dowodu/bezterminowego archiwum, retencja 06B. | REQ-07C-90: Niepowodzenie/częściowość/brak podstawy nie sukces; zakres i uzasadnienie bez nowej dwuosobowej akceptacji. | SC-07C-59, SC-07C-60, EDGE-07C-30, AC-07C-30 |

### 7.4. PRODUCT-07D

| Decyzja źródłowa | Temat | Rodziny H (zbiorczo) | Obowiązek 1 | Obowiązek 2 | Obowiązek 3 | Zachowana rodzina dowodów NOT RUN |
| --- | --- | --- | --- | --- | --- | --- |
| IA-07D-01 | Organizacja nawigacji | H-X1,H-P1,H-R1,H-O1 | REQ-07D-01: Trzy konteksty istniejących zadań, nie tabele techniczne. | REQ-07D-02: Jedno konto, przejścia tylko uprawnione. | REQ-07D-03: Ślad TASK/FLOW i zakresu; nieznane nieaktywne. | SC-07D-01, SC-07D-02, EDGE-07D-01, AC-07D-01 |
| IA-07D-02 | Hierarchia informacji | H-X1,H-X2,H-X3 | REQ-07D-04: Kategoria/lista gdy potrzebna/szczegół/czynność. | REQ-07D-05: Fakt, kontekst i decyzja przed szczegółem. | REQ-07D-06: Alternatywne wejścia do tej samej rzeczy, bez kopii. | SC-07D-03, SC-07D-04, EDGE-07D-02, AC-07D-02 |
| IA-07D-03 | Miejsce startowe | H-P1,H-P4 | REQ-07D-07: Neutralne zadania poza zapisem, bez obowiązkowego filaru. | REQ-07D-08: Wyróżnienie celu nie ukrywa innych ani CORE. | REQ-07D-09: Dzisiaj bez feedu/rekomendacji/nowego stanu sportowego. | SC-07D-05, SC-07D-06, EDGE-07D-03, AC-07D-03 |
| IA-07D-04 | Nawigacja PERSONAL | H-P1,H-P2,H-P4,H-P9,H-P11,H-P13,H-P14 | REQ-07D-10: Pięć zatwierdzonych miejsc głównych. | REQ-07D-11: Bezpośredni start niezależnie od członkostwa. | REQ-07D-12: Niezależne wejścia komunikatów/pomocy/praw osoby. | SC-07D-07, SC-07D-08, EDGE-07D-04, AC-07D-04 |
| IA-07D-05 | Powrót w aplikacji | H-X1,H-R2,H-O1 | REQ-07D-13: Dozwolony zakres i rozpoznawalny punkt wejścia. | REQ-07D-14: Ponowna kontrola praw, wersji i kontekstu. | REQ-07D-15: Bezpieczny nadrzędny cel, bez ukrytego skutku. | SC-07D-09, SC-07D-10, EDGE-07D-05, AC-07D-05 |
| IA-07D-06 | Wejście RIDE | H-R1,H-R2,H-P1 | REQ-07D-16: Bezpośredni start → przygotowanie. | REQ-07D-17: Pomiary i wymagania przed startem, bez gwarancji kwalifikacji. | REQ-07D-18: Trwający zapis → powrót do tej samej sesji. | SC-07D-11, SC-07D-12, EDGE-07D-06, AC-07D-06 |
| IA-07D-07 | Nawigacja podczas rejestracji | H-R2,H-X2 | REQ-07D-19: Stan, dostępne pomiary, niezbędne czynności. | REQ-07D-20: Również w pauzie bez rozpraszających zadań PERSONAL/OPERATIONS. | REQ-07D-21: Brak/zero/nieaktualność różne, brak dekoracji i alarmów. | SC-07D-13, SC-07D-14, EDGE-07D-07, AC-07D-07 |
| IA-07D-08 | Problemy rejestracji | H-R2,H-R3,H-P14 | REQ-07D-22: Istotny problem i rzeczywisty zakres według NOT-06C-18. | REQ-07D-23: Tylko konieczna czynność, diagnostyka odroczona. | REQ-07D-24: Po końcu ponowna ocena aktualności/praw, problem ≠ kwalifikacja. | SC-07D-15, SC-07D-16, EDGE-07D-08, AC-07D-08 |
| IA-07D-09 | Zakończenie rejestracji | H-R3,H-P3 | REQ-07D-25: Koniec, zachowanie, synchronizacja, przetworzenie i kwalifikacja oddzielnie. | REQ-07D-26: PERSONAL po rzeczywistym końcu, oczekiwanie jawne. | REQ-07D-27: Jedna Activity i właściwe wyniki, bez autopublikacji. | SC-07D-17, SC-07D-18, EDGE-07D-09, AC-07D-09 |
| IA-07D-10 | Powrót do aktywności | H-R2,H-R3,H-X1 | REQ-07D-28: Odnajdywalny istniejący zapis po wznowieniu interfejsu. | REQ-07D-29: Zmiana widoku ≠ zakończenie. | REQ-07D-30: Niepotwierdzony stan → odzyskiwanie, bez automatycznego restartu. | SC-07D-19, SC-07D-20, EDGE-07D-10, AC-07D-10 |
| IA-07D-11 | Dostęp do filarów | H-P4,H-P5,H-P6,H-P7,H-P8 | REQ-07D-31: Cztery równorzędne miejsca pod wspólnym obszarem. | REQ-07D-32: Bezpośrednie wejścia nie zmieniają praw. | REQ-07D-33: Samodzielne zadania CORE każdego filaru. | SC-07D-21, SC-07D-22, EDGE-07D-11, AC-07D-11 |
| IA-07D-12 | Prezentacja motywacji | H-P1,H-P4,H-X1 | REQ-07D-34: Opcjonalna motywacja ≠ rola/segmentacja/grant. | REQ-07D-35: Wyróżnienie celu bez ukrywania pozostałych. | REQ-07D-36: Zmiana motywacji bez zmian zgód/historii/członkostwa/kwalifikacji. | SC-07D-23, SC-07D-24, EDGE-07D-12, AC-07D-12 |
| IA-07D-13 | Historia | H-P2,H-P3,H-P5,H-P6,H-P7,H-P8 | REQ-07D-37: Jedna historia i jedna Activity. | REQ-07D-38: Filar odsyła do szczegółu i właściwej kwalifikacji, bez kopii. | REQ-07D-39: Korekta z rewizją, historycznym przypisaniem i niezależnymi skutkami. | SC-07D-25, SC-07D-26, EDGE-07D-13, AC-07D-13 |
| IA-07D-14 | Dodawanie aktywności | H-P2,H-P12 | REQ-07D-40: Wspólna intencja dodania ze źródeł CORE. | REQ-07D-41: FIT/GPX i manual zachowują pochodzenie, warunki i kwalifikację. | REQ-07D-42: CONNECT warunkowy i oddzielony. | SC-07D-27, SC-07D-28, EDGE-07D-14, AC-07D-14 |
| IA-07D-15 | Wyniki kwalifikacji | H-P3,H-P10,H-O7,H-X1 | REQ-07D-43: Dopuszczone kwalifikacje per program/cel właściciela. | REQ-07D-44: Zapis, przetworzenie, kwalifikacja i finalizacja różne. | REQ-07D-45: Link z wyniku nie daje prawa do chronionego dowodu. | SC-07D-29, SC-07D-30, EDGE-07D-15, AC-07D-15 |
| IA-07D-16 | Prywatny PROGRESS | H-P8,H-P2,H-P3,H-X5 | REQ-07D-46: Własne cele/statystyki bez obowiązkowego klubu. | REQ-07D-47: Bez widoku publicznego lub operacyjnej klasyfikacji. | REQ-07D-48: Linki z historii i PROGRESS z kontrolą własności/podstawy, bez finalizacji. | SC-07D-31, SC-07D-32, EDGE-07D-16, AC-07D-16 |
| IA-07D-17 | Organizacje | H-P9,H-X1 | REQ-07D-49: Dopuszczona informacja i własne członkostwo. | REQ-07D-50: Polityka członkostwa niezależna od widoczności. | REQ-07D-51: Uczestnik nie wchodzi automatycznie do OPERATIONS. | SC-07D-33, SC-07D-34, EDGE-07D-17, AC-07D-17 |
| IA-07D-18 | Programy sportowe | H-P10,H-P4,H-P9 | REQ-07D-52: Dopuszczony program z filaru lub organizacji. | REQ-07D-53: Ta sama wersja i znaczenie w obu drogach. | REQ-07D-54: Warunki i informacje nie zależą od wejścia. | SC-07D-35, SC-07D-36, EDGE-07D-18, AC-07D-18 |
| IA-07D-19 | Członkostwo i uczestnictwo | H-P9,H-P10,H-O3 | REQ-07D-55: Członkostwo odrębne od Participation/Enrollment i okresu. | REQ-07D-56: Czynność członkowska nie zastępuje udziału/zgody. | REQ-07D-57: Powiązanie nawigacyjne bez zmiany drugiego faktu. | SC-07D-37, SC-07D-38, EDGE-07D-19, AC-07D-19 |
| IA-07D-20 | Kategorie i reprezentacja | H-P10,H-O3 | REQ-07D-58: CAT i reprezentacja per udział, okres i zasady. | REQ-07D-59: Historia jawnie historyczna, nie nadpisana bieżącym klubem. | REQ-07D-60: Konflikt chronologii do właściwej oceny, brak nowej reguły transferu. | SC-07D-39, SC-07D-40, EDGE-07D-20, AC-07D-20 |
| IA-07D-21 | Wejście OPERATIONS | H-O1,H-O2,H-P9,H-X1 | REQ-07D-61: Tylko istniejąca kompetencja per zadanie. | REQ-07D-62: Osobiste zgłoszenie odrębne od uprawnionej aktywacji. | REQ-07D-63: Jawny lokalny/globalny zakres bez uniwersalnego dostępu. | SC-07D-41, SC-07D-42, EDGE-07D-21, AC-07D-21 |
| IA-07D-22 | Zmiana organizacji | H-O1,H-X1,H-X3 | REQ-07D-64: Rozpoznać docelową organizację i zadanie przed zmianą. | REQ-07D-65: Rewalidacja praw/wersji/zakresu, bez przeniesienia chronionych filtrów. | REQ-07D-66: Bez przeniesienia niezakończonego działania i niejawnego zatwierdzenia. | SC-07D-43, SC-07D-44, EDGE-07D-22, AC-07D-22 |
| IA-07D-23 | Struktura OPERATIONS | H-O1,H-O2,H-O4,H-O7,H-O8,H-O9,H-O10 | REQ-07D-67: Grupowanie według pracy/odpowiedzialności. | REQ-07D-68: Jawny zakres, wersja, podstawa i skutek. | REQ-07D-69: Rozliczenia/sprawy/administracja mają odrębne warunki, bez sztucznych cykli. | SC-07D-45, SC-07D-46, EDGE-07D-23, AC-07D-23 |
| IA-07D-24 | Utrata kompetencji | H-X1,H-O1,H-P13 | REQ-07D-70: Nie odtwarzać chronionych danych przez powrót/link. | REQ-07D-71: Blokować dotknięty skutek, bezpieczna dalsza droga. | REQ-07D-72: Niezależne konto/prawa/zadania pozostają, bez automatycznego zastępstwa. | SC-07D-47, SC-07D-48, EDGE-07D-24, AC-07D-24 |
| IA-07D-25 | Złożone czynności operacyjne | H-X3,H-O4,H-O5,H-O7,H-O8,H-O9,H-O10 | REQ-07D-73: Zakres, podstawa, wersja, warunki i skutek przed szczegółami. | REQ-07D-74: Ponowna kontrola kompetencji i wyłącznie wymagane potwierdzenia. | REQ-07D-75: Przyjęcie/wykonanie/częściowość/brak dowodu rozdzielone; bez duplikacji. | SC-07D-49, SC-07D-50, EDGE-07D-25, AC-07D-25 |
| IA-07D-26 | Pomoc i prawa osoby | H-P13,H-O10,H-X1 | REQ-07D-76: Pomoc i prawa niezależne od klubu/profilu/CONNECT. | REQ-07D-77: Właściwa procedura z zadania bez cudzych danych. | REQ-07D-78: Zweryfikowana droga bez konta; bez SLA i bezwarunkowego eksportu. | SC-07D-51, SC-07D-52, EDGE-07D-26, AC-07D-26 |
| IA-07D-27 | Komunikaty | H-P14,H-R2,H-X1 | REQ-07D-79: Osobiste miejsce i dopuszczone linki. | REQ-07D-80: Klasy/priorytety/kanały/preferencje/retencja/deduplikacja 06C. | REQ-07D-81: W zapisie tylko istotne dopuszczone informacje, rewalidacja po odroczeniu. | SC-07D-53, SC-07D-54, EDGE-07D-27, AC-07D-27 |
| IA-07D-28 | Odnośniki | H-X1,H-P14,H-O1 | REQ-07D-82: Link to miejsce, nie dowód prawa lub wykonania. | REQ-07D-83: Kontrola przed ujawnieniem i ponownie przed skutkiem. | REQ-07D-84: Nieważny cel → bezpieczne miejsce i minimalny komunikat bez wycieku istnienia. | SC-07D-55, SC-07D-56, EDGE-07D-28, AC-07D-28 |
| IA-07D-29 | Informacje niedostępne | H-X1,H-X2,H-X5 | REQ-07D-85: Pusto/brak pomiaru/oczekiwanie/błąd/niedostępność/brak prawa w bezpiecznym zakresie. | REQ-07D-86: Nie ujawniać chronionych nazw, liczności, podglądów i istnienia. | REQ-07D-87: Brak podstawy/AUTH niezweryfikowane = BLOCKED/NOT VERIFIED dla skutku. | SC-07D-57, SC-07D-58, EDGE-07D-29, AC-07D-29 |
| IA-07D-30 | Spójność między urządzeniami | H-X4,H-R2,H-O1 | REQ-07D-88: Mobile-first sportowiec, desktop-first złożone operacje; wspólne znaczenie. | REQ-07D-89: Jedna tożsamość/dwa natężenia, RIDE bez dekoracji, OPERATIONS precyzyjne. | REQ-07D-90: Mobilne bez obejścia praw/parytetu, status nie tylko kolor/gest/animacja. | SC-07D-59, SC-07D-60, EDGE-07D-30, AC-07D-30 |

## 8. Alokacja 32 zatwierdzonych DS-07E (MX-07E-01 — szkic E2)

Wariant B wszystkich decyzji zatwierdzony w bieżącym mandacie. Poniższe obowiązki są planem realizacji decyzji, a nie nowym głosowaniem, nowym zakresem produktu lub finalnymi REQ-07E.

| DS-07E | Temat | Rodziny | Planowany dowód projektowy |
| --- | --- | --- | --- |
| 01 | Charakter marki | H-X4 | Jeden wspólny język sportowy, dwa natężenia; próbka porównawcza w E3. |
| 02 | Zakres pixel art | H-P4,H-P3,H-P5,H-P6,H-P7,H-P8,H-R2,H-X4 | Ilustracje/odznaki tylko w zatwierdzonej funkcji; statyczne ikony w RIDE. |
| 03 | Typografia | H-R2,H-X4,H-X2 | Czytelne cyfry i jednostki, krój dekoracyjny tylko poza danymi użytkowymi. |
| 04 | Paleta | H-X4,H-X2 | Wspólna marka i semantyczne tokeny; znaczenie niezależne od koloru. |
| 05 | Motywy | H-X4,H-R2 | Jasny i ciemny; nie narzucać niezatwierdzonego mechanizmu automatycznej zmiany. |
| 06 | Animacje | H-X4,H-R2,H-P3 | Redukcja ruchu; żadnej dekoracji przez cały zapis, również pauzę. |
| 07 | Assety | H-X4 | Wzorzec kolarza i odznaki; PixelLab kandydat, porównanie licencji i spójności w E3. |
| 08 | Układ licznika | H-R2 | Stałe położenie, hierarchia, duże liczby, stan i jednostki. |
| 09 | Gęstość danych | H-R2,H-X2 | Pola krytyczne na pierwszym planie, pozostałe bez rozpraszania. |
| 10 | Outdoor/indoor | H-R1,H-R2,H-R3 | Wspólny wzorzec z wariantami rzeczywiście dostępnych pomiarów. |
| 11 | Interakcja w zapisie | H-R2,H-X3 | Minimum dużych i przewidywalnych elementów, bez nowych operacji. |
| 12 | Pauza | H-R2,H-R3 | Ograniczenia do faktycznego końca rejestracji. |
| 13 | Problemy zapisu | H-R2,H-R3,H-P14 | NOT-06C-18, minimalny komunikat i potrzebna czynność. |
| 14 | Zakończenie | H-R3,H-P3 | Fakty końca/zachowania/synchronizacji/przetworzenia/kwalifikacji rozdzielone. |
| 15 | Dzisiaj | H-P1,H-P4 | Neutralny start i bezpośrednia jazda, bez globalnego rankingu. |
| 16 | Fizyczna nawigacja | H-X1,H-P1,H-P2,H-P4,H-P9,H-P11 | Pięć miejsc i wzorzec kontekstowy, niezależne wejścia; wybór formy w E4. |
| 17 | Równorzędność filarów | H-P4,H-P5,H-P6,H-P7,H-P8 | Wspólna ranga wizualna, kontekstowe wyróżnienie nie marginalizuje innych. |
| 18 | PROGRESS | H-P8,H-X5 | Prywatny cel i statystyki, bez widoku organizatora. |
| 19 | Historia | H-P2,H-P3 | Kanoniczna Activity, niezależne kwalifikacje i rewizje. |
| 20 | Wizualizacja danych | H-P3,H-P8,H-O6,H-X2 | Czytelne wykresy, podsumowanie przed szczegółem, bez dekoracji zasłaniającej dane. |
| 21 | OPERATIONS | H-O1,H-O2,H-O3,H-O4,H-O5,H-O6,H-O7,H-O8,H-O9,H-O10 | Desktop-first złożone, lista/szczegół/panel kontekstowy, mobilne w dopuszczonym zakresie. |
| 22 | Widoczność organizacji | H-O1,H-X3 | Jawna organizacja/program/cykl lub zakres globalny, przed działaniem i odczytem skutku. |
| 23 | Zmiana kontekstu | H-O1,H-X1,H-X3 | Izolacja danych, filtrów, niezatwierdzonych działań; rewalidacja. |
| 24 | Istotne czynności | H-X3,H-O5,H-O8,H-O9,H-O10 | Zakres, wersja, podstawa i skutek, wyłącznie wymagane potwierdzenia. |
| 25 | Utrata kompetencji | H-X1,H-O1,H-P13 | Bez chronionej treści po utracie praw, bezpieczny powrót i niezależne prawa. |
| 26 | Dostępność | H-X4,H-X2 | Kontrast, czytelność, tekstowe statusy, fokus i redukcja ruchu; mierzalne kryteria w E5/E6. |
| 27 | Responsywność | H-X4 | Adaptacja do zadania i urządzenia, bez parytetu wszystkich operacji. |
| 28 | Design system | H-X1,H-X2,H-X3,H-X4,H-X5 | Wspólne tokeny i komponenty, warianty, stany i reguły użycia w E5. |
| 29 | Stany interfejsu | H-X2,H-X1,H-X3 | Katalog stanów i bezpiecznych ograniczeń; rzeczywisty stan przed dekoracją. |
| 30 | Prywatność/prawa | H-P12,H-P13,H-O10,H-X5 | Cztery osie, kontrola danych i niezależne drogi praw osoby. |
| 31 | Zakres makiet | H-R1–H-R3,H-P1–H-P14,H-O1–H-O10,H-X1–H-X5 | 40 FLOW i 39 NAV rozliczone przez widoki/komponenty/stany, nie jeden ekran per NAV. |
| 32 | Zakres prototypów | H-R1–H-R3,H-P1–H-P14,H-O1–H-O10,H-X1–H-X5 | P1–P6, krytyczne/alternatywne/błędne przebiegi, pełne rozliczenie źródeł w E7/E8. |

## 9. Przekrojowe polityki 06A–F (MX-07E-11 — inwentaryzacja wstępna)

Źródło: v2.15 A §3, zachowane powiązania 101 decyzji z DOM/SC/EDGE/AC, oraz v2.19 A MX-07D-09/10. Poniżej każdy identyfikator polityki otrzymuje wstępną alokację tematyczną do rodzin H; nie jest to ponowna weryfikacja wszystkich DOM ani udowodnienie pokrycia. I oznacza, że realizacja zależy od istniejącego mechanizmu, a nie od samego interfejsu; D oznacza bezpośrednią potrzebę prezentacji/interakcji w E2, nie wykonanie normy. W szczególności nie zmieniać polityk retencji, prawa i zakresu AUTH.

### PRIV-06A

| Polityka źródłowa | Temat | Rodziny H | Typ E2 |
| --- | --- | --- | --- |
| PRIV-06A-01 | Domyślna prywatność konta | H-P11,H-P12 | D |
| PRIV-06A-02 | Granularność widoczności | H-P12,H-P3 | D |
| PRIV-06A-03 | Prywatne aktywności w oficjalnych programach | H-P3,H-P10,H-O7 | D |
| PRIV-06A-04 | Cele wykorzystania danych | H-P12,H-X5 | D |
| PRIV-06A-05 | Historia i cele osobiste | H-P8,H-P3 | D |
| PRIV-06A-06 | Ochrona GPS | H-P7,H-P3,H-O7 | D |
| PRIV-06A-07 | Prywatność eksploracji | H-P7,H-X5 | D |
| PRIV-06A-08 | Członkostwo, uczestnictwo, reprezentacja | H-P9,H-P10,H-O3 | D |
| PRIV-06A-09 | Widoczność oficjalnych wyników | H-P5,H-O6 | D |
| PRIV-06A-10 | Agregaty i dane pochodne | H-P6,H-O6,H-X5 | I |
| PRIV-06A-11 | Dostęp administracyjny i weryfikacyjny | H-O1,H-O7,H-O10 | I |
| PRIV-06A-12 | Zmiana widoczności i dopuszczenia | H-P12,H-X1 | D |
| PRIV-06A-13 | Cykl życia konta | H-P13,H-O10 | D |
| PRIV-06A-14 | Usunięcie konta i historia wyników | H-P13,H-O8,H-O10 | I |
| PRIV-06A-15 | Niezależność konta od integracji i organizacji | H-P1,H-P11,H-P12,H-P9 | D |

### DATA-06B

| Polityka źródłowa | Temat | Rodziny H | Typ E2 |
| --- | --- | --- | --- |
| DATA-06B-01 | Podstawy przetwarzania danych | H-P12,H-X5 | D |
| DATA-06B-02 | Akceptacja dokumentów i zgody | H-P12,H-P10 | D |
| DATA-06B-03 | Wersjonowanie zgód i akceptacji | H-P12,H-O5 | D |
| DATA-06B-04 | Zmiana zasad i ponowna akceptacja | H-P10,H-P12,H-O5 | D |
| DATA-06B-05 | Wycofanie zgody lub utrata podstawy | H-P12,H-X1,H-X3 | D |
| DATA-06B-06 | Prawa do danych zewnętrznych | H-P12,H-P2,H-X5 | I |
| DATA-06B-07 | Odłączenie dostawcy danych | H-P12,H-P3 | D |
| DATA-06B-08 | Model retencji danych | H-P13,H-O10,H-X5 | I |
| DATA-06B-09 | Historia sportowa aktywnego użytkownika | H-P2,H-P3 | D |
| DATA-06B-10 | GPS, tętno i dowody | H-R2,H-P3,H-O7 | I |
| DATA-06B-11 | Historyczne wyniki po usunięciu konta | H-P13,H-O8,H-O10 | I |
| DATA-06B-12 | Usuwanie danych i konta | H-P13,H-O10 | D |
| DATA-06B-13 | Dane w trakcie sporu | H-O9,H-O7,H-P13 | I |
| DATA-06B-14 | Dostęp do własnych danych | H-P13,H-P3 | D |
| DATA-06B-15 | Anonimizacja i dane statystyczne | H-O6,H-X5 | I |
| DATA-06B-16 | Kopie zapasowe a usunięcie danych | H-O10,H-X5 | I |
| DATA-06B-17 | Organizacje i partnerzy | H-O1,H-O6,H-X5 | I |
| DATA-06B-18 | Warunki zgodności przed wydaniem | H-X5 | I |

### NOT-06C

| Polityka źródłowa | Temat | Rodziny H | Typ E2 |
| --- | --- | --- | --- |
| NOT-06C-01 | Filozofia powiadomień | H-P14,H-R2 | D |
| NOT-06C-02 | Klasyfikacja komunikatów | H-P14,H-R2 | D |
| NOT-06C-03 | Kanały komunikacji | H-P14,H-X1 | I |
| NOT-06C-04 | Dostępność wcześniejszych komunikatów | H-P14 | D |
| NOT-06C-05 | Preferencje użytkownika | H-P14,H-P11 | D |
| NOT-06C-06 | Priorytety | H-P14,H-R2 | D |
| NOT-06C-07 | Aktywności | H-P3,H-P14 | D |
| NOT-06C-08 | Cztery filary | H-P4,H-P14 | D |
| NOT-06C-09 | Kamienie milowe i osiągnięcia | H-P6,H-P8,H-P14 | D |
| NOT-06C-10 | Wydarzenia, programy i terminy | H-P10,H-P14 | D |
| NOT-06C-11 | Organizacje, członkostwa i reprezentacja | H-P9,H-P10,H-P14 | D |
| NOT-06C-12 | Wyniki, korekty i finalizacja | H-P3,H-O8,H-P14 | D |
| NOT-06C-13 | Weryfikacja, spory i odwołania | H-P13,H-O9,H-P14 | D |
| NOT-06C-14 | Prywatność komunikacji | H-P14,H-X1,H-X5 | D |
| NOT-06C-15 | Konto, zgody i prawa użytkownika | H-P11,H-P12,H-P13,H-P14 | D |
| NOT-06C-16 | Integracje zewnętrzne | H-P12,H-P14 | I |
| NOT-06C-17 | Deduplikacja i ograniczenie spamu | H-P14,H-X2 | I |
| NOT-06C-18 | Komunikaty podczas jazdy | H-R2,H-R3,H-P14 | D |
| NOT-06C-19 | Dostarczenie i retencja | H-P14,H-X2,H-X5 | I |
| NOT-06C-20 | Granica MVP | H-X5,H-P14 | D |

### MOD-06D

| Polityka źródłowa | Temat | Rodziny H | Typ E2 |
| --- | --- | --- | --- |
| MOD-06D-01 | Model obsługi zgłoszeń | H-P13,H-O9 | D |
| MOD-06D-02 | Kategorie zgłoszeń | H-P13,H-O9 | D |
| MOD-06D-03 | Inicjowanie spraw | H-P13,H-O9 | D |
| MOD-06D-04 | Przedmiot zgłoszenia | H-P13,H-O9,H-O7 | D |
| MOD-06D-05 | Duplikaty zgłoszeń | H-O9,H-P13 | I |
| MOD-06D-06 | Podział odpowiedzialności | H-O1,H-O9 | D |
| MOD-06D-07 | Automatyzacja moderacji | H-O9,H-X3 | I |
| MOD-06D-08 | Priorytety spraw | H-O9,H-P13 | D |
| MOD-06D-09 | Cykl życia sprawy | H-O9,H-P13 | D |
| MOD-06D-10 | Konflikt interesów | H-O9,H-X3 | D |
| MOD-06D-11 | Tożsamość zgłaszającego | H-O9,H-X5 | I |
| MOD-06D-12 | Dostęp do dowodów | H-O7,H-O9,H-X5 | D |
| MOD-06D-13 | Standard oceny dowodów | H-O7,H-O9 | I |
| MOD-06D-14 | Retencja dowodów | H-O7,H-O9,H-X5 | I |
| MOD-06D-15 | Proporcjonalność konsekwencji | H-O9,H-O7 | I |
| MOD-06D-16 | Skutki lokalne i globalne | H-O9,H-O8,H-O1 | D |
| MOD-06D-17 | Kwalifikacja a odpowiedzialność | H-O7,H-O9,H-P3 | D |
| MOD-06D-18 | Środki tymczasowe | H-O9,H-X3 | I |
| MOD-06D-19 | Sankcje a cykl konta | H-P13,H-O9,H-O10 | I |
| MOD-06D-20 | Uzasadnienie rozstrzygnięcia | H-O9,H-P13 | D |
| MOD-06D-21 | Odwołania | H-O9,H-P13 | D |
| MOD-06D-22 | Korekty i finalizacja | H-O8,H-O9 | D |
| MOD-06D-23 | Nadużywanie zgłoszeń | H-O9,H-P13 | I |
| MOD-06D-24 | Obsługa użytkowników | H-P13,H-O9 | D |

### OPS-06E

| Polityka źródłowa | Temat | Rodziny H | Typ E2 |
| --- | --- | --- | --- |
| OPS-06E-01 | Model operacyjny platformy | H-O1,H-X1 | I |
| OPS-06E-02 | Tworzenie i aktywacja organizacji | H-P9,H-O2 | D |
| OPS-06E-03 | Przypisywanie odpowiedzialności operacyjnej | H-O2,H-O1 | D |
| OPS-06E-04 | Utrata lub zmiana osoby odpowiedzialnej | H-O2,H-X1 | D |
| OPS-06E-05 | Przygotowanie programu | H-O4 | D |
| OPS-06E-06 | Kontrola przed publikacją | H-O5,H-X3 | D |
| OPS-06E-07 | Współorganizacja | H-O1,H-O4,H-O5 | D |
| OPS-06E-08 | Zmiany po publikacji | H-O5,H-P10 | D |
| OPS-06E-09 | Obsługa członkostwa i uczestnictwa | H-O3,H-P9,H-P10 | D |
| OPS-06E-10 | Reprezentacja, kategorie i transfery | H-O3,H-P10 | D |
| OPS-06E-11 | Obsługa aktywności i kwalifikacji | H-O7,H-P3 | D |
| OPS-06E-12 | Monitoring czterech filarów | H-O6,H-P4–H-P8 | D |
| OPS-06E-13 | Przygotowanie rozliczenia | H-O8 | D |
| OPS-06E-14 | Finalizacja oficjalnych wyników | H-O8 | D |
| OPS-06E-15 | Korekty i ponowne otwarcie | H-O8,H-O9 | D |
| OPS-06E-16 | Operacje masowe i ponowne przeliczenia | H-O8,H-O10,H-X3 | D |
| OPS-06E-17 | Priorytety i przekazywanie spraw | H-O9 | D |
| OPS-06E-18 | Incydenty operacyjne | H-O10,H-P13 | D |
| OPS-06E-19 | Ciągłość działania i przywracanie poprawnego stanu | H-O10,H-X3 | I |
| OPS-06E-20 | Ślad operacji administracyjnych | H-O10,H-O8,H-O9 | D |
| OPS-06E-21 | Operacje dotyczące prywatności i praw osoby | H-O10,H-P13 | D |
| OPS-06E-22 | Operacje podwyższonego ryzyka | H-X3,H-O5,H-O8,H-O10 | D |
| OPS-06E-23 | Informacja operacyjna i raportowanie | H-O6,H-X5 | D |
| OPS-06E-24 | Granica operacyjna MVP | H-X5,H-O1 | D |

### 9.1. AC-06F i przebiegi zintegrowane — zachowane, nie rozliczone indywidualnie w całości

Odczytano i wykorzystano 06F A §8 w części obejmującej AC-06F-01–20. Poniżej alokacja tych 20 kryteriów; 21–32 pozostają do indywidualnego rozliczenia w dalszym E2. Odrębnie zachowane wszystkie 32 AC-06F oraz mapowania 06F i 07D MX-10. Nie tworzyć zastępczych tytułów brakujących w tym wyciągu.

| AC-06F | Temat | Rodziny |
| --- | --- | --- |
| 01 | Konto i niezależna pomoc | H-P1,H-P13 |
| 02 | Cztery osie i prywatna aktywność | H-P12,H-P3,H-X5 |
| 03 | Zgoda, wersja i skuteczna zmiana zasad | H-P12,H-P10,H-O5 |
| 04 | Cofnięcie zgody podczas operacji | H-P12,H-X1,H-X3 |
| 05 | Źródła i odłączenie CONNECT | H-P12,H-P2,H-P3 |
| 06 | Retencja i koniec podstawy | H-P13,H-O10,H-X5 |
| 07 | Cykl konta, sankcja i usunięcie | H-P13,H-O9,H-O10 |
| 08 | Prawa osoby i spór | H-P13,H-O9,H-O10 |
| 09 | Dostęp do własnych danych | H-P13,H-P3 |
| 10 | Agregaty, anonimowość i raport | H-O6,H-P6,H-X5 |
| 11 | Dowody GPS, HR i tożsamość zgłaszającego | H-O7,H-O9,H-X5 |
| 12 | Komunikacja po zmianie praw | H-P14,H-X1 |
| 13 | Komunikaty podczas rejestracji | H-R2,H-R3,H-P14 |
| 14 | Deduplikacja komunikatów i osiągnięć | H-P14,H-P6,H-X2 |
| 15 | Przyjęcie i routing spraw | H-P13,H-O9 |
| 16 | Powtarzane zgłoszenia i nowy dowód | H-O9,H-P13 |
| 17 | Kompetencja, konflikt interesów, odwołanie | H-O9,H-X1,H-P13 |
| 18 | Kwalifikacja, odpowiedzialność i Indoor | H-R1,H-R2,H-P3,H-O7,H-O9 |
| 19 | EXPLORE: fizyczność i prywatność | H-P7,H-P3,H-O7 |
| 20 | Lokalne ograniczenie i globalna integralność | H-O1,H-O7,H-O8,H-O9 |

60 zintegrowanych przebiegów (po 20 w 07B/07C/07D) zachowano przez odniesienie do ich źródłowych rejestrów. Nie zakończono indywidualnej alokacji do pakietów P1–P6. Przy następnej kontroli E2 należy przenieść pozycje w dokładnym źródłowym porządku, bez nadawania historycznym przebiegom nowych ID, i przypisać konkretne warianty oraz przyszłe dowody 07F. Nie jest to blokada wynikająca z konfliktu merytorycznego, lecz niedokończona praca dokumentacyjna. Nie deklarować 60/60 pokrycia prototypowego.

## 10. Wspólne wzorce stanów — brief, nie finalny katalog STATE

Poniższa tabela rozdziela fakty UI od stanów domenowych. Sposób reprezentacji (sekcja, etykieta, wariant komponentu, warstwa lub samodzielny widok) ustalić po E2. Nie każda kategoria oznacza nowy status backendu.

| Kategoria | Rodziny | Obowiązek | Granica |
| --- | --- | --- | --- |
| Normalny / potwierdzony | H-X2,H-R2,H-P3,H-O8 | Pokaż wyłącznie potwierdzony stan, jednostkę, zakres i właściwą wersję. | Nie używać dekoracyjnego sukcesu bez dowodu. |
| Pusto / brak pomiaru / zero / estymacja / nieaktualny | H-X2,H-R2,H-P2,H-P3,H-P8,H-O6 | Jawnie odrębne znaczenia i źródło, jeśli dopuszczone. | Brak nie zastępuje zera; brak nieuprawnionej estymacji. |
| Oczekiwanie / przetwarzanie / niepotwierdzony skutek | H-R3,H-P3,H-O5,H-O8,H-O9,H-X2 | Oddziel etapy i fakty przyjęcia, wykonania, wynik, kwalifikację. | Nie utożsamiać przyjęcia z wykonaniem ani z odmową/finalizacją. |
| Aktywny zapis / pauza / zakończenie | H-R2,H-R3 | Rzeczywisty stan, minimalna interakcja i stałe pola aż do końca. | Pauza nadal RIDE; brak zadań PERSONAL/OPERATIONS. |
| Istotny problem zapisu | H-R2,H-P14 | Minimalna dopuszczona informacja i czynność zgodnie z NOT-06C-18. | Długa diagnostyka dopiero po zakończeniu, rewalidacja. |
| Offline / częściowy rezultat / utrata | H-R3,H-P2,H-P3,H-O8,H-O10 | Stan lokalny/potwierdzony, faktycznie zachowane dane i zakres skutku. | Bez gwarancji odzyskania, pełnego CORE offline, RPO/RTO. |
| Błąd / powtórzenie / duplikat | H-P2,H-P3,H-O8,H-O9,H-X3 | Właściwy zakres i bezpieczna dalsza droga, ta sama intencja/Activity. | Bez duplikacji danych, wkładów, spraw i skutków. |
| Brak prawa / zmiana kontekstu / utrata kompetencji | H-X1,H-O1,H-O7,H-P12,H-P14 | Usuń niedostępny zakres, bezpieczny cel i minimalne wyjaśnienie. | Bez nazw, liczności, podglądu, cache, istnienia chronionego przedmiotu. |
| Warunkowy CONNECT / ograniczenie licencyjne | H-P12,H-X5 | Jawny rzeczywisty zakres, alternatywy CORE; odłączenie i wcześniejsze dane osobno. | Brak obietnic API, retencji, eksportu i automatycznego kasowania. |
| Niewłaściwa wersja / konflikt chronologii | H-P10,H-O3,H-O4,H-O5,H-O8,H-X3 | Właściwa wersja/okres i dopuszczona ścieżka oceny. | Bez arbitralnej reguły transferu, publikacji sprzecznej wersji lub nadpisania historii. |
| Kwalifikacja / niepełny dowód / spór | H-P3,H-P5,H-P7,H-O7,H-O9 | Kontekst, dowód minimalny, wynik i odpowiedzialność odrębnie. | Brak dowodu/HR nie jest winą, brak ręcznej kwalifikacji i nowych progów. |
| Finalizacja / rewizja / świadczenie | H-O8,H-P5,H-P6,H-X3 | Właściwy cykl, wersja, warunki i rzeczywisty skutek; świadczenie odrębne. | Brak sztucznego cyklu, nadpisywania FINALIZED lub automatycznego cofnięcia świadczenia. |
| Prawa osoby / odmowa / wyjątek | H-P13,H-O10,H-X5 | Przyjęcie, ocena, wykonanie i dopuszczalny wyjątek; właściwy podmiot. | Bez obietnic niezwalidowanych terminów/eksportu i wycieku cudzych danych. |

## 11. Granice zakresu i ryzyka (MX-07E-12/14 — szkic E2)

CORE-01–09 zachowane; CONNECT tylko warunkowy i niezależny, COND-01–08 bez awansu do CORE, TARGET i INN-01–11 BACKLOG, INN-12 PROPOSED BACKLOG. Nie projektować aktywnych ścieżek do funkcji niezatwierdzonych. Sześciowarunkowa bramka zakresu zachowana. Żadna rodzina H nie stanowi uzasadnienia rozszerzenia MVP.

Zachować w pełnym brzmieniu rejestry GAP-05F-01–17, INT-05F-01–14, GAP-06F-01–18, INT-06F-01–15, RISK-04-01–08, BL-01–10, GATE-03-01–10 oraz dotychczasowe macierze. W szczególności GAP-05F-12/BL-06 OPEN; GAP-05F-14/GAP-06F-09 OPEN; GAP-05F-16/GAP-06F-15 OPEN. Nie aktualizować żadnego statusu luk. AUTH-001–058 NOT VERIFIED, brak pełnych oryginałów i surowych bajtów. RISK-04 pojęciowo rozwiązane, technicznie NOT VERIFIED; GATE NOT RUN / NOT VERIFIED. Poniższa tabela to projekcja ryzyka do E2, nie zamknięcie rejestrów.

| Ryzyko | Rodziny | Obowiązek |
| --- | --- | --- |
| Rozproszenie w RIDE | H-R2,H-R3,H-P14 | Stałe pola, brak dekoracji i wymuszonej reakcji do rzeczywistego końca; symulacja bezpieczna dopiero 07F. |
| Dominacja jednego filaru | H-P1,H-P4–H-P8 | Równorzędna ranga, brak ukrywania pozostałych i globalnego Score. |
| Wycieki PROGRESS | H-P8,H-O6,H-X5 | Brak publicznego/operacyjnego widoku prywatnych celów. |
| Fałszywy stan zapisu/wyniku | H-R2,H-R3,H-P3,H-O8 | Rozdzielenie faktów, brak dekoracyjnego sukcesu bez podstawy. |
| Duplikacja aktywności/wkładu/skutku | H-P2,H-P3,H-O8,H-O9 | Kanoniczna Activity, odrębne kwalifikacje, ponowienie tylko właściwego skutku. |
| Zmiana organizacji i utrata praw | H-O1,H-X1,H-X3 | Rewalidacja i izolacja, bez chronionego podglądu lub przeniesienia filtrów. |
| Wycieki agregatów i dowodów | H-O6,H-O7,H-O9,H-X5 | Minimalny zakres, ochrona zgłaszającego, małe grupy i różnice; bez nowych progów. |
| Licencje, retencja, prawa | H-P12,H-P13,H-O10,H-X5 | GAP-05F-12/BL-06 OPEN; nie obiecywać niezwalidowanej dostępności lub eksportu. |
| Niejasny transfer i historia | H-P10,H-O3 | GAP-05F-14/06F-09 OPEN; eskalacja, brak nowego tie-breakera. |
| Niedostępna pomoc i prawa | H-P13,H-O10 | Niezależna droga, również właściwie zweryfikowana bez aktywnego konta. |
| Rozrost MVP i niepełne źródła | H-X5,H-X1 | Źródłowy ślad, blokada dotkniętego skutku, kontrolowany diff; brak nowej funkcji z makiety. |
| Dostępność i różne urządzenia | H-X4,H-X2 | Wspólna semantyka, kontrast, fokus, tekstowe znaczenie, redukcja ruchu; mierzalne progi do E5/E6 i walidacja do 07F. |

## 12. Stan 15 planowanych macierzy i dalsza praca

Rozróżniamy alokację dokumentacyjną od pokrycia artefaktem. W E2 nie istnieje jeszcze końcowy katalog VIEW/CMP/STATE/PROTO ani nowe wymagania i kryteria 07E. Wszystkie 15 macierzy pozostają do finalnego odbioru w E8. 20 warunków FA pozostaje 0/20 PENDING.

| MX-07E | Zakres | Stan bieżący |
| --- | --- | --- |
| 01 | 32 DS → wymagania projektowe | 32/32 alokacja do rodzin; REQ-07E jeszcze nie nadane. |
| 02 | 17 PER → widoki/wzorce | 17/17 alokacja do rodzin; finalne widoki PENDING. |
| 03 | 12 CTX / 9 IF → warianty | 12/12 i 9/9 alokacja; konkretne warianty PENDING. |
| 04 | 40 TASK → 40 FLOW → widoki/prototypy | 40/40 źródłowe drogi i rodziny, pakiety P1–P6; prototypy PENDING. |
| 05 | 39 NAV → widoki/komponenty | 39/39 alokacja do rodzin; finalne VIEW/CMP PENDING. |
| 06 | 106 wcześniejszych decyzji → rozwiązania | 106/106 przypisanie rodzin H; rozwiązania PENDING. |
| 07 | 318 REQ → rozwiązania | 318/318 odrębne ID i skróty obowiązków w 106 wierszach; H na poziomie rodziny, nie pełne indywidualne D/I/O i pokrycie artefaktem. |
| 08 | 212 SC / 106 EDGE → stany i przebiegi | Zweryfikowane odwołania 212/212 i 106/106 na poziomie rodzin; indywidualne przyporządkowanie wariantów PENDING. |
| 09 | 106 wcześniejszych AC → sposób walidacji | 106/106 odwołania źródłowe na poziomie rodzin; indywidualna metoda przyszłej walidacji PENDING. |
| 10 | 60 zintegrowanych przebiegów → prototypy | Zachowane źródłowe rejestry 20+20+20; indywidualna alokacja PENDING. |
| 11 | 101 decyzji 06A–E i 32 AC-06F | 101/101 wstępna alokacja tematyczna, 20/32 AC z nazwami; 12 AC do rozliczenia, brak pełnej regresji. |
| 12 | CORE, CONNECT, COND, TARGET, BACKLOG | Granice zachowane; ostateczna klasyfikacja per artefakt PENDING. |
| 13 | Komponenty, warianty, responsywność, dostępność | Brief stanów i rodzin, finalny system PENDING E5/E6. |
| 14 | GAP, BL, RISK, GATE, ograniczenia | Zachowane pełne rejestry przez odniesienie, projekcja ryzyk; per artefakt PENDING. |
| 15 | REQ-07E → artefakty → SC → EDGE → AC | PENDING, nowe rejestry jeszcze nie powstały. |

## 13. Bramka robocza E2 i kolejny krok

E2 dostarcza szczegółowy indeks potrzeb projektowych: 39 NAV, 40 TASK/FLOW, 17 PER, 12 CTX, 9 IF, 106 decyzji i 318 REQ oraz związane źródłowo 212 SC, 106 EDGE i 106 AC na poziomie rodzin; 32 DS i 101 polityk 06A–E mają wstępną alokację. To nie jest finalna specyfikacja PRODUCT-07E. Konieczne pozostaje uzupełnienie 12 AC-06F, 60 zintegrowanych przebiegów i indywidualnej projekcji scenariuszy/kryteriów w zakresie potrzebnym dla konkretnych projektów. Nie deklarować pełnej kompletności 15 MX ani nie zamykać E2 na podstawie samego policzenia identyfikatorów. Żadne testy nie zostały uruchomione.

**Jeden następny krok:** dokończyć E2, uzupełniając indywidualną alokację 60 przebiegów i 12 brakujących AC-06F oraz sprawdzając pokrycie stanów krytycznych w 212 SC/106 EDGE/106 AC. Dopiero po kontroli kompletności można przejść do E3 — kontrolowanej próbki jednego kolarza, jednej odznaki i jednego licznika, w granicach zatwierdzonego planu. Nie rozpoczynać E3 w tym dokumencie.

PRODUCT-07E IN PROGRESS; E1 APPROVED, E2 IN PROGRESS; E3–E8 NOT STARTED; PRODUCT-07F ON HOLD; PRODUCT-08 NOT STARTED; Product Definition Gate NOT REACHED. Brak finalnych makiet/design systemu/prototypów; brak zmian wcześniejszych wymagań/relacji/kardynalności; 0 rozszerzeń MVP, 0 audytów repozytorium, 0 zmian kodu aplikacji, 0 migracji, 0 PR. Stan nadrzędny v2.19 pozostaje bez zmian.

## 14. Kontrola strukturalna wydania roboczego

PASS (wyłącznie struktura nowego dokumentu): 39 unikalnych NAV, 40 unikalnych par TASK/FLOW, wszystkie NAV występują w drogach; 17 PER, 12 CTX, 9 IF; 106 unikalnych decyzji i 318 REQ, 212 SC, 106 EDGE, 106 AC; 32 DS; 101 polityk 06A–E; 15 pozycji planu MX. Kontrola porównania zakresów i liczności, nie dowód pełnej zgodności semantycznej lub implementacji. 20/32 AC-06F i 0/60 indywidualnych przebiegów zintegrowanych w nowej macierzy pozostaje jawnie niekompletne. Nowe robocze nazwy rodzin H i alokacje są decyzjami dokumentacyjnymi autora w ramach zatwierdzonego planu; nie są formalnie odebranymi artefaktami 07E.

<!-- END IMMUTABLE E2 v0.1 -->
