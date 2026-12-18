# DS05-T01 · spis układów, okien i obszarów bezpiecznych

18 grudnia 2026 · design/423-first-run · #423 · baza `42bddfdc`

Status: **spis wykonany i sprawdzony technicznie; bez odbioru wizualnego.** Zakres T01 z [karty DS-05](../DS-05_KARTA.md): spis, macierz, lista wartości względnych (L11). Decyzje Adama: [DS-05_DECYZJE.md](../DS-05_DECYZJE.md). W T01 zmieniono wyłącznie to, co wynika z zatwierdzonego DS05-P04-B (pas nawigacji DS-01, patrz [DS05-P0x](../DS05-P0x/README.md)). Reszta prototypów, `tokens.css` i `components.css` bez zmian. T02 i T03 nie zaczęte.

## Metoda i powtarzalność

- [scripts/layout_inventory.py](scripts/layout_inventory.py) generuje [layout-inventory.json](layout-inventory.json): część statyczna (bez przeglądarki, deterministyczna, bez dat) i macierz pomiarowa (`--matrix`, Playwright 1.62.0, Chromium, lokalnie).
- CI (workflow `4VELO DS-01`, krok `layout-inventory`) uruchamia `--check`: spis musi odpowiadać prototypom (numery linii i macierz pominięte, żeby niezwiązane edycje nie czerwieniły kontroli). Zmiana układu bez odświeżenia spisu zatrzymuje CI.
- Dane wyłącznie syntetyczne z prototypów; w JSON brak danych użytkownika.

## Spis (stan `42bddfdc` + P04-B)

| Obszar | Wynik |
|---|---|
| `<meta viewport>` | 11 plików HTML, wszystkie `width=device-width,initial-scale=1`; **żaden bez `viewport-fit=cover`**, żaden bez meta |
| `env(safe-area-inset-*)` | tylko `bottom`: `r1/style.css` (`main`, `max(10px, env())`, bez wartości zapasowej), `bridge.css` i `navigation.css` (z zapasową `0px`). Brak `top`, `left`, `right`. Ponieważ nigdzie nie ma `viewport-fit=cover`, na urządzeniu `env()` = 0 |
| Kontener | `main` w R1 (`container-type:inline-size`, `width:min(454px,100%)`, `min-height:min(100svh,964px)`), `#intro` (`size`), pas nawigacji (`inline-size`). Szerokie okno: kolumna 454 px wyśrodkowana, tło strony piaskowe |
| Punkty łamania | 14: `max-width:850px` (powłoka intro, 2×), `min-width:500px`, `max-height:700px` (R1 2×, intro), `max-width:520px` (components, bridge), `max-width:720px` (ops), kontenerowe `width < 19rem`/`< 12rem` (nawigacja) i `height < 720px` (intro), `prefers-reduced-motion`, `forced-colors` (nie układowe) |
| Jednostki w deklaracjach układu | px 73, % 86, rem 13, em 2, ch 3, `cqh` 29, `cqw` 9, `cqi` 5, `svh` 8, `vw` 5, `vh` 2 |

## Lista wartości względnych (L11, wejście dla T02)

133 deklaracje układu z jednostką względną (`%`, `cq*`, `vh/svh`, `vw`), z czego 17 już przez token `var(--av-…)`. Rozkład po plikach: `first.css` 54, `r1/style.css` 18, `components.css` 13, `bridge.css` 13, `navigation.css` 10, `today.css` 9, `index.html` 5, `ops.css` 4, `ride.css` 3, `activity.css` 2, `registration.css` 2. Pełna lista (plik, linia, właściwość, wartość): `static.relative_layout_values` w JSON. T02 klasyfikuje każdą pozycję: token w `shared/layout.css` (wartość identyczna) albo jawny wpis w rejestrze odstępstw (DS00-10). Trywialne `100%` i `width:100%` zostaną oznaczone jako niewymagające tokenu.

## Macierz ekran × szerokość × zoom tekstu

15 stanów (12 ekranów wejściowych: intro, R1, R1-B…R1-F, RIDE, aktywności, most COMPETE/COOPERATE, OPERATIONS, oraz „Dzisiaj” w R1 F, RIDE i aktywnościach) × 320, 360, 390, 454, 768, 1280 px × tekst 100 % i 200 % (`font-size` korzenia) = **180 stanów**. Pomiar: `scrollWidth > clientWidth` dokumentu.

| Wynik | Liczba |
|---|---|
| bez poziomego przewijania | 179 |
| **z poziomym przewijaniem** | **1**: OPERATIONS, 768 px, tekst 200 % (`scrollWidth` 770 > `clientWidth` 768, nadmiar 2 px) |

Kryterium 1 karty (320 px, także 200 %) dla ekranów zawodnika: **spełnione w mierzonych stanach**. Zoom przeglądarki 200 % mierzy osobno istniejący `ds01-zoom.py`. Wyjątek OPERATIONS 768 px/200 % to rzecz dla T02 (korekta kontenera) albo wpisu w rejestrze; nie naprawiano go w T01 (poza zakresem).

## Ustalenia poza zakresem T01 (pkt 1 i 2 zamknięte w [DS05-T02](../DS05-T02/README.md))

1. (Zamknięte w T02.) **`ride-flow` i `activity-flow` nie ładują `shared/navigation.css`.** Ich pas nawigacji jest bez stylów (ikony SVG bez rozmiaru, pas ok. 2500 px wysokości); stan sprzed T01. Kontrola `nav_edge_check.py` raportuje te dwa ekrany jako KNOWN, nieliczone, tylko dopóki strona rzeczywiście nie ładuje `navigation.css`; po podpięciu arkusza kontrola zaczyna je liczyć. Decyzja, czy to wpis do rejestru, czy poprawka w T02: Adam / koordynator.
2. (Zamknięte w T02.) Brak `viewport-fit=cover`, więc zgodność z DS05-D01 wymaga T02 (meta i `env()` z zapasem 0 w jednym `shared/layout.css`).
3. Fizyczne wycięcie i pasek gestów: **brak pomiaru na urządzeniu** (L13). Kontrola CI używa emulacji (`--av-safe-bottom`), nie `env()` prawdziwego urządzenia.

## Odniesienia

[Karta DS-05](../DS-05_KARTA.md) · [Decyzje](../DS-05_DECYZJE.md) · [DS05-P0x](../DS05-P0x/README.md) · [E5-DS-01](../../Kontrola_E5/E5-DS-01.md)
