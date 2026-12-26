# UKLAD-JAZDY-01 · własny układ ekranu jazdy (etapy 1 i 2)

21 grudnia 2026 · projekt, bez kodu aplikacji · Refs #704

**Status: zatwierdzone przez Adama 2026-12-21**, SHA `6cf317057b544894b1b42e2aac8416d6ab604063`: układy pól, ich edycja, belka stanu, przewyższenie jako czwarte małe pole, suwak jasności i dolny rząd (słońce, „Pauza”, „Zakończ”). Warunki wdrożenia są w #704. Napis „osobne zatwierdzenie” na ekranach `j01`–`j16` pochodzi sprzed zatwierdzenia.

Każdy ekran to osobny plik w [`ekrany/`](ekrany/) (360 × 800 dp, 3×). Liczby są zmyślone. Ekrany odtworzono w HTML z kodu na `main`, nie z telefonu.

Dwie części można wdrożyć niezależnie:

- **A. Układ pól i belki** (pliki `01`–`29`),
- **B. Jasność ekranu** (pliki `j01`–`j16`), w MVP.

## A. Układ pól i belki

### Ekrany

| Pliki | Co pokazują |
|---|---|
| `01`, `02` | ekran jazdy dziś, dzień i noc (bez zmian w dolnym rzędzie) |
| `03`–`05` | przytrzymanie pola i tryb edycji |
| `06`, `07` | pozycja „Ekran jazdy” w Ustawieniach i edycja przed startem |
| `08`, `09` | lista danych dla pola |
| `10`, `11` | wybór układu z podglądem trzech |
| `12`–`15` | „Dwa duże” i „Sześć małych”, dzień i noc |
| `16`–`18` | edycja belki stanu i belka bez ikony Bluetooth |
| `19`, `20` | próba edycji w czasie jazdy |
| `21` | jazda rusza w trakcie edycji |
| `22`, `23` | powrót do układu domyślnego |
| `24`–`29` | tekst 200% |

### Zachowanie

- **Wejście:** przytrzymanie pola albo belki (ok. 0,6 s) lub Ustawienia → Jazdy → „Ekran jazdy”. Przed startem pól nie ma na ekranie, więc wtedy zostają Ustawienia (tam zamiast liczb są kreski).
- **Tryb edycji:** pola nie zmieniają miejsca. Dostają przerywaną ramkę i ołówek, a „Pauza” i „Zakończ” ustępują przyciskom „Układ”, „Belka”, „Gotowe” (obok słońca, po 77 × 64 dp). „Gotowe” tylko zamyka: zmiany zapisują się od razu, w telefonie. Zapis jazdy trwa bez zmian.
- **Dane:** prędkość, średnia, dystans, czas jazdy, przewyższenie, godzina, bateria. Wybranie danej, która jest już w innym polu, zamienia pola miejscami. Tętno, kadencja i moc nie pojawiają się, dopóki nie ma czujnika.
- **Układy:** każdy pamięta swoje dane. Domyślnie:
  - Duże i cztery małe: prędkość; dystans, czas jazdy, średnia, przewyższenie.
  - Dwa duże: prędkość, dystans.
  - Sześć małych: prędkość, dystans, czas jazdy, średnia, przewyższenie, godzina.
- **Dolny rząd:** ekrany jazdy tej części (poza `01` i `02`) mają ten sam rząd co część B: słońce, „Pauza”, „Zakończ”. Słońce i belkę jasności opisuje część B. Edycja przed startem w Ustawieniach (`07`) nie jest ekranem jazdy i słońca nie ma.
- **Przewyższenie** zostaje czwartym małym polem. Nowy układ domyślny wchodzi razem z poprawką zawyżonego przewyższenia albo po niej, nie wcześniej.
- **Belka:** kafelki dodaje się i zdejmuje, kolejność jest stała; zmiana kolejności przyjdzie w ostatnim etapie, razem ze swobodnym przesuwaniem pól. „Zapis jazdy” zostaje zawsze. Ostrzeżenia (brak GPS, czekająca wysyłka, słaba bateria) pokazują się także po zdjęciu ikony.
- **Domyślny układ:** przycisk na dole ekranu „Układ”, z pytaniem. Przywraca układ, dane wszystkich układów i belkę. Nie rusza jasności.
- **Czytnik ekranu:** zamiast przytrzymania działanie „Zmień dane” na polu.

