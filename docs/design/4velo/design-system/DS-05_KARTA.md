# DS-05 · Karta etapu · Układy ekranów, okna i obszary bezpieczne · T01, T02, poprawka T02 i T03 WYKONANE (bez odbioru wizualnego)

> Status: **T01, T02 i poprawka T02 (DS05-T02-FIX) WYKONANE (bez odbioru wizualnego i bez pomiaru na urządzeniu), T03 WYKONANE (wzorce zrzutów w CI, bez zmian wyglądu), dalsze NIEROZPOCZĘTE.** Adam zatwierdził DS05-P01…P05 (A, A, A, B, C) na rekomendację Doradcy i zgodził się na start wyłącznie T01 (2026-12-18); zapis: [DS-05_DECYZJE.md](DS-05_DECYZJE.md). Zgoda obejmuje DS05-P04-B i wynikającą z niej punktową zmianę DS-01 (pas nawigacji do krawędzi). Adam odebrał wizualnie T01 i zatwierdził T02 w zakresie: nawigacja w RIDE i aktywnościach, OPERATIONS 200 %, kafelki filarów, `viewport-fit=cover` i safe-area. T03 i każda inna zmiana wyglądu wymagają osobnej decyzji Adama. Poprawki po T02 zatwierdzone przez Adama 2026-12-18 (RIDE noc 200 %, etykiety mostów): [DS05-T02-FIX](DS05-T02-FIX/README.md). Wynik T02: [DS05-T02](DS05-T02/README.md). Wynik T01: [DS05-T01](DS05-T01/README.md), zmiana P04-B: [DS05-P0x](DS05-P0x/README.md).
> Data: 2026-12-18 · Podstawa: [DS-04-12_KARTY_PROPOZYCJA.md](DS-04-12_KARTY_PROPOZYCJA.md) (tabela, wiersz DS-05), [DS-03_DECYZJE.md](DS-03_DECYZJE.md), [MASTER STATE DS-02 CLOSED](4VELO_MASTER_STATE_2026-12-17_DS-02_CLOSED.md) (L05, L11), [DS03-T01](DS03-T01/README.md). Karta bliźniacza: [DS-04_KARTA.md](DS-04_KARTA.md).
> Zakres pierwotnego dokumentu: dokumentacja. Zmiany z T01: spis układów (skrypt + JSON), pas nawigacji DS-01 wg DS05-D04 oraz kontrole `nav-edge` i `layout-inventory` w workflow `4VELO DS-01`. Brak wdrożeń.

## 1. Cel

Jednolite układy ekranów, zachowanie przy wąskim i szerokim oknie oraz obszary bezpieczne (wycięcie, paski systemowe, zakrzywione rogi) w prototypach `docs/design/prototypes` (e5-10, most, operacje). Zamyka ograniczenia **L05** (`previews/*.png` z innego środowiska: wzorce zrzutów odtworzone w jednym, powtarzalnym środowisku CI) i **L11** (wartości względne układu poza tokenami). Obejmuje PW-05 z rejestru.

## 2. Zakres i poza zakresem

**Zakres:** spis układów i punktów łamania (320–454 px dziś), `<meta viewport>`, `env(safe-area-inset-*)` i `viewport-fit`, zachowanie przy szerokim oknie (kolumna, centrowanie), pasek nawigacji (DS-01) a obszar bezpieczny, powiększenie tekstu 200 % bez utraty treści i bez poziomego przewijania, tokeny układu (odstępy, szerokości) zamiast wartości względnych rozproszonych po CSS.

**Poza zakresem:** ikony (DS-04); przyciski, pola, karty (DS-03, zamknięte decyzjami); stany pusty/błąd/ładowanie (DS-06); animacje (DS-07); kontrast, TalkBack, zoom systemowy na urządzeniu (DS-08); aplikacja mobilna, MVP, wdrożenia. Nawigacja zostaje jak w DS-01 (zmiana tylko jej obramowania względem safe-area, jeśli Adam zatwierdzi).

## 3. Zadania (jeden właściciel na zadanie)

