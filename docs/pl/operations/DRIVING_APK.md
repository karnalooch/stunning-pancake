# Driving APK (tylko test Adama)
| | |
|--|--|
| **Status** | Active |
| **Owner role** | Platform maintainer |
| **Last reviewed** | 2026-12-27 |
| **Audience** | Operator |
| **lang** | pl |
| **translation** | [English](../../en/operations/DRIVING_APK.md) |
| **translation_status** | reviewed |
| **translation_reviewed** | 2026-12-27 |
| **canonical_path** | docs/pl/operations/DRIVING_APK.md |

---

Ręczny workflow GitHub Actions `.github/workflows/driving-apk.yml` buduje **release APK do jazdy testowej** z prywatnym backendem HTTPS (np. [Tailscale Serve](./HOME_LAB.md) na komputerze testowym). Nigdy nie startuje na push, pull request ani harmonogramie, nie używa EAS i nie zmienia profili `pilot-local`, preview i production. Tylko dane testowe. Workflow przyjmuje tylko opcjonalny `expected_sha`, ma tylko `contents: read`, retencja 3 dni.

<!-- GUI -->
## Podpisz wydanie 4VELO na Windows

1. Rozpakuj cały zaufany ZIP do prywatnego katalogu, po sprawdzeniu jego SHA-256 z osobnego źródła. Kliknij dwukrotnie „Podpisz wydanie 4VELO.exe”. „Demo bez nośnika” wykonuje F4–F11 na sztucznym APK i jednorazowym kluczu.
2. Pełna próba z przygotowanym kluczem próbnym z 26.12 wymaga konta podpis bez GitHub CLI skonfigurowanego na tym koncie, tokenów, sieci, agentów i zdalnych pulpitów. Uruchom ponownie komputer i zaloguj się tylko na podpis. Wybierz „Próba OTA”. Przepisz z telefonu SHA-256 pliku paczka.zip, a z kartki odcisk klucza próbnego; program nie pokazuje ich wcześniej. Włóż próbny nośnik dopiero na prośbę programu. F4 i F5 mają odrzucić złą sumę i złe hasło. W F6 wpisz poprawne hasło. Poczekaj na F11 i komunikat „PRÓBA UDANA”. Wyjmij klucz przed włączeniem sieci. Program sam nie zmienia usług ani sieci.
3. Budowa po scaleniu workflow wymaga konta online z GitHub CLI w Program Files i uprawnieniami odczytu kodu oraz uruchamiania Actions. Odłącz nośniki, wybierz „Zbuduj”, potwierdź main. Po sukcesie wybierz „Pobierz” dla tego samego main i podaj numer z adresu /runs/. Pobieranie może trwać do 30 minut. SHA-256 jawnej paczki zapisz w telefonie z podsumowania przebiegu w Actions; program go nie pokazuje. W Public\Documents\4velo-wydania zostaw tylko jeden zaszyfrowany ZIP. Obecny APK ma wyłączone OTA, więc workflow OTA odmówi budowy.
4. Offline na koncie podpis wybierz „Sprawdź i podpisz wydanie”. Na telefonie sprawdź udany przebieg, CI main, SHA i wersję. Przepisz SHA-256 jawnej paczki z telefonu; dopiero potem program go pokaże. Podaj hasło właściwego klucza. Wynik znajdziesz w folderze Wynik-4VELO w profilu. Zachowaj rejestr OTA i jego kopię. Wyjmij nośnik. Wysyłka wyłączona.
5. Pierwszy podpis OTA danym kluczem: gdy nie ma ota-rejestr.jsonl, program prosi o przepisanie z kartki całego odcisku certyfikatu OTA i dopiero wtedy zakłada rejestr. Jeśli tym kluczem coś już podpisano, anuluj i przywróć kopię rejestru. Program odmawia założenia nowego, gdy widzi ślad podpisu: plik ota-used.txt obok klucza na nośniku (zapisuje w nim odcisk certyfikatu po udanym podpisie) albo folder w Wynik-4VELO. Podpis z wiersza poleceń (mobile_update_sign.py) tego pliku nie zapisuje. Pusty rejestr też oznacza STOP.