### Najmniejsze pole: 152 × 96 dp, liczba 40 dp, czas 33 dp, podpis 16 dp

- Liczba 40 dp ma cyfry ok. 4,4 mm. Z 70 cm to ok. 22 minuty kątowe. Dla wyświetlaczy w pojazdach przyjmuje się ok. 20 (ISO 15008, wartość z pamięci, niesprawdzona w normie). Dzisiejsze małe liczby (34 dp) dają ok. 18.
- **Czas `hh:mm:ss` jest wyjątkiem: 33 dp** w polu 159 dp (ok. 18 minut, czyli tyle co dziś), żeby miał po bokach 16 dp marginesu jak sąsiednie pola. Sekundy zostają. Od 10 godzin rozmiar jest ten sam, bo cyfry mają stałą szerokość (sprawdzone na `10:00:00` i `23:59:59`). W polu 152 dp byłoby ok. 31 dp (wyliczone, nie rysowane).
- 96 dp mieści podpis i liczbę z marginesem. Pole dotyku jest dużo większe niż 48 dp.
- Na 360 × 800 dp małe pola mają 159 dp szerokości i od 96 dp wysokości.
- Na ekranie węższym niż ok. 345 dp dwie kolumny po 152 dp się nie mieszczą. „Sześć małych” jest tam niedostępne, a w „Duże i cztery małe” to samo ograniczenie rozstrzyga się przy wdrożeniu (nie rysowano).

### Sześć małych: jednostka pod liczbą

Liczba dostaje całą szerokość kafelka z marginesem 16 dp po bokach: do 4 znaków 66 dp (tekst 200%: 61 dp), 5 znaków (godzina, `132,4`) 51 dp, czas 33 dp. Liczby stoją w jednej linii, a czas jest mniejszy, bo ogranicza go szerokość.

### Tekst 200%

- Sześć pól zostaje w dwóch kolumnach (dzisiejszy kod przechodzi na jedną, więc trzeba by przewijać).
- Podpisy w małych polach rosną najwyżej 1,5 raza i mają krótkie formy: „Czas”, „Średnia”, „Przewyższ.”.
- Liczba zmniejsza się tylko, gdy się nie mieści, nie poniżej 40 dp (czas: 33 dp).
- Lista danych przewija się (`28`).

### Postój

Edycja jest dostępna:

1. przed startem,
2. **na pauzie: zawsze, od razu, także bez GPS**,
3. w czasie zapisu, gdy GPS działa i przez 8 s przybyło mniej niż 6 m (poniżej ok. 3 km/h).

Edycja zamyka się, gdy prędkość wynosi co najmniej 5 km/h przez 3 s. Bez GPS w czasie zapisu nie wiadomo, czy rower stoi, więc edycja jest tylko po pauzie.

Reguła opiera się na dystansie, bo sama prędkość może na postoju pokazywać ostatni odczyt: pozycje przychodzą dopiero po 2 m ruchu (`GpsSyncManager.ts`, `gpsSignal.ts`). Reguła tylko czyta dane ekranu, nie zmienia zapisu ani wysyłki. **Progi (6 m, 8 s, 5 km/h, 3 s) są do sprawdzenia na jeździe.**

Uzupełnienie po kontroli planu #719 (P1, `mobile/src/ride/rideMotion.ts`): sam dystans myli się w pierwszej minucie po START i po przerwie w zapisie, więc postój wymaga też aktualnej prędkości poniżej 5 km/h i co najmniej 8 s świeżych odczytów pozycji znanej telefonowi. Odczyt jest świeży, gdy następuje najwyżej 5 s po poprzednim, i liczy się tylko przy dokładności do 20 m. Bez tego jazda jest traktowana jak ruch, nigdy jak postój.

