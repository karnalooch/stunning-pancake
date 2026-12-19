# WEJSCIE-01 · ikona i ekrany od pulpitu do wejścia do aplikacji

19 grudnia 2026 · design/wejscie-01 → design/423-first-run · #423

Status: **propozycja, czeka na decyzję Adama.** Bez zmian kodu aplikacji, MASTER STATE i zatwierdzonych decyzji.

- **Plansza dla Adama:** [WEJSCIE-01_plansza.html](WEJSCIE-01_plansza.html) (jeden plik, działa bez internetu) i [PNG](WEJSCIE-01_plansza.png).
- Wszystkie stany „po”: [360 px](przeglad-360.png), [412 px](przeglad-412.png), [360 px z tekstem 200%](przeglad-360-tekst200.png).
- Ikona: `ikony/ikona-{a,b,c}.png` (1024 px) oraz warstwy `-przod` i `-tlo` (432 px, czyli 108 dp).

## Ekrany według `origin/main` (`28c3c223`)

| # | Co widać | Źródło w `mobile/` | Następca |
|---|---|---|---|
| 0 | Ikona | `app.config.js` (`icon`, `adaptiveIcon`) | wariant A, B albo C |
| 1 | Ekran startowy systemu | `app.config.js` (`splash`) | samo logo na kości słoniowej |
| 2 | „4VELO · CYKLO-QUEST” | `SplashScreen.tsx`, tryb `boot`: czcionki i sprawdzenie sesji (`AppRoot.tsx`) | znika; to samo logo i „Ładowanie…” |
| 3 | „POBIERANIE AKTUALIZACJI…”, „DEPLOY IN PROGRESS” | `SplashScreen.tsx`, tryb `deploy` | to samo logo i „Pobieranie aktualizacji…” |
| 4 | Powitanie | `AuthScreen.tsx`, `welcome` | nowy wygląd |
| 5 | Logowanie | `AuthScreen.tsx`, `login`, `EdgeStateBanner.tsx` | nowy wygląd |
| 6 | Rejestracja | `AuthScreen.tsx`, `register` | nowy wygląd |
| 7 | Systemowe pytanie o powiadomienia | `useAuthSession.ts` → `PushNotificationService.ts`, zaraz po zalogowaniu | okno telefonu bez zmian |
| 8–10 | Wprowadzenie: Miasto, Ekipa, Gotowe | `OnboardingScreen.tsx` | nowy wygląd |
| 11 | Systemowe pytania o lokalizację (w użyciu, potem w tle) i komunikat po odmowie | `OnboardingScreen.tsx`, `requestPermissionsAndFinish` | okna telefonu bez zmian; komunikat w naszym stylu |
| 12 | „CRITICAL ERROR” (w dowolnej chwili) | `ErrorBoundary.tsx` | komunikat po polsku |

Dalej są Dzisiaj i Start: ich nowy wygląd należy do #424. Logowanie Google i Facebook otwiera zewnętrzną stronę, poza planszą.

## Co zmieniono w treści

- Przyciski zwykłą pisownią zamiast wersalików, jak w zatwierdzonym prototypie.
- Z powitania zniknęło hasło „Jedź. Rywalizuj. Bądź częścią.” (zostaje w logowaniu i rejestracji), a z wprowadzenia drobne nadtytuły.
- Nowe teksty: „Sprawdź e-mail lub nazwę zawodnika i hasło.” (dziś widać treść z serwera), „Brak połączenia z serwerem” jako tytuł, „Pobieranie aktualizacji…”, „Coś poszło nie tak” i „Zamknij aplikację i otwórz ją ponownie.”.
- Podpowiedzi powtarzające etykietę pola usunięto. Niezgodność haseł pokazana przy polu zamiast w komunikacie u góry.

## Grafiki

- Obraz kolarza to `hero.png` z zatwierdzonego prototypu (DS-04: „zostaje”). Ma fakturę pikseli, ale to nie jest stary kolarz z ikony. Repo nie zawiera osobnego zapisu o jego licencji.
- Narysowane od nowa: trzy ikony na pulpit oraz `ui-alert` i `ui-offline` (styl B, obrys 1,5 px, 24/48/72 px). Reszta ikon z DS-04.
- Ramka wybranego miasta i ekipy to nowe złożenie istniejących tokenów. Zestaw nie ma wzorca „wybrany kafel”.

## Domysły i rzeczy niesprawdzone

- **Domysł:** przyciemniony ekran startowy (zrzut 1b) to przejście lub okno systemu. W kodzie aplikacji nie ma takiej nakładki.
- **Odtworzone z kodu, nie z telefonu:** wszystkie „przed” poza ikoną, ładowaniem i powitaniem. Czcionka zastępcza (Arial zamiast Roboto).
- **Orientacyjne:** okna systemowe, ustawienia lokalizacji, klawiatura, paski telefonu. HyperOS może wyglądać inaczej.
- **Niesprawdzone:** telefon, TalkBack, tryb nocny, orientacja pozioma, zachowanie klawiatury w aplikacji, przejście ze startu systemu do „Ładowanie…”.

## Kontrole

`python skrypty/zrzuty.py <axe.min.js>` sprawdza 63 stany: poziome przewijanie, ucięte i nachodzące elementy, dotyk co najmniej 48 px, wczytanie obrazów, a przy 360 px także axe WCAG 2.1 A/AA. Dotyczy to ekranów „po”. Wynik: [kontrola.json](kontrola.json). `python skrypty/plansza.py` składa planszę i potwierdza brak żądań sieciowych. `python skrypty/ikony.py` pilnuje strefy bezpiecznej 66 dp.
