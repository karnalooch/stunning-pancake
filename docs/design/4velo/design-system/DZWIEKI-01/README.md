# DZWIEKI-01 · nowe dźwięki do odsłuchu

19 grudnia 2026 · design/zakladki-01 · PR #480 · #423

Status: **propozycja, czeka na ucho Adama.** Kod aplikacji bez zmian. Wdrożenie to osobny PR do czwartego APK.

**Odsłuch:** [odsluch.html](odsluch.html), jeden plik, działa bez internetu. Na telefonie otworzyć w Chrome.

Dźwięki powstały z pomiarów i obliczeń. Autor projektu ich nie słyszał, więc README nie mówi, czy są ładne.

## Co gra i mówi dziś

Odczytane z `origin/main` (`edd289d0`), nowy wygląd. Stary wygląd (`RideActionBar`, `ActiveRideHUDScreen`, `ProductTabBar`) robi to samo.

| Kiedy | Dźwięk | Wibracja | Głos |
|---|---|---|---|
| Zmiana zakładki | `ui_click` | lekka | – |
| Start jazdy | **nic** | **nic** | – |
| Dotknięcie „Pauza” | `ui_click`, ten sam co zakładka | podwójna | „Jazda wstrzymana” |
| Dotknięcie „Wznów” | `ui_confirm` | podwójna | – |
| „Zakończ” przytrzymane do końca | `ui_confirm`, ten sam co „Wznów” | wzór `error` | – |
| Podsumowanie, gdy jazda jest już na serwerze | – | sukces | – |
| Utrata i powrót GPS | **nic** | **nic** | – |
| Nieudany start, pauza, wznowienie, zakończenie | **nic** | **nic** | – |
| Punkty długo czekają na wysłanie | – | – | „Masz niewysłane punkty GPS — dotknij aby wysłać” |

- Dźwięk gra w chwili dotknięcia, zanim wiadomo, czy się udało. Po nieudanej pauzie słychać więc to samo co po udanej.
- Dźwięki nie mają wyłącznika. `SoundService.mute()` istnieje, ale nikt go nie woła. Głos i wibracje mają przełączniki.
- Sześć z ośmiu dźwięków nie jest używanych: `ui_cancel`, `achievement`, `level_up`, `coin_pickup`, `damage`, `explosion`.
- „Jazda wstrzymana” mówi też po otwarciu aplikacji na wstrzymanej jeździe.
- `shouldPlayInBackground: false`: przy zgaszonym ekranie dźwięki nie mają prawa grać.

## Trzy zestawy

| Zestaw | Z czego zbudowany | Ryzyko do sprawdzenia uchem |
|---|---|---|
| **A. Drewno i kamień** | krótkie, suche uderzenia; tony własne drewnianej i kamiennej płytki, cichy szum dotknięcia | czy nie jest zbyt „ksylofonowy” |
| **B. Miękki dzwonek** | wolniejszy początek (8 ms), dłuższe wybrzmienie, mało wysokich tonów | najbliżej mu do powiadomienia innej aplikacji |
| **C. Mechanizm roweru** | zapadki wolnego koła (trzaski po ok. 10 ms), skok łańcucha, ton szprychy | czy nie brzmi jak usterka roweru albo telefonu |

We wszystkich zestawach to samo zdarzenie ma ten sam układ. Układ niesie znaczenie, zestaw tylko barwę:

| Zdarzenie | Układ | Wibracja (propozycja) | Tekst na ekranie |
|---|---|---|---|
| Start jazdy | trzy tony w górę (C: zapadki przyspieszają) | trzy krótkie | „Zapis trwa” |
| Pauza | dwa tony w dół, z przerwą (C: zapadki zwalniają) | jedna długa | „Pauza” |
| Wznów | dwa szybkie w górę | dwie krótkie | „Zapis trwa” |
| Koniec, zapisano | spokojne zejście, ostatni ton wybrzmiewa | długa i krótka | podsumowanie |
| Utrata GPS | trzy takie same, coraz cichsze | dwie długie | „Szukam GPS” |
| GPS wrócił | dwa coraz głośniejsze i wyższy | jedna krótka | „GPS działa” |
| Błąd | dwa niskie, szorstkie | trzy mocne | komunikat błędu |
| Zakładka | cisza; do porównania jedno bardzo ciche stuknięcie | jedna lekka, jak dziś | wybrana zakładka |

