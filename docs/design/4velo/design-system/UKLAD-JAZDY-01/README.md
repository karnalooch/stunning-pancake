# UKLAD-JAZDY-01 · własny układ ekranu jazdy (etapy 1 i 2)

21 grudnia 2026 · projekt do zatwierdzenia, bez kodu aplikacji · Refs #704

Każdy ekran to osobny plik w [`ekrany/`](ekrany/) (360 × 800 dp, 3×). Liczby są zmyślone. Ekrany odtworzono w HTML z kodu na `main`, nie z telefonu.

Dwie części można zatwierdzić i wdrożyć niezależnie:

- **A. Układ pól i belki** (pliki `01`–`29`),
- **B. Jasność ekranu** (pliki `j01`–`j15`), w MVP.

## A. Układ pól i belki

### Ekrany

| Pliki | Co pokazują |
|---|---|
| `01`, `02` | ekran jazdy dziś, dzień i noc |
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
- **Tryb edycji:** pola nie zmieniają miejsca. Dostają przerywaną ramkę i ołówek, a „Pauza” i „Zakończ” ustępują przyciskom „Układ”, „Belka”, „Gotowe”. „Gotowe” tylko zamyka: zmiany zapisują się od razu, w telefonie. Zapis jazdy trwa bez zmian.
- **Dane:** prędkość, średnia, dystans, czas jazdy, przewyższenie, godzina, bateria. Wybranie danej, która jest już w innym polu, zamienia pola miejscami. Tętno, kadencja i moc nie pojawiają się, dopóki nie ma czujnika.
- **Układy:** każdy pamięta swoje dane. Domyślnie:
  - Duże i cztery małe: prędkość; dystans, czas jazdy, średnia, przewyższenie.
  - Dwa duże: prędkość, dystans.
  - Sześć małych: prędkość, dystans, czas jazdy, średnia, przewyższenie, godzina.
- **Belka:** kafelki dodaje się i zdejmuje, kolejność jest stała. „Zapis jazdy” zostaje zawsze. Ostrzeżenia (brak GPS, czekająca wysyłka, słaba bateria) pokazują się także po zdjęciu ikony.
- **Domyślny układ:** przycisk na dole ekranu „Układ”, z pytaniem. Przywraca układ, dane wszystkich układów i belkę. Nie rusza jasności.
- **Czytnik ekranu:** zamiast przytrzymania działanie „Zmień dane” na polu.

### Najmniejsze pole: 152 × 96 dp, liczba 40 dp, podpis 16 dp

- Liczba 40 dp ma cyfry ok. 4,4 mm. Z 70 cm to ok. 22 minuty kątowe. Dla wyświetlaczy w pojazdach przyjmuje się ok. 20 (ISO 15008, wartość z pamięci, niesprawdzona w normie). Dzisiejsze małe liczby (34 dp) dają ok. 18.
- 152 dp to szerokość potrzebna na `01:24:36` przy 40 dp. 96 dp mieści podpis i liczbę z marginesem. Pole dotyku jest dużo większe niż 48 dp.
- Na 360 × 800 dp pola mają 159 × 96 do 188 dp.
- Na ekranie węższym niż ok. 345 dp dwie kolumny po 152 dp się nie mieszczą. Propozycja: „Sześć małych” jest tam niedostępne, a w „Duże i cztery małe” obowiązuje to samo ograniczenie do rozstrzygnięcia przy wdrożeniu (nie rysowano).

### Tekst 200%

- Sześć pól zostaje w dwóch kolumnach (dzisiejszy kod przechodzi na jedną, więc trzeba by przewijać).
- Podpisy w małych polach rosną najwyżej 1,5 raza i mają krótkie formy: „Czas”, „Średnia”, „Przewyższ.”.
- Liczba zmniejsza się tylko, gdy się nie mieści, nigdy poniżej 40 dp.
- Lista danych przewija się (`28`).

### Postój (propozycja)

Edycja jest dostępna:

1. przed startem,
2. na pauzie,
3. w czasie zapisu, gdy GPS działa i przez 8 s przybyło mniej niż 6 m (poniżej ok. 3 km/h).

Edycja zamyka się, gdy prędkość wynosi co najmniej 5 km/h przez 3 s. Bez GPS w czasie zapisu nie wiadomo, czy rower stoi, więc edycja jest tylko po pauzie.

Reguła opiera się na dystansie, bo sama prędkość może na postoju pokazywać ostatni odczyt: pozycje przychodzą dopiero po 2 m ruchu (`GpsSyncManager.ts`, `gpsSignal.ts`). Reguła tylko czyta dane ekranu, nie zmienia zapisu ani wysyłki. Progi trzeba sprawdzić w terenie.

**Próba w czasie jazdy:** nic się nie zmienia, pod przyciskami przez 5 s: „Układ zmienisz na postoju albo na pauzie.”

**Ruszenie w trakcie edycji:** edycja, lista albo belka zamykają się, wraca ekran jazdy z już zapisanymi zmianami i komunikat „Ruszasz. Edycja zamknięta, zmiany są zapisane.”

## B. Jasność ekranu (MVP)

Działa także w czasie jazdy.

