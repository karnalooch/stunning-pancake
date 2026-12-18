# 4VELO Studio v2 · przegląd pracy botów w Orca

**Data:** 2026-12-18 · **Tryb:** tylko odczyt (nic nie zainstalowano, nie włączono, nie zmieniono) · **Baza repo:** `design/423-first-run` @ `2dc5625e`
**Zakres:** boty 4VELO: Claudiusz (koordynator; katalog `milord`), Milord, Cerber, Tester, Archiwista, Doradca. Bot Yacsie i jego zespół (YACS-*) należą do YACS; czytano tylko ich nazwy, listy skilli i `bot.json`, bez treści pamięci.
**Źródła:** `orca bot list --json`, `orca bot tools --bot …`, `orca plugin list`, `orca skills installed`, `orca worktree ps --since 2d`, SOUL/AGENTS/MEMORY botów, katalogi `skills/`, struktura repo i workflowów.
**Nie sprawdzono (NOT RUN):** `orca bot chats` i `orca bot connectors` działają tylko z czatu bota; stan łączników wzięto z pola `linked` w `bot list`. Nie sprawdzono, które z 166 skilli faktycznie ładuje każdy agent do kontekstu.

## 1. Wynik w skrócie

Zespół działa, ale jest to „sześciu botów bez narzędzi i bez własnych skilli”: wszystkie `skills/` botów 4VELO są puste, żaden bot nie ma własnych narzędzi MCP, a Cerber, Tester i Archiwista mają pustą pamięć projektową. Największe realne problemy są organizacyjne, nie instalacyjne: błędna tożsamość w SOUL.md Claudiusza, nakładanie ról i reguła „nic nie zmieniaj”, która nie pasuje do koordynatora. Większość brakujących zdolności (Playwright, Maestro, MobSF, regresja wizualna) repo już ma we własnych skryptach i workflowach; brakuje botom wiedzy, jak ich używać.

## 2. Role i nakładanie się zadań

| Bot | Agent | Rola wg SOUL.md | Uwagi |
|---|---|---|---|
| Claudiusz | claude | koordynator techniczny | SOUL.md zaczyna się od „Jesteś **Milordem**” (AGENTS.md mówi „Claudiusz”), a wymienia „audytujesz zmiany, kontrolujesz CI, bezpieczeństwo, regresję i dokumentację”, czyli zadania czterech innych botów |
| Milord | codex | niezależny audytor (zmiany Claudiusza, bezpieczeństwo, architektura, testy, regresja, CI, AGENTS.md) | pokrywa się z Cerberem, Testerem i częścią Archiwisty |
| Cerber | claude | bezpieczeństwo, pentest własnego środowiska | SOUL wymienia MobSF, CodeQL, Trivy, Gitleaks, ZAP; żaden nie jest jego narzędziem, a Adam odłożył Gitleaks/Trivy/CodeQL do przyszłego audytu |
| Tester | antigravity | QA: funkcje, integracja, regresja, wizualne, E2E, Chromium/Firefox/Android, dostępność | inny agent niż reszta; `bot tools` nie pokazuje listy hosta, więc możliwości są niewiadome |
| Archiwista | claude | README, MASTER STATE, rejestry, SHA, checkpointy | jedyny bez Slacka |
| Doradca | codex | doradztwo strategiczne i kosztowe, tryb odczytu | SOUL zawiera zastępstwo decyzji „do 18.12.2026 14:00”; po terminie tekst jest nieaktualny |

Problemy:
1. **Tożsamość Claudiusza.** SOUL.md nazywa go Milordem, więc w razie rozjazdu agent może przyjąć rolę audytora, a nie koordynatora. Nazwy Milord / YACS-Milord są też bliskie; przy `orchestration send --to <nazwa>` łatwo o pomyłkę między projektami.
2. **Nakładanie.** Audyt bezpieczeństwa (Milord, Cerber, Claudiusz), testy i regresja (Milord, Tester, Claudiusz), ocena raportów (Milord, Doradca). Zasady Adama (jeden właściciel zadania, jedna runda weryfikacji na etap, bez audytów wielu botów) nie są zapisane w SOUL-ach, tylko w pamięci Claudiusza i Doradcy.
3. **„Never: change anything … until my owner says I can”** jest w SOUL-u każdego bota, także Claudiusza (koordynuje i deleguje) i Archiwisty (ma utrzymywać dokumenty). W praktyce zmiany w repo robią workery, więc to działa, ale granica „bot vs. worker” nie jest nigdzie opisana.
4. **Pamięć.** Decyzje (tempo, SVG→PNG, DS-03) są zdublowane w pamięci Claudiusza i Doradcy; Cerber, Tester i Archiwista nie znają repo, gałęzi ani zasad AGENTS.md poza nazwą w SOUL-u. Prawda o stanie ma być w MASTER STATE na GitHubie, nie w pamięci botów.

