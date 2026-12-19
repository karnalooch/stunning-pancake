# ZAKLADKI-01 · Odkrywaj, Klub, Ty, Ustawienia i ich ekrany

19 grudnia 2026 · design/zakladki-01 → design/423-first-run · #423

Status: **zaakceptowane przez Adama 19 grudnia 2026, na rekomendację Doradcy.** Bez zmian kodu aplikacji i MASTER STATE. Kod tych zakładek rusza dopiero po pierwszej jeździe, na osobne zlecenie.

## Decyzje Adama (19 grudnia 2026)

1. Wygląd z planszy jest przyjęty.
2. Z ekranów znikają Kluby, Segmenty, Ranking globalny, Garaż, masa i tętno. Wrócą, gdy będą działać.
3. Nagrody są ukryte do pierwszej prawdziwej nagrody, razem z wejściem z Odkrywaj.
4. **Warunek:** w aplikacji zostaje tylko to, co działa z serwerem domowym. Reszta jest ukryta, tak jak Google i Facebook przy logowaniu.

Plansza pokazuje pełny, docelowy wygląd i nie była przerysowana. Co z niej wejdzie do czwartego APK, mówi rozdział „Czwarty APK”.

## Pliki

- **Plansza dla Adama:** [HTML](ZAKLADKI-01_plansza.html) (jeden plik, działa bez internetu) i [PNG](ZAKLADKI-01_plansza.png).
- Wszystkie stany „po”: [360 px](przeglad-360.png), [412 px](przeglad-412.png), [360 px z tekstem 200%](przeglad-360-tekst200.png).

Wszystkie nazwy, liczby i mapy są zmyślone. Mapy narysował skrypt, nie pokazują prawdziwego miejsca.

## Ekrany i dane według `origin/main` (`41c166eb`)

| Ekran w `mobile/src/screens` | Wejście dziś | Co pokazuje i skąd | Propozycja |
|---|---|---|---|
| `ExploreMapScreen` (zakładka Odkrywaj) | belka | miejsca: nazwa, rodzaj, opis, położenie (`activities/pois/`, filtr po mieście) | nowy wygląd |
| `ExploreMapScreen` (trasa `ExploreMap`) | tylko link `explore/map` | to samo co zakładka | usunąć, link kierować do zakładki |
| `MarketplaceScreen` | Odkrywaj | punkty i nagrody z serwera (`rewards/`) | nowy wygląd, nazwa „Nagrody” |
| `CityHubScreen` (zakładka Klub) | belka | `events/city-hub/`: ranking (do 10 osób), miasto z największą liczbą km, pojedynek miast, questy; pamięć telefonu | nowy wygląd, bez questów |
| `GlobalLeaderboardScreen` | Klub | ten sam `leaderboard` z `city-hub`, nie globalny | połączyć z Klubem |
| `ClubsDirectoryScreen` | Klub | stały napis, zero zapytań | usunąć do czasu podłączenia `api/clubs/` |
| `SegmentsScreen` | Klub | stały napis „Wkrótce”, brak danych także na serwerze | usunąć |
| `AthleteProfileScreen` (zakładka Ty) | belka | konto z serwera; dystans, liczba i zaliczone z historii; poziom, XP i seria tylko z telefonu | nowy wygląd |
| `TrainingLogScreen` | Ty | historia z serwera lub pamięci telefonu | „Historia” |
| `PerformanceTrendsScreen` | Ty | 3 liczby z ostatnich 8 pozycji tej samej historii | połączyć z Historią |
| `ActivityDetailScreen` | historia | dystans, czas, trasa, stan, powód odrzucenia; średnia liczona w aplikacji | nowy wygląd |
| `SettingsScreen` | Ty (na dole), Dzisiaj | przełączniki z telefonu; Strava, Garmin i liczba stref z serwera | jedna lista, bez przełącznika „Nowy wygląd (test)”: decyzją Adama starego wyglądu nie ma |
| `GpsDiagnosticsScreen` | Start | 5 kontroli z telefonu | po polsku, drugie wejście z Ustawień |

