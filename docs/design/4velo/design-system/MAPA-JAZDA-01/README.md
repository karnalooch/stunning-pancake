# MAPA-JAZDA-01 · stany mapy w czasie jazdy

21 grudnia 2026 · projekt, bez kodu aplikacji · Refs #719

**Status: do oceny.** Uzupełnienie zatwierdzonej planszy [UKLAD-JAZDY-02](../UKLAD-JAZDY-02/README.md); zasady i warunki dla mapy z tamtej planszy obowiązują bez zmian. Każdy ekran to osobny plik w [`ekrany/`](ekrany/) (360 × 800 dp, 3×). Liczby, miejsce i trasa są zmyślone.

## Ekrany

| Pliki | Co pokazują |
|---|---|
| `01`, `02` | mapa po ponownym uruchomieniu aplikacji |
| `03`, `04` | mapa wyłączona |
| `05`, `06` | mapa wyłączona po awarii |
| `07`, `08` | czekanie na GPS |
| `09`, `10` | Ustawienia |
| `11`, `12` | przyciski „Dodaj ekran” i „Usuń ekran” |
| `13`–`15` | dwa poziomy przybliżenia |
| `16`–`20` | tekst 200% |

## Zasady

- **Po ponownym uruchomieniu:** „Ślad rysuje się od tej chwili. Jazda jest zapisana.” na dole mapy, nad podpisem źródła.
- **Wyłączona:** w miejscu mapy jedno zdanie o dostawcy (OpenFreeMap zobaczy adres IP telefonu i oglądany obszar) i „Włącz mapę”. Bez rysunku mapy, więc bez pobierania.
- **Po awarii:** „Mapa wyłączyła się po błędzie. Zapis jazdy trwa dalej.” i „Włącz mapę ponownie”.
- **Czekam na GPS:** puste pole z napisem, bez znacznika i przycisku przybliżenia; ikona GPS na belce pokazuje szukanie.
- **Przybliżenie:** jeden przełącznik z napisami „Blisko” i „Daleko”; wybrany poziom jest wypełniony.
- **Edycja:** „Dodaj ekran” i „Usuń ekran” z napisami, w drugim rzędzie pod „Ekran N z M”.
- **Ustawienia:** sekcja „Mapa” z wierszami „Mapa w czasie jazdy” i „Nie wygaszaj ekranu przy mapie”.
- **Tekst 200%:** przy wyłączonej mapie znikają ikona i tytuł, a małe pola przewijają się pod spód (`17`); po awarii znika tylko ikona (`20`).

## Do decyzji

1. Napisy „Blisko” i „Daleko” zamiast „+” i „−”.
2. Osobny rząd na „Dodaj ekran” i „Usuń ekran” (mapa jest przez to niższa w edycji).
3. „Włącz mapę ponownie” dostępne w czasie jazdy po awarii, nie tylko w Ustawieniach.
4. „Nie wygaszaj ekranu przy mapie” domyślnie włączone. U testerów sama mapa jest domyślnie wyłączona.
5. Przy tekście 200% małe pola schodzą poniżej widoku, gdy mapa jest wyłączona.
6. Czekając na GPS nie pokazujemy ostatniej znanej pozycji.

## Generator

`python skrypty/plansza.py` (playwright i Edge, bez sieci); korzysta z generatorów UKLAD-JAZDY-01 i 02.
