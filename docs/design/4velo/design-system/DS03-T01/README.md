# DS03-T01 · katalog komponentów

17 grudnia 2026 · ALPINE IVORY FROZEN · design/423-first-run · #423 · baza `d5ced57c`

Status: **spis i katalog docelowy, sprawdzone technicznie, bez zmian prototypów i bez odbioru wizualnego.** Zatwierdzenie T01–T02: [karta DS-03](../DS-03_KARTA_PROPOZYCJA.md). Rozbieżności wizualne (P01–P12) są tylko opisane. Żadnej z nich nie wdrożono.

## Zakres i metoda

- Inwentarz z karty DS-03 jest punktem wyjścia. Tu uzupełniono luki: blok `<style>` w `e5-10/index.html`, komponenty z JS i HTML (ARIA, typy pól), macierz stanów i rejestr DS01.
- Źródła: arkusze `first.css`, `r1/style.css`, `r1-b/registration.css`, `r1-c/access.css`, `r1-d/conditions.css`, `r1-f/today.css`, `activity-flow/activity.css`, `ride-flow/ride.css`, `e5-program-bridge/bridge.css`, `e5-operations/ops.css`, `e5-10/index.html` (`<style>`), `shared/tokens.css` (COMPONENT, linie 371–400) oraz markup w plikach `*.js`. Numery linii wg `d5ced57c`.
- Stany wyprowadzone statycznie z reguł CSS (`:hover`, `:active`, `:focus-visible`, `:disabled`, `[aria-invalid]`, `[aria-pressed]`). Pomiar dynamiczny (computed style wszystkich elementów, zrzuty stanów) wykonuje harness T02 ([capture.py](../DS03-T02/scripts/capture.py)).
- Poza zakresem (zgodnie z kartą): nawigacja (`shared/navigation.css`, DS-01), ikony, układy, animacje, aplikacja mobilna.

## Rejestr DS01 i DS-00 powiązany z komponentami

| Pozycja | Treść | Wpływ na DS-03 |
|---|---|---|
| DS01-05 | Przyciski, karty i cienie mają osobne definicje w R1, today.css, bridge.css i ops.css. Zalecenie: warianty główny, wtórny, tekstowy, destrukcyjny, zablokowany i oczekujący; zachować odrębność OPERATIONS | Podstawa katalogu. Wariant „destrukcyjny” = RIDE Zakończ (jedyny w prototypach). „Oczekujący” = R1-B podczas wysyłki (dziś tylko `opacity .8`, bez `aria-busy`). OPERATIONS zachowuje odrębny wariant w T02 |
| DS01-04 | R1 i bridge mają osobne deklaracje skal i marginesów | T02 wspólny arkusz, wartości bez zmian |
| DS01-09 | Test zgodności ekranów nie wykrywa wspólnego regresu wszystkich kopii | T02 dodaje kontrolę „brak lokalnych definicji” |
| DS-07E-28 | „Wspólne tokeny i komponenty, warianty, stany i reguły użycia” (`DS.csv`, status „Do sprawdzenia”) | Ten katalog. Nie oznacza odbioru wzorca |
| DS-07E-29 | „Katalog stanów i bezpiecznych ograniczeń” | Macierz stanów poniżej |
| DS-07E-26 | Dostępność: kontrast, fokus, redukcja ruchu | Luki fokusa w tabeli stanów |
| DS00-04, DS00-05, DS00-06 | Stałe znaczenie i nazwa komponentu; dopuszczone stany; najpierw komponent, potem wariant, na końcu nowy | Zasady katalogu: nowy komponent tylko po wykazaniu braku wariantu |
| DS00-09, DS00-10, DS00-11 | Wynik techniczny ≠ akceptacja; rejestr odstępstw; wersjonowanie | T02 rejestr odstępstw; zmiana wyglądu = P0x |

## Katalog docelowy

Nazwa komponentu = prefiks klasy w T02 (`av-…`). „Dziś” = liczba odrębnych definicji w prototypach. Tokeny: COMPONENT istniejące (`tokens.css`) i planowane w T02 (oznaczone ➕, wartości identyczne jak dziś).