Systemowe okna i karty błędów już są. Wibracje wymagają próby na telefonie; w odsłuchu jest tylko wibracja zakładki.

## Pomiary

Wszystkie wartości dla każdego pliku: [pomiary.json](pomiary.json). Format: WAV, mono, 16 bitów, 48 kHz.

| | A | B | C | Dziś |
|---|---|---|---|---|
| Głośność, najgłośniejsze 400 ms | −20,5 LUFS | −20,5 LUFS | −20,5 LUFS | −28,9 i −25,5 LUFS |
| Najwyższy szczyt | −3,7 dBTP | −6,6 dBTP | −2,0 dBTP | −12,6 dBTP |
| Długość | 0,34–0,50 s | 0,42–0,50 s | 0,32–0,50 s | 0,045 i 0,13 s |
| Długość końca jazdy | 1,35 s | 1,50 s | 1,40 s | jak „Wznów” |
| Energia poniżej 500 Hz | do 2,9% | do 0,3% | do 2,3% | do 1,3% |
| Zakładka, wersja cicha | −38,5 LUFS | −38,5 LUFS | −38,5 LUFS | −28,9 LUFS |

- Głośność według wag ITU-R BS.1770, szczyt z czterokrotnym nadpróbkowaniem. Kolumna „Dziś” uwzględnia `volume = 0.7` aplikacji. Nowe są o 5–8 dB głośniejsze.
- Bez przesterowania: żaden szczyt nie przekracza −1,5 dBTP, nie użyto ogranicznika. Bez skoku na brzegach: pierwsza i ostatnia próbka to zero, ostatnie 5 ms są poniżej −50 dBFS.
- Model małego głośnika (odcięcie 500 Hz) zabiera najwyżej 1,6 dB, model głośnika w kieszeni najwyżej 2,1 dB, a dla cichej zakładki 3,2 dB. Oba modele to przyjęte filtry, nie pomiar telefonu.
- Program porównujący widma odróżnił start, pauzę i wznowienie od pozostałych dźwięków w 100% prób, gdy szum w stylu ulicy był do 12 dB głośniejszy, i w 80–100%, gdy był 18 dB głośniejszy. Szum ma stałe widmo 1/f, a program zna wzorce. To dowodzi, że układy są różne, a nie że człowiek je rozpozna.

**Bez ucha nie da się ocenić:** czy są ładne, czy brzmią naturalnie, czy przypominają inną aplikację, czy nie męczą po tygodniu, czy są dość głośne na prawdziwej ulicy i jak gra konkretny telefon.

## Głos

| Dziś | Propozycja | Dlaczego |
|---|---|---|
| „Jazda wstrzymana” | „Pauza”, tylko po udanej pauzie, nie po otwarciu aplikacji | krócej |
| „Masz niewysłane punkty GPS — dotknij aby wysłać” | **usunąć** | w trakcie jazdy nie ma jak dotknąć; karta na ekranie zostaje, a aplikacja wysyła sama |
| – | „Brak GPS” | jedyna rzecz, o której rowerzysta musi wiedzieć od razu |
| – | „Błąd. Sprawdź telefon.”, gdy start, pauza, wznowienie lub koniec się nie uda | bez tego jazda może się nie zapisywać |

Start, wznowienie, koniec i powrót GPS: bez głosu, wystarczy dźwięk. Głos rusza około 0,3 s po dźwięku, żeby się nie nakładały. Po angielsku: „Paused”, „No GPS”, „Error. Check your phone.”

## Rekomendacja

**Zestaw A, a zakładki z samą wibracją.** Powód mierzalny: A jest krótki i ma zapas do przesterowania, a C dochodzi do −2,0 dBTP. Powód z założeń: B najłatwiej pomylić z powiadomieniem. Jeśli odsłuch powie co innego, wygrywa odsłuch.