Wymagania dla operatora. Próba używa plików app.apk, paczka.zip i paczka2.zip w Public\Documents\4velo-ota, certyfikatu ota-cert.pem z profilu w 4VELO-OTA i 4VELO-OTA\ota-key.pem z nośnika. Nie może istnieć rejestr. Wymagany Git for Windows z zatwierdzonym OpenSSL. Wyniki próby są tymczasowe.
Dla wydań w prywatnym folderze 4VELO-OTA potrzebne są osobne certyfikaty ota-cert.pem, signing-cert.pem z niezależnie zatwierdzonymi odciskami OTA.sha256 i APK.sha256 oraz para transportowa decrypt-cert.pem i decrypt-key.pem. OTA wymaga też podpisanego app.apk. Klucze podpisu to zaszyfrowane PEM w 4VELO-OTA\ota-key.pem lub 4VELO-APK\signing-key.pem na nośniku. Podpisywany jest tylko APK o applicationId com.sport.athlete. APK wymaga Microsoft JDK 17.0.18.8-hotspot. Brak pliku lub niezgodność oznacza STOP. Nie kopiuj kluczy produkcyjnych do próby.
<!-- GUI -->

## Budowa programu do podpisu

Po scaleniu, w PowerShell 7, z czystej kopii repozytorium na scalonym commicie. Skrypt odmawia budowy z commita spoza `main` i gdy sam różni się od wersji z tego commita. Potrzebne: Python 3.12.10 (64-bit), Android build-tools 36.0.0, wskazane wyżej JDK i Git for Windows oraz sieć (git, pip). Zależności instaluje we własnym venv z [przypiętymi sumami](../../../scripts/release_gui_requirements.txt).

```powershell
pwsh -File scripts\build_release_gui.ps1 -SourceSha <40 znaków> -Python <python.exe> `
    -BuildTools <build-tools\36.0.0> -Destination <nowy folder>
```

W nowym folderze powstaje `4VELO-podpis-<12 znaków>.zip` i `SHA256SUMS.txt` z sumami ZIP i EXE. Zapisz je w telefonie. Przed rozpakowaniem porównaj sumę ZIP (`Get-FileHash`); suma samego EXE nie obejmuje reszty folderu. Na końcu budowy gotowy EXE sprawdza demo F4–F11 oraz dołączone `zipalign` i `apksigner` na jednorazowym kluczu.

## Jednorazowa konfiguracja (sekrety repozytorium)

| Sekret | Zawartość | Reguła (sprawdzana przed budowaniem; brak sekretu przerywa run) |
|---|---|---|
| `DRIVING_APK_API_URL` | origin backendu, np. `https://<host>.<tailnet>.ts.net` | dokładnie postać kanoniczna `https://<nazwa-małymi>[:port]` (bez kropki na końcu i ukośnika, bez wielkich liter, spacji i nowej linii: wszystko, co walidator by przepisał, jest odrzucane); `https`, jednoznaczna ASCII nazwa DNS; bez IP w dowolnym zapisie (`127.2`, `2130706433`, `0x7f.1`), bez `%`-escape, bez nie-ASCII/punycode, bez `localhost` / `.local` / `.internal` / `.lan` / `.home`, bez poświadczeń, ścieżki, query |
| `DRIVING_APK_TELEMETRY_URL` | origin telemetrii, np. `https://<host>.<tailnet>.ts.net:8443` | te same reguły. Telemetria jest wymagana: punkty i finalizacja przejazdu idą przez nią |
| `DRIVING_APK_ENCRYPTION_CERT` | **publiczny** certyfikat (PEM) klucza transportowego | RSA >= 3072, nieprzeterminowany; klucz prywatny jest odrzucany |

Komunikaty błędów nigdy nie ujawniają adresu. Te same reguły niejednoznaczności egzekwują `scripts/driving_apk_inputs.py`, `scripts/driving_apk_verify.py` i `mobile/app.config.js` (po normalizacji WHATWG, tak jak host widzi klient).

Klucze generuj **na serwerze testowym (4velo-home), nigdy w GitHubie**:

```bash
sudo apt install -y openssl
# Android build-tools DOKŁADNIE 36.0.0 (wersja używana przez Gradle; apksigner 37 ma inny układ wyjścia)
sdkmanager "build-tools;36.0.0" && export ANDROID_HOME="$HOME/Android/Sdk"
python3 scripts/driving_apk_local.py init-keys
```

Tworzy to `~/.4velo-driving-apk-keys/` (tryb 700) z parą transportową (`decrypt-key`) i parą podpisu właściciela (`signing-key`); wypisuje tylko odciski. `--keys` i `--out` wewnątrz repozytorium są odrzucane.

**Przed ustawieniem lub zmianą sekretów** sprawdź na serwerze, że adresy nie są zamienione (żadna kontrola w buildzie nie wykryje zamiany wartości dwóch sekretów, bo oczekiwanie buildu pochodzi z tych samych sekretów):

```bash
DRIVING_APK_API_URL=... DRIVING_APK_TELEMETRY_URL=... python3 scripts/driving_apk_local.py check-endpoints
```

