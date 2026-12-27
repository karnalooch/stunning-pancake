# Document

| | |
|--|--|
| **Status** | ✅ Active |
| **Owner role** | Documentation maintainer |
| **Last reviewed** | 2026-09-30 |
| **Audience** | Zobacz dokument kanoniczny |
| **lang** | pl |
| **translation** | [English](../../compliance/MAP_BASEMAP_LICENSING.md) |
| **canonical_path** | docs/pl/compliance/MAP_BASEMAP_LICENSING.md |
---

| | |
|--|--|
| **Stan** | ✅Aktywny |
| **Rola właściciela** | Produkt / Informacje prawne |
| **Ostatnia recenzja** | 2026-09-30 |
| **Publiczność** | Produkt, Legalny |
| **Indeks** | [COMPLIANCE_INDEX.md](../../compliance/COMPLIANCE_INDEX.md) |

## Dostawca w użyciu

| Powierzchnia | Domyślny styl | Adres URL stylu |
|------------|----------------|---------------|
| Admin live map (`LiveMap.tsx`) | Positron | `https://tiles.openfreemap.org/styles/positron` |
| Admin heatmap (`GlobalHeatmap.tsx`) | Dark | `https://tiles.openfreemap.org/styles/dark` |
| Mobile Ride / Explore | **4VELO Ride v1** — fork Liberty w repo | `mobile/assets/map/4velo-ride-v1.json` → źródła OpenFreeMap |

