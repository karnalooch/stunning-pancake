# Próba poprawek przez internet na emulatorze (#560, krok 0)

Gałąź `proba/ota-krok-0`. Nie scalamy jej, po próbie ją usuwamy. Klucze są testowe, serwer działa na tym samym komputerze co emulator. Prawdziwej aplikacji, serwera domowego i telefonów nie dotykamy.

Skrypty sprawdzono bez emulatora: klucze, eksport, podpisywanie i serwer. `telefon.py` i całej tej listy nikt jeszcze nie uruchomił. Wpisuj przy każdej próbie: PASS, FAIL albo NOT RUN i co było widać.

## Przygotowanie

1. Ten katalog roboczy musi być na gałęzi `proba/ota-krok-0`. Potrzebny jest Python ze środowiska backendu (Django, cryptography) i `adb`. Katalog próby to `D:/orca/tools/4velo-ota-proba`; inny wskazuje zmienna `PROBA_DIR`. Są w nim klucze i gotowe eksporty kodu, więc `klucze.py` i `paczka.py eksport` nie trzeba powtarzać.
2. Emulator: obraz x86_64 z Google APIs, bez Play Store (ma `su`, potrzebne do ubijania aplikacji i zmiany zegara), język polski, zegar zgodny z komputerem. Jeden uruchomiony.
3. Pobierz APK z artefaktu budowy. Porównaj SHA-256 z plikiem `sprawdzenie.txt`.
4. `python proba-ota/paczka.py podpisz <plik APK>`. Gdy APK ma mniej niż 31 minut, skrypt powie, ile poczekać. Zapisuje paczki od nowa, więc rób to raz, przed próbami.
5. `python proba-ota/paczka.py sprawdz`: wszystkie wiersze mają zaczynać się od OK.
6. W osobnym oknie: `python proba-ota/serwer.py`.
7. `adb install <plik APK>`, potem `python proba-ota/telefon.py start`. Zaloguj się dowolną nazwą i hasłem, wybierz „Miasto próby”, daj zgodę na lokalizację „Zawsze” i dokładną.

Na każdym ekranie jest żółty napis z nazwą działającego kodu. Teraz: „PRÓBA: kod z APK”. Numer poprawki jest też w Ustawieniach, w części „O aplikacji”.

Skróty używane niżej:

- **serwer** `x`: `python proba-ota/serwer.py ustaw x`
- **od nowa**: `python proba-ota/telefon.py ubij`, potem `start`. Aplikacja pyta o poprawkę przy starcie, więc po każdej zmianie serwera zrób „od nowa”.
- **pasek**: „Jest poprawka aplikacji.” z przyciskiem „Zainstaluj teraz”
- **zainstaluj**: `python proba-ota/telefon.py dotknij "Zainstaluj teraz"`
- logi: `python proba-ota/telefon.py logi`, pytania do serwera: okno serwera albo `serwer.log`

Adres serwera jest w logach, ale tylko `10.0.2.2`. Zrzuty i logi zostają w katalogu próby, nie w repo.

## A. Działanie, w tej kolejności

Na początku: serwer `poprawki=serwer paczka=brak kbps=0 utnij_kb=0 jazda=tak`.

