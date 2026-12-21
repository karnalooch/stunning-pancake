# UKLAD-JAZDY-02 · przesuwane ekrany, mapa i własne pola

21 grudnia 2026 · **projekt do zatwierdzenia**, bez kodu aplikacji

Ciąg dalszy [UKLAD-JAZDY-01](../UKLAD-JAZDY-01/README.md) (zatwierdzone). Etapy 1 i 2 z #704 idą pierwsze. Każdy ekran to osobny plik w [`ekrany/`](ekrany/) (360 × 800 dp, 3×). Liczby, miejsce i trasa są zmyślone; mapa jest rysunkiem, nie obrazem z dostawcy.

## Ekrany

| Pliki | Co pokazują |
|---|---|
| `01`, `02` | ekran liczb, dzień i noc |
| `03`, `04` | ekran mapy, dzień i noc |
| `05`, `06` | mapa bez zasięgu: ślad na pustym tle |
| `07`, `08` | przesuwanie i kropki, trzeci ekran |
| `09`–`12` | przeciąganie pola krok po kroku |
| `13`–`16` | zmiana rozmiaru i rozmiar, który się nie mieści |
| `17`–`21` | dodanie i usunięcie ekranu |
| `22` | edycja w nocy |
| `23`–`26` | tekst 200% |

## Zasady

- **Siatka:** dwie kolumny. Pole małe (pół szerokości), szerokie (cała szerokość, ta sama wysokość) albo duże (cała szerokość, trzy razy wyższe). Układ to lista pól w kolejności; rzędy wypełniają wysokość.
- **Przeciąganie:** zmienia tylko kolejność, reszta układa się sama. Pojedyncze małe pole zostawia pustą połowę rzędu.
- **Rozmiar:** w oknie „Pole”, nad listą danych. Są tam też „Dodaj pole” i „Usuń pole”. Rozmiar, który się nie mieści, jest niedostępny; aplikacja sama niczego nie usuwa.
- **Ekrany:** najwyżej trzy, domyślnie dwa (liczby; mapa z dwoma polami). Kropki pokazują, który jest otwarty. W edycji zamiast kropek: poprzedni, następny, dodaj, usuń.
- **Stałe:** belka stanu, słońce, „Pauza” i „Zakończ” stoją w miejscu na każdym ekranie. W edycji dolny rząd to „Układ”, „Belka”, „Gotowe”, jak w UKLAD-JAZDY-01.
- **Przesuwanie:** tylko obszar pól; zablokowane w edycji i przy otwartej belce jasności.
- **Mapa:** rodzaj pola, tylko duże i jedno. Sama podąża, bez gestów; przycisk przełącza dwa przybliżenia („+” i „−”). Podpis „© OpenMapTiles © OpenStreetMap” jest zawsze widoczny.
- **Edycja:** przed jazdą i na pauzie.
- **Czytnik ekranu:** „Ekran 1 z 2”, działania „następny ekran”, „przenieś wyżej”, „przenieś niżej”, „zmień rozmiar”.
- **Tekst 200%:** duże pole oddaje miejsce małym; w edycji pola przewijają się (`25`).

## Do rozstrzygnięcia

1. **Edycja na postoju:** UKLAD-JAZDY-01 (zatwierdzone) pozwala edytować także na postoju wykrytym z GPS; tu jest tylko „przed jazdą i na pauzie”. Która reguła zostaje?
2. **Nocna mapa:** aplikacja ma dziś tylko dzienny styl mapy. Ekran `04` wymaga drugiego stylu.
3. **Ślad:** w pierwszej wersji ginie po ponownym uruchomieniu aplikacji (telefon nie przechowuje dziś pełnej trasy).

## Czego plansza nie pokazuje i czego nie sprawdzono

Ruchu (przeciąganie i przesuwanie to stopklatki), ekranu przed pierwszym odczytem GPS, awarii mapy, telefonu, React Native, TalkBack, rękawiczek, deszczu, baterii ani działania MapLibre bez zasięgu.

## Odtworzenie

```sh
python skrypty/plansza.py   # playwright i zainstalowany Edge; korzysta z generatora UKLAD-JAZDY-01
```
