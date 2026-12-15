# 4VELO — MASTER STATE v2.19

**Checkpoint:** `4VELO_MASTER_STATE_2026-12-13_PRODUCT-07D_CLOSED`  
**Data:** 2026-12-13  
**Projekt:** 4VELO · `karnalooch/stunning-pancake`  
**Faza:** Product Definition  
**Poprzednik:** MASTER STATE v2.18 — PRODUCT-07C CLOSED  
**Status:** PRODUCT-07D CLOSED / APPROVED — 16/16; PRODUCT-07 IN PROGRESS — 4/6  
**Stan dokumentacyjny:** SOURCE VERIFICATION INCOMPLETE — zatwierdzony tryb pragmatyczny  
**Następny podetap:** PRODUCT-07E — NOT STARTED / ON HOLD do odrębnej autoryzacji.

## 1. Formalna decyzja właściciela

Właściciel produktu oświadczył 13.12.2026:

> Zatwierdzam PRODUCT-07D v0.1, wszystkie 16/16 pozycji formalnego odbioru, 279/279 identyfikatorów dokumentacyjnych oraz wszystkie 12/12 macierzy pokrycia.
>
> Akceptuję katalog 39 logicznych miejsc docelowych nawigacji, hierarchię informacji, reguły przejść, pełne przyporządkowanie wszystkich 40 zatwierdzonych zadań i ścieżek użytkowników, 90 wymagań, 60 scenariuszy, 30 przypadków granicznych, 30 kryteriów akceptacji oraz 20 zintegrowanych przebiegów.
>
> Akceptuję mapowania 76 wcześniejszych decyzji i 228 wymagań UX na poziomie rodzin oraz rozliczenie 101 decyzji PRODUCT-06A–E i 32 AC-06F, wraz z jawnymi ograniczeniami dotyczącymi poziomu pokrycia i braku wykonanej regresji technicznej.
>
> Zachowuję SOURCE VERIFICATION INCOMPLETE oraz pragmatyczny tryb weryfikacji źródeł. GAP-05F-12 i BL-06 pozostają OPEN.
>
> SHA-256:
> 097a1877df39644a403eb2c6b3ba12d6cd5e8a5074c6bc208616de05595c871c
>
> Uwagi: Brak.
>
> Formalnie zamknij PRODUCT-07D i przygotuj fizyczny MASTER STATE v2.19 z pełnym, niezmienionym załącznikiem zatwierdzonej specyfikacji.
>
> Zachowaj wszystkie wcześniejsze wymagania, decyzje, rejestry, obiekty, relacje, kardynalności, scenariusze, przypadki graniczne, kryteria akceptacji, macierze, ryzyka, blockery i bramki.
>
> Nie rozszerzaj MVP. Nie rozpoczynaj PRODUCT-07E.
>
> Bez audytu repozytorium, zmian w kodzie, migracji i nowych PR.
>
> Przygotuj checkpoint i prompt do świeżego czatu.

**Decyzja skuteczna:** PRODUCT-07D v0.1 CLOSED / APPROVED; 16/16 odbioru, 279/279 ID, 12/12 MX; bez uwag. IA-07D-01–30 B APPROVED. NAV/REQ i mapowania APPROVED; SC/EDGE/AC i 20 przebiegów APPROVED / NOT RUN. Historyczne PROPOSED/PENDING, 0/16 i instrukcje w załączniku A zachowano dosłownie; aktualny status odbioru i mandat określa część nadrzędna. Nie zamknięto całego PRODUCT-07 i nie autoryzowano 07E.

## 2. Identyfikacja i integralność

| Parametr | Wartość |
|---|---|
| Zatwierdzony plik | `4VELO_PRODUCT-07D_v0.1_SPECIFICATION.md` |
| Rozmiar | 214068 B |
| Liczba linii | 2099 |
| SHA-256 właściciela | `097a1877df39644a403eb2c6b3ba12d6cd5e8a5074c6bc208616de05595c871c` |
| SHA-256 obliczony w tym kroku | `097a1877df39644a403eb2c6b3ba12d6cd5e8a5074c6bc208616de05595c871c` |
| Wynik | SHA MATCH |
| Załącznik A | Pełny, bez edycji; BYTE MATCH po zapisie |

Wydobycie A: od pierwszego bajtu po LF znacznika BEGIN do znacznika END, pomijając dokładnie jeden dodatkowy LF separatora przed END. Porównać bajty i hash z samodzielnym plikiem. Nie zmieniać załącznika nawet w celu aktualizacji statusów.

### 2.1. Łańcuch źródeł

W tym kroku odczytano fizyczny plik 07D, przeliczono jego SHA i odczytano linie 1–346 v2.18 (cała część nadrzędna, PARTIAL TEXT READ całego pliku). Nie przeliczano ponownie SHA wcześniejszych źródeł ani nie porównywano ponownie ich bajtów. W otwarciu 07D stwierdzono brak autoryzowanej ścieżki surowych bajtów v2.18–v2.15 i samodzielnego 07C. Zachować odrębne pełne pliki poprzedników; jedynym nowym osadzonym załącznikiem jest kompletny 07D, zgodnie z konwencją v2.18. Nie jest to samodzielne archiwum wszystkich poprzedników. Żaden indeks, wyciąg, raport ani pamięć nie zastępuje źródła.

| Źródło | Dowód historyczny (poza nowymi dowodami opisanymi wyżej) | Oczekiwany SHA-256 |
|---|---|---|
| `4VELO_MASTER_STATE_2026-12-13_PRODUCT-07C_CLOSED.md` v2.18 | TEXT READ 2839/2839 w otwarciu 07D; surowe bajty niedostępne | 94b211da02f77144a6468c260c6b29b0919f0ebc22a02fcb017f89388d3b7dc4 |
| 07C v0.1 | TEXT READ 2491/2491 i TEXT MATCH z A w siedmiu zakresach, trim; historyczny SHA/BYTE MATCH z zamknięcia 07C | a39ace6f9b51bf8b7e8c2aba70c56681a7bdbfbb45a4c53ef5ed9c65b5c252c8 |
| `4VELO_MASTER_STATE_2026-12-13_PRODUCT-07B_CLOSED.md` v2.17 | TEXT READ 2804/2804 z A | 91648a6cb59cb73f948a88c31e71871a8f0ab5abec8765f56285c85c6d9c5d61 |
| 07B v0.1 | TEXT READ 2474/2474; historyczny TEXT MATCH | 6ef0a4792ad62f6028a42ae27e66aca8f3c571c201d98d1a2a4700446fb1d55b |
| `4VELO_MASTER_STATE_2026-12-11_PRODUCT-07A_CLOSED.md` v2.16 | TEXT READ 2008/2008 z A | 2c5b5f6e305e41444dd57e5a9d46819e79542dbaa45b3baf9646f720a397b260 |
| 07A v0.1 | TEXT READ 1677/1677; historyczny TEXT MATCH | a8446cfb2c3a12046830cd451265413b329bec584fb4e77abb235b8eadef1982 |
| `4VELO_MASTER_STATE_2026-12-11_PRODUCT-06F_CLOSED.md` v2.15 | TEXT READ 2302/2302 z A | 9fce413c987ce5df32c385f95f885eb700608bd08b69471fcc113909771517d6 |
| 06F v0.1 | TEXT READ 1968/1968; historyczny TEXT MATCH | 17b0783387967debb5047a4d2ff44ce055990311bb01d3e06dda46f9809e961d |
| v2.14 / 06E | historycznie 1945/1945 i 1667/1667 TEXT READ | ef867f132f9e6dc720e2d113864e824c617c5c1bf5de4e0cc0c2dda00b79f4bf (v2.14) |
| v2.13 / 06D | historycznie 1821/1821 i 1529/1529 TEXT READ | e24f3c94815bf60124b2b73ba10c08fbd0688c8b4516d37939a2683a4a880b18 (v2.13) |
| v2.12 / 06C | historycznie 1107/1107 i 825/825 TEXT READ | 8592e1b8d4f929d08f1da54f3f5462080e569dcf895192b6a5a68c5f5c397502 (v2.12) |
| v2.11 / 06B | historycznie 2374/2374 i 1138/1138 TEXT READ | 5d4bead18faeac6d16c34797c25edfd5ba5c1d4446c1366c2d81f8f05f15c65c (v2.11) |
| v2.9 | historyczny TEXT READ 1552 linii | fd1130650f49ca722638968b6dede551889844d827ad0df2380c3b6b43c8634d |
| v2.8 | historyczny TEXT READ 908 linii | f6bcb98f2aa6207e06e26e2038d7392aae208f311c7ab21427e5ef78dad55264 |
| v2.7 | historyczny TEXT READ 815 linii | dfe4852d762b0dbb50e828d8b24c718f4055f5a8c75cf5b6fedb4e9f33114578 |
| v2.6 | historyczny TEXT READ 2213 linii | c15326ff978f9e00cbd4145056a19a75d9f1ff9e56c1500fd4bb5b4d749e5f89 |
| REC-05A / REC-04F | historyczny TEXT READ 1350/1350 i 726/726 | zgodnie z poprzednikami |
| v1.2–v2.4, PRODUCT-00–04, aneksy, roadmapa v1.9 | PARTIAL / REPORT READ w zakresie braków | zgodnie z poprzednikami |

Zachować historyczne pełne odczyty z v2.18 §2.1 oraz późniejszy częściowy odczyt v2.14–v2.5 (po 120 linii w otwarciu 07D). Odrębnie zachować pełny historyczny odczyt 05F 1287/1287, `4VELO_UIUX_PIXEL_ART_I_LICZNIK.md` 17/17 oraz wcześniejsze indeksy. Pięć historycznych SHA MATCH z zamknięcia 07C (nie powtórzono teraz):

| Plik | Bajty | SHA-256 historycznie zgodny |
|---|---:|---|
| `4VELO_MASTER_STATE_2026-12-10_REC-05B_CLOSED.md` | 101411 | 9e5b3cb609e2385d55a66433df8a6f810e95e5128bd22752cc61d76ebf90e584 |
| `4VELO_MASTER_STATE_2026-12-11_PRODUCT-06A_CLOSED.md` | 78784 | ab125724377941c6e6c1e2e8d5ea7ce0ba892a9b5f9629422e9c68463a7fce18 |
| `4VELO_PRODUCT-06A_v0.1_SPECIFICATION.md` | 56529 | 2ddf623237fe9f880e0d46dd9ecfa43ecd28bf18bd77f11c089a604356bbb442 |
| `4VELO_PRODUCT-06C_v0.1_SPECIFICATION.md` | 90354 | 9b21dc9d8f059b3bc3c26153051fba17fb99fee9f69a6b143dfaeb50eab181c9 |
| `4VELO_REC-05B_PRODUCT-05B_RECONSTRUCTED_v0.1.md` | 85355 | e0b059c45bae17cbf25806c7a8f55215d9b25f1c03fb464ec1b1d6dd72fcc588 |

Historyczne BYTE MATCH 06A/v2.10 i REC-05B/v2.5 z zamknięcia 07C zachowane. TEXT READ = pełny odczyt reprezentacji tekstowej (wycinek PARTIAL); TEXT MATCH = porównanie dostępnego tekstu (historycznie z pominięciem otaczających białych znaków); REPORT READ = odczyt raportu; SHA MATCH = obliczenie hasha fizycznych bajtów i zgodność z oczekiwanym; BYTE MATCH = porównanie fizycznych reprezentacji. Historyczny dowód nie jest nowym pomiarem. Pełne AUTH-001–058 nadal NOT VERIFIED. Zachować historyczne ograniczenia DATA/MOD z 06E §6.3/6.5 (18 tematów DATA pośrednio, 16 MOD tematycznie, 0/24 bezpośrednio w 06E) i odzyskane mapowania 06F MX-02/03. Nie deklarować pełnej regresji. Po odzyskaniu brakujących oryginałów kontrolowany diff i rozstrzygnięcie rzeczywistych sprzeczności z właścicielem.

## 3. Protokół formalnego odbioru — 16/16 APPROVED

Treść §13 załącznika A ze zmianą oznaczeń odbioru wyłącznie w części nadrzędnej:

1. [x] 30 decyzji IA B i mandat, pierwszeństwo źródeł oraz granica MVP. **APPROVED**
2. [x] 39 NAV, logiczne grupowanie, hierarchia i brak utożsamienia z finalnymi ekranami. **APPROVED**
3. [x] 40/40 TASK → FLOW → NAV, warunki wejścia, rezultaty i wyjątki; 29+11. **APPROVED**
4. [x] 17 PER, 12 CTX i 9 IF, bez nowych ról i kompetencji. **APPROVED**
5. [x] PERSONAL, neutralny Dzisiaj, pięć głównych miejsc, bezpośredni start i przewidywalny powrót. **APPROVED**
6. [x] RIDE, rzeczywisty zapis, pomiary, NOT-06C-18, pauza, odzyskiwanie i zakończenie; bez rozpraszania. **APPROVED**
7. [x] Cztery równorzędne filary, jedna Activity, odrębne kwalifikacje i prywatny PROGRESS. **APPROVED**
8. [x] Organizacje, programy, niezależne członkostwo i uczestnictwo, historyczna reprezentacja. **APPROVED**
9. [x] OPERATIONS, aktualny zakres i prawa, izolacja, utrata kompetencji, brak przeniesienia skutków. **APPROVED**
10. [x] Prawa osoby, pomoc, komunikaty, bezpieczeństwo odnośników, prywatność i cztery osie PRIV. **APPROVED**
11. [x] Stopniowe ujawnianie, dostępność, mobile-first/desktop-first, jedna tożsamość o dwóch natężeniach. **APPROVED**
12. [x] 90 REQ, 60 SC, 30 EDGE, 30 AC oraz 20 przebiegów, rozróżnienie PASS/FAIL/BLOCKED/NOT RUN. **APPROVED**
13. [x] 12 MX; rozliczenie 76 wcześniejszych decyzji i 228 REQ na poziomie rodziny, 101 decyzji i 32 AC-06F według D/I/O; brak deklaracji pełnego AUTH/regresji. **APPROVED**
14. [x] Zachowanie wszystkich wcześniejszych wymagań, rejestrów, macierzy, relacji i kardynalności, ryzyk, blockerów i bramek. **APPROVED**
15. [x] SOURCE VERIFICATION INCOMPLETE, GAP-05F-12 i BL-06 OPEN, jawne poziomy dowodów, brak nowego SHA/BYTE źródeł. **APPROVED**
16. [x] Bez nowych ról, kompetencji i obiektów, bez zmian MVP, audytu, kodu, migracji, PR, finalnych ekranów i rozpoczęcia 07E; osobne formalne zamknięcie dopiero po odbiorze. **APPROVED**

**Wynik: 16/16 APPROVED. Uwagi: Brak.**

## 4. DONE / W TOKU

| Etap | Stan obowiązujący |
|---|---|
| PRODUCT-00–05; wszystkie podetapy 03A–E, 04A–F, 05A–F | CLOSED / APPROVED |
| REC-04F | CLOSED / REVALIDATED 9/9 |
| REC-05A i REC-05B | CLOSED / REVALIDATED po 12/12 |
| REC-05C | CLOSED / DOCUMENTATION APPROVED |
| Roadmapa PRODUCT-05–08 | APPROVED |
| PRODUCT-06A | CLOSED; 12/12, 105/105, 15 PRIV B |
| PRODUCT-06B | CLOSED; 14/14, 144/144, 18 DATA B |
| PRODUCT-06C | CLOSED; 14/14, 160/160, 20 NOT B |
| PRODUCT-06D | CLOSED; 16/16, 192/192, 24 MOD B |
| PRODUCT-06E | CLOSED; 16/16, 192/192, 24 OPS B |
| PRODUCT-06F | CLOSED; 18/18, 135/135, 12/12 MX |
| PRODUCT-06 | CLOSED / APPROVED; 6/6 |
| PRODUCT-07A | CLOSED / APPROVED; 16/16, 238/238, 12/12 MX, 20 UX B |
| PRODUCT-07B | CLOSED / APPROVED; 16/16, 237/237, 12/12 MX, 26 JRN B |
| PRODUCT-07C | CLOSED / APPROVED; 16/16, 251/251, 12/12 MX, 30 JRN B |
| PRODUCT-07D | CLOSED / APPROVED; 16/16, 279/279, 12/12 MX, 30 IA B |
| PRODUCT-07 | IN PROGRESS; 4/6 formalnie CLOSED |
| PRODUCT-07E–F | NOT STARTED / ON HOLD |
| PRODUCT-08 | NOT STARTED |
| Product Definition Gate | NOT REACHED |

Główne etapy 7/9 (77,8%), PRODUCT-07 4/6 (66,7%); proporcje zamkniętych etapów, nie procent gotowej aplikacji ani szacunek pracochłonności. Aktywny podetap: brak; 07E oczekuje na osobny mandat. PRODUCT-06: 928 ID, 90/90, 101 B.

| Bilans 07 | 07A–C | 07D | Razem zatwierdzone |
|---|---:|---:|---:|
| ID | 726 | 279 | 1005 |
| Decyzje B | 76 | 30 | 106 |
| REQ | 228 | 90 | 318 |
| SC | 152 | 60 | 212 |
| EDGE | 76 | 30 | 106 |
| AC | 76 | 30 | 106 |
| MX (osobny bilans) | 36 | 12 | 48 |
| Odbiór | 48/48 | 16/16 | 64/64 |
| Przebiegi zintegrowane (07B–D) | 40 | 20 | 60 |

17 PER, 12 CTX, 9 IF, 40 TASK, 40 FLOW (29+11), 39 NAV. 07D mapuje istniejące ścieżki, nie tworzy dodatkowych FLOW.

## 5. Zatwierdzony zakres PRODUCT-07D

| Rejestr | Zakres | Status |
|---|---|---|
| IA-07D | 01–30 | 30/30 B APPROVED |
| NAV-07D | 01–39 | 39/39 APPROVED |
| REQ-07D | 01–90 | 90/90 APPROVED |
| SC-07D | 01–60 | 60/60 APPROVED / NOT RUN |
| EDGE-07D | 01–30 | 30/30 APPROVED / NOT RUN |
| AC-07D | 01–30 | 30/30 APPROVED / NOT RUN |
| Suma nowych ID | 279 | 279/279 APPROVED |
| MX-07D | 01–12 | 12/12 APPROVED (poza sumą ID) |
| Przebiegi zintegrowane | 20 | APPROVED / NOT RUN |

### 5.1. Katalog NAV

| ID | Nazwa logiczna |
|---|---|
| NAV-07D-01 | Dzisiaj |
| NAV-07D-02 | Wprowadzenie i konto |
| NAV-07D-03 | Przygotowanie zapisu |
| NAV-07D-04 | Aktywna rejestracja |
| NAV-07D-05 | Istotny problem zapisu |
| NAV-07D-06 | Zakończenie i odzyskiwanie |
| NAV-07D-07 | Aktywności |
| NAV-07D-08 | Dodawanie aktywności |
| NAV-07D-09 | Szczegóły aktywności |
| NAV-07D-10 | Podsumowanie i stan przetwarzania |
| NAV-07D-11 | Cztery filary |
| NAV-07D-12 | COMPETE |
| NAV-07D-13 | COOPERATE |
| NAV-07D-14 | EXPLORE |
| NAV-07D-15 | PROGRESS |
| NAV-07D-16 | Organizacje |
| NAV-07D-17 | Członkostwo |
| NAV-07D-18 | Program i zasady |
| NAV-07D-19 | Własne uczestnictwo |
| NAV-07D-20 | Konto |
| NAV-07D-21 | Prywatność i zgody |
| NAV-07D-22 | Źródła i integracje |
| NAV-07D-23 | Prawa osoby i cykl konta |
| NAV-07D-24 | Komunikaty i preferencje |
| NAV-07D-25 | Pomoc i własna sprawa |
| NAV-07D-26 | Kontekst OPERATIONS |
| NAV-07D-27 | Organizacja i aktywacja |
| NAV-07D-28 | Odpowiedzialność i ciągłość |
| NAV-07D-29 | Członkowie i uczestnicy |
| NAV-07D-30 | Programy operacyjne |
| NAV-07D-31 | Konfiguracja programu |
| NAV-07D-32 | Publikacja i wersje |
| NAV-07D-33 | Monitoring programu |
| NAV-07D-34 | Kwalifikacja i dowody |
| NAV-07D-35 | Rozliczenia |
| NAV-07D-36 | Korekty i ponowne otwarcie |
| NAV-07D-37 | Obsługa spraw |
| NAV-07D-38 | Administracja i incydenty |
| NAV-07D-39 | Operacyjna realizacja praw osoby |

39 miejsc ≠ 39 ekranów. Pełne konteksty, rodzice logiczni, zakres informacji, ślady zadań i ograniczenia według A §3. NAV-27 ma dwie odrębne perspektywy (zgłaszającego PERSONAL i uprawnionego operatora); NAV-39 jest punktem styku z istniejącą procedurą praw osoby. Żadne miejsce ani odnośnik nie nadaje uprawnień, nie tworzy obiektu, relacji, procedury ani skutku domenowego. 40 TASK → FLOW → NAV zachowane w A §5 i MX-04. Nie mylić logicznej drogi z obowiązkową sekwencją ekranów.

### 5.2. Macierze i weryfikacja strukturalna

| Macierz | Zakres | Stan |
|---|---|---|
| MX-07D-01 | IA → NAV → REQ | APPROVED |
| MX-07D-02 | 17 PER → TASK/FLOW/NAV | APPROVED |
| MX-07D-03 | 12 CTX / 9 IF → NAV | APPROVED |
| MX-07D-04 | 40 TASK → 40 FLOW → NAV | APPROVED |
| MX-07D-05 | PRODUCT-07A: decyzje i wymagania → IA | APPROVED |
| MX-07D-06 | PRODUCT-07B: decyzje i wymagania → IA | APPROVED |
| MX-07D-07 | PRODUCT-07C: decyzje i wymagania → IA | APPROVED |
| MX-07D-08 | CORE i filary / granica MVP | APPROVED |
| MX-07D-09 | PRIV / DATA → prywatność i prawa | APPROVED |
| MX-07D-10 | NOT / MOD / OPS i AC-06F | APPROVED |
| MX-07D-11 | Kompetencje, przejścia, GAP, BL, GATE | APPROVED |
| MX-07D-12 | IA → NAV → REQ → SC → EDGE → AC | APPROVED |

W kroku zamknięcia ponownie sprawdzono dokładne zbiory unikalnych definicji 279 ID i 12 MX, zakresy odwołań do nowych ID, 16 pozycji protokołu, 20 przebiegów, 40 par TASK–FLOW w MX-04 i pokrycie wszystkich 39 NAV w tej macierzy. Potwierdzono 17 PER, 12 CTX, 9 IF, 76 wcześniejszych decyzji i 228 REQ w macierzach rodzinnych, 101 decyzji 06A–E i 32 AC-06F z D/I/O oraz właściwe grupy REQ/SC/EDGE/AC w 30 wierszach MX-12. Kontrola strukturalna, nie test aplikacji, pełny AUTH, indywidualna regresja wcześniejszych wymagań ani walidacja użyteczności. Pozostałe szczegóły macierzy przyjęto zgodnie z formalnym odbiorem; zachować dokładne mapowania w A.

| Rejestr | D | I | O | Razem |
|---|---:|---:|---:|---:|
| PRIV-06A | 12 | 3 | 0 | 15 |
| DATA-06B | 11 | 7 | 0 | 18 |
| NOT-06C | 16 | 4 | 0 | 20 |
| MOD-06D | 14 | 10 | 0 | 24 |
| OPS-06E | 14 | 10 | 0 | 24 |
| Razem 06A–E | 67 | 34 | 0 | 101 |
| AC-06F | 25 | 7 | 0 | 32 |

D = bezpośredni wpływ na nawigację, I = punkt styku, O = poza bezpośrednim zakresem (nadal obowiązuje). Mapowania 228 REQ na poziomie rodzin, 101 polityk przez istniejące powiązania AC-06F. Nowa projekcja nie nadpisuje poprzednich macierzy. 07B: 55/35/11 dla 101 decyzji, 14/15/3 dla 32 AC; 07C: 86/15/0 i 27/5/0 (korekta raportowa z v2.18: PRIV 11/4, NOT 13/7; nie zmieniono zatwierdzonego pliku).

### 5.3. Kierunek obowiązujący dla 07E po osobnej autoryzacji

- Jedna globalna tożsamość; RIDE, PERSONAL, OPERATIONS. PERSONAL: neutralny Dzisiaj, Aktywności, Cztery filary, Organizacje, Konto; bezpośrednia czynność rozpoczęcia jazdy. Pomoc, komunikaty i prawa osoby mają niezależne wejścia; zweryfikowana droga praw osoby również bez aktywnego konta.
- Hierarchia według zadań, obszar/lista/szczegół/dopuszczona czynność, bez obowiązku przechodzenia każdego poziomu. Odnośniki alternatywne nie duplikują obiektów. Bezpieczny powrót, aktualne prawa i fakty przy wejściu oraz przed skutkiem; przy utracie kompetencji zamknąć niedostępny zakres bez ujawniania chronionych informacji.
- RIDE mobile-first: czytelność, rzeczywiste pomiary i stan, brak danych nie jest zerem, minimalna interakcja również w pauzie do rzeczywistego końca rejestracji, NOT-06C-18. Odroczenie pozostałych komunikatów i szczegółów zgodnie z polityką. Powrót do tej samej rejestracji, odrębne fakty zapisu, zachowania, przetworzenia i kwalifikacji. Bez nawigacji turn-by-turn jako nowej funkcji.
- PERSONAL mobile-first: jedna kanoniczna historia, własny zapis, FIT/GPX/manual oraz warunkowy CONNECT. COMPETE, COOPERATE, EXPLORE, PROGRESS równorzędne; kontekstowe wyróżnienie bez marginalizacji pozostałych; prywatny PROGRESS nie jest monitoringiem organizatora. Brak globalnego Score, feedu i nowych mechanik rekomendacji.
- OPERATIONS desktop-first dla złożonych zadań, proste czynności na telefonie tylko w dopuszczonym zakresie. Jawny kontekst i kompetencje, przełączenie organizacji bez przeniesienia praw, danych i niezatwierdzonych skutków. Stopniowe ujawnianie, właściwa wersja, zakres skutku, kontrola przed potwierdzeniem. Członkostwo, uczestnictwo, kategoria i reprezentacja odrębne, historia zachowana; bez nowej reguły transferu.
- Jedna tożsamość wizualna o dwóch natężeniach, bogatsza oprawa z możliwością pixel artu poza aktywną rejestracją; OPERATIONS podporządkowane precyzji. Dostępność i rzeczywisty stan przed dekoracją. Nie ustalono finalnych ekranów, menu fizycznego, typografii, palety, prototypu, technologii routingu ani progów użyteczności.

## 6. Nienaruszalność całego stanu nadrzędnego

Wszystkie wcześniejsze wymagania, decyzje, rejestry, obiekty, relacje, kardynalności, scenariusze, przypadki graniczne, kryteria akceptacji, aneksy, macierze, ryzyka, blockery i bramki zachowane w pełnym brzmieniu przez odniesienie do oryginalnych źródeł. Obowiązują v2.18 §§2–7, v2.17, v2.16, v2.15, ich pełne załączniki i poprzednicy, w tym 02D v1.1, 03B/03C/03D v1.1, 04A–F, REC-04F/05A/05B/05C, 05D/E/F, 06A–F i 07A–C. Nie zastępować źródeł indeksem. Poniższe zachowane zapisy §2 załącznika A opisują stan odziedziczony przed odbiorem 07D, nie jego aktualny bilans:

Zachować wszystkie 76 B, 726 ID, 36 MX, 48/48 odbioru 07A–C, 17 PER, 12 CTX, 9 IF, 40 TASK, 40 FLOW, 228 REQ, 152 SC, 76 EDGE, 76 AC i 40 przebiegów zintegrowanych 07B/C. Wcześniejsze SC/EDGE/AC APPROVED / NOT RUN. 07B D/I/O 55/35/11 dla 101 decyzji i 14/15/3 dla 32 AC; 07C odpowiednio 86/15/0 i 27/5/0, w tym korekta raportowa PRIV 11/4 i NOT 13/7. Żadna macierz nie zostaje zastąpiona.

Obowiązują w pełnym brzmieniu przez odniesienie wszystkie źródła wymienione w v2.18 §§2–7, v2.17, v2.16, v2.15 oraz ich poprzednikach i załącznikach. W szczególności PRODUCT-00–02: globalne konto, opcjonalny profil, wieloczłonkostwo, trzy polityki, pięć kontekstów AUTH, 17 ról, AUTH-001–058 (brak pełnej weryfikacji), 46 AC, 52 SC; aneks 02D v1.1. PRODUCT-03: ACT-01–16, 13 obiektów 03B, 62 AC, AC-063–068 Indoor PROPOSED, aneksy 03B/03C/03D v1.1. PRODUCT-04: 18 PRG, 68 MD, 53 OBJ, 132 DOM, 138 SC 04B–F + 4 SC 04A, 16 EDGE, 117 AC; wszystkie relacje/kardynalności. REC-04F 12 MD, 36 AC, 10 SC, 16 EDGE, 128/128 macierz; REC-05A 14 MVP, 6 TPL; REC-05B 136 ID i 120 SC–AC; REC-05C 155 ID i sześć relacji; 05D 149 ID, 05E 184 ID, 05F 131 ID i 134 mapowania AC. 06A–E 793 ID, 06F 135 ID, 12 MX, 101 mapowań decyzji i 101 AC. Wszystkie pozostają zatwierdzone, bez nowej akceptacji lub edycji.

Granica: CORE-01–09; CONNECT warunkowy i niezależny; COND-01–08, TARGET, INN-01–11 BACKLOG, INN-12 PROPOSED BACKLOG; sześciowarunkowa bramka rozszerzenia zachowana. Jedna Activity, deduplikacja, rewizje, niezależna kwalifikacja i historyczne ContributionAttribution; Participation–ParticipationPeriod 1..N; PersonalGoal–GoalCondition 1..N TARGET i jeden główny warunek w CORE. SettlementCycle → SettlementCase 0..N (odwrotnie 1); SettlementCase → SettlementDecision 0..N (odwrotnie 1). RuleSetVersion, RuleApplication, SettlementRevision i SettlementDecision bez zmian. MET-01–08 (MET-07 osobodni; bez MET-09), REG-01–04 (10/15/30/60 min, domyślnie 10), CAT-01–10, CFG-01–08, GEO-01–03, EXP-01–02, TPL-01–06, PAR-05E-01–30, UNIQUE_EXPLORATION_TARGETS poza MET; agregacja przed zaokrągleniem, remisy 1,2,2,4. REC-04F-DEC-01 A: jeden główny warunek wspólnego celu, niezależne cele i kamienie milowe, brak dodatkowego progu liczby osób; AND/OR i SC-04D-29 TARGET. Dziesięć TimeWindow, [start,end), START_TIME; FULLY_CONTAINED i ELIGIBLE_FRAGMENT TARGET; effective_start prywatnych celów, CFG-08 i L0; LOCKED/RESTRICTABLE/OVERRIDABLE/INHERITED; niezmienne opublikowane wersje, osiem warunków finalizacji i osiem podstaw oceny ponownego otwarcia 04E; świadczenie odrębne. Nie zmieniać żadnej reguły przez organizację nawigacji.

Indoor Assurance: rzeczywisty przebieg HR dla oficjalnych indoor L1/L2; L0 dopuszczalne bez HR w zakresie reguł; L3 i AC-063–068 PROPOSED. Dwie ścieżki rzeczywistego GPS, brak fizycznego zaliczenia virtual/manual/indoor; CAL-05C-01–08 kandydaci. E-bike/indoor nie oznaczają automatycznej kwalifikacji. Cztery osie PRIV: widoczność, autoryzacja, prawo i cel wykorzystania (podstawa i cel odrębne w DATA), kwalifikacja. Zachować 16 kategorii retencji, 7 klas/4 priorytety komunikacji, 9 kategorii spraw/4 priorytety/7 etapów, 8 faz i 12 procedur OPS. Bez nowych terminów, SLA, licencji, RPO/RTO, dostępności API ani bezwarunkowego eksportu.

Dodatkowo obowiązuje szczegółowy indeks v2.18 §6: REC-05B 16 MD, 8 MET, 4 REG, 10 CAT, 8 CFG, 30 DOM, 36 SC, 24 AC; REC-05C 18 MD, 4 OBJ, 3 GEO, 2 EXP, 8 CAL, 36 DOM, 40 SC, 16 EDGE, 28 AC; 05D 24 MD, 39 DOM, 42 SC, 20 EDGE, 24 AC; 05E 30 PAR, 22 MD, 44 DOM, 44 SC, 22 EDGE, 22 AC; 05F 14 INT, 17 GAP, 50 SC, 50 AC. 06F: 6 VAL, 15 INT, 18 GAP, 32 SC/EDGE/AC; MX-01 indeks 793 ID, MX-02/03 po 101 wierszy i po 213 powiązań, MX-04 10 par polityk, MX-05 kompetencje warunkowe, MX-06 16 kategorii retencji (TO VALIDATE), MX-07 9 CORE i 4 filary, MX-08 14 INT-05F i 17 GAP-05F, MX-09 14 MVP/6 TPL/30 PAR, MX-10 zakres, MX-11 8 RISK/10 BL/10 GATE, MX-12 32 przypadki i dowody. Akceptacja rejestru luk nie zamyka luk. 07A–D 48 MX; SC/EDGE/AC i przebiegi APPROVED / NOT RUN.

Zachować sześciowarunkową bramkę zakresu: konieczność dla zatwierdzonego celu, brak prostszego dopuszczonego rozwiązania, wartość użytkowa/pilotażowa, zgodność z integralnością i prywatnością, zależności i wpływ na wydanie, formalna akceptacja właściciela. INN-12 TERRITORY WAR/TOGETHER/PERSONAL PROPOSED BACKLOG. Nie tworzyć sztucznych cykli dla pomocy, praw osoby, prywatnego celu ani wydarzenia bez wyniku. Nie ustalać nowych podstaw prawnych, retencji, taryfikatorów, SLA, licencji, RPO/RTO, progów, algorytmów, eksportu, nowych instancji odwoławczych, BI czy uniwersalnych uprawnień. Zachować wszystkie zasady 07A–C z v2.18 §5.1 i pełnych źródeł: jeden organizator wiodący, współorganizacja bez łączenia praw, TPL-06 prywatny bez oficjalnej finalizacji, odrębne kwalifikacja i odpowiedzialność, minimalne dowody, lokalne i globalne skutki, kontrolowane wersje, korekty i rozliczenia, odrębne świadczenie partnera, właściwy routing, konflikt interesów, odwołania, incydenty, ślad i przywracanie bez odtwarzania utraconych praw. Nie tworzyć nowej funkcji z samego projektu UX.

## 7. Ryzyka, blockery i bramki

Zachować v2.18 §7, v2.17 §7, v2.16 §7 i v2.15 §7; GAP-05F-01–17, INT-05F-01–14, GAP-06F-01–18, INT-06F-01–15, RISK-04-01–08, BL-01–10 i GATE-03-01–10. Żaden status nie jest aktualizowany przez 07D.

| BL | Kwestia | Stan zachowany |
|---|---|---|
| BL-01 | Aktualny branch, PR, SHA i CI | UNVERIFIED |
| BL-02 | Zgodność istniejącego kodu | Wymaga audytu |
| BL-03 | Istniejąca integracja Intervals.icu | Do odnalezienia |
| BL-04 | Dostępy API partnerów | Niepotwierdzone |
| BL-05 | ROUVY — dane | Do weryfikacji |
| BL-06 | Licencje, retencja i prawa do danych | OPEN |
| BL-07 | Kalibracja anti-cheat | Wymaga danych |
| BL-08 | Wydajność importu masowego | Nieprzetestowana |
| BL-09 | Dodatkowe wymagania Indoor | Do dopracowania |
| BL-10 | Pełny MASTER STATE v1.1 | Odzyskany częściowo |

| GAP-06F | Kwestia | Stan zachowany |
|---|---|---|
| GAP-06F-01 | Widoczność vs kwalifikacja | RESOLVED IN PRINCIPLE |
| GAP-06F-02 | Zgoda vs komunikat lub regulamin | RESOLVED IN PRINCIPLE |
| GAP-06F-03 | Usuwanie vs historia i spór | OPEN — GAP-05F-12/BL-06 |
| GAP-06F-04 | Prywatność vs dowód sportowy | RESOLVED IN PRINCIPLE |
| GAP-06F-05 | Ochrona agregatów vs poprawność sumy | RESOLVED IN PRINCIPLE / walidacja OPEN |
| GAP-06F-06 | Priorytet sprawy vs priorytet komunikatu | RESOLVED IN PRINCIPLE |
| GAP-06F-07 | Lokalna kompetencja vs skutek globalny | RESOLVED IN PRINCIPLE / AUTH OPEN |
| GAP-06F-08 | Ciągłość organizacji vs prawo osoby | RESOLVED IN PRINCIPLE |
| GAP-06F-09 | Niejednoznaczna chronologia transferu | OPEN — GAP-05F-14 |
| GAP-06F-10 | Nierozstrzygnięty spór vs finalizacja | RESOLVED IN PRINCIPLE |
| GAP-06F-11 | Prywatna korekta vs FINALIZED | RESOLVED IN PRINCIPLE |
| GAP-06F-12 | Powtórzenie i odtworzenie vs utracone prawa | OPEN — GAP-05F-11/12 |
| GAP-06F-13 | Indoor i GPS: parametry produkcyjne | OPEN — kalibracja |
| GAP-06F-14 | CONNECT: prawa i dostępność | OPEN — GAP-05F-15/BL-06 |
| GAP-06F-15 | Brak pełnego AUTH i surowych źródeł | OPEN — SOURCE VERIFICATION INCOMPLETE |
| GAP-06F-16 | Stan infrastruktury i testy | OPEN — NOT RUN |
| GAP-06F-17 | Egzekwowanie sankcji po usunięciu konta | OPEN — BL-06 |
| GAP-06F-18 | Brak zatwierdzonej kombinacji katalogowej | RESOLVED IN PRINCIPLE; brak podstawy blokuje konkretną publikację |

RISK-04-01–08 pojęciowo rozwiązane, technicznie NOT VERIFIED; GATE-03-01–10 (audyt, KEEP/MODIFY/REPLACE, testy jednostkowe, integracyjne, izolacja i uprawnienia, runtime proof GPS, rozliczanie wkładów, walidacja danych, prawa/integracje, akceptacja CORE) NOT RUN / NOT VERIFIED. Wszystkie stany GAP-05F zachowane według v2.9/05F. GAP-05F-12 / BL-06 OPEN; GAP-05F-14 / GAP-06F-09 OPEN; GAP-05F-16 / GAP-06F-15 OPEN. Żadnego blockera nie zamknięto. Nie zastępować dowodu prawnego, licencyjnego, technicznego lub użyteczności odbiorem dokumentu.