Sprawdza, że adres backendu odpowiada na publiczne `/api/users/tenants/public/` listą JSON (kształt backendu; `/health/` celowo nie jest wystawiane przez Serve), a adres telemetrii na `/api/telemetry/health`, oraz że żaden z nich nie odpowiada jak druga usługa; nie wypisuje adresów (wymaga włączonego Serve). Wklej `decrypt-cert.pem` (publiczny certyfikat; **nigdy** `decrypt-key.pem`) do sekretu `DRIVING_APK_ENCRYPTION_CERT`. Klucze prywatne nie opuszczają serwera.

## Uruchomienie

GitHub -> Actions -> *Driving APK (Adam test only, encrypted)* -> Run workflow. Workflow działa **tylko z `main`** (inaczej kończy się błędem w pierwszym kroku) i wymaga Android build-tools 36.0.0 na runnerze (sprawdzane przed startem budowania). Build:

1. waliduje trzy sekrety przed instalacją czegokolwiek;
2. sprawdza wygenerowany projekt i **zbudowany APK**: scalony manifest bez cleartext / `networkSecurityConfig`; łatki bibliotek są w skompilowanym kodzie; pakiet Hermes faktycznie kieruje adres backendu do klienta API, a adres telemetrii do klienta telemetrii (niezgodność przerywa build. Każdy klient czyta adres z jednej wspólnej wartości (`apiBaseUrl.ts`, `gpsTelemetryUrl.ts`; wymusza to `scripts/driving_apk_sources.py`), którą opisują sondy `API_ENDPOINT_ROLE_PROBE` / `TELEMETRY_ENDPOINT_ROLE_PROBE`. Zamiany **wartości dwóch sekretów** nie wykryje żadna kontrola w buildzie; użyj `check-endpoints` powyżej);
3. szyfruje APK przez `openssl cms` do publicznego certyfikatu. Jawny APK nigdy nie jest artefaktem (krok kończy się błędem, gdy taki istnieje).

Wynik: artefakt `4velo-ADAM-TEST-ONLY-ENCRYPTED-<pełny SHA>` (3 dni): `*.apk.cms`, `SHA256SUMS`, `manifest.json` (bez adresów). Podsumowanie runu pokazuje **SHA-256 jawnego APK**.

## Podpis końcowy (na 4velo-home)

Pobierz artefakt na serwer i uruchom:

```bash
python3 scripts/driving_apk_local.py sign 4velo-ADAM-TEST-ONLY-<sha12>.apk.cms --sha256 <SHA-256 jawnego APK z podsumowania runu> --out ~/apk-out
```

Skrypt deszyfruje, porównuje SHA-256 z podsumowaniem runu, usuwa podpis pośredni, robi `zipalign`, podpisuje kluczem właściciela (nigdy w GitHubie) i sprawdza, że wynik jest podpisany nim, a **nie** kluczem debug (v2/v3 zweryfikowane). Pozostały plik `.idsig` jest usuwany. Wynik: `4velo-ADAM-<sha12>.apk`. Na telefon przenieś go samodzielnie (np. przez tailnet).

Autentyczność opiera się na SHA-256 z publicznego podsumowania runu i zaufaniu do Actions repozytorium; sam artefakt jest czytelny tylko z kluczem prywatnym serwera.

## Czy nazwa hosta jest widoczna?

Repozytorium i Actions są publiczne. Sekrety są maskowane w logach (dokładna wartość i pochodne formy hosta). Nie do uniknięcia: nazwa hosta jest wbudowana w APK (który w artefakcie jest zaszyfrowany), a przy HTTPS Tailscale nazwa `*.ts.net` jest publiczna w logach Certificate Transparency. Dostępność pozostaje prywatna (tylko tailnet). Wybierz neutralną nazwę maszyny.

## Aktualizacje nad istniejącą instalacją

Klucz właściciela jest stały, więc nowszy APK instaluje się **nad** starym i zachowuje niewysłane przejazdy (nie odinstalowuj wcześniej). Numer budowy (`versionCode`) to numer uruchomienia `driving-apk.yml`, więc każdy kolejny APK ma wyższy. Buildy sprzed #555 miały `1`, więc nowy instaluje się także nad nimi. Instalacja nad starą **nie była testowana na urządzeniu (NOT RUN)**.

Android nie zainstaluje APK z niższym numerem nad wyższym. Żeby wrócić do wcześniejszego kodu, cofnij zmianę na `main` i zbuduj nowy APK. Ponowienie tego samego uruchomienia zachowuje numer i SHA. Nie zmieniaj nazwy pliku `driving-apk.yml`: GitHub zacząłby liczyć od 1, a nowy APK nie zainstalowałby się nad starym. Budowa sprawdza numer w konfiguracji i w gotowym APK; numer jest też w podsumowaniu uruchomienia, `manifest.json` i w aplikacji (Ustawienia, „O aplikacji”).