**Próba w czasie jazdy:** nic się nie zmienia, pod przyciskami przez 5 s: „Układ zmienisz na postoju albo na pauzie.”

**Ruszenie w trakcie edycji:** edycja, lista albo belka zamykają się, wraca ekran jazdy z już zapisanymi zmianami i komunikat „Ruszasz. Edycja zamknięta, zmiany są zapisane.”

## B. Jasność ekranu (MVP)

Działa także w czasie jazdy. Belka wyrasta z przycisku ze słońcem.

| Pliki | Co pokazują |
|---|---|
| `j01` | spoczynek na dzisiejszym układzie (ta część nie wymaga części A) |
| `j02`–`j05` | spoczynek we wszystkich trzech układach, dzień i noc |
| `j06`, `j07` | przytrzymanie z postępem |
| `j08` | belka w połowie wysuwania |
| `j09`, `j10`, `j12` | belka rozwinięta: dzień, noc, „Dwa duże” |
| `j11` | tryb „Auto”, „Sześć małych” |
| `j13`–`j16` | tekst 200%: spoczynek i belka w trzech układach |

### Dolny rząd

- Od lewej: wąskie, okrągłe słońce 64 dp, odstęp 16 dp, „Pauza”, „Zakończ” (równe, po 119 × 64 dp; dziś 159 × 54 dp). Podpis o przytrzymaniu stoi pod rzędem. Pola tracą ok. 10 dp wysokości.
- Belka ma szerokość słońca, więc stoi w całości obok przycisków. „Pauza” i „Zakończ” są widoczne i działają przy otwartej belce.
- Gdy napis nie mieści się w 119 dp (szacunkowo od ok. 160% tekstu; na planszy 200%), przyciski stają jeden pod drugim w kolumnie 248 dp, a słońce zostaje w lewym dolnym rogu. „Zakończ” jest obok słońca celowo: wymaga przytrzymania, więc przypadkowe dotknięcie nic nie kończy, a „Pauza” jest dalej.
- Na ekranie 320 dp przyciski miałyby po ok. 100 dp (wyliczone, nie rysowane).

### Zachowanie

- **Otwarcie:** przytrzymanie słońca 0,9 s, jak przy „Zakończ”. Zwykłe dotknięcie nic nie zmienia.
- **Jeden kształt:** belka 64 × 372 dp, słońce zostaje na jej dole. Nad nim tor z kółkiem 56 dp, wartość i „Auto”.
- **Od jakiej wartości:** samo rozwinięcie nigdy nie zmienia jasności. Kółko stoi na bieżącym poziomie: ostatnio ustawionym w tej jeździe, a w „Auto” odczytanym z telefonu. Palec, który został na słońcu, przesuwa się w górę; kółko doczepia się dopiero, gdy palec do niego dojdzie, i dalej idzie za nim w obie strony. Po puszczeniu można przeciągać kółko albo dotknąć toru.
- **Odczyt w „Auto”:** trzeba sprawdzić na telefonie, czy Android podaje rzeczywisty poziom. Jeśli nie, kółka w „Auto” nie ma, a jasność zmienia dopiero świadome wejście palcem na tor.
- **Poza zakresem:** gdy telefon świeci słabiej niż minimum, kółko stoi na dole i nic się nie zmienia, dopóki ktoś go nie ruszy.
- **Zamknięcie:** belka chowa się sama 3 s po ostatnim dotknięciu. „Pauza” i „Zakończ” działają normalnie i zamykają belkę; dotknięcie w innym miejscu tylko ją zamyka.
- **Minimum:** 25% w dzień, 10% w nocy, do sprawdzenia na telefonie Adama w słońcu i po zmroku.
- **Zasięg:** tylko 4VELO. Po zakończeniu jazdy wraca ustawienie telefonu, a następna jazda zaczyna od „Auto”.
- **Czytnik ekranu:** przycisk „Jasność ekranu, automatyczna” otwiera się podwójnym dotknięciem i jest regulowany gestem w górę i w dół (co 10%). W belce są „Auto” i „Zamknij” (przy włączonym czytniku), a belka nie zamyka się sama.
- **Biblioteka:** w `mobile/package.json` nie ma `expo-brightness` i w kodzie nie ma obsługi jasności. Trzeba ją dodać, co oznacza nowy APK. Niczego nie instalowano. Zakładamy, że jasność okna aplikacji nie wymaga zgody użytkownika; do potwierdzenia przy wdrożeniu.