Zachować klasyfikację dowodów 06F: PASS/FAIL/BLOCKED/NOT VERIFIED/NOT RUN/uzasadnione NOT APPLICABLE. Zachować projekcje ryzyk 07A–C oraz 07D A §11: rozrost menu, dominacja rywalizacji, prywatność PROGRESS, utrata praw, rozproszenie RIDE, fałszywy stan zapisu i wyniku, duplikacja, nieosiągalna pomoc/prawa osoby, pomylenie kontekstu, rozrost MVP, niepełne źródła. Są to hipotezy i warunki przyszłych dowodów, nie wyniki badań. Pełne środki ograniczające i warunki dowodów pozostają w źródłowych rejestrach.

## 8. Stan techniczny i mandat

| Pole | Stan |
|---|---|
| Repozytorium | karnalooch/stunning-pancake |
| Aktywny branch / PR / HEAD SHA | UNVERIFIED |
| CI | UNVERIFIED; nie analizowano runu |
| Audyt repozytorium | NOT STARTED |
| SC/EDGE/AC i GATE-03 | NOT RUN |
| Walidacja prawna/licencyjna/techniczna/użyteczności | NOT VERIFIED / NOT RUN |
| Zmiany kodu / migracje / nowe PR | 0 / 0 / 0 |
| Zmiany infrastruktury / rozszerzenia MVP | 0 / 0 |
| Nowe role / kompetencje / obiekty / relacje / zmiany kardynalności | 0 / 0 / 0 / 0 / 0 |
| Architektura informacji i nawigacja logiczna | APPROVED (07D) |
| Finalne ekrany / design system / prototypy | 0 / 0 / 0 |
| Gotowość do wydania i pilotażu | NOT VERIFIED |
| Aktywny podetap | Brak; 07E ON HOLD |

## 9. Czego nie powtarzać i jeden następny krok

Nie otwierać ponownie PRODUCT-00–06, REC-04F/05A–C ani 07A–D bez konkretnej różnicy źródłowej. Nie powtarzać decyzji, formalnych odbiorów i rekonstrukcji. Nie odtwarzać nieznanej treści z liczby ID, nie zastępować źródeł pamięcią. Nie zmieniać załączników. Odbiór nie oznacza implementacji ani gotowości do pilotażu.

| Podetap | Zakres | Stan |
|---|---|---|
| 07A | Persony, konteksty i zakres interfejsów | CLOSED / APPROVED |
| 07B | Ścieżki sportowca i onboarding | CLOSED / APPROVED |
| 07C | Ścieżki organizatora i zarządzającego organizacją | CLOSED / APPROVED |
| 07D | Architektura informacji i nawigacja | CLOSED / APPROVED |
| 07E | Makiety, design system i prototypy | NOT STARTED / ON HOLD |
| 07F | Walidacja użyteczności i pokrycia MVP | NOT STARTED / ON HOLD |
| 08 | Product Readiness i plan pilotażu | NOT STARTED |

Kolejność 07E → 07F → 08 → Product Definition Gate → audyt → KEEP/MODIFY/REPLACE → projekt techniczny → implementacja → walidacja → pilotaż Grupetto → pilotaż instytucjonalny pozostaje bez zmian.

**Jeden następny krok po odrębnej autoryzacji właściciela:** PRODUCT-07E — makiety, design system i prototypy. Najpierw odczytać v2.19 i pełne A (07D), v2.18/07C, v2.17/07B, v2.16/07A, v2.15/06F oraz dostępne wcześniejsze nadrzędne źródła. Potwierdzić stan, następnie przedstawić plan i decyzje z wariantami, uzasadnieniami i rekomendacjami. Oprzeć się na 39 NAV, 40 TASK/FLOW, zatwierdzonej hierarchii i przejściach, 17 PER, 12 CTX, 9 IF, RIDE/PERSONAL/OPERATIONS, równorzędnych filarach, prywatnym PROGRESS, mobile-first sportowca, desktop-first złożonych operacji, jednej tożsamości o dwóch natężeniach, historycznym kierunku pixel art i liczniku, dostępności, aktualnych kompetencjach i granicach CORE. Przed tworzeniem makiet/systemu/prototypów uzyskać akceptację planu i decyzji. Nie narzucać liczby ekranów z liczby NAV. Nie rozpoczynać 07E w tej sesji ani 07F przed odbiorem 07E; bez rozszerzeń MVP, audytu, kodu, migracji, PR. W świeżym czacie: „Kontynuuj z ostatniego MASTER STATE. Najpierw odczytaj stan i potwierdź jeden następny krok.”

Decyzje redakcyjne: jeden nowy pełny załącznik i odrębne poprzedniki, zgodnie z dotychczasową konwencją. Aktualizacja statusu, bilansu i mandatu wyłącznie w części nadrzędnej; żadnych nowych decyzji produktowych. Brak surowych bajtów poprzedników i niepełny AUTH jawnie zachowane. Nie deklaruje się nowego dowodu integralności poprzedników. Nie powtarzano regresji semantycznej.

## Załącznik A — pełna niezmieniona specyfikacja PRODUCT-07D v0.1

Załącznik jest zatwierdzonym plikiem o SHA-256 `097a1877df39644a403eb2c6b3ba12d6cd5e8a5074c6bc208616de05595c871c`. Historyczne statusy PROPOSED/PENDING, 0/16 i instrukcje opracowania pozostają bez edycji. Aktualny status odbioru i mandat określają §§1–9 niniejszego checkpointu.

<!-- BEGIN IMMUTABLE PRODUCT-07D v0.1 -->
# 4VELO — PRODUCT-07D v0.1
## Architektura informacji i nawigacja
**Data:** 2026-12-13  
**Projekt:** 4VELO · `karnalooch/stunning-pancake`  
**Faza:** Product Definition  
**Baza:** MASTER STATE v2.18 — PRODUCT-07C CLOSED  
**Status:** SPECIFICATION PROPOSED / FORMAL ACCEPTANCE PENDING  
**Mandat:** IA-07D-01–30 B APPROVED; plan rejestrów i 40 przyporządkowań APPROVED.  
**Stan dokumentacyjny:** SOURCE VERIFICATION INCOMPLETE  
**Zakres:** wyłącznie 07D; 07E/F i 08 nierozpoczęte. Bez makiet, design systemu, prototypów, audytu, kodu, migracji, PR i rozszerzenia MVP.

## 0. Mandat i pierwszeństwo

Właściciel zatwierdził 30 decyzji B, wstępne przyporządkowanie 40 TASK/FLOW, proponowaną hierarchię i plan szczegółowy. Uwagi: brak. Akceptacja dotyczy decyzji i planu, nie gotowej specyfikacji. NAV, REQ, SC, EDGE, AC, reguły przejść, przebiegi i macierze poniżej są PROPOSED; próby NOT RUN. Formalny odbiór odrębny. Nie powtarzać wcześniejszych zatwierdzeń. Nazwy NAV to logiczne miejsca informacji i czynności, nie nowe obiekty, role, kompetencje, relacje, kardynalności, procedury, stany, ekrany ani techniczne trasy URL. W razie kolizji pierwszeństwo mają zatwierdzone źródła i ich wersje; blokować dotknięty skutek, nie niezależne działania; kontrolowany diff i decyzja właściciela, nie rekonstrukcja przez UX. A/C z planu nie są aktywne.

## 1. Źródła i integralność

| Źródło | Odczyt i dowód | SHA-256 oczekiwany, NIE przeliczany teraz |
| --- | --- | --- |
| v2.18 | Pełny TEXT READ 2839/2839 linii w otwarciu 07D; ponowne odczyty §2–5 i A; surowe bajty odmówione | 94b211da02f77144a6468c260c6b29b0919f0ebc22a02fcb017f89388d3b7dc4 |
| 07C v0.1 | 2491/2491 TEXT READ; TEXT MATCH A vs samodzielny tekst w 7 kolejnych zakresach, trim na granicach; RAW UNAVAILABLE | a39ace6f9b51bf8b7e8c2aba70c56681a7bdbfbb45a4c53ef5ed9c65b5c252c8 |
| v2.17 / 07B | 2804/2804 TEXT READ w otwarciu, z A; ponowiony wyciąg JRN; historyczny TEXT MATCH i BYTE MATCH, bez nowego porównania | 91648a6cb59cb73f948a88c31e71871a8f0ab5abec8765f56285c85c6d9c5d61 / 6ef0a4792ad62f6028a42ae27e66aca8f3c571c201d98d1a2a4700446fb1d55b |
| v2.16 / 07A | 2008/2008 TEXT READ z A w otwarciu; ponowny wyciąg UX, PER, CTX i IF | 2c5b5f6e305e41444dd57e5a9d46819e79542dbaa45b3baf9646f720a397b260 / a8446cfb2c3a12046830cd451265413b329bec584fb4e77abb235b8eadef1982 |
| v2.15 / 06F | 2302/2302 TEXT READ z A w otwarciu; ponowne wyciągi rejestrów 101 decyzji, MX-02 i 32 AC | 9fce413c987ce5df32c385f95f885eb700608bd08b69471fcc113909771517d6 / 17b0783387967debb5047a4d2ff44ce055990311bb01d3e06dda46f9809e961d |
| v2.14–v2.5 | PARTIAL TEXT READ po 120 linii w otwarciu; zachowane historyczne pełne odczyty i hashe według v2.18 §2.1 | według indeksu v2.18, bez nowych pomiarów |
| v1.2–v2.4, PRODUCT-00–04, REC i aneksy | PARTIAL / REPORT READ w zakresie braków; zachowane wcześniejsze protokoły, nie odtwarzano oryginałów | nie przeliczano |

TEXT READ = pełny odczyt reprezentacji tekstowej, wycinek = PARTIAL TEXT READ. TEXT MATCH = porównanie dostępnego tekstu (bez otaczających białych znaków), REPORT READ = odczyt raportu, SHA MATCH = obliczenie hasha fizycznych bajtów i zgodność z oczekiwanym, BYTE MATCH = porównanie fizycznych reprezentacji. W obecnym opracowaniu nie uzyskano nowych SHA/BYTE MATCH wcześniejszych źródeł. Pięć hashy v2.18 §2.1 i dwa wcześniejsze porównania bajtowe pozostają dowodami historycznymi. Nie zastępować niedostępnych oryginałów plikami odtworzonymi z tekstu. SHA niniejszego nowego dokumentu jest osobną kontrolą wydania. Pełne AUTH-001–058 nadal NOT VERIFIED.

## 2. Stan nadrzędny i zakres nienaruszalny

| Etap | Stan |
| --- | --- |
| PRODUCT-00–06 | CLOSED / APPROVED; 06A–F 928 ID, 90/90, 101 B |
| REC-04F | CLOSED / REVALIDATED 9/9; wariant A |
| REC-05A, REC-05B | CLOSED / REVALIDATED po 12/12 |
| REC-05C | CLOSED / DOCUMENTATION APPROVED |
| 07A | CLOSED; 20 B, 238 ID, 12 MX, 16/16 |
| 07B | CLOSED; 26 B, 237 ID, 29 FLOW, 12 MX, 16/16 |
| 07C | CLOSED; 30 B, 251 ID, 11 FLOW, 12 MX, 16/16 |
| 07D | IN PROGRESS; decyzje 30/30 B; formalny odbiór 0/16 |
| 07E–F / 08 | ON HOLD / NOT STARTED |
| Product Definition Gate | NOT REACHED |

Zachować wszystkie 76 B, 726 ID, 36 MX, 48/48 odbioru 07A–C, 17 PER, 12 CTX, 9 IF, 40 TASK, 40 FLOW, 228 REQ, 152 SC, 76 EDGE, 76 AC i 40 przebiegów zintegrowanych 07B/C. Wcześniejsze SC/EDGE/AC APPROVED / NOT RUN. 07B D/I/O 55/35/11 dla 101 decyzji i 14/15/3 dla 32 AC; 07C odpowiednio 86/15/0 i 27/5/0, w tym korekta raportowa PRIV 11/4 i NOT 13/7. Żadna macierz nie zostaje zastąpiona.

Obowiązują w pełnym brzmieniu przez odniesienie wszystkie źródła wymienione w v2.18 §§2–7, v2.17, v2.16, v2.15 oraz ich poprzednikach i załącznikach. W szczególności PRODUCT-00–02: globalne konto, opcjonalny profil, wieloczłonkostwo, trzy polityki, pięć kontekstów AUTH, 17 ról, AUTH-001–058 (brak pełnej weryfikacji), 46 AC, 52 SC; aneks 02D v1.1. PRODUCT-03: ACT-01–16, 13 obiektów 03B, 62 AC, AC-063–068 Indoor PROPOSED, aneksy 03B/03C/03D v1.1. PRODUCT-04: 18 PRG, 68 MD, 53 OBJ, 132 DOM, 138 SC 04B–F + 4 SC 04A, 16 EDGE, 117 AC; wszystkie relacje/kardynalności. REC-04F 12 MD, 36 AC, 10 SC, 16 EDGE, 128/128 macierz; REC-05A 14 MVP, 6 TPL; REC-05B 136 ID i 120 SC–AC; REC-05C 155 ID i sześć relacji; 05D 149 ID, 05E 184 ID, 05F 131 ID i 134 mapowania AC. 06A–E 793 ID, 06F 135 ID, 12 MX, 101 mapowań decyzji i 101 AC. Wszystkie pozostają zatwierdzone, bez nowej akceptacji lub edycji.

Granica: CORE-01–09; CONNECT warunkowy i niezależny; COND-01–08, TARGET, INN-01–11 BACKLOG, INN-12 PROPOSED BACKLOG; sześciowarunkowa bramka rozszerzenia zachowana. Jedna Activity, deduplikacja, rewizje, niezależna kwalifikacja i historyczne ContributionAttribution; Participation–ParticipationPeriod 1..N; PersonalGoal–GoalCondition 1..N TARGET i jeden główny warunek w CORE. SettlementCycle → SettlementCase 0..N (odwrotnie 1); SettlementCase → SettlementDecision 0..N (odwrotnie 1). RuleSetVersion, RuleApplication, SettlementRevision i SettlementDecision bez zmian. MET-01–08 (MET-07 osobodni; bez MET-09), REG-01–04 (10/15/30/60 min, domyślnie 10), CAT-01–10, CFG-01–08, GEO-01–03, EXP-01–02, TPL-01–06, PAR-05E-01–30, UNIQUE_EXPLORATION_TARGETS poza MET; agregacja przed zaokrągleniem, remisy 1,2,2,4. REC-04F-DEC-01 A: jeden główny warunek wspólnego celu, niezależne cele i kamienie milowe, brak dodatkowego progu liczby osób; AND/OR i SC-04D-29 TARGET. Dziesięć TimeWindow, [start,end), START_TIME; FULLY_CONTAINED i ELIGIBLE_FRAGMENT TARGET; effective_start prywatnych celów, CFG-08 i L0; LOCKED/RESTRICTABLE/OVERRIDABLE/INHERITED; niezmienne opublikowane wersje, osiem warunków finalizacji i osiem podstaw oceny ponownego otwarcia 04E; świadczenie odrębne. Nie zmieniać żadnej reguły przez organizację nawigacji.

Indoor Assurance: rzeczywisty przebieg HR dla oficjalnych indoor L1/L2; L0 dopuszczalne bez HR w zakresie reguł; L3 i AC-063–068 PROPOSED. Dwie ścieżki rzeczywistego GPS, brak fizycznego zaliczenia virtual/manual/indoor; CAL-05C-01–08 kandydaci. E-bike/indoor nie oznaczają automatycznej kwalifikacji. Cztery osie PRIV: widoczność, autoryzacja, prawo i cel wykorzystania (podstawa i cel odrębne w DATA), kwalifikacja. Zachować 16 kategorii retencji, 7 klas/4 priorytety komunikacji, 9 kategorii spraw/4 priorytety/7 etapów, 8 faz i 12 procedur OPS. Bez nowych terminów, SLA, licencji, RPO/RTO, dostępności API ani bezwarunkowego eksportu.

## 3. Hierarchia i katalog miejsc docelowych

Poziom 0: jedno konto i trzy konteksty. Poziom 1: nadrzędne obszary. Poziom 2: właściwa lista/zbiór informacji, jeśli jest potrzebny. Poziom 3: szczegół, a następnie dopuszczona czynność. Nie wymuszać przechodzenia przez wszystkie poziomy: odnośnik jest alternatywnym wejściem, nie grantem. Dzisiaj to neutralne osobiste wejście, nie dodatkowy mechanizm feedu. Pięć głównych miejsc PERSONAL: Dzisiaj, Aktywności, Cztery filary, Organizacje, Konto; odrębna bezpośrednia czynność rozpoczęcia jazdy. W tabeli rodzic Dzisiaj dla głównych miejsc oznacza możliwość dojścia z neutralnego wejścia, nie obowiązkowe przejście przez Dzisiaj. Komunikaty i pomoc mają niezależne wejścia; prawa osoby także bez aktywnego konta w zweryfikowanym zakresie. OPERATIONS grupuje zadania według pracy i właściwego zakresu. NAV-27 ma dwie perspektywy: zgłaszający w PERSONAL (CTX-07A-07, IF-07A-02, wejście przez NAV-16, bez wymagania NAV-26), uprawniona decyzja w OPERATIONS (CTX-07A-10, IF-07A-03/07, wejście przez NAV-26); to odrębne drogi w ramach istniejącego zadania, nie automatyczne przejście zgłaszającego do operacji ani przekazanie kompetencji. W FLOW-07C-30 zapis 16 → 27 → 26 oznacza osobistą inicjację i osobny punkt styku z kontekstem właściwej obsługi, a nie sekwencję obowiązkową dla tej samej osoby. NAV-39 to punkt styku istniejących praw osoby z operacyjną procedurą, nie nowy moduł.

RIDE: 03 → 04 ↔ 05 → 06, tylko fakty i niezbędne czynności do chwili rzeczywistego zakończenia zapisu. Następnie 10 → 09, jeśli właściwe. PERSONAL: pięć głównych miejsc, równorzędne 12–15 pod 11; powiązania 07/09 z filarami, 16 → 18 → 19, 20 → 21/22/23, niezależne 24 i 25. OPERATIONS: 26 → 27/30/34/35/37/38; 27 → 28/29, 30 → 31/32/33, 35 → 36, 38 → 39. Alternatywne wejścia z właściwego programu, sprawy i komunikatu nie kopiują obiektów. Nie ustalać bottom bar, sidebar, fizycznych kart, gestów ani technicznych tras.

### NAV-07D-01 — Dzisiaj

**Rodzic logiczny:** wejście kontekstowe. **Konteksty:** CTX-07A-05. **Interfejsy:** IF-07A-02. **Zakres informacji i ograniczenie:** Neutralny start: dostępne zadania i fakty o własnym koncie, bez feedu, rekomendacji i rankingu globalnego.
**Ślad zadań:** FLOW-07B-01, FLOW-07B-04. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-02 — Wprowadzenie i konto

**Rodzic logiczny:** NAV-07D-01. **Konteksty:** CTX-07A-05. **Interfejsy:** IF-07A-02, IF-07A-08. **Zakres informacji i ograniczenie:** Opcjonalne wprowadzenie, konto globalne, dopuszczona informacja przed logowaniem; bez obowiązkowej persony.
**Ślad zadań:** FLOW-07B-01. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-03 — Przygotowanie zapisu

**Rodzic logiczny:** wejście kontekstowe. **Konteksty:** CTX-07A-01. **Interfejsy:** IF-07A-01. **Zakres informacji i ograniczenie:** Rodzaj i faktyczna dostępność pomiarów, wymagania właściwego kontekstu; start nie gwarantuje kwalifikacji.
**Ślad zadań:** FLOW-07B-04, FLOW-07B-05. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-04 — Aktywna rejestracja

**Rodzic logiczny:** NAV-07D-03. **Konteksty:** CTX-07A-02, CTX-07A-03. **Interfejsy:** IF-07A-01. **Zakres informacji i ograniczenie:** Istniejący własny zapis outdoor/indoor; stan, jednostki, dostępne pomiary, niezbędne sterowanie.
**Ślad zadań:** FLOW-07B-05, FLOW-07B-06, FLOW-07B-07, FLOW-07B-08, FLOW-07B-09. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-05 — Istotny problem zapisu

**Rodzic logiczny:** NAV-07D-04. **Konteksty:** CTX-07A-02, CTX-07A-03, CTX-07A-04. **Interfejsy:** IF-07A-01. **Zakres informacji i ograniczenie:** Minimalny komunikat i potrzebna czynność zgodnie z NOT-06C-18, szczegóły odroczone.
**Ślad zadań:** FLOW-07B-06, FLOW-07B-07, FLOW-07B-08. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-06 — Zakończenie i odzyskiwanie

**Rodzic logiczny:** NAV-07D-03. **Konteksty:** CTX-07A-04. **Interfejsy:** IF-07A-01. **Zakres informacji i ograniczenie:** Stan zakończenia, zachowania danych i odzyskania; brak gwarancji; jeżeli trwa zapis nadal RIDE.
**Ślad zadań:** FLOW-07B-08, FLOW-07B-09, FLOW-07B-10. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-07 — Aktywności

**Rodzic logiczny:** NAV-07D-01. **Konteksty:** CTX-07A-06. **Interfejsy:** IF-07A-02. **Zakres informacji i ograniczenie:** Jedna historia właściciela, źródła, stan przetworzenia; odnośniki do właściwych kwalifikacji.
**Ślad zadań:** FLOW-07B-11, FLOW-07B-12, FLOW-07B-13, FLOW-07B-14, FLOW-07B-15, FLOW-07B-24. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-08 — Dodawanie aktywności

**Rodzic logiczny:** NAV-07D-07. **Konteksty:** CTX-07A-06. **Interfejsy:** IF-07A-02. **Zakres informacji i ograniczenie:** Wspólna intencja; odrębne FIT/GPX i wpis ręczny, prawa, deduplikacja, L0 i ograniczenia źródła.
**Ślad zadań:** FLOW-07B-10, FLOW-07B-11, FLOW-07B-12. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-09 — Szczegóły aktywności

**Rodzic logiczny:** NAV-07D-07. **Konteksty:** CTX-07A-06. **Interfejsy:** IF-07A-02. **Zakres informacji i ograniczenie:** Kanoniczna Activity, rewizje, źródło, metryki, kwalifikacja per kontekst; dopuszczone korekty.
**Ślad zadań:** FLOW-07B-09, FLOW-07B-10, FLOW-07B-11, FLOW-07B-12, FLOW-07B-13, FLOW-07B-14, FLOW-07B-22, FLOW-07B-24, FLOW-07B-25. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-10 — Podsumowanie i stan przetwarzania

**Rodzic logiczny:** NAV-07D-09. **Konteksty:** CTX-07A-06. **Interfejsy:** IF-07A-02. **Zakres informacji i ograniczenie:** Rzeczywisty rezultat zapisu/importu i przetworzenia; oczekiwanie nie jest odmową ani finalizacją.
**Ślad zadań:** FLOW-07B-09, FLOW-07B-10, FLOW-07B-11, FLOW-07B-14. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-11 — Cztery filary

**Rodzic logiczny:** NAV-07D-01. **Konteksty:** CTX-07A-07, CTX-07A-08. **Interfejsy:** IF-07A-02. **Zakres informacji i ograniczenie:** Równorzędne wejścia; opcjonalne wyróżnienie bieżącego celu, bez ukrywania pozostałych.
**Ślad zadań:** FLOW-07B-03, FLOW-07B-19, FLOW-07B-20, FLOW-07B-21, FLOW-07B-23. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-12 — COMPETE

**Rodzic logiczny:** NAV-07D-11. **Konteksty:** CTX-07A-07. **Interfejsy:** IF-07A-02, IF-07A-08. **Zakres informacji i ograniczenie:** Dopuszczone programy, klasyfikacje i wyniki, aktualne zasady, kwalifikacja i odwołanie.
**Ślad zadań:** FLOW-07B-19. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-13 — COOPERATE

**Rodzic logiczny:** NAV-07D-11. **Konteksty:** CTX-07A-07. **Interfejsy:** IF-07A-02, IF-07A-08. **Zakres informacji i ograniczenie:** Wspólne cele, niezależne wkłady, kamienie milowe i dopuszczony postęp.
**Ślad zadań:** FLOW-07B-20. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-14 — EXPLORE

**Rodzic logiczny:** NAV-07D-11. **Konteksty:** CTX-07A-07, CTX-07A-08. **Interfejsy:** IF-07A-02, IF-07A-08. **Zakres informacji i ograniczenie:** Miejsca, obszary, dowody własnych odwiedzin; fizyczność, prawa i brak nawigacji drogowej.
**Ślad zadań:** FLOW-07B-21, FLOW-07B-22. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-15 — PROGRESS

**Rodzic logiczny:** NAV-07D-11. **Konteksty:** CTX-07A-08. **Interfejsy:** IF-07A-02. **Zakres informacji i ograniczenie:** Prywatne cele, regularność i statystyki, bez oficjalnej finalizacji, publikacji lub rankingu.
**Ślad zadań:** FLOW-07B-23, FLOW-07B-24. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-16 — Organizacje

**Rodzic logiczny:** NAV-07D-01. **Konteksty:** CTX-07A-07. **Interfejsy:** IF-07A-02. **Zakres informacji i ograniczenie:** Dopuszczone informacje, własne członkostwa i ich polityki; nie nadaje kompetencji operacyjnej.
**Ślad zadań:** FLOW-07B-16, FLOW-07C-30. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-17 — Członkostwo

**Rodzic logiczny:** NAV-07D-16. **Konteksty:** CTX-07A-07. **Interfejsy:** IF-07A-02. **Zakres informacji i ograniczenie:** Własne członkostwo i dopuszczone czynności, trzy polityki niezależne od widoczności.
**Ślad zadań:** FLOW-07B-16. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-18 — Program i zasady

**Rodzic logiczny:** NAV-07D-11. **Konteksty:** CTX-07A-07. **Interfejsy:** IF-07A-02, IF-07A-08. **Zakres informacji i ograniczenie:** Właściwy program, wersja, warunki, okres i widoczność; alternatywne wejście z organizacji.
**Ślad zadań:** FLOW-07B-03, FLOW-07B-17, FLOW-07B-18, FLOW-07B-19, FLOW-07B-20, FLOW-07B-21, FLOW-07B-26. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-19 — Własne uczestnictwo

**Rodzic logiczny:** NAV-07D-18. **Konteksty:** CTX-07A-07. **Interfejsy:** IF-07A-02. **Zakres informacji i ograniczenie:** Udział, kategoria, reprezentacja i okres; historyczny kontekst i skutki odrębne od członkostwa.
**Ślad zadań:** FLOW-07B-17, FLOW-07B-18, FLOW-07B-19, FLOW-07B-20. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-20 — Konto

**Rodzic logiczny:** NAV-07D-01. **Konteksty:** CTX-07A-05, CTX-07A-09. **Interfejsy:** IF-07A-02. **Zakres informacji i ograniczenie:** Globalne konto i opcjonalny profil, preferencje i wejścia do własnych danych.
**Ślad zadań:** FLOW-07B-02, FLOW-07B-15, FLOW-07B-25, FLOW-07B-26, FLOW-07B-27, FLOW-07B-28. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-21 — Prywatność i zgody

**Rodzic logiczny:** NAV-07D-20. **Konteksty:** CTX-07A-09. **Interfejsy:** IF-07A-02. **Zakres informacji i ograniczenie:** Cztery osie PRIV, cel i podstawa, widoczność, wersje dokumentów i zgody; właściwe skutki.
**Ślad zadań:** FLOW-07B-02, FLOW-07B-25, FLOW-07B-26. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-22 — Źródła i integracje

**Rodzic logiczny:** NAV-07D-20. **Konteksty:** CTX-07A-06, CTX-07A-09. **Interfejsy:** IF-07A-02, IF-07A-09. **Zakres informacji i ograniczenie:** Źródła CORE oraz CONNECT tylko warunkowo; odłączenie i stan danych, bez przymusu dostawcy.
**Ślad zadań:** FLOW-07B-15. **Zakres:** CORE; IF-07A-09 wyłącznie warunkowy CONNECT.

### NAV-07D-23 — Prawa osoby i cykl konta

**Rodzic logiczny:** NAV-07D-20. **Konteksty:** CTX-07A-09. **Interfejsy:** IF-07A-02, IF-07A-06. **Zakres informacji i ograniczenie:** Właściwa procedura także bez aktywnego konta; weryfikacja osoby, retencja bez domysłów.
**Ślad zadań:** FLOW-07B-27. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-24 — Komunikaty i preferencje

**Rodzic logiczny:** NAV-07D-01. **Konteksty:** CTX-07A-09. **Interfejsy:** IF-07A-02. **Zakres informacji i ograniczenie:** Dostępne komunikaty, klasy i priorytety 06C, odnośniki z ponowną kontrolą praw.
**Ślad zadań:** FLOW-07B-28. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-25 — Pomoc i własna sprawa

**Rodzic logiczny:** NAV-07D-01. **Konteksty:** CTX-07A-09. **Interfejsy:** IF-07A-02, IF-07A-06. **Zakres informacji i ograniczenie:** Inicjowanie, dopuszczone śledzenie i odwołanie; także właściwa droga bez członkostwa.
**Ślad zadań:** FLOW-07B-27, FLOW-07B-29. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-26 — Kontekst OPERATIONS

**Rodzic logiczny:** wejście kontekstowe. **Konteksty:** CTX-07A-10, CTX-07A-11, CTX-07A-12. **Interfejsy:** IF-07A-03, IF-07A-04, IF-07A-05, IF-07A-06, IF-07A-07. **Zakres informacji i ograniczenie:** Jawny zakres organizacji/programu/cyklu albo istniejącej operacji globalnej, aktualna kompetencja; brak sumowania praw.
**Ślad zadań:** FLOW-07C-30, FLOW-07C-31, FLOW-07C-32, FLOW-07C-33, FLOW-07C-35, FLOW-07C-36, FLOW-07C-37, FLOW-07C-39, FLOW-07C-40. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-27 — Organizacja i aktywacja

**Rodzic logiczny:** NAV-07D-26. **Konteksty:** CTX-07A-07, CTX-07A-10. **Interfejsy:** IF-07A-02, IF-07A-03, IF-07A-07. **Zakres informacji i ograniczenie:** Zgłoszenie dostępne bez uprawnienia zatwierdzającego; osobne przyjęcie, decyzja i aktywacja.
**Ślad zadań:** FLOW-07C-30, FLOW-07C-31, FLOW-07C-32. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-28 — Odpowiedzialność i ciągłość

**Rodzic logiczny:** NAV-07D-27. **Konteksty:** CTX-07A-10. **Interfejsy:** IF-07A-03, IF-07A-07. **Zakres informacji i ograniczenie:** Istniejące przypisania, właściwy zakres i eskalacja, bez nadawania nowych ról.
**Ślad zadań:** FLOW-07C-31. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-29 — Członkowie i uczestnicy

**Rodzic logiczny:** NAV-07D-27. **Konteksty:** CTX-07A-10, CTX-07A-11. **Interfejsy:** IF-07A-03, IF-07A-04. **Zakres informacji i ograniczenie:** Odrębne członkostwo, Participation/Enrollment, CAT, okres i reprezentacja.
**Ślad zadań:** FLOW-07C-32. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-30 — Programy operacyjne

**Rodzic logiczny:** NAV-07D-26. **Konteksty:** CTX-07A-11. **Interfejsy:** IF-07A-04. **Zakres informacji i ograniczenie:** Właściwe programy, organizator wiodący i współorganizatorzy, zakres odpowiedzialności.
**Ślad zadań:** FLOW-07C-33, FLOW-07C-34, FLOW-07C-35. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-31 — Konfiguracja programu

**Rodzic logiczny:** NAV-07D-30. **Konteksty:** CTX-07A-11. **Interfejsy:** IF-07A-04. **Zakres informacji i ograniczenie:** TPL/PAR, dopuszczone kombinacje i ograniczenia; robocze nie jest opublikowane.
**Ślad zadań:** FLOW-07C-33, FLOW-07C-34. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-32 — Publikacja i wersje

**Rodzic logiczny:** NAV-07D-30. **Konteksty:** CTX-07A-11. **Interfejsy:** IF-07A-04. **Zakres informacji i ograniczenie:** Warunki, podstawa, porównanie wersji, kontrolowana zmiana i skutek.
**Ślad zadań:** FLOW-07C-34. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-33 — Monitoring programu

**Rodzic logiczny:** NAV-07D-30. **Konteksty:** CTX-07A-11. **Interfejsy:** IF-07A-04, IF-07A-05. **Zakres informacji i ograniczenie:** Dopuszczone wyniki i agregaty, fakty kwalifikacji, żadnego prywatnego PROGRESS ani nowego BI.
**Ślad zadań:** FLOW-07C-35, FLOW-07C-37. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-34 — Kwalifikacja i dowody

**Rodzic logiczny:** NAV-07D-26. **Konteksty:** CTX-07A-11, CTX-07A-12. **Interfejsy:** IF-07A-05, IF-07A-06. **Zakres informacji i ograniczenie:** Minimalny dopuszczony zakres materiału, L0/L1/L2, GPS, odpowiedzialność odrębna.
**Ślad zadań:** FLOW-07C-36, FLOW-07C-39. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-35 — Rozliczenia

**Rodzic logiczny:** NAV-07D-26. **Konteksty:** CTX-07A-11. **Interfejsy:** IF-07A-05. **Zakres informacji i ograniczenie:** Właściwy cykl, warunki finalizacji i niezależne skutki; nie dotyczy prywatnego celu.
**Ślad zadań:** FLOW-07C-37, FLOW-07C-38. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-36 — Korekty i ponowne otwarcie

**Rodzic logiczny:** NAV-07D-35. **Konteksty:** CTX-07A-11, CTX-07A-12. **Interfejsy:** IF-07A-05, IF-07A-06. **Zakres informacji i ograniczenie:** Rewizje, istniejące podstawy, częściowe skutki i bezpieczne ponowienie.
**Ślad zadań:** FLOW-07C-38. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-37 — Obsługa spraw

**Rodzic logiczny:** NAV-07D-26. **Konteksty:** CTX-07A-12. **Interfejsy:** IF-07A-06. **Zakres informacji i ograniczenie:** Właściwy routing, dowody, konflikt interesów, rozstrzygnięcie i odwołanie.
**Ślad zadań:** FLOW-07C-36, FLOW-07C-38, FLOW-07C-39. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-38 — Administracja i incydenty

**Rodzic logiczny:** NAV-07D-26. **Konteksty:** CTX-07A-12. **Interfejsy:** IF-07A-07. **Zakres informacji i ograniczenie:** Wyłącznie istniejąca kompetencja lokalna/globalna, incydent, przywracanie i ślad; bez uniwersalnego odczytu.
**Ślad zadań:** FLOW-07C-40. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### NAV-07D-39 — Operacyjna realizacja praw osoby

**Rodzic logiczny:** NAV-07D-38. **Konteksty:** CTX-07A-12. **Interfejsy:** IF-07A-07, IF-07A-06. **Zakres informacji i ograniczenie:** Dopuszczona obsługa wniosku, podstawy i ślad; nie zależy od następcy organizacyjnego.
**Ślad zadań:** FLOW-07C-40. **Zakres:** CORE w istniejącym zakresie, bez rozszerzenia.

### 3.1. Reguły przejść i powrotu (opisowe, bez nowych identyfikatorów domenowych)

| Przejście | Warunek wejścia | Powrót / wyjątek |
| --- | --- | --- |
| PERSONAL → RIDE | Intencja rozpoczęcia, właściwy kontekst, dostępne dane; istniejący zapis ma pierwszeństwo | Powrót do istniejącego zapisu; brak nowego startu przy niepewności |
| RIDE → PERSONAL | Rzeczywiste zakończenie zapisu lub dopuszczona bezpieczna ścieżka bez naruszania NOT-06C-18 | Stan zakończenia i danych jawny; przy trwającym zapisie zachować ograniczenia RIDE |
| PERSONAL → OPERATIONS | Jawna intencja i aktualna istniejąca kompetencja w zakresie; zgłoszenie organizacji odrębne | Bez prawa: bezpieczne miejsce osobiste/organizacyjne; brak ujawnienia |
| OPERATIONS → PERSONAL | Wyraźny powrót do osobistego kontekstu | Nie przenosi danych operacyjnych, nie zatwierdza rozpoczętej operacji |
| OPERATIONS A → B | Wybór właściwego zakresu B i ponowna ocena praw, wersji i podstawy | Nie przenosi operacji, filtrów chronionych ani skutków A; niejawne zatwierdzenie niedopuszczalne |
| Właściwy szczegół z dowolnego dozwolonego wejścia | Aktualne prawa, widoczność, cel, podstawa i właściwy obiekt/właściwa wersja | Bezpieczny powrót do uprawnionego rodzica; brak ujawniania chronionego istnienia |
| Komunikat → szczegół | Ponowna ocena aktualności i praw, zachowanie 06C | Nieaktualne/odroczone: bez automatycznego skutku; w RIDE ograniczenie |
| Pomoc/prawa osoby → istniejąca procedura | Właściwy przedmiot i weryfikacja zgodna ze źródłami, także bez konta | Nie wymaga organizacji; ograniczenie materiału i danych innych osób |
| Utrata kompetencji / podstawy | Ponowna ocena przed odczytem i przed skutkiem | Zablokować konkretny skutek, nie przywracać praw poprzez historię, zachować niezależne zadania |
| Offline / wznowienie / częściowy rezultat | Tylko fakty potwierdzone i dopuszczony zakres lokalny | Nie obiecywać pełnego offline, nie duplikować Activity ani skutku |

Dla zmiany kontekstu: rozpoznaj intencję → właściwy zakres → uprawnienie do odczytu i prawo/cel danych → aktualną wersję → przedstaw dopuszczoną treść → przed skutkiem sprawdź warunki ponownie → pokaż rzeczywisty rezultat → bezpieczny powrót. Gdy stan nieznany, nie obiecuj wyniku; jeśli ujawnienie samego istnienia jest niedopuszczalne, komunikat neutralny. Nawigacja nie wykonuje operacji domenowej samym przejściem. Nie ustanawia mechanizmu zapisywania szkiców, wielozakładkowości, sesji offline, nowych stanów ani wymagania technicznego przechowywania historii.

### 3.2. Priorytety informacji i dostępność

| Kontekst | Najpierw | Następnie | Nie wprowadzać |
| --- | --- | --- | --- |
| RIDE | Fakt zapisu, dostępny pomiar i jednostka, niezbędna czynność | Istotne problemy według 06C; po zapisie szczegóły | Dekoracyjne animacje, ocena uczciwości na żywo, turn-by-turn |
| PERSONAL | Własna intencja, stan i cel; wszystkie filary osiągalne | Dopuszczone szczegóły, kwalifikacja, źródło, pomoc | Globalny Score, feed, wymuszony profil/klub, ukrywanie PROGRESS |
| OPERATIONS | Zakres, odpowiedzialność, wersja, warunek i skutek | Dopuszczone dowody, porównania, ślad, rzeczywiste rezultaty | Dowolne TPL/PAR, ręczny wynik, BI, uniwersalny odczyt |

