# DS-04 · Karta etapu · Ikony i pixel art · T01 i T02 WYKONANE

> Status: **T01 i T02 WYKONANE** (2026-12-18). T02 to porządki 1:1 bez zmiany wyglądu ([DS04-T02](DS04-T02/README.md)). Każda zmiana wyglądu wymaga osobnej decyzji Adama. **Kierunek ikon zmieniony decyzją DS04-D06: SVG wycofywane z UI, docelowo PNG** (sekcja 11); wdrożenie nowych SVG wstrzymane.
> Data: 2026-12-18 · Podstawa: [DS-04-12_KARTY_PROPOZYCJA.md](DS-04-12_KARTY_PROPOZYCJA.md) (sekcja 2), [DS-03_DECYZJE.md](DS-03_DECYZJE.md), [MASTER STATE DS-02 CLOSED](4VELO_MASTER_STATE_2026-12-17_DS-02_CLOSED.md), [DS03-T01](DS03-T01/README.md). Karta bliźniacza: [DS-05_KARTA.md](DS-05_KARTA.md).
> Zakres tego dokumentu: dokumentacja. Żadnych zmian prototypów, CSS, CI ani wdrożeń.

## 1. Cel

Jeden zestaw ikon i jedne zasady pixel artu we wszystkich prototypach `docs/design/prototypes/e5-10`: ten sam rozmiar, grubość, nazwa dla czytnika ekranu i sposób użycia. Ikona nigdy nie jest jedynym nośnikiem znaczenia (DS00-08). W RIDE ikony są wyłącznie statyczne (DS-07E-02).

## 2. Zakres i poza zakresem

**Zakres:** spis ikon i grafik z nazwami dostępnościowymi; jedno źródło ikon liniowych; rozmiary dopasowane do pola dotyku 48 px (DS03-D02); zasady pixel artu (gdzie, skala, bez rozmycia, licencja); zasady użycia ikona / tekst / oba, wpisane do katalogu.

**Poza zakresem:** nowe ilustracje i odznaki bez zatwierdzonej funkcji; wybór generatora grafiki (PixelLab to tylko kandydat, DS-07E-07); animacje ikon (DS-07); układy (DS-05); kontrast i TalkBack na urządzeniu (DS-08); aplikacja mobilna, MVP, wdrożenia; metadane C2PA w PNG (L17, zostają); nawigacja (DS-01, zamknięte).

## 3. Zadania (jeden właściciel na zadanie)

| ID | Zadanie | Właściciel | Wynik | Zmienia prototypy |
|---|---|---|---|---|
| DS04-T01 | Spis i katalog: każda ikona i grafika z miejscem użycia, nazwą dla czytnika i oceną (zostaje / scalić / usunąć); weryfikacja liczb z inwentarza (9 `<svg`, 46 `<img`, 4 PNG marki, znaki tekstowe jako ikony) | Wykonawca DS-04 | `DS04-T01/README.md` + `inventory.json` generowany skryptem | nie |
| DS04-T02 | Porządki bez zmiany wyglądu: jedno źródło ikon, klasy rozmiaru, `aria-hidden` albo nazwa przy każdej ikonie; zrzuty przed/po identyczne | Wykonawca DS-04 (ten sam co T01) | `shared/icons.css` (+ ewentualnie `shared/icons.svg`), zmiany znaczników ikon | tak, tylko elementy ikon |
| DS04-P0x | Zmiany wyglądu wybrane przez Adama (paczka niżej), każda osobny commit z zrzutami przed/po | Wykonawca DS-04 | `DS04-P0x/README.md` | tak, po decyzji |
| DS04-ZAM | Zamknięcie: raport, rejestr odstępstw (DS00-10), suma SHA-256, wpis w MASTER STATE | Archiwista | raport + `DS-04_*.sha256` | nie |

Kolejność T01 → T02 → P0x → ZAM. Jedna runda weryfikacji (Milord) po T02+P0x; Tester tylko gdy CI nie wystarczy; Cerber tylko przy zamknięciu.

## 4. Zależności i brak kolizji z DS-05 (praca równoległa)

- **Wejście:** DS-03 (rozmiary i stany kontrolek; `components.css` po D02–D10), DS-02 zamknięte. Start po zamknięciu/odbiorze DS-03 albo za zgodą Adama na równoległy start końcówki.
- **Pliki DS-04 (wyłączne):** `shared/icons.*`, katalogi `DS04-*`, elementy `<svg>`/`<img>`/znaki-ikony w znacznikach i klasy `av-icon*`.
- **Pliki DS-05 (wyłączne):** `shared/layout.css`, reguły układu i safe-area, katalogi `DS05-*` (patrz [DS-05_KARTA.md](DS-05_KARTA.md)).
- **Pliki wspólne, zamrożone dla obu:** `shared/tokens.css`, `shared/components.css`, `navigation.*`. Zmiana tylko przez zgłoszenie do koordynatora i jedną kolejkę (jeden commit naraz); każda zmiana tokenów aktualizuje `DS-03_TOKENS.sha256`/nowy manifest.
- **Pliki współdzielone fizycznie** (`index.html` i `*.html` ekranów): DS-04 dotyka tylko atrybutów i elementów ikon, DS-05 tylko `<meta viewport>`, kontenerów i klas układu. Przed pushem `git fetch` + `rebase`, bez force. Kolejność merge: kto pierwszy gotowy; drugi rebase i powtórzenie kontroli ukierunkowanej.
- **Dowody:** osobne katalogi (`DS04-*` vs `DS05-*`), osobne manifesty SHA-256. MASTER STATE zapisuje jeden Archiwista przy zamknięciu (nie wykonawcy równolegle).
- DS-06 (stany) czeka na DS-05; DS-04 go nie blokuje.