### 1. Przycisk (`av-btn`)

| Wariant docelowy | Dziś (plik:linia) | Stany z reguł | Tokeny |
|---|---|---|---|
| **główny A** (pigułka, gradient, cień) | R1 `style.css:13–14,16`; intro `first.css:15–17`; Dzisiaj `today.css:14,30` (tylko położenie) | aktywny: R1 `filter:brightness(.91)` (`style.css:19`), intro `translateY(2px)` (`first.css:18`) + reguła powłoki `index.html` (patrz P09); fokus: R1 3 px, offset 2; intro offset 1 | `--av-btn-a-face`, `--av-btn-a-shadow`, `--av-btn-a-radius` |
| **główny A, wariant intro** | `first.css:16` (promień 60 px, rozmiar fontu clamp, `min-height:max(52px,15cqw)`, cień z alfą 55 zamiast 44 w `--av-btn-a-shadow`) | j.w. | 60 px literał w arkuszu (token bazowy `--av-radius-60px`) |
| **główny — most zawodnik** | `bridge.css:46,60,62–63` (karta + nadpisanie A) | aktywny: brightness .91 (tylko `.primary`); disabled: płaski (`bridge.css:65`) | j.w. |
| **drugorzędny raised** | R1 `style.css:15–16`; intro `.secondary` dziedziczy `#intro button`; bridge `.athlete button` (karta) | aktywny/fokus jak A | ➕ `--av-btn-secondary-*` (istnieją: `-face`, `-shadow`) |
| **tekstowy / link** | R1 `.links button` `style.css:18`; intro `.minor` `first.css:19`; aktywności `activity.css:12,14` (`.secondary:after` strzałka wstecz); bridge `.athlete button.link`, `.bridge-back button` `bridge.css:66`; R1-C `access.css:2–4` (`.access-link`); R1-D `conditions.css:8` | brak własnego hover; fokus R1 | ➕ link |
| **akcja RIDE** (prostokąt, 16 px) | `ride.css:24–27` + zdublowane `#dashboard` `ride.css:36–39` | fokus noc: `--av-night-focus` (`ride.css:41`); disabled: brak | `--av-ride-end-face`, `--av-night-action-*`, `--av-night-end-*` |
| **akcja RIDE destrukcyjna** (Zakończ) | `ride.css:25,27,37,39` | j.w. | j.w. |
| **kafel-przycisk** (lista R1, Dzisiaj, aktywności) | R1 `.list button` `style.css:22–24,30–31`; `.tile` w `today.css:15`; aktywności `activity.css:5` | aktywny: brightness .91 | `--av-card-face`, `--av-radius-card` |
| **filar** | `today.css:17–23` (4 kolory: `--av-compete/cooperate/explore/progress`) | j.w. | tokeny SEMANTIC filarów |
| **wybór (aria-pressed)** | intro `first.css:24–26` (3 przyciski rąk); bridge `bridge.css:1–3` (przełącznik perspektywy); intro tester `index.html` `aside button[aria-pressed]` | `aria-pressed=true`: oliwka + biały tekst (intro) / piaskowy (bridge) | ➕ `--av-toggle-*` |
| **OPERATIONS** (płaski, domyślny i główny) | `ops.css:24–26`; kopia w `bridge.css:31–33` | fokus offset 3 px; brak aktywnego; brak disabled | `--av-ops-btn-primary-face`, `--av-ops-btn-primary-shadow` |
| punkt dotyku karty (hotspot intro) | `first.css:36–37` | **jedyny hover w całych prototypach**: `inset 0 0 0 2px` ochra | — |

Poza katalogiem (powłoka, nie komponent produktu): przyciski `nav`/`#bodyArea` w `index.html` (absolutne, DS-01), przyciski panelu testera `aside button` (L09).

### 2. Pole tekstowe (`av-field`) i lista wyboru