| ID | Zadanie | Właściciel | Wynik | Zmienia prototypy |
|---|---|---|---|---|
| DS05-T01 | Spis układów: kontenery, szerokości, `min-height`, jednostki (`cqw`, `vh`, `rem`), meta viewport, użycie `env(safe-area-*)`; macierz ekran × szerokość (320, 360, 390, 454, 768, 1280) × zoom (100/200 %); lista wartości względnych do tokenów (L11) | Wykonawca DS-05 | `DS05-T01/README.md` + `layout-inventory.json` generowany skryptem | nie |
| DS05-T02 | Porządki bez zmiany wyglądu: wspólny `shared/layout.css`, tokeny układu (wartości identyczne jak dziś), `viewport-fit=cover` i `env()` z wartością zapasową 0, kontrola braku poziomego przewijania; zrzuty przed/po identyczne | Wykonawca DS-05 (ten sam co T01) | `shared/layout.css`, zmiany kontenerów | tak, tylko kontenery i układ |
| DS05-T03 | Wzorce zrzutów w jednym środowisku CI dla szerokości z T01 (zamknięcie L05) | Wykonawca DS-05 | manifest zrzutów + SHA-256, CI generuje i porównuje; **wykonane**: [DS05-T03](DS05-T03/README.md) | nie (tylko dowody) |
| DS05-P0x | Zmiany wyglądu wybrane przez Adama (paczka niżej), każda osobny commit z zrzutami przed/po | Wykonawca DS-05 | `DS05-P0x/README.md` | tak, po decyzji |
| DS05-ZAM | Zamknięcie: raport, rejestr odstępstw, suma SHA-256, wpis w MASTER STATE | Archiwista | raport + `DS-05_*.sha256` | nie |

Kolejność T01 → T02 → T03 → P0x → ZAM. Jedna runda weryfikacji (Milord) po T03+P0x; Tester tylko gdy CI nie wystarczy; Cerber tylko przy zamknięciu.

## 4. Zależności i brak kolizji z DS-04 (praca równoległa)

- **Wejście:** DS-03 (komponenty i pola dotyku 48 px), DS-02 zamknięte. DS-06 zależy od DS-05, DS-04 nie.
- **Pliki DS-05 (wyłączne):** `shared/layout.css`, reguły kontenerów i safe-area, `<meta viewport>`, katalogi `DS05-*`.
- **Pliki DS-04 (wyłączne):** `shared/icons.*`, elementy i atrybuty ikon, katalogi `DS04-*` (patrz [DS-04_KARTA.md](DS-04_KARTA.md)).
- **Pliki wspólne, zamrożone dla obu:** `shared/tokens.css`, `shared/components.css`, `navigation.*`. Zmiana tylko przez zgłoszenie do koordynatora i jedną kolejkę; tokeny układu DS-05 trafiają do `shared/layout.css`, nie do `tokens.css`, dopóki Adam nie zatwierdzi dodania do tokenów (unika kolizji i wymiany sumy `DS-03_TOKENS.sha256`).
- **Pliki fizycznie współdzielone** (`index.html` i `*.html` ekranów): DS-05 dotyka tylko `<meta>`, kontenerów i klas układu; DS-04 tylko ikon. `git fetch` + `rebase` przed pushem, bez force. Drugi do merge powtarza kontrolę ukierunkowaną.
- **Dowody** w osobnych katalogach i manifestach. **Zrzuty:** DS-05 zmienia pozycje elementów, DS-04 kształt ikon; przy kolejnym rebase tego drugiego wzorce zrzutów odtwarzane jednym poleceniem (T03), bez ręcznej wymiany.
- MASTER STATE zapisuje jeden Archiwista.

## 5. Kryteria odbioru

1. Brak poziomego przewijania i brak ucięcia treści przy 320 px, także przy zoomie 200 %.
2. Treść i przyciski nie wchodzą pod wycięcie ani paski systemowe (emulacja `env(safe-area-inset-*)` w CI); fizyczne wycięcie: **brak pomiaru na urządzeniu**.
3. Zachowanie w szerokim oknie zgodne z zatwierdzoną decyzją DS05-P02.
4. Zrzuty z T02 identyczne przed i po; zmiany P0x tylko w zatwierdzonych miejscach.
5. L05: wzorce zrzutów generowane w jednym środowisku CI i porównywane; L11: wartości względne układu opisane w tokenach lub jawnie w rejestrze odstępstw.
6. Wszystkie dotychczasowe kontrole CI zielone (w tym fokus i Tab). Guardy `check_docs_*` PASS. Każde odstępstwo w rejestrze (DS00-10).

## 6. Dowody i kontrole CI do dodania

