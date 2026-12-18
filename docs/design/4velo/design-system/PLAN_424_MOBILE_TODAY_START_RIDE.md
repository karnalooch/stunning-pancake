# PLAN #424 · ALPINE IVORY w aplikacji mobilnej · Dzisiaj → Start → RIDE · PRZYGOTOWANE, NIEROZPOCZĘTE

> Status: **PRZYGOTOWANE, NIEROZPOCZĘTE.** Sam plan, bez zmian kodu aplikacji, bez PR, merge, EAS i wdrożeń. Start każdego PR z sekcji 4 wymaga osobnego zlecenia.
> Data: 2026-12-18 · Issue: [#424](https://github.com/karnalooch/stunning-pancake/issues/424) (milestone v0.4.0 — Android Pilot RC) · rodzic: #423.
> Podstawa kodu: `origin/main` = `6d736045` (po `git fetch`; gałąź projektowa `design/423-first-run` jest 27 commitów za `main`, więc **kod `mobile/` czytano wyłącznie z `main`**). Podstawa projektu: `design/423-first-run` `162294aa`, [MASTER STATE DS-06/07](4VELO_MASTER_STATE_2026-12-18_DS-06-07_CLOSED.md) (ostatni zamknięty; DS-08 w toku), karty [DS-05](DS-05_KARTA.md), [DS-06/07](DS-06-07_KARTA.md), [DS-08](DS-08_KARTA.md), [DS-09/10](DS-09-10_KARTA.md), zatwierdzone prototypy `docs/design/prototypes/e5-10` (`activity-flow/today.js`, `activity-flow/ride.js`, `shared/tokens.css`, `shared/icons.js`).
> Metoda: odczyt kodu i dokumentów. **Żadnego testu, buildu ani uruchomienia aplikacji nie wykonano** (NOT RUN). Numery linii dotyczą `6d736045`; przy zmianie `main` trzeba je odświeżyć.

## 0. Granice z Issue #424 (obowiązują każdy PR)

- Tylko `mobile/`. Bez zmian: auth, telemetrii, kontraktów danych, zapisu jazdy, CI, workflowów, `scripts/`, `docs/`, `packages/`.
- Bez fałszywych pomiarów (żadnych „31,4 km/h”, „146 ud./min”, „Przetworzono”, jeśli aplikacja nie ma takiego źródła).
- Bez ruchu dekoracyjnego w RIDE. Bez zależności od draftu [#419](https://github.com/karnalooch/stunning-pancake/pull/419) (Roadbook/theme packs, nadal Draft, otwarty).
- Istniejące identyfikatory tras zostają: `Today`, `Discover`, `StartRide`, `Club`, `You`, `Tracking`, `RideSummary` (`mobile/src/navigation/types.ts:3-26`, `routeContract.ts:7-23`). Testy `productUxV2Shell.test.ts` pilnują ich tekstowo.
- Stare elementy (ekrany, `RideActionBar`, `ProductTabBar`, mapa HUD) **nie są usuwane**, dopóki nowe nie przejdą testów i próby na telefonie. Nowy wygląd wchodzi za przełącznikiem (sekcja 4, PR-05), domyślnie wyłączonym.
- Brak nowych zależności i zmian `package.json`, `app.config.js`, `eas.json`, `mobile/android/**`, `mobile/ios/**`: te ścieżki uruchamiają klasyfikator natywny CI (`.github/workflows/ci.yml:93-95`) i wykluczają `Auto-merge: eligible`.
- Auto-merge: wszystkie PR z tego planu `Auto-merge: manual` (ścieżka zapisu jazdy, nowe zasoby, testy kontraktowe). Merge wyłącznie na polecenie.

## 1. Ekrany i stany: prototyp → aplikacja

Legenda: **UŻYĆ** (jest, bez zmian logiki), **ZMIENIĆ** (jest, zmiana tylko prezentacji), **STWORZYĆ** (brak). Wszystkie ścieżki `mobile/src/…`.

### 1.1 Dzisiaj

| Stan w prototypie (`today.js`) | Obecny plik / trasa / komponent | Co |
|---|---|---|
| Dzisiaj, nowa osoba: logo, „Gotowy na jazdę?”, hasło, CTA „Rozpocznij jazdę”, „Twoja aktywność” = „Jeszcze bez przejazdów”, 4 filary, belka | `screens/RideDashboardScreen.tsx`, trasa `MainTabs/Today` (`ROUTE_PATHS.today = 'ride'`), karta `home-first-use-empty` (`:554`) | **ZMIENIĆ** układ i tokeny; **UŻYĆ** `useRiderStats`, `usePlatformNotices`; **STWORZYĆ** nowy widok obok starego (flaga) |
| Dzisiaj, osoba wracająca: wpis „Jazda testowa” + status | ta sama sekcja „Ostatni przejazd” (`:549-581`) z `latestRide` | **ZMIENIĆ**: pokazać dystans, czas, datę z `ActivityItem` (`services/api.ts:17-26`); status przetwarzania **brak źródła** (sekcja 2) |
| Jazda trwa (w prototypie Dzisiaj nie ma osobnego stanu; `ride` przechodzi do licznika) | gałąź `isRecording` w `RideDashboardScreen.tsx:425-478`, przycisk `home-go-to-ride` → `Tracking` | **UŻYĆ bez zmiany logiki**: to jedyna droga powrotu do jazdy po restarcie procesu (patrz R-12) |
| Ładowanie / błąd / offline (DS-06, [DS-06-07_KARTA](DS-06-07_KARTA.md)) | `SkeletonBlock`, `home-stats-error`, `home-stats-offline` (`:403-410`, `:489-504`, `:510-512`) | **ZMIENIĆ** wygląd wg DS-06 (jednolite stany); **UŻYĆ** logiki |
| Cztery filary (COMPETE, COOPERATE, EXPLORE, PROGRESS) | **brak odpowiednika.** `Club` = miasto/ranking/segmenty, `Discover` = mapa, `You` = profil/trendy; COOPERATE nie istnieje | **NIE przenosić** (Issue: nie przemianowywać niepowiązanego ekranu). Propozycja pustego stanu: sekcji nie ma (decyzja P3) |
| Wykres „Obciążenie tygodnia” | `RideDashboardScreen.tsx:507-548`; w prototypie go **nie ma** | decyzja P3 |
| Belka 6 pozycji + osobna „Mapa” | `navigation/ProductTabBar.tsx` (5 zakładek) | rozbieżność R-N1…R-N3 poniżej |
| Chip „Próbka” | — | **NIE przenosić** (znacznik prototypu) |

### 1.2 Start (przygotowanie jazdy)

| Stan w prototypie (`ride.js`, widok `ride`) | Obecny plik / trasa | Co |
|---|---|---|
| Przygotowanie: „Rodzaj jazdy” (Na zewnątrz / Indoor), tekst o pomiarach, „Rozpocznij zapis”, „Wróć do Dzisiaj” | `screens/StartRideScreen.tsx`, trasa `MainTabs/StartRide` (`ROUTE_PATHS.startRide = 'ride/start'`); wybór sportu `SportChip` × `ACTIVITY_SPORT_OPTIONS` (`types/activitySport.ts:4-8`: Rower, Bieg, Nordic walking) | **ZMIENIĆ** prezentację; **UŻYĆ** `onStartRide(sport)`, `isStarting` (`:83-102`); **Indoor nie istnieje** w aplikacji (decyzja P4) |
| Start niepotwierdzony („Nie udało się potwierdzić rozpoczęcia. Nie uruchamiamy drugiej sesji.”, „Sprawdź stan”) | `startRideError` → `EdgeStateBanner` (`:125-131`); realny odpowiednik: oczekująca sesja z `sessionDurability.ts:23-34,44,59-62` (ponowienie tej samej intencji, inna jazda blokowana) | **ZMIENIĆ** wygląd banera; „Sprawdź stan” **brak źródła**: nie dodawać przycisku bez akcji |
| Start w toku (blokada przycisku) | `isStarting`, `PrimaryButton disabled` (`:160-165`) | **UŻYĆ** (zabezpieczenie przed drugą sesją, R-05) |
| — (poza prototypem) | `GpsRecoveryBanner`, link „Kreator GPS” → `GpsDiagnostics`, `DevEnvironmentBanner`, `go-live` gdy `isRecording` (`:114-147,169-174`) | **UŻYĆ i zachować** (bezpieczeństwo ścieżki zapisu); dopisać do nowego układu |
| Zakładka środkowa „Start” (pomarańczowy przycisk w belce) | `ProductTabBar.tsx:57-62,93-104` | rozbieżność R-N2 |

### 1.3 RIDE (licznik, pauza, koniec, podsumowanie)

| Stan w prototypie | Obecny plik / trasa | Co |
|---|---|---|
| Licznik aktywny (dzień): „Jazda”, chip „Zapis trwa”, prędkość, Dystans / Czas jazdy / Śr. prędkość / Tętno, przyciski „Pauza” + „Zakończ” | `screens/ActiveRideHUDScreen.tsx` (trasa ukryta `MainTabs/Tracking`, `NavigationShell.tsx:213-233`); `components/ride/DataFieldGrid.tsx`, `DataFieldCell.tsx`, `ride/dataFields.ts`, `RideStatusBar.tsx`, `RideActionBar.tsx` | **STWORZYĆ** nowy widok licznika (nowe pliki); **UŻYĆ** props i hooków bez zmian (`useRideLifecycle`) |
| Licznik w nocy (`tryb=noc`) | motyw `grandPrixNight` (`theme/grandPrixNight.ts`, `ThemeProvider.tsx:31`); HUD dziś zawsze ciemnozielony (`hudBackground`, `grandPrix.ts`) | **STWORZYĆ** tokeny nocne ALPINE; reguła wyboru: P7 |
| Pauza („Pomiar podczas postoju”, prędkość 0,0, chip „Pauza”, „Wznów”) | `RidePausedScreen.tsx` (nakładka z `ridePausedScrim`) + `RideActionBar isPaused` | **ZMIENIĆ** wygląd; tekst „Pomiar podczas postoju” **fałszywy** w aplikacji (R-09) |
| Brak GPS („Brak sygnału GPS”, „Ostatni odczyt”) | `RideStatusBar` (`GPS OK` / `SZUKAM GPS`), `GpsRecoveryBanner`; `gpsLocked = liveCoord != null && !gpsRecoveryVisible` (`ActiveRideHUDScreen.tsx:77`) | **ZMIENIĆ** wygląd; „Ostatni odczyt” **brak źródła**; „Brak sygnału GPS” wolno pokazać tylko jako „Szukam GPS” (R-08) |
| Indoor (prędkość i dystans „—”) | brak trybu indoor | **NIE implementować** (P4) |
| Zakończenie: dotknięcie „Zakończ” → „Potwierdź zakończenie” / „Wróć do jazdy” | `RideActionBar.tsx`: **przytrzymanie 900 ms** bez okna potwierdzenia (`:20,91-102,158-180`); w pauzie dodatkowo przycisk stop w `RidePausedScreen` | rozbieżność R-N5, decyzja P5 |
| Podsumowanie: „Podsumowanie jazdy”, karta stanu (lokalnie / przyjęto / przetworzono), „Sprawdź status”, „Zobacz w historii” | `screens/RideSummaryScreen.tsx`, trasa modalna `RideSummary` (`NavigationShell.tsx:441-468`); stany `durable-success`, `pending-finalization`, `recovery-required` (`features/ride/model/RideFinishState.ts:7-21`) | **ZMIENIĆ** prezentację; mapowanie 3→3 stanów w sekcji 2; „Sprawdź status” i „Zobacz w historii” **brak** w tej ścieżce (powrót = `POWRÓT` do Dzisiaj, `NavigationShell.tsx:451-454`) |

### 1.4 Rozbieżności nawigacji (wprost)

| ID | Prototyp (PRODUCT-07D, [NAV.csv](../Kontrola_E5/NAV.csv)) | Aplikacja (`main`) | Skutek dla wycinka |
|---|---|---|---|
| R-N1 | 6 miejsc: Dzisiaj, Aktywności, Filary, Organizacje, Konto + osobna „Mapa” | 5 zakładek: Dzisiaj, Odkrywaj, Start, Klub, Ty (`ProductTabBar.tsx:12-18`; `strings.pl.ts:12-18`) | **Nie zmieniamy liczby ani celów zakładek.** Nowy wygląd tych samych pięciu. Zatwierdzone miejsca bez odpowiednika (Filary, Aktywności jako zakładka) zostają na później (P1) |
| R-N2 | Brak zakładki „Start”; start z przycisku na Dzisiaj | Zakładka „Start” pośrodku, wyróżniona | Zostaje; wygląd w ALPINE (ui-play), bez zmiany trasy |
| R-N3 | „Mapa” = osobny przycisk poza szyną | „Odkrywaj” = mapa (`ExploreMapScreen`) jako zakładka | Zostaje; ikona `nav-map` dla „Odkrywaj” (P1) |
| R-N4 | RIDE bez belki zakładek | `Tracking` pokazuje `ProductTabBar` jak inne zakładki (`ProductTabBar.tsx:35-52`) | W nowej prezentacji RIDE bez belki (PR-10); stara bez zmian |
| R-N5 | Zakończenie: dotknięcie + potwierdzenie | Przytrzymanie 900 ms | Zostaje przytrzymanie (P5) |
| R-N6 | Po podsumowaniu: historia | Po podsumowaniu: Dzisiaj (`NavigationShell.tsx:451-454`); historia = `TrainingLog` z zakładki Ty | Zostaje |
| R-N7 | Szczegóły aktywności / historia w próbce | `ActivityDetail`, `TrainingLog` (stos, bez zmian) | Poza wycinkiem |
| R-N8 | Dokumenty projektu mówią, że PR #426 jest Draft | **#426 jest MERGED**; zakładki mają już ikony PNG (`assets/ui/tabs/*`, kolory wypalone pod ciemnoszarą belkę) | Poprawka dokumentów DS poza zakresem tego planu; ikony zakładek ALPINE to nowy zestaw (sekcja 3) |

## 2. Skąd każda wartość na ekranie

„Pusty stan” = proponowana treść, gdy źródła brak lub dane jeszcze nie przyszły. Wartości z prototypu (np. `31,4`, `19,6`, `00:42:18`, `146`) są **danymi przykładowymi i nie wolno ich przenosić**.

| Ekran / element | Źródło w aplikacji | Brak prawdziwego źródła? | Pusty stan / zasada |
|---|---|---|---|
| Dzisiaj: logo, nazwa | `APP_BRAND_NAME` (`theme/brand.ts:2`); logo PNG z prototypu (`prototypes/e5-10/assets/logo.png`) do skopiowania | nie | tekst „4VELO”, gdy PNG się nie wczyta |
| Dzisiaj: „Gotowy na jazdę?”, hasło | tekst statyczny, nowe klucze i18n PL+EN (`catalogParity.test.ts`) | nie | — |
| Dzisiaj: imię/miejsce | `formatRiderDisplayName(user.username)`, `tenant_name` (`RideDashboardScreen.tsx:318-319`) | nie | „RIDER”, „4VELO” (obecne zachowanie) |
| Dzisiaj: „Twoja aktywność” (ostatnia jazda) | `useRiderStats().latest` ← `ActivityService.getHistory()` z `withRetry` i cache offline (`hooks/useRiderStats.ts:15-30`); dystans `latest.distance / 1000` (`:351`), czas `formatDurationSeconds(duration)` (`:357`) | nie | „Jeszcze bez przejazdów / Tu zobaczysz swoje zapisane jazdy” (`dashboard.noRides`, `firstRideHint`) |
| Dzisiaj: status wpisu („Przyjęto · trwa przetwarzanie”, „Przetworzono”) | `ActivityItem` ma tylko `is_verified`, `verification_score`, `rejection_reason` (`api.ts:17-26`); **brak** pola „przyjęto/przetworzono” | **tak** | nie pokazywać statusu przetwarzania; dla pozycji z cache (offline) podpis „dane z pamięci” (`errors.offlineCache`) |
| Dzisiaj: jazda trwa — prędkość, dystans | `liveSpeed * 3.6`, `liveDistanceKm` z `useRideLifecycle` (`NavigationShell.tsx:159-160`) | nie | przed pierwszym odczytem `0,0` jak dziś |
| Dzisiaj: cztery filary | brak ekranów i danych (R-N1) | **tak** | sekcja nie jest renderowana (P3) |
| Dzisiaj: tydzień | `weeklyBars`, `weeklyDistanceKm` z historii | nie, ale nie ma go w prototypie | P3 |
| Start: lista rodzajów jazdy | `ACTIVITY_SPORT_OPTIONS` (Rower/Bieg/Nordic walking) | „Indoor” — **tak** | nie pokazywać Indoor (P4) |
| Start: „Dostępne pomiary: GPS, czas i tętno” | uprawnienia lokalizacji są żądane dopiero przy starcie (`GpsSyncManager.ts:679-690`); tętno: brak czujnika (`ActiveRideHUDScreen.tsx:109` `heartRateBpm: null`) | **tak** (dostępność pomiarów nieznana przed startem; tętno nie istnieje) | tekst stały: „Pomiar GPS włączy się po starcie. Telefon zapyta o zgodę na lokalizację.” Bez obietnicy tętna |
| Start: błąd rozpoczęcia | `startRideError` = `Error.message` z `useRideLifecycle.ts:186-188` (bywa surowy angielski, np. „Pending session recovery required…”, „Foreground location permission not granted”, `GpsSyncManager.ts:682,688`) | częściowo | pokazać komunikat Polski z `errors.startRide`, surowy tekst tylko jako szczegół (zmiana wyłącznie prezentacji; bez zmiany `useRideLifecycle`) |
| RIDE: prędkość | `liveSpeed` (m/s) → `× 3.6` (`ActiveRideHUDScreen.tsx:74`), z callbacku statystyk (`useRideLifecycle.ts:68`); w pauzie `0` (`:211`) | nie | przed pierwszym odczytem „—” zamiast `0,0`, jeśli `liveCoord == null` (do potwierdzenia na telefonie) |
| RIDE: dystans | `liveDistanceKm = distanceM/1000` (`:69`) | nie | „—” gdy brak odczytu |
| RIDE: czas jazdy | `rideWallClockS` z `rideElapsedSeconds` (czas od startu pomniejszony o pauzy; `gpsSyncStorage.ts:388-402`, `useRideLifecycle.ts:71`) | nie | `00:00:00` |
| RIDE: śr. prędkość | liczona w HUD: `dystans / czas × 3600`, `null` gdy czas = 0 (`ActiveRideHUDScreen.tsx:102-103`) | nie (to średnia po całym czasie, nie „w ruchu”) | „—”; podpis „Śr. prędkość” bez „w ruchu” |
| RIDE: tętno | `heartRateBpm: null` zawsze (`:289`) | **tak** | „—” + „Brak pomiaru” (prawda; nigdy liczba) |
| RIDE: przewyższenie | `liveElevationGainM` (`useRideLifecycle.ts:70`) | nie; nie ma go w prototypie | opcjonalnie, decyzja przy PR-10 |
| RIDE: chip „Zapis trwa” / „Pauza” | `isRecording`, `ridePaused` | nie | „Zapis trwa” tylko gdy `isRecording && !ridePaused` |
| RIDE: „Brak sygnału GPS” | `gpsLocked` (`:257`) miesza brak odczytu z flagą odzyskiwania `gpsRecoveryVisible` | **tak** (nie ma „utraty sygnału”) | tekst „Szukam GPS” (`ride.status.gpsSearching`); osobny stan „oczekują punkty do wysłania” z `GpsRecoveryBanner` |
| RIDE: „Ostatni odczyt” | brak znacznika czasu ostatniego fixa w stanie UI | **tak** | nie pokazywać |
| RIDE: „Pomiar podczas postoju” (pauza) | `pauseTracking` zatrzymuje aktualizacje lokalizacji (`GpsSyncManager.ts:806`) | **tak, fałsz** | „Pauza. Pomiar wstrzymany.” |
| RIDE: bateria, zegar | `useBatteryPct`, `RideStatusBar` | nie; nie ma w prototypie | zostają w nowej kompozycji jako małe, prawdziwe (P6) |
| Podsumowanie: dystans, czas, przewyższenie | `RideSummaryPayload` z `handleStopRide` (`useRideLifecycle.ts:253-257`) | nie | — |
| Podsumowanie: stan zapisu | `RideFinishState.kind` (`RideFinishState.ts:23-47`): `durable-success` = zapis potwierdzony przez finalizację; `pending-finalization` = trasa lokalnie, punkty/finalizacja czekają; `recovery-required` = błąd przy zakończeniu | „Przyjęto” i „Przetworzono” — **tak** | trzy stany po prawdziwych nazwach; żadnego „Przetworzono”; wesołe elementy tylko przy `durable-success` (zasada już w `RideSummaryScreen.tsx`) |
| Podsumowanie, gdy dystans = 0 | `summary = null` → brak podsumowania, powrót na Dzisiaj (`useRideLifecycle.ts:257,306-310`, `RideFinishState.ts:28`) | prototyp zawsze pokazuje podsumowanie | **bez zmiany w tym wycinku** (zmiana = logika zakończenia, R-04) |

## 3. Tokeny, fonty, ikony PNG, tryb nocny

### 3.1 Co już jest w `mobile/`

- Kolory: paleta „Grand Prix” (`theme/grandPrix.ts`, `grandPrixNight.ts`), role semantyczne `getSemanticColors` (`theme/semantic.ts`), unistyles z dwoma motywami `grandPrix` / `grandPrixNight` zapisywanymi w MMKV (`ThemeProvider.tsx:31-122`). To **nie jest** ALPINE IVORY: tło `#FBF3E2`, przycisk główny pomarańczowy `#DD6B33`, belka `gpDeepSea`; HUD zielono-czarny `#0d1b0f`.
- Typografia: `PRODUCT_TYPOGRAPHY` (`theme/typography.ts`), rozmiary stałe, bez rodziny czcionki (czcionka systemowa). Czcionki w aplikacji: PressStart2P, Silkscreen, VT323 (`app/AppRoot.tsx:3-5,85-89`), wyłącznie legacy.
- Odstępy: `LAYOUT` (`theme/layout.ts`: gutter 16, `tabBarBottomInset` 80).
- Ikony: PNG zakładek (`assets/ui/tabs/tab-*.png`, 1x/2x/3x, z #426) wypalone pod ciemną belkę (`ProductTabIcon.tsx:12-14`); symbole akcji RIDE rysowane z `View` (`RideActionBar.tsx:24-56`); `ChromeIcon` = znaki Unicode. **Brak SVG w `mobile/`** (grep: zero plików `.svg`, zero `react-native-svg`).
- Strażnicy: `scripts/audit-screen-tokens.ts` zabrania surowych hex/rgb w `mobile/src/screens` i `components/product` (kolory tylko przez `theme/`), a w `product/` także `PixelText`, `FONTS.display`; testy źródłowe `activeRideFrozenUiContract`, `rideDashboardVisualContract`, `productUxV2Shell`, `productTabIcons`.

### 3.2 Czego brakuje

| Potrzeba | Stan | Plan |
|---|---|---|
| Tokeny ALPINE IVORY (dzień, noc RIDE) w TypeScript | brak; źródło prawdy to `prototypes/e5-10/shared/tokens.css` (428 linii, trzy poziomy BASE/SEMANTIC/COMPONENT) | PR-01: podzbiór potrzebny Dzisiaj/Start/RIDE (tło, karta, ink, linia, przycisk A, przycisk wtórny, pola, chip, stan wyłączony, fokus, RIDE: prędkość, metryki, noc: `--av-night-*`, `--av-chip-night-*`). Gradienty (`--av-btn-a-face` itd.) jako listy kolorów + `locations` (bez nowej zależności: `LinearGradient` wymagałby `expo-linear-gradient`, czego nie ma w `package.json`; do ustalenia w PR-04, wariant płaski jako rezerwa) |
| Kontrast jako test | opisane w DS02/DS04, nie w `mobile/` | PR-01: test Jest liczący WCAG z wartości tokenów (tekst ≥ 4,5:1, elementy ≥ 3:1) |
| Czcionka Instrument Sans | brak w `mobile/`; w prototypie `assets/Regular.ttf` i `assets/InstrumentSans.ttf` (OFL, 68 KB każdy; **do sprawdzenia, czy to statyczne pliki zwykły/bold**: Android w RN nie obsługuje osi czcionki zmiennej) | PR-02: skopiować do `mobile/assets/fonts/` z `OFL.txt`, załadować przez `useFonts` (`expo-font` jest w zależnościach) jako dwie rodziny (regular, bold). Bez nowej zależności npm i bez `app.config.js` (ładowanie w czasie działania). **Ryzyko rozruchu: R-10** |
| Ikony ALPINE (PNG) | brak; źródło: `DS04-PNG/icons/variant-b/{day,night}` i `prototypes/e5-10/assets/icons/{day,night}` (nav-today, nav-activity, nav-pillars, nav-teams, nav-account, nav-map, ui-play, ui-explore, ui-progress, ui-check, ui-arrow-*; 24 px, @2x, @3x). Wariant B zatwierdzony ([DS-04_DECYZJE](DS-04_DECYZJE.md), [DS04-PNG/README](DS04-PNG/README.md)) | PR-03: kopia do `mobile/assets/ui/alpine/{day,night}/` (nie do `mobile/assets/generated`, bo ten katalog jest liczony przez `scripts/validate_mobile_asset_governance.py:19-33`), loader ze statycznym `require`, test istnienia plików i brak `.svg`. Mapowanie na 5 zakładek: Dzisiaj→`nav-today`, Odkrywaj→`nav-map`, Start→`ui-play`, Klub→`nav-teams`, Ty→`nav-account` (P1) |
| Tryb nocny | motyw `grandPrixNight` istnieje, ale nie jest ALPINE; HUD ignoruje tryb | PR-01 tokeny nocne RIDE; wybór trybu w nowym RIDE wg istniejącego `useThemeMode` (P7). Bez automatu systemowego i bez trybu nocnego poza RIDE (zgodnie z DS09-P02 = A) |
| Logo PNG, hero | `home_hero_day_v1.jpg` (obecne hero Dzisiaj) nie występuje w prototypie | logo z prototypu w PR-03; hero zostaje tylko w starej prezentacji |
| **Zakaz SVG w UI** | spełniony dziś | PR-03 dodaje test: w `mobile/assets` i `mobile/src` brak `.svg` oraz importu `react-native-svg` |

## 4. Podział na PR do `main` (małe, niezależnie odwracalne)

Konwencja: każdy PR dotyka tylko `mobile/`, ma jedno główne Issue (`Closes`/`Refs` do #424 lub osobne Issue na transzę wg AGENTS.md), `Auto-merge: manual`. Komendy testowe wg `mobile/package.json` (`test`, `typecheck`, `lint`); **żadnej nie uruchomiono** w tym zadaniu. Każdy PR kończy się zielonym `jest` na dotkniętych plikach, `pnpm typecheck` i `git diff --check`.

### Grupa A · bez wpływu na nagrywanie (wolno równolegle)

| PR | Zakres i pliki | Testy | Kryterium odbioru | Zależności |
|---|---|---|---|---|
| **PR-01** Tokeny | nowe: `src/theme/alpineIvory.ts` (dzień, noc RIDE, nazwy rodzin czcionek), `__tests__/theme/alpineIvory.test.ts`. Nie rejestruje motywu, nic nie importuje | wartości kluczowych tokenów = `tokens.css`; kontrast WCAG (tekst ≥ 4,5, elementy ≥ 3, para ink/tło, przycisk, chip, noc); brak hex w `screens/` (`audit-screen-tokens.ts` bez zmian) | plik niewykorzystany przez aplikację, testy zielone | brak |
| **PR-02** Czcionka | nowe: `assets/fonts/*.ttf`, `OFL.txt`; zmiana `src/app/AppRoot.tsx:85-89` (dopisanie dwóch rodzin do `useFonts`, ładowanie nie może blokować ekranu startowego przy błędzie — obsłużyć drugi element zwracany przez `useFonts`) | test źródłowy: pliki istnieją; test, że `AppRoot` nie blokuje przy błędzie czcionki (do zaprojektowania; dziś `AppRoot.tsx:121` nie sprawdza błędu) | aplikacja startuje tak samo; nowa rodzina dostępna, nigdzie jeszcze nie użyta | brak. **Dotyka rozruchu, nie nagrywania (R-10)** |
| **PR-03** Ikony i logo PNG | nowe: `assets/ui/alpine/**`, `src/presentation/alpine/icons.ts`, test | każdy plik 1x/2x/3x = 24/48/72 px; brak `.svg`/`react-native-svg`; `productTabIcons.test.ts` bez zmian | pliki i loader, nic nie podpięte | brak |
| **PR-04** Prymitywy | nowe: `src/presentation/alpine/{AlpineScreen,AlpineButton,AlpineTile,AlpineChip,AlpineText}.tsx` + testy renderu (`react-test-renderer` jak `RideActionBar.test.tsx`) | rola/etykieta dostępności, pole dotyku ≥ 48 dp, `allowFontScaling`, brak surowych hex poza `theme/` | komponenty niepodłączone | PR-01 (tokeny); PR-02 tylko dla nazw rodzin (stała w PR-01) |
| **PR-05** Przełącznik prezentacji | nowe: `src/presentation/usePresentation.ts` (MMKV, domyślnie `legacy`), wiersz „Nowy wygląd (test)” w `SettingsScreen.tsx` (embedded, trasa istnieje) | test: domyślnie `legacy`; zapis i odczyt; `legacy` renderuje ten sam wynik co dziś (testy `productUxV2Shell` bez zmian) | przełącznik działa, nic się nie zmienia dla użytkownika | brak |

### Grupa B · widoczne, ale poza ścieżką zapisu

| PR | Zakres i pliki | Testy | Kryterium odbioru | Zależności |
|---|---|---|---|---|
| **PR-06** Dzisiaj | nowe: `src/screens/alpine/TodayAlpine.tsx`; w `NavigationShell.tsx:146-168` wybór widoku po przełączniku z tymi samymi propsami. **Gałąź `isRecording` i `home-go-to-ride` zachowana** (R-12). Stany ładowanie/błąd/offline/pusty wg DS-06 | testy renderu: nowa osoba (pusty), wracająca (z `latest`), trwa jazda, błąd, offline, ładowanie; tekstowy test, że przy `isRecording` jest przycisk powrotu do jazdy; i18n PL/EN | wartości tylko z sekcji 2; brak filarów i „Próbka”; `legacy` bez zmian | PR-04, PR-05 |
| **PR-07** Pasek zakładek | nowe: `src/navigation/AlpineTabBar.tsx`; wybór w `NavigationShell.tsx:143` po przełączniku; `testID` i `accessibilityLabel` jak w `ProductTabBar.tsx:78-84` | test: te same 5 tras i `testID`; pole dotyku ≥ 48; `accessibilityState.selected`; ikony PNG, bez SVG | te same cele i etykiety, nowy wygląd | PR-03, PR-04, PR-05 |

### Grupa H · WYSOKIE RYZYKO: start → pauza → wznowienie → stop → zapis (weryfikacja Milorda)

Zasada: **żaden PR z tej grupy nie zmienia** `useRideLifecycle.ts`, `rideSessionService.ts`, `GpsSyncManager.ts`, `gpsFinalization.ts`, `sessionDurability.ts`, `RideFinishState.ts`, `RideController`. Tylko nowa prezentacja obok starej, wybierana przełącznikiem; stare pliki bez edycji (poza wskazanym punktem wyboru w `NavigationShell.tsx`). Każdy PR ma w opisie sekcję „Nie zmieniono logiki zapisu” z listą plików i `git diff --stat`. Merge dopiero po przeglądzie Milorda; sama zmiana zostaje za wyłączonym przełącznikiem, więc użytkownik jej nie widzi do PR-12.

| PR | Zakres i pliki | Testy | Kryterium odbioru | Zależności |
|---|---|---|---|---|
| **PR-08** Start | nowe: `src/screens/alpine/StartAlpine.tsx`; wybór w `NavigationShell.tsx:176-190`. Zachować: ochronę przed drugim startem (`isStarting`), `GpsRecoveryBanner`, „Kreator GPS”, `go-live`, `startRideError`, `testID`: `start-ride-primary`, `start-ride-go-live`, `start-ride-gps-diagnostics`, `start-ride-sport-*`. Bez „Indoor” (P4). Flow `ride-lifecycle.yaml` rozszerzyć o alternatywy tekstów (regex) | testy renderu: gotowy, trwa start (przycisk nieaktywny), błąd, jazda trwa; test, że `onStartRide` wywołany **raz** przy dwóch szybkich dotknięciach | start z nowego widoku wywołuje to samo `onStartRide(sport)`; stary widok bez zmian | PR-04, PR-05 |
| **PR-09** Przyciski jazdy | nowe: `src/components/ride/alpine/AlpineRideActions.tsx` (Pauza, Wznów, Zakończ; **przytrzymanie 900 ms przeniesione 1:1**, te same `testID`: `ride-pause-button`, `ride-resume-button`, `ride-stop-button`, `ride-paused-*`), niepodłączone | kopia przypadków z `RideActionBar.test.tsx` (czas przytrzymania, anulowanie przy puszczeniu, brak podwójnego stop) uruchomiona dla nowego komponentu | zachowanie identyczne jak `RideActionBar`, wygląd ALPINE; stary komponent nietknięty | PR-04 |
| **PR-10** RIDE | nowe: `src/screens/alpine/RideAlpine.tsx` (licznik, chip, stany GPS, pauza, noc wg P7), `ActiveRideHUDScreen` nietknięty; wybór w `NavigationShell.tsx:213-233`; ukrycie belki dla `Tracking` tylko w nowej prezentacji (R-N4). **Przenieść bez zmian**: efekty głosowe pauzy i odzyskiwania (`ActiveRideHUDScreen.tsx:80-99`), baner odzyskiwania GPS, bateria, wartości z sekcji 2 (tętno zawsze „—”, brak „Ostatni odczyt”, pauza „Pomiar wstrzymany”) | testy renderu: aktywny, pauza, oczekiwanie na GPS, odzyskiwanie, noc, 200 % tekstu (snapshot struktury, nie pikseli); test, że przy przełączniku `legacy` renderuje się `ActiveRideHUDScreen` (nie oba naraz, żeby nie dublować komunikatów głosowych, R-07) | wartości identyczne ze starym HUD dla tych samych props; brak mapy w nowym RIDE tylko, jeśli P6 = rekomendacja | PR-04, PR-05, PR-09 |
| **PR-11** Podsumowanie | nowe: `src/screens/alpine/RideSummaryAlpine.tsx`; wybór w `NavigationShell.tsx:441-468`, ten sam kontrakt `RideFinishState`, ten sam modal, to samo `setRideFinishState(null)` przy powrocie, ten sam `onShare` | testy trzech stanów (`durable-success`, `pending-finalization`, `recovery-required`) + brak świętowania poza `durable-success`; i18n | tekst „zapisane/wysłane” tylko dla `durable-success` | PR-04, PR-05 |
| **PR-12** Włączenie domyślne | zmiana domyślnej wartości w `usePresentation.ts` (jedna linia) po sesji DEV z sekcji 5 | test domyślnej wartości, wszystkie poprzednie testy | **tylko po zielonym protokole urządzeniowym Milorda i odbiorze Adama**; cofnięcie = jedna linia | PR-06…PR-11 + DEV |
| **PR-13** (opcjonalnie, osobna transza po DS-09) Usunięcie starych elementów | dopiero gdy nowe działają w terenie; osobne Issue | pełny zestaw | stary kod bez wywołań | PR-12 + zamknięcie DS-09 |

### Równolegle i w kolejności

- Równolegle od razu: **PR-01, PR-02, PR-03, PR-05** (rozłączne pliki; wspólny jest tylko `NavigationShell.tsx` w PR-05/06/07/08/10/11, dlatego te PR wchodzą po kolei, a nie równolegle z sobą).
- Po PR-01: **PR-04**. Po PR-04+PR-05: **PR-06, PR-08, PR-09, PR-11** (różne pliki ekranów; punkt wyboru w `NavigationShell.tsx` rebase’ować kolejno). **PR-07** po PR-03. **PR-10** po PR-09.
- Kolejność proponowana: 01, 05, 02, 03 → 04 → 06, 07 → (Milord) 08, 09 → 10, 11 → DEV → 12 → 13.

## 5. Testy: co jest, co nie jest dowodem

| Warstwa | Narzędzie | Komenda (z `mobile/package.json`) | Co daje | Stan dziś |
|---|---|---|---|---|
| Jednostkowe / kontraktowe | Jest (`jest-expo`, `react-test-renderer`) | `pnpm --dir mobile test -- <ścieżki>` | logika, struktura, kontrast z tokenów, parytet i18n | **NOT RUN** (w tym zadaniu nic nie uruchamiano) |
| Typy | TypeScript | `pnpm --dir mobile typecheck` | błędy typów | **NOT RUN** |
| Lint | `expo lint` | `pnpm --dir mobile lint` | styl | **NOT RUN** |
| Strażniki wizualne repo | `scripts/audit-screen-tokens.ts`, `validate_mobile_visual_authority.py`, `validate_mobile_asset_governance.py` | wg `ci.yml` (blok „visual” `ci.yml:110-135`) | brak surowych kolorów w ekranach; polityka zasobów (liczy tylko `mobile/assets/generated`) | **NOT RUN**; `validate_mobile_visual_authority.py` z odczytu sprawdza plik polityki i styl mapy, nie kod `mobile/src` (do potwierdzenia uruchomieniem) |
| Stare testy kontraktowe | `productUxV2Shell`, `rideDashboardVisualContract`, `activeRideFrozenUiContract`, `rideSummaryFrozenUiContract`, `productTabIcons`, `RideActionBar`, `RideStatusBar`, `rideFinishTruth*`, `rideVerticalSliceContract` | j.w. | pilnują starej prezentacji | muszą zostać zielone **bez edycji** (dowód, że `legacy` się nie zmienił); edycja wolna dopiero w PR-13 |
| E2E emulator | Maestro `mobile/.maestro/flows/ride-lifecycle.yaml` (teksty „START JAZDY”, „PAUZA”, „WZNÓW”, „ZATRZYMAJ JAZDĘ”, „Jazda ukończona”, „POWRÓT”), `visual-proof-ride.yaml` | `pnpm --dir mobile test:e2e` | przepływ na emulatorze | **NOT RUN**; flows trzeba rozszerzyć o teksty nowej prezentacji (regex alternatyw) w PR-08/09/10/11 |
| Kontrola wizualna | porównanie zrzutów z aplikacji (emulator, 390 dp i 320 dp, tekst 100 % i 200 %) z referencją: `activity-flow/previews/*`, `ride-flow/previews/390-ride-active.png`, `390-ride-offline.png`, `390-ride-summary.png`, `r1-f` | ręcznie (Adam/Milord) lub z `scripts` repo, jeśli istnieją | zgodność z zatwierdzonym wzorcem | **NOT RUN**; w `mobile/` nie ma automatu porównania pikseli — brak, zaznaczyć, nie udawać |
| Dostępność w kodzie | Jest: role, etykiety, `accessibilityState`, pole ≥ 48 dp, `allowFontScaling`, kolejność | j.w. | podstawy | **NOT RUN** |
| Dostępność na telefonie | TalkBack, tekst systemowy 200 %, rękawiczki ([DS08-DEV/PROTOKOL.md](DS08-DEV/PROTOKOL.md)) | fizyczny telefon | prawdziwa dostępność | **NOT RUN**; L13 otwarte |
| **Testy webowe prototypów** (`layout_check.py`, axe, Playwright, CI `4VELO DS-01`) | Chromium/Firefox | — | tylko prototyp HTML | **nie są dowodem działania natywnego** i nie zastępują żadnej z powyższych warstw |
| **Telefon (Android, Redmi Note 13 wg handoffu DS-01)** | ręcznie, exact-SHA APK | — | start, pauza, wznowienie, stop, zapis trwały, podsumowanie, uruchomienie z zablokowanym ekranem i w tle | **NOT RUN** (wymóg Issue #424 i DS-09); build tylko jako jawny exact-SHA proof przez Gumball Proof Broker lub `workflow_dispatch`, nie na rutynowym PR; EAS i APK nie uruchomiono |

Wymaga fizycznego telefonu (nie da się zastąpić): czytelność w słońcu i nocą (L10, L12), prawdziwy GPS (zimny start, utrata sygnału), zapis przy zablokowanym ekranie / w tle / po zabiciu procesu / przy niskiej baterii, haptyka, TalkBack, tekst 200 %, rękawiczki, orientacja pozioma (DS09-P03).

## 6. Ryzyka dla GPS i zapisu jazdy (z `plik:linia`, `main` `6d736045`)

| ID | Ryzyko | Miejsce | Zasada w tym planie |
|---|---|---|---|
| R-01 | Start tworzy sesję na serwerze **przed** zgodą na lokalizację; odmowa zamyka sesję (`_closeUnstartedActivity`) | `rideSessionService.ts:48-54`, `GpsSyncManager.ts:679-690` | nie zmieniać kolejności; nowy Start nie pokazuje „GPS dostępny” przed startem |
| R-02 | Niejednoznaczny start: intencja zapisana przed żądaniem, ponowienie tej samej, inna jazda zablokowana; błąd trafia do UI jako surowy `Error.message` | `sessionDurability.ts:23-34,44,59-62`, `useRideLifecycle.ts:186-188` | pokazać komunikat Polski; nie dodawać przycisku „Sprawdź stan” bez akcji |
| R-03 | Stop: najpierw zapis stanu „stopped”, potem zatrzymanie lokalizacji, upload bufora i finalizacja; nieudane kroki zostawiają `pendingFinalization` i flagę odzyskiwania | `GpsSyncManager.ts:916-921,931-932,941-967` | żaden napis „zapisano” poza `durable-success` (`RideFinishState.ts:36-46`) |
| R-04 | Zakończenie bez dystansu nie daje podsumowania i wraca na Dzisiaj; prototyp zawsze pokazuje podsumowanie | `useRideLifecycle.ts:256-257,306-310`, `RideFinishState.ts:28` | nie zmieniać w #424; zanotować jako odrębne Issue (zachowanie „bez cichej utraty” ocenia DS09-P04) |
| R-05 | Podwójny start (dwie sesje) przy szybkim dotknięciu | `StartRideScreen.tsx:94-102`, `rideSessionService.ts:48` | `isStarting` przenieść; test dwóch dotknięć (PR-08) |
| R-06 | Przytrzymanie 900 ms żyje w komponencie; zły refaktor (`onPressIn`/`onPressOut`, czyszczenie timera) może zatrzymać jazdę przypadkiem lub nigdy | `RideActionBar.tsx:20,73-102,169-170` | przenieść 1:1, testy z `RideActionBar.test.tsx` na nowym komponencie (PR-09) |
| R-07 | Dwa widoki zamontowane naraz dublowałyby komunikaty głosowe i efekty (pauza, odzyskiwanie) | `ActiveRideHUDScreen.tsx:80-99` | wybór widoku w jednym miejscu, nigdy dwa naraz (PR-10) |
| R-08 | `gpsLocked` miesza „brak odczytu” z „są niewysłane punkty”; napis „Brak sygnału GPS” byłby fałszywą diagnozą | `ActiveRideHUDScreen.tsx:77`, `RideStatusBar.tsx:45`, `useRideLifecycle.ts:73-75` | etykiety „Szukam GPS” i osobny stan wysyłki; nowy stan „Lokalizacja wyłączona” to DS09-P01 po próbie na telefonie, **poza #424** |
| R-09 | Pauza zatrzymuje aktualizacje lokalizacji; prototypowe „Pomiar podczas postoju” byłoby fałszem | `GpsSyncManager.ts:776-815` (`stopLocationUpdatesAsync` `:806`), wznowienie `:858` | tekst „Pomiar wstrzymany” |
| R-10 | Czcionki blokują ekran startowy do załadowania; błąd ładowania jest ignorowany, więc nowa czcionka (PR-02) może zawiesić start | `AppRoot.tsx:85-89,121` | obsłużyć błąd czcionki i nie blokować; test |
| R-11 | Pasek zakładek jest widoczny w `Tracking`; jego ukrycie zmienia układ dolny i obszary bezpieczne HUD | `ProductTabBar.tsx:35-52`, `ActiveRideHUDScreen.tsx:131` | tylko w nowej prezentacji, próba na telefonie z paskiem gestów |
| R-12 | Po zabiciu procesu aplikacja otwiera `Today` (`initialRouteName`), a jedyne wejście do trwającej jazdy to przycisk na Dzisiaj | `NavigationShell.tsx:141-143`, `useRideLifecycle.ts:99-142`, `RideDashboardScreen.tsx:455-478` | nowy widok Dzisiaj musi mieć gałąź „DO JAZDY”; osobny test (PR-06) |
| R-13 | Zadanie tła czyta stan śledzenia z szyfrowanego magazynu; UI nie może go modyfikować | `GpsSyncManager.ts:463-480` | zero importów magazynu w nowych komponentach (test źródłowy) |
| R-14 | Po zakończeniu efekt otwiera modalne podsumowanie przy każdej zmianie `rideFinishState`; odzyskanie po restarcie też | `NavigationShell.tsx:272-275`, `useRideLifecycle.ts:124-129` | ten sam kontrakt tras i parametrów (PR-11) |
| R-15 | Testy E2E opierają się na tekstach i `testID` | `.maestro/flows/ride-lifecycle.yaml` | zachować `testID`; teksty rozszerzone o alternatywy |
| R-16 | Zmiana pliku z `mobile/assets/**` lub `mobile/src/screens/**` uruchamia ścieżkę „visual” CI i lane zasobów | `ci.yml:110-135` | spodziewać się dłuższego CI, nie osłabiać |
| R-17 | Przeciwieństwo dokumentów: „HARD VISUAL FREEZE v1.2”, „primary action orange” kontra ALPINE IVORY | `docs/design/MOBILE_UI_VISUAL_AUTHORITY_V1.json`, `scripts/validate_mobile_visual_authority.py:25,154` | zmiana polityki jest poza `mobile/` (osobne Issue); w wycinku nowy wygląd tylko za przełącznikiem (P2) |

Plan nie przewiduje zmian w `GpsSyncManager` ani w pozostałych plikach ścieżki zapisu. Jeśli próba na telefonie wykaże błąd w zapisie, naprawa to osobne Issue z testami (zgodnie z DS09-P04), nie część PR prezentacji.

## 7. Paczka decyzji dla Adama

Proste pytania, jedna rekomendacja każde. Bez odpowiedzi na P1, P2, P4, P5 nie zaczynam grupy H; P3, P6, P7 mogą poczekać do PR-06 i PR-10.

| ID | Pytanie | Wariant A | Wariant B | Rekomendacja |
|---|---|---|---|---|
| P1 | Prototyp ma 6 miejsc w belce (Dzisiaj, Aktywności, Filary, Organizacje, Konto, osobna Mapa), aplikacja ma 5 zakładek (Dzisiaj, Odkrywaj, Start, Klub, Ty). Co robimy w tym pierwszym kroku? | Zostają te same 5 zakładek, tylko w nowym wyglądzie (Odkrywaj = ikona Mapy, Klub = ikona Organizacji, Ty = ikona Konta). Nowe miejsca dodamy osobno | Przebudować belkę na 6 miejsc teraz | **A.** B wymaga ekranów, których nie ma (Filary, Aktywności jako zakładka), więc wyglądałoby jak atrapa |
| P2 | Obecna aplikacja ma „zamrożony” wygląd z pomarańczowym przyciskiem. Czy ALPINE IVORY go zastępuje na ekranach Dzisiaj, Start i RIDE? | Tak, ale pod przełącznikiem „Nowy wygląd (test)” w Ustawieniach, domyślnie wyłączonym do czasu próby na telefonie; stare zasady poprawimy osobnym zadaniem | Zastąpić od razu u wszystkich | **A.** Można cofnąć jedną linijką; nikt nie dostaje nowego wyglądu przed Twoją próbą |
| P3 | Dzisiaj w prototypie pokazuje 4 filary i nie ma wykresu tygodnia; aplikacja ma wykres tygodnia i nie ma ekranów filarów. | Filarów nie pokazujemy; wykres tygodnia też nie (jak w prototypie): ostatnia jazda i przycisk Start | Pokazać filary jako nieaktywne kafelki „wkrótce” i zostawić wykres | **A.** Kafelek bez ekranu to obietnica bez pokrycia; wykres wróci, gdy dostanie miejsce w projekcie |
| P4 | Prototyp pozwala wybrać „Na zewnątrz / Indoor”. Aplikacja zna Rower, Bieg, Nordic walking i nagrywanie zawsze używa GPS. | Zostaje wybór sportu jak dziś, bez Indoor | Pokazać Indoor (wymaga nowej funkcji nagrywania, poza tym zadaniem) | **A.** Indoor bez obsługi byłby fałszywą funkcją |
| P5 | Zakończenie jazdy: prototyp = dotknięcie i potwierdzenie; aplikacja = przytrzymanie przycisku przez ok. 1 s (jest już w użyciu). | Zostaje przytrzymanie (nie zmieniamy ścieżki zapisu) | Dotknięcie + okno potwierdzenia jak w prototypie | **A.** Mniej zmian w najważniejszej ścieżce; do oceny w rękawiczkach na telefonie, wtedy można wrócić do B |
| P6 | RIDE w prototypie to sam licznik (bez mapy, bez paska zakładek). Dziś jest mapa pod licznikiem i pasek zakładek na dole. | Nowy wygląd: licznik jak w prototypie, bez mapy i bez paska zakładek; GPS i bateria małe u góry; mapa zostaje w starym wyglądzie | Zachować mapę pod licznikiem | **A.** Zgodne z „czytelny licznik bez dekoracji” (DS-09); mapa nie jest usuwana, tylko nie wchodzi do nowego widoku |
| P7 | Tryb nocny w RIDE: jak ma się włączać? | Zgodnie z istniejącym przełącznikiem motywu w aplikacji (ten sam zapis co dziś) | Automatycznie wg systemu telefonu | **A.** Bez nowego ustawienia; automat można dodać po próbie w nocy (DS09-P02) |
| P8 | Kiedy nowy wygląd staje się domyślny? | Dopiero po Twojej próbie na telefonie (start, pauza, wznowienie, stop, zapis, podsumowanie) i po porównaniu ze wzorcem | Od razu po scaleniu PR | **A.** Zgodnie z Issue #424 i DS-09 |

## 8. Co przed APK do jazdy DS-09, a co może poczekać

APK do jazdy testowej ma zawierać cały nowy przebieg Start → RIDE → podsumowanie z przełącznikiem w Ustawieniach, żeby ta sama wersja mogła być porównana ze starą.

**Muszą wejść przed APK DS-09:** PR-01 (tokeny), PR-02 (czcionka), PR-04 (prymitywy), PR-05 (przełącznik), PR-08 (Start), PR-09 (przyciski jazdy), PR-10 (RIDE), PR-11 (podsumowanie). PR-03 (ikony) wchodzi tylko wtedy, gdy PR-08/PR-10 ich używają; domyślnie nie używają, więc może poczekać.

**Mogą poczekać:** PR-03 (ikony), PR-06 (Dzisiaj; ma gałąź powrotu do jazdy, ale stara wersja działa), PR-07 (pasek zakładek), PR-12 (włączenie domyślne; dopiero po próbie), PR-13 (sprzątanie), nowy stan „Lokalizacja wyłączona” (DS09-P01), orientacja pozioma (DS09-P03), poprawa komunikatów błędu poza prezentacją, R-04 (podsumowanie bez dystansu).

**Bramki:** build tylko jako jawny exact-SHA proof (Gumball Proof Broker lub `workflow_dispatch`) na SHA po PR-11; zielone testy z sekcji 5 na tym SHA; protokół urządzeniowy wg [DS-09-10_KARTA.md](DS-09-10_KARTA.md) (DS09-T02, DS09-DEV) oraz [DS08-DEV/PROTOKOL.md](DS08-DEV/PROTOKOL.md); weryfikacja Milorda dla grupy H. Wynik bez telefonu: **NOT RUN**, nie PASS.

## 9. Weryfikacja i dokumenty

- Zakres tego dokumentu: odczyt `origin/main` `6d736045` i `design/423-first-run` `162294aa`; żadnych poleceń testowych aplikacji, builda ani EAS.
- Zgodność dokumentów: R-N8 (karty DS-09/10 i MASTER STATE mówią, że PR #426 to Draft; jest scalony) wymaga korekty w osobnym zadaniu dokumentacyjnym; tu odnotowane, nie poprawiane.
- Poza zakresem tego planu: zmiana polityki wizualnej v1.2 (R-17), MASTER STATE, DS-09 zamknięcie, PR #419.
