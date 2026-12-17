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

### Karta A · E5.10 R1 A · przed wykonaniem

Cel — nowa i powracająca osoba bez potwierdzonej sesji wybiera od razu Utwórz konto lub Mam już konto. Wyjściem jest jawna granica B lub C i powrót. Bez formularzy, konta demo, weryfikacji, dokumentów, operacji, Dzisiaj ani zmiany PERSONAL/RIDE. Pierwowzór pozostaje w handoff/4VELO.

Podstawa — START i PROMPT, Kontrola, README, sześć CSV, E2 209–212, 686/707/709, 731, 858–863 i 949, freeze i odbiór 03.6, XL, first.js 81–108 oraz trzy dokumenty acb6bd0 z kroku 0. H-P1/4/11/13 i H-X1/3/4/5. TASK-07A-01, FLOW-07B-01, NAV-07D-02 z 23 i 25. Zależności 01, FLOW 27/29 i warunki H-P12 poza próbą. Demo po 1500 ms sprzeczne z brakiem potwierdzenia. Macierz i playbook wymagają obu dróg, przykłady API nie rozstrzygają pól ani tenant_id. Braki źródłowe z kroku 0 pozostają.

1. PNG powitania i przejścia do obu granic, cofnięcie, brak automatycznego sukcesu i danych prywatnych (REQ-07B-03).
2. Opcjonalny przewodnik z czterema równymi przykładami i prywatnym PROGRESS (01–02). Pominięcie, przerwanie, odświeżenie i świadome wznowienie bez blokowania wyboru, także przy niedostępnej pamięci bezpieczny start (16–18). Aktualne warunki i przerwanie operacji w D/E.
3. Niezależne pomoc i prawa bez konta z powrotem, bez wysyłki lub obietnic (REQ-07D-78 częściowo).
4. DS-07E-26–30. Inspekcja i testy 320/360/390/430/454, większy tekst, klawiatura i fokus, cele dotykowe obu dłoni, brak zależności od ruchu i wibracji. Usterki blokujące przejścia wymagają poprawy i powtórki. Sprzęt i odbiór osobno.

### E5.10 R1 A · wynik do odbioru

1. previews/A.png oraz 320- i 390-home, B, C. Oba cele widoczne od razu. Osobne granice z powrotem i tekstem o braku skutku. Po 1650 ms obie pozostają otwarte. Brak timerów, API i ścieżki do PERSONAL.
2. tour i p0–p3. Równe karty, prywatny PROGRESS. Przerwanie zachowuje ostatni temat w karcie, odświeżenie pokazuje wybór, wznowienie jest jawne. Pominięcie usuwa wskazówkę. Licznik obejrzanych tematów trwa do przeładowania. Przy blokadzie pamięci powraca bezpieczny start. Operacje i aktualizacja warunków nadal poza A.
3. help i rights opisują wejścia i ograniczenia bez wysyłki. REQ-07D-78 pozostaje otwarte do potwierdzenia drogi weryfikacji.
4. Ocena — główne wejście wyróżnia złoty gradient, drugie zachowuje rozmiar i ma własne obramowanie. Sterowanie centralne dla obu dłoni, odsyłacze pomocnicze niżej, cele min. 48 px wysokości. Przy 320 × 640 lista przekraczała wysokość o 8 px, strzałki były przycięte i sugerowały akcję na ilustracji. Skorygowano odstępy, kadry i kierunek powrotu. Powtórka w Chromium na rozpakowanym ZIP przez HTTP, tests/check.py i tests/results.txt. Dziesięć widoków na każdej szerokości, brak przepełnienia w poziomie, dodatkowo wybrane ścieżki z tekstem 200% (przewijanie pionowe). Tab, Enter, Escape, przywracanie fokusu, symulowany dotyk i redukcja ruchu. Podstawowy tekst #171d21 na jasnym ivory. Bez pełnego audytu WCAG, czytnika, urządzeń i oceny fizycznego zasięgu. Brak ruchu i wibracji w A. Ustawienia XL zachowane w bazie. file:// blokowane w środowisku testowym. Serwer odnotował brak opcjonalnej favicon.

Stan — czeka na wyraźny odbiór A. Wersja bazowa handoff/4VELO bez zmian. B–F i E5.11 nie rozpoczęte w tej iteracji. Bez odbioru formalnego i zmian bramek.

### Organizacja projektu w Git · #423

Decyzja właściciela — praca bezpośrednio na design/423-first-run. Dokumentacja E5 wraz z inwentarzem i rejestrami jest publiczna. ZIP z 4f70831 pozostaje źródłem historycznym. Od tej zmiany dostawy opieramy na commitach, widokach PNG i działającym podglądzie. ZIP tylko na życzenie.

Zakres — indeks projektu, komplet kontroli E5, działająca próbka A i jej testy, powiązanie ze źródłami oraz historią. Wcześniejsze ścieżki prototype/, previews/ i tests/ dla R1 odpowiadają [katalogowi R1](../../prototypes/e5-10/r1/), jego previews/ i tests/. Baza E5.10 pozostaje w katalogu nadrzędnym. Zachowujemy ALPINE IVORY, wcześniejsze decyzje i formalne bramki. Zmiana organizacji plików nie jest odbiorem A ani zmianą obecnego kontraktu UI aplikacji.

Kontrole — porównanie danych CSV, kompletności źródeł i plików na gałęzi, guardy dokumentacji, próba Chromium z katalogu repo. Bez wdrożenia, PR, usuwania starego interfejsu i zmian kodu aplikacji.

Właściciel rozszerzył zgodę na publikację całego przekazanego projektu, w tym FIG i źródeł. [Historia](../history/) obejmuje 487 plików z manifestu oraz SHA256.txt. Aktywny prototyp R1 z repo przeszedł test Chromium przy 320, 360, 390, 430 i 454 px. Potwierdzono zgodność danych sześciu rejestrów z dostawą A. Bez zmian statusu odbioru. Historyczne polecenia tworzenia ZIP i ograniczenia publikacji tej dostawy zastępuje niniejsza decyzja.


### Synchronizacja źródeł produktowych · 2026-12-15 · #423

Dołączono [pełny MASTER STATE v2.19 i samodzielny PRODUCT-07D v0.1](../sources/product-definition/) z zachowaniem bajtów. Suma SHA-256 obu plików zgadza się z zapisami formalnego zamknięcia; pełny załącznik A wyodrębniony według znacznika i reguły separatora z v2.19 jest bajtowo zgodny z osobnym plikiem 07D. Archiwum historyczne i jego manifest pozostawiono bez zmian.

To porządek w źródłach, nie odbiór A ani rozpoczęcie B, nie zamyka też luk dotyczących wcześniejszych etapów. B pozostaje wstrzymany; E5 i PRODUCT-07E bez zmian formalnie 0/20, SOURCE VERIFICATION INCOMPLETE, GAP-05F-12 i BL-06 OPEN. Prototyp R1 A, sześć rejestrów CSV, FIG i `mobile/` niezmienione.

### E5.10 R1 A · odbiór właściciela · 2026-12-15

**Decyzja:** właściciel przyjął punkt A do MVP: powitanie ALPINE IVORY, dwie drogi dostępu („Utwórz konto” i „Mam już konto”), opcjonalny przewodnik oraz odrębne wejścia do pomocy i praw osoby. Przyjęty jest [istniejący prototyp R1 A](../../prototypes/e5-10/r1/) i jego [plansza wynikowa](../../prototypes/e5-10/r1/previews/A.png), nie wdrożenie w `mobile/`.

