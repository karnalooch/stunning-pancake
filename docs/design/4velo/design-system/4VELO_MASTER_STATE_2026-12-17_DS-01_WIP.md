# 4VELO · MASTER STATE DS-01 · 17.12.2026 · W TOKU
design/423-first-run · #423 · baza 6ec09953ab5c8170c640d5fef5aa0b1347d70269 · bez nowego PR i merge.
ALPINE IVORY. PRODUCT-00–06 i 07A–D CLOSED. 07E IN PROGRESS 0/20. E1 32/32 B, E2 6/6, E3 03.6 wizualnie zatwierdzone, E5.10 R1 A–D odebrane, E–F techniczne. DS-00 APPROVED/FROZEN/CLOSED. SOURCE VERIFICATION INCOMPLETE. Zachować cały MASTER STATE DS-00, GAP-05F-12, BL-06 i pozostałe bramki.
## DONE
Odczyt README, DS-00, recovery, Plan, Kontrola, E5-DS-01, v2.19 (tekst 07D zawarty w załączniku A), E2 v0.2, DS i REQ. Brak odzyskanej poprawki. DS-07E-16. Wykonano kontrolę renderera JS 14/14 (data-id i data-action × 6 pozycji i ride, osobna Mapa, aria-current). R1 F i bridge po renderze kierują fokus na h1. Osobny problem CSS dotyczy powrotu fokusu na aktywną Mapę. Selektor aria-current wygrywał z focus-visible. Korekta wyrównuje specyficzność w dwóch gospodarzach, reguła fokusowa występuje później. Bez zmiany palety i tras.
## W toku
Kandydat techniczny. W docs/design/prototypes uruchomić node check-ds01.cjs z playwright-core i przeglądarkami, także z argumentem firefox. Test diagnostyczny porównuje styl z dodatkową regułą, zapisuje JSON i obrazy. Zweryfikować wyniki, fonty, powrót i piksele oraz trzy dotychczasowe check.py. Pierwsze próby Work przerwane przez brak pliku i timeout. CI niesprawdzone. Nie przyjmować historycznych 30/108/18 ani bieżących prób przeglądarkowych za PASS bez logów. Sprawdzić kopię w Bibliotece. Nie powtarzać DS-00. Bez DS-02 do odbioru właściciela, bez zmian aplikacji. Proporcje, kontrast, oddzielna Mapa i długa strona do decyzji właściciela.

## Log Chromium przed zmianą pliku CSS (bez fontów projektu)
Sześć aktywacji Mapy w trzech kontekstach kierowało na H1 Mapa. Tab prowadził odpowiednio do Wróć do Dzisiaj, Wróć do klasyfikacji, Wróć do celu. Aktywna Mapa przy focus-visible miała rgb(105, 64, 25) solid 2px przed i po próbie wstrzyknięcia reguły do head. Arkusz navigation.css podłączony później. W teście doprecyzowano selektor aktywnego pola. W obu bridge odchylenia geometrii lub pikseli 320/200%, 454/100%, 844/200%. Powtórzyć na fontach i fizycznym pliku CSS. Brak odbioru.

## Checkpoint DS01-T02 — harness WIP
Branch design/423-first-run; #423. Harness commits 49f0ca1bf9c8710b98b95078eddc80e981ae0a58 and 7aff2ce9c0a3bd7eaf42172e0c436de5ec43ed9f. Remote file readback verified. Static second pass: launch failure capture, incremental focus evidence, engine/context-specific natural and normalized screenshots, exact outline assertion. No production changes. Runtime and syntax execution NOT RUN; project font identity verification, actual return activation, browser zoom, and independent review remain open. Root font scaling is not browser zoom. CI not checked. Library copy pending. DS01-T01 DONE; DS01-T02 WIP; DS-02 ON HOLD. Next: execute harness and three existing check.py scripts, resolve technical failures, retain evidence; owner acceptance required before DS-02.

## Aktualny checkpoint · 17.12.2026 · po CI #1

Ten wpis aktualizuje wcześniejsze statusy WIP oraz NOT RUN. DS-00 CLOSED, DS01-T01 DONE, DS01-T02 DONE w zakresie automatycznym. DS-01 OPEN / OWNER REVIEW. DS-02 ON HOLD. Zachować SOURCE VERIFICATION INCOMPLETE, GAP-05F-12, BL-06 i pozostałe bramki. Bez nowego PR, merge, migracji, wdrożenia i rozszerzenia MVP.

Na design/423-first-run, #423, wykonano lokalnie oba silniki i 3 regresje. CI [50053115618](https://github.com/karnalooch/stunning-pancake/actions/runs/50053115618) SUCCESS 5/5 dla 5f834b72c47cf279528831d92870eceffa621d2f. Artefakt 17114114956 dostępny do 24.12.2026 według API. [Raport i ograniczenia](DS01-T02/README.md) w 711c715ae718148270430b6b4bc73005d4a9ab49. Weryfikacja PNG i JSON oraz osobny test zoomu Firefox zaliczone lokalnie. Późniejsze dowody nie zmieniają prototypu. Bez ponawiania zweryfikowanych testów na tych samych źródłach.

Następny krok to ocena właściciela na podstawie naturalnych zrzutów, zwłaszcza podziału słów przy 320 px i tekście 200%, proporcji, kontrastu, oddzielnej Mapy oraz przewijania. Pozostają próby na urządzeniach, kliknięcie przy zoomie Firefox i zoom strony Chromium. Nie zamykać DS-01 bez odbioru. Kopia w /4VELO, pakiet 4VELO_DS01_T02_2026-12-17.zip.

## 17.12.2026 · poprawka po rewalidacji DS-01