## 3. Skille, MCP, wtyczki, łączniki

- **Skille botów (`skills/`):** puste u wszystkich botów 4VELO. Boty YACS mają własne (np. `yacs-verify-evidence`, `yacs-github-delivery`), czyli wzorzec już działa w Orca.
- **Skille globalne:** 166 zainstalowanych (Claude Code, wtyczki Codexa i inne). Dla 4VELO nie ma żadnego skilla Expo/React Native, Django/PostGIS, FastAPI, Playwright, regresji wizualnej ani dostępności. Dostępne ogólne: `review`, `security-scan`, `security-diff-scan`, `threat-model`, `review-security`, `docs`, `validation`, `babysit`, `figma-*`. Większość listy (szablony artefaktów, Roblox, Railway, Google, Cursor, pets) jest dla 4VELO szumem.
- **MCP:** bot tools: „No tools of its own yet” u wszystkich; „Your MCP servers: off”. Hostowe MCP Codexa (widoczne dla Milorda i Doradcy, jeśli się je włączy): node_repl, houdini, ue-epic, cua_repl; houdini i ue-epic to narzędzia YACS, cua_repl w tej sesji nie połączył się (CONNECTION_CLOSED). Hosty Claude Code: 0 dodatkowych. Sesje Claude ładują też łączniki claude.ai (Claude Docs, Google Drive bez autoryzacji), zbędne dla 4VELO.
- **Wtyczki Orca:** motywy (2), `pixel-base`, `skill-usage` (działa), `bot-world` (wyłączona). Nic z tego nie pomaga w pracy inżynierskiej.
- **Łączniki:** GitHub u wszystkich 4VELO; Slack (workspace) u Claudiusza, Milorda, Cerbera, Testera, Doradcy; Archiwista tylko GitHub. Boty YACS: brak łączników.
- **Co repo już daje (bez instalacji):** `admin/playwright.config.ts`, `mobile/.maestro/flows/*` (w tym `visual-proof-ride.yaml`), `scripts/run-mobile-maestro-visual-proof.ps1`, `scripts/install-maestro.ps1`, workflowy `mobsf.yml`, `vision-parity.yml`, `proof-broker.yml`, `t92-exact-sha-regression.yml`, `mobile-native-smoke.yml`, guardy `scripts/check_docs_*.py`. Na hoście są przeglądarki Playwright (Chromium, Firefox w `ms-playwright`), ale w domyślnym Pythonie brak modułu `playwright` (może być w venv repo; nie sprawdzano).

Luki względem pracy 4VELO:

| Obszar | Stan | Czego brakuje botom |
|---|---|---|
| Expo/React Native | repo ma `mobile/`, Maestro | wiedzy, jak odpalić proof (Gumball Proof Broker, exact-SHA), bez APK na PR |
| Django/PostGIS, FastAPI | repo ma `backend/`, `telemetry/` | skillu „komendy i granice” (pnpm/uv/pytest wg manifestów), bez zgadywania |
| Playwright / regresja wizualna | `admin`, prototypy R1 (`tests/check.py`), `vision-parity.yml` | skillu QA z listą szerokości i formatem dowodów; modułu Playwright dla Pythona w środowisku Testera |
| Dostępność | brak narzędzia | automatyczny check (axe) uruchamiany z Playwright |
| Bezpieczeństwo | MobSF w CI; reszta odłożona przez Adama | checklisty (OAuth, GPS, izolacja organizacji), skanera sekretów w trybie lokalnym |
| Dokumentacja | 4 guardy + i18n PL/EN | skillu Archiwisty z komendami guardów i zasadą SSOT |

## 4. Izolacja od YACS

Dobrze: osobne katalogi botów i grupy (`group-4velo`, `group-yacs`), osobna pamięć per bot, `skillProjects` wskazuje inne projekty (4VELO: repo stunning-pancake; YACS: inny), YACS nie ma łączników Slack/GitHub, własne skille YACS leżą w ich `skills/`.
Ryzyka (żadne nie jest naruszeniem, to miejsca potencjalnego przecieku):
1. **Narzędzia hosta Codexa** (houdini, ue-epic) są „więcej z Twojego Codexa” dla Milorda i Doradcy; po włączeniu „Your MCP servers” trafiłyby do kontekstu 4VELO. Zostawić wyłączone.
2. **Kolizja nazw** Milord / YACS-Milord oraz osierocony katalog `milord-2` (to katalog bota Milord, a `milord` należy do Claudiusza): adresować po ID sesji/bota, nie po nazwie.
3. **Wspólne skille globalne i wtyczki** (`skill-usage`, motywy) są per-host, więc widzą oba projekty; pamięci nie współdzielą.
4. Stan YACS jest poza repo (osobne katalogi). Nie znaleziono żadnej wzajemnej referencji w SOUL/MEMORY botów 4VELO.

