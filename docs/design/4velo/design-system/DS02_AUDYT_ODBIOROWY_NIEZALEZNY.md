# DS-02 · Niezależny audyt odbiorowy (Zadanie 001, runda 1 i 2)

- Projekt: 4VELO · Design: ALPINE IVORY FROZEN · Issue: #423
- Gałąź: `design/423-first-run`
- Runda 1: audyt na `3b92bfb59d87d630fb1847d34cb7eb260c5fa22f` (tylko odczyt).
- Runda 2: uzupełnienia na `5f9d1170..e65f76baf425fa43d1450d7064931ef3bd6743fd` (testy, dowody, dokumentacja; bez zmian wizualnych i bez kodu produkcyjnego).
- Data: 2026-12-17 · Bez PR, merge, wdrożeń, DS-03.
- Zespół (bez dublowania kontroli): Archiwista (dokumentacja, SHA-256, L01–L15, trwałość dowodów), Tester (regresja, CI, fokus/Tab/pressed), Cerber (bezpieczeństwo), Milord (niezależna weryfikacja obu rund), wykonawca kodu (testy i archiwum dowodów, runda 2), Claudiusz (koordynacja, raport).

## Werdykt

**Nie stwierdzono blockera technicznego w badanym zakresie. Rekomendacja zespołu (w tym Milorda po rundzie 2): odbiór DS-02 możliwy z ograniczeniami**, pod warunkiem świadomego przyjęcia przez Adama luk dowodowych z sekcji 🟡. DS-02 pozostaje OPEN. Decyzja o formalnym odbiorze należy do Adama. DS-03 nie rozpoczęto.

## Decyzje Adama już podjęte

- 2026-12-17: Adam potwierdził wizualny odbiór P01–P03 i decyzję DS02-D05 (pokój 4velo). Formalny odbiór DS-02 nadal otwarty.

## 🟢 Wykonane i zweryfikowane

### Runda 1 (stan `3b92bfb5`)