| Wariant docelowy | Dziś | Stany | Tokeny |
|---|---|---|---|
| **pole tekstowe** (`text`, `email`, `password`; `autocomplete`: `username`, `email`, `new-password`, `current-password`) | `registration.css:6–12`; markup `r1-b/registration.js`, `r1-f/registration.js`, `r1-c/access.js` (`aria-describedby` → komunikat błędu, `aria-invalid`, `required`) | fokus 3 px offset 2 (`:8`); **błąd**: ramka 2 px `--av-error` + tekst błędu (`.field-error`) (`:9–11`); disabled: brak | `--av-field`, `--av-field-border`, `--av-radius-field`, `--av-error`, `--av-focus` ➕ `--av-field-pad-*` |
| **lista wyboru A** (aktywności) | `activity.css:7–8` (padding `.55rem .65rem`) | brak reguły fokusa (UA) | j.w. |
| **lista wyboru B** (RIDE przegląd) | `ride.css:32–33` (padding `.45rem`) | brak reguły fokusa (UA) | j.w. |
| **lista wyboru OPS** | `ops.css:10–11,26` (tło `--av-edge-light`, ramka `--av-brown-806648`, promień `.65rem`) | fokus 3 px offset 3 | tokeny bazowe, nie SEMANTIC (P06) |
| lista wyboru panelu testera (intro) | `index.html` `select` (L09) | — | poza produktem |

### 3. Checkbox (`av-check`)

| Wariant | Dziś | Rozmiar / akcent |
|---|---|---|
| warunki R1-D | `conditions.css:5–6` (`.accept`) | 1,4 rem, `--av-check` |
| aktywności | `activity.css:9–10` | 1,35 rem, `--av-check` |
| most | `bridge.css:10–11` | 1,3 rem, `--av-brown-785020` (inny odcień niż `--av-check` `#784718`) |
| intro (`.xl`, preferencje) | `index.html` `input`, `first.css:27` | 22 px / oliwka `--av-olive-395426` |

Wszystkie: natywny `input[type=checkbox]`, `label` min. 48 px. **Brak własnego stanu fokusa** (UA). `appearance:auto`.

### 4. Rozwijana sekcja (`av-disclosure`)

| Wariant | Dziś | Stany |
|---|---|---|
| dokument R1-D | `conditions.css:1–4` (`details.document` jak pole, `summary` min. 48 px) | fokus 3 px offset 2 |
| ustawienia intro | `first.css:32` (`summary` goły) + `index.html` | brak fokusa (UA) |

### 5. Karta / kafel (`av-card`, `av-tile`)

| Wariant | Dziś | Promień | Cień |
|---|---|---|---|
| kafel Dzisiaj / aktywności / bridge athlete | `today.css:15,27`; `activity.css:4`; `bridge.css:46` (`.athlete .card`, `.board`, przyciski) | `--av-radius-card` 18 px | `--av-shadow-e2` |
| lista R1 (`.list button`) | `style.css:22` | 18 px | `0 3px 4px` inny odcień |
| karta intro | `first.css:20–21` | 19 px | `0 3px 4px` |
| karta OPERATIONS | `ops.css:20` | 1,125 rem (18 px) | `--av-ops-card-shadow` |
| kopia OPS w bridge | `bridge.css:27` (identyczna) | j.w. | j.w. |
| tablica wyników (`.board`) | `bridge.css:46–47` | 18 px | e2 |
| panel prędkości RIDE | `ride.css:10` | 26 px | `0 3px 4px` |
| scena / ilustracja R1 | `style.css:25` | 22 px | `0 4px 6px` |
| zbiorczo | **7 wzorców kart + 3 pokrewne** (panel prędkości, scena, `#lift` w `index.html`) | 5 różnych | 6 różnych |

### 6. Chip (`av-chip`) i etykieta

| Wariant | Dziś | Uwagi |
|---|---|---|
| chip stanu RIDE (2 stany × dzień/noc = 4) | `ride.css:6–9` | promień 1,6 rem; `data-paused` |
| etykieta kontekstu OPS (`.context li`, `.badge`) | `ops.css:15` | **luka w karcie DS-03**: inny kształt chipa (1,25 rem), nie opisany w inwentarzu |