## 5. Kontekst i limity

- Pliki botów są małe (SOUL 0,5–1,4 KB, MEMORY do 1,4 KB), więc to nie jest problem.
- Realne koszty: (a) 166 opisów skilli w sesjach (szum, szczególnie dla Codexa); (b) instrukcje i narzędzia łączników claude.ai (Claude Docs, Google Drive) w każdej sesji Claude; (c) Slack u botów, które nie publikują (Cerber, Tester, Milord); (d) powtarzanie odkrywania repo przez boty z pustą pamięcią; (e) zdublowane analizy przy nakładających się rolach (największa pozycja według własnych notatek Adama o DS-02: audyty kosztowały więcej niż wykonanie).
- Czego nie mierzono: zużycia tokenów na bota (NOT RUN). Pierwsze liczby wymagają jednego testu z sekcji 8.

## 6. (a) Zmiany bez instalacji (do zgody Adama, bo dotyczą SOUL/pamięci botów)

1. **Poprawić SOUL Claudiusza:** „Jesteś Claudiuszem, koordynatorem 4VELO”; delegujesz, scalasz wyniki w jeden raport, sam nie audytujesz. Usunąć z jego SOUL listę zadań innych botów.
2. **Macierz ról (jeden właściciel na obszar)**, zapisana jedną linijką w SOUL każdego bota:
   - Claudiusz: plan, delegowanie, raport zbiorczy;
   - Milord: niezależna weryfikacja tylko na zlecenie przy zmianach wysokiego ryzyka (architektura, CI, auth, GPS/zapis jazdy), nie jako domyślna druga runda;
   - Cerber: bezpieczeństwo i prywatność (OAuth, GPS, izolacja organizacji); Milord tego nie dubluje;
   - Tester: testy, regresja, wizualne, dostępność, dowody;
   - Archiwista: dokumentacja, MASTER STATE, SHA, guardy docs;
   - Doradca: priorytety, koszt, limity, rekomendacje decyzji; bez audytu technicznego.
3. **Doprecyzować regułę „Never”:** boty nie edytują repo ani GitHuba same; zmiany robi worker na zlecenie Claudiusza zgodnie z AGENTS.md (Issue → gałąź → Draft PR). Archiwista i Tester mogą proponować diff w raporcie.
4. **Jedna linia pamięci** (repo, `design/423-first-run`, AGENTS.md, `docs/README.md`, zasady tempa jako odnośnik do `4velo-tempo`) dla Cerbera, Testera, Archiwisty. Decyzje trzymać w MASTER STATE, w pamięci tylko wskaźnik.
5. **Wyczyścić wygasłe zastępstwo Doradcy** (po 18.12 14:00) i zdublowane wpisy.
6. **Własne skille w `skills/` botów** (krótkie, odsyłają do repo, zero zależności):
   - `4velo-evidence-report` (wszyscy): format raportu wg AGENTS.md (SHA, komenda, kod wyjścia, PASS/FAIL/BLOCKED/NOT RUN);
   - `4velo-qa-matrix` (Tester): R1 `tests/check.py`, 320/390 i pozostałe szerokości, Playwright admin, Maestro `visual-proof-ride`, kiedy odpalić Proof Broker (exact-SHA, nie APK na PR);
   - `4velo-security-checklist` (Cerber): OAuth/sesje, trasy GPS, izolacja organizacji, mobsf.yml; Gitleaks/Trivy/CodeQL oznaczone „odłożone decyzją Adama”;
   - `4velo-docs-guards` (Archiwista): cztery guardy, i18n PL/EN, SSOT, MASTER STATE + `.sha256`;
   - `4velo-delegation` (Claudiusz): szablon wąskiego zlecenia, jedna runda weryfikacji na etap, Issue/Project/Milestone.
   Backend (Django/PostGIS/FastAPI) i Expo opisać w `4velo-qa-matrix` jako „komendy z manifestów”, bez nowych skilli, dopóki nie pojawi się powtarzalny problem.
7. **Adresowanie po ID** (nie po nazwie) w zleceniach `orchestration`, żeby uniknąć pomyłki Milord / YACS-Milord.

## 7. (b) Jedna paczka instalacji i uprawnień do zgody Adama

Nic z poniższego nie zostało wykonane. Kolejność wg wartości; pozycje 4–6 są redukcją kosztu, nie rozszerzeniem.