Jedna tożsamość 4VELO o dwóch natężeniach: instrument sportowy w RIDE i bogatsze doświadczenie poza jazdą, z OPERATIONS podporządkowanym precyzji. Mobile-first sportowca, desktop-first złożonych zadań, dopuszczone proste mobilne operacje bez parytetu; brak nowego obowiązku wdrożenia klienta. Znaczenie stanu nie tylko kolor/ikona/gest/animacja; tekst, jednostka, aktualność i fakty dostępności mają znaczenie niezależne od oprawy. Szczegóły UX wizualnego 07E, walidacja 07F.

## 4. Decyzje i wymagania szczegółowe

### IA-07D-01 — Organizacja nawigacji

**B — APPROVED:** Według kontekstu i zadania.  
**Ścieżki:** FLOW-07B-01, FLOW-07B-04, FLOW-07B-16, FLOW-07C-30, FLOW-07C-39.  
**Miejsca docelowe:** NAV-07D-01, NAV-07D-02, NAV-07D-03, NAV-07D-16, NAV-07D-17, NAV-07D-26, NAV-07D-27, NAV-07D-34, NAV-07D-37.

- **REQ-07D-01** — Grupuj istniejące zadania w RIDE, PERSONAL i OPERATIONS; nie według technicznych obiektów.
- **REQ-07D-02** — Jedno konto umożliwia przejście między uprawnionymi kontekstami bez tworzenia nowej tożsamości.
- **REQ-07D-03** — Każde miejsce docelowe posiada ślad do zatwierdzonego TASK/FLOW i zakresu; nieznany zakres nie jest aktywną funkcją.

### IA-07D-02 — Hierarchia informacji

**B — APPROVED:** Główne obszary, listy, szczegóły i działania.  
**Ścieżki:** FLOW-07B-03, FLOW-07B-13, FLOW-07B-18, FLOW-07C-33, FLOW-07C-37.  
**Miejsca docelowe:** NAV-07D-07, NAV-07D-09, NAV-07D-11, NAV-07D-18, NAV-07D-19, NAV-07D-26, NAV-07D-30, NAV-07D-31, NAV-07D-33, NAV-07D-35.

- **REQ-07D-04** — Ustal główną kategorię, logiczną listę tam gdzie potrzebna, szczegół i dopuszczoną czynność.
- **REQ-07D-05** — Istotny fakt, kontekst i potrzebna decyzja poprzedzają szczegóły.
- **REQ-07D-06** — Odnośniki alternatywne prowadzą do tego samego znaczenia i nie tworzą kopii obiektu.

### IA-07D-03 — Miejsce startowe

**B — APPROVED:** Neutralny obszar Dzisiaj.  
**Ścieżki:** FLOW-07B-01, FLOW-07B-03, FLOW-07B-04, FLOW-07B-23.  
**Miejsca docelowe:** NAV-07D-01, NAV-07D-02, NAV-07D-03, NAV-07D-11, NAV-07D-15, NAV-07D-18.

- **REQ-07D-07** — Poza trwającą rejestracją neutralne wejście pokazuje dostępne zadania, nie obowiązkowy filar.
- **REQ-07D-08** — Wyróżnienie bieżącego celu nie ukrywa pozostałych filarów ani niezależnego CORE.
- **REQ-07D-09** — Dzisiaj nie ustanawia feedu, algorytmu rekomendacji ani nowego stanu sportowego.

### IA-07D-04 — Nawigacja PERSONAL

**B — APPROVED:** Stałe główne miejsca docelowe i przejścia kontekstowe.  
**Ścieżki:** FLOW-07B-01, FLOW-07B-02, FLOW-07B-13, FLOW-07B-16, FLOW-07B-25, FLOW-07B-28, FLOW-07B-29.  
**Miejsca docelowe:** NAV-07D-01, NAV-07D-02, NAV-07D-07, NAV-07D-09, NAV-07D-16, NAV-07D-17, NAV-07D-20, NAV-07D-21, NAV-07D-24, NAV-07D-25.

- **REQ-07D-10** — Utrzymuj logiczne główne miejsca Dzisiaj, Aktywności, Cztery filary, Organizacje i Konto.
- **REQ-07D-11** — Zapewnij bezpośrednią czynność rozpoczęcia jazdy, niezależnie od członkostwa.
- **REQ-07D-12** — Komunikaty, pomoc i prawa osoby mają niezależną drogę; kontekstowe wejście nie zastępuje głównego.

### IA-07D-05 — Powrót w aplikacji

**B — APPROVED:** Zachowanie bezpiecznego kontekstu i przewidywalna historia nawigacji.  
**Ścieżki:** FLOW-07B-09, FLOW-07B-13, FLOW-07B-17, FLOW-07C-31, FLOW-07C-38, FLOW-07C-39.  
**Miejsca docelowe:** NAV-07D-04, NAV-07D-06, NAV-07D-07, NAV-07D-09, NAV-07D-10, NAV-07D-18, NAV-07D-19, NAV-07D-26, NAV-07D-27, NAV-07D-28, NAV-07D-34, NAV-07D-35, NAV-07D-36, NAV-07D-37.

- **REQ-07D-13** — Powrót zachowuje właściwy dozwolony zakres i rozpoznawalny punkt wejścia.
- **REQ-07D-14** — Przed odtworzeniem poprzedniego widoku ponownie sprawdź prawa, wersję i kontekst.
- **REQ-07D-15** — Jeżeli powrót nie jest dopuszczony, kieruj do najbliższego bezpiecznego nadrzędnego miejsca; bez niejawnego skutku.

### IA-07D-06 — Wejście do RIDE

**B — APPROVED:** Bezpośrednia czynność rozpoczęcia jazdy.  
**Ścieżki:** FLOW-07B-04, FLOW-07B-05, FLOW-07B-07.  
**Miejsca docelowe:** NAV-07D-01, NAV-07D-03, NAV-07D-04, NAV-07D-05.

- **REQ-07D-16** — Bezpośredni start prowadzi do przygotowania i istniejącej ścieżki zapisu.
- **REQ-07D-17** — Przed startem pokaż dostępne pomiary i wymagania, bez gwarancji kwalifikacji.
- **REQ-07D-18** — Jeśli zapis już trwa, odwołanie prowadzi do tego zapisu zamiast inicjowania drugiego.

### IA-07D-07 — Nawigacja podczas rejestracji

**B — APPROVED:** Dedykowany kontekst RIDE z ograniczonym dostępem do istotnych informacji.  
**Ścieżki:** FLOW-07B-05, FLOW-07B-06, FLOW-07B-07, FLOW-07B-08, FLOW-07B-28.  
**Miejsca docelowe:** NAV-07D-03, NAV-07D-04, NAV-07D-05, NAV-07D-06, NAV-07D-20, NAV-07D-24.

- **REQ-07D-19** — RIDE udostępnia stan zapisu, dostępne pomiary i niezbędne czynności.
- **REQ-07D-20** — Gdy zapis trwa, również podczas pauzy, nie uruchamiaj rozpraszających zadań PERSONAL ani OPERATIONS w RIDE.
- **REQ-07D-21** — Dane nieaktualne, brak i zero są różnymi faktami; bez dekoracyjnej animacji i nowych alarmów.

### IA-07D-08 — Problemy rejestracji

**B — APPROVED:** Krótka informacja o problemie, niezbędna czynność, szczegóły później.  
**Ścieżki:** FLOW-07B-06, FLOW-07B-07, FLOW-07B-08, FLOW-07B-10, FLOW-07B-28.  
**Miejsca docelowe:** NAV-07D-04, NAV-07D-05, NAV-07D-06, NAV-07D-08, NAV-07D-09, NAV-07D-10, NAV-07D-20, NAV-07D-24.

- **REQ-07D-22** — Istotny problem przedstaw zgodnie z NOT-06C-18 i jego rzeczywistym zakresem.
- **REQ-07D-23** — Pokaż tylko konieczną czynność; długą diagnostykę odłóż do bezpiecznego kontekstu.
- **REQ-07D-24** — Po ustaniu zapisu ponownie oceń aktualność i prawa, oddziel problem od wyniku kwalifikacji.

### IA-07D-09 — Zakończenie rejestracji

**B — APPROVED:** Podsumowanie faktycznego stanu, następnie właściwy kontekst PERSONAL.  
**Ścieżki:** FLOW-07B-09, FLOW-07B-10, FLOW-07B-13, FLOW-07B-19, FLOW-07B-24.  
**Miejsca docelowe:** NAV-07D-04, NAV-07D-06, NAV-07D-07, NAV-07D-08, NAV-07D-09, NAV-07D-10, NAV-07D-11, NAV-07D-12, NAV-07D-15, NAV-07D-18, NAV-07D-19.

- **REQ-07D-25** — Oddziel zakończenie, zachowanie danych, synchronizację, przetworzenie i kwalifikację.
- **REQ-07D-26** — Do PERSONAL przejdź w odpowiednim momencie po zakończeniu rejestracji; stan oczekiwania pozostaje jawny.
- **REQ-07D-27** — Powiąż podsumowanie z jedną Activity i właściwymi wynikami, bez automatycznej publikacji.

### IA-07D-10 — Powrót do trwającej aktywności

**B — APPROVED:** Jednoznaczny dostęp do istniejącej rejestracji.  
**Ścieżki:** FLOW-07B-05, FLOW-07B-08, FLOW-07B-09, FLOW-07B-10.  
**Miejsca docelowe:** NAV-07D-03, NAV-07D-04, NAV-07D-05, NAV-07D-06, NAV-07D-08, NAV-07D-09, NAV-07D-10.

- **REQ-07D-28** — Umożliwiaj jednoznaczne odnalezienie istniejącego zapisu przy wznowieniu interfejsu.
- **REQ-07D-29** — Przejście na inny dozwolony widok nie jest operacją zakończenia zapisu.
- **REQ-07D-30** — Przy niepotwierdzonym stanie pokaż właściwą ścieżkę odzyskiwania, bez automatycznego restartu.

### IA-07D-11 — Dostęp do filarów

**B — APPROVED:** Wspólny obszar czterech równorzędnych filarów i bezpośrednie wejścia.  
**Ścieżki:** FLOW-07B-19, FLOW-07B-20, FLOW-07B-21, FLOW-07B-22, FLOW-07B-23, FLOW-07B-24.  
**Miejsca docelowe:** NAV-07D-07, NAV-07D-09, NAV-07D-11, NAV-07D-12, NAV-07D-13, NAV-07D-14, NAV-07D-15, NAV-07D-18, NAV-07D-19.

- **REQ-07D-31** — Cztery filary są odrębnymi równorzędnymi miejscami docelowymi we wspólnym obszarze.
- **REQ-07D-32** — Bezpośrednie wejścia prowadzą do właściwego filaru bez zmiany warunków dostępu.
- **REQ-07D-33** — Każdy filar zachowuje samodzielne zadania CORE bez obowiązku udziału w innym.

### IA-07D-12 — Prezentacja motywacji

**B — APPROVED:** Równorzędna dostępność z kontekstowym wyróżnieniem bieżącego celu.  
**Ścieżki:** FLOW-07B-01, FLOW-07B-19, FLOW-07B-20, FLOW-07B-21, FLOW-07B-23.  
**Miejsca docelowe:** NAV-07D-01, NAV-07D-02, NAV-07D-11, NAV-07D-12, NAV-07D-13, NAV-07D-14, NAV-07D-15, NAV-07D-18, NAV-07D-19.

- **REQ-07D-34** — Opcjonalne motywacje nie są rolami, obowiązkową segmentacją ani grantem.
- **REQ-07D-35** — Bieżący cel może wyróżniać istniejące miejsce bez ukrywania innych filarów.
- **REQ-07D-36** — Zmiana motywacji nie zmienia członkostwa, zgód, historii lub kwalifikacji.

### IA-07D-13 — Umiejscowienie historii

**B — APPROVED:** Wspólna historia aktywności, powiązana z właściwymi filarami.  
**Ścieżki:** FLOW-07B-09, FLOW-07B-13, FLOW-07B-14, FLOW-07B-19, FLOW-07B-20, FLOW-07B-22, FLOW-07B-24.  
**Miejsca docelowe:** NAV-07D-04, NAV-07D-06, NAV-07D-07, NAV-07D-09, NAV-07D-10, NAV-07D-11, NAV-07D-12, NAV-07D-13, NAV-07D-14, NAV-07D-15, NAV-07D-18, NAV-07D-19.

- **REQ-07D-37** — Historia ma jedno kanoniczne miejsce dla właściciela i jedną Activity.
- **REQ-07D-38** — Filar odsyła do dopuszczonego szczegółu i właściwej kwalifikacji, nie kopii zapisu.
- **REQ-07D-39** — Korekta zachowuje rewizje, przypisania historyczne i niezależne skutki.

### IA-07D-14 — Dodawanie aktywności

**B — APPROVED:** Wspólna intencja dodania aktywności, odrębne ścieżki źródeł.  
**Ścieżki:** FLOW-07B-10, FLOW-07B-11, FLOW-07B-12, FLOW-07B-15.  
**Miejsca docelowe:** NAV-07D-06, NAV-07D-07, NAV-07D-08, NAV-07D-09, NAV-07D-10, NAV-07D-20, NAV-07D-22.

- **REQ-07D-40** — Z Aktywności dostępna wspólna intencja dodania istniejącymi źródłami CORE.
- **REQ-07D-41** — FIT/GPX i wpis ręczny zachowują odrębne wymagania, pochodzenie i kwalifikację.
- **REQ-07D-42** — CONNECT pozostaje warunkowy i oddzielony od obowiązkowego CORE.

### IA-07D-15 — Wyniki kwalifikacji

**B — APPROVED:** Powiązane wyniki per kontekst, dostępne również z własnej aktywności.  
**Ścieżki:** FLOW-07B-13, FLOW-07B-14, FLOW-07B-19, FLOW-07B-20, FLOW-07B-22, FLOW-07B-24, FLOW-07C-36.  
**Miejsca docelowe:** NAV-07D-07, NAV-07D-09, NAV-07D-10, NAV-07D-11, NAV-07D-12, NAV-07D-13, NAV-07D-14, NAV-07D-15, NAV-07D-18, NAV-07D-19, NAV-07D-26, NAV-07D-34, NAV-07D-37.

- **REQ-07D-43** — Właściciel ma dostęp do dopuszczonych kwalifikacji per właściwy program lub cel.
- **REQ-07D-44** — Odczyt wyniku odróżnia zapis, przetworzenie, kwalifikację i finalizację.
- **REQ-07D-45** — Odnośnik z kwalifikacji nie nadaje praw do chronionego dowodu lub rozstrzygnięcia.

### IA-07D-16 — Dostęp do prywatnego PROGRESS

**B — APPROVED:** Bezpośredni, równorzędny filar z prywatną przestrzenią informacji.  
**Ścieżki:** FLOW-07B-23, FLOW-07B-24, FLOW-07B-25, FLOW-07C-35.  
**Miejsca docelowe:** NAV-07D-07, NAV-07D-09, NAV-07D-11, NAV-07D-15, NAV-07D-20, NAV-07D-21, NAV-07D-26, NAV-07D-30, NAV-07D-33.

- **REQ-07D-46** — Właściciel odnajduje własne cele i statystyki bez obowiązkowego klubu.
- **REQ-07D-47** — PROGRESS nie jest częścią widoku publicznego ani operacyjnej klasyfikacji.
- **REQ-07D-48** — Odnośniki z historii i PROGRESS ponownie sprawdzają własność i podstawę; bez sztucznej finalizacji.

### IA-07D-17 — Nawigacja po organizacjach

**B — APPROVED:** Samodzielny obszar organizacji w PERSONAL.  
**Ścieżki:** FLOW-07B-16, FLOW-07B-17, FLOW-07B-18, FLOW-07C-30.  
**Miejsca docelowe:** NAV-07D-16, NAV-07D-17, NAV-07D-18, NAV-07D-19, NAV-07D-26, NAV-07D-27.

- **REQ-07D-49** — Osobiste organizacje przedstawiają dopuszczoną informację i własne członkostwo.
- **REQ-07D-50** — Polityka członkostwa pozostaje niezależna od widoczności organizacji.
- **REQ-07D-51** — Wejście do organizacji jako uczestnik nie jest wejściem do OPERATIONS.

### IA-07D-18 — Programy sportowe

**B — APPROVED:** Dostęp według filaru i właściwego kontekstu organizacyjnego.  
**Ścieżki:** FLOW-07B-03, FLOW-07B-17, FLOW-07B-19, FLOW-07B-20, FLOW-07B-21, FLOW-07C-33, FLOW-07C-35.  
**Miejsca docelowe:** NAV-07D-11, NAV-07D-12, NAV-07D-13, NAV-07D-14, NAV-07D-18, NAV-07D-19, NAV-07D-26, NAV-07D-30, NAV-07D-31, NAV-07D-33.

- **REQ-07D-52** — Dopuszczony program jest odnajdywany z właściwego filaru i organizacji, jeśli ma zastosowanie.
- **REQ-07D-53** — Obie drogi prowadzą do tej samej właściwej wersji i znaczenia programu.
- **REQ-07D-54** — Warunki uczestnictwa i dopuszczone informacje nie zależą od drogi wejścia.

### IA-07D-19 — Członkostwo i uczestnictwo

**B — APPROVED:** Odrębne informacje i czynności, wzajemnie powiązane.  
**Ścieżki:** FLOW-07B-16, FLOW-07B-17, FLOW-07B-18, FLOW-07C-32.  
**Miejsca docelowe:** NAV-07D-16, NAV-07D-17, NAV-07D-18, NAV-07D-19, NAV-07D-26, NAV-07D-27, NAV-07D-29.

- **REQ-07D-55** — Rozdziel bieżące członkostwo od Participation/Enrollment i właściwego okresu.
- **REQ-07D-56** — Czynności członkostwa nie zastępują warunków udziału ani zgód.
- **REQ-07D-57** — Zachowaj powiązania nawigacyjne bez automatycznej zmiany drugiego faktu.

### IA-07D-20 — Kategorie i reprezentacja

**B — APPROVED:** W kontekście właściwego uczestnictwa, okresu i programu.  
**Ścieżki:** FLOW-07B-18, FLOW-07B-19, FLOW-07C-32, FLOW-07C-35, FLOW-07C-37.  
**Miejsca docelowe:** NAV-07D-11, NAV-07D-12, NAV-07D-18, NAV-07D-19, NAV-07D-26, NAV-07D-27, NAV-07D-29, NAV-07D-30, NAV-07D-33, NAV-07D-35.

- **REQ-07D-58** — Kategoria i reprezentacja widoczne w odniesieniu do właściwego udziału, okresu i zasad.
- **REQ-07D-59** — Historyczne przypisanie widoczne jako historyczne; bieżące członkostwo go nie nadpisuje.
- **REQ-07D-60** — Konflikt chronologii kieruj do właściwej oceny bez nowej reguły transferu.

### IA-07D-21 — Wejście do OPERATIONS

**B — APPROVED:** Jawne przejście do środowiska operacyjnego we właściwym zakresie.  
**Ścieżki:** FLOW-07C-30, FLOW-07C-31, FLOW-07C-33, FLOW-07C-39, FLOW-07C-40.  
**Miejsca docelowe:** NAV-07D-16, NAV-07D-26, NAV-07D-27, NAV-07D-28, NAV-07D-30, NAV-07D-31, NAV-07D-34, NAV-07D-37, NAV-07D-38, NAV-07D-39.

- **REQ-07D-61** — Wejście operacyjne wymaga istniejącej kompetencji do danego zadania, nie persony lub urządzenia.
- **REQ-07D-62** — Wyraźnie rozróżnij osobiste zgłoszenie organizacji i uprawnioną aktywację.
- **REQ-07D-63** — Operacja globalna lub lokalna ma jawny zakres; nie ustanawiaj uniwersalnego dostępu.

### IA-07D-22 — Zmiana organizacji

**B — APPROVED:** Jawny wybór kontekstu i ponowne ustalenie dostępnych informacji.  
**Ścieżki:** FLOW-07C-31, FLOW-07C-32, FLOW-07C-33, FLOW-07C-35, FLOW-07C-38.  
**Miejsca docelowe:** NAV-07D-26, NAV-07D-27, NAV-07D-28, NAV-07D-29, NAV-07D-30, NAV-07D-31, NAV-07D-33, NAV-07D-35, NAV-07D-36, NAV-07D-37.

- **REQ-07D-64** — Przed zmianą rozpoznaj organizację docelową i właściwe zadanie.
- **REQ-07D-65** — Ponownie ustal aktualne prawa, wersję i zakres danych; nie przenoś filtrów zawierających chronione informacje.
- **REQ-07D-66** — Nie przenoś niezakończonego działania do innej organizacji ani nie zatwierdzaj go zmianą kontekstu.

### IA-07D-23 — Struktura OPERATIONS

**B — APPROVED:** Według zadań, z właściwym kontekstem organizacji, programu i cyklu.  
**Ścieżki:** FLOW-07C-30, FLOW-07C-31, FLOW-07C-32, FLOW-07C-33, FLOW-07C-34, FLOW-07C-35, FLOW-07C-36, FLOW-07C-37, FLOW-07C-38, FLOW-07C-39, FLOW-07C-40.  
**Miejsca docelowe:** NAV-07D-16, NAV-07D-26, NAV-07D-27, NAV-07D-28, NAV-07D-29, NAV-07D-30, NAV-07D-31, NAV-07D-32, NAV-07D-33, NAV-07D-34, NAV-07D-35, NAV-07D-36, NAV-07D-37, NAV-07D-38, NAV-07D-39.

- **REQ-07D-67** — Grupuj zadania operacyjne według odpowiedzialności i pracy, nie według technicznych tabel lub person.
- **REQ-07D-68** — W każdej istotnej czynności rozpoznawalne właściwy zakres, wersja, podstawa i skutek.
- **REQ-07D-69** — Rozliczenia, sprawy i administracja zachowują własne warunki; brak sztucznych cykli dla praw osoby i pomocy.

### IA-07D-24 — Utrata kompetencji

**B — APPROVED:** Zamknięcie niedostępnego zakresu i bezpieczna dalsza droga.  
**Ścieżki:** FLOW-07C-31, FLOW-07C-35, FLOW-07C-36, FLOW-07C-37, FLOW-07C-38, FLOW-07C-39, FLOW-07C-40.  
**Miejsca docelowe:** NAV-07D-26, NAV-07D-27, NAV-07D-28, NAV-07D-30, NAV-07D-33, NAV-07D-34, NAV-07D-35, NAV-07D-36, NAV-07D-37, NAV-07D-38, NAV-07D-39.

- **REQ-07D-70** — Po utracie prawa nie odtwarzaj chronionej treści przez powrót lub link.
- **REQ-07D-71** — Zablokuj konkretny niedopuszczony skutek i pokaż bezpieczną drogę do właściwego zakresu.
- **REQ-07D-72** — Niezależne konto, własne prawa i legalne działania pozostają dostępne; brak automatycznego zastępstwa.

### IA-07D-25 — Złożone czynności operacyjne

**B — APPROVED:** Stopniowe ujawnianie szczegółów i kontrola skutku przed zatwierdzeniem.  
**Ścieżki:** FLOW-07C-33, FLOW-07C-34, FLOW-07C-36, FLOW-07C-37, FLOW-07C-38, FLOW-07C-39, FLOW-07C-40.  
**Miejsca docelowe:** NAV-07D-26, NAV-07D-30, NAV-07D-31, NAV-07D-32, NAV-07D-33, NAV-07D-34, NAV-07D-35, NAV-07D-36, NAV-07D-37, NAV-07D-38, NAV-07D-39.

- **REQ-07D-73** — Najpierw zakres, podstawa, wersja, istotne warunki i skutek; szczegóły na żądanie w dopuszczonym zakresie.
- **REQ-07D-74** — Przed skutkiem sprawdź istniejącą kompetencję i wymagane potwierdzenia; nie ustanawiaj dodatkowego zatwierdzenia.
- **REQ-07D-75** — Po działaniu rozróżnij przyjęcie, wykonanie, częściowy rezultat i brak dowodu; bez duplikacji przy ponowieniu.

### IA-07D-26 — Pomoc i prawa osoby

**B — APPROVED:** Stała, niezależna droga oraz pomoc kontekstowa.  
**Ścieżki:** FLOW-07B-02, FLOW-07B-16, FLOW-07B-25, FLOW-07B-26, FLOW-07B-27, FLOW-07B-29, FLOW-07C-39, FLOW-07C-40.  
**Miejsca docelowe:** NAV-07D-09, NAV-07D-16, NAV-07D-17, NAV-07D-18, NAV-07D-20, NAV-07D-21, NAV-07D-23, NAV-07D-25, NAV-07D-26, NAV-07D-34, NAV-07D-37, NAV-07D-38, NAV-07D-39.

- **REQ-07D-76** — Pomoc i prawa osoby osiągalne niezależnie od członkostwa, profilu sportowego i CONNECT.
- **REQ-07D-77** — Z właściwego zadania można przejść do istniejącej procedury bez odsłaniania obcych danych.
- **REQ-07D-78** — Dla osoby bez aktywnego konta zachowaj zweryfikowaną drogę; brak obietnicy SLA lub bezwarunkowego eksportu.

### IA-07D-27 — Komunikaty

**B — APPROVED:** Spójny dostęp osobisty i właściwe przejścia kontekstowe zgodne z 06C.  
**Ścieżki:** FLOW-07B-08, FLOW-07B-09, FLOW-07B-15, FLOW-07B-19, FLOW-07B-20, FLOW-07B-28, FLOW-07C-34, FLOW-07C-39.  
**Miejsca docelowe:** NAV-07D-04, NAV-07D-05, NAV-07D-06, NAV-07D-07, NAV-07D-09, NAV-07D-10, NAV-07D-11, NAV-07D-12, NAV-07D-13, NAV-07D-18, NAV-07D-19, NAV-07D-20, NAV-07D-22, NAV-07D-24, NAV-07D-26, NAV-07D-30, NAV-07D-31, NAV-07D-32, NAV-07D-34, NAV-07D-37.

- **REQ-07D-79** — Komunikaty mają spójne osobiste miejsce i dopuszczone przejścia do właściwego zadania.
- **REQ-07D-80** — Przestrzegaj istniejących klas, priorytetów, kanałów, preferencji, retencji i deduplikacji 06C.
- **REQ-07D-81** — Podczas zapisu tylko dopuszczone istotne informacje; po odroczeniu sprawdź aktualność i prawa.

### IA-07D-28 — Odnośniki do szczegółów

**B — APPROVED:** Bezpośrednie przejście po sprawdzeniu kontekstu i aktualnych praw.  
**Ścieżki:** FLOW-07B-03, FLOW-07B-13, FLOW-07B-19, FLOW-07B-22, FLOW-07B-28, FLOW-07C-35, FLOW-07C-36, FLOW-07C-39.  
**Miejsca docelowe:** NAV-07D-07, NAV-07D-09, NAV-07D-11, NAV-07D-12, NAV-07D-14, NAV-07D-18, NAV-07D-19, NAV-07D-20, NAV-07D-24, NAV-07D-26, NAV-07D-30, NAV-07D-33, NAV-07D-34, NAV-07D-37.

- **REQ-07D-82** — Odnośnik wyznacza miejsce docelowe, nie dowód autoryzacji lub wykonania.
- **REQ-07D-83** — Przed ujawnieniem ustal aktualny kontekst i prawa; przed skutkiem sprawdź je ponownie.
- **REQ-07D-84** — Przy nieważnym lub nieuprawnionym celu wybierz bezpieczne miejsce i minimalny komunikat, bez ujawniania chronionego istnienia.

### IA-07D-29 — Informacje niedostępne

**B — APPROVED:** Ukrywanie chronionych informacji i bezpieczne wyjaśnianie ograniczeń.  
**Ścieżki:** FLOW-07B-07, FLOW-07B-13, FLOW-07B-15, FLOW-07B-25, FLOW-07C-35, FLOW-07C-36, FLOW-07C-39.  
**Miejsca docelowe:** NAV-07D-04, NAV-07D-05, NAV-07D-07, NAV-07D-09, NAV-07D-20, NAV-07D-21, NAV-07D-22, NAV-07D-26, NAV-07D-30, NAV-07D-33, NAV-07D-34, NAV-07D-37.

- **REQ-07D-85** — Odróżniaj pusty zbiór, brak pomiaru, oczekiwanie, błąd, niedostępność i brak prawa tylko w bezpiecznym zakresie.
- **REQ-07D-86** — Nie ujawniaj chronionych nazw, liczności, podglądów ani istnienia przez nawigację lub komunikat.
- **REQ-07D-87** — Brak podstawy lub niezweryfikowane AUTH oznacza BLOCKED/NOT VERIFIED dla dotkniętej czynności, nie domyślną zgodę.

### IA-07D-30 — Spójność między urządzeniami

**B — APPROVED:** Wspólne znaczenie miejsc i informacji, układ dostosowany do kontekstu.  
**Ścieżki:** FLOW-07B-04, FLOW-07B-06, FLOW-07B-13, FLOW-07B-27, FLOW-07C-33, FLOW-07C-37, FLOW-07C-40.  
**Miejsca docelowe:** NAV-07D-01, NAV-07D-03, NAV-07D-04, NAV-07D-05, NAV-07D-07, NAV-07D-09, NAV-07D-20, NAV-07D-23, NAV-07D-25, NAV-07D-26, NAV-07D-30, NAV-07D-31, NAV-07D-33, NAV-07D-35, NAV-07D-38, NAV-07D-39.

- **REQ-07D-88** — Mobile-first dla sportowca i desktop-first dla złożonych operacji, wspólne znaczenie miejsc i statusów.
- **REQ-07D-89** — Jedna tożsamość o dwóch natężeniach; RIDE bez dekoracji podczas zapisu, OPERATIONS podporządkowane precyzji.
- **REQ-07D-90** — Dopuszczone czynności mobilne zachowują warunki i prawa; brak wymogu pełnego parytetu; status nie zależy tylko od koloru, gestu lub animacji.

## 5. Pokrycie 40 zatwierdzonych ścieżek: rozwinięcie nawigacyjne

Numer TASK odpowiada numerowi FLOW (07B 01–29; 07C 30–40). Poniższe drogi są logicznymi punktami wejścia i celu, nie obowiązkową sekwencją ekranów. W każdym przejściu obowiązuje §3.1, a przy braku prawa — bezpieczny powrót bez ujawnienia. Szczegóły przebiegu, wynik i wyjątki ze źródłowych FLOW obowiązują w całości; nie zastępujemy ich tym mapowaniem.

### FLOW-07B-01 — Rozpoznanie możliwości konta (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-01. **Droga:** NAV-07D-02 (Wprowadzenie i konto) → NAV-07D-01 (Dzisiaj).
**Warunek i treść:** Dopuszczona informacja, globalne konto i opcjonalne wprowadzenie. **Wyjątek / bezpieczny wynik:** Pominięcie wprowadzenia nie blokuje samodzielnych zadań; prawa osoby przez 23/25.
**IA:** IA-07D-01, IA-07D-03, IA-07D-04, IA-07D-12.

### FLOW-07B-02 — Zarządzanie własnym profilem (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-02. **Droga:** NAV-07D-20 (Konto) → NAV-07D-21 (Prywatność i zgody).
**Warunek i treść:** Właściciel, opcjonalny profil i prawa do własnych danych. **Wyjątek / bezpieczny wynik:** Odmowa opcjonalnej danej nie blokuje konta.
**IA:** IA-07D-04, IA-07D-26.

### FLOW-07B-03 — Odczyt dopuszczonych informacji o programie (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-03. **Droga:** NAV-07D-11 (Cztery filary) → NAV-07D-18 (Program i zasady).
**Warunek i treść:** Aktualna widoczność i właściwa wersja; także wejście 16. **Wyjątek / bezpieczny wynik:** Niedostępny program nie ujawnia szczegółów ani istnienia, gdy chronione.
**IA:** IA-07D-02, IA-07D-03, IA-07D-18, IA-07D-28.

### FLOW-07B-04 — Sprawdzenie warunków własnego zapisu (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-04. **Droga:** NAV-07D-01 (Dzisiaj) → NAV-07D-03 (Przygotowanie zapisu).
**Warunek i treść:** Dostępne pomiary i wymagania właściwego rodzaju, w tym indoor. **Wyjątek / bezpieczny wynik:** Brak pomiaru jawny, L0 odrębne; nie obiecywać kwalifikacji.
**IA:** IA-07D-01, IA-07D-03, IA-07D-06, IA-07D-30.

### FLOW-07B-05 — Rozpoczęcie i rozpoznanie stanu rejestracji (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-05. **Droga:** NAV-07D-03 (Przygotowanie zapisu) → NAV-07D-04 (Aktywna rejestracja).
**Warunek i treść:** Faktyczny stan własnego zapisu; ponowne wejście do tego samego zapisu. **Wyjątek / bezpieczny wynik:** Nie tworzyć drugiego zapisu ani deklarować sukcesu bez dowodu.
**IA:** IA-07D-06, IA-07D-07, IA-07D-10.

### FLOW-07B-06 — Odczyt dostępnych pomiarów outdoor (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-06. **Droga:** NAV-07D-04 (Aktywna rejestracja) → NAV-07D-05 (Istotny problem zapisu).
**Warunek i treść:** Jednostki, aktualność, GPS; tylko fakty dostępne w rejestracji. **Wyjątek / bezpieczny wynik:** Brak danych nie jest zerem; minimum uwagi.
**IA:** IA-07D-07, IA-07D-08, IA-07D-30.

### FLOW-07B-07 — Odczyt pomiarów indoor i HR (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-07. **Droga:** NAV-07D-04 (Aktywna rejestracja) → NAV-07D-05 (Istotny problem zapisu).
**Warunek i treść:** Rzeczywiście dostępny własny zapis; status HR. **Wyjątek / bezpieczny wynik:** Brak HR nie jest winą, brak oceny uczciwości na żywo; brak podglądu niezaimportowanej sesji.
**IA:** IA-07D-06, IA-07D-07, IA-07D-08, IA-07D-29.

### FLOW-07B-08 — Obsługa istotnego problemu rejestracji (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-08. **Droga:** NAV-07D-04 (Aktywna rejestracja) → NAV-07D-05 (Istotny problem zapisu) → NAV-07D-06 (Zakończenie i odzyskiwanie).
**Warunek i treść:** Istotny problem zgodny z klasą i priorytetem 06C. **Wyjątek / bezpieczny wynik:** Szczegóły odroczyć; nie kończyć zapisu przez zmianę widoku.
**IA:** IA-07D-07, IA-07D-08, IA-07D-10, IA-07D-27.

### FLOW-07B-09 — Zakończenie i sprawdzenie zachowania zapisu (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-09. **Droga:** NAV-07D-04 (Aktywna rejestracja) → NAV-07D-06 (Zakończenie i odzyskiwanie) → NAV-07D-10 (Podsumowanie i stan przetwarzania) → NAV-07D-09 (Szczegóły aktywności).
**Warunek i treść:** Osobne fakty końca, zachowania, synchronizacji, przetworzenia, kwalifikacji. **Wyjątek / bezpieczny wynik:** Nie przechodzić do bogatej oprawy, gdy zapis nadal trwa; nie udawać sukcesu.
**IA:** IA-07D-05, IA-07D-09, IA-07D-10, IA-07D-13, IA-07D-27.

### FLOW-07B-10 — Odzyskiwanie lub ponowienie zapisu/importu (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-10. **Droga:** NAV-07D-06 (Zakończenie i odzyskiwanie) → NAV-07D-10 (Podsumowanie i stan przetwarzania) → NAV-07D-08 (Dodawanie aktywności) → NAV-07D-09 (Szczegóły aktywności).
**Warunek i treść:** Właściwy zapis lub import, stan lokalny i potwierdzony. **Wyjątek / bezpieczny wynik:** Ponowienie nie duplikuje Activity; przy utracie wskazać fakty i pomoc 25.
**IA:** IA-07D-08, IA-07D-09, IA-07D-10, IA-07D-14.

### FLOW-07B-11 — Import pliku FIT/GPX (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-11. **Droga:** NAV-07D-07 (Aktywności) → NAV-07D-08 (Dodawanie aktywności) → NAV-07D-10 (Podsumowanie i stan przetwarzania) → NAV-07D-09 (Szczegóły aktywności).
**Warunek i treść:** Prawa do pliku, format, normalizacja i deduplikacja. **Wyjątek / bezpieczny wynik:** Przyjęcie pliku nie oznacza kwalifikacji; błąd lub duplikat jawny.
**IA:** IA-07D-14.

### FLOW-07B-12 — Wpis ręczny (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-12. **Droga:** NAV-07D-07 (Aktywności) → NAV-07D-08 (Dodawanie aktywności) → NAV-07D-09 (Szczegóły aktywności).
**Warunek i treść:** Własne dane, dozwolone L0, jawne źródło ręczne. **Wyjątek / bezpieczny wynik:** Brak dowodu fizycznej wizyty, nie obejść indoor.
**IA:** IA-07D-14.

### FLOW-07B-13 — Odczyt historii i szczegółów aktywności (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-13. **Droga:** NAV-07D-07 (Aktywności) → NAV-07D-09 (Szczegóły aktywności).
**Warunek i treść:** Właściciel i dopuszczone metryki, źródło, wersja i stan. **Wyjątek / bezpieczny wynik:** Brak danych i oczekiwanie różne od zera; prawa po zmianie sprawdzić.
**IA:** IA-07D-02, IA-07D-04, IA-07D-05, IA-07D-09, IA-07D-13, IA-07D-15, IA-07D-28, IA-07D-29, IA-07D-30.

### FLOW-07B-14 — Dopuszczona korekta własnych danych (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-14. **Droga:** NAV-07D-07 (Aktywności) → NAV-07D-09 (Szczegóły aktywności) → NAV-07D-10 (Podsumowanie i stan przetwarzania).
**Warunek i treść:** Właściwa kompetencja właściciela, zakres i wpływ na konteksty. **Wyjątek / bezpieczny wynik:** Oficjalny wynik nie jest edytowalną wartością; właściwa sprawa 25.
**IA:** IA-07D-13, IA-07D-15.

### FLOW-07B-15 — Połączenie/odłączenie dostawcy (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-15. **Droga:** NAV-07D-20 (Konto) → NAV-07D-22 (Źródła i integracje) → NAV-07D-07 (Aktywności).
**Warunek i treść:** CONNECT tylko warunkowo, aktualna podstawa i prawa. **Wyjątek / bezpieczny wynik:** Brak dostępności lub odłączenie nie blokuje CORE i nie przesądza automatycznego usunięcia.
**IA:** IA-07D-14, IA-07D-27, IA-07D-29.

