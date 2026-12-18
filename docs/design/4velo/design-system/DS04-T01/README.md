# DS04-T01 · spis i katalog ikon i grafik

18 grudnia 2026 · design/423-first-run · #423 · baza `42bddfdc`

Status: **spis wykonany, sprawdzony technicznie, bez zmian prototypów i bez odbioru wizualnego.** Zgoda Adama obejmuje tylko T01; T02 nie rozpoczęto. Decyzje DS04-P01…P05 (A, A, A, A, A, na rekomendację Doradcy): [DS-04_DECYZJE.md](../DS-04_DECYZJE.md).

## Metoda i dowody

- [`scripts/inventory.py`](scripts/inventory.py): skan statyczny `docs/design/prototypes` (`*.html`, `*.js`, `*.css`, bez testów i bez `previews/`), bez przeglądarki i bez sieci, tylko biblioteka standardowa Pythona. Wynik deterministyczny (bez znaczników czasu): [`inventory.json`](inventory.json).
- Uruchomienie: `python ../4velo/design-system/DS04-T01/scripts/inventory.py . --out <plik> --check ../4velo/design-system/DS04-T01/inventory.json` z katalogu `docs/design/prototypes`.
- Prywatność: z PNG raportowane są tylko nazwy i rozmiary fragmentów (chunków), nigdy ich wartości.
- Ręczny przegląd: znaki tekstowe i pseudo-elementy CSS mają w JSON pole `manual_review` z oznaczeniem `ręcznie` (ryzyko z karty: nie da się ich w pełni zliczyć automatycznie). Skrypt wymusza kompletność przeglądu licznikiem `unreviewed_glyphs_or_pseudo`.
- Kontrola w CI (workflow `4VELO DS-01`, krok `icons-inventory`): na świeżym skanie wymaga, żeby każdy `<svg>` miał `aria-hidden="true"` albo nazwę, a każdy `<img>` miał `alt`; różnica liczb względem migawki jest tylko raportowana, bo numery linii zmieniają inne etapy. Test negatywny (lokalnie, kod wyjścia 1): usunięcie `aria-hidden` z jednego `<svg>` i `alt` z jednego `<img>` daje `FAIL`.

## Weryfikacja liczb z inwentarza

| Pozycja | Inwentarz karty | Skan | Zgodność |
|---|---|---|---|
| `<svg` (miejsca w kodzie) | 9 | 9, wszystkie `aria-hidden="true"`, 0 bez nazwy | zgodne |
| `<img` (miejsca w kodzie) | 46 | 46: 37 z opisem, 9 ozdobnych (`alt=""`), 0 bez `alt` | zgodne |
| PNG marki | 4 | 4 (`logo`, `hero`, `guide`, `medal`) | zgodne |
| znaki tekstowe jako ikony | „do zliczenia” | 6 znaków w 5 miejscach + 4 pseudo-elementy CSS (po przeglądzie ręcznym: 1 ikona-znak, 2 strzałki CSS, 1 grafika tła, 1 gradient, reszta tekst) | uzupełnione |
| `image-rendering` | — | 0 deklaracji | patrz „Pixel art” |

„Miejsce w kodzie” to wystąpienie w szablonie, a nie liczba elementów w DOM (np. `logo.png` jest w 15 plikach i w jednym ekranie występuje raz). Dodatkowo 75 PNG podglądu belki (`assets/NNN-{l,p,v}N.png`) używanych przez `demo.js` i `first.js`: są zrzutami interfejsu, nie ikonami; `demo.js` oznacza je jako ozdobne.

## Katalog ikon SVG (9 miejsc, 10 kształtów)

Wszystkie `aria-hidden="true"`; znaczenie niesie widoczny tekst obok (etykieta zakładki, nazwa filaru, „Rozpocznij jazdę”), więc żadna nie jest jedynym nośnikiem znaczenia (kryterium 2). Siatka 24; wszystkie liniowe (`stroke`, zgodne z DS04-D01) poza ICO-play (wypełniony trójkąt, kolor `--av-brown-674723`).

| ID | Nazwa dla czytnika | Gdzie | Ocena |
|---|---|---|---|
| ICO-home | Dzisiaj | nawigacja dolna | zostaje |
| ICO-activities-shared | Aktywności | `shared/navigation.js` (R1-F, most) | zostaje, wersja wzorcowa |
| ICO-activities-flow | Aktywności | własna kopia w `activity-flow/today.js` i `ride-flow/today.js` | **scalić** z wersją wzorcową; **kształt jest inny** (rower), więc to zmiana wyglądu, nie T02 |
| ICO-cup | Filary / COMPETE | nawigacja i karta filaru | zostaje; to samo znaczenie w dwóch miejscach (DS00-04) |
| ICO-team | Organizacje / COOPERATE | nawigacja i karta filaru | zostaje; j.w. |
| ICO-account | Konto | nawigacja | zostaje |
| ICO-map | Mapa | nawigacja | zostaje |
| ICO-explore | EXPLORE | karta filaru | zostaje |
| ICO-progress | PROGRESS | karta filaru | zostaje |
| ICO-play | Rozpocznij jazdę | przycisk główny Dzisiaj | zostaje; ozdobna |