### 7. Komunikat statusu (`av-notice`) — luka uzupełniona

Pasek z lewą krawędzią: `registration.css:13` (3 px, `--av-label`), `activity.css:6`, `ride.css:34` (`.ride-status`), `ops.css:27` (`.notice`, 4 px, `--av-brown-855321`, tło `--av-ivory-fff9ef`), `ride.css:28` (`.ride-confirm`, ramka `currentColor`). Wszystkie `role="status"`. 4 definicje, 2 szerokości krawędzi (3 i 4 px).

### 8. Pozostałe elementy znalezione w uzupełnieniu

`progress` COOPERATE (`bridge.css:73–76`), tekst błędu pola (`registration.css:10–11`), `.tag`, `.eyebrow`, `.badge` — wzorce tekstowe, bez interakcji. Poza katalogiem komponentów interaktywnych; opisane dla kompletności.

## Macierz stanów (z reguł CSS)

Legenda: ✓ reguła istnieje · — brak reguły, działa wygląd domyślny przeglądarki · n/d nie dotyczy.

| Wariant | hover | aktywny (wciśnięty) | fokus klawiatury | disabled | invalid |
|---|---|---|---|---|---|
| główny A / drugorzędny / link (R1) | — | ✓ brightness .91 | ✓ 3 px offset 2 | ✓ w R1-B `opacity .8`; w R1-D płaski | n/d |
| główny (intro) | — | ✓ przesunięcie 2 px + reguła powłoki | ✓ 3 px offset 1 | — | n/d |
| akcje RIDE | — | ✓ (z R1) | ✓, noc: kolor `--av-night-focus` | — | n/d |
| most zawodnik | — | ✓ tylko główny | ✓ offset 3 | ✓ płaski (R1-D) | n/d |
| OPERATIONS | — | — | ✓ offset 3 | — | n/d |
| wybór `aria-pressed` | — | — | wg bazowego przycisku | n/d | n/d |
| hotspot intro | ✓ ramka 2 px | ✓ powłoka | ✓ | — | n/d |
| pole tekstowe | — | n/d | ✓ 3 px offset 2 | — (brak pola disabled) | ✓ ramka 2 px + tekst |
| lista wyboru R1 / RIDE | — | n/d | — | — | — |
| lista wyboru OPS | — | n/d | ✓ offset 3 | — | — |
| checkbox | — | n/d | — | — | — |
| summary R1-D | — | n/d | ✓ | n/d | n/d |
| summary intro | — | n/d | — | n/d | n/d |

Wnioski: hover istnieje tylko w jednym miejscu (hotspot intro); lista wyboru, checkbox i `summary` intro nie mają własnego fokusa. To luki do decyzji w DS-06/DS-08, nie zmiany w T02.

## Wartości min. wysokości i promienie (uzupełnienie liczb z karty)

- Pole dotyku: **48 px** (R1, pola, checkbox, tablica, ops `select`), **44 px** (ops i most-organizator `button`), główny 52 px (`max(52px,14cqw)`), intro `max(52px,15cqw)`, RIDE 52/54 px.
- Promienie komponentów (11 wartości z karty): 60 px (intro główny), 48 px (A), 30 px (most zawodnik), 22 px (scena R1), 26 px (panel RIDE), 19 px (karta intro), 18 px (karta, kafel), 16 px (RIDE przyciski), 1,6 rem (chip), 1,4 rem (OPS przycisk), 12 px/.65 rem (pole).

## Rozbieżności wizualne do decyzji Adama (P01–P12)

Stan na dzień spisu (T01): nic z poniższych nie było wdrożone. Decyzje Adama z 2026-12-18 i ich status: [DS-03_DECYZJE.md](../DS-03_DECYZJE.md). Podgląd wariantów P01–P05: [p0x-warianty.png](p0x-warianty.png) (źródło [p0x-warianty.html](p0x-warianty.html), czcionka zastępcza).

