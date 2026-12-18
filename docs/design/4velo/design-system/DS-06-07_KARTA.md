# DS-06 + DS-07 · Wspólna karta etapu · Stany, błędy, odzyskiwanie oraz ruch i haptyka · ZAMKNIĘTE (APPROVED / CLOSED)

> Status: **ZAMKNIĘTE (APPROVED / CLOSED, 2026-12-18)**, odebrane przez Adama na rekomendację Doradcy; wynik, ograniczenia i CI: [checkpoint DS-06/07](4VELO_DS-06-07_CHECKPOINT_2026-12-18.md), [MASTER STATE](4VELO_MASTER_STATE_2026-12-18_DS-06-07_CLOSED.md). Treść poniżej to karta z początku etapu. Adam zatwierdził DS06-P01…P05 i DS07-P06…P07 na rekomendację Doradcy (A, A, B, A, A, A, A) i zgodził się na start; zapis: [DS-06-07_DECYZJE.md](DS-06-07_DECYZJE.md). Bez PR, merge i wdrożeń.
> Data: 2026-12-18 · Podstawa: [DS-04-12_KARTY_PROPOZYCJA.md](DS-04-12_KARTY_PROPOZYCJA.md) (wiersze DS-06, DS-07, rekomendacja „jedna transza”), [DS-03_DECYZJE.md](DS-03_DECYZJE.md) (DS03-D01 odłożone → DS-06), [DS-05_KARTA.md](DS-05_KARTA.md), [DS-04_DECYZJE.md](DS-04_DECYZJE.md) (D06: PNG, ikony RIDE statyczne). Karta bliźniacza: [DS-05_KARTA.md](DS-05_KARTA.md).

## 1. Cel

**DS-06:** jednolite stany ekranu: pusty, ładowanie, błąd, brak uprawnień, wyłączony (PW-02…04); zamyka **L08** (stany *disabled* poza mostem). L09 (panel testera) pozostaje poza produktem. Obejmuje wdrożenie **DS03-D01** (jeden wygląd wyłączonego przycisku, „płaski kamień”, z zachowaniem informacji o wysyłce), odłożone z DS-03.

**DS-07:** ruch i haptyka: animacje, `prefers-reduced-motion`, wibracje. Ikony w RIDE pozostają wyłącznie statyczne (DS-07E-02); pixel art nie trafia na ekrany robocze (DS04-D03).

Jedna transza (jedna karta, jeden właściciel), bo oba etapy dotykają tych samych stanów (np. ładowanie = animacja, błąd = haptyka).

## 2. Zakres i poza zakresem

**Zakres:** katalog stanów (wygląd, tekst, rola dla czytnika, akcja odzyskania), reguły ruchu (czas, krzywa, wyłączenie przy ograniczeniu ruchu), katalog haptyki (które zdarzenia, które nigdy), kontrola CI stanów i `prefers-reduced-motion`, rejestr odstępstw.

**Poza zakresem:** zmiany układu (DS-05), ikony i migracja PNG (DS-04, osobny wykonawca), kontrast, TalkBack i widoczny fokus D12 (DS-08), wydajność i energia (DS-10), jazda w terenie (DS-09), aplikacja mobilna, MVP, wdrożenia, nowe funkcje produktu.

## 3. Warunki wejścia i zależności

- DS-03 zamknięte (komponenty), **DS-05 w stanie zamkniętym lub co najmniej po T03** (wzorce zrzutów ustalone; plan: [DS-05_T03_PLAN.md](DS-05_T03_PLAN.md)). Stany zmieniają zawartość ekranów, więc zrzuty muszą mieć stabilną bazę układu.
- DS-04: ikony stanów (błąd, pusty, brak uprawnień) wyłącznie z zestawu PNG (DS04-D06), bez nowych SVG; do czasu zamienników opis tekstowy bez ikony.
- `svg_freeze_check.py` i wszystkie dotychczasowe kontrole CI zielone.

## 4. Zadania (jeden właściciel całości)

| ID | Zadanie | Wynik | Zmienia prototypy |
|---|---|---|---|
| DS06-T01 | Spis stanów i animacji w `e5-10`: gdzie istnieje pusty/ładowanie/błąd/brak uprawnień/disabled, jaki tekst, jaka rola ARIA, jakie animacje i czasy, gdzie jest haptyka (prototypy mogą jej nie mieć) | `DS06-T01/README.md` + JSON generowany skryptem | nie |
| DS06-T02 | Porządki bez zmiany wyglądu: wspólne klasy stanów, `prefers-reduced-motion` tam, gdzie brak, nazwy dla czytnika (`role=status`/`alert`) | `shared/states.css` i klasy; zrzuty przed/po identyczne | tak, tylko stany |
| DS06-P0x | Zmiany wyglądu wybrane przez Adama (paczka sekcji 7), w tym D01 | `DS06-P0x/README.md`, osobny commit na decyzję | tak, po decyzji |
| DS07-T01 | Ruch: tokeny czasu i krzywych, wspólna reguła ograniczenia ruchu, statyczny RIDE | `shared/motion.css` + kontrola | tak, tylko ruch |
| DS-06/07-ZAM | Zamknięcie: raport, rejestr odstępstw, suma SHA-256, MASTER STATE | Archiwista | nie |

