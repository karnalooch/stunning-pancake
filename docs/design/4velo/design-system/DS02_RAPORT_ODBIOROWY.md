# 4VELO · DS-02 · raport odbiorowy

17 grudnia 2026 · ALPINE IVORY FROZEN · design/423-first-run · #423 · baza 9313a59 (DS-01 CLOSED) · stan kodu 7e2e2b4

**Status: DS-02 OPEN · wersja finalna, gotowa do formalnego zamknięcia.** P01–P03 odebrane wizualnie (DS02-D05). Zadania zamykające D05 wykonane. Tokeny zamrożone kandydacko: SHA-256 niżej. Formalne zamknięcie wymaga decyzji Adama. DS-03 nie zostało rozpoczęte.

## Zakres

Kolory, typografia, odstępy, gradienty i cienie w prototypach `docs/design/prototypes` (PERSONAL, RIDE, most COMPETE/COOPERATE, OPERATIONS). Bez zmian aplikacji, produkcji, MVP, migracji i hostingu.

## Decyzje właściciela

| ID | Data (UTC) | Decyzja |
|---|---|---|
| DS02-D01 | 17.12 14:49 | Wzorzec przycisku głównego: wariant A (R1/Dzisiaj) |
| polecenie | 17.12 15:00 | T02 jako tokenizacja 1:1 bez zmian wizualnych, bez redukcji wartości, trzy warstwy tokenów |
| DS02-D02 | 17.12 15:19 | Kolejność: T03, potem P01, każdy etap osobno z CI |
| DS02-D03 | 17.12 15:58 | Akceptacja kierunku A i zaokrąglonych prostokątów w RIDE. P02: stan disabled. Pomiar kontrastu nocy |
| DS02-D04 | 17.12 16:19 | Noc: fokus #8ec5ec, wypełnienie Pauzy #6a4f37, Zakończ odrębny |
| DS02-D05 | 17.12 16:34 | Odbiór wizualny P01–P03. Zadania zamykające: test R1, kolory JS, rejestr, CI, raport i SHA-256. Hosting i Biblioteka: ChatGPT |

## Transze i zmiany

