# DS-12 · Karta etapu · Zgodność i gotowość (przegląd całości) · PRZYGOTOWANE, NIEROZPOCZĘTE

> Status: **PRZYGOTOWANE, NIEROZPOCZĘTE.** Etap ostatni; nie łączyć z żadnym innym. Paczka decyzji z sekcji 7 czeka na odpowiedź Adama. Start wymaga odrębnej zgody Adama po zamknięciu DS-08…DS-11 (lub jawnym rozstrzygnięciu ich statusów). Bez PR, merge, MASTER STATE i wdrożeń w ramach tej karty.
> Data: 2026-12-18 · Podstawa: wiersz DS-12 w [DS-04-12_KARTY_PROPOZYCJA.md](DS-04-12_KARTY_PROPOZYCJA.md), [MASTER STATE DS-06/07 CLOSED](4VELO_MASTER_STATE_2026-12-18_DS-06-07_CLOSED.md), [DS-08_KARTA.md](DS-08_KARTA.md), [DS-09-10_KARTA.md](DS-09-10_KARTA.md), [DS-11_KARTA.md](DS-11_KARTA.md), [DS02_RAPORT_ODBIOROWY.md](DS02_RAPORT_ODBIOROWY.md#rejestr-ograniczeń), [DS04-T02/SVG_ZAKRES.md](DS04-T02/SVG_ZAKRES.md). Wzór struktury: [DS-09-10_KARTA.md](DS-09-10_KARTA.md).

## 1. Cel

Jeden końcowy przegląd zgodności i gotowości całego 4VELO Design System przed audytami technicznymi: czy zamknięte etapy DS-00…DS-11 są spójne ze sobą, z kodem prototypów i z dokumentacją, czy rejestr ograniczeń L01–L17 jest rozstrzygnięty (zamknięty, przekazany albo świadomie otwarty), i co dokładnie przekazujemy dalej (przeniesienie UI na mobile, migracje SVG, pomiary na urządzeniu). Etap **nie wprowadza zmian wyglądu ani nowych funkcji**; kończy się raportem, rejestrem odstępstw i końcowym MASTER STATE.

Wielkość: mały–średni. Prawdziwy telefon: **częściowo**, tylko jako konsumpcja wyników DS-08/09/10; sam DS-12 nie wykonuje pomiarów.

## 2. Zakres i poza zakresem

**Zakres**

- Przegląd spójności: tokeny (sumy SHA-256), komponenty, ikony PNG 24/48/72 i mapowanie, układy, stany, ruch, dostępność, nawigacja; porównanie zamkniętych MASTER STATE z aktualnym kodem i CI na dokładnym SHA.
- Rejestr L01–L17: dla każdej pozycji status końcowy (zamknięte / przekazane / otwarte świadomie / poza produktem), dowód i właściciel. Znane stany wejściowe: L02, L03 zamknięte; L08 zamknięte (DS-06/07); L14 przekazane ChatGPT (D05); L17 zachowane decyzją Adama; L09 poza produktem; L11 otwarte, DS05-D02 niewdrożone; L13 otwarte do czasu DS08-DEV, DS09-DEV, DS10-DEV; reszta zależnie od wyniku DS-08/09/10.
- Rejestr odstępstw (DS00-10) i wyjątków (np. R1-C, jeśli nie zamknięty w DS-08), z uzasadnieniem i terminem przeglądu.
- Wykaz „co zostało poza DS” z jawnym statusem: **MIG-ADMIN-SVG (odłożona, NIEROZPOCZĘTA, wymaga zgody Adama)**, MIG-MOBILE-SVG (stan względem PR #426), przeniesienie UI do aplikacji mobilnej, pomiary urządzeniowe.
- Kontrola zakazu SVG w UI (DS04-D06, D08): prototypy 0 użyć; stan mobile i admina opisany faktami z `git grep`, nie z założeń.
- Zgodność dokumentacji: SSOT DS (indeks, karty, rejestry, MASTER STATE), parowanie PL/EN tam, gdzie manifest tego wymaga, brak martwych linków.
- Pakiet przekazania do audytów technicznych: spis dowodów (run ID CI, SHA, sumy SHA-256), lista otwartych ryzyk, rekomendacja gotowości (GO / GO z odstępstwami / NO-GO) jako rekomendacja, nie decyzja.

**Poza zakresem**

- Jakiekolwiek nowe zmiany wyglądu, tokenów, komponentów, układów, stanów, ruchu, dostępności (poprawki wynikłe z przeglądu to osobne Issue/etapy, nie część DS-12).
- Wykonanie pomiarów na urządzeniu, jazdy testowej i optymalizacji (DS-09/10).
- **Wykonanie MIG-ADMIN-SVG** (migracja `lucide-react`, `@tabler/icons-react`, `public/*.svg`, inline `<svg` w `LoginPage.tsx` i `liveMapMarkers.ts`, źródeł w `assets/`): odłożona; DS-12 tylko opisuje stan i rekomenduje termin.
- Wykonanie przeniesienia UI na mobile, merge [PR #426](https://github.com/karnalooch/stunning-pancake/pull/426), zmiany manifestów, build Androida (tylko jako jawny exact-SHA proof, osobna zgoda).
- MVP, wdrożenia produkcyjne, migracje baz danych, backend, audyty techniczne właściwe.
- Łączenie z innym etapem.

## 3. Zależności i warunki startu

| Zależność | Stan na 2026-12-18 | Wpływ na DS-12 |
|---|---|---|
| DS-00…DS-07 | CLOSED | baza przeglądu |
| DS-08 | W TOKU; DS08-DEV niewykonane; DS08-ZAM niewykonane | DS-12 startuje po jego zamknięciu albo jawnym zamknięciu z odstępstwem |
| DS-09, DS-10 | PRZYGOTOWANE, NIEROZPOCZĘTE; start po DS-08, wspólna sesja z telefonem (DS09-P07 = B) | bez nich L10, L12, L13 pozostają otwarte; DS-12 zapisuje to wprost, nie zamyka |
| DS-11 | PRZYGOTOWANE, NIEROZPOCZĘTE ([DS-11_KARTA.md](DS-11_KARTA.md)) | DS-12 korzysta z required set i kontraktu regresji; start po DS-11 |
| MIG-ADMIN-SVG | ODŁOŻONA, NIEROZPOCZĘTA | w raporcie jako jawne odstępstwo od „zero SVG w UI” w obszarze admina |
| MIG-MOBILE-SVG / PR #426 | Draft, niescalony; część ikon PNG paska zakładek | stan sprawdzić przed startem; wynik wpisać do wykazu |
| Pomiar na urządzeniu | **brak pomiaru na urządzeniu** (L13 otwarte) | DS-12 raportuje NOT RUN, nie zgaduje |
| Guard freshness | FAIL dla `docs/pl|en/operations/README.md` (poprawka w #426) | raportować osobno, nie naprawiać przy okazji |

**Warunek startu:** zgoda Adama na paczkę z sekcji 7 i na start; zamknięte (lub jawnie rozstrzygnięte) DS-08…DS-11; odświeżony stan `design/423-first-run` i `main`.

## 4. Zadania (jeden właściciel całości)

Właściciel: **Wykonawca DS-12** (jeden na całość); Archiwista przy zamknięciu; Cerber (przegląd zgodności) tylko przy zamknięciu.

| ID | Zadanie | Właściciel | Wynik | Zmienia kod/prototypy |
|---|---|---|---|---|
| DS12-T01 | Przegląd spójności DS-00…DS-11: sumy SHA-256 tokenów i MASTER STATE, zgodność kodu z kartami, CI na dokładnym SHA | Wykonawca DS-12 | `DS12-T01/README.md` + wynik skryptów | nie |
| DS12-T02 | Rejestr L01–L17 z końcowym statusem, dowodem i właścicielem; rejestr odstępstw i wyjątków | Wykonawca DS-12 | `DS12-T02/REJESTR.md` | nie |
| DS12-T03 | Wykaz „poza DS”: MIG-ADMIN-SVG (odłożona), MIG-MOBILE-SVG, przeniesienie UI na mobile, pomiary urządzeniowe; fakty z `git grep` | Wykonawca DS-12 | `DS12-T03/PRZEKAZANIE.md` | nie |
| DS12-T04 | Zgodność dokumentacji: indeks DS, linki, parowanie PL/EN, guardy `check_docs_*` | Wykonawca DS-12 | wynik guardów w raporcie | tylko dokumentacja |
| DS12-T05 | Pakiet dla audytów technicznych: spis dowodów, otwarte ryzyka, rekomendacja gotowości | Wykonawca DS-12 | `DS12-T05/PAKIET.md` | nie |
| DS-12-ZAM | Zamknięcie: raport końcowy, suma SHA-256, końcowy MASTER STATE | Archiwista | zamknięcie programu DS | nie |

Kolejność: T01 → T02 → T03 → T04 → T05 → ZAM. Bez zadań P0x: DS-12 nie zmienia wyglądu. Znalezione niezgodności trafiają do rejestru jako odstępstwo albo osobne Issue.

## 5. Tempo i praca równoległa bez kolizji

- **Jedna paczka decyzji** (sekcja 7), jedna odpowiedź Adama; bez pytań w trakcie. Decyzje dotyczą statusów i terminów, nie wyglądu.
- **Jedna runda weryfikacji** (Cerber) przy zamknięciu; dowody generowane skryptami i CI na dokładnym SHA, nie ponownym uruchamianiem dla pewności (AGENTS.md: po spełnieniu kryteriów kończyć).
- **Jeden właściciel i brak edycji plików wspólnych:** DS-12 pisze tylko katalog `DS12-*`, kartę, rejestr i MASTER STATE; nie dotyka prototypów, workflow ani manifestów.
- Nie łączyć z DS-11 ani z pomiarami; równolegle tylko niezależne prace poza `design-system/`. `git fetch` + `rebase` przed pushem, bez force.
- MASTER STATE zapisuje jeden Archiwista. Bez APK/prebuild, bez nowych triggerów CI.

## 6. Kryteria odbioru i dowody

1. Każda pozycja L01–L17 ma status końcowy z dowodem (link do raportu, run CI, wyniku pomiaru albo decyzji Adama); żadna nie jest „zamknięta” bez dowodu.
2. L13 i wszystkie kryteria urządzeniowe oznaczone **brak pomiaru na urządzeniu / NOT RUN**, jeśli DS08-DEV, DS09-DEV, DS10-DEV nie zostały wykonane; brak deklaracji zgodności na podstawie założeń.
3. Spójność: sumy SHA-256 tokenów i manifesty MASTER STATE zgodne (`sha256sum -c`); CI `4VELO DS-01` zielony na dokładnym SHA zamknięcia (run ID w raporcie); brak rozbieżności kod ↔ karty, a każda rozbieżność w rejestrze.
4. Zakaz SVG: prototypy 0 użyć, CI `--post-migration` zielony; stan mobile i admina opisany faktami. **MIG-ADMIN-SVG wprost jako odłożona i NIEROZPOCZĘTA**, z rekomendowanym terminem i zgodą Adama jako warunkiem startu.
5. Przeniesienie UI na mobile opisane: co przeniesiono, co nie, kontrakt parytetu z DS-11, zależność od #426; bez deklaracji, że mobile jest zgodne, jeśli kontrola DS-11 nie była uruchomiona.
6. Dokumentacja: SSOT DS spójny (indeks, karty, rejestry, MASTER STATE); guardy `python scripts/check_docs_links.py`, `check_docs_i18n.py`, `check_docs_structure.py` PASS; `check_docs_freshness.py` raportowany osobno (znany FAIL niezwiązany do czasu #426, inaczej PASS).
7. Pakiet dla audytów technicznych kompletny; rekomendacja gotowości sformułowana jako rekomendacja, z jawnymi odstępstwami i ryzykami.
8. Brak zmian w prototypach, workflow, manifestach i `admin/` w diffie DS-12 (kontrola listy zmienionych plików).

## 7. Ryzyka

| Ryzyko | Skutek | Mitygacja |
|---|---|---|
| Start przed zamknięciem DS-08…DS-11 | przegląd na ruchomym stanie, powtórka pracy | warunek startu; start dopiero po zamknięciu lub jawnym odstępstwie |
| Mylne „zielone” mimo braku pomiaru urządzeniowego | fałszywa gotowość | status NOT RUN wprost; rekomendacja GO tylko z odstępstwami |
| Rozszerzenie zakresu o naprawy lub migrację admina | koszt, kolizje, nowe zależności | DS-12 bez zmian wyglądu; naprawy jako osobne Issue; MIG-ADMIN-SVG osobna zgoda |
| Stan #426 zmienia się w trakcie | rozjazd wykazu MIG-MOBILE-SVG | sprawdzić stan na początku T03 i przed ZAM; fakty z daty i SHA |
| Dokumentacja DS rozjechana z kodem po późnych zmianach | nieaktualny SSOT | T04 na końcu, po ostatnim rebase; guardy po ostatniej edycji |
| Znany FAIL freshness myli wynik | fałszywy sygnał w docs | raportować osobno z przyczyną; nie ukrywać filtrowaniem |
| Dane lokalizacji w dowodach z DS-09/10 | wyciek prywatności | tylko odwołania do zanonimizowanych dowodów; DS-12 nie kopiuje surowych logów |

## 8. Paczka decyzji DS12-P · do zatwierdzenia przez Adama

Bez wdrażania. Rekomendacja Doradcy oznaczona ★. Jedna odpowiedź na całość.

| ID | Pytanie | A | B | C | Rekomendacja i uzasadnienie |
|---|---|---|---|---|---|
| DS12-P01 | Kiedy startuje DS-12 | Po zamknięciu DS-08…DS-11 (z DEV wykonanymi) | Po zamknięciu części dokumentacyjnych DS-08…DS-11, DEV jako jawne odstępstwo NOT RUN | Równolegle z DS-09/10 | ★ **B**, jeśli telefon nie będzie szybko dostępny; **A**, jeśli sesja DS-08 DEV + DS-09 DEV jest zaplanowana. C robi przegląd na ruchomym stanie |
| DS12-P02 | Status MIG-ADMIN-SVG w zamknięciu programu DS | Odłożona jawnie, osobne Issue po MVP lub po zgodzie Adama; w raporcie odstępstwo „admin poza zakazem SVG” | Wykonać przed DS-12 | Wykonać w ramach DS-12 | ★ **A**: zakres 68+ plików, zależności i manifesty to osobna transza z własnym testem; B i C opóźniają lub rozdymają DS-12 i łamią „bez zmian kodu” |
| DS12-P03 | Przeniesienie UI na mobile w DS-12 | Tylko opis stanu i kontraktu parytetu (z DS-11); wykonanie i merge #426 osobno | Włączyć przeniesienie ekranów do zakresu DS-12 | Pominąć wątek mobile | ★ **A**: DS-12 jest przeglądem, nie wdrożeniem; B łamie zakres, C zostawia lukę w przekazaniu |
| DS12-P04 | Rekomendacja gotowości | Trzystopniowa: GO / GO z odstępstwami / NO-GO, z jawną listą odstępstw i ryzyk | Tylko GO/NO-GO | Bez rekomendacji, sam raport | ★ **A**: rzeczywisty stan to „z odstępstwami” (L11, L13, MIG-ADMIN-SVG); dwustopniowa skala je ukrywa |
| DS12-P05 | Sposób zamknięcia | Końcowy MASTER STATE + raport + suma SHA-256, jeden Archiwista, bez PR i merge w ramach etapu | Dodatkowo osobny audyt zewnętrzny przed zamknięciem | Zamknięcie samym raportem | ★ **A**: spójne z DS-00…DS-07; B to płatna usługa bez zlecenia, C bez manifestu osłabia ślad dowodowy |

**Do odpowiedzi:** czy zatwierdzasz DS12-P01…P05 na rekomendację (B lub A dla P01 zależnie od telefonu, A, A, A, A) albo podajesz wyjątki. Zatwierdzenie decyzji nie startuje etapu; start wymaga osobnej zgody. Decyzje nie obejmują MASTER STATE, PR, merge ani wdrożeń.

## 9. Ile to kosztuje

1 wykonawca na całość, 1 runda weryfikacji (Cerber przy zamknięciu), 1 paczka decyzji, dowody automatyczne i istniejące wyniki CI. Bez APK/prebuild, bez nowych triggerów CI, bez płatnych usług bez zlecenia. Wielkość: mały–średni.

## 10. Status

**PRZYGOTOWANE, NIEROZPOCZĘTE (2026-12-18).** Żadne zadanie DS-12 nie zostało rozpoczęte; decyzje DS12-P01…P05 oczekują na Adama. DS-12 jest etapem ostatnim i nie łączy się z żadnym innym. **Brak pomiaru na urządzeniu** (L13 otwarte); MIG-ADMIN-SVG odłożona, NIEROZPOCZĘTA.