## 5. Kryteria odbioru

1. Każda ikona ma nazwę dla czytnika albo jest jawnie ozdobna (`aria-hidden="true"`).
2. Żadna ikona nie jest jedynym nośnikiem znaczenia.
3. Zrzuty z T02 identyczne przed i po (próg: 0 różnych pikseli); zmiany z P0x tylko w zatwierdzonych elementach.
4. Pixel art wyświetlany bez rozmycia (`image-rendering` / całkowita skala) i w zapisanej skali.
5. Ikona mieści się w polu dotyku 48 px, nie zmniejsza go (DS03-D02).
6. Wszystkie dotychczasowe kontrole CI (12 z DS-03) zielone, fokus i Tab bez regresji.
7. Każde odstępstwo w rejestrze (DS00-10). Dokumentacja zgodna: guardy `check_docs_*` PASS.

## 6. Dowody i kontrole CI do dodania (automatyzacja zamiast ręcznych przeglądów)

| Kontrola | Co sprawdza | Gdzie |
|---|---|---|
| `icons_check.py` | każdy `<svg>`/`<img>`/ikona-znak ma `aria-hidden` albo nazwę; brak ikon-jedynych-nośników (przycisk z samą ikoną musi mieć `aria-label`) | `shared/`, w istniejącym workflow prototypów |
| „brak lokalnych ikon” | brak `<svg` poza `shared/icons.*` (jak kontrola „brak lokalnych definicji” z DS-03, DS01-09) | j.w. |
| pixel art | `image-rendering` ustawione, naturalny rozmiar vs wyświetlany = całkowita skala | j.w. |
| zrzuty przed/po | identyczność T02 (harness z `DS03-T02/scripts/capture.py` użyty ponownie, bez nowego) | CI + manifest SHA-256 |
| kontrast ikon | tylko pomiar w CI dla ikon informacyjnych (WCAG 1.4.11); bez deklarowania wyniku w słońcu | CI |

Nie osłabiać istniejących bramek ani nie rozszerzać triggerów workflow bez osobnej zgody. Zmiana routingu CI wymaga testu kontraktowego RUN i DEFER/SKIP (reguła Gumball CI Cost Governor); brak APK/prebuild w tym etapie.

## 7. Ryzyka

| Ryzyko | Skutek | Mitygacja |
|---|---|---|
| Znaki tekstowe jako ikony trudne do zliczenia automatycznie | niepełny spis | T01 łączy skrypt i ręczny przegląd; lista w `inventory.json` z oznaczeniem „ręcznie” |
| Ikona jako jedyny nośnik znaczenia | utrata informacji dla czytnika | kontrola `icons_check.py`, wymóg nazwy |
| Kolizja plików z DS-05 w `*.html` | konflikty merge | podział elementów (sekcja 4), rebase, kontrola ukierunkowana |
| Źródło/licencja grafik pixel art | ryzyko prawne | zapis licencji w T01; brak nowych zasobów przed decyzją P04 |
| Metadane C2PA (L17) | gubione przy przetwarzaniu PNG | nie przetwarzać PNG marki; decyzja Adama zachowana |
| Czytelność w słońcu i na małym ekranie | **brak pomiaru na urządzeniu** (L13) | przypisane do DS-08/DS-09; nie deklarować zgodności |
| Prywatność: osadzone metadane w grafikach | wyciek danych | T01 sprawdza metadane PNG (EXIF/tEXt), raport bez wartości wrażliwych |

Nie ograniczamy: bezpieczeństwa i prywatności, dostępności, testów na fizycznym urządzeniu (poza zakresem tego etapu, ale zapisane jako ograniczenie), zabezpieczeń CI.

## 8. Koszt i tempo

1 wykonawca na całość (T01+T02+P0x), 1 runda weryfikacji, decyzje wizualne w jednej paczce (niżej), weryfikacja proporcjonalna do ryzyka (zmiany wyglądu ikon: CI + zrzuty; zmiany znaczników: CI), ukierunkowane re-checki zamiast pełnych audytów. Wielkość: mały–średni.

## 9. Paczka decyzji wizualnych DS04-P · do zatwierdzenia przez Adama

Bez wdrażania. Rekomendacja Doradcy oznaczona ★. Adam może odpowiedzieć jednym zdaniem, np. „zatwierdzam rekomendacje” (jak w DS-03). Plansza porównawcza (A/B/C na realnych ikonach) powstanie w T01, przed wdrożeniem; zatwierdzenie na rekomendację nie wymaga czekania na planszę, jeśli Adam tak zdecyduje.