### FLOW-07B-16 — Członkostwo i opuszczenie organizacji (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-16. **Droga:** NAV-07D-16 (Organizacje) → NAV-07D-17 (Członkostwo).
**Warunek i treść:** Właściwa organizacja i polityka członkostwa. **Wyjątek / bezpieczny wynik:** Utrata bieżących praw nie usuwa osobistej historii; udział oceniany oddzielnie.
**IA:** IA-07D-01, IA-07D-04, IA-07D-17, IA-07D-19, IA-07D-26.

### FLOW-07B-17 — Świadomy udział w programie (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-17. **Droga:** NAV-07D-18 (Program i zasady) → NAV-07D-19 (Własne uczestnictwo).
**Warunek i treść:** Wersja, warunki, okres, wymagane zgody i świadomy wybór. **Wyjątek / bezpieczny wynik:** Brak warunków nie tworzy udziału; niezależna droga do innych programów.
**IA:** IA-07D-05, IA-07D-17, IA-07D-18, IA-07D-19.

### FLOW-07B-18 — Odczyt kategorii i reprezentacji (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-18. **Droga:** NAV-07D-18 (Program i zasady) → NAV-07D-19 (Własne uczestnictwo).
**Warunek i treść:** Właściwy CAT, okres, reprezentacja i historyczne przypisanie. **Wyjątek / bezpieczny wynik:** Konflikt chronologii do właściwej oceny, bez nowego tie-breakera.
**IA:** IA-07D-02, IA-07D-17, IA-07D-19, IA-07D-20.

### FLOW-07B-19 — COMPETE: sprawdzenie klasyfikacji (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-19. **Droga:** NAV-07D-11 (Cztery filary) → NAV-07D-12 (COMPETE) → NAV-07D-18 (Program i zasady) → NAV-07D-19 (Własne uczestnictwo).
**Warunek i treść:** Dopuszczony wynik, wersja, kategoria, status i właściwa kwalifikacja. **Wyjątek / bezpieczny wynik:** Nie ujawniać GPS rywali; odwołanie przez 25, bez ręcznego nadpisania.
**IA:** IA-07D-09, IA-07D-11, IA-07D-12, IA-07D-13, IA-07D-15, IA-07D-18, IA-07D-20, IA-07D-27, IA-07D-28.

### FLOW-07B-20 — COOPERATE: sprawdzenie celu i wkładu (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-20. **Droga:** NAV-07D-11 (Cztery filary) → NAV-07D-13 (COOPERATE) → NAV-07D-18 (Program i zasady) → NAV-07D-19 (Własne uczestnictwo).
**Warunek i treść:** Wspólny cel, jeden główny warunek CORE, kamienie i niezależne wkłady. **Wyjątek / bezpieczny wynik:** Korekta jednego wkładu nie przesądza innych; nie dodawać AND/OR.
**IA:** IA-07D-11, IA-07D-12, IA-07D-13, IA-07D-15, IA-07D-18, IA-07D-27.

### FLOW-07B-21 — EXPLORE: poznanie miejsc i obszarów (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-21. **Droga:** NAV-07D-11 (Cztery filary) → NAV-07D-14 (EXPLORE) → NAV-07D-18 (Program i zasady).
**Warunek i treść:** Dopuszczone miejsca i warunki fizycznego odwiedzenia. **Wyjątek / bezpieczny wynik:** Brak turn-by-turn, TERRITORY ani wirtualnego zaliczenia.
**IA:** IA-07D-11, IA-07D-12, IA-07D-18.

### FLOW-07B-22 — EXPLORE: odczyt dowodu i postępu odwiedzin (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-22. **Droga:** NAV-07D-14 (EXPLORE) → NAV-07D-09 (Szczegóły aktywności).
**Warunek i treść:** Dopuszczony dowód, rzeczywisty GPS i niezależna kwalifikacja. **Wyjątek / bezpieczny wynik:** Nie publikować śladu; indoor/manual/virtual nie udają fizycznej wizyty.
**IA:** IA-07D-11, IA-07D-13, IA-07D-15, IA-07D-28.

### FLOW-07B-23 — PROGRESS: konfiguracja prywatnego celu (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-23. **Droga:** NAV-07D-11 (Cztery filary) → NAV-07D-15 (PROGRESS).
**Warunek i treść:** Właściciel, dopuszczony prywatny cel, effective_start i CFG-08. **Wyjątek / bezpieczny wynik:** Brak udostępnienia, oficjalnego cyklu, globalnego Score czy AND/OR CORE.
**IA:** IA-07D-03, IA-07D-11, IA-07D-12, IA-07D-16.

### FLOW-07B-24 — PROGRESS: odczyt statystyk i postępu (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-24. **Droga:** NAV-07D-15 (PROGRESS) → NAV-07D-07 (Aktywności) → NAV-07D-09 (Szczegóły aktywności).
**Warunek i treść:** Własne statystyki i historia, L0, niezależne cele. **Wyjątek / bezpieczny wynik:** Korekta historii przelicza właściwy postęp, nie tworzy rankingu.
**IA:** IA-07D-09, IA-07D-11, IA-07D-13, IA-07D-15, IA-07D-16.

### FLOW-07B-25 — Kontrola widoczności i wykorzystania (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-25. **Droga:** NAV-07D-20 (Konto) → NAV-07D-21 (Prywatność i zgody) → NAV-07D-09 (Szczegóły aktywności).
**Warunek i treść:** Cztery osie PRIV; cel i podstawa osobno; właściwy zakres danych. **Wyjątek / bezpieczny wynik:** Zmiana praw ponownie oceniana przy wejściu i skutku, bez ujawnienia.
**IA:** IA-07D-04, IA-07D-16, IA-07D-26, IA-07D-29.

### FLOW-07B-26 — Zgody, regulaminy i zmiany praw (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-26. **Droga:** NAV-07D-20 (Konto) → NAV-07D-21 (Prywatność i zgody) → NAV-07D-18 (Program i zasady).
**Warunek i treść:** Właściwa wersja dokumentu, cel i wymagana akceptacja. **Wyjątek / bezpieczny wynik:** Brak zgody blokuje tylko dotknięty skutek, nie niezależne zadania.
**IA:** IA-07D-26.

### FLOW-07B-27 — Cykl konta i realizacja praw osoby (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-27. **Droga:** NAV-07D-20 (Konto) → NAV-07D-23 (Prawa osoby i cykl konta) → NAV-07D-25 (Pomoc i własna sprawa).
**Warunek i treść:** Własne konto lub właściwa zweryfikowana droga bez konta. **Wyjątek / bezpieczny wynik:** Nie obiecywać pełnego eksportu, retencji lub usunięcia bez podstawy.
**IA:** IA-07D-26, IA-07D-30.

### FLOW-07B-28 — Odczyt komunikatów i preferencje (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-28. **Droga:** NAV-07D-24 (Komunikaty i preferencje) → NAV-07D-20 (Konto).
**Warunek i treść:** Aktualny dopuszczony komunikat, preferencje i właściwy cel odnośnika. **Wyjątek / bezpieczny wynik:** Podczas zapisu tylko 05 zgodnie z NOT-06C-18; po zapisie ponowna ocena praw.
**IA:** IA-07D-04, IA-07D-07, IA-07D-08, IA-07D-27, IA-07D-28.

### FLOW-07B-29 — Pomoc, zgłoszenie i własne odwołanie (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-29. **Droga:** NAV-07D-25 (Pomoc i własna sprawa).
**Warunek i treść:** Dopuszczony przedmiot, własna sprawa i właściwa droga odwołania. **Wyjątek / bezpieczny wynik:** Bez nowej instancji, bez dostępu do akt innych osób; niezależnie od członkostwa.
**IA:** IA-07D-04, IA-07D-26.

### FLOW-07C-30 — Zgłoszenie i kontrolowana aktywacja organizacji (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-30. **Droga:** NAV-07D-16 (Organizacje) → NAV-07D-27 (Organizacja i aktywacja) → NAV-07D-26 (Kontekst OPERATIONS).
**Warunek i treść:** Zgłaszający bez kompetencji zatwierdzania; decyzja tylko właściwej osoby. **Wyjątek / bezpieczny wynik:** Przyjęcie nie jest aktywacją; odmowa/oczekiwanie i niezależne konto.
**IA:** IA-07D-01, IA-07D-17, IA-07D-21, IA-07D-23.

### FLOW-07C-31 — Przypisanie odpowiedzialności i ciągłość (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-31. **Droga:** NAV-07D-26 (Kontekst OPERATIONS) → NAV-07D-27 (Organizacja i aktywacja) → NAV-07D-28 (Odpowiedzialność i ciągłość).
**Warunek i treść:** Aktualne przypisanie, organizacja/program i istniejące AUTH. **Wyjątek / bezpieczny wynik:** Utrata odpowiedzialności blokuje dotknięty skutek, nie tworzy następcy.
**IA:** IA-07D-05, IA-07D-21, IA-07D-22, IA-07D-23, IA-07D-24.

### FLOW-07C-32 — Zarządzanie członkostwem/uczestnictwem (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-32. **Droga:** NAV-07D-26 (Kontekst OPERATIONS) → NAV-07D-27 (Organizacja i aktywacja) → NAV-07D-29 (Członkowie i uczestnicy).
**Warunek i treść:** Polityka, Participation/Enrollment, CAT, okres, aktualne prawa. **Wyjątek / bezpieczny wynik:** Brak udziału nie usuwa członkostwa; brak transferu historii.
**IA:** IA-07D-19, IA-07D-20, IA-07D-22, IA-07D-23.

### FLOW-07C-33 — Przygotowanie programu z katalogu (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-33. **Droga:** NAV-07D-26 (Kontekst OPERATIONS) → NAV-07D-30 (Programy operacyjne) → NAV-07D-31 (Konfiguracja programu).
**Warunek i treść:** TPL/PAR, właściwa wersja i zakres organizatora. **Wyjątek / bezpieczny wynik:** Brak dopuszczonej kombinacji blokuje publikację, nie tworzy nowego szablonu.
**IA:** IA-07D-02, IA-07D-18, IA-07D-21, IA-07D-22, IA-07D-23, IA-07D-25, IA-07D-30.

### FLOW-07C-34 — Publikacja i zmiana po publikacji (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-34. **Droga:** NAV-07D-30 (Programy operacyjne) → NAV-07D-31 (Konfiguracja programu) → NAV-07D-32 (Publikacja i wersje).
**Warunek i treść:** Kontrola wymaganych warunków, wersji i skutków. **Wyjątek / bezpieczny wynik:** Konflikt wersji lub brak podstawy blokuje skutek; brak edycji historycznej wersji.
**IA:** IA-07D-23, IA-07D-25, IA-07D-27.

### FLOW-07C-35 — Monitorowanie programu i dopuszczonych rezultatów (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-35. **Droga:** NAV-07D-26 (Kontekst OPERATIONS) → NAV-07D-30 (Programy operacyjne) → NAV-07D-33 (Monitoring programu).
**Warunek i treść:** Zakres programu i aktualne prawa, minimalne agregaty. **Wyjątek / bezpieczny wynik:** Brak prawa nie ujawnia danych; prywatny PROGRESS nie trafia do raportu.
**IA:** IA-07D-16, IA-07D-18, IA-07D-20, IA-07D-22, IA-07D-23, IA-07D-24, IA-07D-28, IA-07D-29.

### FLOW-07C-36 — Ocena kwalifikacji i dowodów (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-36. **Droga:** NAV-07D-26 (Kontekst OPERATIONS) → NAV-07D-34 (Kwalifikacja i dowody) → NAV-07D-37 (Obsługa spraw).
**Warunek i treść:** Właściwy kontekst, dowód minimalny, prawa, ocena odrębna od sankcji. **Wyjątek / bezpieczny wynik:** Brak dowodu lub kompetencji nie jest automatycznie winą; niezależne konteksty.
**IA:** IA-07D-15, IA-07D-23, IA-07D-24, IA-07D-25, IA-07D-28, IA-07D-29.

### FLOW-07C-37 — Przygotowanie i finalizacja rozliczenia (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-37. **Droga:** NAV-07D-26 (Kontekst OPERATIONS) → NAV-07D-35 (Rozliczenia) → NAV-07D-33 (Monitoring programu).
**Warunek i treść:** Właściwy cykl, warunki 04E, aktualna kompetencja. **Wyjątek / bezpieczny wynik:** Nie finalizować przy braku warunku; świadczenie partnera odrębne.
**IA:** IA-07D-02, IA-07D-20, IA-07D-23, IA-07D-24, IA-07D-25, IA-07D-30.

### FLOW-07C-38 — Korekta, ponowne otwarcie i ponowienie zbiorcze (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-38. **Droga:** NAV-07D-35 (Rozliczenia) → NAV-07D-36 (Korekty i ponowne otwarcie) → NAV-07D-37 (Obsługa spraw).
**Warunek i treść:** Istniejąca podstawa 04E, rewizja, zakres skutku i aktualne prawa. **Wyjątek / bezpieczny wynik:** Częściowe wykonanie jawne; ponowienie nie powiela skutku, nie scala cykli.
**IA:** IA-07D-05, IA-07D-22, IA-07D-23, IA-07D-24, IA-07D-25.

### FLOW-07C-39 — Rozpatrzenie sprawy i przekazanie (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-39. **Droga:** NAV-07D-26 (Kontekst OPERATIONS) → NAV-07D-37 (Obsługa spraw) → NAV-07D-34 (Kwalifikacja i dowody).
**Warunek i treść:** Właściwy routing, konflikt interesów, dostęp do dowodów i odwołanie. **Wyjątek / bezpieczny wynik:** Nieuprawniona osoba nie rozstrzyga; pomoc/prawa osoby nie tworzą sztucznego cyklu.
**IA:** IA-07D-01, IA-07D-05, IA-07D-21, IA-07D-23, IA-07D-24, IA-07D-25, IA-07D-26, IA-07D-27, IA-07D-28, IA-07D-29.

### FLOW-07C-40 — Incydent, przywracanie i ślad operacji (odniesienie do istniejącej ścieżki)

**TASK:** TASK-07A-40. **Droga:** NAV-07D-26 (Kontekst OPERATIONS) → NAV-07D-38 (Administracja i incydenty) → NAV-07D-39 (Operacyjna realizacja praw osoby).
**Warunek i treść:** Właściwa kompetencja, zakres incydentu, podstawy i rzeczywisty rezultat. **Wyjątek / bezpieczny wynik:** Nie przywracać utraconych praw ani usuniętych danych bez podstawy; brak gwarancji RPO/RTO.
**IA:** IA-07D-21, IA-07D-23, IA-07D-24, IA-07D-25, IA-07D-26, IA-07D-30.

## 6. Scenariusze nawigacyjne (PROPOSED / NOT RUN)

### SC-07D-01 — Organizacja nawigacji: przebieg podstawowy

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-01, FLOW-07B-04, FLOW-07B-16, FLOW-07C-30, FLOW-07C-39, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Niezależny kolarz otwiera własne zadanie; dociera do niego bez klubu.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-01, REQ-07D-01, REQ-07D-02, REQ-07D-03, AC-07D-01.

### SC-07D-02 — Organizacja nawigacji: przebieg uzupełniający

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-01, FLOW-07B-04, FLOW-07B-16, FLOW-07C-30, FLOW-07C-39, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Organizator otwiera program jako operator; widzi właściwy kontekst, nie prywatne zadania jako operacje.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-01, REQ-07D-01, REQ-07D-02, REQ-07D-03, AC-07D-01.

### SC-07D-03 — Hierarchia informacji: przebieg podstawowy

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-03, FLOW-07B-13, FLOW-07B-18, FLOW-07C-33, FLOW-07C-37, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Sportowiec przechodzi z historii do jednej Activity; zachowuje jej źródło i stan.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-02, REQ-07D-04, REQ-07D-05, REQ-07D-06, AC-07D-02.

### SC-07D-04 — Hierarchia informacji: przebieg uzupełniający

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-03, FLOW-07B-13, FLOW-07B-18, FLOW-07C-33, FLOW-07C-37, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Operator przechodzi z programu do właściwego cyklu; odczytuje warunki przed decyzją.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-02, REQ-07D-04, REQ-07D-05, REQ-07D-06, AC-07D-02.

### SC-07D-05 — Miejsce startowe: przebieg podstawowy

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-01, FLOW-07B-03, FLOW-07B-04, FLOW-07B-23, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Nowe konto bez historii trafia do neutralnego wejścia; może rozpocząć jazdę lub poznać filary.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-03, REQ-07D-07, REQ-07D-08, REQ-07D-09, AC-07D-03.

### SC-07D-06 — Miejsce startowe: przebieg uzupełniający

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-01, FLOW-07B-03, FLOW-07B-04, FLOW-07B-23, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Sportowiec z prywatnym celem widzi własną wartość, lecz COMPETE/COOPERATE/EXPLORE pozostają dostępne.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-03, REQ-07D-07, REQ-07D-08, REQ-07D-09, AC-07D-03.

### SC-07D-07 — Nawigacja PERSONAL: przebieg podstawowy

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-01, FLOW-07B-02, FLOW-07B-13, FLOW-07B-16, FLOW-07B-25, FLOW-07B-28, FLOW-07B-29, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Użytkownik bez klubu znajduje historię i prywatność z PERSONAL.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-04, REQ-07D-10, REQ-07D-11, REQ-07D-12, AC-07D-04.

### SC-07D-08 — Nawigacja PERSONAL: przebieg uzupełniający

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-01, FLOW-07B-02, FLOW-07B-13, FLOW-07B-16, FLOW-07B-25, FLOW-07B-28, FLOW-07B-29, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Z dopuszczonego programu przechodzi do własnego udziału i wraca do właściwego programu.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-04, REQ-07D-10, REQ-07D-11, REQ-07D-12, AC-07D-04.

### SC-07D-09 — Powrót w aplikacji: przebieg podstawowy

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-09, FLOW-07B-13, FLOW-07B-17, FLOW-07C-31, FLOW-07C-38, FLOW-07C-39, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Z własnej aktywności wraca do historii z zachowaniem jej kontekstu.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-05, REQ-07D-13, REQ-07D-14, REQ-07D-15, AC-07D-05.

### SC-07D-10 — Powrót w aplikacji: przebieg uzupełniający

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-09, FLOW-07B-13, FLOW-07B-17, FLOW-07C-31, FLOW-07C-38, FLOW-07C-39, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Po ocenie dowodu wraca do właściwej sprawy po ponownej kontroli praw.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-05, REQ-07D-13, REQ-07D-14, REQ-07D-15, AC-07D-05.

### SC-07D-11 — Wejście do RIDE: przebieg podstawowy

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-04, FLOW-07B-05, FLOW-07B-07, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Niezależny użytkownik rozpoczyna outdoor z PERSONAL bez klubu.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-06, REQ-07D-16, REQ-07D-17, REQ-07D-18, AC-07D-06.

### SC-07D-12 — Wejście do RIDE: przebieg uzupełniający

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-04, FLOW-07B-05, FLOW-07B-07, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Kolarz indoor rozpoznaje dostępność HR i wymagania właściwej kwalifikacji.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-06, REQ-07D-16, REQ-07D-17, REQ-07D-18, AC-07D-06.

### SC-07D-13 — Nawigacja podczas rejestracji: przebieg podstawowy

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-05, FLOW-07B-06, FLOW-07B-07, FLOW-07B-08, FLOW-07B-28, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Podczas outdoor odczyt pomiaru nie wymaga nawigacji po filarach.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-07, REQ-07D-19, REQ-07D-20, REQ-07D-21, AC-07D-07.

### SC-07D-14 — Nawigacja podczas rejestracji: przebieg uzupełniający

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-05, FLOW-07B-06, FLOW-07B-07, FLOW-07B-08, FLOW-07B-28, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Podczas pauzy przychodzi wiadomość o klasyfikacji; odroczona według 06C.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-07, REQ-07D-19, REQ-07D-20, REQ-07D-21, AC-07D-07.

### SC-07D-15 — Problemy rejestracji: przebieg podstawowy

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-06, FLOW-07B-07, FLOW-07B-08, FLOW-07B-10, FLOW-07B-28, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** GPS staje się niedostępny; użytkownik widzi brak i potrzebną reakcję.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-08, REQ-07D-22, REQ-07D-23, REQ-07D-24, AC-07D-08.

### SC-07D-16 — Problemy rejestracji: przebieg uzupełniający

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-06, FLOW-07B-07, FLOW-07B-08, FLOW-07B-10, FLOW-07B-28, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Brak HR indoor jest faktem, nie automatycznym oskarżeniem; szczegóły po zapisie.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-08, REQ-07D-22, REQ-07D-23, REQ-07D-24, AC-07D-08.

### SC-07D-17 — Zakończenie rejestracji: przebieg podstawowy

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-09, FLOW-07B-10, FLOW-07B-13, FLOW-07B-19, FLOW-07B-24, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Zapis zakończony offline; podsumowanie pokazuje lokalne dane i niepotwierdzoną synchronizację.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-09, REQ-07D-25, REQ-07D-26, REQ-07D-27, AC-07D-09.

### SC-07D-18 — Zakończenie rejestracji: przebieg uzupełniający

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-09, FLOW-07B-10, FLOW-07B-13, FLOW-07B-19, FLOW-07B-24, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Po przetworzeniu widać odrębne wyniki kwalifikacji w dostępnych kontekstach.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-09, REQ-07D-25, REQ-07D-26, REQ-07D-27, AC-07D-09.

### SC-07D-19 — Powrót do trwającej aktywności: przebieg podstawowy

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-05, FLOW-07B-08, FLOW-07B-09, FLOW-07B-10, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Po wznowieniu aplikacji podczas zapisu użytkownik wraca do tej samej rejestracji.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-10, REQ-07D-28, REQ-07D-29, REQ-07D-30, AC-07D-10.

### SC-07D-20 — Powrót do trwającej aktywności: przebieg uzupełniający

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-05, FLOW-07B-08, FLOW-07B-09, FLOW-07B-10, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Po zakłóceniu wyświetlany jest faktyczny dostępny stan i właściwa droga odzyskania.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-10, REQ-07D-28, REQ-07D-29, REQ-07D-30, AC-07D-10.

### SC-07D-21 — Dostęp do filarów: przebieg podstawowy

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-19, FLOW-07B-20, FLOW-07B-21, FLOW-07B-22, FLOW-07B-23, FLOW-07B-24, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Użytkownik wybiera COOPERATE bez uczestnictwa w COMPETE.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-11, REQ-07D-31, REQ-07D-32, REQ-07D-33, AC-07D-11.

### SC-07D-22 — Dostęp do filarów: przebieg uzupełniający

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-19, FLOW-07B-20, FLOW-07B-21, FLOW-07B-22, FLOW-07B-23, FLOW-07B-24, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Użytkownik przechodzi do EXPLORE i PROGRESS z tego samego obszaru.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-11, REQ-07D-31, REQ-07D-32, REQ-07D-33, AC-07D-11.

### SC-07D-23 — Prezentacja motywacji: przebieg podstawowy

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-01, FLOW-07B-19, FLOW-07B-20, FLOW-07B-21, FLOW-07B-23, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Osoba wybiera eksplorację jako zainteresowanie; nadal dostępne pozostałe filary.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-12, REQ-07D-34, REQ-07D-35, REQ-07D-36, AC-07D-12.

### SC-07D-24 — Prezentacja motywacji: przebieg uzupełniający

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-01, FLOW-07B-19, FLOW-07B-20, FLOW-07B-21, FLOW-07B-23, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Zmiana zainteresowania na PROGRESS nie zmienia historycznego wyniku.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-12, REQ-07D-34, REQ-07D-35, REQ-07D-36, AC-07D-12.

### SC-07D-25 — Umiejscowienie historii: przebieg podstawowy

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-09, FLOW-07B-13, FLOW-07B-14, FLOW-07B-19, FLOW-07B-20, FLOW-07B-22, FLOW-07B-24, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Jedna jazda zasila rywalizację i współpracę; oba odnośniki odnoszą się do tej samej Activity.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-13, REQ-07D-37, REQ-07D-38, REQ-07D-39, AC-07D-13.

### SC-07D-26 — Umiejscowienie historii: przebieg uzupełniający

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-09, FLOW-07B-13, FLOW-07B-14, FLOW-07B-19, FLOW-07B-20, FLOW-07B-22, FLOW-07B-24, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Właściciel otwiera historię z PROGRESS i sprawdza własne metryki.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-13, REQ-07D-37, REQ-07D-38, REQ-07D-39, AC-07D-13.

### SC-07D-27 — Dodawanie aktywności: przebieg podstawowy

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-10, FLOW-07B-11, FLOW-07B-12, FLOW-07B-15, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Import pliku przechodzi przez fakty przyjęcia, przetworzenia i deduplikacji.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-14, REQ-07D-40, REQ-07D-41, REQ-07D-42, AC-07D-14.

### SC-07D-28 — Dodawanie aktywności: przebieg uzupełniający

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-10, FLOW-07B-11, FLOW-07B-12, FLOW-07B-15, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Wpis ręczny trafia do własnej historii jako ręczny, zgodnie z L0.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-14, REQ-07D-40, REQ-07D-41, REQ-07D-42, AC-07D-14.

### SC-07D-29 — Wyniki kwalifikacji: przebieg podstawowy

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-13, FLOW-07B-14, FLOW-07B-19, FLOW-07B-20, FLOW-07B-22, FLOW-07B-24, FLOW-07C-36, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Jedna Activity ma różne rezultaty w dwóch programach; nawigacja pokazuje właściwe konteksty.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-15, REQ-07D-43, REQ-07D-44, REQ-07D-45, AC-07D-15.

### SC-07D-30 — Wyniki kwalifikacji: przebieg uzupełniający

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-13, FLOW-07B-14, FLOW-07B-19, FLOW-07B-20, FLOW-07B-22, FLOW-07B-24, FLOW-07C-36, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Z wyniku sportowiec dociera do własnej aktywności i właściwej pomocy.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-15, REQ-07D-43, REQ-07D-44, REQ-07D-45, AC-07D-15.

### SC-07D-31 — Dostęp do prywatnego PROGRESS: przebieg podstawowy

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-23, FLOW-07B-24, FLOW-07B-25, FLOW-07C-35, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Kolarz ustawia prywatny cel i sprawdza postęp bez organizacji.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-16, REQ-07D-46, REQ-07D-47, REQ-07D-48, AC-07D-16.

### SC-07D-32 — Dostęp do prywatnego PROGRESS: przebieg uzupełniający

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-23, FLOW-07B-24, FLOW-07B-25, FLOW-07C-35, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Operator programu próbuje przejść do osobistego celu uczestnika; brak dostępu.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-16, REQ-07D-46, REQ-07D-47, REQ-07D-48, AC-07D-16.

### SC-07D-33 — Nawigacja po organizacjach: przebieg podstawowy

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-16, FLOW-07B-17, FLOW-07B-18, FLOW-07C-30, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Sportowiec odnajduje dwie organizacje i własne członkostwa odrębnie.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-17, REQ-07D-49, REQ-07D-50, REQ-07D-51, AC-07D-17.

### SC-07D-34 — Nawigacja po organizacjach: przebieg uzupełniający

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-16, FLOW-07B-17, FLOW-07B-18, FLOW-07C-30, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Z organizacji przechodzi do dopuszczonego programu bez nadania kompetencji.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-17, REQ-07D-49, REQ-07D-50, REQ-07D-51, AC-07D-17.

### SC-07D-35 — Programy sportowe: przebieg podstawowy

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-03, FLOW-07B-17, FLOW-07B-19, FLOW-07B-20, FLOW-07B-21, FLOW-07C-33, FLOW-07C-35, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Z COMPETE i organizacji użytkownik trafia do właściwego programu.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-18, REQ-07D-52, REQ-07D-53, REQ-07D-54, AC-07D-18.

### SC-07D-36 — Programy sportowe: przebieg uzupełniający

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-03, FLOW-07B-17, FLOW-07B-19, FLOW-07B-20, FLOW-07B-21, FLOW-07C-33, FLOW-07C-35, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Organizator monitoruje ten sam program w odrębnym zakresie operacyjnym.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-18, REQ-07D-52, REQ-07D-53, REQ-07D-54, AC-07D-18.

### SC-07D-37 — Członkostwo i uczestnictwo: przebieg podstawowy

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-16, FLOW-07B-17, FLOW-07B-18, FLOW-07C-32, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Użytkownik dołącza do klubu; program nadal wymaga własnego udziału.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-19, REQ-07D-55, REQ-07D-56, REQ-07D-57, AC-07D-19.

### SC-07D-38 — Członkostwo i uczestnictwo: przebieg uzupełniający

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-16, FLOW-07B-17, FLOW-07B-18, FLOW-07C-32, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Operator widzi właściwą politykę i osobno uczestnictwo w programie.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-19, REQ-07D-55, REQ-07D-56, REQ-07D-57, AC-07D-19.

### SC-07D-39 — Kategorie i reprezentacja: przebieg podstawowy

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-18, FLOW-07B-19, FLOW-07C-32, FLOW-07C-35, FLOW-07C-37, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Sportowiec zmienia klub, odczytuje wcześniejszy wynik w dawnym kontekście.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-20, REQ-07D-58, REQ-07D-59, REQ-07D-60, AC-07D-20.

### SC-07D-40 — Kategorie i reprezentacja: przebieg uzupełniający

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-18, FLOW-07B-19, FLOW-07C-32, FLOW-07C-35, FLOW-07C-37, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Operator w rozliczeniu sprawdza właściwy CAT i okres.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-20, REQ-07D-58, REQ-07D-59, REQ-07D-60, AC-07D-20.

### SC-07D-41 — Wejście do OPERATIONS: przebieg podstawowy

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07C-30, FLOW-07C-31, FLOW-07C-33, FLOW-07C-39, FLOW-07C-40, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Zgłaszający inicjuje organizację bez samodzielnego zatwierdzenia.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-21, REQ-07D-61, REQ-07D-62, REQ-07D-63, AC-07D-21.

### SC-07D-42 — Wejście do OPERATIONS: przebieg uzupełniający

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07C-30, FLOW-07C-31, FLOW-07C-33, FLOW-07C-39, FLOW-07C-40, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Uprawniony operator przechodzi do właściwego programu z rozpoznawalnym zakresem.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-21, REQ-07D-61, REQ-07D-62, REQ-07D-63, AC-07D-21.

### SC-07D-43 — Zmiana organizacji: przebieg podstawowy

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07C-31, FLOW-07C-32, FLOW-07C-33, FLOW-07C-35, FLOW-07C-38, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Operator A przełącza się na B; widzi tylko dostępne informacje B.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-22, REQ-07D-64, REQ-07D-65, REQ-07D-66, AC-07D-22.

### SC-07D-44 — Zmiana organizacji: przebieg uzupełniający

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07C-31, FLOW-07C-32, FLOW-07C-33, FLOW-07C-35, FLOW-07C-38, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** W trakcie przygotowania programu wybiera inną organizację; brak publikacji w obu przez samą zmianę.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-22, REQ-07D-64, REQ-07D-65, REQ-07D-66, AC-07D-22.

### SC-07D-45 — Struktura OPERATIONS: przebieg podstawowy

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07C-30, FLOW-07C-31, FLOW-07C-32, FLOW-07C-33, FLOW-07C-34, FLOW-07C-35, FLOW-07C-36, FLOW-07C-37, FLOW-07C-38, FLOW-07C-39, FLOW-07C-40, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Organizator odnajduje konfigurację i publikację w programach.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-23, REQ-07D-67, REQ-07D-68, REQ-07D-69, AC-07D-23.

### SC-07D-46 — Struktura OPERATIONS: przebieg uzupełniający

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07C-30, FLOW-07C-31, FLOW-07C-32, FLOW-07C-33, FLOW-07C-34, FLOW-07C-35, FLOW-07C-36, FLOW-07C-37, FLOW-07C-38, FLOW-07C-39, FLOW-07C-40, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Osoba obsługująca sprawę odnajduje właściwy routing bez sztucznego cyklu.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-23, REQ-07D-67, REQ-07D-68, REQ-07D-69, AC-07D-23.

### SC-07D-47 — Utrata kompetencji: przebieg podstawowy

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07C-31, FLOW-07C-35, FLOW-07C-36, FLOW-07C-37, FLOW-07C-38, FLOW-07C-39, FLOW-07C-40, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Operator traci rolę podczas rozliczenia; finalizacja nie następuje.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-24, REQ-07D-70, REQ-07D-71, REQ-07D-72, AC-07D-24.

### SC-07D-48 — Utrata kompetencji: przebieg uzupełniający

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07C-31, FLOW-07C-35, FLOW-07C-36, FLOW-07C-37, FLOW-07C-38, FLOW-07C-39, FLOW-07C-40, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Były zarządzający przechodzi do własnej historii i pomocy.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-24, REQ-07D-70, REQ-07D-71, REQ-07D-72, AC-07D-24.

### SC-07D-49 — Złożone czynności operacyjne: przebieg podstawowy

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07C-33, FLOW-07C-34, FLOW-07C-36, FLOW-07C-37, FLOW-07C-38, FLOW-07C-39, FLOW-07C-40, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Publikacja wymaga właściwego TPL/PAR i kontroli wersji przed skutkiem.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-25, REQ-07D-73, REQ-07D-74, REQ-07D-75, AC-07D-25.

### SC-07D-50 — Złożone czynności operacyjne: przebieg uzupełniający

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07C-33, FLOW-07C-34, FLOW-07C-36, FLOW-07C-37, FLOW-07C-38, FLOW-07C-39, FLOW-07C-40, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Rozliczenie zbiorcze częściowo wykonane: rzeczywisty zakres rezultatu i właściwe ponowienie.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-25, REQ-07D-73, REQ-07D-74, REQ-07D-75, AC-07D-25.

### SC-07D-51 — Pomoc i prawa osoby: przebieg podstawowy

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-02, FLOW-07B-16, FLOW-07B-25, FLOW-07B-26, FLOW-07B-27, FLOW-07B-29, FLOW-07C-39, FLOW-07C-40, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Osoba opuszcza klub i nadal odnajduje prawa osoby.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-26, REQ-07D-76, REQ-07D-77, REQ-07D-78, AC-07D-26.

### SC-07D-52 — Pomoc i prawa osoby: przebieg uzupełniający

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-02, FLOW-07B-16, FLOW-07B-25, FLOW-07B-26, FLOW-07B-27, FLOW-07B-29, FLOW-07C-39, FLOW-07C-40, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Osoba bez aktywnego konta inicjuje właściwą procedurę z weryfikacją tożsamości.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-26, REQ-07D-76, REQ-07D-77, REQ-07D-78, AC-07D-26.

### SC-07D-53 — Komunikaty: przebieg podstawowy

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-08, FLOW-07B-09, FLOW-07B-15, FLOW-07B-19, FLOW-07B-20, FLOW-07B-28, FLOW-07C-34, FLOW-07C-39, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Komunikat o wyniku prowadzi do właściwej wersji wyniku po weryfikacji praw.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-27, REQ-07D-79, REQ-07D-80, REQ-07D-81, AC-07D-27.

### SC-07D-54 — Komunikaty: przebieg uzupełniający

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-08, FLOW-07B-09, FLOW-07B-15, FLOW-07B-19, FLOW-07B-20, FLOW-07B-28, FLOW-07C-34, FLOW-07C-39, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Podczas jazdy wiadomość organizacyjna nie zasłania danych.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-27, REQ-07D-79, REQ-07D-80, REQ-07D-81, AC-07D-27.

### SC-07D-55 — Odnośniki do szczegółów: przebieg podstawowy

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-03, FLOW-07B-13, FLOW-07B-19, FLOW-07B-22, FLOW-07B-28, FLOW-07C-35, FLOW-07C-36, FLOW-07C-39, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Użytkownik otwiera aktualny odnośnik do własnej aktywności.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-28, REQ-07D-82, REQ-07D-83, REQ-07D-84, AC-07D-28.

### SC-07D-56 — Odnośniki do szczegółów: przebieg uzupełniający

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-03, FLOW-07B-13, FLOW-07B-19, FLOW-07B-22, FLOW-07B-28, FLOW-07C-35, FLOW-07C-36, FLOW-07C-39, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Operator otwiera odnośnik do właściwej sprawy z innego kontekstu po kontroli zakresu.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-28, REQ-07D-82, REQ-07D-83, REQ-07D-84, AC-07D-28.

### SC-07D-57 — Informacje niedostępne: przebieg podstawowy

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-07, FLOW-07B-13, FLOW-07B-15, FLOW-07B-25, FLOW-07C-35, FLOW-07C-36, FLOW-07C-39, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Brak pomiaru HR nie wygląda jak zero; brak wyniku nie jest automatyczną odmową.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-29, REQ-07D-85, REQ-07D-86, REQ-07D-87, AC-07D-29.

### SC-07D-58 — Informacje niedostępne: przebieg uzupełniający

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-07, FLOW-07B-13, FLOW-07B-15, FLOW-07B-25, FLOW-07C-35, FLOW-07C-36, FLOW-07C-39, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Operator bez prawa do dowodu widzi jedynie bezpieczną informację i właściwą drogę.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-29, REQ-07D-85, REQ-07D-86, REQ-07D-87, AC-07D-29.

### SC-07D-59 — Spójność między urządzeniami: przebieg podstawowy

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-04, FLOW-07B-06, FLOW-07B-13, FLOW-07B-27, FLOW-07C-33, FLOW-07C-37, FLOW-07C-40, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Na telefonie użytkownik odnajduje własne dane i prawa osoby bez komputera.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-30, REQ-07D-88, REQ-07D-89, REQ-07D-90, AC-07D-30.

### SC-07D-60 — Spójność między urządzeniami: przebieg uzupełniający

**Warunek początkowy:** właściwe istniejące zadanie z FLOW-07B-04, FLOW-07B-06, FLOW-07B-13, FLOW-07B-27, FLOW-07C-33, FLOW-07C-37, FLOW-07C-40, dostępne dane i aktualne prawa w zakresie przypadku; jeżeli przypadek dotyczy ograniczenia, obowiązuje odpowiednie ograniczenie źródłowe.  
**Zdarzenie i oczekiwany wynik:** Na komputerze operator wykonuje złożone porównanie wersji w tym samym znaczeniu domenowym.  
**Dowód odbioru:** ślad wejścia, właściwego zakresu i obserwowalnego rezultatu; brak niedozwolonego ujawnienia lub skutku. Powiązanie: IA-07D-30, REQ-07D-88, REQ-07D-89, REQ-07D-90, AC-07D-30.

## 7. Przypadki graniczne (PROPOSED / NOT RUN)

### EDGE-07D-01 — Organizacja nawigacji

**Warunek / reakcja:** Persona sportowca i operatora współistnieją; wybór kontekstu nie nadaje roli.  
**Zakres:** FLOW-07B-01, FLOW-07B-04, FLOW-07B-16, FLOW-07C-30, FLOW-07C-39; IA-07D-01, REQ-07D-01, REQ-07D-02, REQ-07D-03. **FAIL:** niedopuszczony skutek, ujawnienie lub nieprawdziwy stan w opisanej sytuacji; jeśli brak dowodu, BLOCKED / NOT VERIFIED.

