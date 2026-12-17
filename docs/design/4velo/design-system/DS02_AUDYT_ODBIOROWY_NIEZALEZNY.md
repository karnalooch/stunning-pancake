# DS-02 · Niezależny audyt odbiorowy (Zadanie 001)

- Projekt: 4VELO · Design: ALPINE IVORY FROZEN · Issue: #423
- Gałąź: `design/423-first-run` · audytowany HEAD: `3b92bfb59d87d630fb1847d34cb7eb260c5fa22f`
- Data: 2026-12-17 · Tryb: tylko odczyt (bez zmian kodu, PR, merge, wdrożeń, DS-03)
- Podział pracy (bez dublowania kontroli):
  - Archiwista: MASTER STATE, raport DS-02, dokumentacja, rejestr L01–L15, manifesty SHA-256.
  - Tester: dowody regresji Chromium/Firefox, CI, pokrycie scenariuszy (bez ponownego uruchamiania testów).
  - Cerber: bezpieczeństwo zmian DS-02, sekrety, prywatność, konfiguracja CI (bez pentestów produkcji).
  - Milord: niezależna weryfikacja zasadności odbioru, jakości testów i tego raportu. Nie powtarzał kontroli SHA, CI i bezpieczeństwa.
  - Claudiusz: koordynacja, zebranie wyników, ten raport.

## Werdykt

**Nie stwierdzono potwierdzonego blockera technicznego w badanym zakresie. Rekomendacja zespołu: odbiór DS-02 możliwy z ograniczeniami.** Ograniczenia i luki dowodowe są niżej i powinny być częścią decyzji. Decyzja o D05 i o zamknięciu DS-02 należy wyłącznie do Adama. DS-02 pozostaje OPEN. DS-03 nie rozpoczęto.

## 🟢 Wykonane i zweryfikowane