### Animacja

- Przytrzymanie: pierścień wokół słońca wypełnia się przez 0,9 s.
- Wysuwanie: 180 ms, zwalniając na końcu. Dół i szerokość stoją w miejscu, koło wydłuża się w górę, zawartość pojawia się razem z nim. Krótka wibracja, jeśli wibracje są włączone.
- Chowanie: 150 ms w dół, do słońca. Dotknięcie w trakcie zatrzymuje chowanie i otwiera z powrotem.
- **Animacje wyłączone w telefonie:** belka pojawia się i znika od razu, a pierścień rośnie w trzech skokach zamiast płynnie. Czasy przytrzymania i 3 s zostają.

### Kompromisy

- „Pauza” i „Zakończ” są węższe o 40 dp, za to wyższe o 10 dp.
- W trybie edycji trzy przyciski obok słońca mają po 77 dp szerokości.
- Otwarta belka na chwilę zakrywa lewą stronę pól. Duża prędkość w „Duże i cztery małe” zostaje odsłonięta, także przy 200%; w „Dwa duże” zakryty jest początek dystansu, w „Sześć małych” dwa lewe pola.
- Żeby ściemnić ze 100%, palec musi najpierw dojść do kółka (ok. 200 dp w górę).
- Przy tekście 200% dwa przyciski jeden pod drugim zabierają polom ok. 50 dp, a duża prędkość w „Duże i cztery małe” zmniejsza się ze 114 do 99 dp.

## Rozbieżności z kodem na `main`

1. „Jak dziś” to jedno duże pole i **trzy** małe (średnia na całą szerokość), nie cztery.
2. Wszystkie siedem danych aplikacja mierzy, ale na ekranie jazdy nie ma dziś przewyższenia (liczy je `rideElevation.ts`), a godzina i bateria są tylko na belce. Sposób pokazania przewyższenia zmieniają otwarte PR #641, #645, #648; pole powinno robić to samo co podsumowanie.
3. Stary rejestr pól (`mobile/src/ride/dataFields.ts`, `layouts.ts`) zawiera tętno, kadencję, moc, kierunek i inne. Nowy wygląd go nie używa i nie powinien pokazywać jego pustych pozycji.
4. Bluetooth na belce to dziś tylko wyszarzona ikona „brak czujników”. Obsługi Bluetooth nie ma.
5. Przy dużym tekście dzisiejszy ekran układa pola w jedną kolumnę.
6. Paleta nocna jest dziś tylko dla ekranu jazdy. Plansza używa jej też w edycji otwartej z jazdy; Ustawienia zostają dzienne.

## Nowe ikony

`ikony/`: ołówek, plus, minus, słońce. PNG 24/48/72 px, styl B z DS-04 (obrys 1,5 px). Reszta ikon pochodzi z `mobile/assets/ui/alpine`. Nie ma ich jeszcze w aplikacji.

## Nie sprawdzono

Telefonu i renderowania w React Native, słońca, rękawiczek, TalkBack, progów postoju w terenie, działania jasności na urządzeniu, kontrastu (pomiarem), ekranów innych niż 360 × 800 dp, orientacji poziomej i wersji angielskiej.

## Odtworzenie

```sh
python skrypty/ikony.py     # Pillow
python skrypty/plansza.py   # playwright i zainstalowany Edge
```
