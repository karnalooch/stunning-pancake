# DS-11 · Karta etapu · Regresja i CI · PRZYGOTOWANE, NIEROZPOCZĘTE

> Status: **PRZYGOTOWANE, NIEROZPOCZĘTE.** Paczka decyzji z sekcji 7 czeka na odpowiedź Adama. Start wymaga odrębnej zgody Adama. Bez PR, merge, MASTER STATE i wdrożeń w ramach tej karty.
> Data: 2026-12-18 · Podstawa: wiersz DS-11 w [DS-04-12_KARTY_PROPOZYCJA.md](DS-04-12_KARTY_PROPOZYCJA.md), [MASTER STATE DS-06/07 CLOSED](4VELO_MASTER_STATE_2026-12-18_DS-06-07_CLOSED.md), [DS-08_KARTA.md](DS-08_KARTA.md), [DS-09-10_KARTA.md](DS-09-10_KARTA.md), [DS-05_KARTA.md](DS-05_KARTA.md) (T03, wzorce zrzutów), [DS-04_DECYZJE.md](DS-04_DECYZJE.md) (DS04-D06, D08), workflow [4velo-ds01.yml](../../../../.github/workflows/4velo-ds01.yml). Wzór struktury: [DS-09-10_KARTA.md](DS-09-10_KARTA.md).
> Stan wejściowy: DS-00…DS-07 CLOSED; DS-08 w toku (kontrole techniczne wykonane, DEV niewykonane); DS-09/10 przygotowane, nierozpoczęte. DS-11 jest etapem **domykającym** kontrole, nie wynalazkiem nowych: kontrole były dokładane na bieżąco przy każdym etapie.

## 1. Cel