| # | Pozycja | Powód | Ryzyko | Cofnięcie |
|---|---|---|---|---|
| 1 | Moduł `playwright` (Python) w środowisku Testera, z użyciem już zainstalowanych przeglądarek (bez nowego pobierania), w venv poza repo | Tester nie uruchomi `r1/tests/check.py` bez niego; przeglądarki już są | niskie; zależność tylko lokalna, bez zmian w lockfile repo | usunąć venv |
| 2 | `axe-core` uruchamiany przez Playwright z katalogu poza repo | brak automatycznej kontroli dostępności (wymóg „nie ograniczać dostępności”) | niskie; pobiera pakiet npm | usunąć katalog narzędzia |
| 3 | Lokalny `gitleaks` (pojedyncza binarka) tylko dla Cerbera, uruchamiany ręcznie | najtańsza kontrola sekretów; uzupełnia `mobsf.yml`; Trivy i CodeQL zostają odłożone wg decyzji Adama | niskie; wymaga zgody, bo Adam odłożył ten zakres | usunąć binarkę |
| 4 | Odpiąć Slack od Cerbera, Testera i Milorda (zostaje Claudiusz i Doradca) | zbędny łącznik w kontekście; mniejsza powierzchnia danych | utrata możliwości pisania na Slacku przez te boty | ponownie połączyć w ustawieniach bota |
| 5 | Wyłączyć łączniki claude.ai Claude Docs i Google Drive dla sesji 4VELO | zbędne instrukcje i narzędzia w każdej sesji Claude | brak dostępu do Docs/Drive, jeśli ktoś ich używa | włączyć w ustawieniach claude.ai |
| 6 | Pozostawić „Your MCP servers” wyłączone u wszystkich botów 4VELO (stan obecny) | houdini i ue-epic to narzędzia YACS | brak | n/d |

Nie proponuję: nowych skilli z zewnątrz, Trivy/CodeQL/ZAP, dodatkowych botów, MCP dla Django/FastAPI/Expo, rozszerzania uprawnień zapisu botów, zmian w workflowach. Jeżeli Adam zechce zewnętrzne skille Expo/React Native, najpierw przepuścić je przez skill `review-agent` (sprawdzenie bezpieczeństwa skilli przed instalacją).

## 8. Krótki test współpracy zespołu (maks. 30 min, tylko odczyt)

**Scenariusz:** „sprawdź gotowość stanu `2dc5625e` (DS-05 CLOSED) do odbioru”, bez zmian w repo i bez push.
1. Claudiusz (T+0, 3 min) wysyła trzy równoległe, wąskie zlecenia po ID: 
   - Tester: uruchom `docs/design/prototypes/e5-10/r1/tests/check.py` (320 i 390 px) i, jeśli możliwe, kontrolę axe; wynik z kodem wyjścia;
   - Cerber: `rg` po prototypach R1 w poszukiwaniu sekretów, zewnętrznych żądań sieciowych i danych tras GPS; werdykt bez zmian w repo;
   - Archiwista: cztery guardy `scripts/check_docs_*.py` oraz zgodność sumy SHA-256 MASTER STATE DS-05.
2. Milord uczestniczy tylko, jeśli raporty są sprzeczne (jedna runda).
3. Claudiusz scala w jeden raport (do 20 linii); Doradca ocenia go w ≤10 liniach (koszt/zasadność).
**Kryteria sukcesu:**
- całość ≤ 30 min od zlecenia do raportu Doradcy; po 30 min stop i raport częściowy;
- każdy raport ma SHA, komendę, kod wyjścia i PASS/FAIL/BLOCKED/NOT RUN; brak zgadywania;
- zero zmian w repo, SOUL, pamięci i ustawieniach (`git status` czysty, `orca bot list` bez zmian);
- brak dublowania: żadne dwa boty nie wykonały tej samej kontroli; Claudiusz nic sam nie audytował;
- żaden bot YACS nie dostał wiadomości ani nie został użyty;
- Tester faktycznie uruchomił Chromium; jeśli BLOCKED, wynik wskazuje brak (pozycja 1 paczki);
- zapisane: czas i orientacyjne zużycie limitu na bota, jako pierwszy punkt pomiarowy dla Doradcy.

## 9. Pięć najważniejszych rekomendacji

1. Poprawić SOUL Claudiusza (jest „Milordem”) i usunąć z niego zadania audytorskie.
2. Wprowadzić macierz ról „jeden właściciel na obszar”; Milord tylko na zlecenie przy wysokim ryzyku.
3. Dać botom własne krótkie skille w `skills/` odsyłające do istniejących narzędzi repo (Playwright, Maestro, Proof Broker, guardy docs), zamiast instalować nowe.
4. Zatwierdzić minimalną paczkę: Playwright dla Pythona w venv Testera, axe poza repo, opcjonalnie lokalny gitleaks dla Cerbera.
5. Zredukować szum i izolować YACS: odpiąć zbędny Slack i łączniki claude.ai, zostawić hostowe MCP wyłączone, adresować boty po ID (kolizja Milord / YACS-Milord).