### EDGE-07D-02 — Hierarchia informacji

**Warunek / reakcja:** Program bez wyniku nie ma sztucznego cyklu; brak odnośnika do nieistniejącego rozliczenia.  
**Zakres:** FLOW-07B-03, FLOW-07B-13, FLOW-07B-18, FLOW-07C-33, FLOW-07C-37; IA-07D-02, REQ-07D-04, REQ-07D-05, REQ-07D-06. **FAIL:** niedopuszczony skutek, ujawnienie lub nieprawdziwy stan w opisanej sytuacji; jeśli brak dowodu, BLOCKED / NOT VERIFIED.

### EDGE-07D-03 — Miejsce startowe

**Warunek / reakcja:** Wznowienie przy aktywnym zapisie prowadzi do istniejącej rejestracji, nie przerywa jej.  
**Zakres:** FLOW-07B-01, FLOW-07B-03, FLOW-07B-04, FLOW-07B-23; IA-07D-03, REQ-07D-07, REQ-07D-08, REQ-07D-09. **FAIL:** niedopuszczony skutek, ujawnienie lub nieprawdziwy stan w opisanej sytuacji; jeśli brak dowodu, BLOCKED / NOT VERIFIED.

### EDGE-07D-04 — Nawigacja PERSONAL

**Warunek / reakcja:** Brak CONNECT nie usuwa głównych miejsc CORE ani dostępu do pomocy.  
**Zakres:** FLOW-07B-01, FLOW-07B-02, FLOW-07B-13, FLOW-07B-16, FLOW-07B-25, FLOW-07B-28, FLOW-07B-29; IA-07D-04, REQ-07D-10, REQ-07D-11, REQ-07D-12. **FAIL:** niedopuszczony skutek, ujawnienie lub nieprawdziwy stan w opisanej sytuacji; jeśli brak dowodu, BLOCKED / NOT VERIFIED.

### EDGE-07D-05 — Powrót w aplikacji

**Warunek / reakcja:** W międzyczasie utracono kompetencję; historia nawigacji nie przywraca dostępu.  
**Zakres:** FLOW-07B-09, FLOW-07B-13, FLOW-07B-17, FLOW-07C-31, FLOW-07C-38, FLOW-07C-39; IA-07D-05, REQ-07D-13, REQ-07D-14, REQ-07D-15. **FAIL:** niedopuszczony skutek, ujawnienie lub nieprawdziwy stan w opisanej sytuacji; jeśli brak dowodu, BLOCKED / NOT VERIFIED.

### EDGE-07D-06 — Wejście do RIDE

**Warunek / reakcja:** Przy ponownym wejściu w trakcie zapisu nie tworzy się drugi zapis.  
**Zakres:** FLOW-07B-04, FLOW-07B-05, FLOW-07B-07; IA-07D-06, REQ-07D-16, REQ-07D-17, REQ-07D-18. **FAIL:** niedopuszczony skutek, ujawnienie lub nieprawdziwy stan w opisanej sytuacji; jeśli brak dowodu, BLOCKED / NOT VERIFIED.

### EDGE-07D-07 — Nawigacja podczas rejestracji

**Warunek / reakcja:** Zewnętrzna niezaimportowana sesja nie daje podstawy do widoku własnego zapisu.  
**Zakres:** FLOW-07B-05, FLOW-07B-06, FLOW-07B-07, FLOW-07B-08, FLOW-07B-28; IA-07D-07, REQ-07D-19, REQ-07D-20, REQ-07D-21. **FAIL:** niedopuszczony skutek, ujawnienie lub nieprawdziwy stan w opisanej sytuacji; jeśli brak dowodu, BLOCKED / NOT VERIFIED.

### EDGE-07D-08 — Problemy rejestracji

**Warunek / reakcja:** Komunikat odroczony traci aktualność; nie wykonuj starej czynności automatycznie.  
**Zakres:** FLOW-07B-06, FLOW-07B-07, FLOW-07B-08, FLOW-07B-10, FLOW-07B-28; IA-07D-08, REQ-07D-22, REQ-07D-23, REQ-07D-24. **FAIL:** niedopuszczony skutek, ujawnienie lub nieprawdziwy stan w opisanej sytuacji; jeśli brak dowodu, BLOCKED / NOT VERIFIED.

### EDGE-07D-09 — Zakończenie rejestracji

**Warunek / reakcja:** Zakończenie nie zostało potwierdzone; nie pokazuj dekoracyjnego sukcesu ani nie rozpraszaj.  
**Zakres:** FLOW-07B-09, FLOW-07B-10, FLOW-07B-13, FLOW-07B-19, FLOW-07B-24; IA-07D-09, REQ-07D-25, REQ-07D-26, REQ-07D-27. **FAIL:** niedopuszczony skutek, ujawnienie lub nieprawdziwy stan w opisanej sytuacji; jeśli brak dowodu, BLOCKED / NOT VERIFIED.

### EDGE-07D-10 — Powrót do trwającej aktywności

**Warunek / reakcja:** Nie można ustalić czy zapis trwa; brak drugiego automatycznego startu.  
**Zakres:** FLOW-07B-05, FLOW-07B-08, FLOW-07B-09, FLOW-07B-10; IA-07D-10, REQ-07D-28, REQ-07D-29, REQ-07D-30. **FAIL:** niedopuszczony skutek, ujawnienie lub nieprawdziwy stan w opisanej sytuacji; jeśli brak dowodu, BLOCKED / NOT VERIFIED.

### EDGE-07D-11 — Dostęp do filarów

**Warunek / reakcja:** Brak programów w jednym filarze nie usuwa pozostałych ani nie tworzy danych zastępczych.  
**Zakres:** FLOW-07B-19, FLOW-07B-20, FLOW-07B-21, FLOW-07B-22, FLOW-07B-23, FLOW-07B-24; IA-07D-11, REQ-07D-31, REQ-07D-32, REQ-07D-33. **FAIL:** niedopuszczony skutek, ujawnienie lub nieprawdziwy stan w opisanej sytuacji; jeśli brak dowodu, BLOCKED / NOT VERIFIED.

### EDGE-07D-12 — Prezentacja motywacji

**Warunek / reakcja:** Brak wskazanej motywacji: neutralne wejście bez wymuszenia wyboru.  
**Zakres:** FLOW-07B-01, FLOW-07B-19, FLOW-07B-20, FLOW-07B-21, FLOW-07B-23; IA-07D-12, REQ-07D-34, REQ-07D-35, REQ-07D-36. **FAIL:** niedopuszczony skutek, ujawnienie lub nieprawdziwy stan w opisanej sytuacji; jeśli brak dowodu, BLOCKED / NOT VERIFIED.

### EDGE-07D-13 — Umiejscowienie historii

**Warunek / reakcja:** Odnośnik z wyniku publicznego nie udostępnia prywatnego szczegółu.  
**Zakres:** FLOW-07B-09, FLOW-07B-13, FLOW-07B-14, FLOW-07B-19, FLOW-07B-20, FLOW-07B-22, FLOW-07B-24; IA-07D-13, REQ-07D-37, REQ-07D-38, REQ-07D-39. **FAIL:** niedopuszczony skutek, ujawnienie lub nieprawdziwy stan w opisanej sytuacji; jeśli brak dowodu, BLOCKED / NOT VERIFIED.

### EDGE-07D-14 — Dodawanie aktywności

**Warunek / reakcja:** Ten sam zapis importowany ponownie nie tworzy nowej Activity ani wkładu.  
**Zakres:** FLOW-07B-10, FLOW-07B-11, FLOW-07B-12, FLOW-07B-15; IA-07D-14, REQ-07D-40, REQ-07D-41, REQ-07D-42. **FAIL:** niedopuszczony skutek, ujawnienie lub nieprawdziwy stan w opisanej sytuacji; jeśli brak dowodu, BLOCKED / NOT VERIFIED.

### EDGE-07D-15 — Wyniki kwalifikacji

**Warunek / reakcja:** Niekwalifikacja w jednym programie nie zmienia automatycznie innych ani nie oznacza sankcji.  
**Zakres:** FLOW-07B-13, FLOW-07B-14, FLOW-07B-19, FLOW-07B-20, FLOW-07B-22, FLOW-07B-24, FLOW-07C-36; IA-07D-15, REQ-07D-43, REQ-07D-44, REQ-07D-45. **FAIL:** niedopuszczony skutek, ujawnienie lub nieprawdziwy stan w opisanej sytuacji; jeśli brak dowodu, BLOCKED / NOT VERIFIED.

### EDGE-07D-16 — Dostęp do prywatnego PROGRESS

**Warunek / reakcja:** Właściciel opuszcza klub; jego prywatny postęp pozostaje niezależny.  
**Zakres:** FLOW-07B-23, FLOW-07B-24, FLOW-07B-25, FLOW-07C-35; IA-07D-16, REQ-07D-46, REQ-07D-47, REQ-07D-48. **FAIL:** niedopuszczony skutek, ujawnienie lub nieprawdziwy stan w opisanej sytuacji; jeśli brak dowodu, BLOCKED / NOT VERIFIED.

### EDGE-07D-17 — Nawigacja po organizacjach

**Warunek / reakcja:** Po odejściu od klubu dostęp do własnej historii i praw nadal możliwy.  
**Zakres:** FLOW-07B-16, FLOW-07B-17, FLOW-07B-18, FLOW-07C-30; IA-07D-17, REQ-07D-49, REQ-07D-50, REQ-07D-51. **FAIL:** niedopuszczony skutek, ujawnienie lub nieprawdziwy stan w opisanej sytuacji; jeśli brak dowodu, BLOCKED / NOT VERIFIED.

### EDGE-07D-18 — Programy sportowe

**Warunek / reakcja:** Program jest niedostępny w danym kontekście; odnośnik nie ujawnia chronionych danych.  
**Zakres:** FLOW-07B-03, FLOW-07B-17, FLOW-07B-19, FLOW-07B-20, FLOW-07B-21, FLOW-07C-33, FLOW-07C-35; IA-07D-18, REQ-07D-52, REQ-07D-53, REQ-07D-54. **FAIL:** niedopuszczony skutek, ujawnienie lub nieprawdziwy stan w opisanej sytuacji; jeśli brak dowodu, BLOCKED / NOT VERIFIED.

### EDGE-07D-19 — Członkostwo i uczestnictwo

**Warunek / reakcja:** Odmowa udziału nie usuwa członkostwa ani innych dopuszczonych udziałów.  
**Zakres:** FLOW-07B-16, FLOW-07B-17, FLOW-07B-18, FLOW-07C-32; IA-07D-19, REQ-07D-55, REQ-07D-56, REQ-07D-57. **FAIL:** niedopuszczony skutek, ujawnienie lub nieprawdziwy stan w opisanej sytuacji; jeśli brak dowodu, BLOCKED / NOT VERIFIED.

### EDGE-07D-20 — Kategorie i reprezentacja

**Warunek / reakcja:** Niejasna kolejność transferu: ograniczenie i właściwa eskalacja, bez automatycznego wyboru.  
**Zakres:** FLOW-07B-18, FLOW-07B-19, FLOW-07C-32, FLOW-07C-35, FLOW-07C-37; IA-07D-20, REQ-07D-58, REQ-07D-59, REQ-07D-60. **FAIL:** niedopuszczony skutek, ujawnienie lub nieprawdziwy stan w opisanej sytuacji; jeśli brak dowodu, BLOCKED / NOT VERIFIED.

### EDGE-07D-21 — Wejście do OPERATIONS

**Warunek / reakcja:** Partner ma dopuszczony rezultat, ale brak kompetencji operacyjnej; nie nadaj roli.  
**Zakres:** FLOW-07C-30, FLOW-07C-31, FLOW-07C-33, FLOW-07C-39, FLOW-07C-40; IA-07D-21, REQ-07D-61, REQ-07D-62, REQ-07D-63. **FAIL:** niedopuszczony skutek, ujawnienie lub nieprawdziwy stan w opisanej sytuacji; jeśli brak dowodu, BLOCKED / NOT VERIFIED.

### EDGE-07D-22 — Zmiana organizacji

**Warunek / reakcja:** Utrata prawa do B podczas przejścia: bezpieczne miejsce, brak ujawnienia danych B.  
**Zakres:** FLOW-07C-31, FLOW-07C-32, FLOW-07C-33, FLOW-07C-35, FLOW-07C-38; IA-07D-22, REQ-07D-64, REQ-07D-65, REQ-07D-66. **FAIL:** niedopuszczony skutek, ujawnienie lub nieprawdziwy stan w opisanej sytuacji; jeśli brak dowodu, BLOCKED / NOT VERIFIED.

### EDGE-07D-23 — Struktura OPERATIONS

**Warunek / reakcja:** Wydarzenie bez wyniku: brak obowiązkowej finalizacji; właściwe zadania nadal dostępne.  
**Zakres:** FLOW-07C-30, FLOW-07C-31, FLOW-07C-32, FLOW-07C-33, FLOW-07C-34, FLOW-07C-35, FLOW-07C-36, FLOW-07C-37, FLOW-07C-38, FLOW-07C-39, FLOW-07C-40; IA-07D-23, REQ-07D-67, REQ-07D-68, REQ-07D-69. **FAIL:** niedopuszczony skutek, ujawnienie lub nieprawdziwy stan w opisanej sytuacji; jeśli brak dowodu, BLOCKED / NOT VERIFIED.

### EDGE-07D-24 — Utrata kompetencji

**Warunek / reakcja:** Nie ma następcy; sprawa nierozstrzygnięta lub przekazana właściwą drogą.  
**Zakres:** FLOW-07C-31, FLOW-07C-35, FLOW-07C-36, FLOW-07C-37, FLOW-07C-38, FLOW-07C-39, FLOW-07C-40; IA-07D-24, REQ-07D-70, REQ-07D-71, REQ-07D-72. **FAIL:** niedopuszczony skutek, ujawnienie lub nieprawdziwy stan w opisanej sytuacji; jeśli brak dowodu, BLOCKED / NOT VERIFIED.

### EDGE-07D-25 — Złożone czynności operacyjne

**Warunek / reakcja:** Prawa lub wersja zmienione przed skutkiem: blokada konkretnej operacji.  
**Zakres:** FLOW-07C-33, FLOW-07C-34, FLOW-07C-36, FLOW-07C-37, FLOW-07C-38, FLOW-07C-39, FLOW-07C-40; IA-07D-25, REQ-07D-73, REQ-07D-74, REQ-07D-75. **FAIL:** niedopuszczony skutek, ujawnienie lub nieprawdziwy stan w opisanej sytuacji; jeśli brak dowodu, BLOCKED / NOT VERIFIED.

### EDGE-07D-26 — Pomoc i prawa osoby

**Warunek / reakcja:** Aktywny spór lub usunięcie konta nie nadaje automatycznego dostępu do materiału.  
**Zakres:** FLOW-07B-02, FLOW-07B-16, FLOW-07B-25, FLOW-07B-26, FLOW-07B-27, FLOW-07B-29, FLOW-07C-39, FLOW-07C-40; IA-07D-26, REQ-07D-76, REQ-07D-77, REQ-07D-78. **FAIL:** niedopuszczony skutek, ujawnienie lub nieprawdziwy stan w opisanej sytuacji; jeśli brak dowodu, BLOCKED / NOT VERIFIED.

### EDGE-07D-27 — Komunikaty

**Warunek / reakcja:** Komunikat dotyczy już niedostępnego programu; nie ujawniaj treści przez odnośnik.  
**Zakres:** FLOW-07B-08, FLOW-07B-09, FLOW-07B-15, FLOW-07B-19, FLOW-07B-20, FLOW-07B-28, FLOW-07C-34, FLOW-07C-39; IA-07D-27, REQ-07D-79, REQ-07D-80, REQ-07D-81. **FAIL:** niedopuszczony skutek, ujawnienie lub nieprawdziwy stan w opisanej sytuacji; jeśli brak dowodu, BLOCKED / NOT VERIFIED.

### EDGE-07D-28 — Odnośniki do szczegółów

**Warunek / reakcja:** Stary link do organizacji po utracie członkostwa nie przywraca danych.  
**Zakres:** FLOW-07B-03, FLOW-07B-13, FLOW-07B-19, FLOW-07B-22, FLOW-07B-28, FLOW-07C-35, FLOW-07C-36, FLOW-07C-39; IA-07D-28, REQ-07D-82, REQ-07D-83, REQ-07D-84. **FAIL:** niedopuszczony skutek, ujawnienie lub nieprawdziwy stan w opisanej sytuacji; jeśli brak dowodu, BLOCKED / NOT VERIFIED.

### EDGE-07D-29 — Informacje niedostępne

**Warunek / reakcja:** Nawet liczność wyników mogłaby ujawnić chronioną informację: nie pokazuj jej.  
**Zakres:** FLOW-07B-07, FLOW-07B-13, FLOW-07B-15, FLOW-07B-25, FLOW-07C-35, FLOW-07C-36, FLOW-07C-39; IA-07D-29, REQ-07D-85, REQ-07D-86, REQ-07D-87. **FAIL:** niedopuszczony skutek, ujawnienie lub nieprawdziwy stan w opisanej sytuacji; jeśli brak dowodu, BLOCKED / NOT VERIFIED.

### EDGE-07D-30 — Spójność między urządzeniami

**Warunek / reakcja:** Telefon nie zapewnia dopuszczonej złożonej operacji; bez obchodzenia warunków i bez utraty praw osoby.  
**Zakres:** FLOW-07B-04, FLOW-07B-06, FLOW-07B-13, FLOW-07B-27, FLOW-07C-33, FLOW-07C-37, FLOW-07C-40; IA-07D-30, REQ-07D-88, REQ-07D-89, REQ-07D-90. **FAIL:** niedopuszczony skutek, ujawnienie lub nieprawdziwy stan w opisanej sytuacji; jeśli brak dowodu, BLOCKED / NOT VERIFIED.

## 8. Kryteria akceptacji (PROPOSED / NOT RUN)

### AC-07D-01 — Organizacja nawigacji

**PASS:** Rozpoznawalne trzy konteksty, każde zadanie przypisane i brak przymusowego członkostwa. Potwierdzone wszystkie trzy wymagania REQ-07D-01, REQ-07D-02, REQ-07D-03 oraz oba SC-07D-01 i SC-07D-02, przypadek EDGE-07D-01.  
**FAIL:** choć jeden z wymaganych faktów lub rezultatów nie jest spełniony, występuje naruszenie prywatności, autoryzacji lub integralności, albo nieprawidłowy skutek opisany w EDGE.  
**BLOCKED / NOT VERIFIED:** brak wymaganego źródła, dowodu, podstawy lub warunków walidacji; nie zaliczać jako PASS. **Wynik obecnie:** NOT RUN.

### AC-07D-02 — Hierarchia informacji

**PASS:** Hierarchia pozwala odnaleźć fakt i czynność bez ukrycia warunków, brak duplikacji. Potwierdzone wszystkie trzy wymagania REQ-07D-04, REQ-07D-05, REQ-07D-06 oraz oba SC-07D-03 i SC-07D-04, przypadek EDGE-07D-02.  
**FAIL:** choć jeden z wymaganych faktów lub rezultatów nie jest spełniony, występuje naruszenie prywatności, autoryzacji lub integralności, albo nieprawidłowy skutek opisany w EDGE.  
**BLOCKED / NOT VERIFIED:** brak wymaganego źródła, dowodu, podstawy lub warunków walidacji; nie zaliczać jako PASS. **Wynik obecnie:** NOT RUN.

### AC-07D-03 — Miejsce startowe

**PASS:** Neutralny start i wyjątek aktywnego zapisu, wszystkie filary osiągalne. Potwierdzone wszystkie trzy wymagania REQ-07D-07, REQ-07D-08, REQ-07D-09 oraz oba SC-07D-05 i SC-07D-06, przypadek EDGE-07D-03.  
**FAIL:** choć jeden z wymaganych faktów lub rezultatów nie jest spełniony, występuje naruszenie prywatności, autoryzacji lub integralności, albo nieprawidłowy skutek opisany w EDGE.  
**BLOCKED / NOT VERIFIED:** brak wymaganego źródła, dowodu, podstawy lub warunków walidacji; nie zaliczać jako PASS. **Wynik obecnie:** NOT RUN.

### AC-07D-04 — Nawigacja PERSONAL

**PASS:** Stałe znaczenie pięciu miejsc i startu; niezależne funkcje dostępne. Potwierdzone wszystkie trzy wymagania REQ-07D-10, REQ-07D-11, REQ-07D-12 oraz oba SC-07D-07 i SC-07D-08, przypadek EDGE-07D-04.  
**FAIL:** choć jeden z wymaganych faktów lub rezultatów nie jest spełniony, występuje naruszenie prywatności, autoryzacji lub integralności, albo nieprawidłowy skutek opisany w EDGE.  
**BLOCKED / NOT VERIFIED:** brak wymaganego źródła, dowodu, podstawy lub warunków walidacji; nie zaliczać jako PASS. **Wynik obecnie:** NOT RUN.

### AC-07D-05 — Powrót w aplikacji

**PASS:** Powrót nie ujawnia danych ani nie zmienia stanu domenowego; właściwy bezpieczny fallback. Potwierdzone wszystkie trzy wymagania REQ-07D-13, REQ-07D-14, REQ-07D-15 oraz oba SC-07D-09 i SC-07D-10, przypadek EDGE-07D-05.  
**FAIL:** choć jeden z wymaganych faktów lub rezultatów nie jest spełniony, występuje naruszenie prywatności, autoryzacji lub integralności, albo nieprawidłowy skutek opisany w EDGE.  
**BLOCKED / NOT VERIFIED:** brak wymaganego źródła, dowodu, podstawy lub warunków walidacji; nie zaliczać jako PASS. **Wynik obecnie:** NOT RUN.

### AC-07D-06 — Wejście do RIDE

**PASS:** Bezpośrednia droga, faktyczny stan i brak duplikacji. Potwierdzone wszystkie trzy wymagania REQ-07D-16, REQ-07D-17, REQ-07D-18 oraz oba SC-07D-11 i SC-07D-12, przypadek EDGE-07D-06.  
**FAIL:** choć jeden z wymaganych faktów lub rezultatów nie jest spełniony, występuje naruszenie prywatności, autoryzacji lub integralności, albo nieprawidłowy skutek opisany w EDGE.  
**BLOCKED / NOT VERIFIED:** brak wymaganego źródła, dowodu, podstawy lub warunków walidacji; nie zaliczać jako PASS. **Wynik obecnie:** NOT RUN.

### AC-07D-07 — Nawigacja podczas rejestracji

**PASS:** RIDE ogranicza uwagę przez cały zapis; brak nowych pomiarów i funkcji. Potwierdzone wszystkie trzy wymagania REQ-07D-19, REQ-07D-20, REQ-07D-21 oraz oba SC-07D-13 i SC-07D-14, przypadek EDGE-07D-07.  
**FAIL:** choć jeden z wymaganych faktów lub rezultatów nie jest spełniony, występuje naruszenie prywatności, autoryzacji lub integralności, albo nieprawidłowy skutek opisany w EDGE.  
**BLOCKED / NOT VERIFIED:** brak wymaganego źródła, dowodu, podstawy lub warunków walidacji; nie zaliczać jako PASS. **Wynik obecnie:** NOT RUN.

### AC-07D-08 — Problemy rejestracji

**PASS:** Istotny problem widoczny, nieistotna treść odroczona; brak domniemanej sankcji. Potwierdzone wszystkie trzy wymagania REQ-07D-22, REQ-07D-23, REQ-07D-24 oraz oba SC-07D-15 i SC-07D-16, przypadek EDGE-07D-08.  
**FAIL:** choć jeden z wymaganych faktów lub rezultatów nie jest spełniony, występuje naruszenie prywatności, autoryzacji lub integralności, albo nieprawidłowy skutek opisany w EDGE.  
**BLOCKED / NOT VERIFIED:** brak wymaganego źródła, dowodu, podstawy lub warunków walidacji; nie zaliczać jako PASS. **Wynik obecnie:** NOT RUN.

### AC-07D-09 — Zakończenie rejestracji

**PASS:** Wszystkie fakty rozdzielone, przejście nie obiecuje zachowania lub kwalifikacji. Potwierdzone wszystkie trzy wymagania REQ-07D-25, REQ-07D-26, REQ-07D-27 oraz oba SC-07D-17 i SC-07D-18, przypadek EDGE-07D-09.  
**FAIL:** choć jeden z wymaganych faktów lub rezultatów nie jest spełniony, występuje naruszenie prywatności, autoryzacji lub integralności, albo nieprawidłowy skutek opisany w EDGE.  
**BLOCKED / NOT VERIFIED:** brak wymaganego źródła, dowodu, podstawy lub warunków walidacji; nie zaliczać jako PASS. **Wynik obecnie:** NOT RUN.

### AC-07D-10 — Powrót do trwającej aktywności

**PASS:** Powrót i odzyskanie nie duplikują zapisu ani nie deklarują nieistniejącego stanu. Potwierdzone wszystkie trzy wymagania REQ-07D-28, REQ-07D-29, REQ-07D-30 oraz oba SC-07D-19 i SC-07D-20, przypadek EDGE-07D-10.  
**FAIL:** choć jeden z wymaganych faktów lub rezultatów nie jest spełniony, występuje naruszenie prywatności, autoryzacji lub integralności, albo nieprawidłowy skutek opisany w EDGE.  
**BLOCKED / NOT VERIFIED:** brak wymaganego źródła, dowodu, podstawy lub warunków walidacji; nie zaliczać jako PASS. **Wynik obecnie:** NOT RUN.

### AC-07D-11 — Dostęp do filarów

**PASS:** Cztery wejścia osiągalne i równorzędne, brak globalnego Score. Potwierdzone wszystkie trzy wymagania REQ-07D-31, REQ-07D-32, REQ-07D-33 oraz oba SC-07D-21 i SC-07D-22, przypadek EDGE-07D-11.  
**FAIL:** choć jeden z wymaganych faktów lub rezultatów nie jest spełniony, występuje naruszenie prywatności, autoryzacji lub integralności, albo nieprawidłowy skutek opisany w EDGE.  
**BLOCKED / NOT VERIFIED:** brak wymaganego źródła, dowodu, podstawy lub warunków walidacji; nie zaliczać jako PASS. **Wynik obecnie:** NOT RUN.

### AC-07D-12 — Prezentacja motywacji

**PASS:** Wyróżnienie wyłącznie prezentacyjne, wszystkie filary pozostają osiągalne. Potwierdzone wszystkie trzy wymagania REQ-07D-34, REQ-07D-35, REQ-07D-36 oraz oba SC-07D-23 i SC-07D-24, przypadek EDGE-07D-12.  
**FAIL:** choć jeden z wymaganych faktów lub rezultatów nie jest spełniony, występuje naruszenie prywatności, autoryzacji lub integralności, albo nieprawidłowy skutek opisany w EDGE.  
**BLOCKED / NOT VERIFIED:** brak wymaganego źródła, dowodu, podstawy lub warunków walidacji; nie zaliczać jako PASS. **Wynik obecnie:** NOT RUN.

### AC-07D-13 — Umiejscowienie historii

**PASS:** Jedna historia, odrębne kwalifikacje, brak wycieku lub duplikacji. Potwierdzone wszystkie trzy wymagania REQ-07D-37, REQ-07D-38, REQ-07D-39 oraz oba SC-07D-25 i SC-07D-26, przypadek EDGE-07D-13.  
**FAIL:** choć jeden z wymaganych faktów lub rezultatów nie jest spełniony, występuje naruszenie prywatności, autoryzacji lub integralności, albo nieprawidłowy skutek opisany w EDGE.  
**BLOCKED / NOT VERIFIED:** brak wymaganego źródła, dowodu, podstawy lub warunków walidacji; nie zaliczać jako PASS. **Wynik obecnie:** NOT RUN.

### AC-07D-14 — Dodawanie aktywności

**PASS:** Źródła osiągalne, pochodzenie i stany rozdzielone, brak obowiązku CONNECT. Potwierdzone wszystkie trzy wymagania REQ-07D-40, REQ-07D-41, REQ-07D-42 oraz oba SC-07D-27 i SC-07D-28, przypadek EDGE-07D-14.  
**FAIL:** choć jeden z wymaganych faktów lub rezultatów nie jest spełniony, występuje naruszenie prywatności, autoryzacji lub integralności, albo nieprawidłowy skutek opisany w EDGE.  
**BLOCKED / NOT VERIFIED:** brak wymaganego źródła, dowodu, podstawy lub warunków walidacji; nie zaliczać jako PASS. **Wynik obecnie:** NOT RUN.

### AC-07D-15 — Wyniki kwalifikacji

**PASS:** Odrębne fakty i konteksty, bez globalnego wyniku lub nieuprawnionego dowodu. Potwierdzone wszystkie trzy wymagania REQ-07D-43, REQ-07D-44, REQ-07D-45 oraz oba SC-07D-29 i SC-07D-30, przypadek EDGE-07D-15.  
**FAIL:** choć jeden z wymaganych faktów lub rezultatów nie jest spełniony, występuje naruszenie prywatności, autoryzacji lub integralności, albo nieprawidłowy skutek opisany w EDGE.  
**BLOCKED / NOT VERIFIED:** brak wymaganego źródła, dowodu, podstawy lub warunków walidacji; nie zaliczać jako PASS. **Wynik obecnie:** NOT RUN.

### AC-07D-16 — Dostęp do prywatnego PROGRESS

**PASS:** Równorzędny prywatny dostęp dla właściciela, brak publikacji i rankingu. Potwierdzone wszystkie trzy wymagania REQ-07D-46, REQ-07D-47, REQ-07D-48 oraz oba SC-07D-31 i SC-07D-32, przypadek EDGE-07D-16.  
**FAIL:** choć jeden z wymaganych faktów lub rezultatów nie jest spełniony, występuje naruszenie prywatności, autoryzacji lub integralności, albo nieprawidłowy skutek opisany w EDGE.  
**BLOCKED / NOT VERIFIED:** brak wymaganego źródła, dowodu, podstawy lub warunków walidacji; nie zaliczać jako PASS. **Wynik obecnie:** NOT RUN.

### AC-07D-17 — Nawigacja po organizacjach

**PASS:** Odrębne osobiste miejsce, brak automatycznego uczestnictwa i grantów. Potwierdzone wszystkie trzy wymagania REQ-07D-49, REQ-07D-50, REQ-07D-51 oraz oba SC-07D-33 i SC-07D-34, przypadek EDGE-07D-17.  
**FAIL:** choć jeden z wymaganych faktów lub rezultatów nie jest spełniony, występuje naruszenie prywatności, autoryzacji lub integralności, albo nieprawidłowy skutek opisany w EDGE.  
**BLOCKED / NOT VERIFIED:** brak wymaganego źródła, dowodu, podstawy lub warunków walidacji; nie zaliczać jako PASS. **Wynik obecnie:** NOT RUN.

### AC-07D-18 — Programy sportowe

**PASS:** Alternatywne wejścia spójne, wersja i prawa zachowane. Potwierdzone wszystkie trzy wymagania REQ-07D-52, REQ-07D-53, REQ-07D-54 oraz oba SC-07D-35 i SC-07D-36, przypadek EDGE-07D-18.  
**FAIL:** choć jeden z wymaganych faktów lub rezultatów nie jest spełniony, występuje naruszenie prywatności, autoryzacji lub integralności, albo nieprawidłowy skutek opisany w EDGE.  
**BLOCKED / NOT VERIFIED:** brak wymaganego źródła, dowodu, podstawy lub warunków walidacji; nie zaliczać jako PASS. **Wynik obecnie:** NOT RUN.

### AC-07D-19 — Członkostwo i uczestnictwo

**PASS:** Odrębne fakty i ścieżki, brak automatycznego skutku. Potwierdzone wszystkie trzy wymagania REQ-07D-55, REQ-07D-56, REQ-07D-57 oraz oba SC-07D-37 i SC-07D-38, przypadek EDGE-07D-19.  
**FAIL:** choć jeden z wymaganych faktów lub rezultatów nie jest spełniony, występuje naruszenie prywatności, autoryzacji lub integralności, albo nieprawidłowy skutek opisany w EDGE.  
**BLOCKED / NOT VERIFIED:** brak wymaganego źródła, dowodu, podstawy lub warunków walidacji; nie zaliczać jako PASS. **Wynik obecnie:** NOT RUN.

### AC-07D-20 — Kategorie i reprezentacja

**PASS:** Rozpoznawalny okres i wersja, historia nienaruszona, brak nowego tie-breakera. Potwierdzone wszystkie trzy wymagania REQ-07D-58, REQ-07D-59, REQ-07D-60 oraz oba SC-07D-39 i SC-07D-40, przypadek EDGE-07D-20.  
**FAIL:** choć jeden z wymaganych faktów lub rezultatów nie jest spełniony, występuje naruszenie prywatności, autoryzacji lub integralności, albo nieprawidłowy skutek opisany w EDGE.  
**BLOCKED / NOT VERIFIED:** brak wymaganego źródła, dowodu, podstawy lub warunków walidacji; nie zaliczać jako PASS. **Wynik obecnie:** NOT RUN.

### AC-07D-21 — Wejście do OPERATIONS

**PASS:** Właściwe wejścia i zakresy bez dodatkowego grantu lub wymogu członkostwa dla zgłoszenia. Potwierdzone wszystkie trzy wymagania REQ-07D-61, REQ-07D-62, REQ-07D-63 oraz oba SC-07D-41 i SC-07D-42, przypadek EDGE-07D-21.  
**FAIL:** choć jeden z wymaganych faktów lub rezultatów nie jest spełniony, występuje naruszenie prywatności, autoryzacji lub integralności, albo nieprawidłowy skutek opisany w EDGE.  
**BLOCKED / NOT VERIFIED:** brak wymaganego źródła, dowodu, podstawy lub warunków walidacji; nie zaliczać jako PASS. **Wynik obecnie:** NOT RUN.

### AC-07D-22 — Zmiana organizacji

**PASS:** Izolacja przy każdej zmianie, brak przeniesienia praw, danych lub skutku. Potwierdzone wszystkie trzy wymagania REQ-07D-64, REQ-07D-65, REQ-07D-66 oraz oba SC-07D-43 i SC-07D-44, przypadek EDGE-07D-22.  
**FAIL:** choć jeden z wymaganych faktów lub rezultatów nie jest spełniony, występuje naruszenie prywatności, autoryzacji lub integralności, albo nieprawidłowy skutek opisany w EDGE.  
**BLOCKED / NOT VERIFIED:** brak wymaganego źródła, dowodu, podstawy lub warunków walidacji; nie zaliczać jako PASS. **Wynik obecnie:** NOT RUN.

### AC-07D-23 — Struktura OPERATIONS

**PASS:** Wszystkie 11 ścieżek operacyjnych odnajdywalne, kontekst jawny, bez nowych kompetencji. Potwierdzone wszystkie trzy wymagania REQ-07D-67, REQ-07D-68, REQ-07D-69 oraz oba SC-07D-45 i SC-07D-46, przypadek EDGE-07D-23.  
**FAIL:** choć jeden z wymaganych faktów lub rezultatów nie jest spełniony, występuje naruszenie prywatności, autoryzacji lub integralności, albo nieprawidłowy skutek opisany w EDGE.  
**BLOCKED / NOT VERIFIED:** brak wymaganego źródła, dowodu, podstawy lub warunków walidacji; nie zaliczać jako PASS. **Wynik obecnie:** NOT RUN.

### AC-07D-24 — Utrata kompetencji

**PASS:** Brak dostępu po utracie praw, brak eskalacji z domysłu i zachowanie niezależnych zadań. Potwierdzone wszystkie trzy wymagania REQ-07D-70, REQ-07D-71, REQ-07D-72 oraz oba SC-07D-47 i SC-07D-48, przypadek EDGE-07D-24.  
**FAIL:** choć jeden z wymaganych faktów lub rezultatów nie jest spełniony, występuje naruszenie prywatności, autoryzacji lub integralności, albo nieprawidłowy skutek opisany w EDGE.  
**BLOCKED / NOT VERIFIED:** brak wymaganego źródła, dowodu, podstawy lub warunków walidacji; nie zaliczać jako PASS. **Wynik obecnie:** NOT RUN.

### AC-07D-25 — Złożone czynności operacyjne

**PASS:** Wszystkie wymagane warunki widoczne przed decyzją, rzeczywiste skutki po niej. Potwierdzone wszystkie trzy wymagania REQ-07D-73, REQ-07D-74, REQ-07D-75 oraz oba SC-07D-49 i SC-07D-50, przypadek EDGE-07D-25.  
**FAIL:** choć jeden z wymaganych faktów lub rezultatów nie jest spełniony, występuje naruszenie prywatności, autoryzacji lub integralności, albo nieprawidłowy skutek opisany w EDGE.  
**BLOCKED / NOT VERIFIED:** brak wymaganego źródła, dowodu, podstawy lub warunków walidacji; nie zaliczać jako PASS. **Wynik obecnie:** NOT RUN.

### AC-07D-26 — Pomoc i prawa osoby

**PASS:** Niezależna droga, właściwe prawa i routing, brak nowych procedur. Potwierdzone wszystkie trzy wymagania REQ-07D-76, REQ-07D-77, REQ-07D-78 oraz oba SC-07D-51 i SC-07D-52, przypadek EDGE-07D-26.  
**FAIL:** choć jeden z wymaganych faktów lub rezultatów nie jest spełniony, występuje naruszenie prywatności, autoryzacji lub integralności, albo nieprawidłowy skutek opisany w EDGE.  
**BLOCKED / NOT VERIFIED:** brak wymaganego źródła, dowodu, podstawy lub warunków walidacji; nie zaliczać jako PASS. **Wynik obecnie:** NOT RUN.

### AC-07D-27 — Komunikaty

**PASS:** Spójne dostępne komunikaty, brak rozpraszania i obejścia praw; nie dodaje kanału. Potwierdzone wszystkie trzy wymagania REQ-07D-79, REQ-07D-80, REQ-07D-81 oraz oba SC-07D-53 i SC-07D-54, przypadek EDGE-07D-27.  
**FAIL:** choć jeden z wymaganych faktów lub rezultatów nie jest spełniony, występuje naruszenie prywatności, autoryzacji lub integralności, albo nieprawidłowy skutek opisany w EDGE.  
**BLOCKED / NOT VERIFIED:** brak wymaganego źródła, dowodu, podstawy lub warunków walidacji; nie zaliczać jako PASS. **Wynik obecnie:** NOT RUN.

### AC-07D-28 — Odnośniki do szczegółów

