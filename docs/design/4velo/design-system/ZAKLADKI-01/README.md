# ZAKLADKI-01 · Odkrywaj, Klub, Ty, Ustawienia i ich ekrany

19 grudnia 2026 · design/zakladki-01 → design/423-first-run · #423

Status: **propozycja, czeka na decyzję Adama.** Bez zmian kodu aplikacji, MASTER STATE i zatwierdzonych decyzji.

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

## Wygląd

- Tokeny, komponenty i ikony z e5-10; DS-03 do DS-08. Błąd, pusto i ładowanie według DS06-P02 do P04. Z `e5-operations` przejęto tylko zasadę pustego i utraconego zakresu: bez starych danych i z jednym wyjściem.
- Belka: te same pięć zakładek, ikony według planu #424 (P1). Na telefonie jest przyklejona do dołu. Na zrzutach całego ekranu stoi pod treścią. Przy tekście 200% ma dwa rzędy.
- Nowe: ikona `ui-settings` (24/48/72 px, styl B) i czerwony znacznik „Odrzucona” z istniejących kolorów.

## Domysły i rzeczy niesprawdzone

- **Odtworzone z kodu, nie z telefonu:** wszystkie „przed”. Czcionki zastępcze (Arial i Courier zamiast Roboto i Silkscreen).
- **Domysł:** treść i liczba prawdziwych miejsc, nagród i wydarzeń. Nie zaglądano do bazy.
- **Domysł:** „pkt” jako jednostka pojedynku miast (dziś „VP”).
- **Domysł:** „Weryfikacja %” nie mówi użytkownikowi nic ponad stan „Zaliczona”, „Czeka”, „Odrzucona”.
- **Orientacyjne:** mapa i napis o jej źródle, paski telefonu.
- **Niesprawdzone:** telefon, TalkBack, tryb nocny, orientacja pozioma, wersja angielska.

## Pytania do Adama

1. Czy usuwamy z pierwszej wersji rzeczy puste albo powtórzone (Kluby, Segmenty, Ranking globalny, Garaż, masa i tętno)? Rekomendacja: tak.
2. Czy pokazujemy Nagrody, zanim będzie pierwsza prawdziwa nagroda? Rekomendacja: nie.

## Kontrole

`python skrypty/zrzuty.py <axe.min.js>` sprawdza 132 stany: przewijanie w bok, ucięte i nachodzące elementy, tekst na tekście, złamane etykiety belki, dotyk co najmniej 48 px, wczytanie obrazów, a przy 360 px także axe WCAG 2.1 A/AA z kontrastem. Dotyczy to ekranów „po”. Wynik: [kontrola.json](kontrola.json). `python skrypty/plansza.py` składa planszę, sprawdza, że jest na niej każdy zrzut, i potwierdza brak żądań sieciowych oraz SVG. `python skrypty/grafiki.py` rysuje ikonę i mapy.
