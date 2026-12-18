# DS-04 · Nowe warianty ikony roweru (`Aktywności` / jazdy)

Propozycje przeprojektowanej ikony roweru dla dolnego paska nawigacji (`docs/design/prototypes/e5-10`), przygotowane jako zamiennik obu obecnych kształtów: gęstego kolarza w `shared/navigation.js` oraz otwartego zygzaka w `activity-flow/today.js` i `ride-flow/today.js`.

Katalog zawiera wyłącznie nowe pliki robocze (bez zmian w prototypach, CSS i CI).

## Zgodność z DS-04

- Styl liniowy: `fill="none"`, `stroke="currentColor"`, `stroke-linecap="round"`, `stroke-linejoin="round"`.
- Grubość kreski: `2 px` (`stroke-width="2"`).
- Siatka i rozmiar: `viewBox="0 0 24 24"`, docelowo `24 px` w polu dotyku `≥ 48 px`.
- Kolor i kontrast: `currentColor` — czytelne w trybie dzień (ALPINE IVORY `#28221c` na pasku oraz zaznaczeniu) i noc (`#fff5e6` na powierzchni `#272e33` i `#6a4f37`).
- Czytelność i brak zbędnych elementów: dwa koła, rama, kierownica, siodełko; zero wypełnień i zero tekstu.

## Pliki i warianty

- [`plansza-rower.png`](plansza-rower.png) — plansza porównawcza (stan obecny oraz wszystkie 3 warianty w dolnym pasku przy `24 px` i w skali `4×` = `96 px`, w dzień i w nocy).
- [`plansza-rower.html`](plansza-rower.html) — źródło HTML planszy oparte o tokeny z `tokens.css`.
- [`rower-v1-klasyczny.svg`](rower-v1-klasyczny.svg) — **Wariant 1 · Klasyczny diament**: pełna podwójna rama trójkątna (widełki tylne, suport, rura górna i dolna), prosta kierownica i poziome siodełko; koła `r = 3.5`.
- [`rower-v2-szosowy.svg`](rower-v2-szosowy.svg) — **Wariant 2 · Szosowy z barankiem**: rama szosowa z lekko opadającą rurą górną, kolinearne łączenia rur i otwarta kierownica szosowa („baranek” o łuku `r = 2.5`) z wyraźnym prześwitem nad przednim kołem.
- [`rower-v3-geometryczny.svg`](rower-v3-geometryczny.svg) — **Wariant 3 · Geometryczny otwarty**: większe koła (`r = 4`) i otwarta rama bez dolnej poziomej rury przez tylne koło — maksimum światła między liniami i lekkość bliska sąsiednim ikonom `Dzisiaj` i `Konto`.

## Rekomendacja

Rekomendowany wybór do wdrożenia w DS04-T02/P0x: **Wariant 2 (`rower-v2-szosowy.svg`)**.

- Najlepiej oddaje kolarski charakter 4VELO (szosowy „baranek” + dynamiczna geometria ramy), a jednocześnie zachowuje otwarty prześwit wszystkich trójkątów i łuku kierownicy przy `24 px` w dzień i w nocy.
- Jeśli priorytetem ma być maksymalna prostota i jednolita waga optyczna kół względem ikony `Dzisiaj` i `Konto` bez elementu szosowego „baranka”, alternatywą jest **Wariant 3 (`rower-v3-geometryczny.svg`)**.