| ID | Rozbieżność | Ekrany | Warianty | Skutek |
|---|---|---|---|---|
| P01 | Wyłączony przycisk: 3 wzorce (R1-B `opacity .8`; R1-D i most płaski kamień; reszta brak) | R1-B wysyłka, R1-C/D/E/F dostęp i warunki, most zapis | A płaski kamień wszędzie · B 50% krycia · C bez zmian | A: R1-B podczas wysyłki zmienia wygląd. B: niski kontrast. Formalnie DS-06 |
| P02 | Pole dotyku 44 vs 48 px | OPERATIONS, most-organizator | A 48 px wszędzie · B 44 px wszędzie · C zostaje per profil | A: OPERATIONS +4 px na przycisk. B: aplikacja −4 px. C: dwa standardy w katalogu |
| P03 | 11 promieni (przyciski: 60/48/30/16/14 px, 1,4 rem) | intro, R1, RIDE, most, OPERATIONS | A 3 wartości (48/16/18) · B 2 (RIDE pigułka, wymaga zmiany DS02-D03) · C bez zmian | RIDE prostokątny zostaje wg DS02-D03 w A |
| P04 | Przyciski OPERATIONS płaskie vs wypukłe | OPERATIONS, most-organizator | A wypukłe jak w aplikacji · B tylko główny wypukły · C płaskie (dziś) | A wspólny język, traci charakter narzędzia. DS01-05: „zachować odrębność” |
| P05 | Checkbox: 4 rozmiary, 2 akcenty | R1-D, aktywności, most, intro | A 1,4 rem + `--av-check` · B bez zmian | A: zmiana o 0,05–0,1 rem i odcień w moście |
| P06 | Pole i lista wyboru: 4 paddingi, OPS bez tokenów SEMANTIC (inna ramka `#806648` zamiast `#876e55`, inne tło) | rejestracja, aktywności, RIDE przegląd, OPERATIONS | A jedno pole dla wszystkich · B OPS zostaje odrębne | A: zmiana wysokości/ramki OPS |
| P07 | Pole w błędzie zmienia ramkę z 1 na 2 px (przesunięcie treści o 1 px) | R1-B, R1-C, R1-F rejestracja | A zachować ramkę 2 px, ukryć przesunięcie (inset) · B bez zmian | A: zmiana geometrii o 1 px |
| P08 | Karty: 7 wzorców, 5 promieni, 6 cieni | wszystkie | A 3 wzorce (kafel, karta, panel) · B 2 · C bez zmian | zmiana kształtów kart w intro (19→18 px), RIDE panel 26 px |
| P09 | Stan wciśnięty: R1 brightness .91, intro translateY + reguła powłoki, OPS brak | wszystkie przyciski | A jeden (brightness) · B jeden (przesunięcie) · C bez zmian | A: intro traci przesunięcie |
| P10 | Obwódka fokusa: offset 1 / 2 / 3 px, noc innym kolorem | intro, R1, OPS | A offset 2 wszędzie · B bez zmian | A: intro i OPS: obwódka o 1 px bliżej/dalej |
| P11 | Komunikat statusu: krawędź 3 vs 4 px, 4 definicje tła | R1, aktywności, RIDE, OPERATIONS | A jedna (3 px) · B per profil | mała zmiana OPERATIONS |
| P12 | Brak fokusa i hover: lista wyboru, checkbox, `summary` intro, hotspot | R1-D, aktywności, intro | A dodać wspólną obwódkę fokusa · B bez zmian | to nowa funkcja wyglądu (DS-06/DS-08); nie jest odtworzeniem 1:1 |

Bez nowej decyzji: tryb ciemny tylko w RIDE (L12), prostokątne przyciski RIDE (DS02-D03).

## Czego nie zrobiono

- Nie zmieniono prototypów w T01. Nie badano aplikacji mobilnej ani urządzeń (L13).
- Hover/aktywny/fokus nie były mierzone na każdym wariancie w T01 ręcznie; dynamiczny dowód stanów (zrzuty elementów, computed style) jest w T02.