**Duplikacja źródła:** 9 z 10 kształtów występuje w co najmniej 2 plikach, większość w 3 (`shared/navigation.js`, `activity-flow/today.js`, `ride-flow/today.js`; `r1-f/today.js` powtarza ścieżki filarów i „play”). To powód jednego źródła ikon w T02 (`shared/icons.*`).

**Rozmiary i kreska dziś** (reguły CSS, `svg_size_rules` w JSON) a decyzje D01/D02: nawigacja `7cqi`/`8cqi` z kreską 1,55; karty filarów 28 px z kreską 1,65; przycisk „play” 27 px; most `1.35rem` z kreską 1,7. Docelowo 24 px i kreska 2 px; wdrożenie jest zmianą wyglądu (zrzuty przed/po), więc po T02.

## Grafiki PNG (4 marki)

| Plik | Wymiary | Użycie | Nazwa dla czytnika | Metadane (nazwy chunków) | Ocena |
|---|---|---|---|---|---|
| `logo.png` | 524×120 | 15 plików | „4VELO” | `sBIT`, `sRGB` | zostaje; płaska grafika, nie pixel art |
| `hero.png` | 908×606 | 6 plików + tło CSS R1-F | „Kolarz na alpejskiej drodze nad jeziorem” albo ozdobna | `sBIT`, `sRGB` | zostaje |
| `guide.png` | 390×844 | intro, tło CSS (R1, most) | długi opis w `first.js:31`; wycinek `topic` ozdobny | `sBIT`, `sRGB` | zostaje; **tekst jest wypalony w obrazie** (WCAG 1.4.5), do DS-08 |
| `medal.png` | 1254×1254 | intro | ozdobny | `caBX` 23 654 B (manifest C2PA) | zostaje; PNG marki nieprzetwarzane (L17) |

## Pixel art (decyzje D03, D04)

Skan nie znajduje żadnej grafiki w natywnej siatce pixel artu (sonda: udział równych sąsiednich pikseli 0,26–0,94, brak bloku 2–8 px; wyniki w `brand_png.*.pixel_probe`). `hero`, `guide` i `medal` to malarskie ilustracje w stylu pixel art, `logo` to płaska grafika. Wyświetlane są w skali ułamkowej (`width:%` i `object-fit:cover`). Włączenie `image-rendering: pixelated` na tych plikach pogorszyłoby obraz (postrzępione krawędzie), a całkowita skala nie jest osiągalna bez zmiany układu. Dlatego zapisano D04 tak, że reguła dotyczy natywnych zasobów pixel artu, a istniejące cztery pozostają ilustracjami; dziś nie ma więc do przełączenia nic. Pixel art w ekranach roboczych (RIDE, OPERATIONS): brak (zgodne z D03).

## Znaki tekstowe i pseudo-elementy CSS (przegląd ręczny)

| Miejsce | Znak / element | Ocena |
|---|---|---|
| `e5-program-bridge/bridge.js:79` | `✓` przed liczbą km | **ikona-znak**; czytnik odczyta „check mark”; zastąpić ikoną z `aria-hidden` (D05) |
| `e5-10/first.css:16` | strzałka „dalej” rysowana obramowaniem (`:after`) | ozdobna; zastąpić ikoną z zestawu (D05) |
| `e5-10/shared/components.css:10` | strzałka na `.primary`/`.secondary` (w aktywnościach „wstecz”) | ozdobna; j.w. |
| `e5-program-bridge/bridge.css:35` | `guide.png` jako tło karty | ozdobna grafika, zostaje |
| `e5-10/r1-f/today.css:6` | gradient przejścia | nie ikona |
| `e5-operations/ops.js:48` | `→` w „Organizacja → program → wersja” | znak w tekście ścieżki, zostaje |
| `e5-10/index.html:69`, `demo.js:3`, `ride-flow/index.html:6` | `← →`, `×`, `→` | panel testera i tytuł, nie ikony |

## Co z tego wynika dla T02 (bez rozpoczynania)

1. Jedno źródło ikon: 10 kształtów, 3 kopie definicji; kolizja w `ICO-activities-*` wymaga wyboru kształtu (zmiana wyglądu).
2. Brak ikon-jedynych-nośników dziś; kontrola `icons_check.py` z karty może zacząć od istniejącej kontroli niezmienników.
3. Reguła pixel artu D04 nie ma dziś zasobu do zastosowania.

## Ograniczenia

Skan statyczny: nie mierzy rozmiarów wyświetlanych w przeglądarce i nie ocenia kontrastu ikon (kryterium DS-08); czytelność w słońcu i dotyk na urządzeniu: **brak pomiaru na urządzeniu**. Zrzuty przed/po: nie dotyczą T01 (0 zmienionych zrzutów, prototypy bez zmian).
