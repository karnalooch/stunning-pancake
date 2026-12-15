# Start po E5.10 · E5.10 R1 A do wykonania

Przeczytaj PROMPT_4VELO.md. Bieżące źródła to 4VELO/docs/Kontrola_E5/, 4VELO/prototype/, 4VELO/design/ i 4VELO/previews/. W starszych instrukcjach Kontrola_E5 oznacza teraz 4VELO/docs/Kontrola_E5. E5.10 zastępuje E5.09 jako baza robocza. Publiczna gałąź design/423-first-run zawiera prototyp i planszę PNG w wersji f2e443b.

## Odbiór właściciela po każdym punkcie

Dokumentacja → zapisany i pokazany plan → ekrany → własna szczegółowa analiza, poprawki i ponowne testy → pokaz wyników → wyraźny odbiór właściciela → kolejny punkt. Po prezentacji zatrzymaj pracę nad następnym punktem do akceptacji. Uwagi wracają do bieżącego punktu. Zapisz zakres decyzji w dzienniku. Odbiór punktu nie zamyka automatycznie bramek formalnych.

**Aktualizacja po E5.10** — przed każdym krokiem przeczytaj [plan i dziennik](4VELO/docs/Kontrola_E5/Plan.md), zapisz zakres, źródła i kryteria sprawdzenia oraz pokaż plan właścicielowi. Po pracy porównaj wynik z planem i zapisz dowody oraz luki. Bieżące zadanie to E5.10 R1 A, powitanie z dwiema drogami dostępu. E5.11 wstrzymane. Poniżej zachowano wcześniejszy stan.

# 4VELO · start po E5.09 · 15.12.2026

Rozpakuj oba ZIP-y do wspólnego katalogu. Zacznij od tego dokumentu, Kontrola_E5/Kontrola.md i E5_09/Stan_E5_09.md. Historyczny start w Historia opisuje wcześniejszy etap. Właściciel oczekuje samodzielnej pracy wykonawczej, gotowych rezultatów wizualnych po polsku i kontroli kompletności.

## Następny rezultat do oceny

E5.10 — pierwsze uruchomienie. To zaplanowana próba w E5. Nie ma jeszcze wykonanych plansz ani zatwierdzonego scenariusza powitania. Pokazać rzeczywiste widoki i działającą ścieżkę z pominięciem i powrotem. Utrzymać ALPINE IVORY, ilustracje pixel art, własne kontrolki, przyciski i typografię. Korzystać z zamrożonej referencji w source/Zrodla i ASSEMBLY 03.6 w source/assembly. Pokazać PNG w odpowiedzi i uruchomić prywatny podgląd HTTP w bieżącym środowisku. Poprzedni klient nie otworzył dużego pojedynczego HTML. Nie polegać na adresie poprzedniej sesji. Zachować ZIP offline.

- H-P1, H-P11, H-P12, H-X1 i H-X3. NAV-07D-02 → 01, TASK-07A-01, FLOW-07B-01, JRN-07B-02 i 06, REQ-07B-04–06 i 16–18. Sprawdzić również niezależne drogi NAV-07D-23 i 25.
- Oddzielić wymagania konta i wymagane dokumenty od opcjonalnego wprowadzenia. Przed logowaniem tylko dopuszczona treść. Nie wymuszać klubu, persony, profilu, CONNECT, opcjonalnej zgody, ustawienia dłoni lub ukończenia przewodnika. Nie wymyślać pól, metod logowania ani treści prawnych. Brakujące warunki oznaczyć jako niezweryfikowane.
- Pokazać pominięcie, przerwanie, powrót do aktualnych warunków bez powtarzania przewodnika, zmianę wersji zasad. Nie utożsamiać przerwanej operacji z sukcesem. Po spełnieniu wymagań konta umożliwić bezpośrednie przejście do zadań. Nie pokazywać przykładowych 186 km jako historii nowej osoby.
- Splash, alpejski świt, hasło „Każda jazda ma znaczenie”, sześć plansz i personalizacja w przewodniku to pomysły do oceny. Nie są wymagane. Zachować redukcję ruchu.
- Po każdej dostawie uzupełnić checklistę o wersję, identyfikatory i dowody. Kontrola_E5 zawiera 32 rodziny, 39 NAV, 40 FLOW, 318 REQ ze 106 decyzji, 32 DS i 13 kategorii stanów. To indeks i roboczy przegląd. Brak pełnej indywidualnej weryfikacji 318 REQ. Nie utożsamiać NAV z liczbą ekranów. Następna duża luka to przygotowanie, powrót do jednej sesji, zakończenie, odzyskanie i stan zapisu. Nie uruchamiać E6.