**Zakres dowodu:** przegląd i testy opisane w sekcji wyniku A pozostają przypisane do odpowiednich przypadków. Odbiór nie oznacza działającej rejestracji, logowania, weryfikacji ani wysyłki, nie zamyka REQ-07D-78 i nie potwierdza pełnego FLOW-07B-01. Próba na fizycznym telefonie i z czytnikiem pozostaje otwarta. E5 i PRODUCT-07E pozostają w toku; formalny odbiór 0/20 i wszystkie istniejące bramki bez zmian. B pozostaje wstrzymany; żadnych zmian prototypu, FIG, kodu aplikacji ani historycznych dowodów.

#### B · ustalenia wejściowe — odczyt, nie rozpoczęcie

- Karta B i REQ-07B-04–06 zachowują konto bez obowiązkowego klubu, persony, profilu sportowego, CONNECT i opcjonalnych zgód. Warunki i zgody jako własna karta D, logowanie i odzyskiwanie jako C. Dla B nie dopisywać pól z makiety ani wnioskować o polityce prawnej z istniejącego kodu.
- W sprawdzonym kodzie produkcyjnym tej gałęzi formularz mobilny żąda nazwy użytkownika, e-maila, hasła i powtórzenia hasła. Payload zawiera jedynie username, email i password; powtórzenie nie trafia do API. Typ współdzielony zawiera opcjonalne tenant_id, ale builder mobilny go nie wysyła, a serwerowy RegisterSerializer nie ma go w polach. Rozdzielić rzeczywistą obowiązkowość e-maila po stronie UI i serwera; nie przenosić automatycznie wymagań starego interfejsu do definicji produktu.
- Najważniejszy przypadek do planu: serwer tworzy konto (201), ale następujące po nim logowanie lub pobranie profilu nie kończy się powodzeniem. Nie ogłaszać dostępu ani nie wysyłać automatycznie ponownie tworzenia konta. Przewidzieć też nieznany skutek po przerwanym żądaniu, walidację, duplikat, dostępność akcji powrotu oraz brak otwarcia Dzisiaj bez potwierdzonego dostępu.
- Gdy właściciel odblokuje B: najpierw plan z mapowaniem do REQ-07B-04–06, zwięzłym kontraktem API i osobnym rozpisaniem stanu „konto utworzone, dostęp jeszcze niepotwierdzony”. Dopiero potem ekrany i dowody według bramek E5. Ten odczyt nie jest zmianą reguł ani rozstrzygnięciem błędu technicznego.

#### B · przypadki graniczne i oczekiwane wyniki · 2026-12-15

Reguły pochodzą z REQ-07B-04–06, AC-07B-02 i [rejestru stanów](Stany.csv). Poniższe wyniki to kryteria przyszłej weryfikacji, nie nowa polityka, odbiór ani dowód działania.

| Przypadek | Oczekiwane zachowanie | Co ma wykazać test |
| --- | --- | --- |
| B-01 · Serwer potwierdził utworzenie konta, ale logowanie nie powiodło się | Pokaż „Konto utworzone. Nie udało się zalogować.” Zaproponuj „Przejdź do logowania” (C), nie kolejną rejestrację. | Jeden POST rejestracji, brak dostępu do Dzisiaj; akcja przejścia nie ponawia POST. |
| B-02 · Konto potwierdzone, token otrzymany, ale profilu nie udało się pobrać | Konto pozostaje utworzone, dostęp nadal niepotwierdzony. Nie przechodź do Dzisiaj z samym tokenem. | Po błędzie i po restarcie brak dostępu bez pomyślnie zweryfikowanego profilu. Sprawdź cykl zapisu i czyszczenia sesji, nie tylko tekst komunikatu. |
| B-03 · Po wysłaniu rejestracji brak odpowiedzi, np. timeout | Pokaż „Nie udało się potwierdzić, czy konto zostało utworzone.” Nie ogłaszaj sukcesu ani odmowy. Daj przejść do logowania, nie ponawiaj rejestracji w tle. | Ten sam wynik UI niezależnie od tego, czy serwer przed zerwaniem zapisał konto. Brak automatycznego drugiego POST. |
| B-04 · Dwa szybkie kliknięcia podczas rejestracji | Jedna trwająca operacja dla jednego wysłania; stan oczekiwania pozostaje widoczny. | Dwa wejścia zanim przyjdzie odpowiedź → jeden POST; nie uznawać samego przyciemnienia przycisku za dowód. |
| B-05 · Serwer jednoznacznie odrzucił dane przy walidacji | Pokaż błąd pola, jeśli API go wskazuje, albo bezpieczny komunikat ogólny. Pozwól świadomie poprawić dane i wysłać ponownie. | Brak sukcesu i dostępu; wskazany błąd nie ginie dla czytnika, a korekta jest dostępna. |

