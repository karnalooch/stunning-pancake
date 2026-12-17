# 4VELO · DS01-T02 · 17.12.2026 · #423

Testy automatyczne nawigacji PERSONAL zakończone. DS-01 czeka na odbiór właściciela. ALPINE IVORY FROZEN. Bez zmian w kodzie aplikacji, stylach i trasach.

## Źródła i odtworzenie

Baza ed161147298a979669351108ba5b4682079c1148, branch design/423-first-run. Zakres określa Kontrola_E5/E5-DS-01.md. Lokalnie pobrano tylko pliki potrzebne do testów przez API repozytorium i sprawdzono identyfikatory blobów Git, w tym Regular.ttf i InstrumentSans.ttf. Brak pełnego checkoutu lokalnego. Skrypt testowy 5a9815d67c2533b805fcd94b377ef9177e0e07ec. Wersja testowana w [CI #1](https://github.com/karnalooch/stunning-pancake/actions/runs/50053115618) to 5f834b72c47cf279528831d92870eceffa621d2f. Późniejsze commity obejmują dowody i dokumentację poza zakresem wyzwalacza.

Z docs/design/prototypes uruchomić poniższe polecenia z Playwright, playwright-core oraz Pillow. CHROMIUM i FIREFOX opcjonalnie wskazują własne binaria. Lokalne środowisko użyło Chromium 152.0.7977.0 z @sparticuz/chromium oraz Firefox 153 z Playwright. W CI obie biblioteki Playwright mają wersję 1.62.0.

~~~sh
node --check check-ds01.cjs
node check-ds01.cjs chromium
node check-ds01.cjs firefox
python e5-10/shared/check.py
python e5-10/r1-f/tests/check.py
python e5-program-bridge/tests/check.py
python ../4velo/design-system/DS01-T02/verify.py
python ../4velo/design-system/DS01-T02/zoom.py
python ../4velo/design-system/DS01-T02/hits.py
~~~

Z katalogu repozytorium uruchomić python docs/design/4velo/design-system/DS01-T02/check_workflow.py z PyYAML. Lokalny test RUN/SKIP i składni shell przeszedł. Workflow działa po pushu na wskazaną gałąź przy zmianach w ścieżkach prototypów lub samego workflow. Uprawnienia contents read, limit 12 minut. Logi i obrazy w artefakcie 17114114956 z retencją 7 dni. Metadane, digest oraz kody wyjścia w ci.json. Potwierdzono pobranie przez konektor. Osobna trwała kopia lokalnych dowodów w Bibliotece 4VELO.

## Ustalenia

- firefox-before.json zawiera pierwszy FAIL. Różnice RGB w obu bridge ograniczone do wiersza y=90 z 91 przy 454/100% oraz y=165 ze 166 przy 844/200%. Zrzut elementu zaokrąglał kadr na zewnątrz. Zgodnie z shared/check.py porównujemy całe piksele wnętrza do floor(height), bez tolerancji kolorów. Naturalne zrzuty pozostają pełne. Normalizacja dotyczy tylko porównania wnętrza.
- results-chromium.json i results-firefox.json potwierdzają na silnik 36 układów, 216 przycisków co najmniej 48 × 48 CSS px, 24 pary obrazów, 48 aktywacji na 390 px, 12 kontroli aktywnej Mapy i 6 faktycznych powrotów Enterem. Wszystkie zaliczone. Sprawdzono IS 400 i 700, fokus H1, Tab i obrys 3 px bez dodatkowej reguły fokusu. verify.py ponownie dekoduje PNG i weryfikuje pomiary niezależnie od statusu skryptu. Bez zewnętrznego recenzenta.
- regression.log zawiera 10 wyników shared, 5 R1 F, 14 bridge. Trzy procesy Chromium zakończone kodem 0. Zdalne pięć poleceń także zwróciło 0.
- Skale 100/200% w głównym teście dotyczą rozmiaru tekstu. Oddzielny pomiar prawdziwego zoomu witryny w Firefoksie zmienił szerokość 780 na 390 CSS px i devicePixelRatio 1 na 2 przy niezmienionych 16 px. Wszystkie 6 układów i 36 środków pól przeszło kontrolę elementFromPoint. W pierwszej próbie Playwright click na ekranie powitalnym zgłosił przechwycenie kliknięcia przy zoomie. Kontrola środka wskazała właściwy przycisk. Wejście do testu wykonano klawiaturą. Fizyczne kliknięcie przy zoomie i rzeczywisty zoom Chromium pozostają niepotwierdzone.
- Na 320 px przy tekście 200% Aktywności i Organizacje łamią się wewnątrz słów. To wymaga oceny czytelności właściciela. Zachowano układ, kontrast, oddzielną Mapę i przewijanie długiej strony. Pozostają próby urządzeniowe z E5-DS-01, w tym czytniki ekranu, gest cofania, obsługa jedną ręką, języki, słońce i rękawiczki. Brak odbioru produktu, GPS i działania mapy. DS-02 ON HOLD.