| ID | Pytanie | A | B | C | Rekomendacja i uzasadnienie |
|---|---|---|---|---|---|
| DS04-P01 | Styl ikon | Liniowe, kreska 2 px na siatce 24 px | Wypełnione | Mieszane (liniowe, wypełnione dla stanu aktywnego) | ★ **A**: spójne z dzisiejszymi SVG (liniowe), najmniej zmian; stan aktywny już niesiony kolorem i tekstem, więc C zbędne |
| DS04-P02 | Rozmiar ikony | 24 px (w polu 48 px) | 20 px w przycisku, 24 px samodzielnie | Bez zmian (lokalnie, różne) | ★ **A**: jeden rozmiar, ikona mieści się w polu dotyku 48 px (DS03-D02); B tylko gdy ikona stoi obok tekstu i 24 px zaburza proporcje |
| DS04-P03 | Pixel art: gdzie wolno | Tylko marka, odznaki i ilustracje (medal, logo, hero, guide) | Także ekrany robocze (RIDE, OPERATIONS) | Bez zasady (stan obecny) | ★ **A**: zgodne z DS-07E-02 (RIDE statyczne, czytelne w ruchu); ekrany robocze wymagają czytelności ponad charakter |
| DS04-P04 | Pixel art: skala i źródło grafik | Całkowita skala (×1, ×2, ×3), `image-rendering: pixelated`; źródło tylko istniejące grafiki, nowe po osobnej decyzji | Jak A, plus wybór generatora (np. PixelLab) już teraz | Bez zasady skali | ★ **A**: bez rozmycia i bez nowych zobowiązań licencyjnych; wybór generatora (DS-07E-07) zostaje poza etapem |
| DS04-P05 | Znaki tekstowe (strzałki, symbole) | Zastąpić ikonami z zestawu, tekst zostaje obok tam gdzie niesie znaczenie | Zostawić znaki tekstowe, dodać tylko nazwy | Mieszane per ekran | ★ **A**: jedno źródło, nazwy dla czytnika; zmiana wyglądu mała (strzałka wstecz w aktywnościach, znaczniki) |

**Decyzja Adama (2026-12-18):** DS04-P01…P05 zatwierdzone w wariancie A (A, A, A, A, A) na rekomendację Doradcy; rejestr: [DS-04_DECYZJE.md](DS-04_DECYZJE.md). Zgoda obejmuje tylko T01; T02 wymaga osobnego startu.

## 10. Status

**T01 WYKONANE** ([DS04-T01](DS04-T01/README.md)); **T02 WYKONANE** ([DS04-T02](DS04-T02/README.md): jedno źródło ikon `shared/icons.js`, kontrole `icons` i `svg-freeze` w CI, zrzuty 1:1); P0x i ZAM nierozpoczęte. Żadna zmiana wyglądu nie jest wdrożona. ✓ i strzałki CSS nie zamieniono (patrz [DS-04_DECYZJE.md](DS-04_DECYZJE.md)). L15 (DS-03) pozostaje otwarte do jego weryfikacji; DS-04 nie zamyka żadnego L.

## 11. Zasady dla kolejnych etapów i przeniesienia UI na mobile (DS04-D06)

Decyzja Adama przekazana przez Doradcę (2026-12-18): **SVG jest wycofywane z UI 4VELO.** Obowiązuje od teraz dla prototypów, kolejnych etapów DS i przeniesienia UI do aplikacji mobilnej (Expo / React Native):

1. Docelowa ikona to autorskie przezroczyste PNG w trzech rozmiarach: 24, 48 i 72 px (1x, 2x, 3x), we wspólnym katalogu; bez nowych SVG, `react-native-svg` i bibliotek ikon SVG w kodzie UI.
2. Mapowanie po znaczeniu (nazwa znaczeniowa → zestaw PNG), nie po nazwie pliku w ekranie; jedno miejsce mapowania (dziś `shared/icons.js`, w mobile osobny moduł).
3. Każda ikona ma dostępną nazwę albo jest jawnie ozdobna; nie jest jedynym nośnikiem znaczenia (DS00-08).
4. Kontrast ikon informacyjnych (WCAG 1.4.11), ostrość przy powiększeniu (zoom 200 %, `devicePixelRatio` 1/2/3, bez ułamkowego skalowania rastra poza zatwierdzonym wyjątkiem) i kontrola regresji w CI (zrzuty przed/po, inwentarz ikon).
5. Do czasu gotowych zamienników PNG działające ikony SVG zostają; CI blokuje **nowe** SVG względem zamrożonej listy ([svg_freeze_check.py](../../prototypes/e5-10/shared/svg_freeze_check.py)), po migracji lista pusta = zero SVG (`--post-migration`).
6. Zakres poza prototypami (aplikacja mobilna, admin, zasoby): [DS04-T02/SVG_ZAKRES.md](DS04-T02/SVG_ZAKRES.md).