## Stan i materiały

- E5_01, E5_02_APPROVED i E5_03/Stan_E5_0*.md zawierają fundamenty, rejestry i decyzje. E5.02 R1 zatwierdzono 25/25, 95/95. E5_03/Przeglad/index.html zawiera 17 widoków w pięciu rozmiarach, ruch R10 i RIDE. W zwróconych ocenach pusta pozycja oznacza zgodę, sama uwaga wymaga rozpatrzenia. Nie ma zwrotnego JSON E5.03. Nie stosować tej reguły do pustych komórek checklisty.
- E5.04 zatwierdzono w zakresie układu 2 × 2 na V01 dla 320 i 360 px. Przy 390, 430 i 454 jeden rząd. E5.05 przedstawia stany kafli, E5.06 proporcje. E5.07 przenosi Mapę na belkę na polecenie właściciela. E5.08 obejmuje obsługę obiema dłońmi, próbę zasięgu, gesty i opcjonalną haptykę. E5.09 otrzymało pozytywną opinię „GITESIK” o kierunku XL. Bez odrębnego odbioru E5.03 i E5.05–08 ani pełnego odbioru E5.09.
- E5_08/4VELO_E5_08.fig to najnowszy zbiorczy edytowalny OpenPencil. Zawiera wcześniejsze strony. E5_09/index.html to bieżący prototyp XL. E5.09 zmienia interakcje HTML, bez nowego FIG. Stuknięcie Mapy otwiera EXPLORE. Opcjonalny ruch od Mapy wybiera pięć zakładek w 100 px. Progi i wibracje do sprawdzenia na urządzeniach na postoju. Aktywności, Organizacje i Konto to zastępniki. R10 i RIDE są w starszym przeglądzie. Pełnej integracji nie wykonano.
- W ZIP-ach zachowano źródła i oryginalny przegląd E5.03, dokumentację i wybrane porównania E5.04–07, komplet E5.08 i E5.09. Pominięto osobne starsze kopie FIG i część powtarzających się prototypów. Historyczne ścieżki w starszych README mogą dotyczyć oryginalnych dostaw. Pliki SHA256 odnoszą się do przekazanych kopii.
- Zachować pięć miejsc PERSONAL i cztery równorzędne filary, prywatny PROGRESS, mapę C jako skrót kontekstowy, bez szóstego NAV. R10 ma łódki, delikatny ruch drzew i nieruchomego kolarza. RIDE dzień i noc statyczny również w pauzie. Brak gestów PERSONAL w RIDE. Lokalizacje i dane demonstracyjne, bez śledzenia. Dostęp do punktów partnerów i zadań pozostaje otwarty.

## Bramki

PRODUCT-00–06 i PRODUCT-07A–D CLOSED. PRODUCT-07E i E5 IN PROGRESS, odbiór formalny 0/20. E1 APPROVED 32/32, E2 v0.2 CLOSED 6/6, E3 03.6 APPROVED 17 widoków, E4 R10 APPROVED. E6–E8, PRODUCT-07F i 08 wstrzymane. Product Definition Gate NOT REACHED. SOURCE VERIFICATION INCOMPLETE. Brak pełnego MASTER STATE v2.19 i jego załącznika A do ponownej weryfikacji. GAP-05F-12 i BL-06 OPEN. Wszystkie wcześniejsze decyzje, macierze, rejestry, ograniczenia prywatności, bezpieczeństwa, ryzyka i bramki zachowują moc. Bez rozszerzania MVP, audytu repozytorium, zmian kodu aplikacji, migracji i PR.