**PASS:** Bezpośrednie wejścia nie obchodzą praw, bezpieczne zachowanie przy nieważności. Potwierdzone wszystkie trzy wymagania REQ-07D-82, REQ-07D-83, REQ-07D-84 oraz oba SC-07D-55 i SC-07D-56, przypadek EDGE-07D-28.  
**FAIL:** choć jeden z wymaganych faktów lub rezultatów nie jest spełniony, występuje naruszenie prywatności, autoryzacji lub integralności, albo nieprawidłowy skutek opisany w EDGE.  
**BLOCKED / NOT VERIFIED:** brak wymaganego źródła, dowodu, podstawy lub warunków walidacji; nie zaliczać jako PASS. **Wynik obecnie:** NOT RUN.

### AC-07D-29 — Informacje niedostępne

**PASS:** Znaczenia stanów rozróżnione bez wycieku; brak uprawnienia nie jest obejściem. Potwierdzone wszystkie trzy wymagania REQ-07D-85, REQ-07D-86, REQ-07D-87 oraz oba SC-07D-57 i SC-07D-58, przypadek EDGE-07D-29.  
**FAIL:** choć jeden z wymaganych faktów lub rezultatów nie jest spełniony, występuje naruszenie prywatności, autoryzacji lub integralności, albo nieprawidłowy skutek opisany w EDGE.  
**BLOCKED / NOT VERIFIED:** brak wymaganego źródła, dowodu, podstawy lub warunków walidacji; nie zaliczać jako PASS. **Wynik obecnie:** NOT RUN.

### AC-07D-30 — Spójność między urządzeniami

**PASS:** Wspólna semantyka, urządzenie nie nadaje kompetencji, dostępność osobistych zadań zachowana. Potwierdzone wszystkie trzy wymagania REQ-07D-88, REQ-07D-89, REQ-07D-90 oraz oba SC-07D-59 i SC-07D-60, przypadek EDGE-07D-30.  
**FAIL:** choć jeden z wymaganych faktów lub rezultatów nie jest spełniony, występuje naruszenie prywatności, autoryzacji lub integralności, albo nieprawidłowy skutek opisany w EDGE.  
**BLOCKED / NOT VERIFIED:** brak wymaganego źródła, dowodu, podstawy lub warunków walidacji; nie zaliczać jako PASS. **Wynik obecnie:** NOT RUN.

## 9. Dwadzieścia przebiegów zintegrowanych (bez nowych ID, NOT RUN)

**1. Samodzielny pierwszy start** — FLOW-07B-01, FLOW-07B-02, FLOW-07B-04, FLOW-07B-05, FLOW-07B-09, FLOW-07B-13. Konto bez klubu i CONNECT → przygotowanie → zapis → własna historia; bez wymuszenia profilu; potwierdzić fakty zachowania i przetworzenia. **Powiązane miejsca:** NAV-07D-01, NAV-07D-02, NAV-07D-03, NAV-07D-04, NAV-07D-06, NAV-07D-07, NAV-07D-09, NAV-07D-10, NAV-07D-20, NAV-07D-21. **Wynik:** NOT RUN.

**2. Indoor bez HR** — FLOW-07B-04, FLOW-07B-07, FLOW-07B-08, FLOW-07B-09, FLOW-07B-24. Własny zapis indoor, brak HR → problem → podsumowanie; L0 odrębne od oficjalnego L1/L2, brak oskarżenia. **Powiązane miejsca:** NAV-07D-01, NAV-07D-03, NAV-07D-04, NAV-07D-05, NAV-07D-06, NAV-07D-07, NAV-07D-09, NAV-07D-10, NAV-07D-15. **Wynik:** NOT RUN.

**3. Wznowienie rejestracji** — FLOW-07B-05, FLOW-07B-06, FLOW-07B-08, FLOW-07B-10. Powrót po przerwaniu interfejsu do tej samej Activity; brak podwójnego startu; nieznany stan oznaczony. **Powiązane miejsca:** NAV-07D-03, NAV-07D-04, NAV-07D-05, NAV-07D-06, NAV-07D-08, NAV-07D-09, NAV-07D-10. **Wynik:** NOT RUN.

**4. Offline i import duplikatu** — FLOW-07B-09, FLOW-07B-10, FLOW-07B-11, FLOW-07B-13. Zakończenie offline → późniejszy import tego samego zapisu; jedna historia, niezależne stany i kwalifikacje. **Powiązane miejsca:** NAV-07D-04, NAV-07D-06, NAV-07D-07, NAV-07D-08, NAV-07D-09, NAV-07D-10. **Wynik:** NOT RUN.

**5. Ręczny wpis i eksploracja** — FLOW-07B-12, FLOW-07B-22, FLOW-07B-24. Wpis ręczny do historii/PROGRESS L0; brak fizycznego zaliczenia EXPLORE. **Powiązane miejsca:** NAV-07D-07, NAV-07D-08, NAV-07D-09, NAV-07D-14, NAV-07D-15. **Wynik:** NOT RUN.

**6. Odłączenie dostawcy** — FLOW-07B-15, FLOW-07B-13, FLOW-07B-25, FLOW-07B-27. Warunkowy CONNECT odłączony; ocena praw do wcześniejszych danych, CORE i prawa osoby pozostają dostępne. **Powiązane miejsca:** NAV-07D-07, NAV-07D-09, NAV-07D-20, NAV-07D-21, NAV-07D-22, NAV-07D-23, NAV-07D-25. **Wynik:** NOT RUN.

**7. Jedna jazda, cztery filary** — FLOW-07B-13, FLOW-07B-19, FLOW-07B-20, FLOW-07B-22, FLOW-07B-24. Jedna kanoniczna Activity → różne kwalifikacje i wyniki; brak globalnego wyniku, prywatny PROGRESS. **Powiązane miejsca:** NAV-07D-07, NAV-07D-09, NAV-07D-11, NAV-07D-12, NAV-07D-13, NAV-07D-14, NAV-07D-15, NAV-07D-18, NAV-07D-19. **Wynik:** NOT RUN.

**8. Własna korekta i oficjalny wynik** — FLOW-07B-14, FLOW-07B-19, FLOW-07B-29, FLOW-07C-38. Dopuszczona korekta danych nie nadpisuje finalizacji; właściwa sprawa/rewizja i aktualne prawa. **Powiązane miejsca:** NAV-07D-07, NAV-07D-09, NAV-07D-10, NAV-07D-11, NAV-07D-12, NAV-07D-18, NAV-07D-19, NAV-07D-25, NAV-07D-35, NAV-07D-36, NAV-07D-37. **Wynik:** NOT RUN.

**9. Członkostwo i udział** — FLOW-07B-16, FLOW-07B-17, FLOW-07B-18, FLOW-07C-32. Dołączenie do klubu nie tworzy udziału; kategoria i okres według wersji; odejście nie usuwa historii. **Powiązane miejsca:** NAV-07D-16, NAV-07D-17, NAV-07D-18, NAV-07D-19, NAV-07D-26, NAV-07D-27, NAV-07D-29. **Wynik:** NOT RUN.

**10. Historyczny transfer** — FLOW-07B-18, FLOW-07B-19, FLOW-07C-32, FLOW-07C-37. Zmiana reprezentacji, historyczny wynik i właściwy cykl; konflikt chronologii nie jest rozstrzygany przez IA. **Powiązane miejsca:** NAV-07D-11, NAV-07D-12, NAV-07D-18, NAV-07D-19, NAV-07D-26, NAV-07D-27, NAV-07D-29, NAV-07D-33, NAV-07D-35. **Wynik:** NOT RUN.

**11. Prywatny PROGRESS a operator** — FLOW-07B-23, FLOW-07B-24, FLOW-07B-25, FLOW-07C-35. Właściciel widzi cel; operator widzi jedynie dopuszczone informacje programu, brak prywatnego celu i wycieku liczności. **Powiązane miejsca:** NAV-07D-07, NAV-07D-09, NAV-07D-11, NAV-07D-15, NAV-07D-20, NAV-07D-21, NAV-07D-26, NAV-07D-30, NAV-07D-33. **Wynik:** NOT RUN.

**12. Komunikat podczas jazdy** — FLOW-07B-05, FLOW-07B-08, FLOW-07B-28, FLOW-07C-34. Powiadomienie organizacyjne odroczone, istotna informacja zapisu zgodnie z 06C; po zakończeniu rewalidacja odnośnika. **Powiązane miejsca:** NAV-07D-03, NAV-07D-04, NAV-07D-05, NAV-07D-06, NAV-07D-20, NAV-07D-24, NAV-07D-30, NAV-07D-31, NAV-07D-32. **Wynik:** NOT RUN.

**13. Prawa osoby bez członkostwa** — FLOW-07B-16, FLOW-07B-26, FLOW-07B-27, FLOW-07B-29, FLOW-07C-39. Odejście lub brak aktywnego konta → właściwa zweryfikowana procedura; brak zależności od klubu, bez obietnicy eksportu. **Powiązane miejsca:** NAV-07D-16, NAV-07D-17, NAV-07D-18, NAV-07D-20, NAV-07D-21, NAV-07D-23, NAV-07D-25, NAV-07D-26, NAV-07D-34, NAV-07D-37. **Wynik:** NOT RUN.

**14. Aktywacja organizacji** — FLOW-07B-01, FLOW-07C-30, FLOW-07C-31. Zgłoszenie osobiste → ręczna decyzja właściwej kompetencji → stan aktywacji; brak samozatwierdzenia. **Powiązane miejsca:** NAV-07D-01, NAV-07D-02, NAV-07D-16, NAV-07D-26, NAV-07D-27, NAV-07D-28. **Wynik:** NOT RUN.

**15. Dwie organizacje i utrata praw** — FLOW-07C-31, FLOW-07C-32, FLOW-07C-33, FLOW-07C-35. Zmiana A → B, brak przeniesienia danych; utrata B przed skutkiem blokuje tylko dotkniętą czynność. **Powiązane miejsca:** NAV-07D-26, NAV-07D-27, NAV-07D-28, NAV-07D-29, NAV-07D-30, NAV-07D-31, NAV-07D-33. **Wynik:** NOT RUN.

**16. Współorganizacja i publikacja** — FLOW-07C-31, FLOW-07C-33, FLOW-07C-34, FLOW-07C-35. Właściwy zakres i TPL/PAR, wersja i podstawa; konflikt blokuje publikację, nie tworzy nowych reguł. **Powiązane miejsca:** NAV-07D-26, NAV-07D-27, NAV-07D-28, NAV-07D-30, NAV-07D-31, NAV-07D-32, NAV-07D-33. **Wynik:** NOT RUN.

**17. Dowód i konflikt interesów** — FLOW-07C-36, FLOW-07C-39, FLOW-07B-29. Minimalny materiał w zakresie kompetencji, przekazanie przy konflikcie, sportowiec ma właściwą drogę odwołania. **Powiązane miejsca:** NAV-07D-25, NAV-07D-26, NAV-07D-34, NAV-07D-37. **Wynik:** NOT RUN.

**18. Finalizacja i częściowa naprawa** — FLOW-07C-37, FLOW-07C-38, FLOW-07C-35. Właściwe warunki i rewizja, częściowy rezultat jawny, ponowienie bez duplikacji; niezależne cykle i świadczenie. **Powiązane miejsca:** NAV-07D-26, NAV-07D-30, NAV-07D-33, NAV-07D-35, NAV-07D-36, NAV-07D-37. **Wynik:** NOT RUN.

**19. Incydent po usunięciu konta** — FLOW-07B-27, FLOW-07C-39, FLOW-07C-40. Przywrócenie tylko w dopuszczonym zakresie, bez odzyskania utraconych praw lub niedozwolonych danych. **Powiązane miejsca:** NAV-07D-20, NAV-07D-23, NAV-07D-25, NAV-07D-26, NAV-07D-34, NAV-07D-37, NAV-07D-38, NAV-07D-39. **Wynik:** NOT RUN.

**20. Nieważny odnośnik i urządzenie** — FLOW-07B-28, FLOW-07C-35, FLOW-07C-36, FLOW-07C-40. Link po zmianie praw albo na urządzeniu bez dopuszczonej złożonej czynności; brak wycieku, bezpieczna droga, brak obejścia. **Powiązane miejsca:** NAV-07D-20, NAV-07D-24, NAV-07D-26, NAV-07D-30, NAV-07D-33, NAV-07D-34, NAV-07D-37, NAV-07D-38, NAV-07D-39. **Wynik:** NOT RUN.

## 10. Macierze pokrycia (12, PROPOSED)

D = bezpośredni wpływ na IA; I = styk z istniejącą procedurą lub skutkiem poza samą nawigacją; O = poza bezpośrednim zakresem 07D, nadal obowiązuje. To nowe mapowania, nie nadpisanie D/I/O 07B/C, nie pełne AUTH i nie wykonana regresja. Wiersze grupujące wcześniejszą decyzję i trzy jej REQ są mapowaniem na poziomie rodziny: każde ID jest jawnie rozliczone jako zachowane, lecz nie twierdzimy, że każde wcześniejsze REQ ma indywidualnie udowodnione pokrycie semantyczne.

### MX-07D-01 — IA → NAV → REQ

| IA | NAV | REQ |
| --- | --- | --- |
| IA-07D-01 | NAV-07D-01, NAV-07D-02, NAV-07D-03, NAV-07D-16, NAV-07D-17, NAV-07D-26, NAV-07D-27, NAV-07D-34, NAV-07D-37 | REQ-07D-01, REQ-07D-02, REQ-07D-03 |
| IA-07D-02 | NAV-07D-07, NAV-07D-09, NAV-07D-11, NAV-07D-18, NAV-07D-19, NAV-07D-26, NAV-07D-30, NAV-07D-31, NAV-07D-33, NAV-07D-35 | REQ-07D-04, REQ-07D-05, REQ-07D-06 |
| IA-07D-03 | NAV-07D-01, NAV-07D-02, NAV-07D-03, NAV-07D-11, NAV-07D-15, NAV-07D-18 | REQ-07D-07, REQ-07D-08, REQ-07D-09 |
| IA-07D-04 | NAV-07D-01, NAV-07D-02, NAV-07D-07, NAV-07D-09, NAV-07D-16, NAV-07D-17, NAV-07D-20, NAV-07D-21, NAV-07D-24, NAV-07D-25 | REQ-07D-10, REQ-07D-11, REQ-07D-12 |
| IA-07D-05 | NAV-07D-04, NAV-07D-06, NAV-07D-07, NAV-07D-09, NAV-07D-10, NAV-07D-18, NAV-07D-19, NAV-07D-26, NAV-07D-27, NAV-07D-28, NAV-07D-34, NAV-07D-35, NAV-07D-36, NAV-07D-37 | REQ-07D-13, REQ-07D-14, REQ-07D-15 |
| IA-07D-06 | NAV-07D-01, NAV-07D-03, NAV-07D-04, NAV-07D-05 | REQ-07D-16, REQ-07D-17, REQ-07D-18 |
| IA-07D-07 | NAV-07D-03, NAV-07D-04, NAV-07D-05, NAV-07D-06, NAV-07D-20, NAV-07D-24 | REQ-07D-19, REQ-07D-20, REQ-07D-21 |
| IA-07D-08 | NAV-07D-04, NAV-07D-05, NAV-07D-06, NAV-07D-08, NAV-07D-09, NAV-07D-10, NAV-07D-20, NAV-07D-24 | REQ-07D-22, REQ-07D-23, REQ-07D-24 |
| IA-07D-09 | NAV-07D-04, NAV-07D-06, NAV-07D-07, NAV-07D-08, NAV-07D-09, NAV-07D-10, NAV-07D-11, NAV-07D-12, NAV-07D-15, NAV-07D-18, NAV-07D-19 | REQ-07D-25, REQ-07D-26, REQ-07D-27 |
| IA-07D-10 | NAV-07D-03, NAV-07D-04, NAV-07D-05, NAV-07D-06, NAV-07D-08, NAV-07D-09, NAV-07D-10 | REQ-07D-28, REQ-07D-29, REQ-07D-30 |
| IA-07D-11 | NAV-07D-07, NAV-07D-09, NAV-07D-11, NAV-07D-12, NAV-07D-13, NAV-07D-14, NAV-07D-15, NAV-07D-18, NAV-07D-19 | REQ-07D-31, REQ-07D-32, REQ-07D-33 |
| IA-07D-12 | NAV-07D-01, NAV-07D-02, NAV-07D-11, NAV-07D-12, NAV-07D-13, NAV-07D-14, NAV-07D-15, NAV-07D-18, NAV-07D-19 | REQ-07D-34, REQ-07D-35, REQ-07D-36 |
| IA-07D-13 | NAV-07D-04, NAV-07D-06, NAV-07D-07, NAV-07D-09, NAV-07D-10, NAV-07D-11, NAV-07D-12, NAV-07D-13, NAV-07D-14, NAV-07D-15, NAV-07D-18, NAV-07D-19 | REQ-07D-37, REQ-07D-38, REQ-07D-39 |
| IA-07D-14 | NAV-07D-06, NAV-07D-07, NAV-07D-08, NAV-07D-09, NAV-07D-10, NAV-07D-20, NAV-07D-22 | REQ-07D-40, REQ-07D-41, REQ-07D-42 |
| IA-07D-15 | NAV-07D-07, NAV-07D-09, NAV-07D-10, NAV-07D-11, NAV-07D-12, NAV-07D-13, NAV-07D-14, NAV-07D-15, NAV-07D-18, NAV-07D-19, NAV-07D-26, NAV-07D-34, NAV-07D-37 | REQ-07D-43, REQ-07D-44, REQ-07D-45 |
| IA-07D-16 | NAV-07D-07, NAV-07D-09, NAV-07D-11, NAV-07D-15, NAV-07D-20, NAV-07D-21, NAV-07D-26, NAV-07D-30, NAV-07D-33 | REQ-07D-46, REQ-07D-47, REQ-07D-48 |
| IA-07D-17 | NAV-07D-16, NAV-07D-17, NAV-07D-18, NAV-07D-19, NAV-07D-26, NAV-07D-27 | REQ-07D-49, REQ-07D-50, REQ-07D-51 |
| IA-07D-18 | NAV-07D-11, NAV-07D-12, NAV-07D-13, NAV-07D-14, NAV-07D-18, NAV-07D-19, NAV-07D-26, NAV-07D-30, NAV-07D-31, NAV-07D-33 | REQ-07D-52, REQ-07D-53, REQ-07D-54 |
| IA-07D-19 | NAV-07D-16, NAV-07D-17, NAV-07D-18, NAV-07D-19, NAV-07D-26, NAV-07D-27, NAV-07D-29 | REQ-07D-55, REQ-07D-56, REQ-07D-57 |
| IA-07D-20 | NAV-07D-11, NAV-07D-12, NAV-07D-18, NAV-07D-19, NAV-07D-26, NAV-07D-27, NAV-07D-29, NAV-07D-30, NAV-07D-33, NAV-07D-35 | REQ-07D-58, REQ-07D-59, REQ-07D-60 |
| IA-07D-21 | NAV-07D-16, NAV-07D-26, NAV-07D-27, NAV-07D-28, NAV-07D-30, NAV-07D-31, NAV-07D-34, NAV-07D-37, NAV-07D-38, NAV-07D-39 | REQ-07D-61, REQ-07D-62, REQ-07D-63 |
| IA-07D-22 | NAV-07D-26, NAV-07D-27, NAV-07D-28, NAV-07D-29, NAV-07D-30, NAV-07D-31, NAV-07D-33, NAV-07D-35, NAV-07D-36, NAV-07D-37 | REQ-07D-64, REQ-07D-65, REQ-07D-66 |
| IA-07D-23 | NAV-07D-16, NAV-07D-26, NAV-07D-27, NAV-07D-28, NAV-07D-29, NAV-07D-30, NAV-07D-31, NAV-07D-32, NAV-07D-33, NAV-07D-34, NAV-07D-35, NAV-07D-36, NAV-07D-37, NAV-07D-38, NAV-07D-39 | REQ-07D-67, REQ-07D-68, REQ-07D-69 |
| IA-07D-24 | NAV-07D-26, NAV-07D-27, NAV-07D-28, NAV-07D-30, NAV-07D-33, NAV-07D-34, NAV-07D-35, NAV-07D-36, NAV-07D-37, NAV-07D-38, NAV-07D-39 | REQ-07D-70, REQ-07D-71, REQ-07D-72 |
| IA-07D-25 | NAV-07D-26, NAV-07D-30, NAV-07D-31, NAV-07D-32, NAV-07D-33, NAV-07D-34, NAV-07D-35, NAV-07D-36, NAV-07D-37, NAV-07D-38, NAV-07D-39 | REQ-07D-73, REQ-07D-74, REQ-07D-75 |
| IA-07D-26 | NAV-07D-09, NAV-07D-16, NAV-07D-17, NAV-07D-18, NAV-07D-20, NAV-07D-21, NAV-07D-23, NAV-07D-25, NAV-07D-26, NAV-07D-34, NAV-07D-37, NAV-07D-38, NAV-07D-39 | REQ-07D-76, REQ-07D-77, REQ-07D-78 |
| IA-07D-27 | NAV-07D-04, NAV-07D-05, NAV-07D-06, NAV-07D-07, NAV-07D-09, NAV-07D-10, NAV-07D-11, NAV-07D-12, NAV-07D-13, NAV-07D-18, NAV-07D-19, NAV-07D-20, NAV-07D-22, NAV-07D-24, NAV-07D-26, NAV-07D-30, NAV-07D-31, NAV-07D-32, NAV-07D-34, NAV-07D-37 | REQ-07D-79, REQ-07D-80, REQ-07D-81 |
| IA-07D-28 | NAV-07D-07, NAV-07D-09, NAV-07D-11, NAV-07D-12, NAV-07D-14, NAV-07D-18, NAV-07D-19, NAV-07D-20, NAV-07D-24, NAV-07D-26, NAV-07D-30, NAV-07D-33, NAV-07D-34, NAV-07D-37 | REQ-07D-82, REQ-07D-83, REQ-07D-84 |
| IA-07D-29 | NAV-07D-04, NAV-07D-05, NAV-07D-07, NAV-07D-09, NAV-07D-20, NAV-07D-21, NAV-07D-22, NAV-07D-26, NAV-07D-30, NAV-07D-33, NAV-07D-34, NAV-07D-37 | REQ-07D-85, REQ-07D-86, REQ-07D-87 |
| IA-07D-30 | NAV-07D-01, NAV-07D-03, NAV-07D-04, NAV-07D-05, NAV-07D-07, NAV-07D-09, NAV-07D-20, NAV-07D-23, NAV-07D-25, NAV-07D-26, NAV-07D-30, NAV-07D-31, NAV-07D-33, NAV-07D-35, NAV-07D-38, NAV-07D-39 | REQ-07D-88, REQ-07D-89, REQ-07D-90 |

### MX-07D-02 — 17 PER → TASK/FLOW/NAV

Przykładowe dojścia reprezentatywne dla zatwierdzonych person; pełne wcześniejsze mapowania PER–TASK z 07A zachowane, nie redukowane do tej projekcji. Persona nie nadaje kompetencji. PER-17 tylko dopuszczona informacja i agregaty, nie pełne NAV operacyjne.

| PER | Nazwa | TASK | FLOW | NAV (projekcja) |
| --- | --- | --- | --- | --- |
| PER-07A-01 | Nowy użytkownik | TASK-07A-01, TASK-07A-02, TASK-07A-03, TASK-07A-26, TASK-07A-27, TASK-07A-28, TASK-07A-29 | FLOW-07B-01, FLOW-07B-02, FLOW-07B-03, FLOW-07B-26, FLOW-07B-27, FLOW-07B-28, FLOW-07B-29 | NAV-07D-01, NAV-07D-02, NAV-07D-11, NAV-07D-18, NAV-07D-20, NAV-07D-21, NAV-07D-23, NAV-07D-24, NAV-07D-25 |
| PER-07A-02 | Niezależny kolarz | TASK-07A-04, TASK-07A-05, TASK-07A-06, TASK-07A-07, TASK-07A-08, TASK-07A-09, TASK-07A-10, TASK-07A-11, TASK-07A-12, TASK-07A-13, TASK-07A-14, TASK-07A-23, TASK-07A-24, TASK-07A-25, TASK-07A-27, TASK-07A-29 | FLOW-07B-04, FLOW-07B-05, FLOW-07B-06, FLOW-07B-07, FLOW-07B-08, FLOW-07B-09, FLOW-07B-10, FLOW-07B-11, FLOW-07B-12, FLOW-07B-13, FLOW-07B-14, FLOW-07B-23, FLOW-07B-24, FLOW-07B-25, FLOW-07B-27, FLOW-07B-29 | NAV-07D-01, NAV-07D-03, NAV-07D-04, NAV-07D-05, NAV-07D-06, NAV-07D-07, NAV-07D-08, NAV-07D-09, NAV-07D-10, NAV-07D-11, NAV-07D-15, NAV-07D-20, NAV-07D-21, NAV-07D-23, NAV-07D-25 |
| PER-07A-03 | Zawodnik | TASK-07A-03, TASK-07A-04, TASK-07A-17, TASK-07A-18, TASK-07A-19, TASK-07A-29 | FLOW-07B-03, FLOW-07B-04, FLOW-07B-17, FLOW-07B-18, FLOW-07B-19, FLOW-07B-29 | NAV-07D-01, NAV-07D-03, NAV-07D-11, NAV-07D-12, NAV-07D-18, NAV-07D-19, NAV-07D-25 |
| PER-07A-04 | Uczestnik społeczności | TASK-07A-03, TASK-07A-16, TASK-07A-17, TASK-07A-20, TASK-07A-28, TASK-07A-29 | FLOW-07B-03, FLOW-07B-16, FLOW-07B-17, FLOW-07B-20, FLOW-07B-28, FLOW-07B-29 | NAV-07D-11, NAV-07D-13, NAV-07D-16, NAV-07D-17, NAV-07D-18, NAV-07D-19, NAV-07D-20, NAV-07D-24, NAV-07D-25 |
| PER-07A-05 | Eksplorator | TASK-07A-04, TASK-07A-06, TASK-07A-21, TASK-07A-22, TASK-07A-25, TASK-07A-29 | FLOW-07B-04, FLOW-07B-06, FLOW-07B-21, FLOW-07B-22, FLOW-07B-25, FLOW-07B-29 | NAV-07D-01, NAV-07D-03, NAV-07D-04, NAV-07D-05, NAV-07D-09, NAV-07D-11, NAV-07D-14, NAV-07D-18, NAV-07D-20, NAV-07D-21, NAV-07D-25 |
| PER-07A-06 | Sportowiec nastawiony na rozwój | TASK-07A-13, TASK-07A-14, TASK-07A-23, TASK-07A-24, TASK-07A-25 | FLOW-07B-13, FLOW-07B-14, FLOW-07B-23, FLOW-07B-24, FLOW-07B-25 | NAV-07D-07, NAV-07D-09, NAV-07D-10, NAV-07D-11, NAV-07D-15, NAV-07D-20, NAV-07D-21 |
| PER-07A-07 | Kolarz indoor | TASK-07A-04, TASK-07A-05, TASK-07A-07, TASK-07A-08, TASK-07A-09, TASK-07A-10, TASK-07A-11, TASK-07A-12, TASK-07A-13, TASK-07A-24 | FLOW-07B-04, FLOW-07B-05, FLOW-07B-07, FLOW-07B-08, FLOW-07B-09, FLOW-07B-10, FLOW-07B-11, FLOW-07B-12, FLOW-07B-13, FLOW-07B-24 | NAV-07D-01, NAV-07D-03, NAV-07D-04, NAV-07D-05, NAV-07D-06, NAV-07D-07, NAV-07D-08, NAV-07D-09, NAV-07D-10, NAV-07D-15 |
| PER-07A-08 | Użytkownik wielu źródeł danych | TASK-07A-10, TASK-07A-11, TASK-07A-12, TASK-07A-13, TASK-07A-14, TASK-07A-15, TASK-07A-24 | FLOW-07B-10, FLOW-07B-11, FLOW-07B-12, FLOW-07B-13, FLOW-07B-14, FLOW-07B-15, FLOW-07B-24 | NAV-07D-06, NAV-07D-07, NAV-07D-08, NAV-07D-09, NAV-07D-10, NAV-07D-15, NAV-07D-20, NAV-07D-22 |
| PER-07A-09 | Reprezentant organizacji | TASK-07A-16, TASK-07A-17, TASK-07A-18, TASK-07A-19, TASK-07A-20 | FLOW-07B-16, FLOW-07B-17, FLOW-07B-18, FLOW-07B-19, FLOW-07B-20 | NAV-07D-11, NAV-07D-12, NAV-07D-13, NAV-07D-16, NAV-07D-17, NAV-07D-18, NAV-07D-19 |
| PER-07A-10 | Użytkownik skoncentrowany na prywatności | TASK-07A-02, TASK-07A-13, TASK-07A-15, TASK-07A-25, TASK-07A-26, TASK-07A-27, TASK-07A-28, TASK-07A-29 | FLOW-07B-02, FLOW-07B-13, FLOW-07B-15, FLOW-07B-25, FLOW-07B-26, FLOW-07B-27, FLOW-07B-28, FLOW-07B-29 | NAV-07D-07, NAV-07D-09, NAV-07D-18, NAV-07D-20, NAV-07D-21, NAV-07D-22, NAV-07D-23, NAV-07D-24, NAV-07D-25 |
| PER-07A-11 | Zarządzający organizacją | TASK-07A-30, TASK-07A-31, TASK-07A-32, TASK-07A-35, TASK-07A-40 | FLOW-07C-30, FLOW-07C-31, FLOW-07C-32, FLOW-07C-35, FLOW-07C-40 | NAV-07D-16, NAV-07D-26, NAV-07D-27, NAV-07D-28, NAV-07D-29, NAV-07D-30, NAV-07D-33, NAV-07D-38, NAV-07D-39 |
| PER-07A-12 | Organizator programu | TASK-07A-31, TASK-07A-32, TASK-07A-33, TASK-07A-34, TASK-07A-35, TASK-07A-37, TASK-07A-40 | FLOW-07C-31, FLOW-07C-32, FLOW-07C-33, FLOW-07C-34, FLOW-07C-35, FLOW-07C-37, FLOW-07C-40 | NAV-07D-26, NAV-07D-27, NAV-07D-28, NAV-07D-29, NAV-07D-30, NAV-07D-31, NAV-07D-32, NAV-07D-33, NAV-07D-35, NAV-07D-38, NAV-07D-39 |
| PER-07A-13 | Współorganizator | TASK-07A-31, TASK-07A-32, TASK-07A-33, TASK-07A-34, TASK-07A-35 | FLOW-07C-31, FLOW-07C-32, FLOW-07C-33, FLOW-07C-34, FLOW-07C-35 | NAV-07D-26, NAV-07D-27, NAV-07D-28, NAV-07D-29, NAV-07D-30, NAV-07D-31, NAV-07D-32, NAV-07D-33 |
| PER-07A-14 | Osoba odpowiedzialna za rozliczenia | TASK-07A-36, TASK-07A-37, TASK-07A-38, TASK-07A-39, TASK-07A-40 | FLOW-07C-36, FLOW-07C-37, FLOW-07C-38, FLOW-07C-39, FLOW-07C-40 | NAV-07D-26, NAV-07D-33, NAV-07D-34, NAV-07D-35, NAV-07D-36, NAV-07D-37, NAV-07D-38, NAV-07D-39 |
| PER-07A-15 | Osoba obsługująca zgłoszenia | TASK-07A-36, TASK-07A-38, TASK-07A-39, TASK-07A-40 | FLOW-07C-36, FLOW-07C-38, FLOW-07C-39, FLOW-07C-40 | NAV-07D-26, NAV-07D-34, NAV-07D-35, NAV-07D-36, NAV-07D-37, NAV-07D-38, NAV-07D-39 |
| PER-07A-16 | Administrator platformy | TASK-07A-30, TASK-07A-31, TASK-07A-36, TASK-07A-38, TASK-07A-39, TASK-07A-40 | FLOW-07C-30, FLOW-07C-31, FLOW-07C-36, FLOW-07C-38, FLOW-07C-39, FLOW-07C-40 | NAV-07D-16, NAV-07D-26, NAV-07D-27, NAV-07D-28, NAV-07D-34, NAV-07D-35, NAV-07D-36, NAV-07D-37, NAV-07D-38, NAV-07D-39 |
| PER-07A-17 | Przedstawiciel partnera lub instytucji | TASK-07A-03, TASK-07A-35 | FLOW-07B-03, FLOW-07C-35 | NAV-07D-18; NAV-07D-33 wyłącznie w zakresie istniejących praw; bez grantu |

### MX-07D-03 — 12 CTX / 9 IF → NAV

| CTX | Grupa | NAV |
| --- | --- | --- |
| CTX-07A-01 | RIDE | NAV-07D-03 |
| CTX-07A-02 | RIDE | NAV-07D-04, NAV-07D-05 |
| CTX-07A-03 | RIDE | NAV-07D-04, NAV-07D-05 |
| CTX-07A-04 | RIDE | NAV-07D-05, NAV-07D-06 |
| CTX-07A-05 | PERSONAL | NAV-07D-01, NAV-07D-02, NAV-07D-20 |
| CTX-07A-06 | PERSONAL | NAV-07D-07, NAV-07D-08, NAV-07D-09, NAV-07D-10, NAV-07D-22 |
| CTX-07A-07 | PERSONAL | NAV-07D-11, NAV-07D-12, NAV-07D-13, NAV-07D-14, NAV-07D-16, NAV-07D-17, NAV-07D-18, NAV-07D-19, NAV-07D-27 |
| CTX-07A-08 | PERSONAL | NAV-07D-11, NAV-07D-14, NAV-07D-15 |
| CTX-07A-09 | PERSONAL | NAV-07D-20, NAV-07D-21, NAV-07D-22, NAV-07D-23, NAV-07D-24, NAV-07D-25 |
| CTX-07A-10 | OPERATIONS | NAV-07D-26, NAV-07D-27, NAV-07D-28, NAV-07D-29 |
| CTX-07A-11 | OPERATIONS | NAV-07D-26, NAV-07D-29, NAV-07D-30, NAV-07D-31, NAV-07D-32, NAV-07D-33, NAV-07D-34, NAV-07D-35, NAV-07D-36 |
| CTX-07A-12 | OPERATIONS | NAV-07D-26, NAV-07D-34, NAV-07D-36, NAV-07D-37, NAV-07D-38, NAV-07D-39 |

| IF | Nazwa | NAV |
| --- | --- | --- |
| IF-07A-01 | Mobilny interfejs aktywności | NAV-07D-03, NAV-07D-04, NAV-07D-05, NAV-07D-06 |
| IF-07A-02 | Osobisty interfejs sportowy | NAV-07D-01, NAV-07D-02, NAV-07D-07, NAV-07D-08, NAV-07D-09, NAV-07D-10, NAV-07D-11, NAV-07D-12, NAV-07D-13, NAV-07D-14, NAV-07D-15, NAV-07D-16, NAV-07D-17, NAV-07D-18, NAV-07D-19, NAV-07D-20, NAV-07D-21, NAV-07D-22, NAV-07D-23, NAV-07D-24, NAV-07D-25, NAV-07D-27 |
| IF-07A-03 | Interfejs organizacji | NAV-07D-26, NAV-07D-27, NAV-07D-28, NAV-07D-29 |
| IF-07A-04 | Interfejs organizatora | NAV-07D-26, NAV-07D-29, NAV-07D-30, NAV-07D-31, NAV-07D-32, NAV-07D-33 |
| IF-07A-05 | Interfejs rozliczeń | NAV-07D-26, NAV-07D-33, NAV-07D-34, NAV-07D-35, NAV-07D-36 |
| IF-07A-06 | Interfejs obsługi spraw | NAV-07D-23, NAV-07D-25, NAV-07D-26, NAV-07D-34, NAV-07D-36, NAV-07D-37, NAV-07D-39 |
| IF-07A-07 | Interfejs administracji | NAV-07D-26, NAV-07D-27, NAV-07D-28, NAV-07D-38, NAV-07D-39 |
| IF-07A-08 | Dopuszczone widoki publiczne | NAV-07D-02, NAV-07D-12, NAV-07D-13, NAV-07D-14, NAV-07D-18 |
| IF-07A-09 | Interfejs integracji | NAV-07D-22 |

### MX-07D-04 — 40 TASK → 40 FLOW → NAV