| Nr | Zrób | Ma być |
| --- | --- | --- |
| A1 | od nowa | Brak paska. Napis „kod z APK”. Serwer odpowiedział 204. |
| A2 | serwer `paczka=r1`, od nowa, zainstaluj | Pasek, pobieranie, ponowny start. Napis „poprawka 1” i obrazek obok. W Ustawieniach poprawka 1. Pobrane zostały tylko pliki, których nie ma w APK (okno serwera). |
| A3 | `telefon.py siec nie`, od nowa, potem `siec tak` | „poprawka 1” z obrazkiem, aplikacja działa bez sieci. |
| A4 | serwer `paczka=r2 kbps=300`, od nowa, zainstaluj i w trakcie pobierania `siec nie` | Po chwili „Nie udało się zainstalować poprawki”. Dalej „poprawka 1”. |
| A5 | `siec tak`, od nowa, zainstaluj, w trakcie `telefon.py ubij`, potem `start` | Dalej „poprawka 1”, pasek wraca. |
| A6 | serwer `utnij_kb=2000`, od nowa, zainstaluj | Błąd instalacji, dalej „poprawka 1”. |
| A7 | serwer `utnij_kb=0 kbps=0`, dotknij „Spróbuj jeszcze raz” | „poprawka 2”, inny obrazek. |
| A8 | serwer `poprawki=503`, od nowa | Brak paska i brak komunikatu, aplikacja działa na „poprawka 2”. |
| A9 | serwer `poprawki=milczy`, od nowa | Jak A8. |
| A10 | wyłącz okno serwera, od nowa, włącz je z powrotem | Jak A8. |
| A11 | serwer `poprawki=serwer paczka=r3-psuje`, od nowa, zainstaluj | Zepsuta poprawka nie zostaje: aplikacja sama albo najpóźniej po drugim `start` działa na „poprawka 2”. Zapisz, ile razy się zamknęła. |
| A12 | od nowa, dwa razy | Zepsuta poprawka nie jest proponowana ponownie. |
| A13 | serwer `paczka=powrot`, od nowa, zainstaluj | Napis „kod z APK”, w Ustawieniach poprawka: brak. |
| A14 | od nowa | Dalej „kod z APK”, bez paska. |
| A15 | serwer `paczka=r4`, od nowa, zainstaluj | „poprawka 4”. |

## B. Jazda

Zacznij od czystej aplikacji: `adb shell pm clear com.fourvelo.proba.ota`, `start`, zaloguj się jak w Przygotowaniu. Serwer `poprawki=serwer paczka=brak kbps=0`. Jazdę symuluje `python proba-ota/telefon.py jedz 60`. Jazdę kończy `python proba-ota/telefon.py przytrzymaj "Zakończ jazdę" 1800`. Po każdej zakończonej jeździe uruchom `python proba-ota/serwer.py jazdy`: ma być „numery bez luk”, zero powtórzonych i koniec jazdy.

| Nr | Zrób | Ma być |
| --- | --- | --- |
| B1 | START, `jedz 60`, serwer `paczka=r1`, w tle i z powrotem | W czasie jazdy brak paska. |
| B2 | pauza, 20 s, wznów, `jedz 30`, zakończ | Brak paska podczas pauzy. Po końcu jazdy pasek może się pokazać. Jazda cała na serwerze. |
| B3 | serwer `kbps=150`, od nowa, zainstaluj, od razu START i `jedz 60` | START działa od razu. Pobieranie kończy się w trakcie jazdy, ale aplikacja nie uruchamia się ponownie. Dalej „kod z APK”. |
| B4 | w tej samej jeździe: pauza, wznów, zakończ, potem zainstaluj | Jazda cała na serwerze. Ponowny start dopiero teraz, „poprawka 1”. |
| B5 | `pm clear`, zaloguj się, powtórz B3, ale po pobraniu zrób `telefon.py ubij` w trakcie jazdy, potem `start` | Znane ograniczenie: po takim ubiciu rusza pobrana już „poprawka 1”. Jazda ma być dalej otwarta, a po `jedz 30` i zakończeniu cała na serwerze. Zapisz, czy coś wymagało dotknięcia. |
| B6 | serwer `paczka=r2 jazda=nie kbps=0`, START, `jedz 30`, zakończ, od nowa, zainstaluj, potem serwer `jazda=tak` | Niewysłana jazda nie blokuje instalacji. Po aktualizacji do „poprawka 2” jazda wysyła się cała. |

## C. Odmowy

