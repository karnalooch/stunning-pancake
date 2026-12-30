# CHANGELOG — 4VELO Platform

## Unreleased

### Rides (server)
- Sprawdzanie jazdy z siecią dróg (BRouter) nie zawyża już długości i nie zmienia zapisanej trasy (#971): router jest pytany o krótkie odcinki, a wynik porównywany z nagraniem. Progi bez zmian. BRouter pozostaje wyłączony; zmiana wymaga wdrożenia serwera.
- Jazda, której czas przez ponad minutę pokrywa się z zaliczoną jazdą tej samej osoby, nie jest zaliczana automatycznie: zostaje w historii i czeka na moderatora, który widzi, z którą się nakłada (#962). Dotyczy też jazd z telefonu; zapis jazdy bez zmian.
- Jazdy nie można już usunąć przez API (405), a po zakończeniu nie zmienia się jej rodzaj ani czas startu. Usunięcie na prośbę osoby opisuje kontrakt T72. Wymaga wdrożenia serwera z migracją `activities.0044`.

### Integrations
- Integracja Garmin jest wyłączona (#954): adresy `wearables/garmin/*` i `wearables/sync/` zwracają 404, a karta Garmin zniknęła ze starego ekranu ustawień. Zapisane połączenia i jazdy zostają w bazie. Wymaga wdrożenia serwera.

### App screens
- W czasie jazdy (także na pauzie) Odkrywaj i szczegóły zapisanej jazdy nie montują mapy: zostaje linia trasy i „Mapa wróci po zakończeniu jazdy.”, a po STOP mapy wracają. Tylko JS (#719).
- Podsumowanie jazdy: nagłówek „Jazda zapisana” z małym stanem „Wysłana” albo „Czeka na wysłanie”; „Wysłana” tylko po potwierdzeniu z serwera. „Udostępnij” jest wyraźniejsze, powrót spokojniejszy. Tylko JS (#926).
- Powitanie: hasło „Odkrywaj i jedź razem z innymi.” i nowa grafika z dwoma kolarzami (wygenerowana przez AI, wpis `auth_welcome_hero_v2` w rejestrze grafik). Dzisiaj i ekran „Gotowe” zostają przy dotychczasowej. Tylko JS i zasób (#926).
- Klub: karta „Ranking miasta jeszcze nie działa” zniknęła; nic w jej miejsce nie doszło. Tylko JS (#926).
- „GPS i uprawnienia”: przy tekście większym niż 115% wartość stoi pod nazwą wiersza, więc „Powiadomienia” nie łamie się w środku słowa. Tylko JS (#926).

### Recording after a crash (prototyp, #973)
- Po krytycznym błędzie JS w trakcie jazdy aplikacja przeładowuje się sama i ta sama jazda jest zapisywana dalej, najwyżej raz na 10 minut i 3 razy na jazdę. Bez żadnego ekranu robi to Android, w tym samym procesie, tylko gdy jazda na pewno trwa; cofanie wadliwych poprawek OTA zostaje bez zmian. Pozostałe błędy obsługuje to, co dotąd.
- Gdy telefon oddaje pozycje, a aplikacja ich nie zapisuje, Android pokazuje jedno powiadomienie „4VELO: zapis jazdy stoi” i raz wibruje, bez dźwięku. Bez zgody na powiadomienia go nie widać.
- Pozycje, które przyszły, gdy JS nie działał, nie giną: Android trzyma je zaszyfrowane na dysku, a aplikacja dopisuje je do tej samej jazdy po ponownym starcie, przy pauzie, STOP albo wylogowaniu. Wymaga APK z tą zmianą. Przed oddaniem testerom trzeba uzupełnić politykę prywatności i DPIA.
- Nieudany zapis pozycji w telefonie nie gubi jej już po cichu: zostaje w kolejce i jest zapisywana ponownie. Po pauzie wznowienie odmawia, dopóki telefon nie przyjmuje zapisu; pozycje stracone na pewno zostawiają w telefonie trwały znacznik przy jeździe. Historia i szczegóły jazdy mówią wtedy „Zapis może być niepełny”.
- Gdy porcja pozycji przepadła albo jazdę przejął nowy proces, telefon oznacza tę drogę jako przerwę i nie dolicza jej do dystansu, także poniżej 90 s. Kontrola na serwerze liczy przerwy nadal od 90 s, więc jazda, która straciła w ten sposób ponad 15% dystansu, zostaje niezweryfikowana.
- Przytrzymanie „Zakończ” działa też wtedy, gdy aplikacja dopisuje dużo zaległych pozycji: robi to po kilka, z przerwami na dotknięcie i ekran, a długość przytrzymania liczy ze znaczników czasu dotyku. Krótkie dotknięcie nadal nie kończy jazdy. Pozycje po naciśnięciu „Zakończ” nie wchodzą do jazdy.
- Gdy aplikacja padnie po „Zakończ”, a przed zapisaniem końca jazdy, następne uruchomienie kończy tę jazdę z czasem naciśnięcia i wyłącza GPS. Dotąd nagrywałoby ją dalej.
- Gdy po restarcie telefonu nie wiadomo, czy pozycja przyszła przed „Zakończ”, zostaje zaszyfrowana w telefonie, a jazda jest tam oznaczona jako niepełna.
- Jazda nie zostaje już oznaczona jako niepełna tylko dlatego, że telefon wolno zapisywał pozycję w chwili „Zakończ”. Znacznik zdejmuje dopiero dowód, że pozycja jest w jeździe albo przyszła po „Zakończ”; prawdziwa strata zostaje oznaczona, także gdy wychodzi na jaw po zapisaniu końca jazdy.
- Powiadomienie „4VELO: zapis jazdy stoi” nie pojawia się już, gdy aplikacja dopisuje zaległe pozycje. Wymaga nowego APK.
- Start jazdy ma stały identyfikator żądania, zapisany w telefonie i ten sam przy każdym ponowieniu, także po restarcie (#806, część w aplikacji). Jazdy zaczęte w starszej wersji są ponawiane bez niego. Tylko JS.
- Kompilacja natywna i próby na emulatorze: wyniki dla konkretnego SHA są w PR #974. Niesprawdzone na prawdziwym telefonie.

### Ride screen
- Ślad na mapie jazdy obejmuje drogę przejechaną przy zgaszonym ekranie (#964): powstaje z punktów zapisanych w telefonie, a nie z odczytów ekranu, który wtedy stoi. Komunikat o przerwie zostaje tam, gdzie przerwę ma sam zapis; po zamknięciu aplikacji przez Android mapa mówi, że brakuje początku śladu. Zapis i wysyłka jazdy bez zmian; tylko JS. Niesprawdzone na telefonie i emulatorze.
- Leaving the route told with the screen off (#933, A1), still switched off (`ROUTE_GUIDE_BEHIND_ENABLED = false`, works only together with `ROUTE_GUIDE_ENABLED`): after a position is stored the GPS task counts as the ride screen does; the phone vibrates and shows one notification without a sound. The recording neither waits for it nor hears of its errors. Finding the place on a long route measures only the near part of it, with the same result. JS only.
- Usunięcie trasy z pliku GPX albo wylogowanie nie zamyka już aplikacji przy następnym powrocie do niej, np. po wyborze nowego pliku (#952). Trasa i jej klucz znikają od razu, pusty plik po następnym uruchomieniu. Zapis jazdy i zgłoszenia bez zmian; tylko JS. Niesprawdzone na telefonie.
- Wyłączenie „Map” w Ustawieniach w trakcie jazdy nie kończy się już białym ekranem i przerwaną wysyłką punktów (#950). MapLibre był ładowany drugi raz, z innego pliku pakietu. Zapis jazdy bez zmian; tylko JS. Niesprawdzone na telefonie.
- Na ekranie jazdy jest mapa ze śladem (#719), a na Starcie można wczytać trasę z pliku GPX: ekran jazdy mówi o zejściu z trasy, o powrocie i ile zostało do końca (#933). Ostrzeżeń przy zgaszonym ekranie nie ma. Zapis i wysyłka bez zmian. Niesprawdzone na telefonie (#947).
- Screens for following a route from a GPX file (#933, A0-2), switched on by #947: loading and removing the file on Start, a bar on the ride screen that says when the rider leaves the route, when they are back and how much is left, with vibrations of its own, and the route on the map under the line ridden. Warnings only with the app in front. Recording and sending rides are not touched; JS only.
- Groundwork for following a route from a GPX file (#933, A0-1), with no screen: reading the file, the distance from the line and to its end, and keeping one route per phone encrypted, with a key of its own. Signing out removes it, and so does another account signing in. Recording and sending rides are not touched; JS only.
- Nowy ekran jazdy z własnymi polami i ich edytorem jest włączony (#719, P8a). Pole zmienisz, przytrzymując je na postoju albo na pauzie, a układ także w Ustawieniach → „Ekran jazdy” i przyciskiem „Ustaw ekran jazdy” na pauzie. „Prosty ekran jazdy” przywraca dotychczasowe stałe pola. Mapy na ekranie jazdy nadal nie ma, więc domyślnie jest jeden ekran. Zapis i wysyłka bez zmian. Tylko JS.
- Cofnięcie zegara telefonu w chwili, gdy po Starcie lub wznowieniu czeka stara pozycja, nie wstrzymuje już zapisu jazdy, a droga od starego miejsca nie wchodzi do dystansu (#899). Progi, serwer i format zapisu bez zmian; nie ma tego w 0.3.20.
- Groundwork for the map as a field (#719, P6a), used by nothing yet: a marker in the memory of the app is stored and read back before a map may mount, and goes a few seconds after the map or after the app leaves the screen. A crash with the map leaves it off until the rider turns it on by hand on a pause or before the next ride; a second one in the same ride, until that ride ends. Recording and the „Maps” setting are not touched.
- The marker of a running map also goes behind a dark screen (#719, P6b-1): a position takes it away, after it is recorded, and an error of the marker never reaches the recording. The return to the app is marked for 5 seconds, because the old native map wakes up then. No screen mounts the map yet; the order and the result of recording are not changed. JS only.
- Parts of the map for the ride screen (#719, P6b-2), not used by it yet: the line of the ride in separate segments kept in memory, a night style of the basemap, and a map that can take no touch. The maps in Explore and of a saved ride behave as before.
- The map as a field of the ride screen (#719, P6b-3), switched on by #947: the map with the line of the ride, „Near” and „Far”, its states in words, and „Turn the map on again” after a crash. The line starts with the first position after the GPS signal, not with a point stored before a new start of the app. Recording is not touched.
- Aplikacja otwarta z zaległą jazdą, której wysyłka ruszyła przed wczytaniem kodu, nie gubi już pozycji następnych jazd (#910). Łatki `expo-modules-core` i `expo-task-manager`: JS jest zamykany tylko, gdy nie ma żadnego ekranu, a odbiorca pozycji zostaje. Zmiana natywna, wymaga nowego APK; budowa sprawdza, że łatki są w gotowym pliku.
- Ikona GPS nie jest już zdrowa, gdy zapis nie dostał żadnej pozycji, a telefon zna ją dzięki innej aplikacji (#912). Po 30 s ekran mówi „Brak GPS”. Tylko JS.
- START i wznowienie po pauzie sprawdzają, czy lokalizacja telefonu jest włączona (#911). Wyłączona: komunikat z przyciskiem do ustawień zamiast jazdy bez punktów, a wstrzymana jazda czeka dalej. O przybliżonej lokalizacji mówi ekran jazdy. Tylko JS.
- Otwarcie aplikacji w chwili, gdy Android wysyła w tle zaległą jazdę, nie wyłącza już zapisu pozycji w następnych jazdach (#910). Tylko JS.
- Restart telefonu w trakcie jazdy przy cofniętym zegarze nie zeruje już czasu jazdy, a koniec nigdy nie jest przed startem (#875). Czas może wyjść za krótki o czas wyłączenia telefonu, nigdy za długi. Tylko JS; zapis w telefonie ma jedno dodatkowe pole, które 0.3.19 pomija.
- Podsumowanie po STOP pokazuje ten sam dystans i tę samą część niezapisaną, które trafiają do zapisu i na serwer; wcześniej brało je z ekranu, więc mogło pominąć ostatnie pozycje (#864).
- Zła pierwsza pozycja po przerwie w zapisie (ponad 90 s, np. restart telefonu) nie zawyża już dystansu i nie wstrzymuje zapisu trasy: czeka na następną i jest pomijana, gdy droga między nimi jest niemożliwa (#876). Progi, serwer i format zapisu bez zmian.
- Dystans i średnia liczą się od pierwszej dokładnej pozycji GPS (do 20 m), a nie od pierwszej jakiejkolwiek; zapis i czas ruszają od razu po Starcie, po 60 s bez dokładnej pozycji liczy się od pierwszej, chyba że następna po niej jest już dokładna; żaden punkt nie ginie (#701). Kontrola dystansu na serwerze przyjmuje starszą i nową aplikację; do wdrożenia na serwerze.

### Integrations
- Strava is switched off in code (#702): an account cannot be connected and rides cannot be imported; the OAuth and callback addresses are gone and stored tokens are no longer read or refreshed. Nothing stored is deleted. GPX export and the Garmin OAuth stay.
- Rides already imported from Strava count in no leaderboard, event score, reward, statistic, heatmap or model training; their owner still sees them. Migration 0043 rebuilds `city_rankings_mv` (see `docs/en/operations/STRAVA_DATA.md`).

### Home server
- The home server can hand out signed fixes of the app, off by default: the folder with releases and the public certificate is mounted read-only, a missing one does not stop the start, and `home_lab.py updates-off` recreates the backend and confirms 404 (#560, HOME_LAB.md).
- A nightly backup by a systemd timer, off by default: one at a time, waits for a ride to end, refuses without enough free space, can keep a second copy, and `check` warns when the last good one is older than 48 hours (#726, HOME_LAB.md).
- Before the nightly backup is enabled: it now refuses until `BACKUP_HOST_DISK` names the Windows disk (or `none`), records the cause of an error without secrets and a stop by SIGTERM, shows unfinished files and a drop of rides in `check`, keeps its files readable by their owner only, and the deployment and rollback steps stop a backup that is running (#726).
- After a database crash the backend, telemetry and Celery wait for it, however long the recovery takes, and come back by themselves. A database gets up to 5 minutes to stop, a password with special characters no longer breaks its address, and a database silent for 45 minutes is logged as an error. A one-minute timer starts a container that Docker failed to restart and gave up on. To be deployed by hand (HOME_LAB.md).
- The database now stops in seconds also with clients connected, instead of waiting for them and being killed; the deployment steps in HOME_LAB.md are stricter.
- A backup of the database restores reliably again: restoring usually failed before (the backups themselves are good). `verify-restore` compares every ride, its points and receipts and fails on a difference, `home_lab.py restore` opens a backup in a new database and never overwrites one. A backup no longer removes older ones; `prune-backups` lists them and deletes only with `--yes` (#715).

### CI
- A pull request with a native change cannot merge without a successful release build of its exact SHA; nothing is built automatically (#657).
- The runtime boundary guard compares one fingerprint of the native part of the app, which also covers `patches/`, the native package versions resolved in the lockfile and `expo.autolinking`, and it needs a higher version, not just another one (#560).
- A manual workflow makes a fix of the mobile app out of a commit of `main` and refuses one that differs from any APK of its version in the native part or the build settings; `scripts/mobile_update_sign.py` signs it offline and keeps a register. It refuses to make any for now, because fixes are still off in the app (#560).
- The signing tool reads the update settings of the APK as the phone does, with the check made after the build of an APK, says what to look up on GitHub before the password is typed and refuses while a directory of a broken-off run is there. The workflow refuses commits with a `mobile/.env*` file (#560).

### Simulator
- Removed Garmin Connect password sign-in, the upload of simulated rides to Garmin and temporary Mail.tm mailboxes, with their endpoint, panel fields and the `garminconnect` library (#706). The Siedlce simulation still creates rides in 4VELO and needs no accounts; it now creates the number of athletes chosen in the panel. Simulated rides are no longer marked as coming from Garmin. Accounts saved earlier stay in the database, unused.

### Mobile platform
- Maps are off until the rider turns them on, with one switch "Maps" in Settings or with "Turn on maps" in the place of a map; also after an update (#719). While they are off nothing is asked of OpenFreeMap, and Explore and a saved ride show the line of the route without a map. Turning the maps off also asks for the map tiles kept on the phone to be cleared; if that fails, they stay.
- Maps are off until the rider turns them on, with one switch "Maps" in Settings or with "Turn on maps" in the place of a map; also after an update (#719). While they are off nothing is asked of OpenFreeMap, and Explore and a saved ride show the line of the route without a map.
- "Logout" in Settings asks before signing out. It warns about a ride that was not ended, or else says how many rides are still waiting to be sent from the phone (#930). Signing out itself does not change. JS only.
- In Polish, the build number is now labelled „Build” instead of „Numer budowy”, in Settings („O aplikacji”) and in the data attached to a report. JS only.
- A restart into a fix waits, for 20 s at most, for every request of a ride that is on its way (points, the ride's number, the route, the end) and for a renewal of the session, until the result is stored on the phone; what only waits holds nothing back. An app started by Android in the background no longer asks for fixes, nor does one opened with a ride going on. Fixes are still off (#884).
- The average speed on the ride screen and in the ride summary leaves out standing without a pause (lights, a rest), not only pauses and known gaps; the distance and the ride time do not change. The server and the ride details in History still count the whole ride time, and the app labels that average “Avg. with stops” (item 141).
- The picture on Welcome, Ready and Today is replaced by a new AI-generated one (variant B, 908x606, smaller file); its provenance entry is updated and records the rights assessment (public and commercial use cleared by the lawyer's assessment, not a legal opinion); the artist signed it off and its status is `approved`.
- The app always has the ALPINE IVORY look (#479). The choice of the look is gone from Settings and one stored earlier on a phone is ignored; only a build with `EXPO_PUBLIC_OLD_LOOK=true` brings the old screens back.
- New Today, tab bar, Settings, ride history, saved ride and GPS check. Settings opens from a button on Today and holds what a rider needs: history, GPS and permissions, sending unsent rides, voice cues, haptics, language and sign-out.
- New ride screen, pause and ride summary (#424). Nothing is made up: no speed without GPS, no heart rate. An open summary stops saying "waiting" once the app has sent the ride itself (#476).
- Pressing STOP twice at once ends a ride only once (#473). A wrong phone clock no longer brings a false "unsent points" banner or a false "GPS OK" (#477).
- Ending a ride says "Ending the ride…" at once and blocks the buttons until the result. If it fails, the ride stays on the screen and can be ended again; its summary never says "sent" because another ride was sent (#424).
- A phone storage failure during STOP no longer leaves the buttons blocked or says that an ended ride goes on; a recorded ride is sent without a restart. A failed pause or resume is said on the ride screen (#489).
- After Android kills the app during a ride, recording goes on in the same ride and the screen opens instead of staying white. While standing, the speed drops to 0, and "GPS OK" is not shown when the phone moves but recording gets nothing (#493).
- A part of the ride the phone did not record is shown apart, e.g. "about 0.7 km not recorded", in the summary, the history, the saved ride and under the map in Discover; it is no longer added to the distance. Standing still and a pause are not gaps. The gap mark sent with the points no longer stays on after the first gap (#497).
- A ride with a part the phone did not record has a true average speed: the time of that part does not count, just as its way does not. When that time is not known (a ride from an older version, or a gap that may have begun before the start), there is a dash and a short reason instead of a false number. A pause changes nothing (#565).
- The elevation gain of a ride no longer adds up GPS noise: the altitude is smoothed along the way and only climbs of 5 m or more count. An unknown altitude no longer adds the whole height above sea level (#500).
- A ride with a pause has the same time and average speed in the summary, the ride details and the history: the phone sends the ride time without the pauses. Rides saved without it say "may include pauses" and "at least" next to the average. The note about a gap says that the average does not count its time (#617).
- After a ride with a gap in the recording the summary hints that the phone may have put the app to sleep, and leads to the GPS check (#511). A ride with nothing recorded but a gap earns no points and is not counted as completed on the phone.
- A ride is sent also while the screen is off, at most once in 2 minutes: before, the sending could stand still until the app was opened again. Recording does not wait for it (#650).
- The summary is shown within 2 seconds of STOP also without a connection, from what is on the phone; the sending goes on in the background. "No ride is in progress" no longer flashes before it (#658).
- The ride history and city data kept for use without coverage are deleted after 15 minutes; before they were only no longer shown (#676).
- "Check GPS" also reads battery saving and the notification permission, opens the right settings or says where to look, and lists what the app cannot read. The start screen warns calmly when the phone may interrupt the recording. The notification during a ride is in the language of the app (#503).
- "Check GPS" and Start warn when the phone gives only an approximate location: without precise location the route is not recorded (#516, #911).
- "Check GPS" shows how to stop the phone from putting the app to sleep, only for the brand in hand: Xiaomi (also Redmi and POCO) or Samsung (#511).
- "End" says from the start that it has to be held and shows the progress of the hold; at 200 % text the speed stays visible (#424).
- Sending unsent rides says "uploaded" only when something waited and all of it arrived; otherwise it says that nothing waits, or that the data is safe on the phone. The message does not stay after sign-out; it appears right above the button, is scrolled into view and read aloud.
- The GPS check says what really waits: nothing, how many points are on the phone, the end of a ride, or until when sending is paused.
- The haptics switch in Settings now also silences the buttons and tabs; before it changed nothing there.
- Sharing a ride from the summary works again and its error does not move to Today; the ride history starts with the newest ride (#495).
- Back of the phone leads from sign-in and registration to the welcome screen; nothing typed in one form is carried to the other. With the keyboard open the button that ends the form stays in view (#495).
- Start: the logo has its right size and the buttons no longer touch. Arrows are centred, the status bar is readable, and "End" and "Resume" are not split at 200 % text (#495).
- The buttons that lead to a ride (Start in the tab bar, "Start recording", "Start a ride") are light olive with a dark triangle and label (#424).
- Every field of the ride screen looks like the speed field, by day and by night. A low bar of icons takes the place of the title: recording, GPS, sending, sensors, battery and hour. Words come only with a problem, one at a time, and move nothing on the screen; the empty heart-rate field is gone (#502).
- The battery level on the ride screen is read again every 30 seconds and after a return to the app; before it could stay at an old value (#502).
- The ride time counts every second, evenly, also after a pause, a return from the background or a change of the phone clock (#499).
- On Android a vibration with several pulses is handed to the phone whole, so it should not stop after the first one when the screen is locked (#545).
- After a restart of the app during a ride new points get numbers that were never used before, also offline, so a sudden power loss no longer blocks the end of the ride (#542).
- A point without a known altitude is sent without one; before it was sent as 0, like sea level (#523).
- Only cycling for now: Start no longer asks for the kind of ride and every new ride is a bike ride. Earlier runs and walks stay in the history under their names (#498).
- The voice no longer warns about unsent points during the usual sending at the end of a ride. It warns only when the button to send them is on the screen, and says that the data is safe (#501).
- New You tab: the account, distance and number of rides, the history and the progress counted on the phone. It loads again on every return and says when there is no ride yet, no connection or an error. It also says when a finished ride still waits to be sent and is not counted yet (#515). Level, XP and days in a row are kept for each account separately and stay after sign-out; progress from an older version goes to the only account that used the phone, or to no one.
- New Discover tab: the route of the last ride on a map, with its start and end, the ride below it and the history. It says when there is no ride yet, no route, no connection or an error (#515).
- Settings opens from a round button with a chainring, the same and at the same height on every screen that leads there. It stays next to the logo also at 200 % text (#530).
- The app plays no sounds of its own. Start and resume, pause and end of a ride each have their own vibration, and so does the warning about unsent data. Start, pause and resume vibrate only once they have succeeded; a failed one gives the warning (#540). Voice cues are off until turned on in Settings; an earlier choice stays (#521).
- New Club tab: the city from the account, the rider's distance and number of rides, and a note that the city ranking does not work yet (#515).
- You, Club and Discover read the points waiting to be sent only on opening and when their sending changes, no longer every second of a ride. Discover says when a newer ride still waits and marks a ride shown from the phone. Large text no longer splits words under the results (#550).
- "Send feedback" in Settings and on the ride summary: a problem, a comment or an idea. The app shows all the phone data it would attach, and it can be switched off; there is no position, ride, account or log in it. Without a connection the report waits encrypted on the phone and goes by itself, only from the account that wrote it and never during a ride. A text not sent yet stays as a draft (#557).
- A ride ended without any movement (0 m) has a summary too, with its time, whether it was sent and a short sentence that the phone registered no movement; it earns no rewards (#569).
- A corrected report that was just sent no longer returns as a draft when the screen is closed at that moment (#557).
- Notices of the operator now reach Today; before, the app asked at a wrong address and none ever came. The most important one is shown first, it stays without a connection until its own end, and a closed one does not come back (#581).
- The other parts without a new design show one "Coming later" screen; links to them have a way back to Today.
- "Export GPX" in the details of a ride shares it as a file for Strava, Komoot or intervals.icu. The file is made only on request and does not stay on the phone; the app says first that it shows the exact route (#517).
- No more false alarm about unsent points at the start of a ride. While riding, waiting points are told only by the status bar; the voice, vibration and button come only for an ended ride that did not go out (#556).
- An old position the phone gives at the start of a ride, or after a pause, no longer adds way to the ride or a false part without a recording. If it is not certain that it is old, it is recorded as before (#561).
- A damaged record on the phone (distance so far, waiting points, sending queue, numbering, gaps) no longer stops the recording, "End" or the next ride; what cannot be read counts as missing, so a damaged distance is counted from zero again while the points stay (#561).
- Settings, "About the app", has "Font licences": the authors of the four fonts in the app and the full text of their licence, also offline (#529).
- CI runs the code of the released APK and the present one in turn on the same ride store, so that a patch and its withdrawal keep a ride that is recording, paused or not sent yet (#560).
- The same check covers the rest of the phone memory: the sign-in, feedback reports that wait and drafts, the language, the look and closed notices, and the names of the GPS store and its key (#560).
- When waiting points are lost with a damaged record, the rest of the ride still gets to the server and can be finished: points not sent yet are numbered anew, without a gap. Damaged numbering never gives a number twice (#577).
- The line of the route on the map follows the recorded ride more closely, also when a long ride is shown whole; its joins and ends are round (#636).
- Every map has its sources written in the corner, "© OpenMapTiles © OpenStreetMap"; a tap opens "Map sources and licence", also in Settings, with links and the full text of the licences, also offline (#665).

### Admin panel
- What the live map keeps in memory goes together with the session (#694).
- What the panel keeps in memory goes together with the session, and a tab waits at most 10 seconds for its turn to renew it (#692).
- The session of the panel is renewed as long as it is valid, also when several requests need it at once or the panel is opened again later. Signing out and changing the account apply to all tabs, and a lost connection does not sign out (#685).
- The Users screen: names on the icon and close buttons, better contrast, a layout that fits 390 px, an error message with a visible focus and a readable progress of bulk actions. A late answer does not touch a window opened again (#682).
- The list of departments opens the people of a department; an administrator finds a person of the same organization by name or e-mail and adds them there. Errors are shown on the screen (#684).

### Server
- The server keeps the points and receipts of an unfinished ride together until 90 days after it accepted the last batch; before, they went after 30 days and such a ride could never be finished. Finished rides keep their 30 days. The data export holds every stored point (#879).
- Releases of mobile fixes are synced to the disk before they get their names, one run of the tool works at a time, and the same package puts a damaged release right. Without the right to read the directory the update server answers 503 (#699).
- The update server hands out only the newest release of a version in a channel: the highest number and the latest date; otherwise 503, also for its files. `scripts/mobile_update_release.py` puts a signed package on the server, and releases never change (#697).
- Home lab: the log of the GLOBAL_OWNER panel holds the path of a request without its query (#688).
- The audit log names the person added to or removed from a department, also when the change is refused (#689).
- In the home lab the GLOBAL_OWNER panel on this computer reaches the API through its own address, so it signs in and works in a browser on the same computer; `check` verifies it (#680).
- A new e-mail address of one's own account needs the present password, in the profile and in the account form, also in the panel; an account without a password sets one first. The previous address gets a short notice of the change. The main compose file opens the database and the telemetry only on this computer. Renewing the session of a deleted account answers 401, so the app shows the sign-in screen (#667).
- Changing one's own password in the account form asks for the present one, also in the panel. Password reset messages have a limit per account, invitations are sent in the background, the main compose file opens Redis and the backend only on this computer, and the unused `/api/auth/token/verify/` is gone (#663).
- A new password, also one set by an administrator or by the reset link, and a disabled account end all earlier sessions and reset links of that account. The preview of an account cannot be renewed and ends with the rights of its viewer. The first deployment signs everybody out once; finish and send the rides before it (#618).
- An invitation checks the e-mail like registration does, a change of a role follows the rules of editing accounts, and a password reset works when several accounts share one e-mail (#622).
- Small account fixes: saving a profile changes only the fields that were sent, a password reset link works the same in every server process and once, its e-mail names the account, and the old password has a limit of 5 attempts a minute per account. The message about too many attempts is whole in Polish or English, and `TRUSTED_PROXY_COUNT` reaches the backend container (#652).
- The progress of a bulk action on the Users screen of the panel stays in view after a change of the page or a refresh, until the action ends (#669).
- A password reset link works only while the account keeps the address it was sent to. In the main compose file the optional services (BRouter, OSRM, Traccar) and the panels on 3002 and 3003 are open only on this computer (#671).
- A WebSocket connection to telemetry ends together with the ride token it was opened with; points without an acknowledgement are sent again. The backfill of a ride takes only points with the number of that ride (#671).
- Rows on the Users screen of the panel can be selected again for the bulk actions (#632).
- The Users screen of the panel says in plain words why the server refused a change of an account, in the window where it was made; a refusal that comes after the window was closed shows as a notification (#630).
- `home_lab.py ride-delivery` shows how long the points of the latest rides took to reach the server after STOP, without account names or positions (#660).
- Telemetry accepts points only with the token of the ride they belong to, unless this is switched off on purpose; the main compose file gives the backend and telemetry the same key. After an update recreate both together (#625, #654).
- A new password, also one set by an administrator or by the reset link, and a disabled account end all earlier sessions and reset links of that account. The preview of an account cannot be renewed and ends with the rights of its viewer. The first deployment signs everybody out once; finish and send the rides before it (#618).
- An invitation checks the e-mail like registration does, a change of a role follows the rules of editing accounts, and a password reset works when several accounts share one e-mail (#622).
- Small account fixes: saving a profile changes only the fields that were sent, a password reset link works the same in every server process and once, its e-mail names the account, and the old password has a limit of 5 attempts a minute per account. The message about too many attempts is whole in Polish or English, and `TRUSTED_PROXY_COUNT` reaches the backend container (#652).
- A new e-mail address of one's own account needs the present password, in the profile and in the account form, also in the panel; an account without a password sets one first. The previous address gets a short notice of the change. The main compose file opens the database and the telemetry only on this computer. Renewing the session of a deleted account answers 401, so the app shows the sign-in screen (#667).
- Changing one's own password in the account form asks for the present one, also in the panel. Password reset messages have a limit per account, invitations are sent in the background, the main compose file opens Redis and the backend only on this computer, and the unused `/api/auth/token/verify/` is gone (#663).
- Request limits are counted once for all server processes: 5 sign-in attempts a minute and 5 new accounts an hour from one address, and 5 MFA codes a minute for one account. Keeping a session alive uses up neither. Without Redis signing in goes on, each process counts on its own and the log says so. Common passwords are refused at registration, change and reset; passwords set earlier keep working. Names and e-mails are compared whatever the case of letters (#598).
- A moderator's decision about a ride stays: the GPX file stored later only adds warnings. All automatic checks come before the kilometres are credited, and a ride along an almost straight road waits for a moderator (#644).
- The verification of a ride uses the recorded times of its points, so standing, GPS noise and breaks in the recording no longer refuse an ordinary ride; `python manage.py reverify_rides` lists rides to check again, `--apply` queues them (#522).
- Leaderboards have the same data scope as the events, clubs and the organisation of the account. Organisation administrators can edit and delete their own events; general events are managed by the platform owner (#604).
- Narrower data scope for roles: the members of a department are for operators, within their organisation or department; events follow the organisation of the account, the same for the list, details, joining and the leaderboard (#591).
- A tenant admin changes their own account and those of riders, sponsors and moderators of their organisation, also in bulk; other accounts are for the global owner, who never belongs to an organisation. The audit log says when a password was changed. An e-mail belongs to one account whatever the case of its letters, and operators change their profile after the MFA code (#608).
- A password set by an administrator in the panel works for signing in and has to meet the password rules (#595).
- Signing in with Google opens the account with the same confirmed e-mail; Facebook keeps its own accounts. A new account whose name is taken gets another free name. Signing in this way never changes the rights of an account, so `GLOBAL_OWNER_EMAILS` is gone (#603).
- Replacing MFA that already works needs a session confirmed with MFA and the current code; nobody changes MFA while impersonating a user (#606).
- Telemetry writes one line in the log for a request, without the logging error that followed each of them; the address of the client is not written (#615).
- Approving a ride in the panel no longer ends with an error after the ride was already approved, and its GPX file is archived again. The first sign-in with Google or Facebook in the app no longer ends with an error: `DEFAULT_OAUTH_TENANT_ID` is a UUID and has no default. CI in the full mode runs every backend test file on PostGIS, and a test file that nothing runs stops it (#610).
- The server stores the altitude of a point when the phone knew it; 0 from older phones means "not known". The data export has it too. Run the telemetry migration (`python schema_bootstrap.py`, part of `home_lab.py up`) before the new version starts (#523).
- The GPX file of a ride has the recorded time of every point for 30 days after the ride, so training services can take it as a completed ride. Pauses, gaps and privacy zones split the track instead of being joined by a line. Points have their altitude when the phone knew it. Only the rider gets the times; the admin panel still gets the route without them (#517).
- Unhandled errors of the server (500) are written to the container log, with a traceback and without personal data (#532).
- CI: the Home lab checks also run when only `backend/activities/urls.py` changes, and the test of the published addresses is also a part of the required CI gate: a new address under `beta-feedback/` stops the merge (#579, #584).
- A ride whose points were sent again in new batches after an abrupt switch-off can be finished; a ride stuck on this finishes on the next retry. Gaps and differing content are still refused (#538).
- More accurate distance calculation around zones (#534).
- A ride in which the phone lost power, forgot points it had already sent and gave their numbers to new ones can be finished; a ride stuck on this finishes on the next retry. Deploy this version before the new app (#542).
- A point the phone sent again under a new number, after its queue was damaged, counts once in the route and the GPX file; before, the route went back over the same way. Gaps and differing content are still refused. Deploy this version before the app that renumbers points (#577).
- Feedback reports: checked fields, up to 4000 characters, 5 an hour for one person, and a report id so that a repeated sending makes one report. Diagnostics only from a fixed list. Reports are in the data export, go away with the account and 90 days after closing. A copy in a private GitHub repository is off by default (`FEEDBACK_GITHUB_ENABLED`). Run the migration (#557).
- Feedback reports: the number of the app update (`patch_number`), four more GPS error codes, and an unknown code no longer discards the other ones. The copy for GitHub hides positions, passwords and keys better, remembers its repository, and deleting takes every comment of the report. Run the migration (#557).
- Feedback reports: a copy for GitHub has at most 20,000 characters, and a copy that GitHub still refuses at the fifth attempt or later is given up; the report stays on the server (#557).
- The server can hand out signed fixes of the app to phones (#560). It is off by default, there is no fix on it, and the app does not ask yet. The server holds no key: it only passes on packages signed elsewhere, after checking the signature, the channel, the version and every file.
- The server also refuses a signed fix that phones would reject or silently take in another way: a certificate not made for signing code, a date in another form, a file without its extension or under a key that is not the hash of its content (#560).
- Home lab: "Send feedback" no longer answers 404 over the private address. The whole prefix is published, also the operators' list and closing, which require their role. A test compares every address the app uses with the published list (#557).

## v0.3.24-dev (2026-12-27) — Zapis jazdy po błędzie, prototyp (#973)

- Wersja 0.3.24-dev: zmienił się moduł `ride-notification` i łatki `expo-location` i `expo-updates`, więc zmiana wymaga nowego APK, a poprawki OTA z nowego kodu pasują dopiero do niego.

## v0.3.23-dev (2026-12-26) — Ekran nie gaśnie przy mapie (#719)

- Wersja 0.3.23-dev: aplikacja deklaruje `expo-keep-awake` 55.0.8 (#719, P7a). Biblioteka była już w budowie, więc dla użytkownika nic się nie zmienia; poprawki OTA z nowego kodu pasują dopiero do nowego APK.

## v0.3.22-dev (2026-12-26) — Odbiorca pozycji zostaje (#481)

- Aplikacja otwarta w chwili, gdy Android oddaje jej zdarzenie, zapisuje następne jazdy (#910). Domyka okno, które zostało w 0.3.21.
- Zmiana w części natywnej: łatki `expo-modules-core` i `expo-task-manager`. OTA pozostaje wyłączone.

## v0.3.21-dev (2026-12-25) — Puste jazdy (#481)

- Otwarcie aplikacji w trakcie wysyłki w tle nie wyłącza zapisu następnej jazdy (#910). Zostaje krótkie okno, gdy ekran powstaje, zanim ruszy kod JS.
- START i wznowienie po pauzie sprawdzają, czy lokalizacja telefonu jest włączona (#911).
- Ikona GPS jest zdrowa dopiero, gdy zapis dostał własną pozycję (#912).
- Bez zmian w części natywnej. OTA pozostaje wyłączone.

## v0.3.20-dev (2026-12-23) — Licencje open source (#800)

- W Ustawieniach jest ekran „Licencje open source”: biblioteki, czcionki i części natywne z pełnym tekstem licencji, bez internetu.
- Spis części natywnych powstaje z wtyczki Licensee (nic nigdzie nie wysyła) i ręcznej listy bibliotek C++; budowa APK zatrzymuje się, gdy biblioteka wydania nie jest na liście.
- Biblioteki Google (Play services, Install Referrer) nie są open source; spis podaje ich warunki i noty, które Google w nich dostarcza.
- Wysyłka jazdy w tle ponawia próbę, gdy aplikacja nie odbierze sygnału, zamiast uznać ją za udaną (#863).
- Po awarii ekranów aplikacja pyta o poprawkę dopiero, gdy wie, czy trwa jazda (poprawki pozostają wyłączone).

## v0.3.19-dev (2026-12-23) — Przerwa po cofniętym zegarze liczy uśpienie (#773)

### Dla Adama: co nowego od APK 0.3.18
- START bez zasięgu zaczyna jazdę na telefonie; numer jazdy dostaje z serwera, gdy sieć wróci (#796, #788). Gdy poprzednia jazda właśnie się kończy, START nie ucieka spod palca (#828).
- Po cofnięciu zegara telefonu czas jazdy i koniec liczy własny zegar jazdy, a przerwa liczy też uśpienie telefonu (#772, #773). Jazda nie ma już czasu 0 ani końca przed początkiem.
- Średnia prędkość odejmuje też drogę przebytą na postoju (#807). Pusta jazda bez czasu jazdy ma czas 0 (#809).
- Pauza w miejscu nie kasuje zaczętego podjazdu (#641). Przewyższenie jest oznaczone jako przybliżone (#645), a gdy wysokość była znana tylko na części trasy, pokazuje kreskę (#648).
- Jazda bez ani jednego punktu kończy się zamiast czekać w nieskończoność (#662). Po otwarciu bez zasięgu aplikacja nie wygląda już na wylogowaną (#674).
- Powiadomienie jazdy jest widoczne na ekranie blokady (#817).

### Znane ograniczenia tego APK
- Stara pozycja GPS podana po 5–8 s od Startu może wejść do jazdy i zepsuć dystans na początku (#780).
- Gdy zegar telefonu spieszy się o co najmniej 16 s, pauza lub zakończenie 2–5 s po Starcie może zgubić do ok. 40 m (#781).
- Po cofnięciu zegara może zginąć więcej punktów, gdy telefon poda starą pozycję (#787).
- Przewyższenie jest przybliżone; to nie jest pomiar z barometru.
- Poprawka czasu jazdy po cofnięciu zegara w pełni działa dopiero po wdrożeniu serwera z tą zmianą (#798).
- Zakończ jazdę (STOP) przed instalacją. Jazda nagrywana lub wstrzymana podczas aktualizacji pokaże kreskę zamiast przewyższenia.

### Mobile platform
- The time of a gap after the phone clock was set back counts the time the phone sleeps (#773): it is measured with Android `elapsedRealtime` (native, `RideNotification` module), not `performance.now`. Needs a native build.
- The ride time and the end of a ride come from the ride's own clock (#772): a phone clock set back by more than the ride is long no longer gives `ride_seconds` 0 and an end before the start, while the app runs and, after it was killed, on Android with the native clock. A restart of the phone is recognised only while the clock of the boot reads less than at the start of the ride; otherwise, with the clock still set back, the ride time can be 0 or wrong. A pause after a set-back no longer adds the set-back time to the stops. The server saves no negative duration. Needs deploying to the home server (with Adam's consent).
- Moved the numeric app/runtime boundary to `0.3.19` because the native module `RideNotification` gained `elapsedRealtimeMs` (runtime boundary guard).
- A ride may be numbered only on the phone (#788): points, finish and route go to the server under its number, asked for where they leave the phone, once and without a second ride or point.
- A ride can be started without coverage (#796): when the server cannot be asked, START begins the ride on the phone under its own number and the server numbers it when the network returns (one ride, every point once, also after a restart, with two rides in a row, after a change of account and from the background delivery). The GPS screen shows rides waiting for a number, History does not open them, and the copies of a damaged ride table go with sign-out. A refusal of the server still stops START.
- The ride details show the elevation gain, the same as in the summary, as "about 103 m". When it is not known, as in rides saved earlier, there is a dash and a screen reader says "no data" (#638).
- When the phone knew the altitude on less than 90% of the distance of a ride, the elevation gain is a dash instead of a number (#648). After a pause on the spot a clear change of the GPS altitude level is not counted as a climb, and one wrong altitude at a pause changes nothing; small or noisy changes of the level may still count (#641).
- A ride without a single recorded point ends by itself instead of waiting to be sent forever, also one left by an older version. The server ends it only when the phone says that nothing was recorded and the server has no point of it either (#443).
- The summary tells about its own ride: another ride that still waits no longer keeps it at "waiting" (#443).
- Opened without coverage, the app no longer looks signed out: Today opens for the last signed-in account and says when a ride waits to be sent.

### Ride notification
- Powiadomienie o trwającej jeździe nie jest już „ciche”, więc telefon nie ma powodu chować go na ekranie blokady; nadal bez dźwięku i wibracji. Przy Starcie aplikacja prosi o zgodę na powiadomienia, jeśli jej nie ma; odmowa nie blokuje jazdy. Kto wcześniej wyłączył powiadomienie jazdy, zobaczy je znowu (to nowy kanał). Ustawienia telefonu (np. Xiaomi) nadal mogą je ukryć.

### Rides
- Pusta jazda bez żadnej pozycji, domknięta później przez aplikację bez czasu jazdy, ma w historii czas 0, a nie czas od startu do domknięcia (uzupełnienie #662). Do wdrożenia na serwerze.

### Ride screen
- „Rozpocznij zapis” naciśnięty w chwili, gdy poprzednia jazda właśnie się wysłała, zaczyna jazdę. Wcześniej znikał komunikat o niewysłanej jeździe, przyciski przeskakiwały i dotknięcie trafiało w „Wróć do Dzisiaj”, więc jazda nie była zapisywana. Przyciski nie przesuwają się też, gdy uda się „Wyślij teraz” (#828).
- Średnia prędkość na ekranie jazdy i w podsumowaniu nie jest już zawyżona przy wolnej jeździe i tuż po Starcie: z postojem odpada teraz także droga policzona w jego czasie, a trwająca cisza liczy się jako postój dopiero od 15 s. Dystans, czas jazdy i zapis trasy bez zmian.

### Server
- A ride start is found by the moment it names (#788): the burst mode of event rides no longer hands back an open ride for a start with another `start_time`, and a start queued after a 429 gets the same request identity as the API. Needs deploying to the home server (with Adam's consent).
- Start identity (#788) compares `start_time` as an instant in UTC (the repeated hour at the end of daylight saving time no longer gives `idempotency_conflict`), a queued start takes the canonical sport type, and a replay of an already ended ride does not take the active-session slot. The app asks about a refused ride daily after five refusals (and after an update), "Send now" resets the count, 401 is not a refusal, and an unreadable ride table or a missing owner no longer blocks a ride start. Needs deploying to the home server (with Adam's consent).

## v0.3.18-dev (2026-12-22) — Jasność na ekranie jazdy (#704)

### Dla Adama: co nowego od APK 0.3.16
- Jazda zakończona bez zasięgu wysyła się sama, gdy sieć wróci, także przy zamkniętej aplikacji i po restarcie telefonu (#758).
- Średnia na ekranie jazdy i w podsumowaniu nie liczy postojów bez pauzy (światła, odpoczynek). Dystans i czas jazdy bez zmian. Historia pokazuje „Śr. z postojami” (#779).
- Średnia pokazuje „—” przez pierwsze 60 s i 200 m, a prędkość szybciej spada do zera, gdy stoisz (#701).
- Mniej starych pozycji GPS liczonych na starcie jako droga (#701). Nie wszystkie przypadki: patrz niżej.
- Zapis jazdy trwa, gdy zegar telefonu się cofnie (#696). Nadal nie zmieniaj godziny ręcznie (patrz niżej).
- Na ekranie jazdy jest przycisk ze słońcem: przytrzymaj, żeby ustawić jasność lub „Auto”. Po jeździe telefon wraca do swojej jasności (#704).
- Nowy obrazek na ekranie powitalnym.

### Znane ograniczenia tego APK
- **Nie zmieniaj ręcznie godziny w telefonie podczas jazdy.** Po cofnięciu zegara jazda może mieć czas 0 i koniec wcześniejszy niż początek (#772).
- Stara pozycja GPS podana po 5–8 s od Startu może wejść do jazdy i zepsuć dystans na początku (#780).
- Gdy zegar telefonu spieszy się o co najmniej 16 s, pauza lub zakończenie 2–5 s po Starcie może zgubić do ok. 40 m (#781).
- Po cofnięciu zegara może zginąć więcej punktów, gdy telefon poda starą pozycję (#787).
- Przewyższenia: bez zmian.
- Ekran blokady (punkt 220): bez zmian.

### Mobile platform
- The ride screen has a sun button next to “Pause” and “End” (Android): held, it opens a brightness slider with “Auto”. It changes only the 4VELO window, needs no permission and gives the phone its brightness back after the ride, on leaving the screen and in the background. It needs a new APK (#704).
- Moved the numeric app/runtime boundary to `0.3.18` because the native dependency `expo-brightness` was added (runtime boundary guard).

## v0.3.17-dev (2026-12-21) — Wysyłka bez otwartej aplikacji (#758)

### Mobile platform
- Android: a ride ended without coverage is sent by itself once the network is back, also with the screen off, after the app was killed and after the phone restarted; before, it waited until the app was opened. Android's WorkManager (`androidx.work`) starts the sending; the app confirms the stored session and uses the same queue, so nothing is sent twice. A failed try comes back after 1, 2, 5 and then every 15 minutes, for up to 7 days (#758).
- Moved the numeric app/runtime boundary to `0.3.17` because `mobile/modules/ride-delivery` was added (runtime boundary guard).

## v0.3.16-dev (2026-12-20) — Wysyłka po powrocie sieci (#649)

### Mobile platform
- Android: after the network came back, a ride could stay on the phone until the app was restarted, because every attempt went into the same dead connection. Such a connection now closes by itself within 40 s and the next attempt opens a new one (#649).
- Moved the numeric app/runtime boundary to `0.3.16` because `mobile/modules/ride-notification` changed (runtime boundary guard).

## v0.3.15-dev (2026-12-20) — Powiadomienie po STOP (#576)

### Mobile platform
- Android: "ride in progress" no longer stays in the notification shade after STOP. It could stay when GPS went off just as the app was writing to the notification; now GPS goes off only when the app has finished writing, after 300 ms at the latest (#576).
- Moved the numeric app/runtime boundary to `0.3.15` because `mobile/modules/ride-notification` changed (runtime boundary guard).

## v0.3.14-dev (2026-12-20) — Numer budowy w aplikacji (#555)

### Mobile platform
- Settings have a section "About the app" with the version, the build number and the short SHA of the code; a tap copies them for a report. There is a place for the number of a patch, "none" for now (#555).
- The app no longer restarts by itself or covers the screen when a patch is downloaded. It only says that there is one; "Install now" downloads it and restarts, never during a ride, and it can be reached before signing in and from the crash screen. Patches stay switched off in the driving APK, and a build without a channel takes none (#560).
- When the screens crash during a ride, "End and save the ride" stands on the crash screen: hold it like the usual "End". The end is recorded on the phone first, also offline and with nobody signed in; the ride is sent later by the account that started it. Until then an open ride held a patch back (#560).
- The same button is on the entry screens when nobody is signed in and a ride that was not ended lies on the phone. The crash screen shows a short error code instead of a technical text (#560).
- "Ending the ride…" and a failed save stay visible when the rider goes to another entry screen, and a hold that was too short after a failed save says again what to do. The note above the button is shorter, the password field keeps its "Show" label inside at 200 % text, and the restart into a patch says "Restarting the app…" (#560).
- In "About the app" the word "Copied" goes away after three seconds, and a patch on a build without a number is copied in words (#560).
- Every driving APK has a higher Android `versionCode` than the one before: the number of its workflow run. Earlier ones all had 1, so a new APK still installs over them. The build fails when the number in the config or in the finished APK is different (#555).
- Moved the numeric app/runtime boundary to `0.3.14` because `mobile/app.config.js` changed (runtime boundary guard).

## v0.3.13-dev (2026-12-20) — Liczby na ekranie blokady (#510)

### Mobile platform
- Android: the ride time, distance and speed are in the notification on the lock screen, in the one that was there before. The speed becomes "—" after 15 s without a new position; after a minute it says since when there is none. It disappears during a pause, as before (#510).
- Moved the numeric app/runtime boundary to `0.3.13` because the app has its first own native module (`mobile/modules/ride-notification`); the CI guards now watch that directory (#510).

## v0.3.12-dev (2026-12-19) — Android 10 jako minimum (#513)

### Mobile platform
- The app needs Android 10 or newer (`minSdkVersion` 29, before 24). CI checks it in the built APK.
- Moved the numeric app/runtime boundary to `0.3.12` because `mobile/app.config.js` changed (runtime boundary guard).

## v0.3.11-dev (2026-12-19) — Nowy wygląd wejścia (WEJSCIE-01, #470)

### Mobile platform
- New launcher icon (adaptive, variant A "Czwórka"), system splash with the 4VELO logo on ivory, and Instrument Sans embedded in the build.
- One loading screen (boot and update download) and a translated crash screen replace "Cyklo-Quest" and "CRITICAL ERROR".
- Welcome, sign-in, registration and onboarding have the ALPINE IVORY look behind the existing presentation switch; the sign-in, session and onboarding logic is unchanged.
- ALPINE IVORY is the default look: entry screens and Start. A look chosen in Settings stays in force; the ride screen keeps the old look until the first ride with the new one.
- Google and Facebook sign-in is hidden unless the build sets `EXPO_PUBLIC_SOCIAL_LOGIN=true`.
- Onboarding no longer goes blank on a phone with system animations switched off: the panels of the old look have no entrance animation.
- Moved the numeric app/runtime boundary to `0.3.11` because `mobile/app.config.js` changed (runtime boundary guard).

## v0.3.10-dev (2026-12-18) — Driving APK hardening

### Mobile platform
- `mobile/app.config.js`: release guard rejects ambiguous/normalized-local hosts (`127.2`, `%31%32%37.0.0.2`, IP notations); added endpoint role probes in `apiClient.ts` / `gpsTelemetryUrl.ts` for the Driving APK build check.
- Moved the numeric app/runtime boundary to `0.3.10` because `mobile/app.config.js` changed (runtime boundary guard).

## v0.3.9-dev (2026-12-18) — Expo SDK 55 patch alignment

### Mobile platform
- Aligned `expo` (`~55.0.32`), `expo-dev-client` (`~55.0.41`), `expo-location` (`~55.1.15`) and `expo-sharing` (`~55.0.25`) with `expo install --check`.
- Moved the numeric app/runtime boundary to `0.3.9` because these are native-runtime dependencies and Expo uses `runtimeVersion.policy = appVersion`.


## v0.3.8-dev (2026-09-29) — Expo SDK 55 compatibility refresh

### Mobile platform
- Aligned `expo-updates` with the current Expo SDK 55 compatibility requirement (`~55.0.33`).
- Moved the numeric app/runtime boundary to `0.3.8` because `expo-updates` is a native-runtime dependency and Expo uses `runtimeVersion.policy = appVersion`.
- Extended the repository minimum-release-age exception to accept the required `expo-updates@55.0.33` patch alongside the previous `55.0.32` boundary.


## v0.3.7-dev (2026-09-28) — MapLibre native runtime boundary

### Mobile platform
- Updated `@maplibre/maplibre-react-native` from 11.3.4 to 11.4.0.
- Adopted MapLibre Native 13.6.1 on Android and 6.31.0 on iOS through the React Native binding update.
- Moved the numeric app/runtime boundary to `0.3.7` because MapLibre is a native-runtime dependency and Expo uses `runtimeVersion.policy = appVersion`.


## v0.3.6-dev (2026-09-28) — Expo SDK 55 native compatibility boundary

### Mobile platform
- Aligned `expo-updates` with the Expo SDK 55 compatibility requirement (`~55.0.32`).
- Moved the numeric app/runtime boundary to `0.3.6` because `expo-updates` is a native-runtime dependency and Expo uses `runtimeVersion.policy = appVersion`.
- Preserved the repository supply-chain minimum-release-age policy with an exact exception for the newly required `expo-updates@55.0.32` patch.


## v0.3.5-dev (2026-09-27) — Exact-SHA mobile runtime acceptance

### Mobile release engineering
- Hardened the Android runtime-acceptance artifact so GitHub Actions checks out and builds the exact pull-request HEAD instead of the synthetic merge ref.
- Disabled Expo OTA updates only for the dedicated runtime-acceptance build, ensuring emulator evidence executes the JavaScript bundle embedded in the APK.
- Added fail-closed provenance checks for built/source SHA parity, deterministic vision fixtures, runtime-acceptance mode, production bundling, and clean app state before screenshots.

## v0.3.4-dev (2026-09-20) — Mobile native runtime boundary

### Mobile platform
- Bumped the numeric product/app version from `0.3.3` to `0.3.4` before adopting the MMKV v4 + Nitro native runtime, so Expo `runtimeVersion.policy = appVersion` cannot target existing 0.3.3 native binaries with incompatible OTA JavaScript.
- MMKV v4 migration keeps the existing storage IDs and encrypted GPS key semantics behind the centralized storage adapter.

### Release engineering
- Added repository-root `version.json` as the product version source of truth.
- Aligned root/mobile/admin package labels to the product SemVer label while Expo uses the numeric store version.
- Switched EAS native build identifiers to remote ownership with production auto-increment.
- Added CI checks that reject version drift, stale root Expo configuration, and release tags that do not match the stable product version.

### Takeover hardening
- Made demo seeding opt-in (`RUN_DEMO_SEED=1`) instead of running it on every backend container start.
- Removed built-in weak admin passwords and stopped seed data from resetting existing owner credentials.
- Added `docs/PROJECT_TAKEOVER.md` and a dated takeover baseline report.
- Restored documentation link/OpenAPI drift gates and aligned the admin lint configuration with the current non-React-Compiler build.

### Documentation
- Reorganized `docs/`: [operations/](./docs/operations/) runbooks (simulator, BRouter, mobile), [reports/](./docs/reports/) for audit snapshots, [MAINTENANCE.md](./docs/MAINTENANCE.md) inventory.
- [API.md](./docs/API.md): Admin simulator endpoints (batch, live, reset, disk-audit, 409 examples).
- [GETTING_STARTED.md](./docs/GETTING_STARTED.md), [INSTALLATION.md](./docs/INSTALLATION.md): BRouter + celery_worker_simulation.
- [ARCHITECTURE.md](./docs/ARCHITECTURE.md), [architecture_c4.md](./docs/diagrams/architecture_c4.md): BRouter on production.
- [ADR-010](./docs/adr/010-simulator-redis-celery.md): Redis + Celery simulation queue.
- [product/FAQ.md](./docs/product/FAQ.md): 4VELO branding, GPS recovery FAQ.
- [CONTRIBUTING.md](./CONTRIBUTING.md), CI [ci.yml](./.github/workflows/ci.yml), `scripts/check_docs_links.py`.
- [DEPLOYMENT.md](./docs/DEPLOYMENT.md) BRouter step; [admin/README.md](docs/admin/README.md) Live Map; RBAC RoleGuard cleanup.

### Fixed (application — recent)
- Block live sim until batch completes; BRouter snap retries; Live Map markers at all zoom levels.

## v0.3.3-dev (2026-05-16) — Audit System + Integration Sprint

### Added
- **Audit System (Phase A)**: 8 static audit scripts + 2 Playwright E2E tests. Covers route parity, dead screens, mobile parity, API gaps, RBAC consistency, redirect chains, env variable drift, dead imports. CI job `audit` in `ci.yml`. Run via `npm run audit:all`.
- **12 new admin routes**: Departments, DepartmentUsers (`/departments/:id/users`), EventsManager, SponsorshipAnalytics, RewardsVouchers, BetaFeedback, ExportCenter, LeaderboardManager, RbacManager, ApiPlayground, FeatureFlags, DepartmentAnalyticsPage
- **4 new dashboard subcomponents**: ActivityTimeline, AuditLog, TrendAnalysis, SystemHealth — embedded in Dashboard for GLOBAL_OWNER
- **Missing rewards migration**: `rewards/migrations/0001_initial.py` — creates Sponsor, VoucherPool, Voucher, PointsLedger tables
- **22 new env keys**: EXPO_PUBLIC_*, DEEPSEEK_*, GEMINI_*, TRACCAR_USER/PASS, ML_RETRAIN_*, GLOBAL_OWNER_*, ADMIN_*, ALLOWED_HOSTS, DATABASE_URL, TOKEN_ENCRYPTION_KEY, DJANGO_SUPERUSER_*, DEPARTMENTS_ENABLED

### Fixed
- **5 dead sidebar links**: departments, analytics/events, analytics/sponsorship, analytics/vouchers, analytics/feedback — all now routed
- **4 RBAC mismatches**: sidebar roles not matching PermissionGuard permissions. Fixed by restricting sidebar roles (Option A: restrictive). Departments → removed TENANT_MODERATOR. AntiCheat → removed TENANT_ADMIN. Analytics/sponsorship+vouchers → GLOBAL_OWNER only.
- **Double department URL prefix**: `department_urls.py` router had `r'departments'` while parent include already prefixes `api/users/departments/`. Changed to `r''`. Endpoint tree/users/assign/remove now accessible.
- **3 `.map is not a function` crashes**: Users.tsx departments fetch, Departments.tsx both fetches — added `Array.isArray()` guards
- **3 backend 500 errors**: TelemetryConfigView.post() — `get_redis()` without try-catch. sponsor_stats_view — DB ProgrammingError (no migrations). 4 Matrix E2EE endpoints — `get_redis()` + `json.loads()` without try-catch.
- **Celery Beat SchedulingError**: `recalculate_city_leaderboard` missing `city_id` arg. Task now accepts optional param, iterates all cities when empty.
- **MapLibre unmount crash**: `Invalid type: container` — dynamic import resolved after component unmount. Added cancelled flag guard.
- **Catch-all redirect false positive**: audit-redirects.ts now recognizes separate `<Routes>` auth branches.

### Changed
- **Screen count**: 39 → **46 total** (30 admin routable + 16 mobile). 0 orphans, 0 dead links, 0 RBAC mismatches.
- **API coverage**: 20 unique FE endpoints → all matched to BE. 82 BE endpoints total. Departments endpoints fully functional.
- **.env.example**: Reorganized sections, added 22 missing keys, removed duplicates.
- **Audit report added**: `docs/reports/AUDIT_REPORT_2026-05-16.md` — comprehensive audit results post-fix.

## v0.3.2-dev (2026-05-15) — Admin Dashboard World-Class Redesign

### Added
- **Design System**: Complete CSS token system (80+ variables) with full dark mode in `globals.css`
- **StatCard Component**: New reusable KPI card with Framer Motion staggered animations, trend indicators (up/down/flat), 8 gradient colour variants, skeleton loading states
- **PageHeader Enhancements**: Gradient title support, breadcrumbs slot, improved typography
- **Admin Docs**: `docs/admin/README.md` — comprehensive documentation of design system, architecture, component API

### Changed
- **Brand Color**: Switched primary from blue to indigo (`#6366F1 → #8B5CF6` gradient)
- **Sidebar (Layout.tsx)**: Collapsible (260px ↔ 72px) with grouped navigation (Overview/Management/Operations/System), active accent bar, dark mode toggle, user profile card with gradient avatar, state persisted in localStorage
- **Dashboard (Dashboard.tsx)**: Personalized time-of-day greeting, staggered card animations, skeleton loading, health badges (Healthy/Review/Critical), quick stats grid (verified/pending/kcal), animated tenant table rows
- **Login Page (LoginPage.tsx)**: Split-screen premium design — gradient branding panel with hero text + feature bullets + decorative blobs on left, animated form card on right, animated error messages with AnimatePresence
- **Theme (index.ts)**: Refined Mantine overrides for Card, Table, Modal, Drawer, Tooltip, Notification, Menu, Progress — all using CSS variables
- **App.tsx**: `defaultColorScheme="auto"` for OS-preference-based dark mode

### Removed
- Unused `VariantColorsResolver` import from theme config
- Redundant CSS import ordering (moved Google Fonts @import to top of globals.css)

## v0.3.1-dev (2026-05-10) â€” Rebranding to 4VELO + Crash Fixes

### Fixed
- **Root cause of `Property 'C' doesn't exist` crash**: `CityHubScreen.tsx` and `ActivityDetailScreen.tsx` had `C.onBackground` at module-level (outside component) â†’ TypeError during `loadModuleImplementation`
- **StyleSheet imports**: All 13 screens â€” `StyleSheet` now imported from `react-native-unistyles` (supports `(theme) => {}` callback). React Native's `StyleSheet.create()` does not support callbacks.
- **App.tsx**: `useStyles()` hook moved from `renderAuthUI()` (regular function) to component level â€” React hooks must be called at component top-level
- **OnboardingScreen.tsx**: Removed unused `StyleSheet` import from `react-native`
- **ThemeService.tsx**: All fallback values corrected from `'octopath'`/`'solar'` to `'stitch'` (the only registered theme)
- **App.tsx ErrorBoundary**: Safe color extraction with try-catch and hardcoded fallback colors

## v0.3.1-dev (2026-05-10) â€” Rebranding to 4VELO

### Changed
- **Rebranding**: Project renamed from "SPORT" to **4VELO** across the entire stack
- **Branding**: Logo SVGs updated to display "4VELO"
- **Mobile**: App display name changed to "4VELO" (visible on home screen), splash screen, login title, notification titles all updated
- **Admin**: Product name changed to "4VELO Owner OS", all UI labels updated
- **Backend**: API title, project name, email templates all updated
- **Docker**: All container names prefixed with `4velo_` instead of `sport_`
- **Documentation**: README, CHARTER, CHANGELOG header, HANDOVER, design docs updated

### Fixed
- **EAS Build**: Reverted Android package name to `com.sport.athlete` to maintain Firebase `google-services.json` compatibility

## v0.3.0-dev (2026-05-06) â€” STITCH Mobile Redesign Begins

### Security â€” Phase A Audit
- **Dependency scan**: 0 CVEs in backend (pip-audit) and admin (npm audit); 5 LOW in mobile test deps only
- **SAST (Bandit)**: 5 MEDIUM findings â€” all missing timeouts in wearables.py â†’ **ALL FIXED**
- **Secret scanning**: 0 API key leaks (detect-secrets + manual regex)
- **Config hardening**: CORS restricted to whitelist (was `CORS_ALLOW_ALL_ORIGINS=True`), DRF rate limiting added (anon 30/min, user 300/min, login 5/min), 5Ă— `timeout=` added to Strava/Garmin API calls
- **Report**: `reports/PHASE_A_REPORT.md`

### Docs â€” Mobile Design SSOT
- **Renamed**: `docs/DESIGN.md` â†’ `docs/designmobile.md` â€” updated Section 10 with 15 STITCH screen design decisions extracted from HTML mockups
- **New**: `plans/screen-architecture-plan.md` â€” 4-tab navigation (RIDE, COMPETE, EXPLORE, PROFILE) + Settings stack, Expo Router structure
- **New**: `plans/security-audit-plan.md` â€” 3-phase security strategy (A: static audit, B: code review, C: full pentest)
- **Cleanup**: Removed 14 superseded V3.0 mobile design files (VISUAL_MANIFESTO.md, MOBILE_UI_PLAN.md, AUDIT_V3_MOBILE_REPORT.md, old mockups, debug screenshots)

### Mobile â€” STITCH Phase 1 Screens (P0)
- **RideDashboardScreen**: Pre-ride landing with hero card (active ride / idle states), metric tiles grid, weekly load bar chart
- **RideSummaryScreen**: Post-ride celebration â€” achievement badge, S/A/B/C/D rank, stats bento, elevation progress bar, BACK TO HUB CTA
- **CityHubScreen**: City competition dashboard â€” City of the Week banner, City Wars VS bar, local leaderboard, nearby quests
- **ActivityDetailScreen**: Ride deep-dive â€” header info card, stats bento, route map placeholder, achievements carousel, performance chart, Share/Download FIT buttons
- **ActiveRideHUDScreen**: Pending â€” refactor of existing TrackingScreen

### Mobile â€” Technical Debt & Refactoring
- **Absolute Unistyles Refactoring**: Eliminated the static `const C = stitchTheme.colors` anti-pattern across all 16 screens. Implemented dynamic `StyleSheet.create(theme => ...)` and `useStyles()` hooks ensuring instant theme reactivity and fixing state propagation issues.
- **Dead Code Elimination**: Removed deprecated screens (`TrackingScreen.tsx`, `ProfileScreen.tsx`, `RewardsScreen.tsx`, `LeaderboardScreen.tsx`, `ActivitiesScreen.tsx`) that were superseded by STITCH Phase 1 screens.
- **Docs Cleanup**: Removed duplicate `docs/design_mobile.md`.

---

## v0.2.0-rc.1 (2026-05-03) â€” Release Candidate

### Added â€” Phase 1: Real Data
- **Admin stats endpoint** (`/api/activities/admin/stats/`) â€” per-tenant breakdown (users, activities, distance_km, verified_pct), new users/activities last 7d, verification stats
- **Seed 55+ demo activities** (`python manage.py seed_activities`) â€” realistic GPS LineString tracks (loop & out-and-back), mixed verification scores (60% verified, 25% suspicious, 15% rejected), 6 POIs, 13 vouchers across 10 athletes in 2 tenants

### Added â€” Phase 2: Flows That Work
- **User management** â€” `POST /api/users/create/`, `DELETE /api/users/<id>/delete/` with role+tenant selection, audit-logged
- **Invitation flow** â€” `POST /api/users/invitation/` generates temp credentials + sends email via SendGrid
- **Activity moderation** â€” `POST /api/activities/admin/approve/<id>/`, `POST /api/activities/admin/reject/<id>/`
- **Admin Users page** â€” Create/Delete/Invite modals with role selector and tenant picker, functional delete with confirmation
- **WhiteLabel engine** â€” Fixed API URL, added success/error notifications, auto-loads current branding on mount
- **POI markers** on MapLibre map with `CircleLayer` (theme-aware colors)
- **Leaderboard fix** â€” correctly extracts `.leaderboard` array from API response envelope
- **Role normalization** â€” `IsAdminRole` uses `GLOBAL_OWNER`/`TENANT_ADMIN`/`TENANT_MODERATOR` (matching DB values)

### Added â€” Phase 3: Game Vibe
- **TrackingScreen redesign** â€” map 90%+ screen height, HUD auto-hides after 3s (tap to restore), Metal Slug industrial border (2px black + 1px gold inner), Octopath vignette gradient on map edges, spring animations (damping 14, stiffness 100)
- **GameHUD component** â€” score-style jumping digits for distance, pace/speed/HR/elapsed metrics, semi-transparent black background with gold border
- **Quest Log (ActivitiesScreen)** â€” S/A/B/C/D verification grade badges, "MISSION" terminology, pixel-art loading states
- **Item Shop (RewardsScreen)** â€” "BUY" button theme, AthleteSprite loading/empty states, XP guidance text
- **Tab bar** â€” replaced lucide-react-native icons with generated pixel-art PNGs (nav_home, nav_history, nav_ranking, nav_rewards, nav_profile)
- **Beta Feedback** â€” `BetaFeedback` model + `POST /api/activities/beta-feedback/`, `GET .../list/`, `POST .../<id>/resolve/`
- **11 pixel-art assets specified** â€” timer, pace, distance, shield badge, S/A grades, 4 border corners, mission start button (Metal Slug style)

### Added â€” Phase 4-5: Strava & Garmin
- **StravaService** â€” `get_status()`, full token refresh, activity sync with activity-type mapping (`Ride`â†’`BIKE`, `Run`â†’`RUN`, `Walk`â†’`WALK`)
- **GarminService** â€” full OAuth2 implementation (`get_auth_url`, `exchange_code`, `refresh_token`, `sync_activities`), Garmin Connect API integration
- **Wearable status endpoint** â€” `GET /api/activities/wearables/sync/` returns `{strava, garmin}` connection status
- **Mobile ProfileScreen** â€” real CONNECT/SYNC buttons replacing "COMING SOON" stubs, status display with last sync timestamp, `Linking.openURL` for OAuth flow

### Added â€” Phase 6: Infrastructure
- **EmailService (SendGrid)** â€” `send_password_reset()`, `send_invitation()`, `send_beta_acknowledgment()` with HD-2D themed HTML templates
- **Password reset** â€” `POST /api/users/password/reset/` (request token), `POST /api/users/password/reset/confirm/` (apply new password)
- **Nginx production config** â€” `infrastructure/nginx/conf.d/default.conf` with `/api/` â†’ backend, `/ws/` â†’ telemetry, `/` â†’ admin
- **Railway deployment configs** â€” `backend/`, `admin/`, `telemetry/railway.json`

### Added â€” Phase 7: Polish & Stability
- **Bridgeless (New Architecture)** â€” `newArchEnabled: true` in `app.config.js`
- **Global error handling** â€” admin API client 401â†’logout, 403/5xxâ†’Mantine notifications, mobile Alert.alert wrapping
- **Admin panel full redesign** â€” stripped sci-fi cyberpunk (Taskbar, WinWindow, fake CPU stats, GOD_MODE), replaced with clean Windows 11 professional theme (AppShell sidebar, PageHeader, unified Card+withBorder, slate/blue palette). Removed DesignerProvider, GlobalLoader, TenantLoader, InstanceWizard (6 dead files). Net: â’1400 lines.
- **DB performance indexes** â€” `activities_activity`: `tenant+is_verified`, `tenant+created_at`, `user+tenant`
- **Citus sharding** â€” ready-to-use: `apply_citus_sharding()`, `add_citus_worker()`, `rebalance_shards()`, 4 distributed + 6 reference tables

### Fixed
- `IsAdminRole` properly reads `GLOBAL_OWNER`/`TENANT_ADMIN`/`TENANT_MODERATOR` (was `GLOBAL_ADMIN`/`OWNER`/`LOCAL_MODERATOR`)
- `new_users_today` now shows actual today count (was copying `total_users`)
- WhiteLabel API URL double-`/api` prefix bug in `handleDeploy` fixed
- Activity queryset `tenant_id` filter in `TenantActivityListView` (was filtering by `user__tenant_id`)
- Leaderboard mobile response unwrapping â€” extracts `.leaderboard` array from envelope

### Known Issues
- 11 pixel-art assets listed in `docs/ASSET_MANIFEST.json` need manual generation (PNG, 32Ă—32, Metal Slug style)
- Seed data must be run manually on Railway: `python manage.py seed_activities --clear`
- `@tremor/react` peer dependency conflict (React 19 vs React 18) â€” workaround: `--legacy-peer-deps`
- Garmin OAuth fallback uses mock token when `GARMIN_CLIENT_ID` is unset (demo mode)

---

## v0.1.0-beta.1 (2026-04-30) â€” Closed Beta

### Added
- **LLM-Powered Avatar Trainer** (`LlmCoachService`)
  - Dynamic, personality-driven coaching messages (Drill Sergeant / Motivator / Analyst)
  - OpenAI-compatible API via backend proxy (API key never leaves the server)
  - Circuit breaker (3 consecutive failures â†’ 60s fallback)
  - Response cache per session with per-trigger-type keys
  - Rate limiting (max 1 call per 15s per trigger type)
  - Timeout handling (5s) with 1 retry
  - Graceful fallback to static Polish templates on any LLM failure
  - Firebase Crashlytics monitoring: P95 (>450ms) and P99 (>1900ms) latency tracking

- **System Intelligence AI** (Admin Dashboard)
  - Real-time LLM-powered analytical insights (Integrity Alerts, Growth Insights, Global Strategy)
  - Configurable model (default: gpt-4o) via `VITE_LLM_MODEL`
  - Static demo data fallback when LLM is unavailable

- **Backend LLM Proxy** (`/api/llm/proxy/`)
  - Routes mobile LLM requests through the server â€” API key stays server-side
  - CSRF-exempt, CORS-enabled, JSON-only endpoint

- **Test Suite** (40+ tests across 6 files)
  - `LlmCoachService.test.ts` â€” caching, circuit breaker, rate limiting, timeout, Polish, personality consistency
  - `AvatarTrainerService.test.ts` â€” session lifecycle, all 9 trigger categories, template variables, fallback
  - `TriggerEngine.test.ts` â€” priority queue, FIFO, deduplication, cooldown, auto-dismiss
  - `Integration.test.ts` â€” AvatarTrainerService + TriggerEngine end-to-end flow
  - `PopUpDialog.test.ts` â€” maxWidth 220, typewriter 40ms/char, sprites, animations, Solar Mode

### Fixed
- TypeScript compilation â€” `TriggerCategory` naming collision between `LlmCoachService` and `TriggerEngine` resolved
- TypeScript errors in `LeaderboardScreen`, `RewardsScreen`, `TrackingScreen` fixed
- `RewardsScreen` missing `View` import from tamagui
- Firebase Crashlytics â€” now conditionally initializes on native platforms

### Changed
- Version bumped to 0.1.0-beta.1 across all components
- `AvatarTrainerService` refactored: synchronous â†’ async LLM-first dispatch with pending-trigger deduplication
- `dev.ps1` build tags updated from v2.1 to v0.1.0-beta.1
- `docker-compose.yml` â€” added LLM env args (`VITE_LLM_API_KEY`, `VITE_LLM_API_URL`, `VITE_LLM_MODEL`) to admin services

### Known Issues
- `@tremor/react` peer dependency conflict (React 19 vs React 18) â€” workaround: `--legacy-peer-deps`
- GPS spoofing detection still relies on pre-LLM heuristics (ML model pending)

---

## Previous Versions
*(v1.0.0 through pre-beta) â€” development builds prior to closed beta 0.1.0*
