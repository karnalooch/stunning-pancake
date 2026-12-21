# MAPA-JAZDA-01 · stany mapy w czasie jazdy

21 grudnia 2026 · projekt, bez kodu aplikacji · Refs #719

**Status: do oceny.** Uzupełnienie zatwierdzonej planszy [UKLAD-JAZDY-02](../UKLAD-JAZDY-02/README.md); zasady i warunki dla mapy z tamtej planszy obowiązują bez zmian. Każdy ekran to osobny plik w [`ekrany/`](ekrany/) (360 × 800 dp, 3×). Liczby, miejsce i trasa są zmyślone.

## Ekrany

| Pliki | Co pokazują |
|---|---|
| `01`, `02` | mapa po ponownym uruchomieniu aplikacji |
| `03`, `04` | mapa wyłączona |
| `05`, `06` | mapa po awarii w czasie jazdy (bez przycisku) |
| `21`, `22` | mapa po awarii na pauzie, „Włącz mapę ponownie” |
| `07`, `08` | czekanie na GPS |
| `23`, `24` | brak sieci, sam ślad |
| `09`, `10` | Ustawienia, mapa „Wł.” |
| `25`, `26` | Ustawienia, mapa „Wył.” (tak zaczynają testerzy) |
| `11`, `12` | przyciski „Dodaj ekran” i „Usuń ekran” |
| `13`–`15` | dwa poziomy przybliżenia |
| `16`–`20`, `27`, `28` | tekst 200%; pliki „-przewiniete” to ten sam ekran po przewinięciu |

## Zasady

- **Po ponownym uruchomieniu:** „Ślad rysuje się od tej chwili. Zapis jazdy trwa dalej.” na dole mapy. Napis znika po dotknięciu.
- **Brak sieci:** „Brak sieci. Widać sam ślad.” w tym samym miejscu. Ten stan **zastępuje ekrany `05` i `06` z [UKLAD-JAZDY-02](../UKLAD-JAZDY-02/README.md)**, na których napisu nie ma.
- **Wyłączona:** w miejscu mapy zdanie o dostawcy, zdanie o mapie zapisanej trasy, „Więcej o prywatności” i „Włącz mapę”. Bez rysunku mapy, więc bez pobierania.
- **Mapa zapisanej trasy** (Odkrywaj i szczegóły jazdy) pobiera dane od OpenFreeMap niezależnie od przełącznika „Mapa w czasie jazdy”; ekrany to mówią.
- **Po awarii:** w czasie jazdy bez przycisku: „Zapis jazdy trwa dalej. Włączysz ją na pauzie.” „Włącz mapę ponownie” jest tylko na pauzie.
- **Druga awaria w tej samej jeździe:** mapa zostaje wyłączona do końca tej jazdy, bez przycisku i bez zapowiedzi włączenia na pauzie (osobnego ekranu nie rysowano).
- **Czekam na GPS:** puste pole z napisem, bez znacznika i przełącznika przybliżenia; ikona GPS na belce pokazuje szukanie.
- **Przybliżenie:** jeden przełącznik z napisami „Blisko” i „Daleko”; wybrany poziom jest wypełniony.
- **Edycja:** „Dodaj ekran” i „Usuń ekran” z napisami, w drugim rzędzie pod „Ekran N z M”.
- **Ustawienia:** sekcja „Mapa” z wierszami „Mapa w czasie jazdy” i „Nie wygaszaj ekranu przy mapie” oraz „Więcej o prywatności”.
- **Tekst 200%:** przy wyłączonej mapie pole się przewija; przycisk „Włącz mapę” stoi po całym tekście (`17`).

## Do decyzji

1. Napisy „Blisko” i „Daleko” zamiast „+” i „−”.
2. Osobny rząd na „Dodaj ekran” i „Usuń ekran” (mapa jest przez to niższa w edycji).
3. „Nie wygaszaj ekranu przy mapie” domyślnie włączone. U testerów sama mapa jest domyślnie wyłączona.
4. Czekając na GPS nie pokazujemy ostatniej znanej pozycji.
5. Dokąd prowadzi „Więcej o prywatności” (dokument jest w przygotowaniu).

## Generator

`python skrypty/plansza.py` (playwright i Edge, bez sieci); korzysta z generatorów UKLAD-JAZDY-01 i 02.
