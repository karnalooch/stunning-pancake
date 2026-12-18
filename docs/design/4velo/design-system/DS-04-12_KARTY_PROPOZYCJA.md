# DS-04 … DS-12 · Plan etapów i karta DS-04 · PROPOZYCJA DO ZATWIERDZENIA

> Status: **PROPOZYCJA**. Żaden z etapów DS-04 … DS-12 nie jest rozpoczęty. Start każdego etapu wymaga osobnej decyzji Adama.
> Data: 2026-12-17 · Podstawa: DS-00 v0.1 (rejestr prac, DS00-01…12), MASTER STATE DS-02 CLOSED, rejestr L01–L17 z `DS02_RAPORT_ODBIOROWY.md`, `DS-03_KARTA_PROPOZYCJA.md`, krótki inwentarz tylko do odczytu `docs/design/prototypes/e5-10`.
> Zakres tego dokumentu: jedna pełna karta (DS-04) i krótka tabela DS-05…DS-12. Pełne karty DS-05…DS-12 powstaną dopiero przed startem danego etapu.

## 1. Tabela wszystkich etapów

Wielkość: mały (kilka godzin pracy wykonawcy), średni (1–2 dni), duży (kilka dni lub wymaga urządzenia).

| Etap | Cel w jednym zdaniu | Zależy od | Wielkość | Zamyka L | Prawdziwy telefon | Rekomendacja |
|---|---|---|---|---|---|---|
| DS-03 | Jeden katalog przycisków, pól, kart i kontrolek (osobna karta) | DS-02 | średni | L15 | nie | Pierwszy. Czeka na Twoją decyzję |
| **DS-04** | Jeden zestaw ikon i zasady pixel artu (pełna karta niżej) | DS-03 (rozmiary i stany kontrolek) | mały–średni | — | nie | Po DS-03. Zasady ikon można zacząć równolegle z końcówką DS-03 |
| DS-05 | Układy ekranów, okna i obszary bezpieczne (wycięcia, paski systemowe, wąskie i szerokie okno, PW-05) | DS-03 | średni | L05, L11 | **brak pomiaru na urządzeniu** (safe-area na prawdziwym wycięciu) | Równolegle z DS-04, bo dotyczą innych plików |
| DS-06 | Stany, błędy i odzyskiwanie: pusty, ładowanie, błąd, brak uprawnień, wyłączony (PW-02…04) | DS-03, DS-05 | średni | L08 (L09 poza produktem) | nie | Po DS-05. Można połączyć z DS-07 w jedną transzę |
| DS-07 | Ruch i haptyka: animacje, ograniczenie ruchu, wibracje | DS-03, DS-06 | mały–średni | — | **brak pomiaru na urządzeniu** (haptyka tylko na telefonie; ruch da się ocenić w przeglądarce) | Połączyć z DS-06 albo zrobić tuż po nim |
| DS-08 | Dostępność i ergonomia: klawiatura, czytnik, dotyk, kontrast, zoom | DS-03…DS-07 (ma sens na gotowych komponentach) | duży | L01, L04, L06, L07, L16, część L13 | **brak pomiaru na urządzeniu** (TalkBack, rękawiczki, zoom systemowy) | Dopiero po DS-07. Część w przeglądarce zrobi wykonawca, część wymaga Ciebie z telefonem |
| DS-09 | Jazda (RIDE): czytelność w słońcu, tryb nocny, ciągłość zapisu | DS-03, DS-05, DS-07, DS-08 | duży | L10, L12, część L13 | **brak pomiaru na urządzeniu** (słońce, noc, jazda w terenie) | Odłożyć do chwili, gdy masz telefon i czas na jazdę testową |
| DS-10 | Wydajność i energia: płynność, zużycie baterii, pamięć | DS-07, DS-09 | duży | część L13 | **brak pomiaru na urządzeniu** (całość) | Odłożyć. Bez aplikacji mobilnej i telefonu nie ma czego mierzyć |
| DS-11 | Regresja i CI: wzorce zrzutów i zgodność między ekranami | DS-03…DS-09 (co ma pilnować) | średni | — | nie | Kontrole można dokładać na bieżąco przy każdym etapie; osobny etap tylko do domknięcia |
| DS-12 | Zgodność i gotowość: przegląd całości przed audytami technicznymi | wszystkie | mały–średni | wszystkie otwarte L | częściowo (korzysta z wyników DS-08…10) | Ostatni. Nie łączyć z niczym |

L02, L03 są już zamknięte, L14 przekazane ChatGPT (D05), L17 zachowane Twoją decyzją, L09 poza produktem.

### Rekomendacja kolejności (skrót)