**Host:** [OpenFreeMap](https://openfreemap.org/) publiczna instancja kafelka (`tiles.openfreemap.org`).

**Mapy w aplikacji mobilnej są wyłączone, dopóki rowerzysta ich nie włączy** (#719): jeden wyłącznik „Mapy” w Ustawieniach obejmuje wszystkie mapy. Gdy jest wyłączony, MapLibre się nie montuje i do OpenFreeMap nie wychodzi żadne zapytanie; zapisana trasa to sama linia bez podkładu. Gdy jest włączony, mapa istnieje tylko na widocznym ekranie i z aplikacją na wierzchu. OpenFreeMap widzi wtedy adres IP telefonu i oglądany obszar. MapLibre trzyma na telefonie własną pamięć podręczną kafelków; wyłączenie map zleca jej wyczyszczenie (błąd trafia tylko do logu, mapy i tak się wyłączają). Gdy nie da się zapisać „wyłączone”, aplikacja usuwa zapisany wybór (brak wartości znaczy „wyłączone”); gdy i to zawiedzie, Ustawienia mówią, że mapy są wyłączone tylko do zamknięcia aplikacji.

**Dlaczego nie mapy bazowe CARTO:** Mapy bazowe CARTO hostowane pod adresem `basemaps.cartocdn.com` nie są objęte licencją na nieograniczone komercyjne wykorzystanie w aplikacjach innych firm bez umowy CARTO. Usunęliśmy je z panelu administracyjnego.

## Użytek komercyjny

- **Projekt OpenFreeMap:** licencja MIT; witryna wyraźnie stwierdza, że ​​[dozwolone jest wykorzystanie komercyjne] (https://openfreemap.org/).
- **Dane mapy:** OpenStreetMap na podstawie [Licencji Open Database (ODbL)](https://www.openstreetmap.org/copyright). ODbL zezwala na wykorzystanie komercyjne pod warunkiem podania źródła.
- **Rozwidlenia stylów:** Pochodzą ze stylów społeczności OpenMapTiles (kod klauzuli BSD-3, projekt CC BY 4.0 tam, gdzie ma to zastosowanie). Zobacz [openfreemap-styles LICENSE.md](https://github.com/hyperknot/openfreemap-styles/blob/main/LICENSE.md).

Do typowego ruchu na panelu administracyjnym w instancji publicznej nie jest wymagany żaden klucz API ani płatny plan. Nie ma udokumentowanych żadnych stałych ograniczeń liczby obejrzeń; traktuj usługę jako infrastrukturę społecznościową najwyższej jakości i rozważ [Sponsorów GitHub](https://github.com/sponsors/hyperknot) lub własny hosting w przypadku dużego obciążenia produkcyjnego.

## Uznanie autorstwa (wymagane)

MapLibre `AttributionControl` jest włączone na mapach administracyjnych z:

- OpenFreeMap (zalecany kredyt)
- © OpenStreetMap (link do https://www.openstreetmap.org/copyright)

Styl JSON z OpenFreeMap może automatycznie dodawać kolejne napisy (OpenMapTiles itp.).

Aplikacja mobilna nie używa przycisku MapLibre, bo przed naciśnięciem nie widać na nim nazw. Każda mapa ma zamiast niego w rogu napis „© OpenMapTiles © OpenStreetMap” (`MapSourcesButton`); dotknięcie otwiera ekran „Źródła i licencja mapy”, który jest też w Ustawieniach. Ma on linki i pełny tekst `mobile/assets/map/NOTICE.md` z licencjami stylu, danych i czcionek, także bez połączenia.

### Obrazy do sklepu, reklam i filmów

- Każdy obraz z mapą ma na sobie albo tuż obok czytelny podpis „© OpenMapTiles © OpenStreetMap”.
- W opisie jest też: „Map data © OpenStreetMap contributors, openstreetmap.org/copyright. Map design © OpenMapTiles, openmaptiles.org”. W filmie ten tekst jest także w napisach lub opisie.
- Nic nie może sugerować, że te projekty polecają 4VELO.

## Zastąpienie konfiguracji

Ustaw na **czas kompilacji administratora** (Vite):

| Zmienna | Cel |
|---------|---------|
| `VITE_MAP_STYLE_URL` | Zastąp wszystkie mapy bazowe administratora |
| `VITE_MAP_STYLE_URL_LIGHT` | Zastąp tylko mapę na żywo |
| `VITE_MAP_STYLE_URL_DARK` | Zastąp tylko mapę termiczną |

Przykład (styl hostowany samodzielnie lub zgodny z alternatywnym):```bash
VITE_MAP_STYLE_URL=https://tiles.example.com/styles/positron
```Implementacja: `admin/src/core/map/mapBasemap.ts`.

## Rozważane są alternatywy

| Dostawca | Komercyjne | Adres URL w stylu MapLibre | Notatki |
|---------|------------|--------------------------------|-------|
| **OpenFreeMap** (wybrane) | Tak (MIT + OSM) | Tak | Bezpłatnie, bez klucza API |
| Płytki OSM France | Sprawdź [politykę użytkowania](https://tile.openstreetmap.fr/) | Raster, a nie pełny styl wektorowy JSON | Lepsze dla warstw kafelków niż pełna mapa bazowa administratora |
| Kafelki demonstracyjne MapLibre | Tylko wersja demonstracyjna | Tak | Nie do produkcji |
| Protomapy | PMTiles / opcje płatnego hostingu | Tak (niestandardowe) | Klucz API/hosting dla skali; dokument w env jeśli został przyjęty |
| `tile.openstreetmap.org` | Dane OSM tak; **płytka CDN nie dla ciężkich reklam** | Rastrowe | Zamiast tego użyj odpowiedniego dostawcy kafelków |

## Lista kontrolna przeglądu (wydanie)

- [ ] Mapy w panelu i w aplikacji ładują się z widocznymi źródłami
- [ ] Brak adresów URL `cartocdn.com` w `admin/src`
- [ ] `VITE_MAP_STYLE_*` udokumentowane w `.env.example`, jeśli zastąpienia są używane w stagingu/prod
- [ ] Lista DPA / podprocesorów wspomina o OpenFreeMap, jeśli dane osobowe mogą pojawić się w interfejsie mapy (zwykle żadne poza publiczną mapą bazową)

## Referencje

- https://openfreemap.org/
- https://github.com/hyperknot/openfreemap
- https://www.openstreetmap.org/copyright
- https://wiki.openstreetmap.org/wiki/Tile_usage_policy


## Mobile — 2026-09-30

Mobile nie używa już MapLibre demo ani bezpośredniego publicznego rastra `tile.openstreetmap.org` jako aktywnego fallbacku.

Kanoniczny styl to wersjonowany `mobile/assets/map/4velo-ride-v1.json`, edytowalny w Maputniku i oparty o źródła OpenFreeMap. Deployment może jawnie ustawić `EXPO_PUBLIC_MAP_STYLE_URL`, ale attribution OpenMapTiles/OSM pozostaje obowiązkowe.

Nocny wariant `mobile/assets/map/4velo-ride-night-v1.json` (#719) to te same warstwy i źródła w nocnych kolorach; obejmuje go ta sama nota licencyjna.

OpenFreeMap public instance nie ma SLA; przy większej skali pozostaje możliwość self-hostingu albo zgodnego dostawcy.