Jedna, spisana i pilnowana w CI umowa regresji dla 4VELO Design System: które kontrole są wymagane, na jakim SHA, co jest wzorcem, a co dowodem pomocniczym. Po DS-11 zmiana w prototypach (a po przeniesieniu UI także w warstwie Expo) nie może po cichu zmienić zatwierdzonego wyglądu, tokenów, ikon, stanów ani dostępności. Zamyka: spójność kontroli DS-03…DS-09 w CI i ich dokumentację. Nie zamyka żadnego L (rejestr: [DS02_RAPORT_ODBIOROWY.md](DS02_RAPORT_ODBIOROWY.md#rejestr-ograniczeń)).

Wielkość: średni. Prawdziwy telefon: **nie**.

## 2. Zakres i poza zakresem

**Zakres**

- Inwentarz istniejących kontrol DS (`4velo-ds01.yml`, `e5-10/shared/*_check.py`, skrypty `DS0x-T0x`) z oceną: co pilnuje, czy jest wymagane, czy jest powtarzalne (determinizm zrzutów), ile kosztuje.
- Kanoniczny zestaw wymaganych kontroli DS i jego zapis w jednym miejscu (`DS11-T01/README.md`), z mapą „zmiana → wymagane kontrole” (changed-path).
- Wzorce zrzutów (baselines DS05-T03): zasady odtwarzania po rebase, tolerancje, obsługa stanów niestabilnych (gradient), jeden skrypt odtwarzania.
- Zgodność między ekranami: kontrola, że ekrany używają wspólnych tokenów, komponentów, stanów, ikon i nawigacji (bez lokalnych odstępstw poza rejestrem DS00-10).
- Strażnik SVG: `svg_freeze_check.py --post-migration` pozostaje w CI jako stała bramka dla prototypów (DS04-D06, D08); rozszerzenie na wejście Expo wg decyzji DS11-P03.
- Kontrakt przeniesienia UI na mobile: lista tego, co przy przeniesieniu ekranu do Expo / React Native musi zachować parytet z prototypem (tokeny, rozmiary pól dotyku, nazwy dostępnościowe, ikony PNG 24/48/72 px, stany z DS-06), oraz kontrola tego parytetu bez budowania APK (decyzja DS11-P02).
- Test kontraktowy routingu CI dla każdej zmiany tego etapu: przypadek `RUN` i przypadek `DEFER/SKIP` (AGENTS.md, Gumball CI Cost Governor).
- Dokumentacja: aktualizacja SSOT kontroli (opis w karcie DS i w `docs/`, jeśli zmienia się proces developerski), guardy `check_docs_*`.

**Poza zakresem**

- Nowe zmiany wyglądu, tokeny, komponenty, układy, stany, ruch (DS-03…DS-07 zamknięte; zmiana tylko przez osobną decyzję).
- Naprawy dostępności (DS-08), jazda i pomiary na telefonie (DS-09), wydajność i bateria (DS-10).
- **Migracja SVG w `admin/` (MIG-ADMIN-SVG): odłożona, poza DS-11** (sekcja 3 i DS12). DS-11 nie dotyka `admin/`, `lucide-react`, `@tabler/icons-react`, `public/*.svg`.
- Automatyczna kompilacja Android APK, `expo prebuild --clean` i Gradle na rutynowym PR lub pushu do `main` (AGENTS.md). Build tylko jako jawny dowód exact-SHA.
- Rozszerzanie triggerów CI, osłabianie guardów, puste commity, uruchamianie ciężkiego proofa dla superseded SHA.
- Merge [PR #426](https://github.com/karnalooch/stunning-pancake/pull/426), zmiany manifestów (`package.json`, lockfile), MVP, wdrożenia, migracje, backend.
- Audyt końcowy i przegląd całości (DS-12).

## 3. Zależności i stan na 2026-12-18

| Zależność | Stan | Wpływ na DS-11 |
|---|---|---|
| DS-03…DS-07 | ZAMKNIĘTE (MASTER STATE DS-06/07 CLOSED, `5a7bac75`) | źródło kontroli i wzorców do pilnowania |
| DS-08 (a11y, fokus, axe 28 par) | W TOKU: T01, T02, P01, P03 i krok `a11y` w CI wykonane technicznie; DS08-DEV niewykonane | kontrola `a11y` wchodzi do zestawu wymaganego; DS-11 nie czeka na DEV, ale nie deklaruje zgodności urządzeniowej |
| DS-09/10 | PRZYGOTOWANE, NIEROZPOCZĘTE; start po DS-08, wspólna sesja z telefonem | kontrole urządzeniowe (jazda, bateria) **nie są** częścią CI; DS-11 rezerwuje w kontrakcie miejsce na „dowód z urządzenia: NOT RUN” |
| Zakaz SVG w UI (DS04-D06, D08) | prototypy: 0 użyć SVG, `svg_frozen.json` pusty, CI `--post-migration` | stała bramka; nie wymaga zmiany, tylko zachowania |
| MIG-MOBILE-SVG | częściowo w PR #426 (Draft, niescalony, manifesty: nie auto-merge) | DS-11 nie merguje #426; kontrola parytetu mobile opiera się na stanie #426 sprawdzonym przed startem |
| MIG-ADMIN-SVG | **ODŁOŻONA, NIEROZPOCZĘTA** ([SVG_ZAKRES](DS04-T02/SVG_ZAKRES.md)) | poza zakresem; jawny zapis w DS12 jako odstępstwo, nie luka |
| Guard `check_docs_freshness.py` | FAIL dla `docs/pl|en/operations/README.md` na tej gałęzi (zob. MASTER STATE DS-06/07); poprawka w #426 | nie naprawiać przy okazji; raportować osobno jako znane |

**Warunek startu:** zgoda Adama na paczkę z sekcji 7 i na start; sprawdzenie aktualnego stanu `design/423-first-run`, #426 i workflow `4velo-ds01.yml` (stan lokalnego `origin` nie jest dowodem stanu serwera).

## 4. Zadania (jeden właściciel całości)

Właściciel: **Wykonawca DS-11** (jeden na całość). Archiwista tylko przy zamknięciu, Cerber tylko przy zamknięciu, Tester tylko gdy CI nie wystarcza.

| ID | Zadanie | Właściciel | Wynik | Zmienia kod/prototypy |
|---|---|---|---|---|
| DS11-T01 | Inwentarz kontroli CI i skryptów DS: nazwa, co pilnuje, czas, determinizm, status wymagane/pomocnicze; mapa „zmiana → wymagane kontrole” | Wykonawca DS-11 | `DS11-T01/README.md` + JSON generowany skryptem, sprawdzany w CI | nie |
| DS11-T02 | Kontrakt regresji: kanoniczny required set, zasady wzorców zrzutów (odtwarzanie po rebase, tolerancje, stany niestabilne), zasady dowodu exact-SHA | Wykonawca DS-11 | `DS11-T02/KONTRAKT.md` | nie |
| DS11-T03 | Kontrola zgodności między ekranami (tokeny, komponenty, stany, ikony, nawigacja bez lokalnych odstępstw) jako skrypt w `e5-10/shared` albo `DS11-T03/scripts` | Wykonawca DS-11 | skrypt + test: zielony na obecnym stanie, czerwony na celowo wprowadzonym odstępstwie | tylko skrypty |
| DS11-T04 | Kontrakt przeniesienia UI na mobile: lista parytetu i kontrola bez APK (wariant wg DS11-P02) | Wykonawca DS-11 | `DS11-T04/PARYTET.md` + ewentualny skrypt | nie (lub tylko skrypt) |
| DS11-P0x | Zmiany routingu/kroków CI wybrane przez Adama (sekcja 7); każda z testem kontraktowym `RUN` i `DEFER/SKIP` | Wykonawca DS-11 | `DS11-P0x/README.md`, osobny commit na decyzję | tak (workflow, po decyzji) |
| DS-11-ZAM | Zamknięcie: raport, rejestr odstępstw, suma SHA-256, wpis w MASTER STATE | Archiwista | zamknięcie etapu | nie |

Kolejność: T01 → T02 → T03 → T04 → P0x → ZAM. Zmiany workflow tylko po decyzji i tylko w jednym commicie na decyzję; `.github/workflows/**` jest ścieżką wysokiego ryzyka (zawsze `Auto-merge: manual`).

## 5. Tempo i praca równoległa bez kolizji

- **Paczka decyzji:** wszystkie decyzje DS11-P01…P05 w jednej paczce (sekcja 7), jedna odpowiedź Adama; bez pojedynczych pytań w trakcie.
- **Jedna runda weryfikacji** po P0x i T04; Tester tylko gdy CI nie wystarcza. Dowody generowane skryptami i CI, nie ręcznie.
- **Jeden właściciel:** Wykonawca DS-11 jedyny edytuje `4velo-ds01.yml` i skrypty `*_check.py` w tym etapie. Pliki wspólne zamrożone wg zasad DS-06/07 (jedna kolejka zmian): `shared/tokens.css`, `components.css`, `navigation.*`, `layout.css`, `states.css`, `motion.css`, `icons.*` nie są zmieniane w DS-11.
- Równolegle mogą iść DS08-DEV i przygotowanie DS-09, o ile nie zmieniają tych samych plików. `git fetch` + `rebase` przed pushem, bez force; wzorce zrzutów po rebase odtwarzane jednym poleceniem (DS05-T03).
- Bez APK/prebuild i bez nowych triggerów CI; `skipped`/`deferred` to poprawny wynik, gdy polityka tego chce. MASTER STATE zapisuje jeden Archiwista.

## 6. Kryteria odbioru i dowody

1. Zatwierdzony kanoniczny zestaw wymaganych kontroli DS spisany w jednym miejscu; każda kontrola ma opis, właściciela i status wymagane/pomocnicze. Inwentarz generowany skryptem i porównywany w CI (jak `icons-inventory`).
2. Mapa „zmiana → wymagane kontrole” obejmuje: tokeny, komponenty, ikony, układ, stany, ruch, dostępność, nawigację, dokumentację i kod mobile. Dla niej test kontraktowy: przypadek `RUN` (zmiana dotyka prototypów DS) i `DEFER/SKIP` (zmiana tylko dokumentacji lub spoza DS).
3. Wzorce zrzutów odtwarzalne jednym poleceniem po rebase; polityka stanów niestabilnych zapisana (nie „losowa zieleń”). Zrzuty zmienione tylko w zatwierdzonych miejscach.
4. Kontrola zgodności między ekranami: zielona na stanie obecnym, czerwona na celowym odstępstwie (test negatywny w CI lub w teście skryptu).
5. SVG: `svg_freeze_check.py --post-migration` zielony; brak nowych SVG, `react-native-svg` i bibliotek ikon SVG w prototypach; stan MIG-ADMIN-SVG jawnie zapisany jako odłożony.
6. Kontrakt mobile: lista parytetu zatwierdzona; kontrola działa bez budowania APK; brak automatycznego `expo prebuild --clean`/Gradle na rutynowym PR i pushu (zweryfikować w workflow).
7. Fail-closed: brak wymaganego proofa = FAIL; brak niewymaganego = nie jest błędem. Brak osłabionych guardów i rozszerzonych triggerów; diff workflow przeglądnięty.
8. Wszystkie dotychczasowe kontrole `4VELO DS-01` zielone na dokładnym SHA zamknięcia (run ID w raporcie); guardy `python scripts/check_docs_links.py`, `check_docs_i18n.py`, `check_docs_structure.py`, `check_docs_freshness.py` uruchomione, wynik osobno (freshness: znany FAIL niezwiązany, dopóki #426 niescalony).
9. **Brak pomiaru na urządzeniu:** DS-11 nie dostarcza ani nie deklaruje żadnego dowodu urządzeniowego. Kontrole urządzeniowe (DS08-DEV, DS09-DEV, DS10-DEV) mają status NOT RUN do wykonania.

## 7. Ryzyka

| Ryzyko | Skutek | Mitygacja |
|---|---|---|
| Niestabilne zrzuty (gradient, czcionki) powodują fałszywe czerwone lub „zieleń z losowania” | utrata zaufania do CI albo ukryta regresja | polityka w T02; stan niestabilny jawnie oznaczony i ograniczony; odtwarzanie wzorców tylko z CI na właściwym SHA |
| Rozrost kosztu CI | wolny feedback, koszt | T01 mierzy czas; ciężkie kontrole tylko tam, gdzie classifier wymaga; bez nowych triggerów; `DEFER/SKIP` zachowane |
| Zbyt ścisła kontrola zgodności blokuje uzasadnione odstępstwa | fałszywe czerwone | odstępstwa tylko z rejestru DS00-10, jawny wyjątek w skrypcie z odnośnikiem |
| Zmiana workflow osłabia bramkę | regresja niewidoczna | test kontraktowy RUN i DEFER/SKIP; fail-closed; zawsze `Auto-merge: manual` |
| Parytet mobile oparty o niescalony #426 | kontrola odnosi się do ruchomego celu | sprawdzić stan #426 przed startem; kontrakt T04 niezależny od merge; zmiany w #426 poza zakresem |
| Pokusa dołączenia migracji admina lub APK | rozszerzenie zakresu, koszt CI | jawnie poza zakresem; osobna zgoda i osobne Issue |
| Guard freshness FAIL (operations README) | mylący czerwony wynik docs | raportować jako znane, niezwiązane; nie naprawiać przy okazji |

## 8. Paczka decyzji DS11-P · do zatwierdzenia przez Adama

Bez wdrażania. Rekomendacja Doradcy oznaczona ★. Jedna odpowiedź na całość.

| ID | Pytanie | A | B | C | Rekomendacja i uzasadnienie |
|---|---|---|---|---|---|
| DS11-P01 | Zakres required set w CI | Kanoniczny zestaw z T01: wymagane tylko kontrole z realnym wpływem na zatwierdzone etapy; reszta pomocnicza (`DEFER/SKIP` wg classifiera) | Wszystkie dotychczasowe kontrole zawsze wymagane | Tylko minimum (tokeny, SVG, axe) | ★ **A**: najmniejszy koszt przy pełnym dowodzie; B podnosi koszt bez zysku (Gumball CI Cost Governor), C osłabia ochronę zatwierdzonych etapów |
| DS11-P02 | Kontrola parytetu mobile (przeniesienie UI) | Kontrakt + kontrola statyczna bez APK (tokeny, rozmiary pól dotyku, nazwy dostępnościowe, mapowanie ikon PNG 24/48/72, brak SVG); build APK tylko jako jawny exact-SHA proof przy wydaniu | Rutynowy build APK na każdym PR dotykającym mobile | Bez kontroli mobile do czasu wydania | ★ **A**: wyłapuje regresję tanio i zgodnie z AGENTS.md; B łamie zakaz rutynowego APK, C pozwala dryfować od prototypu |
| DS11-P03 | Zasięg strażnika SVG | Zostaje dla prototypów (`--post-migration`); dla `mobile/` dodać prostą kontrolę braku nowych importów SVG po merge #426 i zgodzie na zmianę manifestów | Tylko prototypy, mobile bez kontroli | Strażnik także dla `admin/` | ★ **A**: zakaz SVG obejmuje przeniesienie UI na mobile (DS04-D06); C kłóci się z odłożoną MIG-ADMIN-SVG i dałby stały czerwony wynik |
| DS11-P04 | Wzorce zrzutów i stany niestabilne | Zasada: odtwarzanie wyłącznie z CI na dokładnym SHA, jeden skrypt, stan niestabilny z jawnym wariantem i limitem; zrzuty zmieniane tylko w zatwierdzonych miejscach | Tolerancja procentowa różnic dla wszystkich zrzutów | Ręczna ocena zrzutów w każdym PR | ★ **A**: powtarzalne, bez „luzu” ukrywającego regresje; B maskuje zmiany, C kosztowne i subiektywne |
| DS11-P05 | Kontrola zgodności między ekranami | Skrypt statyczny z wyjątkami tylko z rejestru DS00-10; test pozytywny i negatywny | Sam przegląd wzrokowy w DS-12 | Kontrola wizualna AI na zrzutach | ★ **A**: tanie, deterministyczne, odporne na zmiany; B odsuwa wykrycie do końca, C niedeterministyczne i płatne |

**Do odpowiedzi:** czy zatwierdzasz DS11-P01…P05 na rekomendację (A, A, A, A, A) albo podajesz wyjątki. Zatwierdzenie decyzji nie startuje etapu; start wymaga osobnej zgody. Decyzje nie obejmują MASTER STATE, PR, merge ani wdrożeń.

## 9. Ile to kosztuje

1 wykonawca na całość, 1 runda weryfikacji, 1 paczka decyzji, dowody automatyczne (skrypty + CI), ukierunkowane re-checki po rebase. Bez APK/prebuild i bez nowych triggerów CI. Zmiany routingu CI wymagają testu `RUN` i `DEFER/SKIP`.

## 10. Status

**PRZYGOTOWANE, NIEROZPOCZĘTE (2026-12-18).** Żadne zadanie DS-11 nie zostało rozpoczęte; decyzje DS11-P01…P05 oczekują na Adama. DS-11 nie zamyka żadnego L ani nie dostarcza pomiaru na urządzeniu. Następny etap: DS-12 ([DS-12_KARTA.md](DS-12_KARTA.md)).