| Pliki | Co pokazują |
|---|---|
| `j01` | przycisk na dzisiejszym układzie (ta część nie wymaga części A) |
| `j02`–`j05` | przycisk w spoczynku we wszystkich trzech układach |
| `j06`, `j07` | przytrzymanie z postępem, dzień i noc |
| `j08`–`j10`, `j13` | suwak: dzień, noc, tryb automatyczny, „Dwa duże” |
| `j11`, `j12`, `j14`, `j15` | tekst 200%: przycisk i suwak we wszystkich trzech układach |

- **Miejsce:** okrągły przycisk 56 dp w lewym dolnym rogu, pod „Pauzą”, obok podpowiedzi. Leży po przekątnej od „Zakończ”, ma inny kształt i nie zasłania pól. Kosztuje ok. 35 dp wysokości pól.
- **Otwarcie:** przytrzymanie 0,9 s, jak przy „Zakończ”. Zwykłe dotknięcie nic nie zmienia.
- **Belka:** staje w całości **nad rzędem „Pauza” / „Zakończ”** (odstęp 8 dp), 88 × 320 dp przy lewej krawędzi. Oba przyciski są w pełni widoczne i działają przy otwartej belce, także przy tekście 200% (belka przesuwa się w górę razem z rzędem).
- **Uchwyt:** kółko 56 dp, równe szerokości toru, w kolorach przycisków i z obwódką, która odcina je od obu części toru. Na końcach mieści się w zaokrągleniu toru. Pole dotyku to cała belka (88 dp szerokości).
- **Przeciąganie bez odrywania palca:** po 0,9 s przytrzymania palec przesuwa się w górę na belkę. Uchwyt doczepia się, gdy palec go minie (w trybie „Auto”: gdy wejdzie na tor), więc jasność nie przeskakuje od razu; dalej idzie za palcem w obie strony. Gest należy do przycisku ze słońcem, więc przejazd nad „Pauzą” jej nie naciska. Po puszczeniu można też przeciągać sam uchwyt albo dotknąć toru.
- **Zamknięcie:** 3 s po ostatnim dotknięciu. Dotknięcie „Pauzy” albo „Zakończ” działa normalnie i zamyka belkę; dotknięcie w innym miejscu tylko ją zamyka.
- **Co belka zasłania:** na chwilę część lewej strony pól. W „Duże i cztery małe” przy zwykłym tekście duża prędkość zostaje odsłonięta; przy 200% i w „Dwa duże” zakrywa początek części liczb.
- **Minimum:** 25% w dzień, 10% w nocy. To propozycja do sprawdzenia na telefonie Adama w słońcu i po zmroku.
- **Zasięg:** tylko 4VELO. Po zakończeniu jazdy wraca ustawienie telefonu, a następna jazda zaczyna od „Auto”.
- **Auto:** przycisk na górze belki wraca do ustawienia telefonu, razem z jego jasnością automatyczną.
- **Czytnik ekranu:** przycisk „Jasność ekranu, automatyczna” otwiera się podwójnym dotknięciem i jest regulowany gestem w górę i w dół (co 10%). W belce są „Auto” i „Zamknij” (widoczne przy włączonym czytniku), a belka nie zamyka się sama.
- **Biblioteka:** w `mobile/package.json` nie ma `expo-brightness` i w kodzie nie ma obsługi jasności. Trzeba ją dodać, co oznacza nowy APK (nie samą poprawkę OTA). Niczego nie instalowano. Zakładamy, że jasność okna aplikacji nie wymaga zgody użytkownika; do potwierdzenia przy wdrożeniu, razem z uprawnieniami, które biblioteka dopisuje do manifestu.

## Rozbieżności z kodem na `main`

1. „Jak dziś” to jedno duże pole i **trzy** małe (średnia na całą szerokość), nie cztery.
2. Wszystkie siedem danych aplikacja mierzy, ale na ekranie jazdy nie ma dziś przewyższenia (liczy je `rideElevation.ts`), a godzina i bateria są tylko na belce. Sposób pokazania przewyższenia zmieniają otwarte PR #641, #645, #648; pole powinno robić to samo co podsumowanie.
3. Stary rejestr pól (`mobile/src/ride/dataFields.ts`, `layouts.ts`) zawiera tętno, kadencję, moc, kierunek i inne. Nowy wygląd go nie używa i nie powinien pokazywać jego pustych pozycji.
4. Bluetooth na belce to dziś tylko wyszarzona ikona „brak czujników”. Obsługi Bluetooth nie ma.
5. Przy dużym tekście dzisiejszy ekran układa pola w jedną kolumnę.
6. Paleta nocna jest dziś tylko dla ekranu jazdy. Plansza używa jej też w edycji otwartej z jazdy; Ustawienia zostają dzienne.

## Nowe ikony

`ikony/`: ołówek, plus, minus, słońce. PNG 24/48/72 px, styl B z DS-04 (obrys 1,5 px). Reszta ikon pochodzi z `mobile/assets/ui/alpine`. To propozycje, nie ma ich w aplikacji.

## Nie sprawdzono

Telefonu i renderowania w React Native, słońca, rękawiczek, TalkBack, progów postoju w terenie, działania jasności na urządzeniu, kontrastu (pomiarem), ekranów innych niż 360 × 800 dp, orientacji poziomej i wersji angielskiej.

## Odtworzenie

```sh
python skrypty/ikony.py     # Pillow
python skrypty/plansza.py   # playwright i zainstalowany Edge
```
