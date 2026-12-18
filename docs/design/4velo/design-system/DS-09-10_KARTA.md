# DS-09/10 · Karta etapów · Jazda (RIDE) oraz wydajność i bateria · PRZYGOTOWANE, NIEROZPOCZĘTE

> Status: **PRZYGOTOWANE, NIEROZPOCZĘTE.** Paczka z sekcji 7 zatwierdzona (rejestr w sekcji 7). Start wymaga odrębnej zgody Adama po DS-08 oraz spełnienia zależności z sekcji 3. Bez PR, merge i wdrożeń w ramach tej karty.
> Data: 2026-12-18 · Podstawa: wiersze DS-09 i DS-10 w [DS-04-12_KARTY_PROPOZYCJA.md](DS-04-12_KARTY_PROPOZYCJA.md), [checkpoint DS-06/07](4VELO_DS-06-07_CHECKPOINT_2026-12-18.md), [MASTER STATE DS-06/07](4VELO_MASTER_STATE_2026-12-18_DS-06-07_CLOSED.md), [DS-05_KARTA.md](DS-05_KARTA.md) (DS05-P05), [DS-08_KARTA.md](DS-08_KARTA.md). Wzór struktury: [DS-08_KARTA.md](DS-08_KARTA.md).
> Dwa etapy na jednej karcie, bo oba wymagają tego samego: fizycznego telefonu, aplikacji do pomiarów i jazdy testowej. Zamykane osobno (DS-09, potem DS-10).

## 1. Cel