| Obszar | Ustalenie | Kto | Dowód |
|---|---|---|---|
| Stan gałęzi | `7e2e2b4..3b92bfb5` to tylko 3 pliki dokumentacji | Archiwista, Cerber, Milord | git |
| SHA-256 | `tokens.css` = `d49dabb8…25ff`, zgodne z `DS-02_TOKENS.sha256` | Archiwista, Tester (niezależnie) | `DS-02_TOKENS.sha256` |
| Tokeny | 376 unikalnych `--av-*` = 312 + 38 + 26 | Archiwista | `e5-10/shared/tokens.css` |
| MASTER STATE | DS-02_WIP i raport spójne: DS-02 OPEN | Archiwista | `4VELO_MASTER_STATE_2026-12-17_DS-02_WIP.md` |
| Rejestr | L01–L15: 15 wpisów z etapem i statusem (kompletność formalna) | Archiwista | `DS02_RAPORT_ODBIOROWY.md` |
| CI | 7 runów transz = success, SHA zgodne; run `7e2e2b40`: chromium, zoom, firefox, shared, tokens, r1, r1-f, bridge = exit 0 | Tester | runy 50082064464 … [50104238949](https://github.com/karnalooch/stunning-pancake/actions/runs/50104238949) |
| D05 | Pokrycie w implementacji i części testów; `night-audit-after.json`: 190 wyników tekstu, 18 fokusu | Milord | `DS02_RAPORT_ODBIOROWY.md:39–51,67–83` |
| Konfiguracja CI | `contents: read`, akcje przypięte do SHA, bez sekretów i `pull_request_target` | Cerber | `.github/workflows/4velo-ds01.yml` |

### Runda 2 (stan `e65f76ba`)

| Obszar | Ustalenie | Kto | Dowód |
|---|---|---|---|
| CI | Run na `8d2f0910` (ostatni commit dotykający kodu prototypów/testów) = success, 8 × exit 0. `264a4822` i `e65f76ba` zmieniają tylko dokumentację/dowody (poza filtrem ścieżek). | Tester, Milord, Claudiusz | [run 50164604918](https://github.com/karnalooch/stunning-pancake/actions/runs/50164604918) |
| Fokus | Każda sprawdzona kontrolka ma pierścień 3 px, kontrast 4,27–10,96:1 (≥3:1), w widoku | Tester | `DS02-EVIDENCE/tester-r2/` |
| Tab | ride-flow (dzień/noc, wszystkie stany), r1/welcome 5/5, bridge/initial 4/4: zbiór Tab = zbiór widocznych kontrolek, bez pułapek | Tester | `DS02-EVIDENCE/tester-r2/` |
| Testy bridge | Asercje Tab i Shift+Tab w obu stanach, widoczność fokusu | wykonawca, Milord | `e5-program-bridge/tests/check.py:28–66,192–249` |
| Testy ride-flow | Fokus Wznów i Zakończ: solid `#8ec5ec` 3 px, offset 2 px | wykonawca, Milord | `ride-flow/tests/check.py:96–105` |
| night.py | Exit 1 przy naruszeniu lub nieosiągniętym fokusie | wykonawca, Milord | `DS02-P03/scripts/night.py:49–77` |
| Kontrast pressed (noc RIDE) | Krawędź/tło: 3,36/3,13:1 (390×844 i 320×640), 3,33/3,25:1 (320×640, font 200%), wszystkie ≥3:1. Milord wycofał podejrzenie <3:1 (wcześniejsze 2,86/2,77 zakładały tło `#22272c`, rzeczywiste lokalne tło jest ciemniejsze). Tekst pressed 6,44/7,38:1. | Tester, wykonawca, Milord | `DS02-EVIDENCE/tester-r2/pressed-edge-measure.json`, `pressed-calc.txt` |
| Krawędź 1 px | RIDE ma 1 px przez `#dashboard .tile` (`r1-f/today.css:15`, specyficzność wygrywa z `ride.css:24`); zgodne z `DS02-P01/README.md:11,13` (RIDE 1 px, most 2 px). Bez zmiany stylu. | wykonawca, Milord | `DS02-EVIDENCE/tester-r2/README.md` |
| Archiwum CI | `evidence/`, `results-*.json` i logi 7 runów w git; manifesty: 19/19 OK (6 runów), 20/20 OK (50104238949), zgodne z artefaktami pobranymi na żywo | wykonawca, Archiwista | `DS02-EVIDENCE/ci/<run-id>/MANIFEST.sha256` |
| SHA na Windows | `.gitattributes` `eol=lf` dla `*.sha256`, `tokens.css` i plików `.md` z manifestów DS-00/01; świeży clone z `core.autocrlf=true`: `sha256sum -c` 0 błędów dla wszystkich manifestów (DS02-EVIDENCE/ci ×7, tester-r2 9/9, DS-02_TOKENS, DS-00_CLOSED, DS-00_v0.1, DS-01_CLOSED) | Archiwista | `.gitattributes` |
| Linki | Linki względne w README DS02*, raporcie, MASTER STATE i DS02-EVIDENCE: 0 zepsutych | Archiwista | – |
| PNG | 542/542 PNG z diffu DS-02 bez chunków tEXt/iTXt/zTXt/eXIf (pełny parser chunków, stdlib) | Cerber | skrypt poza repo |
| Pliki .fig | `meta.json` bez danych konta/użytkownika | Cerber | `history/**/*.fig` |
| Ścieżki lokalne | Brak `C:\Users`, `/home`, `/Users` i e-maili w dodanych liniach tekstowych | Cerber | – |

## Bezpieczeństwo: metody i ich ograniczenia (Cerber)

Wynik „nie wykryto” dotyczy wyłącznie danej metody. Diff: merge-base `8adaa9be..3b92bfb5`, `--diff-filter=AM`, 794 pliki.

| Kontrola | Metoda | Czego nie wykrywa |
|---|---|---|
| Sekrety | regex dodanych linii (AWS, PEM, GitHub, Slack, OpenAI-like, Google, api_key/secret/password/token/bearer) + nazwy plików (.env, .pem, .key, id_rsa, .p12, credential, keystore) | innych formatów, sekretów zakodowanych, w binariach/TTF/fig, w historii sprzed diffu |
| Zasoby zewnętrzne | regex `src/href/url(` z `https?://` w 109 plikach js/cjs/html/css/py/sh | adresów składanych dynamicznie, `@import` bez `url(`, URL w md/json |
| Niebezpieczne sinki | regex `eval`, `new Function`, `document.write`, `innerHTML`, `fetch`, XHR, WebSocket, storage, cookies itp. + ręczny przegląd parametrów URL | inline handlerów, dostępu przez zmienne, przepływu danych (brak analizy taint/CodeQL) |
| PII/GPS | regex e-mail, telefon PL, pary współrzędnych; lista plików po rozszerzeniach | innych formatów współrzędnych, imion, adresów, PESEL; zawartości CSV |
| CSP | obecność nagłówka w 11 `index.html` | jakości polityki (np. brak `script-src`/`default-src`) |

## 🟡 Ograniczenia i luki dowodowe (do świadomego przyjęcia przez Adama)

1. **Część nowych testów nie jest w CI.** `4velo-ds01.yml:25,53–61` nie uruchamia `ride-flow/tests/check.py`, `DS02-P03/scripts/night.py` ani audytu fokusu/Tab Testera (`audit.cjs`). CI nie potwierdza ich wyników; są wynikami lokalnymi (Chromium). Zmiana workflow (`.github`) wymaga decyzji.
2. **Słabości asercji** (Milord): kontrola wyglądu fokusu w bridge może zaliczyć zwykły cień i nie ma progu kontrastu; `night.py` oznacza dzienne granice jako KNOWN bez porównania z bazą, co może ukryć nową regresję.
3. **Zakres pomiaru pressed**: jeden lewy przekrój krawędzi i tło 8 px dalej; bez Wznów i bez zoomu przeglądarki. Fokus/Tab mierzone na r1/welcome, ride-flow, bridge/initial; bez r1-b..f, activity-flow, pozostałych stanów bridge, forced-colors. Firefox lokalnie nieuruchomiony (Firefox jest w CI dla istniejących kontroli, L01).
4. **Dowody nieodzyskane**: lokalne logi `states.log`, `screens-16.log`, `ds01-72.log`, `regressions-tail.log` (P01–P03, T02, T03) i wynik 6/6 nakładki (`DS02_RAPORT_ODBIOROWY.md:33`) nie istnieją w git ani w CI; oznaczone jako niedostępne. 6/6 pozostaje deklaracją historyczną.
5. **Rejestr L01–L15**: kompletność formalna potwierdzona; L05 (previews z innego środowiska) niesprawdzalny niezależnie; L12, L13 potwierdzone jako ograniczenia; L13 i L14 otwarte.
6. **Brak CSP** w `e5-10/index.html` i `e5-10/r1/index.html` (ryzyko niskie, statyczne bez sieci). Propozycja: wpis do rejestru ograniczeń.
7. **C2PA (caBX)** w 3 PNG: `e5-10/assets/medal.png`, `history/4VELO/prototype/assets/medal.png`, `history/source/Zrodla/4VELO_ALPINE_IVORY_FROZEN_REFERENCE.png`. Podpisany znacznik pochodzenia obrazu generowanego, bez wykrytych danych osobowych (przeszukanie ciągów, nie pełny parser). Decyzja produktowa.
8. **Skanery nieuruchomione**: Gitleaks, Trivy, CodeQL (brak narzędzi, bez instalacji); CVE zależności niesprawdzane; nieanalizowane: TTF, `canvas.fig` i obrazy w `.fig`, pełna treść CSV.
9. **Materiały historyczne i skrypty testowe**: storage w `history/4VELO/prototype/first.js:87,145`, `history/E5_03/Przeglad/review.js:3,17`; `document.write` w `DS01-T03/mobile.py:33`. Bez danych osobowych.
10. **Poza zakresem DS-02**: wykonawca zgłosił, że kontrola aktualności dokumentacji nie przechodzi dla `docs/*/operations/README.md` (196 dni). Niezweryfikowane w tym audycie.
11. **Artefakty CI** wygasają 2026-12-24 14:59–16:44 UTC; potrzebne pliki dowodowe są już w git (wiersz „Archiwum CI”).

## 🔴 Blockery

Nie stwierdzono blockera technicznego w badanym zakresie.

## Do decyzji Adama

1. Formalny odbiór DS-02 z ograniczeniami 1–11.
2. Czy dopisać do workflow CI testy ride-flow, `night.py` i audyt fokusu/Tab (zmiana `.github`).
3. Czy pozostawić znaczniki C2PA w 3 PNG.
4. Czy dopisać brak CSP w 2 stronach do rejestru ograniczeń.
5. Czy wymagać uruchomienia Gitleaks/Trivy/CodeQL przed formalnym odbiorem.