| Kontrola | Co sprawdza | Gdzie |
|---|---|---|
| `layout_check.py` | brak `scrollWidth > clientWidth` na `body` dla 320/360/390/454/768/1280 px i zoomu 200 % | `shared/`, istniejący workflow prototypów |
| emulacja safe-area | wstrzyknięcie `env(safe-area-inset-*)` (np. 47/0/34/0 px, landscape 0/47/21/47) i sprawdzenie, że kontrolki i nawigacja zostają w obszarze bezpiecznym | j.w. |
| „brak lokalnego układu” | brak lokalnych kontenerów/`max-width` poza `shared/layout.css` (jak „brak lokalnych definicji” DS-03, DS01-09) | j.w. |
| wzorce zrzutów | generowane w CI jednym obrazem, porównanie z manifestem SHA-256 (zamknięcie L05) | CI |

Nie osłabiać bramek ani nie rozszerzać triggerów bez osobnej zgody; zmiana routingu CI wymaga testu kontraktowego RUN i DEFER/SKIP. Brak APK/prebuild w tym etapie (Gumball CI Cost Governor).

## 7. Ryzyka

| Ryzyko | Skutek | Mitygacja |
|---|---|---|
| Brak pomiaru na prawdziwym wycięciu i pasku gestów | emulacja ≠ urządzenie (L13) | jawny status **brak pomiaru na urządzeniu**; zalecana jedna sesja z telefonem w DS-08/DS-09; nie deklarować zgodności |
| `viewport-fit=cover` bez poprawnych marginesów | treść pod wycięciem | wartości zapasowe `env(…, 0px)` + kontrola emulacji; wdrożenie dopiero po DS05-P01 |
| Zmiana układu psuje wzorce zrzutów DS-04 i odwrotnie | fałszywe różnice | T03 odtwarza wzorce jednym poleceniem; kolejność merge jak w sekcji 4 |
| Niezawodność GPS i zapisu w RIDE | ekran jazdy musi pozostać czytelny i nie gubić zapisu przy zmianie układu | RIDE poza P0x bez osobnej zgody; kontrola ride-flow w CI obowiązkowa |
| Wąskie okno 320 px przy zoomie 200 % | ucięcie treści | kontrola kryterium 1, ocena dostępności pozostaje w DS-08 |
| Prywatność w zrzutach dowodowych | dane testowe w PNG | tylko dane syntetyczne prototypów, bez metadanych użytkownika |
| Przeciążenie jednego pliku HTML przez dwa etapy | konflikty | podział elementów (sekcja 4) |

Nie ograniczamy: bezpieczeństwa i prywatności, niezawodności GPS, dostępności, testów na fizycznym urządzeniu, zabezpieczeń CI.

## 8. Koszt i tempo

1 wykonawca na całość, 1 runda weryfikacji, decyzje wizualne w jednej paczce, dowody generowane automatycznie (skrypty + CI), ukierunkowane re-checki po rebase. Wielkość: średni.

## 9. Paczka decyzji wizualnych DS05-P · do zatwierdzenia przez Adama

Bez wdrażania. Rekomendacja Doradcy oznaczona ★. Adam może odpowiedzieć jednym zdaniem („zatwierdzam rekomendacje”).

