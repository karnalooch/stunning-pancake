# Runbook — mobile (build, release, odporność danych)


| | |
|--|--|
| **Status** | ✅ Active |
| **Owner role** | Documentation maintainer |
| **Last reviewed** | 2026-09-30 |
| **Audience** | See canonical document |
| **lang** | pl |
| **translation** | [English](../../en/operations/MOBILE.md) |
| **translation_status** | reviewed |
| **translation_reviewed** | 2026-09-29 |
| **canonical_path** | docs/pl/operations/MOBILE.md |

---

| | |
|--|--|
| **Status** | ✅ Active |
| **Owner role** | Mobile Lead |
| **Last reviewed** | 2026-09-30 |
| **Cel** | Zbudować i wydać aplikację React Native/Expo oraz obsłużyć awarie GPS/telemetrii w polu. |
| **Audience** | Mobile Lead, Platform Operator (env), QA |
| **Architektura warstw GPS** | [DATA_RESILIENCE.md](../../DATA_RESILIENCE.md) |
| **Kod** | `mobile/src/services/GpsSyncManager.ts`, `gpsSyncStorage.ts`, `App.tsx` |

---

## Wymagania wstępne

| Wymaganie | Uwagi |
|-----------|--------|
| Node.js / pnpm | Node.js 24.21.0 LTS + pnpm 12.4.2 (toolchain root monorepo) |
| EAS CLI | Używaj przypiętego w repo `eas-cli@24.7.0` przez skrypty `pnpm --dir mobile ...`; instalacja globalna nie jest potrzebna. |
| Konto Expo | Dostęp do projektu EAS |
| Telefon z Androidem | Android 10 lub nowszy (`minSdkVersion` 29 w `mobile/app.config.js`). Na starszym aplikacja się nie zainstaluje. CI sprawdza to w zbudowanym APK |
| Env | Tylko **publiczne** prefiksy `EXPO_PUBLIC_*` (bez sekretów w repo) |

---

## Kanoniczny preflight Android/Windows i bootstrap nowego komputera

`scripts/android-env.ps1` jest jedynym resolverem Android SDK/JDK dla lokalnych narzędzi Windows. `scripts/android-preflight.ps1` jest nad nim warstwą fail-closed. Preflight **nie buduje ani nie instaluje APK**.

Na nowo przygotowanym komputerze Windows:

1. Zainstaluj toolchain repo: Node.js **24.21.0**, pnpm **12.4.2**, Git, Android Studio z JDK 17/JBR, Android SDK Platform Tools i obraz emulatora, jeśli jest potrzebny.
2. Sklonuj repo do rozsądnie krótkiej ścieżki i uruchom sprawdzenie samego toolchainu:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/android-preflight.ps1 -ToolchainOnly
```

3. Usuń każdy zgłoszony konflikt SDK/ADB. `ANDROID_SDK_ROOT`, `ANDROID_HOME`, `adb.exe` z PATH i uruchomiony serwer adb muszą wskazywać ten sam SDK.
4. Uruchom dokładnie jeden emulator albo podłącz jedno autoryzowane urządzenie. Przy kilku urządzeniach podaj `-DeviceId <serial>`.
5. Zainstaluj zatwierdzony artefakt dev/pilot zwykłą ścieżką EAS/CI. Preflight nie tworzy APK.
6. Dla `pilot-local` skonfiguruj transport localhost:

```powershell
adb reverse tcp:8000 tcp:8000
adb reverse tcp:8001 tcp:8001
# opcjonalnie, gdy Metro ma być dostępne przez USB:
adb reverse tcp:8081 tcp:8081
```

7. Uruchom ścisły check urządzenia/pakietu/reverse:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/android-preflight.ps1 -RequirePilotReverse
```

Ścisły check sprawdza:
- wersje Node/pnpm/JDK;
- kanoniczną ścieżkę Android SDK i `adb.exe`;
- stare/obce procesy adb i duplikaty adb w PATH;
- dokładnie jeden wybrany target Android albo jawne `-DeviceId`;
- zainstalowany pakiet `com.sport.athlete`;
- listenery na portach adb/Metro/backend/telemetry `5037/8081/8000/8001`;
- właściciela Metro, jeśli 8081 jest już zajęty;
- bieżący stan `adb reverse`;
- dokładny Git SHA oraz ścieżki/wersje toolchainu.

Każde zewnętrzne polecenie ma ograniczenie `-TimeoutSeconds` (domyślnie 15 s). Udany run zapisuje secret-free provenance JSON w ignorowanym `artifacts/android-preflight/`; surowy serial adb nie jest zapisywany, tylko krótki identyfikator pochodzący z SHA-256.

### Fast Refresh vs Apply Changes vs pełny native rebuild

| Zmiana | Użyj |
|---|---|
| Tylko ekran/state/copy/styl w JS/TS | **Fast Refresh** / reload z Metro. Bez native rebuilda. |
| Tymczasowa ręczna zmiana wygenerowanego kodu Android debug podczas diagnozy problemu native | Android Studio **Apply Changes** może służyć wyłącznie jako lokalna diagnostyka. Wygenerowane `mobile/android/**` nie jest autorytetem release ani źródłem proofa. |
| Expo config plugin, `app.config.js`, zależność natywna, commitowana ścieżka native/plugin, granica package/runtime albo inne native-affecting wejście | **Pełny clean native rebuild/reinstall** zatwierdzoną ścieżką exact-SHA (Gumball broker / jawny release proof / EAS). |
| Nie wiadomo, czy zmiana wpływa na native | Traktuj ją jako native-affecting i użyj jawnego proofa; nie rozszerzaj automatycznych buildów APK na PR/main. |

Przed runtime acceptance lub sesją Maestro uruchom ścisły preflight ponownie, jeśli od ostatniego proofa zmienił się SDK/JDK/ADB/urządzenie/porty.

---

## Zmienne środowiskowe (nazwy)

| Zmienna | Cel |
|---------|-----|
| `EXPO_PUBLIC_API_URL` | Django REST API (prod/staging) |
| `EXPO_PUBLIC_TELEMETRY_URL` | FastAPI telemetry (domyślnie Railway) |
| `EXPO_PUBLIC_SOCIAL_LOGIN` | `true` pokazuje Google i Facebook na ekranach logowania i rejestracji. Domyślnie wyłączone (brak zmiennej lub inna wartość). Odczytywane podczas builda, więc zmiana wymaga nowego builda. Włącz tylko wtedy, gdy serwer ma `GOOGLE_CLIENT_ID` i `FACEBOOK_APP_ID`; bez nich adres logowania odpowiada HTTP 501. |
| `EXPO_PUBLIC_OLD_LOOK` | `true` przywraca stary wygląd aplikacji. Domyślnie wyłączone (brak zmiennej lub inna wartość): aplikacja zawsze ma nowy wygląd, także gdy w telefonie zapisano wcześniej stary. Odczytywane podczas builda. Zmienna zniknie razem ze starymi ekranami po pierwszej udanej jeździe w nowym wyglądzie. |

Profile zdalne pobierają te wartości z wybranego EAS Environment (`development` / `preview` / `production`); lokalny development może używać ignorowanego przez Git `.env`. Tylko `pilot-local` celowo trzyma endpointy localhost w `eas.json`. **Nie** dokumentuj wartości URL prod w tabelach — użyj nazw zmiennych.

---

## Build i release (Mobile Lead)

### 1. Development

```bash
# from the monorepo root
pnpm install --frozen-lockfile
pnpm --dir mobile start
```

### 2. Preview / internal (EAS)

1. Zaloguj się przypiętym CLI: `pnpm --dir mobile dlx eas-cli@24.7.0 login`
2. Profil z `eas.json` (np. preview)
3. `pnpm --dir mobile build:preview:android` (lub `pnpm --dir mobile build:preview:ios`)

### 2a. Lokalny build natywny Windows — wyłącznie diagnostyczny

Kanoniczne artefakty pilot/preview/production powstają z przypiętych profili **EAS**. Surowy lokalny `expo prebuild + Gradle` służy wyłącznie do diagnostyki.

Diagnostyka na Windows:

```powershell
# root monorepo
. .\scripts\android-env.ps1
pnpm install --frozen-lockfile
pnpm --dir mobile build:diagnostic:android:windows
```

Zasady:

- przy problemach CMake/Ninja z długością ścieżek używaj krótkiej ścieżki worktree;
- nie przełączaj monorepo na hoisted linking tylko po to, żeby maskować problem długości ścieżek;
- lokalnego APK z Gradle nie traktuj jako artefaktu preview/production;
- nie używaj doraźnego `reactNativeArchitectures` w instrukcjach release-grade;
- build ograniczony do jednego ABI jest dozwolony wyłącznie jako jawnie opisana diagnostyka emulatora;
- autorytet package/version/runtimeVersion dla wydania pozostaje w repo SSOT + profilu EAS + bramce native provenance.

Historyczny skrypt `build:local:preview:android` pozostaje tylko aliasem kompatybilności do polecenia diagnostycznego i nie oznacza buildu profilu EAS preview. Nowa dokumentacja i automatyzacja używają `build:diagnostic:android:windows`.

### 3. Production store

1. Wersja produktu ma jedno źródło prawdy: repo-root `version.json`.
2. Zmień ją poleceniem `pnpm version:set -- <MAJOR.MINOR.PATCH> --prerelease <id>` (np. `dev`, `rc.1`) albo bez `--prerelease` dla stabilnego release.
3. Sprawdź kontrakt: `pnpm version:check`. `mobile/app.config.js` pobiera z SSOT wyłącznie numeryczne `MAJOR.MINOR.PATCH` jako wersję widoczną dla użytkownika.
4. Uruchom przypięte skrypty `pnpm --dir mobile build:prod:android` / `pnpm --dir mobile build:prod:ios`. EAS jest właścicielem natywnych numerów buildów sklepowych (`android.versionCode` / `ios.buildNumber`) i dla profilu production zwiększa je automatycznie.
5. Po QA użyj przypiętego CLI do submitu, np. `pnpm --dir mobile dlx eas-cli@24.7.0 submit --platform android --profile production`.
6. Stabilny tag Git musi mieć dokładnie postać `vMAJOR.MINOR.PATCH`, zgadzać się z `version.json` i jest blokowany, dopóki `prerelease` nie jest puste.
7. **Gate:** [PRE_RELEASE_VERIFICATION.md](./PRE_RELEASE_VERIFICATION.md) + smoke API (`EXPO_PUBLIC_API_URL`).

Nie edytuj ręcznie `versionCode`, `buildNumber`, `mobile/package.json`, `admin/package.json` ani wersji w `app.config.js`. Robi to kontrakt wersjonowania; root `app.json` nie jest już źródłem konfiguracji Expo.

### Który numer kiedy rośnie