| Transza | Kod | Wygląd | Dowód 1:1 lub przed/po | CI |
|---|---|---|---|---|
| [T01 audyt](DS02-T01/README.md) | a01721b (dokument) | bez zmian | inwentarz 167 kolorów, 22 cienie, 45 rozmiarów fontu, kontrast 29/29 tekstów | — |
| [T02 tokeny kolorów, cieni, gradientów](DS02-T02/README.md) | c1b7fe6, a78c762 | **bez zmian** | rozwinięcie 11/11 = 9313a59, zrzuty 16/16, DS01 72/72 | [50082064464](https://github.com/karnalooch/stunning-pancake/actions/runs/50082064464), [50083982726](https://github.com/karnalooch/stunning-pancake/actions/runs/50083982726) |
| [T03 typografia, odstępy, promienie](DS02-T03/README.md) | 25797f0 | **bez zmian** | rozwinięcie 12/12 = 9313a59, zrzuty 16/16, DS01 72/72 | [50087874630](https://github.com/karnalooch/stunning-pancake/actions/runs/50087874630) |
| [P01 przycisk A](DS02-P01/README.md) | 74617b6 | RIDE dzień: twarz i cień A. Most: pełny A i stan pressed | zrzuty przed/po 25 stanów | [50090196040](https://github.com/karnalooch/stunning-pancake/actions/runs/50090196040) |
| [P02 disabled](DS02-P02/README.md) | 1a095a1 | Most: wyraźny disabled według wzorca R1-D | 29/30 stanów identycznych, test funkcjonalny | [50096073124](https://github.com/karnalooch/stunning-pancake/actions/runs/50096073124) |
| [P03 RIDE noc](DS02-P03/README.md) | a1e2eed | Fokus nocny #8ec5ec, akcje #6a4f37 | 24/39 stanów identycznych, zmieniają się tylko przyciski nocne, test funkcjonalny | [50100795523](https://github.com/karnalooch/stunning-pancake/actions/runs/50100795523) |
| Zamknięcie: test R1 | f71f7da | bez zmian | test serwuje e5-10 sam, Chromium z `CHROMIUM` (domyślnie Playwright), PASS 320/360/390/430/454 px, dodany do CI | [50104238949](https://github.com/karnalooch/stunning-pancake/actions/runs/50104238949) |
| Zamknięcie: kolory JS | 7e2e2b4 | **bez zmian** | nakładka zasięgu kciuka 6/6 zrzutów identycznych (wynik niedostępny: nie zachowano w git ani CI), zrzuty 16/16, DS01 72/72 | [50104238949](https://github.com/karnalooch/stunning-pancake/actions/runs/50104238949) |

## Stan systemu tokenów

`docs/design/prototypes/e5-10/shared/tokens.css`, ładowany jako pierwszy na 11 stronach wejściowych: **BASE 312, SEMANTIC 38, COMPONENT 26**. Poza `tokens.css` nie ma surowego koloru hex, rozmiaru fontu, interlinii, rozstawu liter, rodziny fontu, odstępu ani promienia, także w JS (koloru hex ani literału `fillStyle`/`strokeStyle`). Pilnuje tego `e5-10/shared/tokens_check.py` w CI, z testem negatywnym.

**SHA-256 (DS00-11):** `d49dabb87d319d74f63b4ab5cdad17a136191bcea37cdc3d9f0f17baa99625ff` · [DS-02_TOKENS.sha256](DS-02_TOKENS.sha256) · sprawdzenie z katalogu głównego repo: `sha256sum -c docs/design/4velo/design-system/DS-02_TOKENS.sha256`.

DS00-11, pozostałe elementy:
- Poprzednia treść: `tokens.css` nie istniał. Wartości sprzed DS-02 są w CSS na 9313a59 (DS-01 CLOSED).
- Lista zmian: tabela transz wyżej.
- Wpływ na odbiorców: 11 stron prototypów i `demo.js`. Zmiana wyglądu tylko w P01–P03 (przyciski RIDE, most, noc RIDE). Aplikacja, produkcja i MVP bez zmian.
- Plan cofnięcia: `git revert` commitów transzy (każda jest osobnym commitem) albo przywrócenie `docs/design/prototypes` z 9313a59. Zmiana zamrożonego tokenu wymaga nowego SHA i ponownego odbioru zmienionego zakresu.

## Kolory w JS · analiza zamykająca

W `e5-10/demo.js` nakładka „zasięg kciuka” rysowała na canvas 4 literały hex (`#fffcf67a`, `#233b30`, `#234d41`, `#197456`) i 2 × `white`. To elementy systemu wizualnego widoczne dla użytkownika (plansza, baner, kroki, ślad), więc dostały tokeny 1:1: 4 BASE i 5 COMPONENT `--av-reach-*`, odczytywane w czasie działania przez `getComputedStyle`. Wynik pikselowy identyczny.

**Wyjątek udokumentowany:** fonty canvas (`bold 15px IS`, `13px IS`, `bold 11px IS`) zostają literałami. Canvas nie przyjmuje `var()`, a ten tekst nie skaluje się z ustawieniem tekstu systemu jak tekst DOM. Tokenizacja nie zmieniłaby wyglądu ani dostępności. Właściwe miejsce to DS-08 (skalowanie tekstu w canvas).

## Dostępność · wyniki liczbowe

- Dzień: teksty ≥ 5,33:1, fokus #073e61 9,62:1, krawędzie pól ≥ 4,27:1.
- Noc RIDE (9 stanów, 190 tekstów): teksty ≥ 6,98:1, fokus 8,14:1 do tła (było 1,34:1), krawędzie przycisków 3,21–3,33:1.
- Disabled w moście: etykieta 5,61:1, bez gradientu i cienia, natywny `disabled` (poza kolejnością Tab).

## Kontrole wykonane przy każdej transzy

Zrzuty pikselowe Chromium, 9 × `tests/check.py` (od zamknięcia 10, z R1), `shared/check.py` (nawigacja 320–454 px, 100/200%), `tokens_check.py` i harness DS01 Chromium wykonane lokalnie z exit 0. W CI dodatkowo Firefox i rzeczywisty zoom Chromium. Od 2026-12-17 workflow `4velo-ds01.yml` uruchamia też `ride-flow/tests/check.py`, `DS02-P03/scripts/night.py` (kod wyjścia ≠ 0 przy naruszeniach nocnych) oraz audyt fokusu i Tab (`e5-10/shared/focus_tab_check.cjs`, Chromium i Firefox); wyniki w `evidence/exits`. Wszystkie przebiegi SUCCESS.

## Rejestr ograniczeń

| ID | Ograniczenie | Etap | Status |
|---|---|---|---|
| L01 | Firefox i rzeczywisty zoom sprawdzane tylko w CI. Sesja nie ma Firefoksa | DS-08 | otwarte, CI SUCCESS |
| L02 | Test R1 z zaszytą ścieżką `/usr/bin/chromium`, poza CI | — | **zamknięte** (f71f7da) |
| L03 | Kolory hex w JS | — | **zamknięte** (7e2e2b4) |
| L04 | Fonty canvas w `demo.js` jako literały (wyjątek wyżej) | DS-08 | wyjątek udokumentowany |
| L05 | Zapisane `previews/*.png` z innego środowiska renderowania. Dowodami są porównania przed/po w tej samej sesji | DS-05 | otwarte |
| L06 | Granica przycisku A w dzień do tła 1,01–1,6:1 (cień i gradient wg FROZEN) | DS-08 | informacyjne |
| L07 | Aktywna pozycja nawigacji do szyny 1,94:1 (DS02-F09) | DS-08 | informacyjne, DS-01 nie otwierany |
| L08 | Disabled poza mostem: R1-B…F podczas wysyłki `opacity .8` | DS-06 | otwarte |
| L09 | Panel testera intro: kontrolki disabled bez wzorca (to nie interfejs produktu) | DS-06 | poza produktem |
| L10 | Noc RIDE: ramka panelu prędkości 1,85:1 i linie siatki 2,19:1 (dekoracyjne) | DS-09 | informacyjne |
| L11 | Wartości względne układu (`%`, `cq*`, `svh`) i warunki `@media`/`@container` poza tokenami | DS-05 | świadomie poza DS-02 |
| L12 | Tryb ciemny tylko w RIDE | DS-09 | otwarte |
| L13 | Brak testów na urządzeniu, TalkBack, w słońcu i w rękawiczkach | DS-08, DS-09, DS-10 | otwarte |
| L14 | Prywatny hosting i Biblioteka 4VELO pokazują stan sprzed DS-02 | ChatGPT (D05) | przekazane |
| L15 | Komponenty (pola, karty, kontrolki) nadal mają warianty lokalne. Tokeny są 1:1, bez unifikacji | DS-03 | otwarte |
| L16 | Brak nagłówka CSP (`<meta http-equiv="Content-Security-Policy">`) w `docs/design/prototypes/e5-10/index.html` i `e5-10/r1/index.html`. Ryzyko niskie: strony statyczne, bez sieci i bez danych. Pozostałe `index.html` prototypów mają CSP. Decyzja Adama 2026-12-17 | DS-08 | otwarte, ryzyko niskie |
| L17 | Metadane C2PA (chunk `caBX`) w 3 PNG: `docs/design/prototypes/e5-10/assets/medal.png`, `docs/design/4velo/history/4VELO/prototype/assets/medal.png`, `docs/design/4velo/history/source/Zrodla/4VELO_ALPINE_IVORY_FROZEN_REFERENCE.png`. To podpisany znacznik pochodzenia obrazu; nie wykryto danych osobowych. Zachowane decyzją Adama 2026-12-17, PNG nie są modyfikowane | — | zachowane decyzją |

## Przyszłe prace · audyt bezpieczeństwa projektu 4VELO

Gitleaks (sekrety w historii i drzewie), Trivy (zależności i obrazy) oraz CodeQL (analiza statyczna) zaplanowane do przyszłego audytu bezpieczeństwa całego projektu 4VELO (decyzja Adama 2026-12-17). Nie zostały uruchomione w DS-02; dotychczasowy skan sekretów w DS-02 był regexem na dodanych liniach (`DS02_AUDYT_ODBIOROWY_NIEZALEZNY.md`, sekcja Bezpieczeństwo).

Zachowane bez zmian: DS-00 i DS-01 CLOSED, SOURCE VERIFICATION INCOMPLETE, GAP-05F-12, BL-06 i pozostałe bramki. Motion & Haptics wyłącznie jako propozycje (DS-07).

## Do decyzji właściciela

- Formalne zamknięcie DS-02 i zamrożenie `tokens.css` z SHA-256 wyżej.
- Po zamknięciu: zgoda na DS-03 (przyciski, pola, karty i kontrolki).