1. **Najpierw DS-03**, bo ikony, układy i stany opierają się na gotowych komponentach.
2. **DS-04 i DS-05 równolegle** (inne pliki, mało kolizji), potem **DS-06 + DS-07 jako jedna transza**.
3. **DS-08** dopiero na ukończonych komponentach; część wymaga prawdziwego telefonu.
4. **DS-09 i DS-10 odłożone** do chwili, gdy będzie telefon i aplikacja do pomiarów (brak pomiaru na urządzeniu).
5. **DS-11 dokładany na bieżąco**, **DS-12 na końcu**.

## 2. Karta DS-04 · Ikony i pixel art

### Co dostaniesz

Jeden spójny zestaw ikon i jedne zasady pixel artu: ta sama grubość, rozmiar, nazwa dla czytnika ekranu i sposób użycia we wszystkich prototypach. Ikona nigdy nie jest jedynym nośnikiem znaczenia (DS00-08). Pixel art zostaje tam, gdzie jest zatwierdzony (marka, odznaki, ilustracje), a w RIDE ikony są wyłącznie statyczne (DS-07E-02).

### Co obejmuje

- Spis wszystkich ikon i grafik w `docs/design/prototypes/e5-10` oraz ich nazw dostępnościowych.
- Jeden zestaw ikon liniowych (rozmiary, grubość, dopasowanie do pola dotyku z DS-03).
- Zasady pixel artu: gdzie wolno, w jakiej skali, jak wyświetlać bez rozmycia, licencja źródła.
- Zasady użycia (kiedy ikona, kiedy tekst, kiedy oba) wpisane do katalogu.

### Czego nie obejmuje

Nowe ilustracje i odznaki bez zatwierdzonej funkcji, wybór generatora grafiki (PixelLab to tylko kandydat, DS-07E-07), animacje ikon (DS-07), układy (DS-05), kontrast i testy czytnika na urządzeniu (DS-08), aplikacja mobilna, MVP, wdrożenia. Pliki z metadanymi C2PA (L17) zostają bez zmian.

### Jak jest dziś (inwentarz tylko do odczytu, e5-10)

| Rodzaj | Stan dziś |
|---|---|
| Ikony SVG wstawiane w kodzie | 9 wystąpień `<svg` w 4 plikach (nawigacja 1, ekran Dzisiaj w 3 wariantach: 3 + 3 + 2) |
| Obrazy PNG marki w `assets/` | 4 grafiki PNG (logo, hero, guide, medal) oraz font Instrument Sans (TTF) |
| Użycia obrazów w kodzie | 46 tagów `<img` (odwołania do `assets/…png`: logo 28, hero 14, guide 4, medal 1) |
| Znaki tekstowe jako ikony (strzałki, znaczniki, symbole) | występują w wielu plikach JS/HTML; nie ma wspólnej listy ani nazw |
| Biblioteka ikon | brak; każdy ekran rysuje własne |
| Pixel art | medal 1254 × 1254 px (RGBA) i grafiki marki; brak udokumentowanej skali ani zasady wyświetlania |
| Zrzuty referencyjne w `assets/` | 79 PNG (320–454 px, stany l/p/v), to dowody, nie ikony |

Liczby to szybki odczyt na dzień 2026-12-17; T01 je zweryfikuje i uzupełni (w szczególności znaki tekstowe, których zliczenie wymaga ręcznego przeglądu).

### Zależności

- **DS-03** (katalog komponentów): ikona jest częścią przycisku, pola i kafla; rozmiar musi pasować do pola dotyku 44/48 px (Twoja decyzja z DS-03).
- DS-02 (tokeny koloru i odstępów) jest zamknięte i wystarcza.

### Jak to zrobimy

1. **T01 – spis i katalog.** Lista wszystkich ikon i grafik z miejscem użycia, nazwą dla czytnika i oceną (zostaje, scalić, usunąć). Bez zmian w prototypach.
2. **T02 – porządki bez zmiany wyglądu.** Jedno źródło ikon, wspólne klasy rozmiaru, `aria-hidden` lub nazwa przy każdej ikonie. Zrzuty przed i po identyczne.
3. **P0x – zmiany wyglądu.** Tylko te, które wybierzesz (lista niżej).
4. **Zamknięcie.** Jeden raport, rejestr odstępstw, suma SHA-256, wpis w MASTER STATE.

### Kiedy uznajemy etap za gotowy