Kolejność: T01 → T02 → P0x → DS07-T01 → ZAM. Jeden właściciel zadania: Wykonawca DS-06/07 (ten sam na całość); Archiwista tylko przy zamknięciu.

## 5. Tempo i praca równoległa bez kolizji

- **Paczki decyzji wizualnych:** wszystkie decyzje w jednej paczce (sekcja 7), jedna odpowiedź Adama; bez pojedynczych pytań w trakcie.
- **Jedna runda weryfikacji** (Milord) po P0x i DS07-T01; Tester tylko gdy CI nie wystarczy; Cerber przy zamknięciu. Dowody generowane skryptami i CI.
- **Pliki wyłączne DS-06/07:** `shared/states.css`, `shared/motion.css`, klasy stanów, katalogi `DS06-*`, `DS07-*`. **Zamrożone, zmiana tylko przez jedną kolejkę koordynatora:** `shared/tokens.css`, `shared/components.css`, `navigation.*`, `shared/layout.css` (DS-05), `shared/icons.*` (DS-04). D01 dotyka wyglądu przycisku w `components.css`, więc wymaga jednej zmiany w kolejce i odnowienia `DS-03_TOKENS.sha256` (jedyny właściciel: Wykonawca DS-06/07).
- Równolegle z DS-06/07 mogą iść: migracja ikon PNG (DS-04, osobny wykonawca) i kontrola DS-05 (T03), o ile nie zmieniają tych samych plików. Pliki wspólne `*.html`: DS-06/07 dotyka tylko bloków stanu; `git fetch` + `rebase` przed pushem, bez force. Wzorce zrzutów po rebase odtwarzane jednym poleceniem (DS05-T03).
- MASTER STATE zapisuje jeden Archiwista.

## 6. Kryteria odbioru

1. Każdy ekran ma zdefiniowane stany: pusty, ładowanie, błąd (z akcją ponowienia), brak uprawnień (z przejściem do ustawień), wyłączony (z powodem); żaden nie kończy się ślepym zaułkiem.
2. Stan nigdy nie jest niesiony tylko kolorem ani tylko ikoną (DS00-08); komunikaty dostępne dla czytnika (`status`/`alert`).
3. Przy `prefers-reduced-motion: reduce` brak animacji ruchu; RIDE zawsze statyczny (DS-07E-02); zrzuty deterministyczne.
4. DS03-D01 wdrożone zgodnie z decyzją; informacja o wysyłce zachowana.
5. Zrzuty T02 identyczne przed i po; zmiany P0x tylko w zatwierdzonych miejscach.
6. Brak utraty danych jazdy i zapisu przy stanie błędu (RIDE: stany tylko po osobnej zgodzie, kontrola ride-flow w CI).
7. Wszystkie dotychczasowe kontrole CI zielone; guardy `check_docs_*` PASS; odstępstwa w rejestrze (DS00-10).
8. **Haptyka i ruch na urządzeniu: brak pomiaru na urządzeniu** (jawny status, nie deklarować zgodności; przypisane do DS-08/DS-09).

## 7. Paczka decyzji wizualnych DS06-P · do zatwierdzenia przez Adama

Bez wdrażania. Rekomendacja Doradcy oznaczona ★. Adam może odpowiedzieć jednym zdaniem („zatwierdzam rekomendacje”).

