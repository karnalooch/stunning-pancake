# MAPA-JAZDA-01 · stany mapy w czasie jazdy

21 grudnia 2026 · projekt, bez kodu aplikacji · Refs #719

**Status: zatwierdzone przez Doradcę 21.12.2026 w ramach stałego upoważnienia.** Uzupełnienie zatwierdzonej planszy [UKLAD-JAZDY-02](../UKLAD-JAZDY-02/README.md); zasady i warunki dla mapy z tamtej planszy obowiązują bez zmian. Każdy ekran to osobny plik w [`ekrany/`](ekrany/) (360 × 800 dp, 3×). Liczby, miejsce i trasa są zmyślone.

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
| `29`, `30` | szczegóły zapisanej jazdy przy wyłączonych mapach |
| `16`–`20`, `27`, `28` | tekst 200%; pliki „-przewiniete” to ten sam ekran po przewinięciu |

## Zasady

- **Po ponownym uruchomieniu:** na planszy „Ślad rysuje się od tej chwili. Zapis jazdy trwa dalej.” na dole mapy; od #964 w kodzie „Na mapie brakuje początku śladu. Zapis jazdy trwa dalej.” i tylko wtedy, gdy w śladzie brakuje co najmniej 0,1 km jazdy. Napis znika po dotknięciu.
- **Brak sieci:** „Brak sieci. Widać sam ślad.” w tym samym miejscu. Ten stan **zastępuje ekrany `05` i `06` z [UKLAD-JAZDY-02](../UKLAD-JAZDY-02/README.md)**, na których napisu nie ma.
- **Jeden wyłącznik:** „Mapy” w Ustawieniach obejmuje wszystkie mapy (jazda, Odkrywaj, szczegóły jazdy). Wyłączone od początku u wszystkich, bez osobnej wersji (#719 zastępuje wcześniejsze „w MVP Adama włączone”). Dopóki są wyłączone, aplikacja niczego nie pobiera od dostawcy.
- **Wyłączona:** w miejscu mapy zdanie o dostawcy, „Więcej o prywatności” i „Włącz mapy”. Bez rysunku mapy.
- **Zapisana trasa przy wyłączonych mapach:** sama linia trasy bez podkładu, pod nią zdanie o dostawcy i „Włącz mapy” (`29`, `30`). Odkrywaj ma to samo (osobnego ekranu nie rysowano).
- **Odkrywaj i szczegóły w czasie jazdy:** gdy jazda trwa (także na pauzie), trwa START lub STOP albo stanu jazdy nie da się odczytać, te mapy się nie montują. Zostaje sama linia trasy (tam, gdzie jest trasa) i „Mapa wróci po zakończeniu jazdy.” / “The map will be back after the ride ends.”; po STOP mapy wracają. Przy wyłączonych mapach zostaje ich własny napis, bez tej zapowiedzi. Mapa ekranu jazdy bez zmian.
- **W kodzie (P5):** wyłącznik i mapy zapisanej trasy działają od razu, bez stałej. MapLibre powstaje tylko przez `MapGate`: mapy włączone, ekran widoczny, aplikacja na wierzchu. Wybór jest wspólny dla telefonu, a nie dla konta; nieudany odczyt znaczy „wyłączone”. Po „Włącz mapy” przycisk znika, więc czytnik ekranu mówi „Mapy są włączone” / “Maps are on”.
- **Różnice P5 wobec planszy:** „Więcej o prywatności” pojawi się razem z adresem; „Nie wygaszaj ekranu przy mapie” (P7b) jest w kodzie, ale wiersz widać dopiero przy włączonych stałych siatki i mapy, a ekran trzyma pole mapy: tylko w czasie jazdy bez pauzy, przy widocznej mapie i aplikacji na wierzchu; w Odkrywaj sama linia nie ma kropek początku i końca.
- **W kodzie (P6b):** mapa jako pole ekranu jazdy, włączona stałą `RIDE_MAP_ENABLED`. Stany z tej planszy, a po zamknięciu aplikacji z mapą teksty z #719. Poza planszą: „Ślad na mapie ma przerwę. Zapis jazdy trwa dalej.” raz na jazdę (decyzja Doradcy z 26.12.2026), w nowej jeździe po awarii „Mapa jest wyłączona po awarii. Włączysz ją na pauzie.” i wiersz „Włącz mapę ponownie” w Ustawieniach → Mapy, a gdy znacznika nie da się odczytać „Mapa jest teraz niedostępna.” Różnice wobec planszy: przy tekście 200% przewija się sama treść pola mapy, a nie cały ekran; „Nie wygaszaj ekranu przy mapie” opisuje punkt wyżej.
- **Po awarii:** w czasie jazdy bez przycisku: „Zapis jazdy trwa dalej. Włączysz ją na pauzie.” „Włącz mapę ponownie” jest tylko na pauzie.
- **Druga awaria w tej samej jeździe:** mapa zostaje wyłączona do końca tej jazdy, bez przycisku i bez zapowiedzi włączenia na pauzie (osobnego ekranu nie rysowano).
- **Czekam na GPS:** puste pole z napisem, bez znacznika i przełącznika przybliżenia; ikona GPS na belce pokazuje szukanie.
- **Przybliżenie:** jeden przełącznik z napisami „Blisko” i „Daleko”; wybrany poziom jest wypełniony.
- **Poza planszą (#964, uwagi właściciela po jeździe):** zoom dwoma palcami (po geście żaden z dwóch poziomów nie jest wypełniony), widok „nawigacja” (domyślny: kierunek jazdy u góry, pochylenie 45°) i „z góry” (północ u góry) pod okrągłym przyciskiem z północą w lewym górnym rogu, strzałka według kierunku jazdy, a do jego poznania kropka. Budynki 3D są na tej mapie płaskie.
- **Edycja:** „Dodaj ekran” i „Usuń ekran” z napisami, w drugim rzędzie pod „Ekran N z M”.
- **Ustawienia:** sekcja „Mapy” z wierszami „Mapy” i „Nie wygaszaj ekranu przy mapie” oraz „Więcej o prywatności”.
- **Tekst 200%:** przy wyłączonej mapie pole się przewija; przycisk „Włącz mapy” stoi po całym tekście (`17`).

## Ustalone

1. Napisy „Blisko” i „Daleko” zamiast „+” i „−”.
2. Osobny rząd na „Dodaj ekran” i „Usuń ekran” (mapa jest przez to niższa w edycji).
3. „Nie wygaszaj ekranu przy mapie” domyślnie włączone.
4. Czekając na GPS nie pokazujemy ostatniej znanej pozycji.

„Więcej o prywatności” dostanie adres razem z dokumentami w Etapie 2.

## Generator

`python skrypty/plansza.py` (playwright i Edge, bez sieci); korzysta z generatorów UKLAD-JAZDY-01 i 02.