- Każda ikona ma nazwę dla czytnika albo jest jawnie ozdobna.
- Żadna ikona nie jest jedynym nośnikiem znaczenia.
- Zrzuty z T02 identyczne przed i po; wszystkie dotychczasowe kontrole CI zielone.
- Pixel art wyświetlany bez rozmycia i w zapisanej skali.
- Każde odstępstwo w rejestrze (DS00-10).

### Ile to kosztuje

- 1 wykonawca, 1 runda weryfikacji.
- Tester tylko, gdy CI nie wystarczy. Archiwista i Cerber tylko przy zamknięciu.
- Wielkość: mały–średni.

### Twoje decyzje wizualne (później, w P0x, każda osobno)

1. **Styl ikon:** liniowe, wypełnione czy mieszane; grubość kreski.
2. **Rozmiar ikony:** 20/24 px i relacja do pola dotyku.
3. **Pixel art:** gdzie wolno (tylko marka i odznaki, czy też ekrany robocze) oraz wybór źródła grafik.
4. **Znaki tekstowe** (strzałki, symbole) zamiast ikon lub obok nich.

### Co wymaga prawdziwego telefonu

Sama praca nie wymaga. Ocena czytelności ikon w słońcu i na małych ekranach to **brak pomiaru na urządzeniu** (L13), przypisana do DS-08/DS-09.

### Aktualizacja 2026-12-18 · ikony: SVG wycofane, docelowo PNG (DS04-D06)

Decyzja Adama przekazana przez Doradcę (2026-12-18): **SVG jest wycofywane z UI 4VELO.** Obowiązuje od teraz dla prototypów, kolejnych etapów DS i przeniesienia UI do aplikacji mobilnej (Expo / React Native):

1. Docelowa ikona to autorskie przezroczyste PNG w trzech rozmiarach: 24, 48 i 72 px (1x, 2x, 3x), we wspólnym katalogu; bez nowych SVG, `react-native-svg` i bibliotek ikon SVG w kodzie UI.
2. Mapowanie po znaczeniu (nazwa znaczeniowa → zestaw PNG), nie po nazwie pliku w ekranie; jedno miejsce mapowania (dziś `shared/icons.js`, w mobile osobny moduł).
3. Każda ikona ma dostępną nazwę albo jest jawnie ozdobna; nie jest jedynym nośnikiem znaczenia (DS00-08).
4. Kontrast ikon informacyjnych (WCAG 1.4.11), ostrość przy powiększeniu (zoom 200 %, `devicePixelRatio` 1/2/3, bez ułamkowego skalowania rastra poza zatwierdzonym wyjątkiem) i kontrola regresji w CI (zrzuty przed/po, inwentarz ikon).
5. Do czasu gotowych zamienników PNG działające ikony SVG zostają; CI blokuje **nowe** SVG względem zamrożonej listy ([svg_freeze_check.py](../../prototypes/e5-10/shared/svg_freeze_check.py)), po migracji lista pusta = zero SVG (`--post-migration`).
6. Zakres poza prototypami (aplikacja mobilna, admin, zasoby): [DS04-T02/SVG_ZAKRES.md](DS04-T02/SVG_ZAKRES.md).

### Prace migracyjne poza prototypami (NIEROZPOCZĘTE)

Wynikają z doprecyzowania DS04-D06 ([DS-04_DECYZJE.md](DS-04_DECYZJE.md#doprecyzowanie-ds04-d06-2026-12-18)). Każda wymaga zgody Adama przed startem; żadna nie jest zaczęta. Zakres wyjściowy: [DS04-T02/SVG_ZAKRES.md](DS04-T02/SVG_ZAKRES.md).

| Id | Zakres | Status |
|---|---|---|
| MIG-ADMIN-SVG | `admin/`: `lucide-react` (68 plików), `@tabler/icons-react` (3 pliki), `public/favicon.svg`, `public/icons.svg`, inline `<svg` w `LoginPage.tsx` i `liveMapMarkers.ts`; `assets/branding/*.svg` i `assets/admin/icons_admin.svg` (źródła poza dystrybucją, wzór marki zachowany); generatory dostarczające PNG | NIEROZPOCZĘTE, wymaga zgody Adama |
| MIG-MOBILE-SVG | `mobile/src/navigation/ProductTabIcon.tsx` na PNG 24/48/72 px; potem usunięcie `react-native-svg` i `react-native-svg-transformer` z `mobile/package.json` (zmiana manifestów, nie auto-merge) | NIEROZPOCZĘTE, wymaga zgody Adama |

## 3. Do zatwierdzenia teraz

Czy zatwierdzasz **kolejność z rekomendacji (sekcja 1)** i kartę DS-04 jako gotową do startu po DS-03? Pełne karty DS-05…DS-12 przygotuję dopiero przed startem danego etapu.