Zrób kopię `signing-key`: po jej utracie trzeba przeinstalować aplikację.

## Jazda próbna 0.3.19

Znane ograniczenia i lista zmian są w [CHANGELOG](../../../CHANGELOG.md), sekcja `v0.3.19-dev`.

Przed instalacją nad 0.3.18 (numer budowy 14; ta wersja ma numer 15):

1. Zakończ jazdę (STOP) przed instalacją. Jazda nagrywana lub wstrzymana podczas aktualizacji pokaże kreskę zamiast przewyższenia.
2. Otwórz starą aplikację z siecią i wyślij niewysłane jazdy. To zabezpieczenie, bo instalacja nad starą nie była jeszcze sprawdzona na telefonie.
3. **Nie odinstalowuj** starej aplikacji: to kasuje jazdy zapisane w telefonie.
4. Zainstaluj nowy APK. Gdy Android odmówi (inny podpis lub niższy numer), przerwij i zgłoś to; nie odinstalowuj.
5. W Ustawieniach, „O aplikacji”, sprawdź wersję `0.3.19` i numer budowy zgodny z uruchomieniem. Sprawdź, czy nadal jesteś zalogowany i czy historia jest na miejscu.

Jazda:

- **Nie zmieniaj ręcznie godziny w telefonie podczas jazdy.**
- Przed startem otwórz „Sprawdź GPS”.
- Po Starcie przejedź co najmniej minutę przed pierwszą pauzą.
- Sprawdź: postój bez pauzy (średnia nie spada), pauzę i wznowienie, przycisk ze słońcem, zakończenie bez sieci i samoczynne wysłanie po powrocie sieci przy zamkniętej aplikacji, START bez zasięgu (jazda zaczyna się na telefonie, numer przychodzi po powrocie sieci), powiadomienie jazdy na ekranie blokady.

## Kontrola ustawień OTA w APK

`scripts/driving_apk_ota.py` czyta ustawienia Expo Updates z gotowego APK (#560). Workflow jeszcze go nie uruchamia: zostanie podłączony razem z włączeniem OTA. Potrzebuje Pythona 3.11 lub nowszego i `openssl`, bez narzędzi Androida.

```bash
python scripts/driving_apk_ota.py off <apk>
python scripts/driving_apk_ota.py on <apk>
```

- `off`: `ENABLED` musi być w APK i mieć wartość `false`. Brak ustawienia to odmowa, bo biblioteka uznaje wtedy OTA za włączone.
- `on`: `ENABLED=true`, dokładny adres manifestu, wersja runtime, sprawdzanie przy starcie `NEVER`, w nagłówkach tylko oczekiwany kanał, `keyid` i algorytm `rsa-v1_5-sha256`. `disableAntiBrickingMeasures`, przyjmowanie paczek niepodpisanych i łańcuch certyfikatów z odpowiedzi muszą być wyłączone. Certyfikat: jeden, o oczekiwanym odcisku SHA-256, z kluczem RSA, podpisany własnym kluczem (SHA-256), z oznaczeniami Digital Signature i Code Signing, ważny dzisiaj. Każde inne ustawienie Expo Updates w APK to odmowa.

Oczekiwane wartości dla `on` podaje się w środowisku, wszystkie są wymagane:

| Zmienna | Wartość |
|---|---|
| `OTA_EXPECTED_URL` | `https://<nazwa>/api/mobile-updates/<kanał>/manifest/`; dla serwera te same reguły co dla `DRIVING_APK_API_URL` |
| `OTA_EXPECTED_CHANNEL` | kanał |
| `OTA_EXPECTED_VERSION` | wersja runtime, czyli wersja aplikacji |
| `OTA_EXPECTED_KEY_ID` | `keyid` klucza podpisującego poprawki |
| `OTA_EXPECTED_CERTIFICATE_SHA256` | odcisk SHA-256 publicznego certyfikatu |

Ustawienie brakujące, podane dwa razy albo nieczytelne to też odmowa (kod wyjścia 1). Komunikaty podają tylko nazwy ustawień, nigdy ich wartości.

## Co ma APK

`TELEMETRY_WS_INGEST=false`, Firebase wyłączony, `VISION_FIXTURES` wyłączone, brak zmiennych E2E/auto-login, cleartext Androida wyłączony, Expo OTA wyłączone. Działają też zabezpieczenia release z `EAS_BUILD_PROFILE=production` w `mobile/app.config.js`. Nie udostępniaj ani nie publikuj APK; nie jest do Play Store.