| TASK | FLOW | NAV (kolejność logiczna, nie wymuszone ekrany) | IA |
| --- | --- | --- | --- |
| TASK-07A-01 | FLOW-07B-01 | NAV-07D-02 → NAV-07D-01 | IA-07D-01, IA-07D-03, IA-07D-04, IA-07D-12 |
| TASK-07A-02 | FLOW-07B-02 | NAV-07D-20 → NAV-07D-21 | IA-07D-04, IA-07D-26 |
| TASK-07A-03 | FLOW-07B-03 | NAV-07D-11 → NAV-07D-18 | IA-07D-02, IA-07D-03, IA-07D-18, IA-07D-28 |
| TASK-07A-04 | FLOW-07B-04 | NAV-07D-01 → NAV-07D-03 | IA-07D-01, IA-07D-03, IA-07D-06, IA-07D-30 |
| TASK-07A-05 | FLOW-07B-05 | NAV-07D-03 → NAV-07D-04 | IA-07D-06, IA-07D-07, IA-07D-10 |
| TASK-07A-06 | FLOW-07B-06 | NAV-07D-04 → NAV-07D-05 | IA-07D-07, IA-07D-08, IA-07D-30 |
| TASK-07A-07 | FLOW-07B-07 | NAV-07D-04 → NAV-07D-05 | IA-07D-06, IA-07D-07, IA-07D-08, IA-07D-29 |
| TASK-07A-08 | FLOW-07B-08 | NAV-07D-04 → NAV-07D-05 → NAV-07D-06 | IA-07D-07, IA-07D-08, IA-07D-10, IA-07D-27 |
| TASK-07A-09 | FLOW-07B-09 | NAV-07D-04 → NAV-07D-06 → NAV-07D-10 → NAV-07D-09 | IA-07D-05, IA-07D-09, IA-07D-10, IA-07D-13, IA-07D-27 |
| TASK-07A-10 | FLOW-07B-10 | NAV-07D-06 → NAV-07D-10 → NAV-07D-08 → NAV-07D-09 | IA-07D-08, IA-07D-09, IA-07D-10, IA-07D-14 |
| TASK-07A-11 | FLOW-07B-11 | NAV-07D-07 → NAV-07D-08 → NAV-07D-10 → NAV-07D-09 | IA-07D-14 |
| TASK-07A-12 | FLOW-07B-12 | NAV-07D-07 → NAV-07D-08 → NAV-07D-09 | IA-07D-14 |
| TASK-07A-13 | FLOW-07B-13 | NAV-07D-07 → NAV-07D-09 | IA-07D-02, IA-07D-04, IA-07D-05, IA-07D-09, IA-07D-13, IA-07D-15, IA-07D-28, IA-07D-29, IA-07D-30 |
| TASK-07A-14 | FLOW-07B-14 | NAV-07D-07 → NAV-07D-09 → NAV-07D-10 | IA-07D-13, IA-07D-15 |
| TASK-07A-15 | FLOW-07B-15 | NAV-07D-20 → NAV-07D-22 → NAV-07D-07 | IA-07D-14, IA-07D-27, IA-07D-29 |
| TASK-07A-16 | FLOW-07B-16 | NAV-07D-16 → NAV-07D-17 | IA-07D-01, IA-07D-04, IA-07D-17, IA-07D-19, IA-07D-26 |
| TASK-07A-17 | FLOW-07B-17 | NAV-07D-18 → NAV-07D-19 | IA-07D-05, IA-07D-17, IA-07D-18, IA-07D-19 |
| TASK-07A-18 | FLOW-07B-18 | NAV-07D-18 → NAV-07D-19 | IA-07D-02, IA-07D-17, IA-07D-19, IA-07D-20 |
| TASK-07A-19 | FLOW-07B-19 | NAV-07D-11 → NAV-07D-12 → NAV-07D-18 → NAV-07D-19 | IA-07D-09, IA-07D-11, IA-07D-12, IA-07D-13, IA-07D-15, IA-07D-18, IA-07D-20, IA-07D-27, IA-07D-28 |
| TASK-07A-20 | FLOW-07B-20 | NAV-07D-11 → NAV-07D-13 → NAV-07D-18 → NAV-07D-19 | IA-07D-11, IA-07D-12, IA-07D-13, IA-07D-15, IA-07D-18, IA-07D-27 |
| TASK-07A-21 | FLOW-07B-21 | NAV-07D-11 → NAV-07D-14 → NAV-07D-18 | IA-07D-11, IA-07D-12, IA-07D-18 |
| TASK-07A-22 | FLOW-07B-22 | NAV-07D-14 → NAV-07D-09 | IA-07D-11, IA-07D-13, IA-07D-15, IA-07D-28 |
| TASK-07A-23 | FLOW-07B-23 | NAV-07D-11 → NAV-07D-15 | IA-07D-03, IA-07D-11, IA-07D-12, IA-07D-16 |
| TASK-07A-24 | FLOW-07B-24 | NAV-07D-15 → NAV-07D-07 → NAV-07D-09 | IA-07D-09, IA-07D-11, IA-07D-13, IA-07D-15, IA-07D-16 |
| TASK-07A-25 | FLOW-07B-25 | NAV-07D-20 → NAV-07D-21 → NAV-07D-09 | IA-07D-04, IA-07D-16, IA-07D-26, IA-07D-29 |
| TASK-07A-26 | FLOW-07B-26 | NAV-07D-20 → NAV-07D-21 → NAV-07D-18 | IA-07D-26 |
| TASK-07A-27 | FLOW-07B-27 | NAV-07D-20 → NAV-07D-23 → NAV-07D-25 | IA-07D-26, IA-07D-30 |
| TASK-07A-28 | FLOW-07B-28 | NAV-07D-24 → NAV-07D-20 | IA-07D-04, IA-07D-07, IA-07D-08, IA-07D-27, IA-07D-28 |
| TASK-07A-29 | FLOW-07B-29 | NAV-07D-25 | IA-07D-04, IA-07D-26 |
| TASK-07A-30 | FLOW-07C-30 | NAV-07D-16 → NAV-07D-27 → NAV-07D-26 | IA-07D-01, IA-07D-17, IA-07D-21, IA-07D-23 |
| TASK-07A-31 | FLOW-07C-31 | NAV-07D-26 → NAV-07D-27 → NAV-07D-28 | IA-07D-05, IA-07D-21, IA-07D-22, IA-07D-23, IA-07D-24 |
| TASK-07A-32 | FLOW-07C-32 | NAV-07D-26 → NAV-07D-27 → NAV-07D-29 | IA-07D-19, IA-07D-20, IA-07D-22, IA-07D-23 |
| TASK-07A-33 | FLOW-07C-33 | NAV-07D-26 → NAV-07D-30 → NAV-07D-31 | IA-07D-02, IA-07D-18, IA-07D-21, IA-07D-22, IA-07D-23, IA-07D-25, IA-07D-30 |
| TASK-07A-34 | FLOW-07C-34 | NAV-07D-30 → NAV-07D-31 → NAV-07D-32 | IA-07D-23, IA-07D-25, IA-07D-27 |
| TASK-07A-35 | FLOW-07C-35 | NAV-07D-26 → NAV-07D-30 → NAV-07D-33 | IA-07D-16, IA-07D-18, IA-07D-20, IA-07D-22, IA-07D-23, IA-07D-24, IA-07D-28, IA-07D-29 |
| TASK-07A-36 | FLOW-07C-36 | NAV-07D-26 → NAV-07D-34 → NAV-07D-37 | IA-07D-15, IA-07D-23, IA-07D-24, IA-07D-25, IA-07D-28, IA-07D-29 |
| TASK-07A-37 | FLOW-07C-37 | NAV-07D-26 → NAV-07D-35 → NAV-07D-33 | IA-07D-02, IA-07D-20, IA-07D-23, IA-07D-24, IA-07D-25, IA-07D-30 |
| TASK-07A-38 | FLOW-07C-38 | NAV-07D-35 → NAV-07D-36 → NAV-07D-37 | IA-07D-05, IA-07D-22, IA-07D-23, IA-07D-24, IA-07D-25 |
| TASK-07A-39 | FLOW-07C-39 | NAV-07D-26 → NAV-07D-37 → NAV-07D-34 | IA-07D-01, IA-07D-05, IA-07D-21, IA-07D-23, IA-07D-24, IA-07D-25, IA-07D-26, IA-07D-27, IA-07D-28, IA-07D-29 |
| TASK-07A-40 | FLOW-07C-40 | NAV-07D-26 → NAV-07D-38 → NAV-07D-39 | IA-07D-21, IA-07D-23, IA-07D-24, IA-07D-25, IA-07D-26, IA-07D-30 |

### MX-07D-05 — PRODUCT-07A: decyzje i wymagania → IA

| Zachowana decyzja | Temat | Zachowana rodzina REQ | Projekcja IA | Zakres |
| --- | --- | --- | --- | --- |
| UX-07A-01 | Model person | REQ-07A-01, REQ-07A-02, REQ-07A-03 | IA-07D-01, IA-07D-21, IA-07D-23 | D/I; zachowana pełna treść, mapowanie rodziny |
| UX-07A-02 | Łączenie person | REQ-07A-04, REQ-07A-05, REQ-07A-06 | IA-07D-01, IA-07D-12, IA-07D-13, IA-07D-22 | D/I; zachowana pełna treść, mapowanie rodziny |
| UX-07A-03 | Cztery filary | REQ-07A-07, REQ-07A-08, REQ-07A-09 | IA-07D-11, IA-07D-12, IA-07D-16 | D/I; zachowana pełna treść, mapowanie rodziny |
| UX-07A-04 | Niezależny sportowiec | REQ-07A-10, REQ-07A-11, REQ-07A-12 | IA-07D-03, IA-07D-04, IA-07D-06, IA-07D-16, IA-07D-17, IA-07D-26 | D/I; zachowana pełna treść, mapowanie rodziny |
| UX-07A-05 | Rozdzielenie kontekstów | REQ-07A-13, REQ-07A-14, REQ-07A-15 | IA-07D-01, IA-07D-05, IA-07D-07, IA-07D-09, IA-07D-21 | D/I; zachowana pełna treść, mapowanie rodziny |
| UX-07A-06 | Interfejs sportowy | REQ-07A-16, REQ-07A-17, REQ-07A-18 | IA-07D-04, IA-07D-06, IA-07D-07, IA-07D-30 | D/I; zachowana pełna treść, mapowanie rodziny |
| UX-07A-07 | Interfejs operacyjny | REQ-07A-19, REQ-07A-20, REQ-07A-21 | IA-07D-21, IA-07D-23, IA-07D-25, IA-07D-30 | D/I; zachowana pełna treść, mapowanie rodziny |
| UX-07A-08 | Praca w wielu organizacjach | REQ-07A-22, REQ-07A-23, REQ-07A-24 | IA-07D-17, IA-07D-19, IA-07D-20, IA-07D-21, IA-07D-22, IA-07D-24 | D/I; zachowana pełna treść, mapowanie rodziny |
| UX-07A-09 | Charakter RIDE | REQ-07A-25, REQ-07A-26, REQ-07A-27 | IA-07D-06, IA-07D-07, IA-07D-08, IA-07D-09, IA-07D-10 | D/I; zachowana pełna treść, mapowanie rodziny |
| UX-07A-10 | Hierarchia informacji | REQ-07A-28, REQ-07A-29, REQ-07A-30 | IA-07D-02, IA-07D-07, IA-07D-09, IA-07D-29 | D/I; zachowana pełna treść, mapowanie rodziny |
| UX-07A-11 | Komunikacja podczas jazdy | REQ-07A-31, REQ-07A-32, REQ-07A-33 | IA-07D-07, IA-07D-08, IA-07D-27 | D/I; zachowana pełna treść, mapowanie rodziny |
| UX-07A-12 | Indoor Assurance | REQ-07A-34, REQ-07A-35, REQ-07A-36 | IA-07D-06, IA-07D-08, IA-07D-14, IA-07D-15, IA-07D-29 | D/I; zachowana pełna treść, mapowanie rodziny |
| UX-07A-13 | Prywatność w UX | REQ-07A-37, REQ-07A-38, REQ-07A-39 | IA-07D-13, IA-07D-16, IA-07D-22, IA-07D-26, IA-07D-28, IA-07D-29 | D/I; zachowana pełna treść, mapowanie rodziny |
| UX-07A-14 | Stany aktywności i wyników | REQ-07A-40, REQ-07A-41, REQ-07A-42 | IA-07D-09, IA-07D-10, IA-07D-14, IA-07D-15, IA-07D-29 | D/I; zachowana pełna treść, mapowanie rodziny |
| UX-07A-15 | Obsługa spraw | REQ-07A-43, REQ-07A-44, REQ-07A-45 | IA-07D-25, IA-07D-26, IA-07D-28 | D/I; zachowana pełna treść, mapowanie rodziny |
| UX-07A-16 | Operacje administracyjne | REQ-07A-46, REQ-07A-47, REQ-07A-48 | IA-07D-21, IA-07D-22, IA-07D-23, IA-07D-24, IA-07D-25 | D/I; zachowana pełna treść, mapowanie rodziny |
| UX-07A-17 | Dostępność CONNECT | REQ-07A-49, REQ-07A-50, REQ-07A-51 | IA-07D-04, IA-07D-14, IA-07D-29 | D/I; zachowana pełna treść, mapowanie rodziny |
| UX-07A-18 | Oprawa wizualna | REQ-07A-52, REQ-07A-53, REQ-07A-54 | IA-07D-07, IA-07D-30 | D/I; zachowana pełna treść, mapowanie rodziny |
| UX-07A-19 | Złożoność interfejsów | REQ-07A-55, REQ-07A-56, REQ-07A-57 | IA-07D-02, IA-07D-25, IA-07D-29, IA-07D-30 | D/I; zachowana pełna treść, mapowanie rodziny |
| UX-07A-20 | Granica projektowania | REQ-07A-58, REQ-07A-59, REQ-07A-60 | IA-07D-01, IA-07D-14, IA-07D-23, IA-07D-29, IA-07D-30 | D/I; zachowana pełna treść, mapowanie rodziny |

### MX-07D-06 — PRODUCT-07B: decyzje i wymagania → IA

| Zachowana decyzja | Temat | Zachowana rodzina REQ | Projekcja IA | Zakres |
| --- | --- | --- | --- | --- |
| JRN-07B-01 | Sposób przedstawienia wartości 4VELO | REQ-07B-01, REQ-07B-02, REQ-07B-03 | IA-07D-03, IA-07D-11, IA-07D-12 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07B-02 | Zakres obowiązkowego onboardingu | REQ-07B-04, REQ-07B-05, REQ-07B-06 | IA-07D-03, IA-07D-04, IA-07D-26 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07B-03 | Rozpoznawanie motywacji sportowca | REQ-07B-07, REQ-07B-08, REQ-07B-09 | IA-07D-11, IA-07D-12 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07B-04 | Uprawnienia urządzenia | REQ-07B-10, REQ-07B-11, REQ-07B-12 | IA-07D-03, IA-07D-06 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07B-05 | Pierwsza wartościowa czynność | REQ-07B-13, REQ-07B-14, REQ-07B-15 | IA-07D-03, IA-07D-04, IA-07D-06, IA-07D-14, IA-07D-16 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07B-06 | Pomijanie i przerywanie onboardingu | REQ-07B-16, REQ-07B-17, REQ-07B-18 | IA-07D-03, IA-07D-05, IA-07D-26 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07B-07 | Rozwijanie profilu sportowca | REQ-07B-19, REQ-07B-20, REQ-07B-21 | IA-07D-04, IA-07D-13, IA-07D-16 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07B-08 | Prywatność, zgody i regulaminy | REQ-07B-22, REQ-07B-23, REQ-07B-24 | IA-07D-16, IA-07D-19, IA-07D-26, IA-07D-28, IA-07D-29 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07B-09 | Źródła aktywności i CONNECT | REQ-07B-25, REQ-07B-26, REQ-07B-27 | IA-07D-14, IA-07D-15, IA-07D-29 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07B-10 | Przygotowanie przed jazdą | REQ-07B-28, REQ-07B-29, REQ-07B-30 | IA-07D-06, IA-07D-07 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07B-11 | Rozpoczęcie i stan rejestracji | REQ-07B-31, REQ-07B-32, REQ-07B-33 | IA-07D-06, IA-07D-07, IA-07D-10 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07B-12 | Doświadczenie podczas jazdy | REQ-07B-34, REQ-07B-35, REQ-07B-36 | IA-07D-07, IA-07D-08, IA-07D-30 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07B-13 | Problemy podczas rejestracji | REQ-07B-37, REQ-07B-38, REQ-07B-39 | IA-07D-07, IA-07D-08, IA-07D-27 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07B-14 | Ścieżka Indoor Assurance | REQ-07B-40, REQ-07B-41, REQ-07B-42 | IA-07D-06, IA-07D-08, IA-07D-14, IA-07D-15, IA-07D-29 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07B-15 | Zakończenie aktywności | REQ-07B-43, REQ-07B-44, REQ-07B-45 | IA-07D-09, IA-07D-13, IA-07D-15 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07B-16 | Offline, awarie i odzyskiwanie | REQ-07B-46, REQ-07B-47, REQ-07B-48 | IA-07D-08, IA-07D-09, IA-07D-10, IA-07D-14, IA-07D-29 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07B-17 | Import FIT/GPX i wpis ręczny | REQ-07B-49, REQ-07B-50, REQ-07B-51 | IA-07D-14, IA-07D-15 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07B-18 | Historia i korekty | REQ-07B-52, REQ-07B-53, REQ-07B-54 | IA-07D-13, IA-07D-15, IA-07D-16 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07B-19 | Dołączanie do organizacji | REQ-07B-55, REQ-07B-56, REQ-07B-57 | IA-07D-17, IA-07D-19 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07B-20 | Poznawanie programu i uczestnictwo | REQ-07B-58, REQ-07B-59, REQ-07B-60 | IA-07D-18, IA-07D-19, IA-07D-20 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07B-21 | Kategorie i reprezentacja | REQ-07B-61, REQ-07B-62, REQ-07B-63 | IA-07D-19, IA-07D-20 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07B-22 | COMPETE | REQ-07B-64, REQ-07B-65, REQ-07B-66 | IA-07D-11, IA-07D-15, IA-07D-18, IA-07D-26 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07B-23 | COOPERATE | REQ-07B-67, REQ-07B-68, REQ-07B-69 | IA-07D-11, IA-07D-15, IA-07D-18, IA-07D-27 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07B-24 | EXPLORE | REQ-07B-70, REQ-07B-71, REQ-07B-72 | IA-07D-11, IA-07D-15, IA-07D-18, IA-07D-28 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07B-25 | PROGRESS | REQ-07B-73, REQ-07B-74, REQ-07B-75 | IA-07D-13, IA-07D-16 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07B-26 | Dostęp do pomocy i wyjaśnianie problemów | REQ-07B-76, REQ-07B-77, REQ-07B-78 | IA-07D-26, IA-07D-27, IA-07D-28, IA-07D-29 | D/I; zachowana pełna treść, mapowanie rodziny |

### MX-07D-07 — PRODUCT-07C: decyzje i wymagania → IA

| Zachowana decyzja | Temat | Zachowana rodzina REQ | Projekcja IA | Zakres |
| --- | --- | --- | --- | --- |
| JRN-07C-01 | Kontekst organizacyjny | REQ-07C-01, REQ-07C-02, REQ-07C-03 | IA-07D-21, IA-07D-22, IA-07D-23 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07C-02 | Dostępność czynności | REQ-07C-04, REQ-07C-05, REQ-07C-06 | IA-07D-21, IA-07D-24, IA-07D-29 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07C-03 | Urządzenia | REQ-07C-07, REQ-07C-08, REQ-07C-09 | IA-07D-07, IA-07D-25, IA-07D-30 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07C-04 | Aktywacja organizacji | REQ-07C-10, REQ-07C-11, REQ-07C-12 | IA-07D-17, IA-07D-21, IA-07D-23 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07C-05 | Przypisywanie odpowiedzialności | REQ-07C-13, REQ-07C-14, REQ-07C-15 | IA-07D-21, IA-07D-22, IA-07D-23 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07C-06 | Utrata odpowiedzialności | REQ-07C-16, REQ-07C-17, REQ-07C-18 | IA-07D-22, IA-07D-24, IA-07D-26 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07C-07 | Członkostwo | REQ-07C-19, REQ-07C-20, REQ-07C-21 | IA-07D-17, IA-07D-19, IA-07D-23 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07C-08 | Uczestnictwo | REQ-07C-22, REQ-07C-23, REQ-07C-24 | IA-07D-19, IA-07D-20, IA-07D-23 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07C-09 | Kategorie, reprezentacja i transfery | REQ-07C-25, REQ-07C-26, REQ-07C-27 | IA-07D-20, IA-07D-23 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07C-10 | Tworzenie programu | REQ-07C-28, REQ-07C-29, REQ-07C-30 | IA-07D-18, IA-07D-23, IA-07D-25 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07C-11 | Konfiguracja programu | REQ-07C-31, REQ-07C-32, REQ-07C-33 | IA-07D-23, IA-07D-25, IA-07D-29 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07C-12 | Współorganizacja | REQ-07C-34, REQ-07C-35, REQ-07C-36 | IA-07D-21, IA-07D-22, IA-07D-23, IA-07D-25 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07C-13 | Kontrola publikacji | REQ-07C-37, REQ-07C-38, REQ-07C-39 | IA-07D-23, IA-07D-25, IA-07D-28 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07C-14 | Zmiany po publikacji | REQ-07C-40, REQ-07C-41, REQ-07C-42 | IA-07D-18, IA-07D-23, IA-07D-25, IA-07D-27 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07C-15 | Monitorowanie programu | REQ-07C-43, REQ-07C-44, REQ-07C-45 | IA-07D-11, IA-07D-15, IA-07D-16, IA-07D-23 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07C-16 | Informacje operacyjne i partnerskie | REQ-07C-46, REQ-07C-47, REQ-07C-48 | IA-07D-16, IA-07D-22, IA-07D-25, IA-07D-29 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07C-17 | Obsługa kwalifikacji | REQ-07C-49, REQ-07C-50, REQ-07C-51 | IA-07D-15, IA-07D-23, IA-07D-25 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07C-18 | Dowody sportowe | REQ-07C-52, REQ-07C-53, REQ-07C-54 | IA-07D-15, IA-07D-25, IA-07D-28, IA-07D-29 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07C-19 | Zakres skutków | REQ-07C-55, REQ-07C-56, REQ-07C-57 | IA-07D-15, IA-07D-22, IA-07D-25 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07C-20 | Przygotowanie rozliczenia | REQ-07C-58, REQ-07C-59, REQ-07C-60 | IA-07D-23, IA-07D-25 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07C-21 | Finalizacja | REQ-07C-61, REQ-07C-62, REQ-07C-63 | IA-07D-23, IA-07D-25, IA-07D-28 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07C-22 | Korekta wyniku | REQ-07C-64, REQ-07C-65, REQ-07C-66 | IA-07D-15, IA-07D-25, IA-07D-26 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07C-23 | Operacje zbiorcze | REQ-07C-67, REQ-07C-68, REQ-07C-69 | IA-07D-22, IA-07D-25, IA-07D-29 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07C-24 | Obsługa zgłoszeń | REQ-07C-70, REQ-07C-71, REQ-07C-72 | IA-07D-23, IA-07D-26, IA-07D-28 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07C-25 | Konflikt interesów i odwołania | REQ-07C-73, REQ-07C-74, REQ-07C-75 | IA-07D-24, IA-07D-25, IA-07D-26 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07C-26 | Incydenty i przywracanie | REQ-07C-76, REQ-07C-77, REQ-07C-78 | IA-07D-24, IA-07D-25, IA-07D-29 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07C-27 | Aktualne prawa do danych | REQ-07C-79, REQ-07C-80, REQ-07C-81 | IA-07D-22, IA-07D-24, IA-07D-26, IA-07D-28, IA-07D-29 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07C-28 | Realizacja praw osoby | REQ-07C-82, REQ-07C-83, REQ-07C-84 | IA-07D-24, IA-07D-26, IA-07D-29 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07C-29 | Komunikacja | REQ-07C-85, REQ-07C-86, REQ-07C-87 | IA-07D-07, IA-07D-27, IA-07D-28 | D/I; zachowana pełna treść, mapowanie rodziny |
| JRN-07C-30 | Ślad operacji | REQ-07C-88, REQ-07C-89, REQ-07C-90 | IA-07D-23, IA-07D-25, IA-07D-29 | D/I; zachowana pełna treść, mapowanie rodziny |

### MX-07D-08 — CORE i filary / granica MVP

| CORE | Nazwa | FLOW | NAV |
| --- | --- | --- | --- |
| CORE-01 | Konta i społeczności | FLOW-07B-01, FLOW-07B-02, FLOW-07B-16, FLOW-07B-17, FLOW-07B-25, FLOW-07B-26, FLOW-07B-27, FLOW-07C-30, FLOW-07C-31, FLOW-07C-32 | NAV-07D-01, NAV-07D-02, NAV-07D-09, NAV-07D-16, NAV-07D-17, NAV-07D-18, NAV-07D-19, NAV-07D-20, NAV-07D-21, NAV-07D-23, NAV-07D-25, NAV-07D-26, NAV-07D-27, NAV-07D-28, NAV-07D-29 |
| CORE-02 | Aktywności sportowe | FLOW-07B-04, FLOW-07B-05, FLOW-07B-06, FLOW-07B-07, FLOW-07B-08, FLOW-07B-09, FLOW-07B-10, FLOW-07B-11, FLOW-07B-12, FLOW-07B-13, FLOW-07B-14, FLOW-07B-15, FLOW-07C-36 | NAV-07D-01, NAV-07D-03, NAV-07D-04, NAV-07D-05, NAV-07D-06, NAV-07D-07, NAV-07D-08, NAV-07D-09, NAV-07D-10, NAV-07D-20, NAV-07D-22, NAV-07D-26, NAV-07D-34, NAV-07D-37 |
| CORE-03 | Programy i wydarzenia | FLOW-07B-03, FLOW-07B-17, FLOW-07C-33, FLOW-07C-34, FLOW-07C-35 | NAV-07D-11, NAV-07D-18, NAV-07D-19, NAV-07D-26, NAV-07D-30, NAV-07D-31, NAV-07D-32, NAV-07D-33 |
| CORE-04 | Uczestnictwo i reprezentacja | FLOW-07B-16, FLOW-07B-17, FLOW-07B-18, FLOW-07C-32 | NAV-07D-16, NAV-07D-17, NAV-07D-18, NAV-07D-19, NAV-07D-26, NAV-07D-27, NAV-07D-29 |
| CORE-05 | Rywalizacja | FLOW-07B-19, FLOW-07C-35, FLOW-07C-36, FLOW-07C-37, FLOW-07C-38 | NAV-07D-11, NAV-07D-12, NAV-07D-18, NAV-07D-19, NAV-07D-26, NAV-07D-30, NAV-07D-33, NAV-07D-34, NAV-07D-35, NAV-07D-36, NAV-07D-37 |
| CORE-06 | Współpraca | FLOW-07B-20, FLOW-07C-35, FLOW-07C-36, FLOW-07C-37, FLOW-07C-38 | NAV-07D-11, NAV-07D-13, NAV-07D-18, NAV-07D-19, NAV-07D-26, NAV-07D-30, NAV-07D-33, NAV-07D-34, NAV-07D-35, NAV-07D-36, NAV-07D-37 |
| CORE-07 | Eksploracja | FLOW-07B-21, FLOW-07B-22, FLOW-07C-35, FLOW-07C-36 | NAV-07D-09, NAV-07D-11, NAV-07D-14, NAV-07D-18, NAV-07D-26, NAV-07D-30, NAV-07D-33, NAV-07D-34, NAV-07D-37 |
| CORE-08 | Rozwój osobisty | FLOW-07B-23, FLOW-07B-24, FLOW-07B-13, FLOW-07B-14 | NAV-07D-07, NAV-07D-09, NAV-07D-10, NAV-07D-11, NAV-07D-15 |
| CORE-09 | Zaufanie i rozliczenia | FLOW-07B-25, FLOW-07B-26, FLOW-07B-27, FLOW-07B-28, FLOW-07B-29, FLOW-07C-36, FLOW-07C-37, FLOW-07C-38, FLOW-07C-39, FLOW-07C-40 | NAV-07D-09, NAV-07D-18, NAV-07D-20, NAV-07D-21, NAV-07D-23, NAV-07D-24, NAV-07D-25, NAV-07D-26, NAV-07D-33, NAV-07D-34, NAV-07D-35, NAV-07D-36, NAV-07D-37, NAV-07D-38, NAV-07D-39 |

| Filar | Główne NAV | Granica |
| --- | --- | --- |
| COMPETE | NAV-07D-12 | Właściwe zasady, kwalifikacja, wynik; bez globalnego Score |
| COOPERATE | NAV-07D-13 | Jeden główny warunek CORE, niezależne cele i kamienie |
| EXPLORE | NAV-07D-14 | Fizyczne odwiedziny, dowody, prawa; bez nawigacji drogowej |
| PROGRESS | NAV-07D-15 | Prywatny, bez oficjalnego rozliczenia i publicznego rankingu |

| Zakres | Rozstrzygnięcie IA |
| --- | --- |
| CORE-01–09 | Obowiązkowy w dotychczasowym zakresie; 40 FLOW zachowane |
| CONNECT / COND-01–08 | Warunkowo; NAV-22 nie wymusza dostawcy. Pozostałe warunki bez zmian. |
| MVP-01–14, TPL-01–06, PAR-05E-01–30 | Nie zmieniać zakresu; NAV-31/32 pokazują tylko właściwe kombinacje i warunki; TPL-06 prywatny. |
| TARGET | AND/OR, SC-04D-29, FULLY_CONTAINED i ELIGIBLE_FRAGMENT bez aktywnych ścieżek CORE. |
| BACKLOG | INN-01–11 BACKLOG, INN-12 PROPOSED BACKLOG; bez aktywnego NAV i obietnicy wdrożenia. |
| Indoor / CAL | L3 i AC-063–068 PROPOSED, CAL-05C kandydaci; bez nowych progów. |
| Bramka rozszerzenia | Sześciowarunkowa bramka pozostaje obowiązująca; żaden nowy pomysł nie jest autoryzowany przez 07D. |

### MX-07D-09 — PRIV / DATA → prywatność i prawa

Powiązania z AC-06F pochodzą z v2.15 MX-02. Projekcja IA jest tranzytywna przez te AC, nie nową weryfikacją indywidualnego DOM ani podstawy prawnej. Klasa D/I dotyczy wpływu danego tematu na nawigację.

| Decyzja | Temat | Zachowane AC-06F | Projekcja IA | D/I/O |
| --- | --- | --- | --- | --- |
| PRIV-06A-01 | Domyślna prywatność konta | AC-06F-01, AC-06F-02 | IA-07D-04, IA-07D-13, IA-07D-15, IA-07D-16, IA-07D-26, IA-07D-29 | D |
| PRIV-06A-02 | Granularność widoczności | AC-06F-02, AC-06F-12 | IA-07D-13, IA-07D-15, IA-07D-16, IA-07D-24, IA-07D-27, IA-07D-28, IA-07D-29 | D |
| PRIV-06A-03 | Prywatne aktywności w oficjalnych programach | AC-06F-02, AC-06F-24, AC-06F-28 | IA-07D-11, IA-07D-13, IA-07D-15, IA-07D-16, IA-07D-25, IA-07D-29 | D |
| PRIV-06A-04 | Cele wykorzystania danych | AC-06F-02, AC-06F-03, AC-06F-04 | IA-07D-13, IA-07D-15, IA-07D-16, IA-07D-18, IA-07D-19, IA-07D-22, IA-07D-24, IA-07D-25, IA-07D-26, IA-07D-28, IA-07D-29 | I |
| PRIV-06A-05 | Historia i cele osobiste | AC-06F-27 | IA-07D-13, IA-07D-16 | D |
| PRIV-06A-06 | Ochrona GPS | AC-06F-11, AC-06F-19 | IA-07D-11, IA-07D-15, IA-07D-25, IA-07D-28, IA-07D-29 | D |
| PRIV-06A-07 | Prywatność eksploracji | AC-06F-11, AC-06F-19 | IA-07D-11, IA-07D-15, IA-07D-25, IA-07D-28, IA-07D-29 | D |
| PRIV-06A-08 | Członkostwo, uczestnictwo, reprezentacja | AC-06F-21, AC-06F-23 | IA-07D-17, IA-07D-19, IA-07D-20, IA-07D-21, IA-07D-24 | D |
| PRIV-06A-09 | Widoczność oficjalnych wyników | AC-06F-02, AC-06F-24, AC-06F-25 | IA-07D-11, IA-07D-13, IA-07D-15, IA-07D-16, IA-07D-25, IA-07D-26, IA-07D-29 | D |
| PRIV-06A-10 | Agregaty i dane pochodne | AC-06F-10, AC-06F-31 | IA-07D-16, IA-07D-23, IA-07D-25, IA-07D-29 | I |
| PRIV-06A-11 | Dostęp administracyjny i weryfikacyjny | AC-06F-11, AC-06F-17, AC-06F-31 | IA-07D-15, IA-07D-21, IA-07D-23, IA-07D-24, IA-07D-25, IA-07D-26, IA-07D-28, IA-07D-29 | D |
| PRIV-06A-12 | Zmiana widoczności i dopuszczenia | AC-06F-04, AC-06F-12, AC-06F-25 | IA-07D-15, IA-07D-22, IA-07D-24, IA-07D-25, IA-07D-26, IA-07D-27, IA-07D-28 | D |
| PRIV-06A-13 | Cykl życia konta | AC-06F-01, AC-06F-07, AC-06F-21 | IA-07D-04, IA-07D-17, IA-07D-21, IA-07D-24, IA-07D-26, IA-07D-29 | D |
| PRIV-06A-14 | Usunięcie konta i historia wyników | AC-06F-07, AC-06F-08 | IA-07D-24, IA-07D-26, IA-07D-28, IA-07D-29 | I |
| PRIV-06A-15 | Niezależność konta od integracji i organizacji | AC-06F-01, AC-06F-05, AC-06F-27 | IA-07D-04, IA-07D-13, IA-07D-14, IA-07D-16, IA-07D-26, IA-07D-29 | D |

| Decyzja | Temat | Zachowane AC-06F | Projekcja IA | D/I/O |
| --- | --- | --- | --- | --- |
| DATA-06B-01 | Podstawy przetwarzania danych | AC-06F-02, AC-06F-04 | IA-07D-13, IA-07D-15, IA-07D-16, IA-07D-22, IA-07D-24, IA-07D-25, IA-07D-28, IA-07D-29 | I |
| DATA-06B-02 | Akceptacja dokumentów i zgody | AC-06F-01, AC-06F-03 | IA-07D-04, IA-07D-18, IA-07D-19, IA-07D-25, IA-07D-26 | D |
| DATA-06B-03 | Wersjonowanie zgód i akceptacji | AC-06F-03 | IA-07D-18, IA-07D-19, IA-07D-25, IA-07D-26 | D |
| DATA-06B-04 | Zmiana zasad i ponowna akceptacja | AC-06F-03, AC-06F-22 | IA-07D-18, IA-07D-19, IA-07D-22, IA-07D-23, IA-07D-25, IA-07D-26 | D |
| DATA-06B-05 | Wycofanie zgody lub utrata podstawy | AC-06F-04, AC-06F-25 | IA-07D-15, IA-07D-22, IA-07D-24, IA-07D-25, IA-07D-26, IA-07D-28 | D |
| DATA-06B-06 | Prawa do danych zewnętrznych | AC-06F-05, AC-06F-19 | IA-07D-11, IA-07D-14, IA-07D-15, IA-07D-28, IA-07D-29 | D |
| DATA-06B-07 | Odłączenie dostawcy danych | AC-06F-05, AC-06F-30 | IA-07D-14, IA-07D-24, IA-07D-25, IA-07D-26, IA-07D-29 | D |
| DATA-06B-08 | Model retencji danych | AC-06F-06, AC-06F-08, AC-06F-31 | IA-07D-23, IA-07D-25, IA-07D-26, IA-07D-28, IA-07D-29 | I |
| DATA-06B-09 | Historia sportowa aktywnego użytkownika | AC-06F-05, AC-06F-27 | IA-07D-13, IA-07D-14, IA-07D-16, IA-07D-29 | D |
| DATA-06B-10 | GPS, tętno i dowody | AC-06F-11, AC-06F-18, AC-06F-19 | IA-07D-06, IA-07D-08, IA-07D-11, IA-07D-15, IA-07D-25, IA-07D-28, IA-07D-29 | D |
| DATA-06B-11 | Historyczne wyniki po usunięciu konta | AC-06F-07, AC-06F-08, AC-06F-25 | IA-07D-15, IA-07D-24, IA-07D-25, IA-07D-26, IA-07D-28, IA-07D-29 | I |
| DATA-06B-12 | Usuwanie danych i konta | AC-06F-07, AC-06F-08, AC-06F-09 | IA-07D-04, IA-07D-24, IA-07D-26, IA-07D-28, IA-07D-29, IA-07D-30 | D |
| DATA-06B-13 | Dane w trakcie sporu | AC-06F-08, AC-06F-11 | IA-07D-15, IA-07D-25, IA-07D-26, IA-07D-28, IA-07D-29 | I |
| DATA-06B-14 | Dostęp do własnych danych | AC-06F-09 | IA-07D-04, IA-07D-26, IA-07D-30 | D |
| DATA-06B-15 | Anonimizacja i dane statystyczne | AC-06F-10 | IA-07D-16, IA-07D-23, IA-07D-29 | I |
| DATA-06B-16 | Kopie zapasowe a usunięcie danych | AC-06F-30 | IA-07D-24, IA-07D-25, IA-07D-26, IA-07D-29 | I |
| DATA-06B-17 | Organizacje i partnerzy | AC-06F-02, AC-06F-17, AC-06F-23 | IA-07D-13, IA-07D-15, IA-07D-16, IA-07D-19, IA-07D-20, IA-07D-21, IA-07D-24, IA-07D-25, IA-07D-26, IA-07D-29 | D |
| DATA-06B-18 | Warunki zgodności przed wydaniem | AC-06F-06, AC-06F-32 | IA-07D-01, IA-07D-23, IA-07D-26, IA-07D-28, IA-07D-29, IA-07D-30 | I |

### MX-07D-10 — NOT / MOD / OPS i AC-06F

| Decyzja | Temat | Zachowane AC-06F | Projekcja IA | D/I/O |
| --- | --- | --- | --- | --- |
| NOT-06C-01 | Filozofia powiadomień | AC-06F-12, AC-06F-13, AC-06F-14 | IA-07D-07, IA-07D-08, IA-07D-13, IA-07D-24, IA-07D-27, IA-07D-28 | D |
| NOT-06C-02 | Klasyfikacja komunikatów | AC-06F-12, AC-06F-13 | IA-07D-07, IA-07D-08, IA-07D-24, IA-07D-27, IA-07D-28 | D |
| NOT-06C-03 | Kanały komunikacji | AC-06F-12, AC-06F-13 | IA-07D-07, IA-07D-08, IA-07D-24, IA-07D-27, IA-07D-28 | I |
| NOT-06C-04 | Dostępność wcześniejszych komunikatów | AC-06F-12 | IA-07D-24, IA-07D-27, IA-07D-28 | D |
| NOT-06C-05 | Preferencje użytkownika | AC-06F-01, AC-06F-13, AC-06F-14 | IA-07D-04, IA-07D-07, IA-07D-08, IA-07D-13, IA-07D-26, IA-07D-27 | D |
| NOT-06C-06 | Priorytety | AC-06F-13, AC-06F-15 | IA-07D-07, IA-07D-08, IA-07D-23, IA-07D-26, IA-07D-27, IA-07D-28 | D |
| NOT-06C-07 | Aktywności | AC-06F-05, AC-06F-18, AC-06F-20 | IA-07D-06, IA-07D-08, IA-07D-14, IA-07D-15, IA-07D-22, IA-07D-25, IA-07D-29 | D |
| NOT-06C-08 | Cztery filary | AC-06F-26, AC-06F-27, AC-06F-28 | IA-07D-11, IA-07D-13, IA-07D-15, IA-07D-16, IA-07D-18 | D |
| NOT-06C-09 | Kamienie milowe i osiągnięcia | AC-06F-14, AC-06F-26 | IA-07D-11, IA-07D-13, IA-07D-15, IA-07D-18, IA-07D-27 | D |
| NOT-06C-10 | Wydarzenia, programy i terminy | AC-06F-03, AC-06F-22, AC-06F-24 | IA-07D-11, IA-07D-15, IA-07D-18, IA-07D-19, IA-07D-22, IA-07D-23, IA-07D-25, IA-07D-26 | D |
| NOT-06C-11 | Organizacje, członkostwa i reprezentacja | AC-06F-21, AC-06F-23 | IA-07D-17, IA-07D-19, IA-07D-20, IA-07D-21, IA-07D-24 | D |
| NOT-06C-12 | Wyniki, korekty i finalizacja | AC-06F-24, AC-06F-25 | IA-07D-11, IA-07D-15, IA-07D-25, IA-07D-26 | D |
| NOT-06C-13 | Weryfikacja, spory i odwołania | AC-06F-11, AC-06F-16, AC-06F-17 | IA-07D-15, IA-07D-21, IA-07D-24, IA-07D-25, IA-07D-26, IA-07D-28, IA-07D-29 | D |
| NOT-06C-14 | Prywatność komunikacji | AC-06F-10, AC-06F-11, AC-06F-12 | IA-07D-15, IA-07D-16, IA-07D-23, IA-07D-24, IA-07D-25, IA-07D-27, IA-07D-28, IA-07D-29 | D |
| NOT-06C-15 | Konto, zgody i prawa użytkownika | AC-06F-03, AC-06F-07, AC-06F-08, AC-06F-09 | IA-07D-04, IA-07D-18, IA-07D-19, IA-07D-24, IA-07D-25, IA-07D-26, IA-07D-28, IA-07D-29, IA-07D-30 | D |
| NOT-06C-16 | Integracje zewnętrzne | AC-06F-05, AC-06F-30 | IA-07D-14, IA-07D-24, IA-07D-25, IA-07D-26, IA-07D-29 | D |
| NOT-06C-17 | Deduplikacja i ograniczenie spamu | AC-06F-14, AC-06F-16 | IA-07D-13, IA-07D-25, IA-07D-26, IA-07D-27 | I |
| NOT-06C-18 | Komunikaty podczas jazdy | AC-06F-13 | IA-07D-07, IA-07D-08, IA-07D-27 | D |
| NOT-06C-19 | Dostarczenie i retencja | AC-06F-06, AC-06F-12, AC-06F-30 | IA-07D-24, IA-07D-25, IA-07D-26, IA-07D-27, IA-07D-28, IA-07D-29 | I |
| NOT-06C-20 | Granica MVP | AC-06F-32 | IA-07D-01, IA-07D-23, IA-07D-30 | I |