Aktualizacja po 50c8c93. Naprawiono łamanie etykiet w prototypie i dodano regresję. CI [#2](https://github.com/karnalooch/stunning-pancake/actions/runs/50055215697) SUCCESS 5/5 dla 210df13f540a0a13e82dc57283a8176c41e2e173. Firefox przy zoomie 200% zaliczył test kliknięć po kalibracji współrzędnych. [Raport](DS01-T02/fix/README.md) i kopia 4VELO_DS01_fix_210df13.zip. Zachować wcześniejsze bramki. DS-01 OPEN / OWNER REVIEW. Do oceny naturalny układ, kontrast, proporcje, osobna Mapa i długa strona. Pozostają próby urządzeniowe i rzeczywisty zoom Chromium. DS-02 ON HOLD.

## DS01-T03 · 17.12.2026 · test mobilny gotowy

CI [#3](https://github.com/karnalooch/stunning-pancake/actions/runs/50056237125) na 3113dc5fde6d13f7843f7c6f6d969350fccd5d11 SUCCESS 6/6, w tym rzeczywisty zoom Chromium. [Dowody i instrukcja](DS01-T03/README.md). Pakiet offline w Bibliotece 4VELO. Następny krok to próba właściciela na Redmi i odbiór wizualny. Bez zmian produktu. Wszystkie wcześniejsze ograniczenia pozostają. DS-01 OPEN, DS-02 ON HOLD.

## 17.12.2026 · DS01-T03 · Redmi — odbiór częściowy techniczny, bez akceptacji właściciela

Dwa zrzuty użytkownika z Redmi Note 13 potwierdzają wyświetlenie Dzisiaj w pionie, sześć czytelnych etykiet nawigacji i cztery nazwy kart na tym ekranie. Właściciel zmieniał zoom. Nie znamy dokładnych skal ani pozycji przewinięcia. Nie przypisujemy im przyczyny ucięcia nagłówka. Brak potwierdzenia gestów, ergonomii, TalkBack i pracy w terenie.

Przy bezpośrednim wejściu z #0 skrypt uruchamiał się podczas parsowania menu. Przy 390 px pozostawało 343,22 px. Po przeniesieniu uruchomienia do load sprawdzono odświeżenie w pięciu rozmiarach (redmi.py, redmi.json). Limit main 454 px pozostaje celowy w prototypie. Przy 510 px zmierzono marginesy 28 px. Elastyczna przestrzeń przed belką zmienia się z wysokością. Bez zmiany stylów. Lokalna regresja 18/18, trzy zrzuty identyczne. Prywatny podgląd https://velo-ds01-alpine-423.plaidhill3.chatgpt.site · źródło 20e58d95b98c6dec5ecdbe4d9ca88961d60d6a6d. Stary 4VELO_QR.png w archiwum prowadzi do wersji offline, używać adresu prywatnego. CI #3 dotyczy poprzedniej rewizji, brak nowego przebiegu dla pakietu.

Motion & Haptics — propozycja do późniejszego rozpatrzenia, poza bieżącym zakresem. Uwzględnić ograniczenie ruchu, opcjonalne wibracje, sygnały alternatywne i oszczędność energii podczas jazdy. Bez zmian MVP. DS-01 OPEN, DS-02 ON HOLD. Kolejny krok to próba Mapy i powrotu przez właściciela oraz ocena rozmieszczenia na Redmi. Wszystkie wcześniejsze blokady pozostają.


## 17.12.2026 · DS01-T03 · Redmi — wynik próby właściciela

Adam wykonał próbę na Redmi Note 13 (prywatny podgląd, pion) według listy A1–A3 i B4–B8. Zgłoszony wynik: „wszystko git”, czyli powrót z Mapy do Dzisiaj, Klasyfikacji OPEN i Wspólnego celu OK oraz zasięg kciuka, proporcje, kontrast zaznaczenia, osobna Mapa i brak przewijania w poziomie bez uwag. Jedna uwaga wizualna: ikona roweru (Aktywności) w dolnej nawigacji wymaga dopracowania. To jest wynik testu, nie formalny odbiór DS-01. Szczegółowe odpowiedzi punkt po punkcie nie zostały podane.

Następny krok: warianty ikony Aktywności do wyboru przez właściciela, bez zmiany pozostałych ikon, palety i układu. Po wyborze zmiana wyłącznie w e5-10/shared/navigation.js, regresja i CI. Czytnik ekranu, języki, słońce i rękawiczki nadal niesprawdzone. Wszystkie wcześniejsze bramki pozostają. DS-01 OPEN / OWNER REVIEW, DS-02 ON HOLD.

## 17.12.2026 · DS-01 · ikona Aktywności — decyzja właściciela

Adam wybrał wariant „2 · Kolarz w ruchu” z drugiej rundy (podgląd w Bibliotece projektu: ds01/ikona-roweru-warianty-v2.png). Zmiana wyłącznie ścieżki SVG Aktywności w e5-10/shared/navigation.js, ta sama siatka 24, grubość 1,55 i zaokrąglenia co pozostałe ikony belki. Bez zmiany innych ikon, palety, układu ani tras. Lokalnie node check-ds01.cjs chromium zakończony kodem 0. Pełna regresja w CI 4VELO DS-01 po pushu. Prywatny hosting i pakiet offline nadal pokazują starą ikonę, wymagają osobnej aktualizacji. Stara ikona pozostaje w e5-10/activity-flow i e5-10/ride-flow, poza zakresem DS-01. DS-01 OPEN / OWNER REVIEW, DS-02 ON HOLD.

CI [#4](https://github.com/karnalooch/stunning-pancake/actions/runs/50075337530) SUCCESS 6/6 dla d6763dad7ced760f29fbe6e5a522981a53febb05 (zmiana ikony Aktywności). Hosting i pakiet offline nadal bez aktualizacji.