| Numer | Gdzie powstaje | Kiedy rośnie |
|---|---|---|
| Wersja (`0.3.24`), zarazem `runtimeVersion` | `version.json`, poleceniem `version:set` | Gdy zmienia się część natywna (lista niżej) albo przy nowym wydaniu |
| Numer budowy (`android.versionCode`) | Driving APK: numer uruchomienia `driving-apk.yml`. Sklep: EAS | Przy każdym nowym APK, także gdy wersja zostaje ta sama. Nikt nie wpisuje go ręcznie |
| Numer poprawki (OTA) | Paczka przed podpisem (#560); `scripts/mobile_update_release.py` pilnuje, że rośnie | Przy każdej poprawce: 1, 2, 3… Po nowej wersji znowu od 1. Nie zmienia wersji ani numeru budowy. Dziś zawsze „brak” |
| Krótki SHA | Commit, z którego jest działający kod | Sam się zmienia z kodem |

Wszystkie są w aplikacji: Ustawienia, sekcja „O aplikacji”; dotknięcie kopiuje np. `4VELO 0.3.14 (9) 7979510`, a z poprawką nr 2 `4VELO 0.3.14 (9.2) …`. Numer budowy jest zawsze z zainstalowanego APK, także gdy działa poprawka. Build zrobiony bez numeru (np. lokalny) pokazuje tylko to, co zna, a poprawkę kopiuje słowem: `4VELO 0.3.14 (poprawka 2) …`. Numer i SHA wchodzą do konfiguracji przy budowaniu (`MOBILE_BUILD_NUMBER`, `MOBILE_SOURCE_SHA`).

| Zmiana | Jak trafia na telefon |
|---|---|
| `mobile/app.config.js`, pakiet natywny, `mobile/modules/**`, `mobile/plugins/**`, uprawnienia, ikona, ekran startowy, wersja Expo lub React Native | Tylko nowy APK i wyższa wersja |
| Sam kod JS/TS, teksty, obrazy używane przez ekrany | Dziś też nowy APK, z tą samą wersją. Po włączeniu OTA (#560) tylko te zmiany będą mogły pójść jako poprawka |

Driving APK ma OTA wyłączone, a jego weryfikacja to sprawdza. Wersje 0.3.20, 0.3.21 i 0.3.22 też wychodzą bez OTA; OTA zostanie włączone w późniejszym APK, razem z nowym ekranem jazdy ([D-010](../../product/DECISIONS.md), #560). Włączenie zmieni `mobile/app.config.js`, więc wymaga nowego APK i wyższej wersji.

Część aplikacji do OTA jest już w kodzie (`mobile/src/updates/`), ale przy wyłączonym OTA niczego nie sprawdza, nie pobiera ani nie uruchamia ponownie; działa tylko kończenie jazdy po awarii (niżej). Po włączeniu:

- Aplikacja sama tylko sprawdza, czy jest poprawka: przy starcie i po powrocie do niej, najwyżej raz na godzinę, nigdy podczas jazdy. Uruchomiona przez Androida w tle (wysyłka jazdy, pozycja GPS) nie pyta; zapyta po otwarciu. Nic nie zasłania ekranu.
- „Zainstaluj teraz” pobiera poprawkę i od razu uruchamia aplikację ponownie. Nie działa podczas jazdy, pauzy ani w trakcie START i STOP; stan jazdy jest sprawdzany jeszcze raz tuż przed ponownym uruchomieniem. START działa zawsze od razu, także podczas pobierania: wtedy aplikacja się nie uruchomi ponownie, a poprawka poczeka na naciśnięcie po jeździe. Jedyny wyjątek to chwila, gdy aplikacja już się uruchamia ponownie: START jest wtedy odrzucany, zanim powstanie jazda. Na żądanie jazdy w toku (punkty, numer jazdy, trasa, koniec) i na odświeżenie sesji aplikacja czeka najwyżej 20 s, aż wynik zapisze się w telefonie (`rideRequests.ts`). To, co tylko czeka na sieć albo na ponowienie, niczego nie wstrzymuje. Wysłanie paczki może trwać dłużej niż 20 s; jazdę chroni wtedy nie ten limit, tylko to, że każde z tych żądań można powtórzyć bez straty i bez drugiej jazdy.
- Przed pobraniem aplikacja odrzuca poprawkę z innego kanału, bez numeru albo z numerem nie wyższym od obecnego.
- Pasek z poprawką stoi obok głównych ekranów (`index.ts`), więc działa też przed zalogowaniem i na ekranie awarii.
- Gdy ekrany padną, a na telefonie jest niezakończona jazda, obok paska stoi „Zakończ i zapisz jazdę”; przytrzymuje się go tak jak zwykły „Zakończ”. Działa bez sieci, bez zalogowania, po ponownym uruchomieniu, także przy wyłączonym OTA. Najpierw zapisuje koniec jazdy w telefonie, potem wyłącza GPS. Jazda należy dalej do konta, które ją zaczęło, i tylko ono ją wyśle, gdy się zaloguje. Jazda wstrzymana albo porzucona przez wylogowanie kończy się w chwili, gdy zapis ustał. Ekran nie pokazuje trasy, dystansu ani konta. Nieudany zapis niczego nie kończy: można spróbować jeszcze raz. Poprawkę można zainstalować dopiero po zakończeniu jazdy.
- Ten sam przycisk jest na ekranach wejścia, gdy nikt nie jest zalogowany, a w telefonie jest niezakończona jazda. Nad nim jest krótkie wyjaśnienie: jazda może się jeszcze nagrywać, nie trzeba jej kończyć, żeby się zalogować, a po zakończeniu wyśle ją konto, które ją zaczęło. „Kończę jazdę…” i błąd zapisu zostają widoczne po przejściu na inny ekran wejścia.
- Ekran awarii pokazuje krótki kod, np. `E-3F9A`, zamiast technicznego tekstu. Ten sam błąd daje ten sam kod; kod jest też w logach telefonu (`[APP] crash …`).
- Znane ograniczenie: gdy Android zamknie aplikację podczas jazdy, biblioteka uruchomi najnowszą poprawkę, która jest już pobrana.

### Serwer poprawek (#560)

Kod jest w `backend/core/mobile_updates.py`, domyślnie wyłączony (`MOBILE_UPDATES_*` w [konfiguracji](../CONFIGURATION.md)). Serwer tylko wydaje to, co podpisano poza nim: nie ma klucza ani hasła, niczego nie podpisuje i nie przyjmuje plików.

- `GET /api/mobile-updates/<kanał>/manifest/`: protokół Expo w wersji 1. Poprawka musi być dla tej samej wersji aplikacji. Zmiana kodu natywnego zawsze podnosi wersję, więc poprawka nie trafi do APK z inną częścią natywną. Gdy poprawki nie ma, odpowiedź to 204.
- `GET /api/mobile-updates/<kanał>/assets/<sha256>/`: plik poprawki pod skrótem swojej treści. Tylko pliki poprawki, którą serwer teraz wydaje; innych odpowiedź to 404.
- Serwer wydaje wskazaną poprawkę tylko wtedy, gdy ma najwyższy numer i najnowszą datę ze wszystkich wydań tej wersji w kanale. Powrót do kodu z APK nie ma numeru, więc liczy się sama data. Inaczej 503, także gdy któregoś wydania nie da się odczytać. Sprawdza to przy każdej odpowiedzi, też przy pobieraniu plików.
- Przed wydaniem serwer sprawdza podpis publicznym certyfikatem i jego daty ważności, kanał, wersję, numer poprawki oraz obecność i skrót każdego pliku. Odrzuca też paczkę, której telefon by nie przyjął albo przyjął po cichu inaczej: certyfikat bez Digital Signature i Code Signing, datę inną niż w postaci `2026-12-20T13:00:00.000Z`, plik bez `fileExtension` (poza głównym plikiem kodu, gdzie nie jest wymagane) i plik, którego `key` nie jest skrótem MD5 jego treści. MD5 to klucz, pod którym budowa zapisuje pliki wbudowane w APK, więc telefon nie pobiera ich drugi raz. Treści pilnuje SHA-256. Gdy coś się nie zgadza, odpowiada 503, a powód jest tylko w logu. Telefon sprawdza podpis i skróty jeszcze raz.
- Powrót do kodu z APK to osobne podpisane polecenie (`directive.json`). Kanał i wersja muszą być w jego podpisanej części `extra`.
- Identyfikatora instalacji i treści błędu, które biblioteka wysyła w nagłówkach, serwer nie czyta i nie zapisuje; nie ma ich też w zgłoszeniach do Sentry.

#### Przygotowanie i podpis poprawki

1. Uruchom ręcznie workflow `mobile-update.yml` z `main` i podaj numer poprawki. Workflow nie buduje APK, niczego nie podpisuje i niczego nie wydaje. Odmawia, gdy:
   - CI tego commitu nie jest zielone;
   - część natywna, ustawienia budowy (`EXPO_PUBLIC_*`, `EAS_BUILD_PROFILE` i pozostałe z `driving-apk.yml`) albo publiczny certyfikat są inne niż w **którymkolwiek** APK tej wersji;
   - któregoś APK tej wersji nie ma w `mobile/released-code.json`;
   - gotowy kod nie przechodzi kontroli takich jak w APK: adresy w swoich rolach, bez obejść logowania, Hermes;
   - commit poprawki albo któregoś APK zawiera plik `mobile/.env*` (inny niż `.example`), bo zmieniałby ustawienia poza workflow;
   - czegoś nie da się odczytać albo porównać.
2. Pobierz zaszyfrowany plik z przebiegu i odszyfruj go: `python scripts/mobile_update_sign.py open <plik.zip.cms> --keys <katalog kluczy transportu> --out <paczka.zip>`.
3. Podpisz. SHA-256 przepisz z podsumowania przebiegu na GitHubie, otwartego na telefonie; APK to ten, który jest na telefonach:

```bash
python scripts/mobile_update_sign.py sign <paczka.zip> --sha256 <SHA-256> --apk <plik.apk> --key <klucz.pem> --certificate <certyfikat.pem> --register <rejestr> --out <katalog>
```

Opcjonalnie na Windows użyj [Podpisz wydanie 4VELO](DRIVING_APK.md) do obsługi zaszyfrowanej paczki. Workflow przyjmuje dodatkowo opcjonalny `expected_sha` i publikuje tylko publiczne metadane `manifest.json` obok szyfrogramu i sumy.

- Narzędzie nie łączy się z siecią. Najpierw porównuje skrót paczki, a dopiero potem czyta jej zawartość. Ustawienia aktualizacji czyta z APK tak jak telefon i sprawdza tą samą kontrolą co po budowie APK. Odmawia przy innym hoście, wersji, ustawieniach, `keyid` lub certyfikacie niż w APK, przy złym UUID i dacie nie późniejszej niż budowa APK.
- Przed pytaniem o hasło pokazuje commit, wersję, kanał, numer i skrót. Klucz bez hasła jest odrzucany.
- **Zanim wpiszesz hasło, sprawdź na GitHubie na telefonie:**
  - przebieg „Mobile update” z tym SHA-256 jest z gałęzi `main` i jest zielony;
  - jego commit to ten sam SHA, jest na liście commitów `main` i ma zielone CI.
- Każdy podpis dopisuje do rejestru, zanim powstanie wynik. Numer i data muszą być wyższe niż w poprzednich wpisach tej wersji i kanału, a commity poprzednich poprawek tej wersji muszą być w `mobile/released-code.json`. Pierwszy raz dodaj `--new-register`. Kopię rejestru trzymaj także poza serwerem.
- Przerwane uruchomienie powtórz z tą samą paczką: wynik będzie taki sam, bez drugiego wpisu. Gdy w katalogu wyniku został po nim katalog `.new-*`, narzędzie odmawia: obejrzyj go i usuń, potem powtórz.
- Potrzebuje Pythona z Django i cryptography (wersje z `backend/requirements.txt`) oraz `openssl` w `PATH`. Programy bierze tylko z `PATH` (na Windows wymaga to Pythona 3.12); uruchamiaj je z katalogu repozytorium, nie z katalogu pobranych plików. Klucz, rejestr i wynik muszą leżeć poza repozytorium.

Gdy zmieniasz ustawienia w `driving-apk.yml`, zmień je też w `mobile-update.yml`; pilnuje tego test. Dziś workflow zawsze odmawia, bo w konfiguracji aplikacji poprawki są wyłączone.

#### Wydanie i wycofanie poprawki

Podpisaną paczkę (`manifest.json` albo `directive.json`, `signature`, `assets/<sha256>`) wydaje:

```bash
python scripts/mobile_update_release.py <paczka> --updates <MOBILE_UPDATES_DIR> --certificate <certyfikat.pem> --channel proby --version 0.4.0
```

- Robi te same kontrole co serwer. Odmawia numeru nie wyższego niż ostatni, daty nie nowszej albo z przyszłości i numeru powyżej 1 000 000.
- Treść wydania jest niezmienna: narzędzie niczego nie usuwa, a przywrócić może tylko dokładnie to, co było w paczce. Nazwa wydania zawiera skrót podpisanej treści, np. `r5-1a2b3c4d5e6f7081`. Nie zmieniaj ani nie usuwaj wydań ręcznie i nie cofaj pliku `current`: serwer odpowie wtedy 503, a po usunięciu wydania nie wie, że było.
- **Zachowaj każdą wydaną paczkę, także poza serwerem.** Gdy uruchomienie się przerwie albo zanik prądu uszkodzi wydanie, uruchom narzędzie jeszcze raz z tą samą paczką: odtworzy brakujące i uszkodzone pliki. Do tego czasu serwer może odpowiadać 503. Naprawa starszego wydania nie zmienia tego, które jest wydawane. Gdy uszkodzonych jest kilka, zacznij od najnowszego.
- Naraz działa jedno uruchomienie narzędzia; drugie dostaje odmowę. Uruchamiaj je zawsze z tego samego systemu: Windows i WSL mogą nie widzieć nawzajem swoich blokad.
- Prawa: serwer ma katalog tylko do odczytu, zapisuje w nim tylko osoba wydająca. Katalogi mają 755, pliki 644; to, co narzędzie tworzy, ustawia samo. Bez prawa do odczytu serwer odpowiada 503, a powód jest w logu.
- Po każdym wydaniu zapytaj serwer o manifest. Ma być 200 i nowy numer w `patch`; po powrocie do kodu z APK `rollBackToEmbedded`:

```bash
curl -sS -i -H 'expo-protocol-version: 1' -H 'expo-platform: android' -H 'expo-runtime-version: 0.4.0' https://<adres serwera>/api/mobile-updates/proby/manifest/
```

- **Wycofanie poprawki:** wydaj wcześniejszy kod jako nową paczkę, z wyższym numerem i nowszą datą. Gdy zepsuta jest nr 5, dobry kod z nr 4 wychodzi jako nr 6. Powrót do kodu z APK (`directive.json`) wymaga nowszej daty niż wszystkie wydania; następna poprawka po nim ma dalej wyższy numer. **Tego powrotu nie da się jeszcze wykonać:** serwer go przyjmuje, ale nie ma narzędzia, które go przygotuje i podpisze.

Znane ograniczenie: telefon odrzuca poprawkę z innego kanału albo z niższym numerem dopiero po pobraniu, a biblioteka przy następnym uruchomieniu wybiera spośród pobranych tę z najnowszą datą. Dlatego gdy serwer zawiedzie i wyda taką paczkę podpisaną naszym kluczem, telefon się nie obroni: ruszy ona przy następnym uruchomieniu. Paczki bez naszego podpisu telefon odrzuca zawsze.

Na serwerze domowym katalog i certyfikat są podłączone tylko do odczytu, a wydawanie jest wyłączone. Ustawienia i wyłączenie jednym poleceniem opisuje [HOME_LAB.md](HOME_LAB.md#poprawki-aplikacji-ota).

Brakuje jeszcze narzędzia do podpisanego powrotu do kodu z APK i limitu zapytań przed udostępnieniem poza prywatną siecią.

### Zgodność zapisu jazdy

Poprawka zmienia kod pod jazdą, która jest już w telefonie, a wycofanie poprawki zmienia go z powrotem. Dlatego `mobile/__tests__/services/rideStoreCompat.test.ts` uruchamia na tym samym zapisie na zmianę kod z wydanego APK i obecny: w trakcie jazdy, w pauzie, po zakończeniu i po zamknięciu aplikacji przy każdym zapisie, także dla jazd zaczętych bez zasięgu (od 0.3.19). Wynik ma być taki sam jak bez zmiany kodu. Test jest w obowiązkowym zestawie GPS w CI.

Wydany kod wskazuje `mobile/released-code.json` (nazwa i commit). Nowy APK i każda wydana poprawka: dopisz commit, poprzednie zostaw. Wpis usuń dopiero, gdy żaden telefon nie używa już tamtego kodu. Czego starszy kod jeszcze nie zna, mówi `LACKS` w teście; wersja bez wpisu ma znać wszystko.

Resztę pamięci telefonu tak samo, w obie strony, sprawdza `phoneStoreCompat.test.tsx`: magazyn GPS i jego klucz, tokeny i numer konta, czekające zgłoszenia uwag i szkice, język, wygląd, zamknięte komunikaty i znacznik awarii mapy. Wartość, którą zna tylko druga wersja, nie może zatrzymać aplikacji.

Znane i przyjęte skutki wycofania poprawki: przepada najwyżej jedna pozycja, stara pierwsza, która czekała na decyzję (#561). Pozycję czekającą po przerwie w zapisie starszy kod zapisuje zawsze, także złą (#876). Jeśli jazda nie ma żadnej innej pozycji, zostaje w telefonie jako niewysłana. Długość przerwy w zapisie zostaje, ale jej czas robi się nieznany, więc kafelek nie poda średniej (#565). Gdy zmiana na 0.3.19 lub starszy kod trafi w pierwszą minutę jazdy, zanim przyjdzie dokładna pozycja, dystans jazdy nie obejmie drogi sprzed zmiany, także na serwerze (#824). Gdy dystans z telefonu różni się od zapisanej trasy o ponad 15% (przy krótkich jazdach), serwer nie potwierdza takiej jazdy automatycznie. Punkty zostają wszystkie.

### Granica native runtime / appVersion

Expo używa `runtimeVersion.policy = appVersion`. CI zatrzymuje więc zmianę, która może zmienić natywny runtime bez przesunięcia numerycznej granicy `version.json.version`.

Zmiana numerycznego appVersion jest wymagana, gdy PR zmienia:

- bezpośrednią natywną zależność mobile, np. moduł Expo, React Native, Firebase, MapLibre lub Skia;
- wersję, plik lub łatkę pakietu natywnego w `pnpm-lock.yaml`, także pakietu pośredniego i zmienionego tylko przez `overrides`;
- `patches/**`;
- `expo.autolinking` w `mobile/package.json`;
- `mobile/app.config.js`, a także dodane `app.config.ts`, `app.config.json`, `app.json`, `app.plugin.js` lub `react-native.config.js`/`.ts`;
- czcionki wbudowane w APK: `InstrumentSans-Regular.ttf` i `InstrumentSans-Bold.ttf` w `mobile/assets/fonts/`;
- committed ścieżki `mobile/plugins/**`, `mobile/modules/**`, `mobile/android/**` lub `mobile/ios/**`.

Nowa wersja musi być wyższa od wersji gałęzi bazowej. Gdy bramka wskazuje zmianę, której nie ma w pull requeście, gałąź jest za bazą: trzeba ją zaktualizować.

Czyste zmiany JS/UI nie wymagają bumpa runtime tylko dlatego, że zmieniają kod aplikacji. Tak samo pakiety bez kodu natywnego (np. axios, React Navigation), narzędzia developerskie i pakiety panelu. Sama zmiana `version.json.prerelease` również nie przesuwa granicy Expo runtime — musi zmienić się numeryczne `version`.

Listę wejść i jeden odcisk części natywnej commitu liczy `scripts/mobile_native_fingerprint.py`, wspólny dla tej bramki i przygotowania paczki. Czyta obiekty gita, a nie pliki robocze, więc wynik jest taki sam na Windows i Linux. Pakiet jest natywny, gdy wskazuje na to jego nazwa albo wymagany pakiet React Native lub Expo; w razie wątpliwości jest liczony. Autolinking czyta też `devDependencies`, więc moduł natywny dodany tylko tam również się liczy.

Lane Mobile w CI porównuje te reguły z zainstalowanymi pakietami (`--check-installed node_modules`). Gdy pakiet z kodem natywnym nie jest liczony, kontrola jest czerwona: dopisz go do `NATIVE_EXACT` lub `NATIVE_PREFIXES`.

Łatka działa tylko w pakiecie, który Gradle kompiluje. Pakiet Expo z polem `publication` w `expo-module.config.json` przychodzi jako gotowy plik AAR, bez łatki, dopóki nie stoi w `expo.autolinking.android.buildFromSource` (`mobile/package.json`). `expo-task-manager` wymaga tam też `unimodules-app-loader`; `expo-modules-core` jest kompilowany zawsze. Pilnuje tego `headlessAppPatches.test.ts`. Gotowy APK sprawdza `python scripts/driving_apk_verify.py apk-patches <plik.apk>`: szuka w skompilowanym kodzie tekstów, które ma tylko kod po łatce. Budowa driving APK robi to sama; nowa łatka potrzebuje wpisu w `PATCH_MARKERS`. Pakiet dodany do `buildFromSource` nie jest już biblioteką Maven, więc skreśl go z `scripts/compliance/licences/native/native.json`; jego licencja zostaje w spisie pakietów npm.

### Oszczędna bramka Android Native Smoke

`.github/workflows/mobile-native-smoke.yml` zachowuje tani routing dla zmian mobile/workspace, ale **rutynowy PR ani zwykły push/merge do `main` nie kompiluje APK automatycznie**. Native-affecting diff może wskazać, że proof będzie potrzebny, lecz kosztowne `expo prebuild --clean` + Gradle jest odraczane do jawnego exact-SHA proofa.

Gdy PR rzeczywiście wymaga artefaktu natywnego, preferowaną ścieżką jest Gumball Proof Broker:

```text
/gumball proof android-native-release
```

Równoważnie można użyć etykiety `proof:android-native-release`. Dla otwartego PR broker rozwiązuje aktualny HEAD; dla jawnego zaufanego requestu na już scalonym PR wiąże proof z zapisanym przez GitHub `merge_commit_sha` i gałęzią bazową PR. Zamknięty niescalony PR nadal jest blokowany, a automatyczny dispatch po merge pozostaje wyłączony. Broker odrzuca duplikat queued/running i dispatchuje `mobile-native-smoke.yml` dla dokładnego SHA z `release=true`. Dzięki temu `merge -> exact-SHA runtime/visual proof` jest wspieraną ścieżką bez ponownego otwierania PR ani sztucznego commita. Bezpośredni `workflow_dispatch` pozostaje fallbackiem operatora. Full / Release Validation uruchamia ten sam ciężki proof jawnie dla nocnego/release/tag/reusable przebiegu. Etykiety statusowe i komentarz wyniku są wyłącznie bookkeepingiem, gdy broker rozstrzygnął już autorytatywny wynik proofa. Późniejszy błąd GitHub API jest raportowany jako `WARN` i nie może unieważnić `DISPATCH`, `ALREADY_RUNNING`, reuse/rerun/defer ani status-only, ani spowodować drugiego ciężkiego runu dla tego samego deterministycznego request id. Same świeże wywołania dispatch i rerun pozostają fail-closed.

Czyste zmiany JS/UI w `mobile/src/**`, testy mobile, dokumentacja/design i inne zmiany bez wpływu native nadal przechodzą zwykłe lane'y jakości bez Gradle. Niejednoznaczne zmiany zależności/toolchainu pozostają fail-closed w klasyfikacji i mogą wymagać jawnego proofa; **nie są powodem do automatycznego APK builda na PR lub `main`**.

#### Bramka dowodu budowy natywnej (#657)

Job CI `Native build proof` niczego nie kompiluje. Dla pull requestu ze zmianą natywną wymaga udanej budowy **release** dokładnie tego head SHA; inaczej `Aggregate CI gate` jest czerwony. Pull request bez zmian natywnych przechodzi od razu.

- **Natywne** to `is_mobile_native_affecting_path` w `scripts/plan_affected_tests.py`: `mobile/modules/**`, `mobile/plugins/**`, commitowane `android/`/`ios/`, konfiguracja Expo i EAS, pliki wbudowywane w APK (ikony, czcionki, Google Services), łatki, `package.json`, `mobile/package.json`, plik blokady i workspace pnpm oraz `version.json`. Pliki usunięte i przeniesione też się liczą. Natywne są też `mobile/app.config.ts`, `mobile/app.plugin.js` i `mobile/react-native.config.js`; `mobile/babel.config.js`, `mobile/metro.config.js` i `mobile/index.ts` są poza zakresem tej bramki.
- **Porównanie** jest z domyślną gałęzią (wspólny przodek), nie z bazą pull requestu: pull request ułożony na niescalonej zmianie natywnej też wymaga dowodu. Brak wspólnego przodka albo refa daje czerwony wynik.
- **Dowód** to przebieg `workflow_dispatch` przepływu `mobile-native-smoke.yml`, którego `manifest.json` wskazuje to SHA. Musi działać na `main` albo na samym commicie, gdy pull request nie zmienia tego przepływu. Przebieg tylko debug (`release=false`) się nie liczy. Udana budowa z `full-release.yml` też nie jest uznawana za dowód. Nowsza nieudana budowa tego samego SHA, także debug, przesłania wcześniejszą udaną.
- **Odświeżenie:** nic nie uruchamia się samo. Po budowie wykonaj `gh run rerun <id przebiegu CI> --failed` albo „Re-run failed jobs”. Nowy commit, także aktualizacja z `main`, wymaga nowej budowy.
- **Artefakt** żyje 7 dni. Zielona kontrola zostaje zielona; późniejsze ponowienie wymaga powtórzenia budowy przez `gh run rerun <id budowy>` (broker użyje starego udanego przebiegu).
- **Forki:** broker nie buduje kodu z forka. Po przeglądzie wypchnij ten sam commit na gałąź w tym repozytorium i zbuduj go tam; SHA jest to samo. Gałęzie Dependabota są w tym repozytorium, więc broker działa.
- **Kolejka scalania** nie jest używana. `ci.yml` nie ma wyzwalacza `merge_group`, więc kolejka wymagałaby go oraz dowodu dla SHA z kolejki.

Nie wymuszaj proofa pustym commitem ani zmianą triggera. Jeśli exact-SHA artefakt został już poprawnie zbudowany i zweryfikowany, użyj go ponownie zamiast przebudowywać ten sam SHA.

### Exact-SHA visual proof w Maestro

Po uzyskaniu release APK z jawnego proofa `Mobile Native Smoke` nie buduj go ponownie tylko po to, żeby zrobić screenshoty. Kanoniczny proof wizualny konsumuje istniejący artefakt:

```powershell
pnpm mobile:visual:proof
# albo jawnie:
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/run-mobile-maestro-visual-proof.ps1 -CiRunId <run-id> -DeviceId <adb-serial>
```

Runner wymaga czystego worktree i sprawdza, że manifest artefaktu oraz hash APK należą dokładnie do bieżącego `HEAD`. Następnie instaluje ten APK i odpala repo-owned flow `Today -> Start Ride -> Active Ride -> Paused -> Summary -> Today`. Wynik trafia do ignorowanego `artifacts/mobile-maestro-visual-proof/` jako screenshoty + manifest provenance + checklistę ręcznego sign-offu.

Ten proof jest jawny i exact-SHA. Rutynowy PR/main nie uruchamia go automatycznie i nie kompiluje dla niego APK.

### Weryfikacja po buildzie

| Check | Oczekiwane |
|-------|------------|
| App start | Brak crash na splash |
| Login / API | `EXPO_PUBLIC_API_URL` odpowiada |
| Telemetry | Punkty trafiają na `EXPO_PUBLIC_TELEMETRY_URL` |
| Recovery | Patrz § Test recovery |

---

## Zachowanie klienta (GPS / sieć)

| Mechanizm | Opis |
|-----------|------|
| **MMKV buffer** | Bufor punktów GPS (do 2000); overflow → `gps_buffer_overflow` |
| **Outbox** | Partie telemetry po nieudanym uploadzie; retry co 30 s |
| **START** | Najpierw zgoda na lokalizację („Zawsze zezwalaj”), dopiero potem tworzona jest jazda na serwerze. Odmowa nie zostawia jazdy, a komunikat mówi, co wybrać i gdzie. Tak samo przy wyłączonej lokalizacji telefonu (#911): biblioteka przyjęłaby wtedy zamówienie bez błędu i nigdy nie podała pozycji. Sprawdzenie jest przed utworzeniem jazdy i drugi raz tuż przed nagrywaniem; komunikat ma przycisk do ustawień. **Wznowienie po pauzie** pyta o to samo, a po odmowie jazda zostaje w pauzie i STOP działa. Przybliżona lokalizacja nie blokuje, ale ekran jazdy mówi, że trasa może się nie zapisać. Brak sygnału GPS i telefon, który nie odpowiada na sprawdzenie, nie blokują. START nadal wymaga serwera |
| **pending_session** | Zamiar STARTU zapisany przed POST-em. Ponowny START tego samego rodzaju używa go, więc dostaje tę samą jazdę, nawet jeśli zginęła tylko odpowiedź. Odzyskiwanie nie robi z niego jazdy, gdy nic do niej nie nagrano: usuwa go |
| **NetInfo** | Po online: `flushGpsUploadQueues()` |
| **Martwe połączenie (Android)** | Zapytania React Native idą jednym połączeniem HTTP/2, które po zaniku sieci może przestać działać bez żadnego sygnału. `HttpConnections.kt` w `mobile/modules/ride-notification` wysyła w nim ping co 20 s; bez odpowiedzi połączenie zamyka się po 20–40 s, a następna próba otwiera nowe. Dotyczy zapytań axios i fetch, nie obrazków, mapy ani WebSocket |
| **AppState** | W tle odpina NetInfo; przy `active` — flush + subskrypcja, gdy działa wysyłka w tle |
| **Wysyłka przy wyłączonym ekranie** | React Native wstrzymuje wtedy zegary JS, więc wysyłkę w czasie jazdy uruchamia też zapis pozycji: najpierw punkt trafia do pamięci telefonu, potem rusza wysyłka, na którą zapis nie czeka. Najwyżej raz na 2 minuty, jedna naraz i bez powtórek; na ekranie bez zmian co 30 s. Czekanie na powtórkę kończy się, gdy ekran gaśnie, a paczka wraca do kolejki. Gdy zginęła odpowiedź z odnowionym tokenem, następna próba jest już po 30 s, bo serwer powtarza ją tylko przez minutę. Zapytanie bez odpowiedzi kończy limit czasu klienta HTTP Androida, nie zegar JS |
| **Po STOP** | STOP kończy wysyłkę w tle. Jeśli w kolejce zostały punkty lub domknięcie, aplikacja sama ponawia wysyłkę, a potem domyka jazdę, bez ponownego otwierania i bez przycisku odzyskiwania. Odstęp rośnie od 5 s do 5 min, powrót zasięgu lub otwarcie aplikacji przyspiesza próbę (nigdy częściej niż co 5 s), `Retry-After` jest respektowany. Tak samo po restarcie. Na Androidzie także bez otwartej aplikacji (wiersz niżej). Wysyła tylko potwierdzone konto, które nagrało jazdę |
| **Wysyłka bez otwartej aplikacji (Android)** | Przy STOP i zawsze, gdy w kolejce czeka zakończona jazda, moduł `mobile/modules/ride-delivery` zleca wysyłkę Androidowi (WorkManager, `androidx.work`). Android uruchamia ją po powrocie sieci, także przy zgaszonym ekranie, po ubiciu aplikacji i po restarcie telefonu. Aplikacja startuje wtedy bez ekranów, potwierdza u serwera sesję zapisaną w telefonie i wysyła tym samym kodem co na ekranie, więc punkty ani domknięcie nie dublują się, gdy aplikacja i Android wysyłają naraz. Nieudana próba wraca po 1, 2 i 5 min, potem co 15 min; przy oszczędzaniu baterii Android może ją opóźnić. Po 7 dniach od pierwszego zlecenia bez powodzenia zlecenie wygasa; nowa jazda tego terminu nie przesuwa. Po wygaśnięciu nowe zlecenie z nowym terminem daje następny STOP i każde uruchomienie aplikacji, także przez system bez ekranów, np. po restarcie telefonu. Zlecenie znika, gdy nic już nie czeka. Bez zapisanej sesji albo dla innego konta nic nie jest wysyłane. Biblioteka dodaje do APK zwykłe uprawnienia bez pytania użytkownika (m.in. start po restarcie telefonu); nowych zgód nie ma |
| **Pamięć podręczna offline** | Historia jazd i dane miasta należą do jednego konta i są usuwane po 15 minutach oraz gdy jego sesja się kończy |
| **Eksport GPX** | „Eksportuj GPX” w szczegółach jazdy pobiera plik z serwera i otwiera systemowe okno udostępniania. Plik powstaje tylko na żądanie, w pamięci podręcznej aplikacji, i znika przy następnym eksporcie, uruchomieniu aplikacji, wylogowaniu i zmianie konta. Przed pierwszym plikiem na danym koncie aplikacja uprzedza, że pokazuje on dokładną trasę, jej początek i koniec oraz godziny. Serwer trzyma czas punktów przez 30 dni, więc starszej jazdy nie da się wyeksportować. Bez internetu, dla jazdy niewysłanej w całości lub bez trasy jest osobny komunikat |
| **Trasa z pliku GPX** (włączona: `ROUTE_GUIDE_ENABLED`) | Na Starcie „Wczytaj trasę (GPX)”, nazwa i „Usuń trasę”; przy otwartej jeździe (dowolnego konta, także gdy stanu nie da się odczytać) przycisków nie ma. Na ekranie jazdy pasek: ile zostało do końca, „Jesteś poza trasą” i „Znów na trasie”, z wibracją i, przy włączonym głosie, mową. Poza trasą: ponad 50 m po odjęciu dokładności przez 3 kolejne nowe pozycje; powrót poniżej 30 m; dokładność nieznana lub gorsza niż 50 m nie liczy się. Na pauzie cisza. Pasek liczy tylko przy aplikacji na wierzchu. Ostrzeżenia przy zgaszonym ekranie są jeszcze wyłączone (`ROUTE_GUIDE_BEHIND_ENABLED = false`, działa tylko razem z pierwszym wyłącznikiem). Po włączeniu zadanie GPS po zapisaniu pozycji liczy to samo, telefon wibruje i pokazuje jedno powiadomienie bez dźwięku, bez miejsca i nazwy trasy; znika ono po otwarciu aplikacji. To samo zejście nie jest zgłaszane drugi raz po zapaleniu ekranu. Ostrzega także po wygaśnięciu sesji i po wznowieniu aplikacji bez ekranu, zawsze trasą właściciela jazdy. Oszczędzanie baterii i Nie przeszkadzać mogą wyciszyć wibrację. Linię trasy rysuje mapa (tylko gdy jest włączona), pod śladem jazdy; kamera za nią nie idzie. Po wygaśnięciu sesji w czasie jazdy ekran logowania mówi, że prowadzenie wraca po zalogowaniu tego samego konta. Trasa zostaje w telefonie, zaszyfrowana; wylogowanie i inne konto ją usuwają. Zapisu i wysyłki jazdy nie dotyka. Na telefonie niesprawdzone (#933) |
| **Zgłoszenia uwag** | „Zgłoś uwagę” w Ustawieniach i na podsumowaniu jazdy. Zgłoszenie jest najpierw zapisywane w telefonie, we własnym zaszyfrowanym magazynie (`feedback-encrypted-v1`, osobny klucz), a potem samo wysyłane na `POST /api/activities/beta-feedback/`. Odstęp między próbami rośnie do 5 min, `Retry-After` jest respektowany, a każda próba ma ten sam `report_id`. Ta kolejka jest oddzielna od kolejki GPS i w trakcie jazdy nic nie wysyła. Zgłoszenie wychodzi tylko z potwierdzonego konta, które je napisało; po wylogowaniu czeka na to konto, a gdy telefonu używa inne, jest usuwane po 30 dniach. Niewysłany tekst zostaje jako szkic w tym samym magazynie, osobno dla każdego konta, także po ubiciu aplikacji i wygaśnięciu sesji; 30 dni dotyczy też szkicu. Diagnostyki w szkicu nie ma. Są to pola opisane w [API](../API.md), pokazane w całości przed wysłaniem; można ją wyłączyć |
| **Launch recovery** | `recoverGpsDataOnLaunch()` — baner w HUD |
| **Baner o niewysłanych punktach** | Przycisk, wibracja i głos tylko dla zakończonej jazdy, która mimo ponawiania nie wyszła, także podczas następnej jazdy. O punktach trwającej jazdy mówi wyłącznie belka stanu, gdy najstarszy czeka ponad 90 s (trzy cykle wysyłki); aplikacja wysyła je sama. Liczy się czas czekania w telefonie, a nie czas pozycji GPS: pierwsza pozycja bywa sprzed startu. Czekanie liczy się dalej po ubiciu aplikacji i zmianie zegara. Wszystko znika samo po wysłaniu |
| **Napis GPS w HUD** | Czy telefon odbiera GPS teraz, niezależnie od wysyłki. „SZUKAM GPS” po 30 s bez nowszej pozycji o dokładności do 80 m. Na postoju aplikacja odczytuje ostatnią pozycję znaną telefonowi, a z nią prędkość, więc po kilku sekundach pokazuje 0: z aplikacją na ekranie pyta już po 1,5 s ciszy, w tle po 10 s. Gdy telefon przemieścił się o ponad 150 m, a zapis nic nie dostał, napis nie mówi „GPS działa”. Dopóki zapis od STARTU albo wznowienia nie dostał ani jednej pozycji o dokładności do 80 m, pozycja znana telefonowi się nie liczy: mogła ją zamówić inna aplikacja, np. nawigacja (#912). Ponowne zamówienie w tym samym procesie, np. po potwierdzeniu konta, niczego tu nie zeruje |
| **Początek dystansu** | Zapis i czas jazdy ruszają od razu po Starcie, a dystans i średnia od pierwszej pozycji o dokładności do 20 m (#701). Do tego czasu dystans to 0, a droga czeka. Gdy po 60 s od pierwszej pozycji takiej nie ma (albo jazda skończy się wcześniej), liczy się od pierwszej. Wyjątek: gdy już druga pozycja jest dokładna, liczy się od niej, choćby przyszła po tych 60 s, bo między nimi nic nie wiadomo. Punkty zapisywane i wysyłane są wszystkie. Serwer przy kontroli dystansu przyjmuje oba sposoby liczenia (starsza aplikacja liczy od pierwszej pozycji). Reguła: `rideStartFix.ts` i `backend/activities/start_fix.py` |
| **Liczby w powiadomieniu (Android)** | Własny moduł `mobile/modules/ride-notification` wpisuje czas, dystans i prędkość do powiadomienia usługi GPS, także na ekranie blokady. Nie tworzy drugiego powiadomienia ani kanału. Czas liczy Android; dystans i prędkość zmieniają się przy nowej pozycji, najwyżej co 5 s. Bez nowej pozycji przez 15 s prędkość to „—”, po 60 s jest „Brak nowych pozycji od GG:MM”, także na postoju. Wiek liczy się od czasu GPS pozycji, także na telefonie ze źle ustawionym zegarem. W pauzie i po STOP powiadomienie znika. Zanim GPS się wyłączy, moduł kończy bieżące wpisywanie i niczego więcej nie wystawia; koniec jazdy czeka na to najwyżej 300 ms. Moduł tylko wyświetla: bez niego lub po jego błędzie zostaje zwykły tekst, a zapis trwa. Ukrywanie treści na blokadzie zależy od ustawień telefonu |
| **Zapis stoi (Android, prototyp)** | `RideSaving.kt` w tym samym module pilnuje zapisu bez udziału JS (#973). Łatka `expo-location` numeruje każdą porcję pozycji oddaną do JS, a JS potwierdza numer porcji, którą zapisał; późniejsze czekają dalej. Moduł startuje razem z procesem (`RideSavingStart`), więc widzi też porcje aplikacji obudzonej bez ekranu. Gdy porcja czeka 20 s pracy telefonu, albo 20 s i przyszły już trzy, pojawia się raz osobne powiadomienie „4VELO: zapis jazdy stoi”, w kanale o wysokiej ważności, z wibracją (dwie pary) i bez dźwięku. Kanał powstaje przy pierwszym takim powiadomieniu, także po aktualizacji z 0.3.23 (22), która go nie miała; późniejsze ustawienia użytkownika zostają. Przełącznik „Wibracje” w aplikacji go nie obejmuje, wyłącza się go w ustawieniach telefonu. Znika po wznowieniu zapisu, w pauzie i po STOP. Dopisywanie tego, co zostało po poprzednim procesie, też jest zapisem: dopóki JS potwierdza nową porcję co najmniej co 10 s, powiadomienie się nie pojawia. Brak GPS go nie wywołuje, a pozycje odrzucone przez filtr liczą się jako obsłużone. **Bez zgody na powiadomienia albo z wyłączonym kanałem nic nie widać**, zostaje tylko wpis w logu telefonu; „Nie przeszkadzać” może ukryć powiadomienie. Nie działa, gdy proces nie żyje i Android go nie obudził. Wpis strażnika, którego telefon nie zapisał, jest ponawiany przy następnych pozycjach; nieudany zapis końca jazdy usuwa plik wpisu, a wpis, który mimo to został, sam niczego nie wznawia ani nie pokazuje |
| **Krytyczny błąd JS w jeździe (Android, prototyp)** | React Native zostawia wtedy biały ekran, a zapis może stanąć. W trwającej jeździe `crashReload.ts` przeładowuje JS (`reloadAppAsync` z `expo`, bez pobierania poprawek): najwyżej raz na 10 min w całym telefonie i 3 razy na jazdę. Limit trzyma `RideRevival.kt` w pliku poza kopią zapasową, liczy zegarem od startu telefonu i zapisuje przed próbą; bez pewnego zapisu nie ma przeładowania, a wylogowanie limitu nie zeruje. Jazda, punkty i kolejka zostają; na ekranie jest „Dzisiaj” z „Wróć do jazdy”. Za udane uznaje się dopiero następny zapisany punkt tej jazdy. W pauzie, bez jazdy, po wyczerpaniu limitu oraz, przy włączonych poprawkach OTA, do 10 s od pierwszego ekranu (bez ekranu: od gotowości kodu) błąd dostaje dotychczasowa obsługa (#973) |
| **Krytyczny błąd JS bez ekranu (Android, prototyp)** | Bez ekranu Expo nie przeładuje JS, a `expo-updates` na końcu swojej obsługi zamyka proces, który Android przywraca późno albo wcale. Łatka `expo-updates` pyta w tym jednym miejscu `RideRevival.kt`. Proces zostaje tylko wtedy, gdy jazda na pewno trwa (strażnik zapisu ma jazdę, a usługa GPS działa albo pozycja tego odcinka przyszła do tego procesu w ostatniej minucie) i nie ma żadnego ekranu. JS rusza wtedy od nowa w tym samym procesie, w ramach tego samego limitu: najpierw kończy się stary, potem powstaje nowy. Pauza, STOP albo wylogowanie w tym czasie odwołują start, a ekran otwarty w tym czasie sam uruchamia JS (jeśli powstał przed końcem starego JS, jest tworzony na nowo, żeby nie został biały). Po wyczerpaniu limitu proces żyje, a strażnik pokazuje „zapis jazdy stoi”. W każdym innym przypadku, także bez odpowiedzi w 1 s, jest jak dotąd. Cofanie wadliwej poprawki OTA zostaje bez zmian, także przy następnym błędzie w tym samym procesie. Awarii natywnej i braku pamięci to nie obejmuje (#973) |
| **Porcje czekające na JS (Android, prototyp)** | W trakcie jazdy `RideDeliveries.kt` zapisuje każdą porcję pozycji na dysku, zanim dostanie ją JS (#973). To kolejka, nie drugi zapis jazdy: następny JS najpierw bierze z niej zaległe porcje po kolei, przez ten sam filtr, do tej samej jazdy i odcinka, a dopiero potem bieżącą (najwyżej 100 na jedną nową porcję). Bierze je po 5 i między piątkami oddaje sterowanie, żeby dotknięcie i ekran nie czekały; to samo robi STOP, który bierze wszystkie. Pozycje po naciśnięciu STOP nie należą do jazdy: gdy jej koniec jest zapisany, telefon je kasuje, a gdy STOP się nie uda, trafiają do jazdy, która trwa dalej. Naciśnięcie STOP trafia do magazynu, zanim cokolwiek na nie czeka (`gps_pressed_stop`: jazda z kontem, odcinek i oba zegary). Gdy JS albo proces padnie, zanim koniec jest zapisany, następny JS najpierw kończy tę jazdę z czasem naciśnięcia i wyłącza GPS, także gdy zalogowane jest inne konto albo żadne; wysyła ją tylko właściciel. Gdy magazyn nie przyjmie tego zapisu, STOP działa bez niego. Porcja, o której po restarcie telefonu nie wiadomo, czy była przed STOP, zostaje zaszyfrowana w telefonie, a jazda dostaje znacznik niekompletności. Na zapis porcji Android czeka najwyżej 2 s, a potem oddaje ją do JS jako `late`: nie wiadomo jeszcze, czy jest zachowana. Gdy pauza albo STOP sprawi, że JS nie zapisze takiej porcji albo porcji nieprzyjętej, jazda jest na razie niekompletna, z numerem tej porcji (`doubts` w `ride_gaps`). Znika to tylko wtedy, gdy ta właśnie porcja została zapisana albo jej czas dowodzi, że przyszła po STOP, a koniec jazdy jest zapisany; inaczej zostaje. Porcja sprzed STOP, która trafiła na dysk dopiero po policzeniu jazdy, zostawia więc trwały znacznik. Pauza, wylogowanie i zmiana konta biorą wszystkie naraz, bez przerw. Gdy filtr odrzuci pozycję z zaległej porcji, w logu jest numer porcji i kod powodu, bez położenia. Porcję potwierdza dopiero po zapisie w magazynie jazdy; plik znika najwcześniej po minucie, także po pauzie i STOP, bo zanik zasilania może cofnąć magazyn JS (gdy proces skończył się wcześniej, sprząta następny). Porcję wziętą drugi raz poznaje po numerze i miejscu w porcji zapisanym razem ze stanem jazdy. Pliki: `noBackupFilesDir/ride-deliveries`, poza kopią zapasową, AES-256-GCM z osobnym kluczem w Android Keystore (działa przy zablokowanym ekranie), a konto, jazda, odcinek i numer są częścią szyfru. Zapisywane są tylko pola, których używa JS; bez działającego klucza nic nie jest zapisywane, a do logu nie trafia żadne miejsce ani konto. Do 12 000 porcji na odcinek (16 h przy porcji co 5 s); pełna kolejka nie przyjmuje nowych i nic nie nadpisuje. Próbę zużywa tylko uszkodzenie samej porcji albo śmierć JS w trakcie jej zapisu, nigdy błąd zapisu ani chwilowa odmowa Keystore. Porcja uszkodzona, nieprzyjęta albo taka, przy której JS padł dwa razy, zostawia sam numer: JS dostaje jawną informację o stracie, oznacza przerwę i zapisuje przy jeździe w telefonie trwały znacznik niekompletności (`incomplete` w `ride_gaps`; Historia i szczegóły jazdy mówią wtedy „Zapis może być niepełny”). Tak samo wszystkie porcje po utracie klucza, czyli gdy Keystore na pewno go nie ma. Gdy Keystore chwilowo nie odpowiada, nowe porcje czekają za starymi, najwyżej minutę; potem jazda idzie dalej z oznaczoną przerwą i znacznikiem niekompletności, a stare zostają na dysku. Przed upływem 30 dni kasowana jest tylko porcja, którą JS potwierdził. Niczego, czego JS nie przejął, nie kasuje ani koniec, ani początek jazdy: po pauzie i wylogowaniu przejmuje to wznowienie (odmawia, dopóki magazyn nie przyjmuje zapisu), a po STOP jazda dostaje znacznik niekompletności i pliki zostają zaszyfrowane do 30 dni. **Te 30 dni liczy dopiero start następnego odcinka lub jazdy**, więc kto już nie jeździ, ma je do odinstalowania aplikacji albo wyczyszczenia jej danych; musi to objąć polityka prywatności i DPIA. Kolejka zaczyna działać dopiero, gdy Android odda pozycje aplikacji, a gdy system zabije proces w chwili zapisu punktu, może zginąć ta jedna pozycja |
| **Utracone pozycje (Android)** | Aplikacja pamięta numer ostatniej obsłużonej porcji. Gdy brakuje numeru (porcji nie było też w kolejce z wiersza wyżej) albo jazdę przejął nowy proces, droga do następnej pozycji jest oznaczona jako przerwa („bez zapisu”), choćby krótka, i nie wchodzi do dystansu w telefonie. **Serwer o tym nie wie**: dystans jazdy bierze z telefonu, ale sprawdza go własnym śladem, w którym przerwa zaczyna się od 90 s i 50 m. Krótszą utratę dolicza więc do śladu, a gdy różnica przekroczy 15% dystansu, jazda zostaje niezweryfikowana, choć jest uczciwa. Straty między ostatnią zapisaną pozycją a STOP nie da się zmierzyć (#973) |
| **„Sprawdź GPS” przed jazdą** | Ekran czyta zgodę na lokalizację i to, czy jest dokładna, oszczędzanie baterii (Android) i zgodę na powiadomienia. Przy problemie otwiera ustawienia telefonu, a gdy się nie da, mówi, gdzie ich szukać. Brak odpowiedzi telefonu to „Nie udało się sprawdzić”, nie „w porządku”. Kroki dla Xiaomi (też Redmi i POCO) i Samsunga są tylko na telefonie tej marki. One i powiadomienia na ekranie blokady są tylko wskazówką, bo aplikacja nie umie ich odczytać. Przy „Rozpocznij zapis” pojawia się spokojna uwaga, gdy telefon oszczędza baterię kosztem 4VELO, odmówił lokalizacji albo daje tylko przybliżoną; nie blokuje startu. Komunikat „Część jazdy czeka na wysłanie” nie pojawia się ani nie zwalnia miejsca, póki ekran Start jest otwarty: gdy jazda właśnie dojdzie, zostaje po nim puste miejsce, żeby przyciski nie przeskoczyły pod palcem i dotknięcie „Rozpocznij zapis” nie trafiło w „Wróć do Dzisiaj” (#828). Po ponownym wejściu na ekran mówi aktualną prawdę. Wynik udanego „Wyślij teraz” zajmuje dokładnie miejsce tego komunikatu; komunikat o nieudanej wysyłce pojawia się nad przyciskami i je przesuwa |
| **Powiadomienie podczas jazdy** | Tekst jest w języku aplikacji: „4VELO: jazda trwa”. Po zmianie języka w trakcie jazdy nowy tekst pojawia się przy następnym uruchomieniu GPS. Powiadomienie ma własny kanał o zwykłej ważności, bez dźwięku i wibracji, i jest widoczne na ekranie blokady (łatka `expo-location`); dawny „cichy” kanał jest usuwany. Ustawienia telefonu (ekran blokady dla aplikacji, Nie przeszkadzać) nadal mogą je ukryć. Przy Starcie aplikacja prosi o zgodę na powiadomienia, jeśli jej nie ma; odmowa nie blokuje jazdy. |
| **Wygląd jazdy** | Ekran jazdy, pauza i podsumowanie mają zawsze nowy wygląd (stary tylko w buildzie z `EXPO_PUBLIC_OLD_LOOK`). Link do jazdy otwarty, gdy żadna nie trwa, mówi to i prowadzi na „Dzisiaj”. Ekran jazdy nie ma mapy ani dolnego paska podczas jazdy, a w nocy (20–6) używa ciemnych barw. Czego telefon nie mierzy, to „—”: prędkość bez sygnału GPS i w pauzie oraz tętno („Brak pomiaru”). „Zakończ” trzeba przytrzymać ok. 1 s: mówi o tym stały napis pod przyciskami, a przycisk pokazuje postęp. O czasie przytrzymania decydują też znaczniki czasu dotyku z telefonu, więc STOP działa, gdy aplikacja jest zajęta (#973). Przy dużym tekście prędkość zostaje widoczna, a komunikat o niewysłanych danych jest pod nią |
| **Pola i edytor** | Podczas jazdy ekran rysuje siatkę pól z układu zapisanego w telefonie (#719; stała `RIDE_GRID_ENABLED` w `mobile/src/ride/rideViews.ts`, włączona). Edytor otwiera przytrzymanie pola przez 0,6 s na postoju albo na pauzie, „Ustaw ekran jazdy” na pauzie oraz Ustawienia → „Ekran jazdy” (bez jazdy albo na pauzie). Mapa jest jednym z pól (`RIDE_MAP_ENABLED` włączona): domyślnie są dwa ekrany, drugi z mapą. „Prosty ekran jazdy” w Ustawieniach przywraca dotychczasowe stałe pola, a układ zostaje zapisany. Błąd siatki przywraca stałe pola do końca jazdy, także po restarcie. Zapis i wysyłka jazdy nie zależą od siatki |
| **Mapa na ekranie jazdy** (włączona stałą `RIDE_MAP_ENABLED`) | Pole siatki, więc potrzebuje też `RIDE_GRID_ENABLED`. MapLibre powstaje tylko na otwartym ekranie z mapą, przy włączonych „Mapach”, aplikacji na wierzchu, pozycji tej jazdy, niewciśniętym STOP i zapisanym znaczniku awarii; w innym razie pole mówi dlaczego. Pozycja to kopia tego, co ma ekran. Ślad powstaje z punktów zapisanych w telefonie (`mobile/src/services/recordedTrail.ts`, stała `RIDE_TRAIL_FROM_RECORDING`): po każdej pozycji zadanie GPS woła odbiorców (`recordedPositions.ts`), a ten czyta nowe punkty, więc droga przejechana przy zgaszonym ekranie jest na mapie. Tylko czyta; jego błąd nie dociera do zapisu, a mapa wraca wtedy do śladu z odczytów ekranu. Ślad jest tylko w pamięci, w odcinkach, dla jednej jazdy jednego konta; znika po STOP, po wylogowaniu i przy innym koncie. Przerwę w zapisie i brak początku śladu (Android zamknął aplikację, a wcześniejsze punkty są już wysłane) mapa mówi. „Blisko” 16, „Daleko” 15, bez gestów, nocą ciemny styl. Bez sieci widać tło i ślad. Błąd mapy zostawia w polu tekst, siatka i przyciski jazdy działają dalej. Po zamknięciu aplikacji z mapą włącza się ją ręcznie na pauzie, a przed następną jazdą także w Ustawieniach → Mapy, gdy na pewno nie ma otwartej jazdy; po drugiej awarii w jednej jeździe zostaje wyłączona do jej końca. Próby M6 na emulatorze i na telefonie: NOT RUN |
| **Jasność na ekranie jazdy (Android)** | Okrągłe słońce w dolnym rzędzie, także w pauzie. Po przytrzymaniu 0,9 s wyrasta z niego belka z „Auto”, procentem i kółkiem; palec przeciąga dalej bez odrywania, a belka chowa się 3 s po ostatnim dotknięciu (z czytnikiem ekranu nie sama). Samo otwarcie niczego nie zmienia: kółko dogania się palcem. Gdy telefon ma jasność automatyczną, Android nie podaje jej poziomu: kółko jest wtedy samym obrysem bez procentu, na 80% w dzień i 30% w nocy, i też czeka na palec; dotknięcie toru poza nim niczego nie zmienia. Od tych poziomów zaczyna też czytnik ekranu. Najmniej 25% w dzień i 10% w nocy. Zmienia się tylko okno 4VELO, bez uprawnienia: `WRITE_SETTINGS` blokuje `app.config.js`. Jasność telefonu wraca po STOP, po wyjściu z ekranu jazdy, w tle i po błędzie; po powrocie do tej samej jazdy wraca wybrany poziom, a następna jazda zaczyna od „Auto”. Po awarii aplikacji zostaje jasność telefonu i „Auto”: wybór jest tylko w pamięci. Bez modułu `ExpoBrightness` (starszy APK) słońca nie ma; po błędzie modułu słońce jest wyłączone. Zapis, GPS i wysyłka o jasności nie wiedzą (#704) |
| **Wibracje zamiast dźwięków** | Aplikacja nie odtwarza własnych dźwięków. Start i wznowienie to jedno drgnięcie, pauza dwa, zakończenie trzy, a ostrzeżenie dwie pary: gdy start, pauza lub wznowienie się nie uda albo zakończona jazda czeka na wysłanie. Start, pauza i wznowienie drgają dopiero po wyniku akcji, nie przy dotknięciu; treść jest zawsze na ekranie. Komendy głosowe są domyślnie wyłączone; włącza je przełącznik w Ustawieniach, a wcześniejszy wybór zostaje. Przełącznik „Wibracje” wycisza także te drgnięcia |
| **Podsumowanie jazdy** | Zapisana w telefonie jazda ma nagłówek „Jazda zapisana” i mały stan: „Wysłana” tylko po potwierdzeniu z serwera, inaczej „Czeka na wysłanie”; po nieudanym STOP i po restarcie zostają dotychczasowe komunikaty. Główną akcją jest „Udostępnij”, powrót jest drugorzędny. Dystans, część niezapisana, czas, przewyższenie i postój pochodzą z tej samej chwili co zapis końca jazdy, a nie z ekranu, który może być o kilka sekund starszy (#864). Nowe podsumowanie samo przestaje pokazywać oczekiwanie, gdy aplikacja dośle i domknie jazdę; nagrody za taką jazdę nie są naliczane. Po nieudanym STOP podsumowanie nie śledzi wysyłki, bo mogłaby dotyczyć innej jazdy. Jazda znaleziona po restarcie jest pokazana bez dystansu, bo telefon go wtedy nie podaje. Jazda bez ruchu (0 m) też ma podsumowanie: czas, ten sam stan wysyłki i zdanie „Telefon nie zarejestrował ruchu.”; nagród nie daje (#569) |
| **Przewyższenie** | Liczone w telefonie z wysokości GPS, tylko z przyjętych pozycji (`rideElevation.ts`). Wysokość GPS stale waha się o kilka metrów, dlatego liczy się dopiero po przejechaniu co najmniej 30 m, wygładzona po drodze, a podjazd od 5 m. Skok, jakiego nie ma żadna droga, pauza i przerwa w zapisie niczego nie dodają, a brak wysokości (Android podaje wtedy 0) jest pomijany. Pauza w miejscu (do 30 m) nie kasuje zaczętego podjazdu; dłuższa droga w pauzie i przerwa w zapisie zaczynają liczenie od nowa. Po pauzie w miejscu telefon może pokazywać inny poziom wysokości: porównuje 5 wysokości sprzed pauzy z 5 po niej i przesuwa poziom tylko przy wyraźnej różnicy, więc jedna błędna wysokość niczego nie zmienia. Zmiany do 3 m i przy zaszumionej wysokości także większe mogą zostać policzone jako podjazd. Progi są na górze tego pliku; dopasujemy je do jazd o znanym podjeździe. Przy STOP telefon zapisuje ją w całych metrach razem z końcem jazdy i wysyła na serwer (`elevation_gain_m`); podsumowanie i szczegóły jazdy pokazują tę zapisaną liczbę z dopiskiem „ok.”, bo wysokość z GPS nie jest dokładna. Ekran w trakcie jazdy dopisku nie ma. Gdy część jazdy policzyła starsza wersja aplikacji, liczenie zawiodło albo telefon znał wysokość na mniej niż 90% dystansu, liczby nie ma: oba ekrany pokazują kreskę, a czytnik mówi „brak danych”. Tak samo wyglądają w szczegółach jazdy zapisane wcześniej. Nie blokuje to zapisu, STOP ani wysyłki. Powiadomienie i Historia przewyższenia nie pokazują. Punkty i plik GPX mają wysokości z telefonu bez zmian, więc inna aplikacja może policzyć z nich inaczej (#500, #638) |
| **Przerwa w zapisie** | Ponad 90 s bez punktu i przemieszczenie o więcej niż 50 m plus błąd obu pozycji. Sam czas nie wystarcza: na postoju telefon też milczy, ale pierwszy punkt po nim jest blisko. Odcinek w linii prostej jest pokazany osobno („ok. 0,7 km bez zapisu”) w podsumowaniu, w Historii, w szczegółach jazdy i pod mapą w Odkrywaj, i nie wchodzi do dystansu, także tego wysyłanego na serwer. Podsumowanie podpowiada, że telefon mógł uśpić aplikację albo zabrakło sygnału GPS, i prowadzi do „Sprawdź GPS”. Pauza nie jest przerwą. Krótsza przerwa jest liczona do dystansu. Pierwsza pozycja po przerwie czeka na następną dokładną, zapisana w telefonie razem ze stanem jazdy: gdy droga między nimi jest niemożliwa według progów filtra, a od ostatniego punktu sprzed przerwy możliwa, czekająca jest pomijana i czeka nowa. W każdym innym przypadku, a także przy pauzie, STOP i po restarcie, jest zapisywana. Dwie zgodne ze sobą złe pozycje nadal przejdą. Gdy przyjdą zaraz po dobrej pierwszej, ta dobra jest pomijana, a następne dobre są odrzucane, dopóki powrót od złych nie stanie się możliwy według progów; dystans jest wtedy zawyżony (przyjęta granica: trzy pozycje nie mówią, które są złe). Pierwsza pozycja z szybkiego pociągu może zostać pominięta; przerwa trwa wtedy, aż zwolni (#876). Średnią ekran jazdy pokazuje dopiero po 60 s czasu jazdy i 200 m, wcześniej jest „—” (#701). Średnia nie liczy też postojów bez pauzy (światła, odpoczynek): czasu i drogi odcinków od 10 s z ruchem poniżej 2,5 km/h; trwającą ciszę odejmuje od 15 s. Dotyczy to też wolniejszego marszu. Pokazywany dystans i czas jazdy się nie zmieniają. Serwer i szczegóły jazdy w Historii liczą średnią z całego czasu jazdy, z postojami; aplikacja podpisuje ją „Śr. z postojami” (szczegóły jazdy, Trendy, tekst udostępniania bez obrazka). Średnia prędkość nie liczy czasu przerwy, tak jak dystans nie liczy jej drogi. Gdy tego czasu nie wiadomo (jazda ze starszej wersji albo przerwa, która mogła zacząć się przed startem), zamiast średniej jest „—” z powodem: „przerwa w zapisie” na ekranie jazdy i zdanie przy przerwie w podsumowaniu i szczegółach. Gdy czas przerwy jest znany, to zdanie mówi, że średnia go nie liczy (#565). Długość i czas przerwy zna tylko telefon, który nagrał jazdę (`ride_gaps`, bez współrzędnych): po reinstalacji, na innym telefonie i dla starszych jazd informacji nie ma. Mapa i serwer nadal łączą punkty prostą linią (#497) |
| **Czas jazdy z pauzami** | Przy STOP telefon zapisuje czas jazdy z ekranu, bez pauz, i wysyła go razem z końcem jazdy (`ride_seconds` w `finalize-durable`). Serwer zapisuje go w `duration` i zaznacza to w `duration_without_pauses`; początek i koniec zostają bez zmian. Dzięki temu podsumowanie, szczegóły i Historia pokazują ten sam czas i tę samą średnią. Wartość ujemna, dłuższa niż od początku do końca albo niebędąca liczbą jest pomijana, a jazda i tak się kończy. Jazda bez tej wartości (zakończona wcześniej, przez starszą aplikację albo na starszym serwerze) ma czas od początku do końca: aplikacja mówi wtedy „może z pauzami”, a przy średniej „co najmniej”. Dotyczy to też jazdy zawieszonej przez wylogowanie i zakończonej później. Najpierw wdrażamy serwer, potem aplikację (#617) |
| **Przewyższenie na serwerze** | Telefon może wysłać przewyższenie razem z końcem jazdy (`elevation_gain_m` w `finalize-durable`, w metrach). Pole jest nieobowiązkowe. Serwer zapisuje je raz, przy końcu jazdy: ponowione zakończenie go nie zmienia ani nie kasuje. Wartość ujemna, większa niż 50 000 m albo niebędąca liczbą jest pomijana, a jazda i tak się kończy. Puste pole znaczy „nie wiadomo”; tak mają wszystkie jazdy zapisane wcześniej. Eksport danych konta też je zawiera. Najpierw wdrażamy serwer, potem aplikację (#638) |
| **Cofnięty zegar telefonu** | Pozycja ma czas zegara telefonu. Jedna pozycja starsza od ostatniego zapisanego punktu o ponad 2 s jest przestarzała i jest pomijana; tak samo pozycja dostarczona ponownie (ten sam surowy czas i miejsce co jedna z 20 ostatnio zapisanych) oraz starsza partia po nowszej. Cofnięty zegar (#696) to co najmniej trzy kolejne pozycje po kolei, każda późniejsza od poprzedniej, które przyszły w co najmniej dwóch dostawach (jedno wywołanie obsługi pozycji to jedna dostawa, rozróżniana jawnym numerem, nie odstępem czasu) i trwają tyle samo według zegara, którego nikt nie ustawi (`monotonicNowMs`: na Androidzie `elapsedRealtime` z modułu natywnego `RideNotification`, który liczy też uśpienie telefonu; bez modułu `performance.now`), co według własnych czasów (porównanie czasu najnowszej pozycji kolejnych dostaw z chwilą ich przetworzenia, więc nierówne partie, np. 5 i 15 s, nie przeszkadzają; różnica do 2 s lub połowy), i trwają co najmniej 1 s: pojedyncza partia dostarczona naraz, choćby 60 pozycji i przetwarzana dłużej niż sekundę, nią nie jest. Przy partiach (zgaszony ekran, tło) giną co najwyżej dwie dostawy: ta, w której zegar cofnięto (jej pozycje od cofnięcia), i następna, w której seria zostaje rozpoznana (pozycje przed rozpoznaniem). Wtedy trzecia jest zapisywana z `segment_break`, a czasy jej i następnych punktów są przesunięte tak, by szły dalej po ostatnim zapisanym o tyle, ile upłynęło od jego zdjęcia (chwila przetworzenia dostawy pomniejszona o wiek pozycji w partii, więc długość partii nie zawyża przerwy; `timeShiftS` w stanie filtra). Serwer sortuje trasę po czasie, więc surowy cofnięty czas wymieszałby ją. Pozycje serii przed rozpoznaniem nie są zapisywane. Odcinek od ostatniego punktu, dłuższy niż błąd obu pozycji, nie wchodzi do dystansu, tylko do przerwy w zapisie (`ride_gaps`). Czas tej przerwy jest znany tylko wtedy, gdy ostatni punkt przetworzono w tym samym uruchomieniu aplikacji i spóźnił się nie więcej niż 3 s według zegara telefonu; w przeciwnym razie przerwa jest zapisana jako o nieznanym czasie (średnia „—”), a czas punktu to ostatni plus 1 s. Pauza i wznowienie zachowują przesunięcie i czas ostatniego punktu (bez liczenia drogi z pauzy); jeśli zegar cofnięto w czasie pauzy, pierwszy punkt po wznowieniu dostaje czas ostatniego plus 1 s. Wielkość cofnięcia jest w lokalnym stanie filtra (`backS`) i w logu dowodowym `CLOCK_SET_BACK`; na serwer nie idzie. Biblioteka `expo-location` jest załatana (`patches/expo-location@55.1.15.patch`, `LocationTaskConsumer.kt`) i budowana ze źródeł (`expo.autolinking.android.buildFromSource` w `mobile/package.json`), bo gotowy AAR ma stare warunki. Łatka: (1) pomija tylko powtórzoną pozycję, nie starszą (dwa miejsca), (2) przy zgaszonym ekranie lub w tle liczy odstęp między pozycjami z `elapsedRealtimeNanos`, a nie z czasu pozycji, który po cofnięciu zegara dałby ujemny odstęp i wstrzymał dostarczanie pozycji do JS aż zegar dogoni. Zegar cofnięty później znów do przodu zostawia przesunięcie, więc czasy punktów są wtedy wyprzedzone do końca jazdy Czas jazdy, pauz i koniec (`end_time`, `ride_seconds`) liczy własny zegar jazdy (`rideClock.ts`): start plus czas naliczony zegarem monotonicznym (`monotonicNowMs`), ale tylko gdy zegar telefonu jest za nim o ponad 2 s; zegar „do przodu” albo zgodny jest prawdą. Cofnięcie dłuższe niż jazda nie daje więc `ride_seconds` 0 ani końca przed startem (#772). Naliczony czas jest zapisywany w kotwicy jazdy (`ride_clock_anchor`, pole `last`): przy otwarciu zapisu w nowym procesie, przy każdej dostawie pozycji, przy pauzie i wznowieniu oraz co 30 s, dopóki działają zegary aplikacji. Restart telefonu w czasie jazdy nie gubi więc czasu sprzed ostatniego zapisu (#875): gdy zegar od uruchomienia pokazuje mniej niż w tym zapisie, dolicza się cały czas pracy telefonu po restarcie. Rodzaj zegara i jego wartość pochodzą z jednego odczytu; odczyt innego zegara albo innego uruchomienia aplikacji bez zegara natywnego niczego nie dolicza. Koniec jazdy nigdy nie jest przed startem, także w jeździe z 0.3.18, która nie ma kotwicy i liczy zegarem telefonu. Ograniczenia, gdy zegar jest cofnięty (czas może być zaniżony, nigdy zawyżony): (1) czasu, gdy telefon był wyłączony, nie da się policzyć; (2) gdy przy pierwszym otwarciu aplikacji po restarcie telefon pracuje już dłużej niż przy ostatnim zapisie, restart nie jest rozpoznany i brakuje także tyle czasu, ile telefon pracował przy tym zapisie (możliwe tylko, gdy telefon włączono krótko przed jazdą); (3) na postoju przy zgaszonym ekranie nie ma pozycji ani zapisów, więc restart w tym czasie gubi postój od ostatniej pozycji; (4) gdy restart był przy dobrym zegarze, a zegar cofnięto dopiero później, znika czas wyłączenia telefonu. Postoje (`stoppedS`) liczy zegar telefonu, jak czasy punktów, a początek pauzy jest zapisany na obu zegarach (`pausedAtMs` na zegarze jazdy, `pausedWallMs` na zegarze telefonu), żeby pauza nie doliczała czasu cofnięcia do postojów. Koniec przed startem ze starszej aplikacji serwer zapisuje jako start (#875). |
| **Pozycja sprzed startu** | Telefon może zacząć jazdę od zapamiętanej, starej pozycji; tak samo po wznowieniu z pauzy. Pierwsza pozycja starsza od startu lub wznowienia o ponad 10 s czeka w pamięci telefonu razem z jazdą, bez numeru. Rozstrzyga następna; przez pierwsze 5 s po starcie lub wznowieniu nie rozstrzyga i nie jest zapisywana druga pozycja też starsza od niego o ponad 10 s (dwie zapamiętane pod rząd albo ta sama z nowszym czasem, #701): zegar telefonu nie może spieszyć bardziej niż wynosi jej opóźnienie, więc to, o ile pierwsza jest starsza ponad to i ponad 10 s, jest prawdziwe i pierwsza zostaje pominięta. W każdym innym przypadku jest zapisana: opóźnione są obie, jazda się kończy, zmienia się konto, aplikacja była uruchomiona od nowa albo ktoś zmienił zegar. Przy pauzie i wylogowaniu czeka dalej z jazdą, do wznowienia, STOP albo nowej jazdy. W pierwszych 5 s pozycja o tych samych współrzędnych co wstrzymana (zapamiętana pozycja podana ponownie z nowym czasem) też nie rozstrzyga. Gdy zegar cofnięto o ponad 5 s w czasie czekania (#899), rozstrzyga też pozycja o czasie wcześniejszym od czekającej: czekająca zostaje zapisana, a jazda idzie dalej od następnej, jak po pauzie, więc droga między nimi, dłuższa niż błąd obu, nie wchodzi ani do dystansu, ani do przerwy. Bez cofnięcia zegara, także po uśpieniu telefonu, wcześniejsza pozycja niczego nie rozstrzyga. Po ponownym uruchomieniu aplikacji zegar ze Startu jest nieznany: każda wcześniejsza pozycja zapisuje czekającą, a przy cofnięciu mniejszym niż wiek starej pozycji droga od niej może wejść do dystansu. Łatka `expo-location` nie podstawia już „ostatniej znanej pozycji” (`lastLocation`), gdy system nie podał wyniku, bo mogła pochodzić sprzed startu |
| **Jazda bez żadnego punktu** | Serwer kończy jazdę bez punktów tylko wtedy, gdy telefon to powie (`no_points: true` w `finalize-durable`) i gdy sam nie ma ani punktu, ani potwierdzenia tej jazdy; inaczej odmawia (409 `points_exist`). Bez tego pola odpowiada jak dotąd, więc starsze aplikacje działają bez zmian. Telefon najpierw pyta tak jak zawsze, a pole dodaje dopiero po odmowie 409 i tylko gdy ma pewność: żaden punkt nie dostał numeru, zapis o numerach da się odczytać, a dystans wynosi 0. Taka jazda pozostawiona przez starszą wersję kończy się sama po aktualizacji. Telefon, który zgubił punkty z nadanymi numerami, tego nie powie i jazda zostaje otwarta. Zostaje jeden skrajny przypadek: gdy telefon nagle się wyłączy, zanim pierwszy punkt i jego numer zapiszą się na trwałe, nic w telefonie o tym punkcie nie świadczy i jazda kończy się jako jazda bez punktów. Najpierw wdrażamy serwer, potem aplikację (#443) |
| **Jazda z numerem tylko na telefonie** (#788) | Jazda może mieć numer lokalny, ujemny, zanim serwer ją ponumeruje (#796: Start, gdy serwera nie da się zapytać, czyli brak sieci, limit, awaria 5xx albo konto zalogowane tylko offline, zaczyna jazdę na telefonie; odmowa serwera, 4xx, to nadal odmowa i jazdy nie zaczyna; tylko dla konta, które właśnie jest zalogowane i było potwierdzone wcześniej; zamiar sesji zapisany przez nieudany Start jest wtedy usuwany, bo to samo żądanie trzyma tabela `ride_server_ids`, a jazda lokalna tej samej jazdy (typ, wydarzenie) przejmuje jego `start_time` i `client_request_id` (serwer mógł ją już zrobić); gdy nagrywanie jazdy z numerem lokalnym się nie zaczęło (GPS odmówił, zmiana konta) i nie ma jej żadnego punktu, nie kolejkuje się dla niej zakończenia (puste zakończenie tworzyłoby na serwerze pustą jazdę), a stan nagrywania i wiersz numeru są usuwane; wiersz, który ma już numer z serwera, zostaje i jego zakończenie jest kolejkowane, a że jazda nie ma punktu, serwer zamyka ją, gdy telefon to potwierdzi (`no_points`, #443); wiersze po przerwanym starcie wcześniejszego uruchomienia sprząta odzyskiwanie, przy starcie aplikacji i po każdym potwierdzeniu konta, pomijając wiersze tego uruchomienia, trwający START i jazdę, która nagrywa lub jest w pauzie; więc po powrocie sieci nie powstaje pusta jazda i nie liczy się ona jako czekająca na numer; zamiar starszy niż 6 godzin jest usuwany i nie trzyma kolejnego STARTU przy dawnej dacie (jazda mogła już powstać na serwerze); jazda bez numeru jest widoczna na ekranie GPS („czeka na numer z serwera”), a Historia nie otwiera jazdy z numerem lokalnym; po powrocie sieci pierwsza wysyłka punktów, końca albo trasy numeruje jazdę, także z WorkManagera). Cała pamięć jazdy (punkty, kolejka, stan, przerwy w zapisie) zostaje pod numerem lokalnym; trwała tabela `ride_server_ids` (`rideIds.ts`) trzyma dla niego żądanie utworzenia sesji (typ, `start_time`, wydarzenie, `client_request_id`, właściciel) i numer serwera, gdy już jest. Numer serwera powstaje dopiero tam, gdzie coś opuszcza telefon: przed paczką punktów (punkty i klucze `idempotency_key` idą z numerem serwera, zapis na telefonie się nie zmienia), przed `finalize-durable` i wysyłką trasy. Utworzenie sesji jest jedno naraz i idempotentne (serwer zwraca tę samą jazdę dla tego samego `client_request_id`, który powstaje przy STARCIE i jest zapisany przy jeździe (#806); jazda zaczęta w starszej wersji nie ma go i jest ponawiana bez niego, a serwer poznaje ją po `start_time`; po powrocie do wersji, która go nie zna, ponowienie jazdy bez zapisanego numeru serwera może utworzyć ją na serwerze drugi raz), więc zgubiona odpowiedź, restart aplikacji albo równoległa wysyłka z aplikacji i WorkManagera nie robią drugiej jazdy ani drugiego punktu. Sesję tworzy tylko zalogowany właściciel jazdy; jazda innego konta czeka. Bez sieci nic nie wychodzi, STOP zapisuje koniec i czeka. Przerwa w zapisie jazdy jest znajdowana także po numerze serwera. Numer od serwera jest przyjmowany tylko wtedy, gdy odpowiedź ma ten sam `start_time` co żądanie i numeru nie ma już inna jazda lokalna; inaczej jazda czeka dalej (serwer w trybie burst oddawał otwartą jazdę bez porównania, teraz oddaje ją tylko startowi o tym samym `start_time`, także w kolejce po 429). Odmowa serwera (4xx poza 408/429) jest zapisana przy jeździe i zgłaszana, a pytanie ponawiane co godzinę, a po pięciu odmowach raz na dobę i od razu po aktualizacji aplikacji (nigdy nie przestaje; 401 to logowanie, nie odmowa, i nie jest liczone); tylko ręczne „Wyślij teraz” (nie wysyłka w tle) zeruje licznik; termin dalszy niż doba (cofnięty zegar) nie wstrzymuje pytania; ekran GPS pokazuje liczbę odrzuconych jazd; `Retry-After` wstrzymuje wszystkich nadawców. Nieczytelna tabela `ride_server_ids` jest odkładana (jedna kopia `ride_server_ids_unreadable[_1|_2]`, najwyżej trzy, bez powtórzeń i bez nadpisywania) dopiero tuż przed zapisem świeżej tabeli dla nowej jazdy, nie przy odczycie; jazdy z uszkodzonej tabeli tracą powiązanie z numerem (ich punkty zostają w telefonie, same nie wyjdą); bez aktywnego właściciela albo przy błędzie zapisu tabeli jazda na telefonie nie powstaje i START się nie udaje; przy błędzie zapisu aplikacja pokazuje „Nie udało się rozpocząć jazdy”. Numer jazdy może wydać tylko jej zalogowany właściciel; zmiana konta w trakcie tworzenia sesji odrzuca odpowiedź. Wiersze jazd zakończonych na serwerze są obcinane do 200 najnowszych. Punkty starsze niż 30 dni serwer usuwa: jazda niewysłana dłużej traci je na serwerze |
| **Dwa STOP naraz** | Drugi STOP tej samej jazdy, zanim pierwszy się skończy, dostaje wynik pierwszego: jazda i nagrody liczą się raz. Po błędzie STOP można nacisnąć ponownie |
| **STOP trwa lub się nie udał** | Od naciśnięcia do wyniku ekran pokazuje „Kończę jazdę…”, mówi to czytnikowi ekranu i blokuje przyciski. Koniec jazdy zapisuje się w telefonie od razu, a na wysyłanie STOP czeka najwyżej 1,5 s: potem pokazuje podsumowanie z danych w telefonie, a to samo wysyłanie idzie dalej w tle i po nim jazda liczy się do postępów i zadań. „Wyślij teraz” czeka na nie, zamiast zaczynać drugie (#658). Jeśli STOP się nie udał, zanim jazda została zakończona w telefonie, jazda zostaje na ekranie i można ją zakończyć jeszcze raz bez restartu. Jeśli STOP zdążył się zapisać, jazda jest zakończona: GPS się wyłącza, a aplikacja sama ponawia wysyłanie i mówi to w podsumowaniu. Gdy pamięci telefonu nie da się chwilowo odczytać, ekran nie pokazuje prędkości ani „GPS działa”, a jazda trwa. Nieudana pauza lub wznowienie ma komunikat pod przyciskami, do następnej próby |
| **Konto a jazda** | Wygaśnięcie sesji i ponowne logowanie tego samego konta zamykają wysyłkę i ekran jazdy, ale zapis na telefonie trwa. Wylogowanie lub zalogowanie innego konta wstrzymuje jazdę; czeka ona na właściciela. „Wyloguj” w Ustawieniach zawsze pyta o potwierdzenie. Gdy jazda tego konta trwa lub jest wstrzymana, ostrzega tylko o niej; w innym razie, gdy czekają zakończone jazdy, podaje ich liczbę z kolejki (tylko odczyt, przy otwarciu okna). Gdy zapisu w telefonie nie da się odczytać, okno nie mówi o jazdach, a wylogowanie działa |
| **Zabicie procesu w trakcie jazdy (Android)** | System może sam wznowić aplikację w tle i zapis trwa w tej samej jeździe. Po otwarciu aplikacja ponownie uruchamia to samo zadanie lokalizacji, bo powiadomienie i usługa GPS mogą wystartować tylko z ekranu; do tego czasu Android może podawać pozycje rzadziej. Aplikacja wznowiona w tle celowo nie kończy jednego zdarzenia zadania, bo `expo-task-manager` zamknąłby ją 2 s po ostatnim (biały ekran albo zapis bez nowych punktów, #493). To samo dotyczy aplikacji uruchomionej w tle do wysyłki jazdy, także gdy ktoś otworzy ją w trakcie (#910) |
| **Otwarcie aplikacji w chwili zdarzenia z Androida** (#910) | Wysyłka zaległej jazdy albo pozycja GPS może przyjść, zanim wczyta się JS. Biblioteka uznaje wtedy aplikację za działającą w tle i 2 s po obsłudze zdarzenia ją zamyka. Łatki `expo-modules-core` i `expo-task-manager` zamykają JS tylko wtedy, gdy nie ma żadnego ekranu. Gdy ekran jest, JS i odbiorca zdarzeń zostają, a stan jest taki jak po zwykłym otwarciu; bez łatek każda następna pozycja ginęła. Ekrany są liczone od `Application.onCreate`. W logu widać to pod `AppScreens`, `HeadlessAppLoader` i `TaskService`, bez położeń. |
| **Start bez zasięgu, gdy nie trwa jazda** | Ostatnio zalogowane konto zostaje zalogowane także wtedy, gdy nie da się go sprawdzić: bez sieci od razu, a gdy serwer nie odpowiada, po 10 s. Otwiera się „Dzisiaj” i mówi, że zakończona jazda czeka na wysłanie, a aplikacja sama potwierdza konto później, tak jak niżej. Do tego czasu aplikacja sama nie wysyła jazd, zgłoszeń ani tokenu powiadomień (wybór miasta w niedokończonych pierwszych krokach wysyła zmianę profilu: tę czynność robi rowerzysta). Nową jazdę można zacząć także bez internetu: opisuje to wiersz „Jazda z numerem tylko na telefonie”. Odmowa (400/401) kończy się ekranem logowania. Ekran logowania zostaje też wtedy, gdy telefon nie pamięta konta albo trwa zapis jazdy innego konta (#673) |
| **Restart bez zasięgu w trakcie jazdy** | Gdy nie da się sprawdzić konta (brak sieci, limit czasu, 429, 5xx), aplikacja otwiera ekran jazdy ostatnio zalogowanego konta z pauzą, wznowieniem i STOP. Zapamiętany jest tylko identyfikator konta, w bezpiecznym magazynie razem z tokenami; bez zgodności z właścicielem jazdy zostaje ekran logowania. Nic nie jest wysyłane, dopóki serwer nie potwierdzi konta; aplikacja sama ponawia próby (co 5 s do 60 s, z poszanowaniem `Retry-After`), a potem wysyła zaległości. Odmowa (400/401) kończy się ekranem logowania |

Diagram i klucze MMKV: [DATA_RESILIENCE.md](../../DATA_RESILIENCE.md).

---

## Pliki (implementacja)

| Plik | Rola |
|------|------|
| `GpsSyncManager.ts` | Task w tle, upload, recovery, NetInfo |
| `gpsSyncStorage.ts` | Klucze MMKV, bufor, outbox |
| `rideSessionService.ts` | Sesja aktywności Django |
| `App.tsx` | `recoverGpsDataOnLaunch()` przy starcie |

---

## Test recovery (QA / Mobile Lead)

1. Włącz logi `[GPS]` w Metro — recovery loguje rozmiar bufora/outbox.
2. Tryb samolotowy → wyłącz → outbox powinien się opróżnić.
3. Zabij app w trakcie jazdy → uruchom ponownie → baner recovery / wznowienie trasy.

---

## Troubleshooting

| Objaw | Przyczyna | Akcja |
|-------|-----------|--------|
| Brak uploadu GPS | Zły `EXPO_PUBLIC_TELEMETRY_URL` / CORS | Sprawdź URL w EAS env; [TROUBLESHOOTING.md](../../TROUBLESHOOTING.md) |
| Sesja nie startuje | API down / auth | `EXPO_PUBLIC_API_URL`, token |
| Baner recovery stale | Duży outbox | Dev: wyczyść MMKV testowo; prod: poczekaj na flush + sieć |
| `gps_buffer_overflow` | >2000 punktów w buforze | Sieć + flush; rozważ krótszą jazdę offline |
| Build EAS fail | Credentials / profile | `pnpm --dir mobile dlx eas-cli@24.7.0 credentials`, log buildu |

---

## Rollback release (Release Manager)

1. Store: wstrzymaj rollout % lub cofnij do poprzedniej wersji w konsoli sklepu.
2. EAS: przebuduj poprzedni git tag przypiętymi skryptami `pnpm --dir mobile build:prod:*`.
3. API: jeśli breaking change — rollback backend według [DEPLOYMENT.md](../../DEPLOYMENT.md).

---

## Powiązane

- [MOBILE_BACKGROUND_TRACKING_MIGRATION.md](./MOBILE_BACKGROUND_TRACKING_MIGRATION.md) — migracja trackingu tła (Android/iOS, KPI, eskalacja)
- [DATA_RESILIENCE.md](../../DATA_RESILIENCE.md)
- [ADR-005](../../adr/005-telemetry-tracking.md)
- [TROUBLESHOOTING.md](../../TROUBLESHOOTING.md)
- [OPERATIONS_INDEX.md](./OPERATIONS_INDEX.md)
- [../admin/P0_SMOKE_CHECKLIST.md](../../admin/P0_SMOKE_CHECKLIST.md) (nie dotyczy mobile bezpośrednio)