Nasz serwer takich paczek nie wyda, dlatego tu wydaje je prosty serwer bez kontroli. Zacznij od „poprawka 4”: `pm clear`, zaloguj się, serwer `poprawki=serwer paczka=r4 kbps=0 jazda=tak`, od nowa, zainstaluj. Potem przed każdą próbą serwer `poprawki=prosty paczka=<nazwa>` i od nowa. Złe paczki mają w Ustawieniach numery od 40 w górę, a żółty napis zawsze „poprawka 4”, więc **patrz na numer w Ustawieniach**. Po każdej próbie zrób jeszcze raz od nowa: ma zostać poprawka 4.

| Nr | Paczka | Ma być |
| --- | --- | --- |
| C1 | `brak-podpisu` | Brak paska. W logach błąd podpisu. |
| C2 | `obcy-klucz` | Jak C1. |
| C3 | `inny-keyid` | Jak C1. |
| C4 | `zmieniony-manifest` | Jak C1. |
| C5 | `inny-kanal` | Brak paska. |
| C6 | `starsza-data` | Brak paska. |
| C7 | `starsza-data-z-filtrem` | Brak paska. |
| C8 | `nizszy-numer` | Brak paska. |
| C9 | `powrot-stary` | Brak paska, nie wraca do kodu z APK. |
| C10 | `zmieniony-plik` | Pasek jest. Po „Zainstaluj teraz” błąd instalacji. |
| C11 | `inna-wersja` | Pasek może się pokazać, bo aplikacja porównuje kanał i numer. Po instalacji dalej poprawka 4. |

Wygasły certyfikat (C12). Serwer `poprawki=prosty paczka=podmiana-obcy-klucz`: pierwsza odpowiedź jest dobra i służy za porównanie.

1. Od nowa: pasek jest. Nie instaluj.
2. Przesuń zegar emulatora o 61 dni: `adb shell settings put global auto_time 0`, potem `adb shell su 0 date <MMDDggmmRRRR>`.
3. Ustaw serwer jeszcze raz tak samo i zrób od nowa: pasek ma się nie pokazać, w logach błąd certyfikatu.
4. Przywróć zegar: `adb shell settings put global auto_time 1` i sprawdź `adb shell date`. Certyfikat HTTPS jest ważny dłużej, więc reszta ma działać także w kroku 3.

Odpowiedź podmieniona między sprawdzeniem a pobraniem. Pierwsza odpowiedź serwera to dobra poprawka 40, następna jest zła. Zainstaluj, zapisz komunikat i numer, potem od nowa i **zapisz numer drugi raz**. Przed każdą próbą wróć do czystej „poprawka 4” jak na początku części C.

| Nr | Paczka | Ma być |
| --- | --- | --- |
| C13 | `podmiana-obcy-klucz` | Błąd instalacji, dalej poprawka 4, także po „od nowa”. |
| C14 | `podmiana-starsza-data` | „Nie ma nowej poprawki.”, dalej 4, także po „od nowa”. |
| C15 | `podmiana-inny-kanal` | Bez ponownego startu, dalej 4. **Po „od nowa” wynik jest niepewny**, patrz niżej. |
| C16 | `podmiana-nizszy-numer` | Jak C15. |

C15 i C16 sprawdzają hipotezę z czytania kodu `expo-updates`. Aplikacja odrzuca taką paczkę dopiero po pobraniu, a biblioteka przy następnym starcie wybiera najnowszą datą z pobranych i nie zna naszego kanału ani numeru. Jeśli po „od nowa” numer zmieni się na 44 albo 1, to jest FAIL i ważny wynik, nie błąd próby. Taka paczka musi być podpisana naszym kluczem, więc obcy jej nie zrobi.

## Po próbie

1. `adb uninstall com.fourvelo.proba.ota`, zatrzymaj serwer.
2. Raport: tabela z wynikami, SHA-256 APK, wersja obrazu emulatora, czego nie uruchomiono.
3. Po ocenie: usuń gałąź i katalog `D:/orca/tools/4velo-ota-proba` z kluczami.