| Decyzja | Temat | Zachowane AC-06F | Projekcja IA | D/I/O |
| --- | --- | --- | --- | --- |
| MOD-06D-01 | Model obsługi zgłoszeń | AC-06F-15 | IA-07D-23, IA-07D-26, IA-07D-28 | D |
| MOD-06D-02 | Kategorie zgłoszeń | AC-06F-15 | IA-07D-23, IA-07D-26, IA-07D-28 | D |
| MOD-06D-03 | Inicjowanie spraw | AC-06F-01, AC-06F-08, AC-06F-15 | IA-07D-04, IA-07D-23, IA-07D-26, IA-07D-28 | D |
| MOD-06D-04 | Przedmiot zgłoszenia | AC-06F-15, AC-06F-20 | IA-07D-15, IA-07D-22, IA-07D-23, IA-07D-25, IA-07D-26, IA-07D-28 | D |
| MOD-06D-05 | Duplikaty zgłoszeń | AC-06F-16 | IA-07D-25, IA-07D-26 | I |
| MOD-06D-06 | Podział odpowiedzialności | AC-06F-17, AC-06F-21 | IA-07D-17, IA-07D-21, IA-07D-24, IA-07D-25, IA-07D-26 | D |
| MOD-06D-07 | Automatyzacja moderacji | AC-06F-18, AC-06F-20 | IA-07D-06, IA-07D-08, IA-07D-15, IA-07D-22, IA-07D-25, IA-07D-29 | I |
| MOD-06D-08 | Priorytety spraw | AC-06F-13, AC-06F-15 | IA-07D-07, IA-07D-08, IA-07D-23, IA-07D-26, IA-07D-27, IA-07D-28 | D |
| MOD-06D-09 | Cykl życia sprawy | AC-06F-15, AC-06F-17, AC-06F-25 | IA-07D-15, IA-07D-21, IA-07D-23, IA-07D-24, IA-07D-25, IA-07D-26, IA-07D-28 | D |
| MOD-06D-10 | Konflikt interesów | AC-06F-17 | IA-07D-21, IA-07D-24, IA-07D-25, IA-07D-26 | D |
| MOD-06D-11 | Tożsamość zgłaszającego | AC-06F-11, AC-06F-16 | IA-07D-15, IA-07D-25, IA-07D-26, IA-07D-28, IA-07D-29 | D |
| MOD-06D-12 | Dostęp do dowodów | AC-06F-11, AC-06F-12 | IA-07D-15, IA-07D-24, IA-07D-25, IA-07D-27, IA-07D-28, IA-07D-29 | D |
| MOD-06D-13 | Standard oceny dowodów | AC-06F-18, AC-06F-19, AC-06F-20 | IA-07D-06, IA-07D-08, IA-07D-11, IA-07D-15, IA-07D-22, IA-07D-25, IA-07D-28, IA-07D-29 | I |
| MOD-06D-14 | Retencja dowodów | AC-06F-06, AC-06F-08, AC-06F-11 | IA-07D-15, IA-07D-25, IA-07D-26, IA-07D-28, IA-07D-29 | I |
| MOD-06D-15 | Proporcjonalność konsekwencji | AC-06F-18, AC-06F-20 | IA-07D-06, IA-07D-08, IA-07D-15, IA-07D-22, IA-07D-25, IA-07D-29 | I |
| MOD-06D-16 | Skutki lokalne i globalne | AC-06F-20, AC-06F-25 | IA-07D-15, IA-07D-22, IA-07D-25, IA-07D-26 | I |
| MOD-06D-17 | Kwalifikacja a odpowiedzialność | AC-06F-18, AC-06F-19 | IA-07D-06, IA-07D-08, IA-07D-11, IA-07D-15, IA-07D-28, IA-07D-29 | I |
| MOD-06D-18 | Środki tymczasowe | AC-06F-20 | IA-07D-15, IA-07D-22, IA-07D-25 | I |
| MOD-06D-19 | Sankcje a cykl konta | AC-06F-07 | IA-07D-24, IA-07D-26, IA-07D-29 | I |
| MOD-06D-20 | Uzasadnienie rozstrzygnięcia | AC-06F-11, AC-06F-17, AC-06F-25 | IA-07D-15, IA-07D-21, IA-07D-24, IA-07D-25, IA-07D-26, IA-07D-28, IA-07D-29 | D |
| MOD-06D-21 | Odwołania | AC-06F-17, AC-06F-25 | IA-07D-15, IA-07D-21, IA-07D-24, IA-07D-25, IA-07D-26 | D |
| MOD-06D-22 | Korekty i finalizacja | AC-06F-24, AC-06F-25 | IA-07D-11, IA-07D-15, IA-07D-25, IA-07D-26 | D |
| MOD-06D-23 | Nadużywanie zgłoszeń | AC-06F-16 | IA-07D-25, IA-07D-26 | I |
| MOD-06D-24 | Obsługa użytkowników | AC-06F-01, AC-06F-27, AC-06F-28 | IA-07D-04, IA-07D-11, IA-07D-13, IA-07D-15, IA-07D-16, IA-07D-26 | D |

| Decyzja | Temat | Zachowane AC-06F | Projekcja IA | D/I/O |
| --- | --- | --- | --- | --- |
| OPS-06E-01 | Model operacyjny platformy | AC-06F-17, AC-06F-21 | IA-07D-17, IA-07D-21, IA-07D-24, IA-07D-25, IA-07D-26 | D |
| OPS-06E-02 | Tworzenie i aktywacja organizacji | AC-06F-21 | IA-07D-17, IA-07D-21, IA-07D-24 | D |
| OPS-06E-03 | Przypisywanie odpowiedzialności operacyjnej | AC-06F-17, AC-06F-21, AC-06F-22 | IA-07D-17, IA-07D-18, IA-07D-21, IA-07D-22, IA-07D-23, IA-07D-24, IA-07D-25, IA-07D-26 | D |
| OPS-06E-04 | Utrata lub zmiana osoby odpowiedzialnej | AC-06F-21, AC-06F-08 | IA-07D-17, IA-07D-21, IA-07D-24, IA-07D-26, IA-07D-28 | D |
| OPS-06E-05 | Przygotowanie programu | AC-06F-22, AC-06F-26, AC-06F-27 | IA-07D-11, IA-07D-13, IA-07D-15, IA-07D-16, IA-07D-18, IA-07D-22, IA-07D-23, IA-07D-25 | D |
| OPS-06E-06 | Kontrola przed publikacją | AC-06F-22 | IA-07D-18, IA-07D-22, IA-07D-23, IA-07D-25 | D |
| OPS-06E-07 | Współorganizacja | AC-06F-22 | IA-07D-18, IA-07D-22, IA-07D-23, IA-07D-25 | I |
| OPS-06E-08 | Zmiany po publikacji | AC-06F-03, AC-06F-22 | IA-07D-18, IA-07D-19, IA-07D-22, IA-07D-23, IA-07D-25, IA-07D-26 | D |
| OPS-06E-09 | Obsługa członkostwa i uczestnictwa | AC-06F-23 | IA-07D-19, IA-07D-20 | D |
| OPS-06E-10 | Reprezentacja, kategorie i transfery | AC-06F-23 | IA-07D-19, IA-07D-20 | I |
| OPS-06E-11 | Obsługa aktywności i kwalifikacji | AC-06F-18, AC-06F-19, AC-06F-20, AC-06F-28 | IA-07D-06, IA-07D-08, IA-07D-11, IA-07D-13, IA-07D-15, IA-07D-16, IA-07D-22, IA-07D-25, IA-07D-28, IA-07D-29 | I |
| OPS-06E-12 | Monitoring czterech filarów | AC-06F-10, AC-06F-26, AC-06F-27, AC-06F-28 | IA-07D-11, IA-07D-13, IA-07D-15, IA-07D-16, IA-07D-18, IA-07D-23, IA-07D-29 | D |
| OPS-06E-13 | Przygotowanie rozliczenia | AC-06F-24 | IA-07D-11, IA-07D-15, IA-07D-25 | I |
| OPS-06E-14 | Finalizacja oficjalnych wyników | AC-06F-24 | IA-07D-11, IA-07D-15, IA-07D-25 | I |
| OPS-06E-15 | Korekty i ponowne otwarcie | AC-06F-25 | IA-07D-15, IA-07D-25, IA-07D-26 | I |
| OPS-06E-16 | Operacje masowe i ponowne przeliczenia | AC-06F-29 | IA-07D-22, IA-07D-25, IA-07D-29 | I |
| OPS-06E-17 | Priorytety i przekazywanie spraw | AC-06F-15, AC-06F-17 | IA-07D-21, IA-07D-23, IA-07D-24, IA-07D-25, IA-07D-26, IA-07D-28 | D |
| OPS-06E-18 | Incydenty operacyjne | AC-06F-29, AC-06F-30 | IA-07D-22, IA-07D-24, IA-07D-25, IA-07D-26, IA-07D-29 | D |
| OPS-06E-19 | Ciągłość działania i przywracanie poprawnego stanu | AC-06F-05, AC-06F-30 | IA-07D-14, IA-07D-24, IA-07D-25, IA-07D-26, IA-07D-29 | I |
| OPS-06E-20 | Ślad operacji administracyjnych | AC-06F-31 | IA-07D-23, IA-07D-25, IA-07D-29 | I |
| OPS-06E-21 | Operacje dotyczące prywatności i praw osoby | AC-06F-07, AC-06F-08, AC-06F-09, AC-06F-30 | IA-07D-04, IA-07D-24, IA-07D-25, IA-07D-26, IA-07D-28, IA-07D-29, IA-07D-30 | D |
| OPS-06E-22 | Operacje podwyższonego ryzyka | AC-06F-17, AC-06F-31 | IA-07D-21, IA-07D-23, IA-07D-24, IA-07D-25, IA-07D-26, IA-07D-29 | D |
| OPS-06E-23 | Informacja operacyjna i raportowanie | AC-06F-10, AC-06F-31 | IA-07D-16, IA-07D-23, IA-07D-25, IA-07D-29 | D |
| OPS-06E-24 | Granica operacyjna MVP | AC-06F-28, AC-06F-32 | IA-07D-01, IA-07D-11, IA-07D-13, IA-07D-15, IA-07D-16, IA-07D-23, IA-07D-30 | I |

| AC-06F | Temat | Projekcja IA | D/I/O |
| --- | --- | --- | --- |
| AC-06F-01 | Konto i niezależna pomoc | IA-07D-04, IA-07D-26 | D |
| AC-06F-02 | Cztery osie i prywatna aktywność | IA-07D-13, IA-07D-15, IA-07D-16, IA-07D-29 | D |
| AC-06F-03 | Zgoda, wersja i skuteczna zmiana zasad | IA-07D-18, IA-07D-19, IA-07D-25, IA-07D-26 | D |
| AC-06F-04 | Cofnięcie zgody podczas operacji | IA-07D-22, IA-07D-24, IA-07D-25, IA-07D-28 | D |
| AC-06F-05 | Źródła i odłączenie CONNECT | IA-07D-14, IA-07D-29 | D |
| AC-06F-06 | Retencja i koniec podstawy | IA-07D-26, IA-07D-28, IA-07D-29 | I |
| AC-06F-07 | Cykl konta, sankcja i usunięcie | IA-07D-24, IA-07D-26, IA-07D-29 | D |
| AC-06F-08 | Prawa osoby i spór | IA-07D-26, IA-07D-28 | D |
| AC-06F-09 | Dostęp do własnych danych | IA-07D-04, IA-07D-26, IA-07D-30 | D |
| AC-06F-10 | Agregaty, anonimowość i raport | IA-07D-16, IA-07D-23, IA-07D-29 | D |
| AC-06F-11 | Dowody GPS, HR i tożsamość zgłaszającego | IA-07D-15, IA-07D-25, IA-07D-28, IA-07D-29 | D |
| AC-06F-12 | Komunikacja po zmianie praw | IA-07D-24, IA-07D-27, IA-07D-28 | D |
| AC-06F-13 | Komunikaty podczas rejestracji | IA-07D-07, IA-07D-08, IA-07D-27 | D |
| AC-06F-14 | Deduplikacja komunikatów i osiągnięć | IA-07D-13, IA-07D-27 | I |
| AC-06F-15 | Przyjęcie i routing spraw | IA-07D-23, IA-07D-26, IA-07D-28 | D |
| AC-06F-16 | Powtarzane zgłoszenia i nowy dowód | IA-07D-25, IA-07D-26 | I |
| AC-06F-17 | Kompetencja, konflikt interesów, odwołanie | IA-07D-21, IA-07D-24, IA-07D-25, IA-07D-26 | D |
| AC-06F-18 | Kwalifikacja, odpowiedzialność i Indoor | IA-07D-06, IA-07D-08, IA-07D-15, IA-07D-29 | D |
| AC-06F-19 | EXPLORE: fizyczność i prywatność | IA-07D-11, IA-07D-15, IA-07D-28, IA-07D-29 | D |
| AC-06F-20 | Lokalne ograniczenie i globalna integralność | IA-07D-15, IA-07D-22, IA-07D-25 | I |
| AC-06F-21 | Aktywacja organizacji i utrata odpowiedzialności | IA-07D-17, IA-07D-21, IA-07D-24 | D |
| AC-06F-22 | Publikacja, współorganizacja i konflikt wersji | IA-07D-18, IA-07D-22, IA-07D-23, IA-07D-25 | D |
| AC-06F-23 | Uczestnictwo i historyczna reprezentacja | IA-07D-19, IA-07D-20 | D |
| AC-06F-24 | COMPETE: wynik i finalizacja | IA-07D-11, IA-07D-15, IA-07D-25 | D |
| AC-06F-25 | Korekta po finalizacji i świadczenie | IA-07D-15, IA-07D-25, IA-07D-26 | I |
| AC-06F-26 | COOPERATE: wspólny cel i korekta | IA-07D-11, IA-07D-15, IA-07D-18 | D |
| AC-06F-27 | PROGRESS: prywatny cel i korekta historii | IA-07D-13, IA-07D-16 | D |
| AC-06F-28 | MULTI-CORE: niezależność filarów | IA-07D-11, IA-07D-13, IA-07D-15, IA-07D-16 | D |
| AC-06F-29 | Operacje zbiorcze i częściowa naprawa | IA-07D-22, IA-07D-25, IA-07D-29 | D |
| AC-06F-30 | Incydent i przywracanie po usunięciu | IA-07D-24, IA-07D-25, IA-07D-26, IA-07D-29 | I |
| AC-06F-31 | Ślad, informacja operacyjna i ryzyko | IA-07D-23, IA-07D-25, IA-07D-29 | D |
| AC-06F-32 | Granica MVP i bramka wydania | IA-07D-01, IA-07D-23, IA-07D-30 | I |

| Rejestr | D | I | O | Razem |
| --- | --- | --- | --- | --- |
| PRIV-06A | 12 | 3 | 0 | 15 |
| DATA-06B | 11 | 7 | 0 | 18 |
| NOT-06C | 16 | 4 | 0 | 20 |
| MOD-06D | 14 | 10 | 0 | 24 |
| OPS-06E | 14 | 10 | 0 | 24 |
| Suma decyzji 06A–E | 67 | 34 | 0 | 101 |
| AC-06F | 25 | 7 | 0 | 32 |

### MX-07D-11 — Kompetencje, przejścia, GAP, BL, GATE

| Obszar | Warunek / ograniczenie | IA / miejsce | Status |
| --- | --- | --- | --- |
| AUTH-001–058, 17 ról i 5 kontekstów | Oryginalna macierz niepełna; persony i NAV nie są grantem. Sprawdzać prawa do odczytu i skutku. | IA-07D-21/22/24/25/28/29 | NOT VERIFIED |
| Izolacja organizacji | Kontekst, aktualne prawa, wersja, zakres skutku; brak danych A w B | NAV-07D-26–39; IA-07D-22/24 | PROPOSED / NOT RUN |
| Prawa do danych | Cztery osie; cel i podstawa; prawa przy każdym wejściu i skutku | NAV-07D-21/23/34/39; IA-07D-26/28/29 | PROPOSED / NOT RUN |
| GAP-05F-12 / BL-06 | Licencje, retencja, usunięcie, prawo do danych; nie rozwiązywać przez nawigację | IA-07D-14/24/26/28/29 | OPEN |
| GAP-05F-16 / GAP-06F-15 | Braki źródłowe i pełne AUTH; kontrolowany diff po odzyskaniu | IA-07D-21/24/28/29 | OPEN |
| GAP-05F-14 / GAP-06F-09 | Chronologia transferu; brak nowego tie-breakera | IA-07D-20 | OPEN |
| GAP-06F-03/14/17 | Retencja, usuwanie i skutki w granicach źródeł; bez domysłów | IA-07D-24/26/29 | OPEN, zgodnie z v2.18 |
| GAP-05F-01–17; GAP-06F-01–18 | Wszystkie wpisy, statusy, zależności i warunki z dokumentów nadrzędnych pozostają obowiązujące; nie reinterpretować braków. | Całe 07D; źródłowe rejestry | Bez zmian |
| BL-01–10 | Żadnego blockera nie zamknięto, zachować warunki i dowody źródłowe. | Całe 07D | Bez zmian |
| RISK-04-01–08 | Ryzyka źródłowe zachowane; projekcja nowych ryzyk poniżej nie zastępuje rejestru. | Całe 07D | Zachowane |
| GATE-03-01–10 | Wszystkie bramki niewykonane; nie utożsamiać odbioru dokumentu z wydaniem. | IA-07D-30; AC-07D-30 | NOT RUN |
| Product Definition Gate | Dalsze etapy zgodnie z roadmapą | 07E → 07F → 08 → Gate | NOT REACHED |

### MX-07D-12 — IA → NAV → REQ → SC → EDGE → AC

| IA | NAV | REQ | SC | EDGE | AC |
| --- | --- | --- | --- | --- | --- |
| IA-07D-01 | NAV-07D-01, NAV-07D-02, NAV-07D-03, NAV-07D-16, NAV-07D-17, NAV-07D-26, NAV-07D-27, NAV-07D-34, NAV-07D-37 | REQ-07D-01, REQ-07D-02, REQ-07D-03 | SC-07D-01, SC-07D-02 | EDGE-07D-01 | AC-07D-01 |
| IA-07D-02 | NAV-07D-07, NAV-07D-09, NAV-07D-11, NAV-07D-18, NAV-07D-19, NAV-07D-26, NAV-07D-30, NAV-07D-31, NAV-07D-33, NAV-07D-35 | REQ-07D-04, REQ-07D-05, REQ-07D-06 | SC-07D-03, SC-07D-04 | EDGE-07D-02 | AC-07D-02 |
| IA-07D-03 | NAV-07D-01, NAV-07D-02, NAV-07D-03, NAV-07D-11, NAV-07D-15, NAV-07D-18 | REQ-07D-07, REQ-07D-08, REQ-07D-09 | SC-07D-05, SC-07D-06 | EDGE-07D-03 | AC-07D-03 |
| IA-07D-04 | NAV-07D-01, NAV-07D-02, NAV-07D-07, NAV-07D-09, NAV-07D-16, NAV-07D-17, NAV-07D-20, NAV-07D-21, NAV-07D-24, NAV-07D-25 | REQ-07D-10, REQ-07D-11, REQ-07D-12 | SC-07D-07, SC-07D-08 | EDGE-07D-04 | AC-07D-04 |
| IA-07D-05 | NAV-07D-04, NAV-07D-06, NAV-07D-07, NAV-07D-09, NAV-07D-10, NAV-07D-18, NAV-07D-19, NAV-07D-26, NAV-07D-27, NAV-07D-28, NAV-07D-34, NAV-07D-35, NAV-07D-36, NAV-07D-37 | REQ-07D-13, REQ-07D-14, REQ-07D-15 | SC-07D-09, SC-07D-10 | EDGE-07D-05 | AC-07D-05 |
| IA-07D-06 | NAV-07D-01, NAV-07D-03, NAV-07D-04, NAV-07D-05 | REQ-07D-16, REQ-07D-17, REQ-07D-18 | SC-07D-11, SC-07D-12 | EDGE-07D-06 | AC-07D-06 |
| IA-07D-07 | NAV-07D-03, NAV-07D-04, NAV-07D-05, NAV-07D-06, NAV-07D-20, NAV-07D-24 | REQ-07D-19, REQ-07D-20, REQ-07D-21 | SC-07D-13, SC-07D-14 | EDGE-07D-07 | AC-07D-07 |
| IA-07D-08 | NAV-07D-04, NAV-07D-05, NAV-07D-06, NAV-07D-08, NAV-07D-09, NAV-07D-10, NAV-07D-20, NAV-07D-24 | REQ-07D-22, REQ-07D-23, REQ-07D-24 | SC-07D-15, SC-07D-16 | EDGE-07D-08 | AC-07D-08 |
| IA-07D-09 | NAV-07D-04, NAV-07D-06, NAV-07D-07, NAV-07D-08, NAV-07D-09, NAV-07D-10, NAV-07D-11, NAV-07D-12, NAV-07D-15, NAV-07D-18, NAV-07D-19 | REQ-07D-25, REQ-07D-26, REQ-07D-27 | SC-07D-17, SC-07D-18 | EDGE-07D-09 | AC-07D-09 |
| IA-07D-10 | NAV-07D-03, NAV-07D-04, NAV-07D-05, NAV-07D-06, NAV-07D-08, NAV-07D-09, NAV-07D-10 | REQ-07D-28, REQ-07D-29, REQ-07D-30 | SC-07D-19, SC-07D-20 | EDGE-07D-10 | AC-07D-10 |
| IA-07D-11 | NAV-07D-07, NAV-07D-09, NAV-07D-11, NAV-07D-12, NAV-07D-13, NAV-07D-14, NAV-07D-15, NAV-07D-18, NAV-07D-19 | REQ-07D-31, REQ-07D-32, REQ-07D-33 | SC-07D-21, SC-07D-22 | EDGE-07D-11 | AC-07D-11 |
| IA-07D-12 | NAV-07D-01, NAV-07D-02, NAV-07D-11, NAV-07D-12, NAV-07D-13, NAV-07D-14, NAV-07D-15, NAV-07D-18, NAV-07D-19 | REQ-07D-34, REQ-07D-35, REQ-07D-36 | SC-07D-23, SC-07D-24 | EDGE-07D-12 | AC-07D-12 |
| IA-07D-13 | NAV-07D-04, NAV-07D-06, NAV-07D-07, NAV-07D-09, NAV-07D-10, NAV-07D-11, NAV-07D-12, NAV-07D-13, NAV-07D-14, NAV-07D-15, NAV-07D-18, NAV-07D-19 | REQ-07D-37, REQ-07D-38, REQ-07D-39 | SC-07D-25, SC-07D-26 | EDGE-07D-13 | AC-07D-13 |
| IA-07D-14 | NAV-07D-06, NAV-07D-07, NAV-07D-08, NAV-07D-09, NAV-07D-10, NAV-07D-20, NAV-07D-22 | REQ-07D-40, REQ-07D-41, REQ-07D-42 | SC-07D-27, SC-07D-28 | EDGE-07D-14 | AC-07D-14 |
| IA-07D-15 | NAV-07D-07, NAV-07D-09, NAV-07D-10, NAV-07D-11, NAV-07D-12, NAV-07D-13, NAV-07D-14, NAV-07D-15, NAV-07D-18, NAV-07D-19, NAV-07D-26, NAV-07D-34, NAV-07D-37 | REQ-07D-43, REQ-07D-44, REQ-07D-45 | SC-07D-29, SC-07D-30 | EDGE-07D-15 | AC-07D-15 |
| IA-07D-16 | NAV-07D-07, NAV-07D-09, NAV-07D-11, NAV-07D-15, NAV-07D-20, NAV-07D-21, NAV-07D-26, NAV-07D-30, NAV-07D-33 | REQ-07D-46, REQ-07D-47, REQ-07D-48 | SC-07D-31, SC-07D-32 | EDGE-07D-16 | AC-07D-16 |
| IA-07D-17 | NAV-07D-16, NAV-07D-17, NAV-07D-18, NAV-07D-19, NAV-07D-26, NAV-07D-27 | REQ-07D-49, REQ-07D-50, REQ-07D-51 | SC-07D-33, SC-07D-34 | EDGE-07D-17 | AC-07D-17 |
| IA-07D-18 | NAV-07D-11, NAV-07D-12, NAV-07D-13, NAV-07D-14, NAV-07D-18, NAV-07D-19, NAV-07D-26, NAV-07D-30, NAV-07D-31, NAV-07D-33 | REQ-07D-52, REQ-07D-53, REQ-07D-54 | SC-07D-35, SC-07D-36 | EDGE-07D-18 | AC-07D-18 |
| IA-07D-19 | NAV-07D-16, NAV-07D-17, NAV-07D-18, NAV-07D-19, NAV-07D-26, NAV-07D-27, NAV-07D-29 | REQ-07D-55, REQ-07D-56, REQ-07D-57 | SC-07D-37, SC-07D-38 | EDGE-07D-19 | AC-07D-19 |
| IA-07D-20 | NAV-07D-11, NAV-07D-12, NAV-07D-18, NAV-07D-19, NAV-07D-26, NAV-07D-27, NAV-07D-29, NAV-07D-30, NAV-07D-33, NAV-07D-35 | REQ-07D-58, REQ-07D-59, REQ-07D-60 | SC-07D-39, SC-07D-40 | EDGE-07D-20 | AC-07D-20 |
| IA-07D-21 | NAV-07D-16, NAV-07D-26, NAV-07D-27, NAV-07D-28, NAV-07D-30, NAV-07D-31, NAV-07D-34, NAV-07D-37, NAV-07D-38, NAV-07D-39 | REQ-07D-61, REQ-07D-62, REQ-07D-63 | SC-07D-41, SC-07D-42 | EDGE-07D-21 | AC-07D-21 |
| IA-07D-22 | NAV-07D-26, NAV-07D-27, NAV-07D-28, NAV-07D-29, NAV-07D-30, NAV-07D-31, NAV-07D-33, NAV-07D-35, NAV-07D-36, NAV-07D-37 | REQ-07D-64, REQ-07D-65, REQ-07D-66 | SC-07D-43, SC-07D-44 | EDGE-07D-22 | AC-07D-22 |
| IA-07D-23 | NAV-07D-16, NAV-07D-26, NAV-07D-27, NAV-07D-28, NAV-07D-29, NAV-07D-30, NAV-07D-31, NAV-07D-32, NAV-07D-33, NAV-07D-34, NAV-07D-35, NAV-07D-36, NAV-07D-37, NAV-07D-38, NAV-07D-39 | REQ-07D-67, REQ-07D-68, REQ-07D-69 | SC-07D-45, SC-07D-46 | EDGE-07D-23 | AC-07D-23 |
| IA-07D-24 | NAV-07D-26, NAV-07D-27, NAV-07D-28, NAV-07D-30, NAV-07D-33, NAV-07D-34, NAV-07D-35, NAV-07D-36, NAV-07D-37, NAV-07D-38, NAV-07D-39 | REQ-07D-70, REQ-07D-71, REQ-07D-72 | SC-07D-47, SC-07D-48 | EDGE-07D-24 | AC-07D-24 |
| IA-07D-25 | NAV-07D-26, NAV-07D-30, NAV-07D-31, NAV-07D-32, NAV-07D-33, NAV-07D-34, NAV-07D-35, NAV-07D-36, NAV-07D-37, NAV-07D-38, NAV-07D-39 | REQ-07D-73, REQ-07D-74, REQ-07D-75 | SC-07D-49, SC-07D-50 | EDGE-07D-25 | AC-07D-25 |
| IA-07D-26 | NAV-07D-09, NAV-07D-16, NAV-07D-17, NAV-07D-18, NAV-07D-20, NAV-07D-21, NAV-07D-23, NAV-07D-25, NAV-07D-26, NAV-07D-34, NAV-07D-37, NAV-07D-38, NAV-07D-39 | REQ-07D-76, REQ-07D-77, REQ-07D-78 | SC-07D-51, SC-07D-52 | EDGE-07D-26 | AC-07D-26 |
| IA-07D-27 | NAV-07D-04, NAV-07D-05, NAV-07D-06, NAV-07D-07, NAV-07D-09, NAV-07D-10, NAV-07D-11, NAV-07D-12, NAV-07D-13, NAV-07D-18, NAV-07D-19, NAV-07D-20, NAV-07D-22, NAV-07D-24, NAV-07D-26, NAV-07D-30, NAV-07D-31, NAV-07D-32, NAV-07D-34, NAV-07D-37 | REQ-07D-79, REQ-07D-80, REQ-07D-81 | SC-07D-53, SC-07D-54 | EDGE-07D-27 | AC-07D-27 |
| IA-07D-28 | NAV-07D-07, NAV-07D-09, NAV-07D-11, NAV-07D-12, NAV-07D-14, NAV-07D-18, NAV-07D-19, NAV-07D-20, NAV-07D-24, NAV-07D-26, NAV-07D-30, NAV-07D-33, NAV-07D-34, NAV-07D-37 | REQ-07D-82, REQ-07D-83, REQ-07D-84 | SC-07D-55, SC-07D-56 | EDGE-07D-28 | AC-07D-28 |
| IA-07D-29 | NAV-07D-04, NAV-07D-05, NAV-07D-07, NAV-07D-09, NAV-07D-20, NAV-07D-21, NAV-07D-22, NAV-07D-26, NAV-07D-30, NAV-07D-33, NAV-07D-34, NAV-07D-37 | REQ-07D-85, REQ-07D-86, REQ-07D-87 | SC-07D-57, SC-07D-58 | EDGE-07D-29 | AC-07D-29 |
| IA-07D-30 | NAV-07D-01, NAV-07D-03, NAV-07D-04, NAV-07D-05, NAV-07D-07, NAV-07D-09, NAV-07D-20, NAV-07D-23, NAV-07D-25, NAV-07D-26, NAV-07D-30, NAV-07D-31, NAV-07D-33, NAV-07D-35, NAV-07D-38, NAV-07D-39 | REQ-07D-88, REQ-07D-89, REQ-07D-90 | SC-07D-59, SC-07D-60 | EDGE-07D-30 | AC-07D-30 |

## 11. Ryzyka architektury i warunki dalszej walidacji

| Ryzyko projektowe (bez nowych ID domenowych) | Ograniczenie | Warunek późniejszego dowodu |
| --- | --- | --- |
| Rozbudowa menu przez katalog obiektów | Nawigacja według zadań, wspólne znaczenie miejsc | Próby odnajdywania zadań, także bez znajomości terminologii |
| Dominacja rywalizacji | Równorzędne cztery filary; neutralny Dzisiaj | Odnajdywalność każdego filaru, brak wymuszonej motywacji |
| Ujawnienie prywatnego PROGRESS | Własność, prawa i izolacja od operacji/publiczności | Negatywne ścieżki linków i raportów |
| Utrata praw w trakcie przejścia | Aktualne prawa przed odczytem i przed skutkiem | Próby utraty prawa, starego linku i zmiany A/B |
| Rozproszenie w RIDE | NOT-06C-18, minimum interakcji do faktycznego końca zapisu | Próby w ruchu i pauzie, słońce/noc, ograniczona uwaga, 07E/F |
| Fałszywy stan zapisu lub wyniku | Odrębne fakty, brak zastępowania zerem | Próby offline, odzyskiwania, braku HR i częściowego rezultatu |
| Dublowanie aktywności i skutków | Jedna Activity, odrębne kwalifikacje, bez automatycznych skutków nawigacji | Próby ponowienia, duplikatu i powrotu |
| Nieosiągalna pomoc lub prawa osoby | Niezależna droga, również zweryfikowana bez konta | Próby po odejściu, bez profilu/CONNECT i po utracie praw |
| Pomylenie kontekstu operacyjnego i osobistego | Jawny zakres i semantyka, urządzenie nie jest grantem | Próby wielu organizacji i złożonych zadań |
| Ukryte rozszerzenie MVP | CORE/CONNECT/COND/TARGET/BACKLOG odrębne | Kontrola każdej aktywnej powierzchni i sześciowarunkowej bramki |
| Niepełne źródła | SOURCE VERIFICATION INCOMPLETE, pełne AUTH NOT VERIFIED, GAP/BL OPEN | Kontrolowany diff; brak deklaracji regresji lub legalności bez dowodu |

Przyszłe warunki odbioru: 07E odwzorowuje wyłącznie zatwierdzone znaczenie miejsc, przejść i ograniczeń; 07F sprawdza odnajdywalność, dostępność, bezpieczeństwo i kompletność (bez progów narzuconych teraz). Product Definition Gate i audyt pozostają odrębne. Nie ustalać finalnego menu, układu, palety, typografii, prototypu, technologii routingu, mechanizmu przechowywania kontekstu ani progów użyteczności w tym wydaniu.

## 12. Bilans strukturalny i status

| Rejestr | Zakres | Liczba | Status |
| --- | --- | --- | --- |
| IA-07D | 01–30 | 30 | B APPROVED |
| NAV-07D | 01–39 | 39 | PROPOSED |
| REQ-07D | 01–90 | 90 | PROPOSED |
| SC-07D | 01–60 | 60 | PROPOSED / NOT RUN |
| EDGE-07D | 01–30 | 30 | PROPOSED / NOT RUN |
| AC-07D | 01–30 | 30 | PROPOSED / NOT RUN |
| Suma nowych ID dokumentacyjnych | bez MX, TASK/FLOW i przebiegów | 279 | do formalnego odbioru |
| MX-07D | 01–12 | 12 | PROPOSED |
| Przebiegi zintegrowane | bez nowych ID | 20 | NOT RUN |
| TASK/FLOW | 29+11 | 40 | mapowania PROPOSED |
| Formalny odbiór | 16 pozycji | 16 | 0/16 PENDING |

Decyzje autorskie w ramach mandatu: 39 logicznych miejsc docelowych wyprowadzonych z zadań, szczegółowe warunki wejścia i powrotu, 90 REQ, 60 SC, 30 EDGE, 30 AC, 20 przebiegów i 12 MX, klasyfikacja D/I/O dla 07D. Nazwy i liczebność katalogu NAV nie są liczbą finalnych ekranów. Mapowania 228 REQ są rodzinne, a 101 decyzji polityk przechodzą przez istniejące powiązania AC-06F; nie deklaruje się indywidualnej regresji wszystkich wcześniejszych wymagań. Wcześniejsze dokumenty nie zostały zmienione. Branch/PR/HEAD SHA/CI UNVERIFIED; audyt NOT STARTED; kod/migracje/PR/rozszerzenia MVP/nowe obiekty/role/kompetencje/relacje/kardynalności = 0. Status 07D otwarty, 07E ON HOLD.

## 13. Protokół formalnego odbioru — 0/16 PENDING

1. [ ] 30 decyzji IA B i mandat, pierwszeństwo źródeł oraz granica MVP. **PENDING**
2. [ ] 39 NAV, logiczne grupowanie, hierarchia i brak utożsamienia z finalnymi ekranami. **PENDING**
3. [ ] 40/40 TASK → FLOW → NAV, warunki wejścia, rezultaty i wyjątki; 29+11. **PENDING**
4. [ ] 17 PER, 12 CTX i 9 IF, bez nowych ról i kompetencji. **PENDING**
5. [ ] PERSONAL, neutralny Dzisiaj, pięć głównych miejsc, bezpośredni start i przewidywalny powrót. **PENDING**
6. [ ] RIDE, rzeczywisty zapis, pomiary, NOT-06C-18, pauza, odzyskiwanie i zakończenie; bez rozpraszania. **PENDING**
7. [ ] Cztery równorzędne filary, jedna Activity, odrębne kwalifikacje i prywatny PROGRESS. **PENDING**
8. [ ] Organizacje, programy, niezależne członkostwo i uczestnictwo, historyczna reprezentacja. **PENDING**
9. [ ] OPERATIONS, aktualny zakres i prawa, izolacja, utrata kompetencji, brak przeniesienia skutków. **PENDING**
10. [ ] Prawa osoby, pomoc, komunikaty, bezpieczeństwo odnośników, prywatność i cztery osie PRIV. **PENDING**
11. [ ] Stopniowe ujawnianie, dostępność, mobile-first/desktop-first, jedna tożsamość o dwóch natężeniach. **PENDING**
12. [ ] 90 REQ, 60 SC, 30 EDGE, 30 AC oraz 20 przebiegów, rozróżnienie PASS/FAIL/BLOCKED/NOT RUN. **PENDING**
13. [ ] 12 MX; rozliczenie 76 wcześniejszych decyzji i 228 REQ na poziomie rodziny, 101 decyzji i 32 AC-06F według D/I/O; brak deklaracji pełnego AUTH/regresji. **PENDING**
14. [ ] Zachowanie wszystkich wcześniejszych wymagań, rejestrów, macierzy, relacji i kardynalności, ryzyk, blockerów i bramek. **PENDING**
15. [ ] SOURCE VERIFICATION INCOMPLETE, GAP-05F-12 i BL-06 OPEN, jawne poziomy dowodów, brak nowego SHA/BYTE źródeł. **PENDING**
16. [ ] Bez nowych ról, kompetencji i obiektów, bez zmian MVP, audytu, kodu, migracji, PR, finalnych ekranów i rozpoczęcia 07E; osobne formalne zamknięcie dopiero po odbiorze. **PENDING**

Uwagi właściciela do specyfikacji: oczekiwane. Po odrębnym formalnym odbiorze przygotować fizyczny MASTER STATE v2.19 z pełnym niezmienionym załącznikiem 07D i sprawdzić jego SHA oraz BYTE MATCH. Nie robić tego w obecnym kroku. Nie rozpoczynać 07E.


<!-- END IMMUTABLE PRODUCT-07D v0.1 -->