| ID | Pytanie | A | B | C | Rekomendacja i uzasadnienie |
|---|---|---|---|---|---|
| DS06-P01 | Wyłączony przycisk (DS03-D01) | Jeden wspólny wygląd „płaski kamień” z tekstem powodu lub informacją o wysyłce | Wygląd bez zmian, różny w ekranach (stan dziś) | Przezroczysty kontur zamiast wypełnienia | ★ **A**: już zatwierdzone w DS03-D01 jako kierunek, zamyka L08 i wyrównuje most z resztą; B zostawia 3 warianty, C słabiej odróżnia od aktywnego |
| DS06-P02 | Stan pusty | Krótki tekst + jedna akcja (bez ilustracji) | Tekst + ikona PNG z zestawu DS-04 | Ilustracja pixel art | ★ **A**: bez zależności od migracji PNG i bez pixel artu na ekranach roboczych (DS04-D03); ikonę można dodać później wąską zmianą |
| DS06-P03 | Stan ładowania | Wskaźnik statyczny z tekstem „Ładuję…” (`role=status`), bez animacji | Animowany wskaźnik, statyczny przy ograniczeniu ruchu | Szkielet (skeleton) ekranu | ★ **B**: czytelny postęp bez przesady; przy `reduce` statyczny jak A. Szkielet to nowa wizualna warstwa, dużo zmian (poza małym zakresem) |
| DS06-P04 | Błąd | Komunikat z przyczyną w prostym języku i przyciskiem „Spróbuj ponownie”, kolor + tekst + ramka | Tylko pasek na górze ekranu | Okno modalne | ★ **A**: akcja odzyskania w miejscu błędu; pasek (B) znika bez kontroli, modal (C) blokuje (ryzyko w RIDE) |
| DS06-P05 | Brak uprawnień (np. lokalizacja) | Wyjaśnienie po co + przycisk „Otwórz ustawienia” + ścieżka bez zgody, gdzie to możliwe | Tylko komunikat tekstowy | Wyskakujące okno systemowe jako jedyny sposób | ★ **A**: transparentność i prywatność; brak uprawnień nie może wyglądać jak awaria GPS. W RIDE: stan zaprojektowany, wdrożenie po osobnej zgodzie |
| DS07-P06 | Ruch (animacje interfejsu) | Tylko krótkie przejścia (≤ 200 ms), `ease-out`, wyłączane przy `reduce`; RIDE statyczny | Bez animacji wszędzie | Bogatsze animacje (sprężyny, skalowanie) | ★ **A**: wyczuwalna jakość bez ryzyka, zgodne z DS-07E-02; C wydłuża pracę i obciąża baterię (DS-10) |
| DS07-P07 | Haptyka | Krótka wibracja tylko przy potwierdzeniu i błędzie krytycznym; wyłączana ustawieniem; **zapis zasad, bez wdrożenia w prototypach** | Haptyka przy każdym dotknięciu | Bez haptyki | ★ **A**: tylko zasady; prototypy w przeglądarce nie mogą jej ocenić (**brak pomiaru na urządzeniu**), wdrożenie w aplikacji i test na telefonie w DS-08/DS-09 |

**Do odpowiedzi:** czy zatwierdzasz DS06-P01…P05 i DS07-P06…P07 na rekomendację (A, A, B, A, A, A, A) albo podajesz wyjątki. Zatwierdzenie decyzji nie startuje etapu; start wymaga osobnej zgody (jak w DS-05).

## 8. Ryzyka

| Ryzyko | Skutek | Mitygacja |
|---|---|---|
| Brak pomiaru haptyki i ruchu na prawdziwym telefonie | niezweryfikowane odczucie, energia | jawny status; zasady zapisane, test w DS-08/DS-09, nie deklarować zgodności |
| Stany w RIDE (błąd GPS, brak uprawnień) | gubienie zapisu, mylący ekran jazdy | RIDE poza P0x bez osobnej zgody, kontrola ride-flow w CI obowiązkowa, zapis jazdy nietknięty |
| D01 zmienia `components.css` i sumę tokenów | kolizja z innymi etapami | jedna kolejka zmian, odnowienie `DS-03_TOKENS.sha256` przez jednego właściciela |
| Zależność od migracji ikon PNG | blokada lub nowe SVG | P02 w wariancie A bez ikon; zakaz nowych SVG (`svg_freeze_check.py`) |
| Niedeterministyczne zrzuty (animacje) | fałszywe różnice | `reduce` w CI, DS05-T03 jako baza |
| Przeciążenie jednego HTML przez kilka etapów | konflikty | podział plików (sekcja 5) |

Nie ograniczamy: bezpieczeństwa i prywatności, niezawodności GPS, dostępności, testów na fizycznym urządzeniu, zabezpieczeń CI.

## 9. Koszt i tempo

1 wykonawca na całość, 1 runda weryfikacji, 1 paczka decyzji, dowody automatyczne (skrypty + CI), ukierunkowane re-checki po rebase. Wielkość: średni (DS-06) + mały–średni (DS-07), jedna transza. Bez APK/prebuild i bez nowych triggerów CI (Gumball CI Cost Governor); zmiana routingu CI wymaga testu RUN i DEFER/SKIP.

## 10. Status

**ZAMKNIĘTE (APPROVED / CLOSED, 2026-12-18)**, odebrane przez Adama na rekomendację Doradcy. Zadania DS06-T01, T02, P01…P05 i DS07-T01 wykonane; ograniczenia (brak lokalizacji w RIDE → DS-09, 8 problemów axe → DS-08, wyjątek R1-C, brak pomiaru na urządzeniu) i dowody CI: [checkpoint](4VELO_DS-06-07_CHECKPOINT_2026-12-18.md), [MASTER STATE](4VELO_MASTER_STATE_2026-12-18_DS-06-07_CLOSED.md). Następny etap: [DS-08_KARTA.md](DS-08_KARTA.md) (NIEROZPOCZĘTE).