**DS-09 · Jazda (RIDE):** czytelność w słońcu i nocą, tryb ciemny, ciągłość zapisu jazdy, stany braku lokalizacji oraz orientacja pozioma w RIDE. Zamyka L10, L12 i część L13 (rejestr: [DS02_RAPORT_ODBIOROWY.md](DS02_RAPORT_ODBIOROWY.md#rejestr-ograniczeń)).

**DS-10 · Wydajność i bateria:** płynność, zużycie baterii i pamięci w jeździe oraz poza nią. Zamyka część L13.

Wielkość: duża (oba). **Brak pomiaru na urządzeniu** to stan wyjściowy całości; żaden wynik z przeglądarki ani emulatora nie jest pomiarem na telefonie.

## 2. Zakres i poza zakresem

**Zakres DS-09:** czytelność panelu prędkości i wskaźników w pełnym słońcu i w nocy (L10: ramka 1,85:1, linie siatki 2,19:1), spójny tryb ciemny RIDE (L12), wdrożenie stanu „Lokalizacja jest wyłączona” zaprojektowanego w [DS06-P05](DS06-P0x/P05/README.md), rozróżnienie braku uprawnień od awarii GPS, orientacja pozioma w RIDE (DS05-P05 = C), ciągłość zapisu jazdy przy utracie sygnału, zablokowanym ekranie, przejściu aplikacji w tło i niskiej baterii, ruch i haptyka na telefonie (reszta pomiaru z DS-07/DS-08), jazda testowa w terenie.

**Zakres DS-10:** płynność (klatki, opóźnienie dotyku), zużycie baterii na godzinę jazdy (GPS, ekran, mapa), pamięć i stabilność przy długiej jeździe, budżety wydajności z progami pass/fail, pomiary na fizycznym telefonie.

**Poza zakresem:** nowe układy (DS-05), nowe stany inne niż brak lokalizacji w RIDE (DS-06), nowe animacje (DS-07, w RIDE nadal statyczne), dostępność (DS-08), regresja CI jako osobny etap (DS-11), MVP, wdrożenia produkcyjne, migracje, admin, zmiany backendu, nowe zależności bez zgody. Poprawki wyglądu poza listą z sekcji 7 wymagają osobnej decyzji.

## 3. Zależności i warunki startu

| Zależność | Stan na 2026-12-18 | Wpływ |
|---|---|---|
| DS-08 (dostępność, rękawiczki, TalkBack, DS08-DEV) | PRZYGOTOWANE, NIEROZPOCZĘTE ([DS-08_KARTA.md](DS-08_KARTA.md)) | DS-09 startuje po DS-08 (wiersz w [propozycji](DS-04-12_KARTY_PROPOZYCJA.md)); wspólna sesja z telefonem możliwa tylko po osobnej zgodzie |
| Stan braku lokalizacji w RIDE, przeniesiony z DS-06 | zaprojektowany ([P05](DS06-P0x/P05/README.md)), niewdrożony; dziś RIDE pokazuje tylko „Brak sygnału GPS” ([checkpoint](4VELO_DS-06-07_CHECKPOINT_2026-12-18.md)) | wdrożenie w DS-09 po osobnej zgodzie i pomiarze na urządzeniu |
| Orientacja pozioma z DS-05 (DS05-P05 = C) | w DS-05 tylko kontrola braku ucięcia przy 568×320; wsparcie poziome w RIDE zależy od prób w terenie | decyzja i próby w DS-09 (P03) |
| Fizyczny telefon i czas Adama na jazdę testową | brak pomiarów | bez niego żadne kryterium urządzeniowe nie może być zamknięte |
| Aplikacja mobilna do pomiarów: [PR #426](https://github.com/karnalooch/stunning-pancake/pull/426) (Expo, docs operations, ikony PNG paska zakładek) | Draft, niescalony, z manifestami (nie auto-merge); stan sprawdzić przed startem | pomiary wymagają działającej aplikacji Expo; merge #426 wymaga osobnej zgody |
| Build Androida | brak potwierdzonego builda do pomiarów | build tylko jako jawny dowód na dokładnym SHA zgodnie z AGENTS.md (Proof Broker / `workflow_dispatch`); nie na rutynowym PR |
| DS-07 (ruch, haptyka) | ZAMKNIĘTE; haptyka tylko jako zasady | pomiar na telefonie w DS-09; budżet ruchu (≤ 200 ms) kontrolowany w DS-10 |
| DS-03 (komponenty, pola dotyku) | ZAMKNIĘTE | bez zmian |

**Warunek startu DS-09:** telefon z Androidem, działający build aplikacji (z #426 po decyzji o merge albo build z gałęzi roboczej), termin jazdy testowej (paczka z sekcji 7 zatwierdzona). **Warunek startu DS-10:** DS-09 zamknięte albo jawnie rozdzielone, ten sam telefon i build.

## 4. Zadania (jeden właściciel na zadanie)

| ID | Zadanie | Właściciel | Wynik | Zmienia kod/prototypy |
|---|---|---|---|---|
| DS09-T01 | Spis RIDE: stany i wskaźniki, kontrasty L10, tryb ciemny L12, ścieżka zapisu jazdy i GPS (tylko odczyt kodu), lista scenariuszy utraty sygnału i zapisu | Wykonawca DS-09 | `DS09-T01/README.md` + JSON generowany skryptem | nie |
| DS09-T02 | Protokół jazdy testowej: sprawdzian słońce/noc, GPS, zapis, przejście w tło, niska bateria, orientacja pozioma, haptyka; tabela wyników do wypełnienia | Wykonawca DS-09 | `DS09-T02/PROTOKOL.md` | nie |
| DS09-P0x | Zmiany wybrane przez Adama (sekcja 7): stan braku lokalizacji w RIDE, kontrast L10, orientacja pozioma | Wykonawca DS-09 | `DS09-P0x/README.md`, osobny commit na decyzję | tak, po decyzji |
| DS09-DEV | Jazda testowa na fizycznym telefonie wg protokołu | Adam z wykonawcą | wypełniony protokół i surowe logi | nie |
| DS-09-ZAM | Zamknięcie: raport, rejestr odstępstw, suma SHA-256, MASTER STATE | Archiwista | zamknięcie L10, L12, części L13 | nie |
| DS10-T01 | Budżety wydajności z progami (klatki, opóźnienie, bateria %/h, pamięć) i metoda pomiaru | Wykonawca DS-10 | `DS10-T01/README.md` | nie |
| DS10-DEV | Pomiary na fizycznym telefonie: jazda 60 min i sesja bez jazdy, tryb dzienny i nocny, ekran włączony i zablokowany | Adam z wykonawcą | surowe dane i podsumowanie z wersją aplikacji i SHA | nie |
| DS10-P0x | Optymalizacje wybrane po pomiarach, tylko w granicach z sekcji 7 | Wykonawca DS-10 | `DS10-P0x/README.md`, osobny commit na decyzję | tak, po decyzji |
| DS-10-ZAM | Zamknięcie: raport, odstępstwa, SHA-256, MASTER STATE | Archiwista | zamknięcie części L13 | nie |

Kolejność: DS09-T01 → T02 → P0x → DEV → ZAM; potem DS10-T01 → DEV → P0x → ZAM. Pliki wspólne zamrożone wg zasad DS-06/07 (jedna kolejka zmian). Poprawki logiki GPS i zapisu jazdy poza prototypami to osobne Issue (aplikacja mobilna/backend), nie część tej karty.

## 5. Kryteria odbioru i dowody

**DS-09**

1. Panel prędkości i kluczowe wskaźniki czytelne w pełnym słońcu i nocą na telefonie; wynik w protokole (ocena Adama + zdjęcia/zrzuty z urządzenia). L10 zamknięte pomiarem albo jawnym odstępstwem.
2. Tryb ciemny RIDE spójny z tokenami; kontrasty informacyjnych elementów ≥ 3:1 (WCAG 1.4.11), tekst ≥ 4,5:1; kontrola automatyczna w CI zielona. L12 zamknięte decyzją P02.
3. Stan „Lokalizacja jest wyłączona” wdrożony po zgodzie, odróżnialny od „Brak sygnału GPS”; stan niesiony nie tylko kolorem (DS00-08).
4. Zapis jazdy: dla każdego scenariusza z T01 (utrata GPS, tło, blokada ekranu, niska bateria, przerwanie) udokumentowane zachowanie i wynik z urządzenia: brak utraty zapisanych punktów, brak cichej utraty jazdy, widoczny stan dla użytkownika.
5. Orientacja pozioma wg decyzji P03; brak ucięcia treści (`layout_check.py` 568×320 zielony).
6. Wszystkie dotychczasowe kontrole CI i guardy `check_docs_*` PASS; zrzuty zmienione tylko w zatwierdzonych miejscach.
7. **Brak pomiaru na urządzeniu**: dopóki Adam nie wykona protokołu DS09-DEV, nie deklarować zgodności; status „zamknięte z odstępstwem” tylko jawnie.

**DS-10**

1. Zatwierdzone budżety (P05) i wyniki pomiaru na telefonie względem nich: PASS / FAIL / NOT RUN osobno, z wersją aplikacji, SHA i modelem telefonu.
2. Zużycie baterii na godzinę jazdy zmierzone co najmniej w trybie dziennym i nocnym, z włączonym GPS.
3. Brak wzrostu pamięci wskazującego wyciek w 60 min jazdy; brak awarii.
4. Dowody: surowe logi i zrzuty z narzędzia pomiarowego w repo (bez danych osobowych i lokalizacji); wyniki odtwarzalne z opisu metody.
5. Pomiar w przeglądarce lub emulatorze oznaczony jako pomocniczy, nie jako pomiar na urządzeniu.

## 6. Ryzyka

| Ryzyko | Skutek | Mitygacja |
|---|---|---|
| Niezawodność GPS: utrata sygnału, dryf, zimny start, tunele i zabudowa | błędne dane jazdy, fałszywe „brak sygnału” | rozróżnić brak uprawnień, brak sygnału i wyłączoną lokalizację; scenariusze z T01 testowane na telefonie; bez uproszczeń i bez maskowania błędu |
| Niezawodność zapisu jazdy: ekran zablokowany, aplikacja w tle, zabicie procesu, niska bateria, brak miejsca | utrata jazdy lub punktów | każdy scenariusz z udokumentowanym wynikiem; brak skrótów, np. zapisu tylko na końcu jazdy; poprawki w kodzie jako osobne Issue z testami |
| Oszczędzanie baterii systemu zabija usługę lokalizacji | przerwana jazda | test na kilku ustawieniach energii; opis wymagań w protokole |
| Brak telefonu, czasu lub dobrej pogody Adama | etap niezamknięty | rozdzielone DEV; zamknięcie części dokumentacyjnej z jawnym statusem |
| PR #426 niescalony lub build Androida niedostępny | brak aplikacji do pomiarów | zależność z sekcji 3; build tylko jako exact-SHA proof; nie osłabiać bramek CI |
| Optymalizacja wydajności zmienia wygląd lub ruch | regresja zatwierdzonych etapów | tylko po pomiarach, jedna kolejka zmian, zrzuty przed/po |
| Kontrast wymusza zmianę tokenów | kolizja z DS-02 | tylko przez P0x i odnowienie sum tokenów |
| Dane lokalizacji w logach i dowodach | wyciek prywatności | dowody bez współrzędnych i identyfikatorów; anonimizacja przed commitem |

## 7. Paczka decyzji DS09-P / DS10-P · do zatwierdzenia przez Adama

Bez wdrażania. Rekomendacja Doradcy oznaczona ★.

| ID | Pytanie | A | B | C | Rekomendacja i uzasadnienie |
|---|---|---|---|---|---|
| DS09-P01 | Stan braku lokalizacji w RIDE (z DS06-P05) | Wdrożyć zaprojektowany stan, odróżniony od „Brak sygnału GPS”, po próbie na telefonie | Zostawić tylko „Brak sygnału GPS” | Wyskakujące okno systemowe jako jedyny sposób | ★ **A**: brak uprawnień nie może wyglądać jak awaria GPS; B zostawia mylący komunikat, C łamie decyzję DS06-P05 |
| DS09-P02 | Tryb ciemny i kontrast L10/L12 | Tryb ciemny tylko w RIDE, popraw ramkę i linie do progów WCAG 1.4.11 po pomiarze w słońcu i nocy | Zostawić L10 jako informacyjne, dopracować tylko L12 | Tryb ciemny w całej aplikacji | ★ **A**: pomiar decyduje, zmiana tylko tam, gdzie wskaźnik jest za słaby; C rozszerza zakres poza DS-09 |
| DS09-P03 | Orientacja pozioma w RIDE (DS05-P05 = C) | Wspierana w RIDE po próbie w terenie, reszta pionowo | Tylko pion, poziom zablokowany | Poziom wszędzie | ★ **A** warunkowo: decyzja po próbie na telefonie, domyślnie pion do czasu pomiaru; C poza zakresem |
| DS09-P04 | Weryfikacja zapisu jazdy i GPS | Protokół scenariuszy na telefonie, bez skrótów; poprawki jako osobne Issue z testami | Tylko przegląd kodu i testy jednostkowe | Pomiar tylko na trasie testowej w mieście | ★ **A**: tylko pomiar na urządzeniu dowodzi niezawodności; B nie jest dowodem, C pomija warunki brzegowe |
| DS10-P05 | Budżety wydajności | Progi z pomiaru bazowego na telefonie referencyjnym (klatki, bateria %/h, pamięć), zatwierdzone przez Adama przed optymalizacją | Progi z literatury, bez pomiaru | Bez progów, ocena „na oko” | ★ **A**: mierzalne pass/fail; B i C nie dają dowodu |
| DS10-P06 | Telefon i zakres pomiarów | Jeden telefon referencyjny Adama, jazda 60 min dzień i noc | Kilka telefonów | Emulator | ★ **A**: realny, powtarzalny pomiar przy minimalnym koszcie; B po MVP, C nie jest pomiarem na urządzeniu |
| DS09-P07 | Kolejność względem DS-08 i #426 | DS-09 po DS-08, build z #426 po osobnej decyzji o merge | Wspólna sesja DS-08 DEV i DS-09 DEV, jedna jazda | Start DS-09 bez DS-08 | ★ **B**, jeśli telefon jest dostępny: jedna sesja zamyka urządzeniowe części obu etapów; inaczej **A**. C pomija poprawki dostępności w RIDE |

### Rejestr decyzji (2026-12-18)

Adam zatwierdził paczkę **na rekomendację Doradcy: A, A, A, A, A, A, B**. Zatwierdzenie decyzji nie startuje etapów; start wymaga osobnej zgody i spełnienia warunków z sekcji 3. Decyzje nie obejmują MASTER STATE, PR, merge ani wdrożeń.

| ID | Wariant | Decyzja | Status | Data | Adnotacja |
|---|---|---|---|---|---|
| DS09-P01 | A | Wdrożyć zaprojektowany stan braku lokalizacji w RIDE (z DS06-P05), odróżniony od „Brak sygnału GPS”, po próbie na telefonie. | zatwierdzone, niewdrożone | 2026-12-18 | zatwierdzone przez Adama na rekomendację Doradcy |
| DS09-P02 | A | Tryb ciemny tylko w RIDE; ramka i linie (L10) do progów WCAG 1.4.11 po pomiarze w słońcu i nocą. | zatwierdzone, niewdrożone | 2026-12-18 | zatwierdzone przez Adama na rekomendację Doradcy |
| DS09-P03 | A | Orientacja pozioma wspierana w RIDE po próbie w terenie, reszta pionowo; domyślnie pion do czasu pomiaru. | zatwierdzone, niewdrożone | 2026-12-18 | zatwierdzone przez Adama na rekomendację Doradcy |
| DS09-P04 | A | Weryfikacja zapisu jazdy i GPS protokołem scenariuszy na telefonie, bez skrótów; poprawki jako osobne Issue z testami. | zatwierdzone, niewdrożone | 2026-12-18 | zatwierdzone przez Adama na rekomendację Doradcy |
| DS10-P05 | A | Budżety wydajności z pomiaru bazowego na telefonie referencyjnym, zatwierdzone przez Adama przed optymalizacją. | zatwierdzone, niewdrożone | 2026-12-18 | zatwierdzone przez Adama na rekomendację Doradcy |
| DS10-P06 | A | Jeden telefon referencyjny Adama, jazda 60 min dzień i noc. | zatwierdzone, niewdrożone | 2026-12-18 | zatwierdzone przez Adama na rekomendację Doradcy |
| DS09-P07 | B | Wspólna sesja na telefonie: DS-08 DEV + DS-09 DEV, jedna jazda; DS-09 startuje po DS-08, build z #426 po osobnej decyzji o merge. | zatwierdzone; start po DS-08 (wspólna sesja DS-08 DEV + DS-09 DEV) | 2026-12-18 | zatwierdzone przez Adama na rekomendację Doradcy |

## 8. Status

**PRZYGOTOWANE, NIEROZPOCZĘTE (2026-12-18); decyzje DS09-P01…P04, DS10-P05…P06 i DS09-P07 zatwierdzone (A, A, A, A, A, A, B), start po DS-08 we wspólnej sesji na telefonie (DS-08 DEV + DS-09 DEV).** Żadne zadanie DS-09 ani DS-10 nie zostało rozpoczęte. **Brak pomiaru na urządzeniu** dla całości obu etapów.
