# Audyt stanu dokumentacji 4VELO (2026-12-22)

| | |
|--|--|
| **Status** | Snapshot |
| **Document class** | SNAPSHOT / EVIDENCE |
| **Owner role** | Documentation maintainer |
| **Data** | 2026-12-22, zaktualizowany 2026-12-23 |
| **Baza** | `main` = `071e04c7d20e3a132d63f58ac24fb412bebc5f26` (pierwsza wersja: `143341f2`) |

To zapis jednej chwili, nie bieżąca instrukcja. Porównano README, `docs/README.md`, wybrane bieżące SSOT, ADR, manifesty (`package.json`, `mobile/package.json`, `version.json`, `DOCUMENTATION_FRESHNESS.json`, `PILOT_RELEASE_EVIDENCE.json`) z kodem i z GitHubem (Issues, PR, Milestones, Project, Releases).

**Zakres ma granice.** To nie jest przegląd wszystkich plików `docs/`. Kodu, testów i usług nie uruchamiano. Stan produkcji (Railway, serwer domowy) nie był sprawdzany.

## 1. Poprawione w tym samym PR

| Plik | Było | Jest |
|---|---|---|
| `SECURITY.md` | `package-lock.json` (repo używa pnpm) | `pnpm-lock.yaml` |
| `SECURITY.md` | tylko e-mail „do ustawienia” | dodany kanał prywatnego zgłoszenia GitHub (funkcja jest włączona w repo, sprawdzone przez API) |
| `docs/pl/` i `docs/en/TROUBLESHOOTING.md` | ścieżka `modules/analytics/SimulatorPage.tsx` | `modules/simulator/SimulatorPage.tsx` |
| `docs/quality/README.md` i PL | workflow `docs.yml`, którego nie ma | usunięty |
| `docs/pl/` i `docs/en/operations/README.md` | brak `DRIVING_APK.md` (był tylko w `OPERATIONS_INDEX.md`) | dodany |
| `docs/adr/README.md` | 006 i 014 bez informacji o zastąpieniu | warstwa wizualna → Product UX v2 |
| `docs/adr/006`, `014` | baner wskazywał Frozen UI v1.2, sam już zastąpiony | wskazuje Product UX v2 (znacznik maszynowy bez zmian) |

## 2. Do decyzji lub osobnej pracy

### Brakujące dowody i dokumenty

1. **„MASTER STATE” nie istnieje** w repo ani w wynikach wyszukiwania Issues. Nie dało się go porównać. Jeśli jest poza repo, repo do niego nie odsyła.
2. **Brak dokumentu roadmapy MVP.** Issues (#157, #719) odwołują się do „roadmapy, Etap 1”, a w repo nie ma takiego pliku. Jedyne roadmapy w `docs/` dotyczą panelu admina.
3. **Brak jednego rejestru decyzji.** Decyzje produktowe z grudnia żyją w komentarzach Issues i w README plansz. `docs/adr/` kończy się na 016 i nie obejmuje m.in. jazdy z numerem nadanym na telefonie (#788, #796), OTA na własnym serwerze (#560) ani dostawcy mapy (#725).
4. **Brak kontaktu bezpieczeństwa e-mail** w `SECURITY.md`; obiecane potwierdzenie w 5 dni roboczych nie ma wskazanego właściciela.
5. **Dowody pilotażu** (`docs/security/PILOT_RELEASE_EVIDENCE.json`, `updated_at` 2026-09-28): T68 i T84 `BLOCKED`, T76, T85, T86 `PARTIAL`. Odsyłają m.in. do zamkniętych #300 i #344; uporządkowanie linków jest zapisane w #157.
6. **Wydania:** `version.json` to `0.3.19-dev`, a `CHANGELOG.md` ma sekcję `v0.3.19-dev`. 2026-12-23 zbudowano z `ed29a772` szyfrowany APK do jazdy testowej (workflow `Driving APK`, sukces). Instalacji i jazdy próbnej nie potwierdzono, więc 0.3.19 nie jest tu uznana za wydaną. Ostatnie opublikowane GitHub Release to `0.2.0-alpha` (kwiecień); nie ustalono, czy to zamierzone.
7. **`CHANGELOG.md`, sekcja Unreleased** nadal zawiera wpisy, które wymienia też `v0.3.19-dev` (m.in. #817, #828). Nie da się z niej odczytać, co jest jeszcze poza APK ani co czeka na wdrożenie serwera.
8. **Kontrakt Mobile UI Design v1.2** ma paletę, która nie opisuje ALPINE IVORY (odnotowane w #827; authority bez zmian).

### Alerty bezpieczeństwa (stan 2026-12-23, odczyt API)

- Dependabot: **34 otwarte** (4 high, 25 medium, 5 low). `SECURITY.md` wymaga przeglądu high i critical przed wydaniem; zapisu takiego przeglądu dla 0.3.19 nie znaleziono.
- Code scanning: 59 otwartych, nie przeglądano. Secret scanning: 0.
- Szczegóły są w zakładce **Security** repozytorium. Nie przepisano ich tutaj, bo repo jest publiczne.

### Przeterminowane treści

9. `docs/pl/` i `docs/en/product/FAQ.md`: „START SESSION”, zakładka „Rewards” z kodem QR i strefy prywatności opisują stary interfejs. Potrzebny nowy tekst dla użytkownika, nie drobna korekta.
10. `docs/overhaul_plan/USER_PANEL_VISION.md` (i indeks „Code complete”) opisuje ekrany zastąpione przez ALPINE IVORY. Kandydat do oznaczenia jako historyczny.
11. `docs/admin/ADMIN_ROADMAP.md` nazywa się SSOT i pokazuje „S0 (now)” z pozycją z 2026-06-11. Bieżące Milestones dotyczą głównie mobile.
12. `docs/todo/`: SL-RF-001 „Faza 1 w toku” i SL-DEMO-001 z 2026-06-09; status niepotwierdzony.
13. `docs/reports/README.md` ma w tytule „archiwum”, podwójny nagłówek metadanych i niepełną listę raportów.
14. `docs/reports/REPOSITORY_MAP.md` (2026-09-09) jest linkowany z README jako mapa bieżąca; to datowana inwentaryzacja.

### Sprzeczności na GitHubie (Issues nie edytowano)

15. #613 i #614: treść mówi „po MVP … świadomie bez milestone”, a oba są w `v0.5.0`.
16. #727: treść mówi „Milestone: świadomie brak”, a Issue jest w `v0.5.0`.
17. #509 w treści podaje `minSdk 24` (Android 7); kod i późniejszy komentarz mówią o Androidzie 10 (`minSdkVersion: 29`).
18. Bez Milestone, choć dotyczą zachowania aplikacji: #791, #799, #805. `AGENTS.md` wymaga Milestone dla pracy należącej do wydania.
19. Milestone `v0.3.3` jest nadal otwarty, bez otwartych pozycji.
20. Długo otwarte PR: Draft #417 i #420 (od 30.09 i 01.10) oraz Dependabot #410. #420 to poprawka bezpieczeństwa powiązana z #395 (`v0.5.0`).

Project `4VELO — Product & Takeover`: wszystkie otwarte Issues są w nim obecne, żadne otwarte nie ma `Done`, żadne zamknięte z Projectu nie ma innego statusu.

## 3. Kontrole

Wyniki guardów `scripts/check_docs_*.py` są w opisie PR. Termin przeglądu SSOT, pilny w pierwszej wersji audytu, zamknęło #827. Testów, budowy i przeglądarki nie uruchamiano.
