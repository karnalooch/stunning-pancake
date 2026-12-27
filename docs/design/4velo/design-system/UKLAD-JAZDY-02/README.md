# UKLAD-JAZDY-02 · przesuwane ekrany, mapa i własne pola

21 grudnia 2026 · projekt, bez kodu aplikacji · Refs #719

**Status: plansza zatwierdzona** (decyzja Doradcy z upoważnienia Adama, 2026-12-21), SHA `97fb6b5a6c6bbd817a53b579d073dc1340dcf73e`. Końcowy wygląd Adam ocenia na telefonie.

**Stan kodu (26.12.2026):** logika układu (#821) i widok edycji ([#836](https://github.com/karnalooch/stunning-pancake/pull/836), `134d0c04`) są na `main`. Edytor pokazuje bieżące wartości (bez jazdy kreski, a godzinę i baterię zawsze) i zna kolory nocne, których używa tylko otwarty z jazdy. Od kroku P4 otwiera go przytrzymanie pola siatki oraz Ustawienia → Jazdy → „Ekran jazdy”. Siatka na ekranie jazdy (#719, krok P2) i wszystkie wejścia do edytora są włączone (krok P8a, stała `RIDE_GRID_ENABLED` w `mobile/src/ride/rideViews.ts`). Pole mapy (#719, krok P6b) jest w kodzie, wyłączone stałą `RIDE_MAP_ENABLED` w tym samym pliku: siatka go na razie nie rysuje, ale zostawia mapę w zapisanym układzie. Nieruszony domyślny drugi ekran jest wtedy ukryty, a własny ekran z samą mapą pokazuje prędkość. Błąd siatki przywraca dotychczasowe pola do końca jazdy, także po restarcie.

**Wysokość siatki:** na planszy (360 × 800 dp, tekst 100%) pola mają ok. 562 dp (od 96 do 658 dp). Limit 540 dp z `screenLayout.ts` mieści się na planszy; na telefonie z paskiem nawigacji Androida miejsca będzie mniej, wtedy pola się przewijają, a przyciski zostają. Pomiar na telefonie jest konieczny przed włączeniem siatki.

**Wielkość liczb:** liczona z szerokości znaków kroju aplikacji (`mobile/src/components/ride/grid/fieldSizes.ts`), żeby liczba nigdy nie była ucięta. Liczba ma co najmniej 40 dp, czas w małym polu 33 dp; gdy brakuje miejsca, najpierw maleje jednostka. Na telefonie jeszcze nie zmierzono.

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
- **Stałe:** belka stanu, słońce, „Pauza” i „Zakończ” stoją w miejscu na każdym ekranie. W edycji dolny rząd się nie zmienia (zobacz „Zmiany przy podłączeniu edytora”).
- **Przesuwanie:** tylko obszar pól; zablokowane w edycji i przy otwartej belce jasności.
- **Mapa:** rodzaj pola, tylko duże i jedno. Sama podąża, bez gestów; przycisk przełącza dwa przybliżenia („+” i „−”). Podpis „© OpenMapTiles © OpenStreetMap” jest zawsze widoczny.
- **Edycja:** przed jazdą, na pauzie i na postoju wykrytym z GPS, według reguły z UKLAD-JAZDY-01. Napisy na ekranach `09`–`12` mówią o przeciąganiu, nie o tym, kiedy edycja jest dostępna.
- **Czytnik ekranu:** „Ekran 1 z 2”, działania „następny ekran”, „przenieś wyżej”, „przenieś niżej”, „zmień rozmiar”.
- **Tekst 200%:** duże pole oddaje miejsce małym; w edycji pola przewijają się (`25`).

## Decyzje

Każda poniżej: **decyzja Doradcy z upoważnienia Adama, 2026-12-21**.

1. **Układ:** siatka z przyciąganiem, trzy rozmiary, do trzech ekranów, mapa jako jedno duże pole, dodawanie i usuwanie pól, rozciąganie rzędów.
2. **Ślad** może znikać po ponownym uruchomieniu aplikacji. Mapa pokazuje wtedy krótką informację, że ślad rysuje się od tej chwili.
3. **Ekran telefonu** nie gaśnie tylko na ekranie mapy; jest na to wyłącznik w Ustawieniach. Część natywna, jeśli będzie potrzebna, wchodzi w APK 9. Baterię mierzy próba 60 minut.
4. **Edycja na postoju** wykrytym z GPS zostaje, jak zatwierdzono w UKLAD-JAZDY-01.
5. **Nocny styl mapy:** tak; nocny wygląd (`04`, `06`) jest częścią zatwierdzonej planszy. Aplikacja ma dziś tylko styl dzienny.

### Zmiany przy wdrożeniu edytora

Zmiana zatwierdzona przez Doradcę 23.12.2026.

1. **Zapis:** zmiany są szkicem. Zapisuje je dopiero „Gotowe”, „Anuluj” je odrzuca (dla edytora układu zastępuje to „zmiany zapisują się od razu” z [UKLAD-JAZDY-01](../UKLAD-JAZDY-01/README.md)). Systemowe „Wstecz” działa jak „Anuluj”; przy niezapisanych zmianach oba najpierw pytają. Ubicie aplikacji w trakcie edycji zostawia ostatni zapisany układ. Edycja nie dotyka zapisu jazdy. Gdy jazda ruszy w trakcie edycji, edytor się zamyka według punktu 3.
2. **Rozmiar za róg:** pole można też rozciągnąć palcem za prawy dolny róg; przeskakuje tylko między trzema rozmiarami (małe, szerokie, duże). Okno „Pole” zostaje jako druga droga, także dla czytnika ekranu.
3. **Ruszenie w trakcie edycji** (jedyny zapis bez „Gotowe”):
   - Zapisują się tylko zakończone zmiany. Pole trzymane palcem wraca na ostatnie poprawne miejsce, otwarte okno lub pytanie zamyka się bez skutku (niepotwierdzone „Usuń” niczego nie usuwa).
   - Komunikat: „Ruszasz. Edycja zamknięta, zmiany są zapisane.”, a bez zmian „Ruszasz. Edycja zamknięta.”
   - Telefon pamięta jeden układ sprzed tej edycji. Po następnym zatrzymaniu edytor ma „Przywróć poprzedni układ”. Przycisk znika po użyciu, po „Gotowe” albo po końcu jazdy. Gdy rower ruszy po przywróceniu, układu właśnie cofniętego już nie proponujemy; jeśli po przywróceniu były dalsze zmiany, przycisk prowadzi do układu przywróconego. W ruchu nie ma żadnego przycisku cofania.
   - Błąd zapisu układu nie wpływa na zapis jazdy: zostaje poprzedni układ, a komunikat nie mówi, że zmiany zapisano.

### Zmiany przy wdrożeniu siatki

Decyzje Doradcy z 24.12.2026.

1. **Drugi ekran bez mapy:** dopóki wersja aplikacji nie ma mapy, nieruszony domyślny drugi ekran się nie pokazuje: jeden ekran, bez kropek i przesuwania. Zapisany układ się nie zmienia, więc ekran wróci razem z mapą. Decyduje mapa w wersji aplikacji, nie wyłącznik mapy. Ekrany ułożone przez użytkownika są zawsze widoczne; własny drugi ekran zajmuje miejsce ukrytego. Edytor pokazuje te same ekrany i nie proponuje mapy, dopóki wersja jej nie ma: „Dodaj ekran” od razu dodaje ekran liczb. Po usunięciu ostatniego własnego ekranu wraca ukryty domyślny.
2. **Brak średniej:** powód stoi w polu, jeśli mieści się tam w całości. Jeśli nie, w polu jest „—”, a zdanie pod siatką, tylko na ekranie z polem średniej. Czytnik ekranu podaje powód raz, przy polu.

### Zmiany przy podłączeniu edytora

Decyzje Doradcy z 24.12.2026.

1. **Wejście z jazdy:** przytrzymanie pola przez 0,6 s, na pauzie i na postoju wykrytym z GPS. Czytnik ekranu ma na polu działanie „Zmień dane”. W ruchu nic się nie zmienia, a przez 5 s widać „Układ zmienisz na postoju albo na pauzie.”
2. **Przyciski:** „Anuluj” i „Gotowe” stoją w jednym rzędzie nad polami i się nie przewijają. Dolny rząd (słońce, „Pauza” albo „Wznów”, „Zakończ”) zostaje bez zmian i w miejscu. Przycisków „Układ” i „Belka” nie ma, dopóki belki nie da się edytować.
3. **Komunikaty** po zamknięciu edytora stoją nad polami, w miejscu „Anuluj” i „Gotowe”, a nie pod przyciskami, jak na planszach UKLAD-JAZDY-01: tam przesunęłyby dolny rząd. To świadome odstępstwo od planszy (decyzja Doradcy z 24.12.2026): pojawienie się i zniknięcie komunikatu nie przesuwa „Pauza” i „Zakończ” ani nie zasłania „Ustaw ekran jazdy”. Błąd samego komunikatu nic nie pokazuje i niczego nie zabiera.
4. **Co zamyka edytor:** „Pauza” zostawia go otwartym. „Wznów”, także spoza ekranu jazdy, działa jak ruszenie. „Zakończ”, koniec jazdy i zmiana konta zamykają go od razu, bez pytania i bez zapisu układu; po nieudanym „Zakończ” wraca ekran jazdy. „Wstecz” zamyka edytor, nie jazdę.
5. **Błąd edytora** zamyka tylko edytor: wraca ekran jazdy z siatką i ostatnio zapisanym układem, z tekstem „Edytor zamknął się po błędzie. Zostaje ostatni zapisany układ.”
6. **Ustawienia → Jazdy → „Ekran jazdy”** otwiera edytor przed jazdą (kreski zamiast liczb) i na pauzie. W czasie jazdy bez pauzy pozycja jest nieaktywna, z tekstem „Układ zmienisz na postoju albo na pauzie.”; na postoju edytor otwiera przytrzymanie pola.
7. **„Ustaw ekran jazdy”** stoi na pauzie w rzędzie pod belką stanu, poza siatką, więc działa także po jej błędzie. Otwiera tylko to, co dotyczy ekranu jazdy w części „Jazdy” Ustawień: bez „Historii jazd”, „GPS i uprawnień”, konta, wylogowania i „Wyślij niewysłane jazdy” (decyzja Doradcy z 26.12.2026); automatyczna wysyłka działa bez zmian. Zmienia wysokość pól, nigdy miejsce dolnego rzędu. Wejście i powrót nie zmieniają stanu jazdy.
8. **Edytor z Ustawień w czasie jazdy:** wznowienie zapisuje dokończone zmiany i wraca na ekran jazdy, STOP wraca tam od razu, bez zapisu. Ustawienia i edytor otwarte z jazdy mają te same kolory dzienne albo nocne co ekran jazdy, razem z tłem przy przejściu i paskiem stanu; nocą bez logo, które jest tylko na jasne tło. Zwykłe Ustawienia są zawsze dzienne.
9. **Zgaszony ekran albo inna aplikacja na postoju:** brak odczytów z tego czasu nie jest dowodem ruchu, więc edytor zostaje otwarty, o ile dystans jazdy urósł w tym czasie o mniej niż 6 m; inaczej edytor zamyka się od razu po powrocie, a gdy dystans z przerwy dojdzie na ekran dopiero po nim, zaraz po jego dojściu. Po powrocie zamyka go pierwsza nowa pozycja z prędkością od 5 km/h, a dalej zwykła reguła postoju. Gdy telefon przez 5 s po powrocie nie poda nowej pozycji, edytor zamyka się jak przy każdej ciszy GPS.
10. **Niewysłane punkty i lokalizacja:** w edytorze komunikat o wyłączonej lokalizacji i ramka z „Wyślij” przewijają się razem z polami, na końcu, więc przy tekście 200% nie zabiera im miejsca.
11. **Czytnik ekranu:** po otwarciu edytora z ekranu jazdy słychać „Ekran jazdy”, a po zamknięciu bez komunikatu „Jazda”.
12. **Prosty ekran jazdy** (Ustawienia → Jazdy, pod „Ekran jazdy”; domyślnie wyłączony): zamiast siatki pokazuje stałe pola, a zapisany układ zostaje. Zmienia się go przed jazdą i na pauzie; w czasie jazdy bez pauzy przełącznik jest nieaktywny. Edytor otwarty przy włączonym przełączniku mówi, że układ będzie widać po jego wyłączeniu. Wybór jest wspólny dla telefonu. Przełącznik jest tymczasowy: do usunięcia, gdy działa wycofanie przez OTA i testerzy jeżdżą bez awarii siatki. Widać go dopiero po włączeniu stałej siatki.

### Do poprawy przy wdrożeniu, bez nowej rundy

- „+” i „−” obok „Ekran 1 z 2” mają mówić, że dodają i usuwają **ekran**.
- „+” na mapie ma pokazywać, że przełącza **dwa poziomy przybliżenia**.

### Mapa i dostawca OpenFreeMap: warunki Cerbera

- Mapa działa tylko, gdy jej ekran jest widoczny.
- Ma osobną granicę błędu i sama się wyłącza po awarii.
- Niczego nie pobiera na zapas.
- Zapytania nie zawierają identyfikatorów konta ani urządzenia.
- Ślad jest tylko w pamięci telefonu.
- Diagnostyka nie zawiera współrzędnych ani adresów kafelków.
- U testerów mapa jest domyślnie wyłączona i ma przycisk „Włącz mapę”.
- Podpis źródła jest widoczny.

Ekranów z informacją o śladzie, z wyłączoną mapą („Włącz mapę”) i z ustawieniem niegasnącego ekranu plansza nie rysuje.

## Czego plansza nie pokazuje i czego nie sprawdzono

Ruchu (przeciąganie i przesuwanie to stopklatki), ekranu przed pierwszym odczytem GPS, awarii mapy, telefonu, React Native, TalkBack, rękawiczek, deszczu, baterii ani działania MapLibre bez zasięgu.

## Odtworzenie

```sh
python skrypty/plansza.py   # playwright i zainstalowany Edge; korzysta z generatora UKLAD-JAZDY-01
```