Poza planszą: Dzisiaj, Start, jazda, pauza i podsumowanie (#424), wejście do aplikacji (WEJSCIE-01), `VisionGalleryScreen` (tylko dla programistów).

## Co kod robi inaczej, niż mówi ekran

Znalezione przy czytaniu kodu. Nic nie poprawiono, to materiał dla wdrożenia.

- **„Miasto tygodnia”** sumuje wszystkie zaliczone aktywności od początku, bez granicy tygodnia.
- **„Questy w pobliżu”** to pierwszych 6 miejsc z bazy, te same co w Odkrywaj. „Otwórz quest” otwiera zakładkę Start.
- **„Prowadzi”** w pojedynku miast dostaje z serwera identyfikator miasta, nie nazwę. Nazwę trzeba wziąć z `tenant_a` albo `tenant_b`.
- **Ranking miasta** staje się rankingiem wydarzenia, gdy jakieś trwa. Dziś nagłówek się nie zmienia.
- **„Seria (dni)”** rośnie od otwarcia aplikacji, nie tylko od jazdy.
- **Nagrody:** serwer zwraca kod, ale aplikacja go nie pokazuje. Błąd odbioru jest niewidoczny. Opis mówi o wymianie XP, a wymieniane są punkty.
- **Wibracje:** przełącznik zapisuje wybór, ale `HapticService` go nie sprawdza. Masa i tętno nie są nigdzie używane.
- **Strava i Garmin:** błąd sprawdzania wygląda jak „Nie połączono”. Strefy prywatności po błędzie zostają na „Ładowanie…”.
- **Pamięć bez internetu** trzyma historię i ranking tylko 15 minut. Potem zamiast danych jest błąd.

## Co wdrożenie musi dodać

Dane już przychodzą, ale aplikacja ich dziś nie pokazuje: moje miejsce (`my_rank`), nazwa i koniec wydarzenia (`active_event`), kod odebranej nagrody (`code`). Poza tym:

- „Ustawienia telefonu” w Sprawdź GPS to nowy przycisk, zgodny z DS06-P05. Skrót „Rozpocznij jazdę” w pustej Historii wynika z DS06-P02.
- Osobny komunikat o braku internetu wymaga rozróżnienia błędów (`isOfflineTransportError` już istnieje).
- „10 punktów za kilometr” to stała serwera `POINTS_PER_KM`. API jej nie zwraca.
- Strefy prywatności pokazujemy tylko wtedy, gdy ktoś je ma, bo w aplikacji nie można ich dodać.

## Czwarty APK: co działa z serwerem domowym

Sprawdzone 19 grudnia 2026 w kodzie `origin/main` (`a0901ac7`), tylko odczyt. Nie sprawdzano działającego serwera, jego bazy ani telefonu. Telefon dosięga tylko ścieżek z listy `SERVE_ROUTES` w `scripts/home_lab.py`; każda inna zwraca 404. `check-endpoints` sprawdza tylko dwa adresy (lista miast i stan telemetrii), więc jego PASS nie mówi nic o tych zakładkach.

| Element | Stan | Czego brakuje albo skąd działa | Czwarty APK |
|---|---|---|---|
| Historia | działa | `activities/sessions/` jest wystawione | pokazać |
| Szczegóły i trasa na mapie | działa | `sessions/<id>/detail/` jest wystawione. Podkład mapy idzie z internetu, z OpenFreeMap, bez klucza | pokazać |
| Stan „Zaliczona / Czeka / Odrzucona” i liczba zaliczonych | nie działa | patrz „Zaliczanie jazd” niżej; jazda zostaje na „Czeka” | ukryć |
| Mapa w Odkrywaj | działa | podkład jak wyżej, ale bez miejsc ekran jej nie pokazuje | pokazać z własną trasą |
| Miejsca w Odkrywaj | działa po dodaniu | ścieżka `activities/pois/` w Serve i wpisane miejsca. Świeża baza ma ich zero; dodaje je tylko zestaw demo, domyślnie wyłączony, albo administrator | ukryć |
| Nagrody | działa po dodaniu | ścieżka `rewards/`, prawdziwa nagroda i zaliczanie jazd (punkty są tylko za zaliczone) | ukryć (decyzja 3) |
| Ranking miasta i moje miejsce | działa po dodaniu | ścieżka `events/city-hub/` i zaliczanie jazd | ukryć |
| Wydarzenie | działa po dodaniu | ścieżka `events/city-hub/` i wydarzenie w stanie `ACTIVE`; świeża baza nie ma żadnego | ukryć |
| Pojedynek miast | działa po dodaniu | to samo, wydarzenie typu `INTER_TENANT`, drugie miasto z ludźmi i zaliczanie jazd | ukryć |
| Miasto z największą liczbą km | nie działa | poza ścieżką i zaliczaniem: baza pokazuje użytkownikowi tylko jazdy jego miasta, więc zawsze wygra jego własne. Wymaga zmiany serwera | ukryć |
| Strava | działa po dodaniu | ścieżki `activities/wearables/`, aplikacja zarejestrowana w Strava, `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET`, `STRAVA_REDIRECT_URI` i przekazanie ich do kontenera (dziś Compose tego nie robi) | ukryć |
| Garmin | nie działa | to samo z `GARMIN_*`. Bez klucza serwer po powrocie z Garmin zapisuje udawane połączenie. Adresów Garmin z kodu nie sprawdzono | ukryć |
| „Synchronizuj teraz” | nie działa | bez połączonego konta nie ma czego pobrać, a błąd jest niewidoczny | ukryć |
| Strefy prywatności | działa częściowo | ścieżka jest wystawiona, a serwer wycina punkty ze stref. Strefy nie da się dodać w aplikacji ani w panelu, więc liczba to zawsze 0 | ukryć do czasu dodawania |
| Konto, miasto, wylogowanie | działa | `users/profile/` jest wystawione | pokazać |
| Dystans i liczba aktywności w Ty | działa | liczone w telefonie z historii | pokazać |
| Poziom, XP, dni z rzędu | działa bez serwera | liczone tylko w telefonie, giną po odinstalowaniu | pokazać z podpisem z planszy |
| Komendy głosowe, język, Sprawdź GPS | działa | telefon; wysyłanie punktów idzie przez wystawioną telemetrię | pokazać |
| Wibracje | nie działa | wybór się zapisuje, ale `HapticService` go nie czyta | naprawić w tym samym PR albo ukryć |

### Zaliczanie jazd

To najważniejsza przeszkoda: bez niej ranking, wydarzenia, pojedynek i punkty pozostaną puste nawet po wystawieniu ścieżek.

1. Serwer zalicza jazdę automatycznie tylko po odpowiedzi BRoutera. Serwer domowy domyślnie go nie uruchamia (`up --routing`). Po włączeniu jego port wychodzi poza komputer, a wtedy `serve-check` zgłosi błąd; trzeba go najpierw ograniczyć w `docker-compose.home.yml`.
2. `process_activity_async` nie używa prawdziwego czasu punktów, tylko zakłada jeden punkt na sekundę. Telefon zapisuje punkt co około 10 metrów, a serwer jeszcze upraszcza trasę. Próba na 20 zmyślonych jazdach rowerem (12–28 km/h) z użyciem `fast_rejection_gate`: odrzucone 20 z 20. Z prawdziwym czasem nadal odrzucone 11 z 20, więc próg też wymaga przejrzenia. Prawdziwej jazdy nie sprawdzono.
3. Obejście na teraz: administrator może zaliczyć jazdę ręcznie w panelu na komputerze z serwerem.

### Zakładki, które zostałyby puste

Pięć zakładek zostaje. Obie propozycje używają tylko danych, które już działają. Nie ma ich na planszy. Są złożone z jej gotowych części i **czekają na zgodę Adama** (obrazy niżej).

- **Odkrywaj → „Twoja ostatnia trasa”:** mapa ostatniej jazdy, jej data i dystans, przejście do szczegółów i do Historii. Bez jazd: „Trasa pojawi się po pierwszej jeździe” i „Rozpocznij jazdę”. Źródło: `sessions/` i `sessions/<id>/detail/`.
- **Klub → „Twoje miasto”:** nazwa miasta z konta oraz Twoje kilometry i liczba aktywności, z dopiskiem „Ranking miasta jeszcze nie działa”. Źródło: `users/profile/` i historia.

**Ty** nie jest pusta: konto, wyniki bez „zaliczone”, Historia, postęp i Ustawienia.

### Obrazy ekranów

**Te ekrany czekają na zgodę Adama.** Każdy stan to osobny obraz szerokości 720 px w [apk4/](apk4/), ponumerowany w kolejności oglądania. Wersja z tekstem 200% ma końcówkę `-tekst200`.

| Ekran | Obrazy | Czym różni się od planszy |
|---|---|---|
| Odkrywaj, „Twoja ostatnia trasa” | `01`–`05` | nowy |
| Klub, „Twoje miasto” | `06`–`10` | nowy, z dopiskiem, że ranking jeszcze nie działa |
| Ty | `11`–`15` | bez „zaliczone” |
| Historia | `16`–`20` | bez stanu zaliczenia |
| Szczegóły | `21`–`25` | bez stanu zaliczenia |
| Ustawienia | `26` | bez Stravy, Garmina, synchronizacji i stref prywatności; jeden stan, bo nic nie pobiera |

Kolejność stanów: zwykły, pusty, ładowanie, błąd, brak internetu. Wszystko naraz: [360 px](przeglad-apk4-360.png), [412 px](przeglad-apk4-412.png), [360 px, tekst 200%](przeglad-apk4-360-tekst200.png), [412 px, tekst 200%](przeglad-apk4-412-tekst200.png). Dane pobrane wcześniej widać bez internetu tylko przez 15 minut, potem zostaje sam komunikat. „Wibracje” są na obrazie Ustawień przy założeniu, że PR 2 je naprawi.

### Podział na małe PR-y

Punkt wyjścia to #481 (Dzisiaj, pasek, Historia, Szczegóły, Ustawienia, GPS; zakładki Odkrywaj, Klub i Ty jako „W przygotowaniu”) i #482 (jazda). Oba są dziś szkicami. Każdy PR poniżej ma własne Issue, testy stanów i rusza po pierwszej jeździe.

| PR | Zakres | Zależy od |
|---|---|---|
| 1. Ty | konto, dystans i liczba aktywności, Historia, postęp, „Ustawienia” u góry | #481 |
| 2. Porządek w Historii, Szczegółach i Ustawieniach | podsumowanie ostatnich jazd, bez stanu jazdy (#481 pokazuje „Weryfikacja”), działające wibracje | #481 |
| 3. Odkrywaj | „Twoja ostatnia trasa” | #481, zgoda Adama |
| 4. Klub | „Twoje miasto” | #481, zgoda Adama |
| 5. Sprzątanie | usunięcie starych ekranów: Kluby, Segmenty, Ranking globalny, Trendy, Garaż, druga mapa; stare linki prowadzą do zakładek | 1–4 |

PR-y 1–4 są niezależne od siebie i wystarczą na czwarty APK. Serwera nie zmieniają.

Później, gdy Adam zechce ranking: (6) serwer: zaliczanie z prawdziwym czasem punktów i sprawdzonym progiem; (7) serwer domowy: BRouter tylko na `127.0.0.1`, ścieżka `events/city-hub/` z testem; (8) aplikacja: ranking w Klubie. Miejsca, Nagrody, Strava i strefy prywatności to osobne zlecenia, każde dopiero z prawdziwą treścią lub kluczami.

Przy okazji, poza tymi zakładkami: rejestracja (`users/register/`), ekipy (`users/departments/`) i dołączanie do wydarzeń (`events/`) przy pierwszym wejściu też nie są wystawione. Na serwerze domowym konto zakłada się poleceniem, więc warunek 4 warto sprawdzić również tam.

## Kolor przycisku Start: czeka na wybór Adama

Ikona zostaje trójkątem. Zmienia się tylko kolor przycisku Start w belce i dużego „Rozpocznij zapis”. Ekran i belka według `StartAlpine.tsx` i `AlpineTabBar.tsx` z `origin/main`. Na dużym przycisku dziś jest sama strzałka; trójkąt w wariantach 1–3 jest nowy, taki jak na „Rozpocznij jazdę” w Dzisiaj.

| Wariant | Kolory | Najniższy kontrast: napis | Najniższy kontrast: trójkąt |
|---|---|---|---|
| [0. Obecny złoty](start-kolor/0-obecny-zloty.png) | bez zmian | 6,59 | 6,59 |
| [1. Oliwkowy trójkąt](start-kolor/1-oliwkowy-trojkat.png) | trójkąt **`#445f26` (nowy, `start-trojkat`)**; `cooperate` `#456127` miał 2,94 i nie przeszedł | 6,59 | 3,02 |
| [2. Ciemny oliwkowy](start-kolor/2-ciemny-oliwkowy.png) | tło `#576f34` → `#456127` → `#385324`, krawędź `#30412b`, napis i ikony `#fff5e6`; wszystkie odcienie już istnieją | 5,21 | 5,21 |
| [3. Jasny oliwkowy](start-kolor/3-jasny-oliwkowy.png) | tło `#e6ecd8` → **`#bccb94` (nowy, `start-jasny-dol`)**, krawędź `#576f34`, napis i ikony `#3e5425` | 4,84 | 4,84 |

Progi: napis 4,5:1, trójkąt 3:1, liczone w każdym punkcie gradientu. Wybrany Start ma obrys (najmniej 3,75:1). W wariancie 2 obrys jest jasny i odsunięty 2 px do środka, bo na samej krawędzi zlałby się z belką.

**Czy oliwkowy się myli?** `cooperate` barwił tylko filar „współpraca” w prototypie; w aplikacji nie jest używany. Jasne `chip.face` i `chip.ink` to plakietki stanu jazdy („GPS działa”) i „Zaliczona”, więc wariant 3 wygląda jak duża plakietka i może się mylić. Wariant 2 jest od nich wyraźnie ciemniejszy. Propozycja: osobne tokeny `start.*`, a pełny ciemny oliwkowy tylko dla „rozpocznij jazdę”, także na przycisku w Dzisiaj. Jeśli kiedyś wrócą filary, „współpraca” dostanie inny kolor.

**Rekomendacja: 2.** W wariancie 1 różnicę ledwo widać, bo trójkąt to cienki kontur i ma kontrast tuż nad progiem.

**Wersji nocnej nie ma:** zatwierdzony projekt ma noc tylko w czasie jazdy, nie na Start ani w belce.

Kontrole: `python skrypty/start-kolor.py <axe.min.js>`, 24 stany (360 i 412 px, tekst 200%, Start wybrany i niewybrany), wynik w [kontrola.json](start-kolor/kontrola.json), podgląd [tekstu 200%](start-kolor/tekst200.png).

## Przycisk Ustawienia w Dzisiaj: czeka na wybór Adama

Ekran według `TodayAlpine.tsx` z `origin/main`. Zmienia się tylko przycisk w prawym górnym rogu.

| Wariant | Na czym polega | Tekst 200% |
|---|---|---|
| [0. Tak jak teraz](ustawienia/0-tak-jak-teraz.png) | sam napis | przycisk spada pod logo |
| [1. Sama zębatka](ustawienia/1-sama-zebatka.png) | okrągły, 48 dp | zostaje obok logo |
| [2. Zębatka i napis](ustawienia/2-zebatka-i-napis.png) | jak 0 z ikoną; na 360 px mieści się dopiero z odstępem 12 zamiast 16 | przycisk spada pod logo |
| [3. Suwaki](ustawienia/3-suwaki.png) | okrągły, 48 dp | zostaje obok logo |

Ikony `ui-koronka` (15 niskich zębów i 5 ramion, jak koronka rowerowa) i `ui-suwaki` narysował od zera `skrypty/ustawienia.py`: siatka 24, obrys 1,5, PNG 24/48/72 px, kolor `#28221c` (`ink-button`). Kontrast na przycisku: co najmniej 13,38:1. Czytnik ekranu słyszy „Ustawienia” w każdym wariancie.

**Rekomendacja: 1.** Nie konkuruje z „Rozpocznij jazdę” i nie zabiera wiersza przy dużym tekście. Cena: bez napisu trzeba znać znak zębatki.

Na ekranach „W przygotowaniu” przycisk jest jedynym działaniem, więc napis „Ustawienia” powinien tam zostać, najwyżej z nową ikoną po lewej. Po wyborze ta sama ikona zastąpi `ui-settings` na ekranie Ty.

Kontrole: `python skrypty/ustawienia.py <axe.min.js>`, 16 stanów (360 i 412 px, tekst 200%), wynik w [kontrola.json](ustawienia/kontrola.json), podgląd [tekstu 200%](ustawienia/tekst200.png).

## Wygląd

- Tokeny, komponenty i ikony z e5-10; DS-03 do DS-08. Błąd, pusto i ładowanie według DS06-P02 do P04. Z `e5-operations` przejęto tylko zasadę pustego i utraconego zakresu: bez starych danych i z jednym wyjściem.
- Belka: te same pięć zakładek, ikony według planu #424 (P1). Na telefonie jest przyklejona do dołu. Na zrzutach całego ekranu stoi pod treścią. Przy tekście 200% ma dwa rzędy.
- Nowe: ikona `ui-settings` (24/48/72 px, styl B) i czerwony znacznik „Odrzucona” z istniejących kolorów.

## Domysły i rzeczy niesprawdzone

- **Odtworzone z kodu, nie z telefonu:** wszystkie „przed”. Czcionki zastępcze (Arial i Courier zamiast Roboto i Silkscreen).
- **Domysł:** treść prawdziwych miejsc, nagród i wydarzeń oraz to, co jest teraz w bazie serwera domowego. Nie zaglądano do niej.
- **Domysł:** „pkt” jako jednostka pojedynku miast (dziś „VP”).
- **Domysł:** „Weryfikacja %” nie mówi użytkownikowi nic ponad stan „Zaliczona”, „Czeka”, „Odrzucona”.
- **Orientacyjne:** mapa i napis o jej źródle, paski telefonu.
- **Niesprawdzone:** telefon, TalkBack, tryb nocny, orientacja pozioma, wersja angielska.

## Kontrole

`python skrypty/zrzuty.py <axe.min.js>` sprawdza 236 stanów (132 z planszy i 104 czwartego APK, te także przy 412 px z tekstem 200%): przewijanie w bok, ucięte i nachodzące elementy, tekst na tekście, złamane etykiety belki, dotyk co najmniej 48 px, wczytanie obrazów, a przy 360 px także axe WCAG 2.1 A/AA z kontrastem. Dotyczy to ekranów „po”. Wynik: [kontrola.json](kontrola.json). `python skrypty/plansza.py` składa planszę, sprawdza, że jest na niej każdy zrzut, i potwierdza brak żądań sieciowych oraz SVG. `python skrypty/grafiki.py` rysuje ikonę i mapy.