## Plan wdrożenia (osobne Issue i PR)

1. `mobile/assets/sounds/*.wav`: siedem plików wybranego zestawu (około 0,35 MB).
2. `mobile/src/services/SoundService.ts`: odtwarzanie tych plików zamiast generowania tonów; nazwy zdarzeń zamiast ośmiu starych kategorii; głośność 1.
3. Nowy `mobile/src/services/RideCueService.ts`: jedno wywołanie na zdarzenie łączy dźwięk, wibrację i głos. `HapticService.ts`: nowe wzory.
4. `mobile/src/bootstrap/useRideLifecycle.ts`: sygnał dopiero po wyniku operacji. Start po `startRideSession`, pauza i wznowienie po potwierdzeniu, koniec po zapisaniu w telefonie (także gdy wysłanie czeka), błąd przy `pauseError`, `resumeError`, `stopError` i nieudanym starcie.
5. GPS: „utrata” tylko po tym, jak sygnał już był, nie w pauzie ani przy kończeniu. „Wrócił” tylko po utracie. Nie częściej niż raz na minutę. Dzisiejszy próg utraty (30 s) zostaje.
6. `AlpineRideActions.tsx`, `RideActionBar.tsx`, `AlpineTabBar.tsx`, `ProductTabBar.tsx`: usunąć dzisiejsze `SoundService.play`. Zostaje wibracja dotknięcia. `RideAlpine.tsx`, `ActiveRideHUDScreen.tsx`: usunąć głos stamtąd.
7. `RiderPreferencesService.ts`, `SettingsAlpine.tsx`, `strings.pl.ts`, `strings.en.ts`: **jeden wyłącznik „Dźwięki”**, domyślnie włączony. Wyłączony ucisza też głos. „Komendy głosowe” działają tylko przy włączonych dźwiękach. Wibracje mają nadal własny przełącznik.
8. Zgaszony ekran: potrzebne `shouldPlayInBackground: true`. **Niesprawdzone**, czy przy zgaszonym ekranie Android pozwoli zagrać i czy aplikacja wtedy w ogóle zauważa utratę GPS. Bez próby na telefonie nie obiecywać dźwięku GPS z kieszeni.

Zasada: dźwięk nigdy nie jest jedynym sygnałem. Tryb cichy telefonu wygrywa (`playsInSilentMode: false` zostaje), muzyka w tle gra dalej (`mixWithOthers` zostaje).

**Testy:** nowe `SoundService.test.ts`, `RideCueService.test.ts` (każde zdarzenie daje dźwięk i wibrację, wyłącznik ucisza dźwięk i głos, wibracja zostaje) i `SettingsAlpine.test.tsx`; w testach `useRideLifecycle` brak sygnału sukcesu przy błędzie i sygnał końca tylko raz; GPS: cisza przy pierwszym złapaniu i w pauzie. Do zmiany: `RideAlpine.test.tsx`, `AlpineRideActions.test.tsx`, `RideActionBar.test.tsx`. Na telefonie: kieszeń, ulica, zgaszony ekran, słuchawki, muzyka w tle, tryb cichy, TalkBack.

Poza zakresem: powiadomienia push używają dźwięku systemowego.

## Odtworzenie i kontrole

- `python skrypty/dzwieki.py` tworzy WAV, `pomiary.json` i `odsluch.html` (Python 3, numpy, bez próbek i sieci); trwa około 1,5 min. `--sprawdz` porównuje wynik z plikami w repo. Progi długości, szczytu, głośności i brzegów są w skrypcie, a ich złamanie kończy go kodem 1.
- `python skrypty/sprawdz.py <axe.min.js>` klika każdy przycisk w Chromium i mierzy sygnał na wyjściu: 32 przyciski grają, jeden celowo tylko wibruje, zero żądań sieciowych. Sprawdza też 320, 360 i 412 px oraz axe WCAG 2.1 A/AA.
- Prawa: wszystko powstało z kodu w tym katalogu, bez cudzych nagrań.
