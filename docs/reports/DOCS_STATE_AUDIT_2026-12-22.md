# Audyt stanu dokumentacji 4VELO (2026-12-22)

| | |
|--|--|
| **Status** | Snapshot |
| **Document class** | SNAPSHOT / EVIDENCE |
| **Owner role** | Documentation maintainer |
| **Data** | 2026-12-22 |
| **Baza** | `main` = `143341f2414611476d6cd265a3dca91211d0a661` |

To zapis jednej chwili, nie bieżąca instrukcja. Porównano README, `docs/README.md`, wybrane bieżące SSOT, ADR, manifesty (`package.json`, `mobile/package.json`, `version.json`, `DOCUMENTATION_FRESHNESS.json`, `PILOT_RELEASE_EVIDENCE.json`) z kodem i z GitHubem (Issues, PR, Milestones, Project, Releases).

**Zakres ma granice.** To nie jest przegląd wszystkich plików `docs/`. Kodu, testów i usług nie uruchamiano. Stan produkcji (Railway, serwer domowy) nie był sprawdzany.

## 1. Pilne: termin przeglądu SSOT

`scripts/check_docs_freshness.py` zacznie zwracać błąd bez żadnej zmiany w repo:

| Ostatni dzień PASS | Dokumenty | Last reviewed |
|---|---|---|
| **2026-12-27** | `pl/` i `en/GETTING_STARTED.md`, `pl/` i `en/operations/PRE_RELEASE_VERIFICATION.md`, `security/README.md`, `ci/README.md` | 2026-09-28 |
| **2026-12-29** | `docs/README.md`, `ARCHITECTURE.md`, `diagrams/architecture_c4.md`, `DATA_RESILIENCE.md`, `design/MOBILE_VISUAL_COMPOSITION_ARCHITECTURE_V1.md` | 2026-09-30 |

Od 2026-12-28 każdy przebieg CI, który uruchamia kontrole dokumentacji, będzie czerwony. Dat nie podbito: wymaga to prawdziwego przeglądu treści każdego dokumentu, a tego audyt nie zrobił.

## 2. Poprawione w tym samym PR

| Plik | Było | Jest |
|---|---|---|
| `SECURITY.md` | `package-lock.json` (repo używa pnpm) | `pnpm-lock.yaml` |
| `SECURITY.md` | tylko e-mail „do ustawienia” | dodany kanał prywatnego zgłoszenia GitHub (funkcja jest włączona w repo, sprawdzone przez API) |
| `docs/pl/` i `docs/en/TROUBLESHOOTING.md` | ścieżka `modules/analytics/SimulatorPage.tsx` | `modules/simulator/SimulatorPage.tsx` |
| `docs/quality/README.md` i PL | workflow `docs.yml`, którego nie ma | usunięty |
| `docs/pl/` i `docs/en/operations/README.md` | brak `DRIVING_APK.md` (był tylko w `OPERATIONS_INDEX.md`) | dodany |
| `docs/adr/README.md` | 006 i 014 bez informacji o zastąpieniu | warstwa wizualna → Product UX v2 |
| `docs/adr/006`, `014` | baner wskazywał Frozen UI v1.2, sam już zastąpiony | wskazuje Product UX v2 (znacznik maszynowy bez zmian) |

## 3. Do decyzji lub osobnej pracy

### Brakujące dowody i dokumenty

1. **„MASTER STATE” nie istnieje** w repo ani w wynikach wyszukiwania Issues. Nie dało się go porównać. Jeśli jest poza repo, repo do niego nie odsyła.
2. **Brak dokumentu roadmapy MVP.** Issues (#157, #719) odwołują się do „roadmapy, Etap 1”, a w repo nie ma takiego pliku. Jedyne roadmapy w `docs/` dotyczą panelu admina (czerwiec 2026).
3. **Brak jednego rejestru decyzji.** Decyzje produktowe z grudnia żyją w komentarzach Issues i w README plansz. `docs/adr/` kończy się na 016 i nie obejmuje m.in. jazdy z numerem nadanym na telefonie (#788, #796), OTA na własnym serwerze (#560) ani dostawcy mapy (#725).
4. **Brak kontaktu bezpieczeństwa e-mail** w `SECURITY.md`; obiecane potwierdzenie w 5 dni roboczych nie ma wskazanego właściciela.
5. **Dowody pilotażu** (`PILOT_RELEASE_EVIDENCE.json`, `updated_at` 2026-09-28): T68 i T84 `BLOCKED`, T76, T85, T86 `PARTIAL`. Odsyłają do #300 i #344; #157 odnotowuje, że linki trzeba uporządkować.
6. **GitHub Releases:** ostatnie opublikowane wydanie to `0.2.0-alpha` (kwiecień), a `version.json` i `CHANGELOG.md` są na `0.3.18-dev`. Nie ustalono, czy to zamierzone.

### Przeterminowane treści

7. `docs/pl/` i `docs/en/product/FAQ.md`: „START SESSION”, zakładka „Rewards” z kodem QR i strefy prywatności opisują stary interfejs. Potrzebny nowy tekst dla użytkownika, nie drobna korekta.
8. `docs/overhaul_plan/USER_PANEL_VISION.md` (i indeks „Code complete”) opisuje ekrany zastąpione przez ALPINE IVORY. Kandydat do oznaczenia jako historyczny.
9. `docs/admin/ADMIN_ROADMAP.md` nazywa się SSOT i pokazuje „S0 (now)” z pozycją z 2026-06-11. Bieżące Milestones dotyczą głównie mobile.
10. `docs/todo/`: SL-RF-001 „Faza 1 w toku” i SL-DEMO-001 z 2026-06-09; status niepotwierdzony.
11. `docs/reports/README.md` ma w tytule „archiwum”, podwójny nagłówek metadanych i niepełną listę raportów.
12. `docs/reports/REPOSITORY_MAP.md` (2026-09-09) jest linkowany z README jako mapa bieżąca; to datowana inwentaryzacja.

### Sprzeczności na GitHubie (Issues nie edytowano)

13. #613 i #614: treść mówi „po MVP … świadomie bez milestone” (#614), a oba są w `v0.5.0`.
14. #727: treść mówi „Milestone: świadomie brak”, a Issue jest w `v0.5.0`.
15. #509 podaje `minSdk 24` (Android 7); kod ma `minSdkVersion: 29` (`mobile/app.config.js`).
16. Bez Milestone, choć dotyczą zachowania aplikacji lub serwera: #791, #799, #804, #805, #806. `AGENTS.md` wymaga Milestone dla pracy należącej do wydania. #804 (dystans `nan`/`inf`/ujemny) i #806 (pusta jazda z drugiego telefonu) dotyczą poprawności danych.
17. Milestone `v0.3.3` jest nadal otwarty, bez otwartych pozycji.
18. Długo otwarte Draft PR: #417, #420 (od 30.09/01.10) i Dependabot #410. #420 to poprawka bezpieczeństwa powiązana z #395 (`v0.5.0`).

Project `4VELO — Product & Takeover`: wszystkie otwarte Issues są w nim obecne, żadne otwarte nie ma `Done`, żadne zamknięte z Projectu nie ma innego statusu.

## 4. Kontrole

Lokalnie, przed zmianami, na bazie: cztery guardy `scripts/check_docs_*.py` — PASS (kod 0). Wynik po zmianach jest w opisie PR. Testów, budowy i przeglądarki nie uruchamiano.