| Obszar | Ustalenie | Kto | Dowód |
|---|---|---|---|
| Stan gałęzi | HEAD `3b92bfb5` zgodny z `origin/design/423-first-run`; `7e2e2b4..HEAD` to tylko 3 pliki dokumentacji | Claudiusz, Archiwista, Cerber, Milord | GitHub API, git |
| SHA-256 | `tokens.css` na HEAD = `d49dabb8…25ff`, zgodne z `DS-02_TOKENS.sha256` i raportem | Archiwista, Tester (niezależnie) | `docs/design/4velo/design-system/DS-02_TOKENS.sha256` |
| Manifesty | DS-00_v0.1, DS-00_CLOSED, DS-01_CLOSED zgodne z treścią w git | Archiwista | `*.sha256` w `design-system/` |
| Tokeny | 376 unikalnych `--av-*` = 312 + 38 + 26 jak w raporcie | Archiwista | `docs/design/prototypes/e5-10/shared/tokens.css` |
| Commity | Wszystkie commity transz z raportu istnieją | Archiwista | git |
| MASTER STATE | DS-02_WIP i raport spójne: DS-02 OPEN, do decyzji Adama | Archiwista | `4VELO_MASTER_STATE_2026-12-17_DS-02_WIP.md`, `DS02_RAPORT_ODBIOROWY.md` |
| Rejestr | L01–L15: 15 wpisów, każdy z etapem i statusem (kompletność formalna) | Archiwista | `DS02_RAPORT_ODBIOROWY.md` |
| CI | 7 runów transz = success, SHA zgodne z commitami transz; ostatni run kodu (`7e2e2b40`): chromium, zoom, firefox, shared, tokens, r1, r1-f, bridge = exit 0 | Tester | runy 50082064464, 50083982726, 50087874630, 50090196040, 50096073124, 50100795523, [50104238949](https://github.com/karnalooch/stunning-pancake/actions/runs/50104238949) |
| D05 | Ma pokrycie w implementacji i części testów; `DS02-P03/evidence/night-audit-after.json` zawiera 190 wyników tekstu i 18 fokusu | Milord | `DS02_RAPORT_ODBIOROWY.md:39–51,67–83`, `e5-10/r1/tests/check.py:10–22`, `shared/tokens.css:150–154,385–390` |
| Konfiguracja CI | `4velo-ds01.yml`: `contents: read`, brak `pull_request_target` i sekretów, akcje przypięte do pełnego SHA, `persist-credentials: false`, `--ignore-scripts`, Playwright 1.62.0, timeouty, concurrency | Cerber | `.github/workflows/4velo-ds01.yml` |
| Kod produkcyjny | Poza `docs/` zmienia się tylko workflow CI | Cerber | diff względem merge-base `8adaa9be` (794 pliki) |

## Bezpieczeństwo i prywatność: czego nie wykryto i jaką metodą (Cerber)

Wyniki poniżej oznaczają „nie wykryto danym sposobem”, a nie gwarancję braku.

- Sekrety: skan regex dodanych linii (klucze AWS/GitHub/Slack/Google, PEM, api_key/secret/password/token) nie wykrył sekretu; brak plików `.env/.pem/.key`, keystore, credentials w diffie. Gitleaks nie był uruchomiony.
- Prototypy: przegląd kodu nie wykrył zasobów zewnętrznych, fetch/XHR/WebSocket/sendBeacon, `eval`/`new Function`, geolokalizacji ani cookies. Parametry URL są porównywane ze stałymi i nie trafiają do `innerHTML` (np. `e5-10/activity-flow/ride.js:3-49`); nie wykryto ścieżki DOM XSS. 9 z 11 `index.html` ma CSP.
- Prywatność: nie wykryto plików tras (GPX/FIT/TCX/KML/GeoJSON), e-maili, telefonów, par współrzędnych GPS. PNG przeszukane tylko tekstowo: **nie wyklucza to metadanych EXIF/GPS**.

## 🟡 Ograniczenia i luki dowodowe

1. **Odbiór wizualny P01–P03 (D05).** `MASTER STATE DS-02_WIP:7–11` odnotowuje go wpisem Claude z `0a02f916`. W #423 nie znaleziono osobnej wypowiedzi Adama, która go potwierdza (Milord). Wymaga potwierdzenia przez Adama.
2. **Sukces CI ≠ pełne pokrycie** (Milord):
   - `e5-program-bridge/tests/check.py:31–38` nie sprawdza przejścia Tab ani kontrastu.
   - `ride-flow/tests/check.py:91–102` sprawdza Wznów i Zakończ, ale kolor fokusu tylko dla Wznów.
   - `DS02-P03/scripts/night.py:49–64` wypisuje naruszenia bez wymuszenia błędu i pomija nieosiągnięty fokus. Liczby w JSON nie dowodzą kompletności.
   - Liczby zrzutów z raportu (72/72, 16/16, 29/30, 24/39) nie były przeliczane; Tester przyjął exit 0 z CI.
3. **Dowody nietrwałe.** Logi niewłączone do Git (`DS02-P01/README.md:20,26–29`, `P02/README.md:32–35`, `P03/README.md:35–38`) i wynik 6/6 nakładki (raport:33) są niezweryfikowane, dopóki nie zostaną podpięte trwale. Artefakty CI wszystkich 7 runów wygasają 2026-12-24 między 14:59 a 16:44 UTC (`expires_at` z GitHub API). Przy odbiorze później trzeba je zabezpieczyć.
4. **Kontrast krawędzi w stanie pressed** (`DS02-P03/README.md:26`). Filtr pressed w `r1/style.css:19` przyciemnia też tekst i krawędź; szacunek krawędzi względem `#22272c`: 2,86:1 i 2,77:1. Wymaga pomiaru i oceny, czy krawędź jest konieczna do rozpoznania kontrolki. Nie jest to ani potwierdzone naruszenie, ani zaliczenie (Milord).
5. **Rejestr L01–L15: wpis ≠ niezależne potwierdzenie.** Kompletność formalną potwierdził Archiwista. Treść L01 (Firefox i zoom tylko w CI) potwierdził Tester na podstawie workflow i runów; L05 (previews z innego środowiska) nie został niezależnie sprawdzony. L12 i L13 (brak testów na urządzeniu, TalkBack, trybu ciemnego poza RIDE) potwierdzone przez Testera jako ograniczenia. L13 i L14 pozostają otwarte.
6. **Brak CI na HEAD `3b92bfb5`**: zamierzone (filtr ścieżek, HEAD zmienia tylko dokumentację). Dowodem dla kodu jest run na `7e2e2b40`.
7. **CRLF na checkoucie Windows**: `sha256sum -c` daje FAILED (`git ls-files --eol`: i/lf w/crlf). Treść w git poprawna. Propozycja do decyzji: `.gitattributes` z `eol=lf` dla `*.sha256` i `tokens.css`.
8. **Ścieżki manifestów**: DS-00/01 względem `docs/design/4velo`, DS-02 względem korzenia repo; raport podaje komendę tylko dla DS-02.
9. **Brak CSP** w `docs/design/prototypes/e5-10/index.html` i `e5-10/r1/index.html`. Ryzyko niskie (statyczne, bez sieci). Propozycja: wpis do rejestru ograniczeń.
10. **Materiały historyczne i skrypty testowe**: `sessionStorage/localStorage` w `history/4VELO/prototype/first.js:87,145` i `history/E5_03/Przeglad/review.js:3,17` (bez danych osobowych); `document.write` w lokalnym `DS01-T03/mobile.py:33`.
11. **Zakres audytu**: nie uruchomiono Gitleaks/Trivy/CodeQL (brak narzędzi), nie sprawdzano CVE zależności, pliku `history/4VELO/design/4VELO_E5_10.fig` ani binariów poza PNG.

## 🔴 Blockery

Nie stwierdzono potwierdzonego blockera technicznego w badanym zakresie.

## Do decyzji Adama

1. Potwierdzenie wizualnego odbioru P01–P03 (D05), skoro w #423 brak Twojej osobnej wypowiedzi.
2. Formalne zamknięcie DS-02 z ograniczeniami 1–11 albo uzupełnienie wcześniej luk z punktów 2–4.
3. Zabezpieczenie artefaktów CI przed 2026-12-24.
4. Propozycje porządkowe: `.gitattributes eol=lf`, wpis o brakującym CSP do rejestru ograniczeń.
