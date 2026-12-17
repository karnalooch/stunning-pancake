# 4VELO · przekazanie do Claude · 17.12.2026

Kontynuuj z ostatniego MASTER STATE. Najpierw odczytaj stan i potwierdź jeden następny krok.

## Zadanie koordynatora

Działaj po polsku. Właściciel produktu Adam podejmuje decyzje produktowe i wizualne. Obowiązuje RESOURCE MANAGEMENT & SAVE FIRST v1.0. Przejmujesz wyłącznie DS-01, rewalidację nawigacji PERSONAL w ALPINE IVORY FROZEN. DS-00 CLOSED. DS-01 OPEN / OWNER REVIEW. DS-02 ON HOLD. Zgoda na dalszą pracę nie stanowi formalnego odbioru.

Repo https://github.com/karnalooch/stunning-pancake · branch `design/423-first-run` · issue #423 · zweryfikowana baza przed zapisem tego dokumentu `78ab32b84689292d47b9bb11609d861d4326d24c`. Commit dodający ten dokument jest spodziewaną zmianą. Najpierw sprawdź zdalny HEAD gałęzi i różnice względem bazy. Nie resetuj drzewa. Przy braku dostępu użyj załączonego stanu, oznacz zdalną weryfikację jako niewykonaną. Nie deklaruj dostępu do GitHuba, Biblioteki, Sites ani telefonu bez potwierdzenia.

## Pierwszy krok i odbiór

Zbierz od Adama w jednej wiadomości brakujący wynik próby na Redmi Note 13. [Prywatny prototyp](https://velo-ds01-alpine-423.plaidhill3.chatgpt.site) wymaga konta właściciela. Nie wymagaj pobierania HTML, instalacji ani podawania danych logowania. Nie powtarzaj testów już potwierdzonych.

| Wejście | Po wybraniu Mapy i przycisku powrotu oczekiwany ekran |
|---|---|
| Dzisiaj → Filary | Dzisiaj |
| COMPETE | Klasyfikacja OPEN |
| COOPERATE | Wspólny cel |

Zbierz uwagi o zasięgu kciuka, proporcjach, kontraście zaznaczenia, oddzielnej Mapie i przewijaniu w poziomie. Gest systemowy w próbce wraca do wyboru scenariusza. Mapa i GPS są symulowane. Dwa zrzuty z telefonu potwierdzają tylko widok Dzisiaj w pionie przy zmienionym zoomie. Nie znamy dokładnego powiększenia. Nie uznawaj testów automatycznych za fizyczny odbiór. Czytnik ekranu, języki, słońce i rękawiczki pozostają do sprawdzenia. Rozróżnij karty filarów w treści i dolną nawigację. Bez samodzielnych zmian zatwierdzonego wyglądu.

Przy potwierdzonym błędzie technicznym odtwórz problem, popraw wyłącznie prototyp lub test, wykonaj adekwatną regresję i zachowaj dowody. Przy decyzji wizualnej przedstaw właścicielowi konkretny wybór. Po wyraźnym odbiorze DS-01 zapisz decyzję i pozostałe ograniczenia w nowym MASTER STATE. Zakończ przekazaniem stanu. Nie uruchamiaj DS-02 w ramach tego zadania.

## Źródła i dowody

- AGENTS.md oraz docs/design/4velo/README.md. Katalog stanu i raportów to docs/design/4velo/design-system/. W nim obowiązują 4VELO_MASTER_STATE_2026-12-17_DS-01_WIP.md, 4VELO_MASTER_STATE_2026-12-17_DS-00_CLOSED.md, DS01-T01_STATIC_REVIEW.md, DS01-T02/README.md, DS01-T02/fix/README.md i DS01-T03/README.md. Kryteria zawiera docs/design/4velo/Kontrola_E5/E5-DS-01.md. Starsze wpisy WIP i FAIL są historyczne tam, gdzie zastąpiły je nowsze dowody. Nie otwieraj od nowa zakończonych etapów.
- docs/design/prototypes/ zawiera check-ds01.cjs, ds01-zoom.py, e5-10/shared/navigation.css i navigation.js, e5-10/r1-f oraz e5-program-bridge. Skrypty regresji to e5-10/shared/check.py, e5-10/r1-f/tests/check.py, e5-program-bridge/tests/check.py.
- [CI #3](https://github.com/karnalooch/stunning-pancake/actions/runs/50056237125) SUCCESS 6/6 dla 3113dc5fde6d13f7843f7c6f6d969350fccd5d11. Workflow .github/workflows/4velo-ds01.yml. Zmiany samego pakietu DS01-T03 nie wyzwalają tego przebiegu. Ostatnia poprawka dotyczyła odświeżenia widoku z fragmentem #0. Lokalnie 18/18 prób dotykowych, pięć szerokości/wysokości po odświeżeniu i trzy zgodne obrazy. CI dla nowszego pakietu niepotwierdzone.
- Prywatny hosting ma własną historię. Aktualizacja GitHuba nie aktualizuje hostingu. Zgoda dotyczy wyłącznie prywatnego prototypu DS-01. Nie zmieniaj odbiorców. Zachowaj aktywny URL. Archiwum pomocnicze w Bibliotece właściciela /4VELO/4VELO_DS01_Redmi_v2.zip.

## Zasady pracy

GitHub jest nadrzędny. Oszczędzaj kontekst, sprawdzaj SHA, czytaj tylko potrzebne zmiany. Pracuj sekwencyjnie, bez równoległych edycji brancha, delegowania i płatnych usług bez polecenia. Każda jednostka ma zakres, kryterium, dowód i punkt zapisu. Zapisuj natychmiast na wskazanym branchu, dopuszczalne WIP. Po zapisie potwierdź HEAD i treść. Kopię źródeł, raportów i obrazów zachowuj w Bibliotece 4VELO, jeśli masz dostęp. Jeśli go brak, przygotuj eksport i zgłoś brak synchronizacji. Nie pozostawiaj jedynej kopii lokalnie.

Bez zmian produkcyjnych, rozszerzeń MVP, migracji, nowych PR, merge, force push, publicznego hostingu i wdrożeń aplikacji. Zachowaj SOURCE VERIFICATION INCOMPLETE, GAP-05F-12, BL-06 i pozostałe bramki. Motion & Haptics wyłącznie w propozycjach. Raportuj krótko 🟢 zweryfikowane, 🟡 w toku, 🔴 blocker. Nie pytaj o każdą czynność techniczną. Nie deklaruj wykonania bez dowodów.

## Załącznik · pełny MASTER STATE z GitHuba na bazie wskazanej powyżej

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