| ID | Pytanie | A | B | C | Rekomendacja i uzasadnienie |
|---|---|---|---|---|---|
| DS05-P01 | Obszar bezpieczny | Treść i nawigacja respektują `env(safe-area-inset-*)`; tło pełnoekranowe sięga krawędzi (`viewport-fit=cover`) | Treść zawsze w stałym marginesie (np. 16 px), bez `env()` | Bez zmian (stan dziś) | ★ **A**: wygląd pełnoekranowy bez ryzyka pod wycięciem; wartości zapasowe 0 gdy brak wycięcia. B zawyża marginesy na telefonach bez wycięcia. C zostawia ryzyko na urządzeniach z wycięciem (brak pomiaru, L13) |
| DS05-P02 | Szerokie okno (powyżej ok. 480 px) | Jedna kolumna max 480 px wyśrodkowana, tło pełne | Układ dwukolumnowy od 768 px | Rozciąganie do pełnej szerokości | ★ **A**: prototypy są projektowane pod telefon; dwukolumnowość to nowa funkcja i nowy zakres; rozciąganie psuje długość linii tekstu |
| DS05-P03 | Wąskie okno i powiększony tekst | Przepływ treści w jednej kolumnie, zawijanie, brak poziomego przewijania do 320 px i 200 % | Dopuszczone przewijanie poziome dla tablic (wyniki) | Bez zmian | ★ **A**: wymóg dostępności i prosta kontrola w CI; wyjątki tylko jawnie w rejestrze |
| DS05-P04 | Nawigacja a paski systemowe | Nawigacja dolna unosi się nad paskiem gestów o wartość `safe-area-inset-bottom`; wysokość docelowa 48 px bez zmian | Nawigacja przyklejona do krawędzi, rozszerzona o obszar bezpieczny (tło sięga krawędzi, ikony nad nim) | Bez zmian | ★ **B**: tło nawigacji do krawędzi wygląda spójnie, kontrolki w obszarze bezpiecznym i zachowują 48 px (DS03-D02). A zostawia pas tła nad gestami. Zmiana dotyka DS-01, więc wymaga wyraźnej zgody Adama |
| DS05-P05 | Orientacja pozioma | Wspierana tylko w RIDE (mapa/wskaźniki), reszta pionowo, ale bez ucięcia treści | Wspierana wszędzie | Poza zakresem etapu (zapis do DS-09) | ★ **C**: orientacja pozioma w RIDE zależy od prób w terenie (DS-09, brak pomiaru na urządzeniu); w DS-05 tylko kontrola braku ucięcia przy 568×320 |

**Do odpowiedzi:** czy zatwierdzasz DS05-P01…P05 na rekomendację (A, A, A, B, C) albo podajesz wyjątki. Zatwierdzenie decyzji nie startuje etapu; start T01 osobna zgoda.

## 10. Status

**T03 wykonane (2026-12-18), bez odbioru wizualnego:** generator `DS05-T03/scripts/baselines.py` i manifest SHA-256 300 zrzutów (18 stanów, szerokości 320–1280, tekst 100/200 %, insety pionowo i poziomo, belka z ikonami PNG B przy skali 1/2/3, RIDE noc po poprawce T02-FIX), porównanie fail-closed i dwa przebiegi (determinizm) w kroku CI `4VELO DS-01`, test kontraktowy routingu RUN i DEFER/SKIP. Zmienionych zrzutów względem bazy: 0 (bez zmian w prototypach). L05 zamknięte po zielonym CI na dokładnym SHA (wynik w raporcie); **brak pomiaru na urządzeniu** (L13), obowiązuje bez zmian.
**T02 wykonane (2026-12-18), bez odbioru wizualnego:** `navigation.css` w RIDE i aktywnościach, OPERATIONS jednokolumnowe przy powiększonym tekście, kafelki filarów bez ucięcia słów, `viewport-fit=cover` z `shared/layout.css` (inset = 0 bez wycięcia), kontrola CI `layout_check.py`; zrzuty przed/po: 167 identycznych, 37 zmienionych (wszystkie przypisane do punktów 1–3, punkt 4 bez zmiany widocznej). Wyjątki w rejestrze [DS05-T02](DS05-T02/README.md). Fizyczny pomiar safe-area: **brak pomiaru na urządzeniu**. T03, DS05-D02 i L11 bez zmian.

**Poprawka T02 wykonana (2026-12-18), bez odbioru wizualnego:** RIDE (przygotowanie jazdy) przy tekście 200 % bez poziomego przewijania i z pełnym napisem „Rozpocznij”, etykiety obu mostów bez łamania słów; wyłącznie CSS, bez zmian logiki GPS i zapisu jazdy. Wyjątek RIDE usunięty z `layout_check.py` (KNOWN), dodana kontrola co 2 px (320–454 px, dzień i noc). Zrzuty przed/po: 196 identycznych, 20 zmienionych (12 decyzja 1, 8 decyzja 2, 0 nieprzypisanych). **Brak pomiaru na fizycznym urządzeniu** (patrz [DS05-T02-FIX](DS05-T02-FIX/README.md)).

**T01 wykonane (2026-12-18).** Wdrożone tylko: DS05-D04 (pas nawigacji do krawędzi ekranu, kontrola CI `nav-edge`) i spis `layout-inventory` z kontrolą dryfu. DS05-D01…D03 i D05 zapisane, bez wdrożenia (T02). L05 i L11 pozostają otwarte (L11: lista 133 wartości względnych w spisie, klasyfikacja w T02). Fizyczny pomiar safe-area: **brak pomiaru na urządzeniu**.