**Ślad w kodzie:** [authSession.ts:26–43](../../../../mobile/src/services/authSession.ts#L26-L43) rozdziela utworzenie konta, logowanie i pobranie profilu, a token zapisuje przed pobraniem profilu. [useAuthSession.ts:232–264](../../../../mobile/src/bootstrap/useAuthSession.ts#L232-L264) obejmuje tę sekwencję wspólną obsługą błędu. To wskazuje, gdzie rozdzielić wyniki; nie potwierdza błędu w działającej aplikacji ani jego naprawy. Nie dodajemy pól lub nowej polityki ponawiania po nieznanym wyniku.

**Proces:** dla kolejnych przypadków zapisać źródło, oczekiwane zachowanie i sposób weryfikacji. Jeśli rozwiązanie zmienia zatwierdzoną regułę, oznaczyć je jako decyzję do odbioru, nie jako już obowiązującą. B pozostaje wstrzymany na poziomie prototypu i implementacji. Po odblokowaniu te przypadki wchodzą do planu B; testy wykonawcze są jeszcze niewykonane.

### E5.10 R1 B · plan przed wykonaniem · 2026-12-15

**Zakres:** właściciel polecił kontynuację MVP po opisaniu przypadków brzegowych. Zdejmujemy STOP wyłącznie z B. Próbka zaczyna się na zaakceptowanym powitaniu A i prowadzi do formularza konta. Zachowujemy oryginalną A w katalogu r1; rozszerzenie w osobnym katalogu. C (logowanie/odzysk), D (warunki/zgody) i Dzisiaj pozostają granicami. Nie zmieniamy FIG, historii, backendu ani mobile.

**Podstawa:** H-P1/H-P11, NAV-07D-02, część FLOW-07B-01, REQ-07B-04–06, AC-07B-02, [Stany](Stany.csv). Formularz odzwierciedla cztery pola istniejącego UI: nazwa użytkownika, e-mail, hasło, powtórzenie hasła; powtórzenie nie wchodzi do payloadu. Nie dokładamy klubu, persony, profilu sportowego, CONNECT ani zgód. Wymogi D i wynik API tylko jako jawne dane testowe; nie wnioskujemy o tym, kiedy wolno wysłać rzeczywistą rejestrację.

**Weryfikacja:** przypadki B-01–B-05, poprawne dane, powrót, brak prawdziwego API i brak dostępu do PERSONAL. Osobne scenariusze testowe z ustalonym wynikiem zamiast prawdziwych danych. Dowód: asercje zachowania formularza, kontrola widoków 320/390/454 px, klawiatury, fokusu i powiększenia, PNG oraz próba na fizycznym telefonie odrębnie. Brak dowodu pozostaje jawny. Po pokazaniu B czekamy na odbiór przed C. Formalne bramki bez zmian.

### E5.10 R1 B · wynik do odbioru · 2026-12-15

- [Działająca próbka w repo](../../prototypes/e5-10/r1-b/) używa zasobów i stylów zatwierdzonego A. [Formularz](../../prototypes/e5-10/r1-b/previews/390-form.png), [konto utworzone bez logowania](../../prototypes/e5-10/r1-b/previews/390-login.png), [nieznany wynik](../../prototypes/e5-10/r1-b/previews/390-timeout.png). Wyjście do C pokazuje granicę, nie realizuje logowania.
- [Testy logiki](../../prototypes/e5-10/r1-b/tests/test-registration.cjs): częściowy wynik, wyjątek transportu, pojedyncza próba przy dwukliku i korekta danych po odrzuceniu; cztery grupy asercji. [Test Chromium](../../prototypes/e5-10/r1-b/tests/check.py): pięć wyników na każdej z trzech szerokości, fokus, powrót klawiaturą, wygląd przy 200% tekstu formularza, brak błędów JS i brak ruchu poza lokalnymi GET zasobów. Bez prawdziwej rejestracji, przejścia do PERSONAL, C i D.
- Przegląd wizualny: skrócono informację testową, żeby szybciej dojść do formularza przy wąskim ekranie. Po poprawce ponowiono testy. Stan niepotwierdzony nie wygląda jak sukces; w wariantach B-01–03 formularz nie jest ponownie dostępny w tej próbie.
- Dopisano osobną kolumnę dowodów B w sześciu rejestrach. Poprzednie pola i decyzje bez zmian. Sprzęt, czytnik, połączenie z API, polityka ponawiania po nieznanym wyniku i pełny FLOW-07B-01 nadal niezweryfikowane. B oczekuje na odbiór właściciela. C nie rozpoczęto; bramki formalne bez zmian.

### E5.10 R1 B · odbiór właściciela · 2026-12-15

Właściciel przyjął prototyp B i zlecił C. Odbiór dotyczy próbki i wykazanych symulacji, nie rejestracji produkcyjnej ani formalnych bramek. A i B pozostają niezmienione.

### E5.10 R1 C · plan przed wykonaniem · 2026-12-15

**Zakres i źródła:** karta C, H-P1/H-P11, NAV-07D-02, część FLOW-07B-01, [Stany](Stany.csv). Start z A „Mam już konto” i z częściowych wyników B. Zachować identyfikator i hasło bez wymuszania klubu. Nie obiecujemy obsługi wszystkich formatów identyfikatora: aktualny interfejs przyjmuje pole e-mail, klient wysyła wartość jako username, a pełny kontrakt produkcyjny nie jest tu weryfikowany. [API](../../../pl/API.md) rozdziela żądanie resetu i potwierdzenie zmiany; [backend](../../../../backend/users/views.py#L67-L118) nie rozróżnia w zwykłej odpowiedzi, czy konto istnieje. C pokazuje te stany na fikcyjnych danych, bez wysyłania e-maila, zewnętrznych dostawców OAuth, zapisu sesji i bez D/Dzisiaj. Przypadek ważnej sesji stanowi granicę dalszej weryfikacji warunków.

**Testy:** C-01 poprawne dane i potwierdzony profil bez otwarcia Dzisiaj; C-02 złe dane bez ujawniania, czy konto istnieje, oraz możliwość korekty; C-03 brak sieci/odpowiedzi bez deklaracji odmowy; C-04 sesja wygasła i jawne ponowne logowanie bez kasowania danych; C-05 żądanie resetu z takim samym tekstem dla istniejącego i nieistniejącego adresu, brak deklaracji dostarczenia; C-06 link nieważny lub wygasły daje powrót do żądania, a potwierdzona zmiana prowadzi do logowania bez auto-loginu. Dwuklik w trakcie, klawiatura/fokus, 320/390/454 px, 200% tekstu, granica B→C. Dowody z Chromium i PNG; urządzenie, czytnik, API i OAuth osobno. Po pokazaniu C czekamy na odbiór.

### E5.10 R1 C · wynik do odbioru · 2026-12-15

- [Próbka C](../../prototypes/e5-10/r1-c/) zachowuje wygląd A/B. [Logowanie](../../prototypes/e5-10/r1-c/previews/390-login.png), [niepotwierdzona próba](../../prototypes/e5-10/r1-c/previews/390-no-response.png) i [widok resetu](../../prototypes/e5-10/r1-c/previews/390-reset.png). Ścieżka odzyskania jest odrębna, a retest zawiera powrót z B bez przenoszenia danych formularza.
- [Chromium](../../prototypes/e5-10/r1-c/tests/check.py): C-01–C-06 na 320, 390 i 454 px, próba z niepotwierdzonym profilem, podwójne wysłanie, klawiatura i fokus, formularz przy tekście 200%. Identyczny komunikat resetu dla dwóch fikcyjnych adresów. Brak ruchu poza GET do lokalnego serwera. Stan sesji wygasłej i reset są wyłącznie symulowane.
- Potwierdzona sesja zatrzymuje się przed D; nie udaje dostępu do aplikacji. Błąd sieci lub profilu jest odrębny od błędnych danych. Przebieg zewnętrzny OAuth, trwałość sesji i danych na prawdziwym urządzeniu, czytnik, API i dostarczanie wiadomości pozostają otwarte. Brak zmian A/B, FIG, historii, backendu i `mobile/`. Formalne bramki bez zmian; C oczekuje na odbiór, D nie rozpoczęto.

### E5.10 R1 C · odbiór właściciela · 2026-12-15

Właściciel przyjął prototyp C i zlecił D. Odbiór dotyczy próbki, nie produkcyjnego logowania, resetu ani formalnych bramek. A–C pozostają niezmienione.

### E5.10 R1 D · plan przed wykonaniem · 2026-12-15

**Zakres i źródła:** karta D, H-P1/H-P11/H-P12, NAV-07D-02 i częściowo 21, FLOW-07B-01, REQ-07B-04–06, 17 i 23, SC-07B-03/04, EDGE-07B-02, [Stany](Stany.csv). Start za potwierdzoną sesją w C; D rozróżnia informację, wymagany dokument z wersją i dobrowolny wybór. Wymagany dokument i cel opcjonalny są jawnie przykładowe, nie stanowią prawa, nowej zgody ani decyzji o tym, gdzie produkcyjnie następuje rejestracja i zapis akceptacji. Próbka nie wchodzi do Dzisiaj; wskazuje granicę CORE tylko po potwierdzeniu aktualnej wymaganej akceptacji. E (przerwana operacja) osobno.

**Próby:** D-01 sam odczyt dokumentu nie akceptuje; D-02 odmowa wymaganych warunków nie kończy kroku, daje powrót bez sugestii usunięcia konta; D-03 brak dobrowolnej zgody nie blokuje granicy CORE, a oba wybory są rozdzielone; D-04 zmiana wersji między wyborem a potwierdzeniem czyści stary wybór i pokazuje aktualny dokument; D-05 przy nieznanym skutku nie ogłaszaj przyjęcia, osobno sprawdź status bez ponownego wysłania; D-06 dwuklik, fokus, klawiatura i tekst 200%, 320/390/454 px. Nie wysyłamy ani nie zapisujemy prawdziwych danych. Sprzęt, czytnik, API i finalna treść prawna poza dowodem. Po pokazaniu D czekamy na odbiór przed E.

### E5.10 R1 D · wynik do odbioru · 2026-12-15

- [Próbka D](../../prototypes/e5-10/r1-d/) pokazuje osobno [warunki wymagane](../../prototypes/e5-10/r1-d/previews/390-required.png), [dobrowolny wybór](../../prototypes/e5-10/r1-d/previews/390-optional.png) i [zmianę wersji](../../prototypes/e5-10/r1-d/previews/390-version.png). Sam odczyt nie zaznacza pola, a odmowa warunków pozwala wrócić bez zmiany konta. Odmowa lub pominięcie zgody dobrowolnej nie blokuje rezultatu próby.
- [Chromium](../../prototypes/e5-10/r1-d/tests/check.py): D-01–D-06 na 320, 390 i 454 px, klawiatura, fokus, tekst 200%, granica C→D, brak POST i ruchu zewnętrznego. Po zmianie wersji stare zaznaczenie nie przechodzi na aktualny dokument; przy niepotwierdzonym wyniku dostępny jest odczyt statusu zamiast ponownego potwierdzenia. Dopisano częściowe dowody w rejestrach.
- Po przeglądzie odróżniono wyłączony przycisk od aktywnego kolorem i brakiem cienia, dodano odstęp pod statusem i uproszczono treść wyniku. Ponowiono próbę Chromium.
- Bez produkcyjnej treści prawnej, sesji, API, trwałej historii zgód i dowodu na fizycznym telefonie lub czytniku. Granica CORE nie otwiera Dzisiaj. A–C, FIG, historia, backend i `mobile/` bez zmian. Formalne bramki bez zmian; D oczekuje na odbiór, E nie rozpoczęto.

### E5.10 R1 D · odbiór właściciela · 2026-12-15

Właściciel przyjął prototyp D i zlecił E. Odbiór dotyczy próbki, nie treści prawnej, trwałego zapisu i formalnych bramek. A–D pozostają niezmienione.

### E5.10 R1 E · plan przed wykonaniem · 2026-12-15

**Zakres i źródła:** karta E, H-P1/H-P11/H-X3, NAV-07D-02, część FLOW-07B-01, REQ-07B-16–18, SC-07B-11/12, EDGE-07B-06, AC-07B-06 oraz [Stany](Stany.csv). Osobna próbka zachowuje wznowienie opcjonalnego przewodnika z A i odróżnia je od przerwanej testowej akceptacji D. Bez powtórnego przechodzenia przewodnika. Wznowienie sprawdzania operacji prowadzi przez potwierdzenie sesji z C. W sesji karty można zachować wyłącznie fikcyjny znacznik przerwania, nie dane konta, zgodę ani wynik. Backend, FIG, archiwum i A–D bez zmian.

**Próby:** E-01 przerwij przewodnik, przeładuj, wznów ten sam temat świadomie; E-02 pomiń przewodnik bez blokowania wejścia do konta; E-03 przerwij próbę D przed odpowiedzią, po przeładowaniu zobacz osobny powrót i brak automatycznego sukcesu lub ponowienia; E-04 kontrola zwraca oczekiwanie albo potwierdzenie tylko bieżącej wersji, bez ponownego wysłania; E-05 po zmianie wersji pokaż aktualny dokument z niezaznaczonym polem; E-06 przy niedostępnej pamięci nie obiecuj wznowienia i nie symuluj wysłania bez znacznika. Chromium na 320/390/454 px, klawiatura i tekst 200%, PNG. Współbieżność realnego API, rewalidacja prawdziwej sesji, urządzenie i czytnik pozostają do sprawdzenia. Po pokazaniu E czekać na decyzję.

### E5.10 R1 E · wynik techniczny · 2026-12-15

- [Próbka E](../../prototypes/e5-10/r1-e/) oddziela [powrót do tematu przewodnika](../../prototypes/e5-10/r1-e/previews/390-guide.png) od [sprawdzenia przerwanej operacji](../../prototypes/e5-10/r1-e/previews/390-recovery.png). Po przeładowaniu karty nie ma automatycznego sukcesu, ponowienia ani samego dostępu. Przy wygasłej sesji najpierw powrót do logowania. [Aktualny dokument](../../prototypes/e5-10/r1-e/previews/390-current.png) po zmianie wersji pokazuje nowe niezaznaczone pole.
- [Chromium](../../prototypes/e5-10/r1-e/tests/check.py): E-01–E-06, jawne przerwanie i twarde odświeżenie, ważna i wygasła sesja, brak pamięci, klawiatura i tekst 200%. Po przeglądzie skrócono nagłówek powrotu, wskazano wprost brak potwierdzenia zapisu warunków i ponowiono próbę na 320, 360, 390, 430 i 454 px. Brak POST i ruchu zewnętrznego.
- Marker dotyczy tej samej karty i nie zawiera danych, zgody ani wyniku. Nie zweryfikowano zamknięcia karty, prawdziwego API i rewalidacji sesji, czytnika ani telefonu. A–D i kod aplikacji bez zmian.
- Właściciel polecił samodzielnie sprawdzać dalsze punkty i powtarzać testy. Dalsza weryfikacja techniczna nie jest odbiorem E przez właściciela, nie zastępuje formalnych bramek i nie rozszerza MVP.

### E5.10 R1 F · plan przed wykonaniem · 2026-12-15

**Zakres i źródła:** karta F, H-P1/H-P4/H-P2/H-R1, NAV-07D-01–03 i 07, FLOW-07B-01, REQ-07B-13–15 oraz REQ-07D-07–09. [Wygląd pustego Dzisiaj](../history/4VELO/previews/390today.png) jest wizualnym źródłem: ALPINE IVORY, ilustracja kolarza, wyraźne rozpoczęcie jazdy, prawdziwy brak historii w nowym koncie i równorzędne filary. Implementujemy działające kontrolki, nie zrzut jako ekran. Jako pierwszą czynność da się wybrać przygotowanie jazdy lub historię. Filary pozostają równorzędne; w próbce inne nawigacje kończą się jawnie na swojej granicy. Bez zapisu jazdy, feedu, rankingu, nowych mechanik lub prawdziwych danych.

**Próby:** F-01 nowa osoba A→B→D→Dzisiaj, bez dobrowolnej zgody i bez przewodnika; F-02 powracająca osoba z testową sesją i aktualnymi warunkami zachowuje jedną wyraźnie oznaczoną pozycję testową; F-03 nieudany dostęp, niepotwierdzony zapis, odmowa i zmiana wersji nie udają wejścia; F-04 historia lub przygotowanie jazdy jako pierwsza czynność, jawny powrót bez uruchomienia zapisu; F-05 pełna ścieżka odzyskania E przez potwierdzenie bieżącej wersji i dalej do Dzisiaj. Przegląd wyglądu i powtórka Chromium na 320/360/390/430/454 px, klawiatura i tekst 200%. To techniczna weryfikacja A–F, nie odbiór właściciela, nie pełne E5.11 i nie dowód w aplikacji.

### E5.10 R1 F · wynik techniczny · 2026-12-15

- [Zintegrowana próbka](../../prototypes/e5-10/r1-f/) łączy A–F. [Nowa osoba](../../prototypes/e5-10/r1-f/previews/390-new.png) przechodzi z rejestracji do symulowanych warunków i może pominąć opcjonalną zgodę. [Powracająca osoba](../../prototypes/e5-10/r1-f/previews/390-returning.png) w potwierdzonym scenariuszu ma ten sam testowy wpis historii. Wygaśnięcie sesji, odmowa, nieznany stan i nowa wersja nie otwierają Dzisiaj. Przerwaną akceptację można sprawdzić, nie wysyłając jej ponownie.
- „Rozpocznij jazdę” prowadzi do [granicy przygotowania](../../prototypes/e5-10/r1-f/previews/390-ride-boundary.png), nie tworzy zapisu. Alternatywą jest historia, filary pozostają równorzędne. Wykorzystano istniejące logo, ilustrację i font; na końcu poprawiono etykiety nawigacji, ich miejsce na wąskim ekranie i wyróżnienie akcji jazdy. Zrzut oryginału nie jest w aplikacji.
- [Chromium](../../prototypes/e5-10/r1-f/tests/check.py): F-01–F-05, klawiatura i tekst 200%, 320/360/390/430/454 px. Po przeglądzie ponowiono próbę. Brak ruchu zewnętrznego i zapisu aktywności. FIG, historia, A–E i `mobile/` niezmienione.

#### Granica wyniku i następna weryfikacja

E5.10 obejmuje działającą próbkę pierwszego uruchomienia A–F, a nie działający produkt. A–D odebrane jako próbki, E–F dowód techniczny bez automatycznego odbioru właściciela. Nie przenosimy tego wyniku na konto w API, OAuth, reset e-mail, prawnie obowiązujące dokumenty, prawdziwą rewalidację, GPS, zapis jazdy ani czytnik i telefon. Pełny FLOW-07B-01, REQ-07D-78 i wszystkie szersze bramki pozostają otwarte. Odbiór formalny 0/20, E6–E8, PRODUCT-07F i 08 bez zmian.

Następny dowód potrzebny do pilotażu Grupetto: porównać E5.10 z macierzą E5 i prawdziwymi możliwościami `mobile/`, oddzielnie dla zawodnika i organizatora. Dla zawodnika pierwsza ścieżka do wykazania to potwierdzona sesja → Dzisiaj → przygotowanie → jedna krótka jazda → zakończenie → widoczny zapis po restarcie na telefonie. Dla organizatora potrzebny jest odrębny przebieg z prawami i właściwym zakresem. To kolejność sprawdzenia, nie nowy zakres, rozpoczęcie E5.11 ani zgoda na usuwanie starej aplikacji.

#### Przegląd techniczny przed dowodem z telefonu · 2026-12-15

Odczyt kodu z `main` `8adaa9be61d2de50c398760e422a3d65ce572543`, bez zmian w aplikacji, bez kompilacji i bez E5.11. Porównano rozdzielenie wyników z prototypem i wejścia do rzeczywistej jazdy.

| Wycinek | Co da się wykorzystać | Co musi wykazać test |
| --- | --- | --- |
| Konto i dostęp | [Serwis sesji](https://github.com/karnalooch/stunning-pancake/blob/8adaa9be61d2de50c398760e422a3d65ce572543/mobile/src/services/authSession.ts#L26-L43) rozdziela wywołania rejestracji, logowania i profilu, ale zwraca ich wynik jako jedną ścieżkę. Token jest zapisywany przed pobraniem profilu. | Osobno potwierdzić fakt utworzenia i dostęp. Sprawdzić stan przy błędzie profilu i po ponownym uruchomieniu, bez powtórnego POST. Odczyt nie dowodzi regresji na telefonie. |
| Jedna jazda | [Nawigacja](https://github.com/karnalooch/stunning-pancake/blob/8adaa9be61d2de50c398760e422a3d65ce572543/mobile/src/bootstrap/NavigationShell.tsx#L125-L186) ma osobne przygotowanie i akcję startu. [Cykl jazdy](https://github.com/karnalooch/stunning-pancake/blob/8adaa9be61d2de50c398760e422a3d65ce572543/mobile/src/bootstrap/useRideLifecycle.ts#L250-L311) rozróżnia finalizację i oczekujące wysłanie. | Użyć tych punktów wejścia przed decyzją o wymianie UI. Dowód na sprzęcie: start jednej sesji, pauza, koniec, dokładnie jeden wynik widoczny po restarcie i rozróżnienie zapisu lokalnego od synchronizacji. |
| Ponowienie | [Test kolejki](https://github.com/karnalooch/stunning-pancake/blob/8adaa9be61d2de50c398760e422a3d65ce572543/mobile/__tests__/services/gpsActivityQueue.test.ts#L1-L40) sprawdza kolejność partii dla jednej aktywności, nie całą drogę zapisu po restarcie. | Raport z kolejki nie zastępuje testu utrwalenia trasy ani braku duplikatu po przerwaniu sieci. |

Stan: F zaliczone jako symulacja, żaden wiersz powyżej nie ma dowodu wykonawczego na rzeczywistym urządzeniu. Nie usuwać starego UI ani nie ogłaszać gotowości do pilotażu z samego wyniku HTML. Kolejność dowodów: przejazd zawodnika na dokładnym buildzie, potem przebieg organizatora w dozwolonej roli; formalne bramki i zakres bez zmian.

### Kandydat całego MVP do testów · cel dostawy · 2026-12-15

Właściciel doprecyzował, że celem jest **jedna spójna wersja całego zatwierdzonego MVP do testów**, nie APK jednego ekranu, makieta ani stary build. Wynik do oddania: instalowalny Android z ALPINE IVORY, działające środowisko testowe z API i stanowisko organizatora zgodne z desktop-first OPERATIONS. To jedna wersja testowa usługi, nie wymóg przeniesienia całego panelu do APK. Poniżej minimalny test przekrojowy; **nie zastępuje wymagań CORE** ani nie usuwa elementów ujętych w [FLOW](FLOW.csv), [REQ](REQ.csv) i [źródłach produktu](../sources/product-definition/). CONNECT tylko w zatwierdzonym i dostępnie potwierdzonym zakresie; brak integracji nie zatrzymuje CORE.

| Odcinek jednego wydania | Punkt zaczepienia w obecnym repo | Jak poznamy, że można oddać do testów |
| --- | --- | --- |
| Konto globalne, dostęp, warunki, role i prywatność | Auth i obsługa sesji w `mobile/src/bootstrap/`, model i API w `backend/users/`. A–F są próbką wyglądu i zachowania. | Na instalowanym buildzie działa rejestracja i realne logowanie/odzyskanie, aktualne warunki bez wymuszenia opcji, powrót i kontrola dostępu. Nowe ekrany korzystają z potwierdzonego stanu, nie z timerów prototypu. |
| Zapis, historia i awarie | `StartRideScreen`, HUD, `useRideLifecycle`, `TrainingLogScreen`, `ActivityDetailScreen` i ścieżka telemetryczna. | Jedna jazda z pauzą i wznowieniem daje dokładnie jeden wynik po restarcie i chwilowym braku sieci. Importy i inne źródła CORE mają własne kryteria; nie zastępuje ich test GPS. |
| Obszar zawodnika: filary, organizacje, programy i wyniki | Istnieją m.in. Explore, profil, kluby i klasyfikacje oraz moduły `backend/activities/`, `backend/events/` i `backend/rewards/`. Pokrycie nowej definicji niepotwierdzone. | Użytkownik może wykonać dopuszczone zadania CORE bez przymusu członkostwa lub CONNECT; prawdziwa aktywność jest widoczna w odpowiednim dozwolonym kontekście bez fikcyjnego wyniku. Poszczególne rodziny REQ i wyjątki rozliczyć oddzielnie. |
| Organizator i izolacja | `admin/src/modules/analytics/EventsManager.tsx`, `LeaderboardManager.tsx`, kolejka moderacji, testy zakresu tenantów. To nie dowód zgodności z PRODUCT-07C/07D. | Konto uprawnione wykonuje dopuszczony przebieg programu i obsługi wyniku na tym samym testowym API; nieuprawnione konto nie ma dostępu także przez adres/API. Uczestnictwo i członkostwo rozdzielone. |
| Wydanie testowe | Repozytoryjny Gumball, Mobile Native Smoke i bramki wydania. | APK z SHA oraz sumą, zgodna wersja API/panelu i środowisko z danymi testowymi, instrukcja, test instalacji na urządzeniu, raport PASS/FAIL z pozycji CORE. Brak wdrożenia produkcyjnego w ramach tego celu. |

Zlecono [bazową kompilację porównawczą dla `main` `8adaa9b`](https://github.com/karnalooch/stunning-pancake/pull/415#issuecomment-7749255248) przez zatwierdzony broker. To kontrola narzędzi i starego runtime przed integracją, **nie zamówienie ani odbiór kandydata MVP**. Stan na zapis: polecenie widoczne na PR; wynik i artefakt wymagają dalszej weryfikacji. Przed gotowością do testów pozostają bramki E5/07E i niepotwierdzone punkty źródłowe; bez deklarowania pełnej zgodności, bez podmiany starych modułów w ciemno.

### STOP kompilacji · najpierw zgodność UI · 2026-12-15

Właściciel skorygował kolejność: najpierw kompletne UI zgodne z dokumentacją 4VELO, potem instalowalne MVP do testów. **Nie uruchamiać buildów Android, wydań, wdrożeń ani ponowień przed osobną decyzją właściciela.** Wcześniejszy przekrojowy plan wydania pozostaje materiałem na później, nie jest bieżącym zleceniem na kompilację.

Uruchomiony przed korektą [bazowy przebieg Android](https://github.com/karnalooch/stunning-pancake/actions/runs/49643289945) zakończył się błędem bez artefaktów przed próbą anulowania. Nie ponawiano go, nie wdrożono aplikacji ani nie zmieniono `mobile/`.

Bieżąca praca projektowa: porównać aktywną próbkę i wcześniejsze makiety ALPINE IVORY z [NAV](NAV.csv), [FLOW](FLOW.csv), [REQ](REQ.csv) i [stanami](Stany.csv). Osobno PERSONAL, RIDE i OPERATIONS. Dla każdej ścieżki odróżnić komplet od zastępnika, samego wejścia lub braku; wpisać brakujący ekran, stan, przejście lub dowód. A–F są próbką pierwszego wejścia, nie dowodem kompletnego UI. Żadnej zmiany zakresu MVP ani odbioru formalnego.

### Porównanie pokrycia UI po E5.10 · odczyt rejestrów · 2026-12-15

[NAV](NAV.csv) ma 39 celów. Historyczna kolumna E5.09: 5 próbek, 5 samych wejść, 3 zastępniki, 26 bez osobnej próbki. Dowody A–F są w osobnych kolumnach i nie są pominięte w ocenie opisowej poniżej. W [FLOW](FLOW.csv) wszystkie 40 wierszy nadal ma status całego przebiegu „Do wykazania”. To brak pełnego dowodu, nie brak wszystkich makiet, i nie oznacza potrzeby robienia 39 osobnych ekranów.

| Obszar | Już pokazane | Następna rzeczywista luka w UI |
| --- | --- | --- |
| PERSONAL | A–F: wejście, błędy, warunki, puste lub testowe Dzisiaj. E5.09: układ i mapa EXPLORE. | Aktywności (07–10) potrzebują pełnego widoku listy, dodania, wyniku i przetwarzania; nie tylko fikcyjnego wpisu. Wnętrza COMPETE/COOPERATE/PROGRESS (12/13/15) nadal mają tylko wejścia, a organizacje/konto (16/20) zastępniki. |
| RIDE | 04/05 mają próbki licznika, pauzy i wybranego problemu z GPS. 03/06 mają wejścia/komunikaty. | Połączyć 03→04/05→06→10→09. Pokazać dostępną jakość pomiaru, start lub powrót do tej samej sesji, pauzę, zakończenie, zapis lokalny vs oczekiwanie na synchronizację oraz działające przejście do szczegółów. Utrzymać czytelny licznik bez dekoracji podczas jazdy. |
| OPERATIONS | W bazowej kolumnie NAV pozycje 26–39 nie mają osobnych próbek. | Zacząć od desktopowej ścieżki z jasnym zakresem organizacji, przejściem do programu, obsługą uczestnictwa i wyniku oraz odmową przy braku prawa. Odczytać PRODUCT-07C przed makietą; istniejący panel nie zastępuje nowego projektu. |

**Rekomendowana kolejność projektu, nie zlecenie builda:** najpierw brakujący przebieg od rozpoczęcia jazdy do widocznego wyniku (łączy pierwszy cel zawodnika z RIDE i PERSONAL), równolegle przygotowanie kontraktu zakresu OPERATIONS w dokumentacji. Trwa STOP kompilacji, bez zmian w aplikacji i bez zamykania jakiejkolwiek bramki.

### Karta RIDE→PERSONAL · plan próbki projektowej · 2026-12-15

**Zakres:** z „Dzisiaj” R1 F przez przygotowanie (03), aktywny zapis i pauzę (04–05), zakończenie (06), stan przetworzenia (10), tę samą aktywność w historii i szczegółach (07/09). H-R1–3, H-P2/3, REQ-07B-28–39 i 43–48, FLOW-07B-04–08 i odpowiadające im wiersze z końca jazdy, [Stany](Stany.csv). ALPINE IVORY na postoju oraz licznik wg V04–V17/E5.02: wielkie nieruchome pola, kontrast, bez pixel artu i zadań PERSONAL aż do potwierdzonego końca.

**Sprawdzenie:** R1 dostępne pomiary przed startem i jawne potwierdzenie zamiaru; R2 brak odpowiedzi nie tworzy stanu aktywnego; R3 pauza i wznowienie nie tworzą drugiej sesji; R4 brak GPS/HR różny od zera, bez kwalifikacji live; R5 po zatrzymaniu rozróżnij utrwalenie lokalne, oczekiwanie na synchronizację, przyjęcie i przetworzenie; R6 sprawdzenie stanu wskazuje tę samą aktywność w historii i nie tworzy drugiej. Próba na pięciu szerokościach, z klawiaturą i tekstem 200%. Nie jest to dowód sensorów, synchronizacji, wariantów urządzeń, pełnego Indoor Assurance ani testów telefonu. Bez APK, Gradle, wdrożenia i modyfikacji aplikacji. Inne gałęzie produktu, E5.11 i odbiory formalne pozostają odrębne.

### RIDE→PERSONAL · wynik techniczny próbki UI · 2026-12-15

- [Próbka w repo](../../prototypes/e5-10/ride-flow/) łączy przygotowanie z [licznikiem](../../prototypes/e5-10/ride-flow/previews/390-ride-active.png), [pauzą nocą przy braku GPS](../../prototypes/e5-10/ride-flow/previews/390-ride-offline.png), [podsumowaniem lokalnym](../../prototypes/e5-10/ride-flow/previews/390-ride-summary.png) i historią tej samej testowej aktywności. Niepotwierdzony start nie otwiera licznika. RIDE kończy się dopiero po osobnym potwierdzeniu końca.
- [Chromium](../../prototypes/e5-10/ride-flow/tests/check.py): R1–R6 na 320/360/390/430/454 px, klawiatura i tekst 200%, brak zera w miejscu nieobecnego pomiaru, brak drugiego wpisu przy sprawdzaniu stanu. Po obejrzeniu wyników poprawiono kontrast nocnych akcji i powtórzono testy. Stan lokalny, przyjęcie i przetworzenie są odrębne, aktualizacja stanu nie tworzy dodatkowej pozycji historii.
- Nadal brak dowodu rzeczywistych czujników, wymaganych wariantów jazdy i mapy, pełnego Indoor Assurance, przetworzenia na serwerze, zachowania po restarcie i testów urządzeniowych. Nie projektowano tu dodawania FIT/GPX/manual ani pełnej historii, korekty i kwalifikacji. Dopisano wyłącznie dowody częściowe, bez zmian całych statusów FLOW, odbiorów formalnych lub STOP kompilacji.

**Następne braki do rozpisania:** wejścia dodawania aktywności (FIT/GPX i manual rozdzielone, przyjęcie i duplikat jawnie) w PERSONAL oraz przekrojowa ścieżka organizatora w OPERATIONS. To nie jest polecenie kompilacji.

### Karta PERSONAL · dodanie i odczyt aktywności · plan próbki · 2026-12-15

**Zakres:** z Aktywności NAV-07D-07 do wspólnego wejścia 08, odrębnych ścieżek FIT/GPX i manual, przetworzenia 10 i szczegółów 09. REQ-07B-49–52, REQ-07D-40–42, FLOW-07B-11–13, H-P2/H-P3. Import posługuje się przykładowymi źródłami bez odczytu pliku. Manual ma jawny przykładowy wpis L0 i nie udaje faktycznego śladu. Nie wprowadzamy nowych obowiązkowych pól, polityki akceptacji plików, korekt ani integracji CONNECT.

**Próby:** P1 wybór FIT/GPX i prawa do dodania sprawdzane odrębnie, brak podstawy zatrzymuje próbę; P2 przyjęcie nie udaje przetworzenia ani kwalifikacji; P3 błąd formatu bez zapisu, duplikat prowadzi do istniejącej aktywności; P4 wpis ręczny L0 odrębny od GPS, brak pomiaru różny od zera; P5 po powrocie ta sama historia bez duplikatów, klawiatura i tekst 200%, 320/360/390/430/454 px. Bez rzeczywistych plików, API, uprawnień, APK i zmian `mobile/`.

### PERSONAL · wynik techniczny próbki dodania · 2026-12-15

- [Próbka w repo](../../prototypes/e5-10/activity-flow/) łączy historię z tą samą jazdą z RIDE, [wyborem testowego FIT/GPX](../../prototypes/e5-10/activity-flow/previews/390-import.png) i [oddzielnym wpisem ręcznym L0](../../prototypes/e5-10/activity-flow/previews/390-manual.png). [Przyjęty przykład](../../prototypes/e5-10/activity-flow/previews/390-accepted.png) nie udaje przetworzenia i nie dostaje kwalifikacji. Duplikat otwiera istniejącą pozycję; odrzucenie formatu nie tworzy wpisu.
- [Chromium](../../prototypes/e5-10/activity-flow/tests/check.py): pięć szerokości 320–454 px, symulowane prawa i format, FIT i GPX, duplikacja, brak HR, przejście z RIDE do wspólnej historii i powrót ze szczegółów. Poprawiono łamanie nagłówków i kierunek strzałek wstecz, po czym ponowiono próbę. Brak POST i odczytu pliku.
- Limity: stan tylko w pamięci, bez rzeczywistych plików, kontroli praw, deduplikacji treści, utrwalania, kwalifikacji, pełnych danych formularza i korekt. Nie jest to dowód gotowego importu, źródła CONNECT ani aplikacji. STOP kompilacji, zakres i formalne bramki bez zmian.

### Karta OPERATIONS · program od kontekstu do kontroli publikacji · plan próbki · 2026-12-15

**Zakres:** desktop-first, osobno od PERSONAL/RIDE. H-O1/H-O4/H-O5, NAV-07D-26/30/31/32, FLOW-07C-33–34, REQ-07C-01–06 oraz 40–42. Zatwierdzony kierunek PRODUCT-07C: kontekst i kompetencja przed odczytem i przed skutkiem; właściwa wersja bez wstecznej edycji. Jeden jawnie fikcyjny wariant TPL-01 (wydarzenie bez wyniku), bez nowych parametrów lub uprawnień, uczestników, agregatów i rozliczenia. Wybór organizacji testowej, lista, robocza konfiguracja i kontrola publikacji.

**Próby:** O1 właściwy zakres i wersja widoczne na liście, w szkicu, kontroli i wyniku; O2 samo wejście i przygotowanie nie publikuje, osobne potwierdzenie; O3 utrata prawa przed skutkiem blokuje i usuwa widok chronionych szczegółów; O4 konflikt wersji nie podmienia obowiązującej, informuje co sprawdzić; O5 przejście do pustej dozwolonej organizacji nie dziedziczy listy lub akcji. Widok na 1280×800 i 960×740, klawiatura i tekst 200%, kontrola 390 px (brak obietnicy pełnej pracy na telefonie). Bez API, formalnego odbioru, realnych danych i kompilacji.

### OPERATIONS · wynik techniczny próbki programu · 2026-12-15

- [Desktopowa próbka](../../prototypes/e5-operations/) pokazuje organizację, program i wersję, rozdziela szkic od [kontroli i potwierdzenia publikacji](../../prototypes/e5-operations/previews/1280-review.png). Zmiana kontekstu prowadzi do dozwolonej pustej listy. [Utrata prawa](../../prototypes/e5-operations/previews/1280-denied.png) usuwa szczegóły i akcję; [konflikt wersji](../../prototypes/e5-operations/previews/1280-conflict.png) nie podmienia obowiązującej wersji.
- [Chromium](../../prototypes/e5-operations/tests/check.py): O1–O5 na 1280/960 i kontrola 390 px, klawiatura, fokus, tekst 200%. Skrócono obcięty tekst selektora i komunikat odmowy, ponowiono próbę. Bez ruchu zewnętrznego, uprawnień, API, rzeczywistej publikacji i edycji historii.
- Otwarty pełny katalog i plan konfiguracji, role i współorganizacja, uczestnicy, dopuszczone wyniki i dowody, rozliczenia, korekty i sprawy. PERSONAL nadal nie ma całych wnętrz filarów, organizacji/uczestnictwa i prywatności. Nie zamknięto E5.11, formalnych bramek ani projektu MVP. STOP APK i wdrożeń bez zmian.

### Karta ORGANIZATOR ↔ ZAWODNIK · publikacja, własny udział i wynik · 2026-12-15

**Zakres:** jedna wspólna próbka dwóch perspektyw, przełączanych narzędziem testowym, nie rolą produktu. NAV-07D-12, 16, 18, 19, 32, 33; FLOW-07B-17, REQ-07B-58–65, REQ-07D-43–45 i 52–54 oraz FLOW-07C-34/35. TPL-01 z przykładową klasyfikacją COMPETE dla MET-01 (dystans) i jawnie przypisanej CAT-01 (OPEN), bez nowego algorytmu lub automatycznego przypisania. Fikcyjna wersja, zakres, okres i dane; brak prywatnych danych i śladów. Nie zastępuje wcześniejszej bezwynikowej próbki OPERATIONS.

**Próby:** J1 szkic nie jest widoczny dla zawodnika; skuteczna próbka publikacji pokazuje tę samą wersję/okres z filaru i z organizacji. J2 osobna świadoma decyzja daje jeden potwierdzony udział, bez tworzenia członkostwa lub wyniku; brak podstawy albo niepotwierdzona odpowiedź nie daje udziału i nie zachęca do wysyłania drugi raz. J3 zmiana wersji przed potwierdzeniem nie przenosi starego wyboru i wymaga ponownego odczytu. J4 utrata dostępu nie ujawnia nazwy, liczności, wyniku ani chronionego odnośnika zawodnikowi. J5 dozwolony wynik tymczasowy/finalny i brak wyniku odróżnione; wynik historyczny traktuje swoją wersję i kategorię jako fakt (bez transferu). J6 panel organizatora widzi jedynie dopuszczony agregat testowy, bez danych osobistych. Test desktop/mobile, klawiatura i tekst 200%. Bez API, prawdziwego przypisania uprawnień, APK i zmian aplikacji.

### ORGANIZATOR ↔ ZAWODNIK · wynik techniczny próbki · 2026-12-15

- [Próbka](../../prototypes/e5-program-bridge/) łączy osobne perspektywy. Szkic i kontrola nie pokazują programu zawodnikowi. Po publikacji w symulacji COMPETE i Organizacja pokazują tę samą wersję/okres. [Udział](../../prototypes/e5-program-bridge/previews/390-joined.png) jest jawny i odrębny od członkostwa, wyniku i zgody. Nieznany stan nie przyznaje udziału i nie daje automatycznego ponowienia.
- [Zmiana wersji](../../prototypes/e5-program-bridge/previews/390-new-version.png) wymaga ponownego odczytu i decyzji. Przy utracie prawa znika nazwa, szczegóły i akcje. [Wynik historyczny](../../prototypes/e5-program-bridge/previews/390-history.png) ma własną wersję i kategorię. Brak wyniku różni się od potwierdzonego zera w testowej pozycji tymczasowej. Organizator widzi tylko przykład liczby potwierdzonych udziałów, nie prywatne dane.
- [Chromium](../../prototypes/e5-program-bridge/tests/check.py): J1–J6 przy 320, 390, 960 i 1280 px, klawiatura, fokus, tekst 200%, bez zewnętrznych żądań. Po obejrzeniu wyników skrócono nagłówek programu i uporządkowano przełącznik perspektywy na telefonie, po czym ponowiono próbę. Dopisano częściowe dowody.
- Poza próbą: rzeczywiste role, rewalidacja członkostwa/reprezentacji/okresu, ranking całej grupy, liczenie remisów, korekta, sprawa i odwołanie, wymagany zakres publikacji/finalizacji, oddzielne filary oraz implementacja. Nadal brak pełnego UI, E5.11 i formalnego odbioru. STOP APK i wdrożeń bez zmian.

### 2026-12-16 · COMPETE · plan przed zmianą
H-P5, NAV-07D-12, FLOW-07B-19 i wyjątek NAV-07D-25 według PRODUCT-07D. Rozszerzyć e5-program-bridge o dozwoloną klasyfikację OPEN, kwalifikację własnego wyniku i podgląd odwołania. Bez GPS, zapisu, API i formalnego odbioru. Sprawdzić wersje, brak, zero, utratę dostępu, klawiaturę, tekst 200% i pięć szerokości 320–454 px.

Wynik częściowy · e5-program-bridge/?compete&wynik=tymczasowy · previews/390-compete.png. Chromium PASS 320/360/390/430/454 px, tekst 200%, Enter i fokus odwołania, brak/zero, V1/V2, utrata prawa. Regresja J1–J6 PASS 320/390/960/1280. Po przeglądzie poprawiono numerację miejsc. Poza próbką pozostają pełne wejście z czterech filarów, rewizja i obsługa spraw. Bez odbioru właściciela.

### 2026-12-17 · COMPETE · korekta wizualna przed zmianą
Porównać E3 ALPINE IVORY, przewodnik R1 i R1 F. Zastosować ilustrację COMPETE, puchar, błękit i wspólną nawigację. Oddzielić próbkę zawodnika od kontrolek organizatora. Ponowić FLOW-07B-19, J1–J6, kontrolę powiększenia i zrzutów. Bez zmian produktu i formalnego odbioru.

Wynik · 390-compete.png oraz widoki udziału, zmiany zasad i historii odświeżone. Ponowny test Chromium PASS na 320/360/390/430/454 px, 200% tekstu, fokus, powrót z Filarów i J1–J6 na 320/390/960/1280 px. Korekta kadru i podpisów menu po przeglądzie. Inne moduły menu pozostają poglądowe. Oczekuje na odbiór.

### 2026-12-17 · COOPERATE · plan przed zmianą
H-P6, NAV-07D-13, FLOW-07B-20, REQ-07B-67–69. Filary → wspólny cel → zasady → własny udział. Jeden dystans, okres i etapy. Oddzielny dostęp do sumy i wkładu, korekta bez podwójnego zaliczenia, bez rankingu, publikacji i progu osób. ALPINE IVORY, ilustracja przewodnika i oliwka. Próba Chromium 320–454 px, 200%, fokus, regresja COMPETE oraz J1–J6. Bez zmian aplikacji.

Wynik częściowy · 390-cooperate.png. Chromium PASS 320/360/390/430/454 px, tekst 200%, Enter i fokus. Korekta 40 → 20 km przy stałych 720 km, etap 750 ponownie otwarty, powtórny odczyt stabilny. Brak danych, zero, ukryta suma i utrata dostępu sprawdzone w symulacji. COMPETE oraz J1–J6 PASS. Bez odbioru i bez weryfikacji serwera.

### 2026-12-17 · korekta dolnej nawigacji COMPETE i COOPERATE
Porównać z E5.10 assets/390-p2.png oraz 320-p2.png. Jeden panel pięciu pozycji, aktywny filar i osobna Mapa. Sprawdzić dolne położenie, wszystkie zakładki, 320–454 px i 200% tekstu. Bez zmian zakresu funkcjonalnego.

Wynik · Chromium PASS 320/360/390/430/454 px, sześć pozycji i aktywna zakładka. Standardowy tekst w jednym rzędzie, przy 200% układ wielorzędowy. Belka na końcu treści, na krótkich ekranach dosunięta do dołu widoku. COMPETE, COOPERATE i J1–J6 PASS. Bez odbioru wizualnego.

### 2026-12-17 · E5-DS-01 · plan
DS-07E-16, E5.10 i R1 F. Inwentaryzacja w prototypach i mobile. Wspólna belka PERSONAL dla Dzisiaj oraz próbek filarów. Porównać render, tekst 200%, fokus i przejścia. Bez modyfikacji aplikacji, CI, formalnego zamrożenia i rozpoczęcia EXPLORE.

Wynik · [E5-DS-01](E5-DS-01.md). Lokalny Chromium PASS dla 10 porównań trzech widoków, F-01–F-05, COMPETE, COOPERATE i J1–J6. Pola 46 × 48 px poprawione do minimum 48 × 48 px na badanych szerokościach. Odbiór właściciela, migracja mobile i automatyzacja w CI pozostają otwarte.

### 2026-12-17 · E5-DS-00 · plan
Zweryfikować źródła i ograniczenia interfejsów. Zapisać zasady DS, rozdzielić PERSONAL Web od OPERATIONS i administracji, określić odbiór oraz zależność DS-01. Bez zmian w MVP, aplikacji i zatwierdzeniach.

[DS-00 v0.1](../design-system/DS-00_v0.1.md) · projekt do decyzji. 12 zasad i 6 scenariuszy przyszłego odbioru PERSONAL Web. Sprawdzono numerację, lokalne odnośniki i sumy źródeł 07D. Bez testów portalu i zmian w kodzie. Po decyzji właściciela zachować zatwierdzone bajty i przygotować checkpoint przed rewalidacją DS-01.

### 2026-12-17 · DS-00 v0.1 · CLOSED
Właściciel zatwierdził 12/12 zasad, 6/6 scenariuszy PERSONAL Web i kierunek DS-00–12 bez uwag. [MASTER STATE z pełnym załącznikiem](../design-system/4VELO_MASTER_STATE_2026-12-17_DS-00_CLOSED.md). Zachowano ALPINE IVORY, wcześniejsze decyzje i ograniczenia. PERSONAL Web opcjonalny, MVP bez zmian. Formalnej rewalidacji DS-01 nie rozpoczęto.
