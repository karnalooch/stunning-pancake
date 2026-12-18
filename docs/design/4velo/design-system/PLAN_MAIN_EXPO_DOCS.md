# Plan naprawy na `main`: zgodność zależności Expo i guard świeżości dokumentów · PRZYGOTOWANE, NIEROZPOCZĘTE

> Status: **PRZYGOTOWANE, NIEROZPOCZĘTE. Plan, bez wykonywania.** Nic nie zmieniono w `mobile/`, `docs/pl|en/operations/` ani w CI. Wykonanie wymaga osobnego zlecenia Adama i osobnego Issue.
> Data: 2026-12-18 · Podstawa: odczyt `origin/main` (`8adaa9be`), `.github/workflows/ci.yml`, `scripts/check_docs_freshness.py`. Poza zakresem prac DS (#423): to dwie niezależne awarie na `main`, zgłoszone tu jako plan.

## 1. Stan faktyczny (zweryfikowany)

Uwaga o ścieżce: manifest to **`mobile/package.json`** (nie `apps/mobile/`; ta ścieżka nie istnieje).

| Pakiet | `mobile/package.json` na `origin/main` | Zgłoszona przez CI wersja oczekiwana |
|---|---|---|
| `expo` | `~55.0.31` | `~55.0.32` |
| `expo-dev-client` | `~55.0.40` | nowsza patch (docelową wersję poda `expo install --check`) |
| `expo-location` | `~55.1.14` | nowsza patch (j.w.) |
| `expo-sharing` | `~55.0.24` | nowsza patch (j.w.) |

Dokładne wersje docelowe dla trzech ostatnich nie były dostępne w zleceniu; **wykonawca odczytuje je z wyniku `pnpm exec expo install --check` (katalog `mobile`)**, nie zgaduje. Krok w CI: `ci.yml`, „Expo dependency compatibility” (`working-directory: mobile`, `pnpm exec expo install --check`); krok ma `continue-on-error: true`, a jego wynik (zgłoszona awaria CI Android) trzeba odczytać z logu konkretnego przebiegu przed naprawą; nie zakładać, że krok sam blokuje merge. Skrypt `deps:check` w `mobile/package.json` wywołuje to samo.

**Guard świeżości (`python scripts/check_docs_freshness.py`) — FAIL, odtworzone lokalnie 2026-12-18:** `docs/pl/operations/README.md` i `docs/en/operations/README.md`: „reviewed 197 days ago; SLA is 180 days”. Oba mają `Last reviewed: 2026-06-04` (EN także `translation_reviewed: 2026-06-04`). Pozostałe dokumenty przechodzą.

## 2. Zadanie A · zgodność Expo (osobne Issue, osobny PR)

**Kroki**
1. Issue + Project + Milestone zgodnie z AGENTS.md; gałąź z aktualnego `main` (po `git fetch`).
2. W `mobile/`: `pnpm exec expo install --check`, zapisać pełne wyjście (kod wyjścia, lista pakietów).
3. Dostosować wyłącznie wskazane pakiety: `pnpm exec expo install expo@~55.0.32 expo-dev-client expo-location expo-sharing` (pnpm, `packageManager` z repo; nie npm/yarn; bez aktualizacji innych zależności). Lockfile `pnpm-lock.yaml` odtworzony przez pnpm, nie ręcznie.
4. Sprawdzić `expo-doctor` (`pnpm exec expo-doctor`), `pnpm exec expo install --check` = 0, `tsc`/lint/jest mobile jak w CI, `scripts/test_mobile_mmkv_v4_contract.py` i `validate_mobile_runtime_boundary.py`.
5. Przejrzeć changelogi `expo` 55.0.31→55.0.32 oraz `expo-location` (GPS), `expo-sharing`, `expo-dev-client` pod kątem zmian zachowania.
6. PR bez `Auto-merge: eligible`: zmiana dotyczy dependency manifests/lockfile, więc **zawsze manual** (AGENTS.md).

**Ryzyka**
| Ryzyko | Mitygacja |
|---|---|
| `expo-location` odpowiada za GPS RIDE (niezawodność, zapis jazdy) | to patch w obrębie SDK 55, ale **brak pomiaru na urządzeniu**: bez testu GPS na fizycznym telefonie nie deklarować braku regresji; test jazdy (tło, wznowienie, zapis) jako warunek wydania, nie merge |
| Zmiana natywnych zależności zmienia artefakt Android/iOS | **EAS / Android prebuild tylko jako jawny exact-SHA proof** przez Gumball Proof Broker (nie przy rutynowym PR/push); bez pustych commitów; zwiększa wymagany proof, nie ma go uruchamiać automatycznie |
| Dryf `expo install --check` (nowe patche w trakcie) | odczytać wynik w dniu wykonania; zakres tylko wskazane pakiety |
| Zmiany lockfile ciągną tranzytywne pakiety | przejrzeć diff lockfile, sprawdzić audyt zależności CI |
| Zgoda: zmiana manifestów i lockfile poza auto-merge | jawne polecenie merge od Adama |

**Kryteria ukończenia:** `pnpm exec expo install --check` kończy się 0; `expo-doctor` bez nowych błędów; CI Android (clean prebuild + debug compile) zielony na dokładnym SHA, jeśli wymagany dla zmiany natywnej; kontrole mobile jak w `ci.yml` zielone; lista zmian ogranicza się do 4 wpisów w `mobile/package.json` + lockfile; w raporcie osobno: test GPS na urządzeniu **NOT RUN** do czasu sesji z telefonem.

**Właściciel:** wykonawca mobile (Kilo, jedna transza), nadzór Adama nad merge; GPS na urządzeniu: Adam.

## 3. Zadanie B · guard świeżości operacji (osobne Issue lub ta sama transza docs)

**Zasada:** aktualizacja `Last reviewed` jest uczciwa tylko po faktycznym przeglądzie treści. **Nie podbijać daty bez przeglądu** i nie zmieniać SLA ani guarda.

**Kroki**
1. Przeczytać `docs/pl/operations/README.md` i `docs/en/operations/README.md` oraz dokumenty, na które wskazują (runbooki produkcyjne) i porównać z bieżącym stanem (CI/CD, deploy, Kubernetes/Docker, komendy, linki, wersje).
2. Poprawić nieaktualne fragmenty w obu językach (kontrakt i18n pary PL/EN).
3. Ustawić `Last reviewed: <data przeglądu>` w obu plikach oraz `translation_reviewed` w EN; `translation_status: reviewed` tylko po sprawdzeniu zgodności par.
4. Uruchomić komplet guardów: `python scripts/check_docs_links.py`, `check_docs_i18n.py`, `check_docs_structure.py`, `check_docs_freshness.py`; wszystkie PASS.

**Ryzyka:** podbicie daty bez przeglądu (fikcyjna zgodność); rozjazd PL/EN; nieodkryte nieaktualne runbooki (przegląd może wykazać więcej pracy; wtedy wydzielić Issue); inne dokumenty zbliżające się do 180 dni mogą wkrótce paść tak samo (zasugerować przegląd listy z `check_docs_freshness.py`, bez zmian w tym zadaniu).

**Kryteria ukończenia:** 4 guardy docs PASS lokalnie i w CI; diff obejmuje tylko dwa pliki operacji (plus ewentualne odnośne runbooki); w opisie PR: co faktycznie zweryfikowano w przeglądzie. Zmiana wyłącznie docs, może być `Auto-merge: eligible` po spełnieniu warunków automatyzacji.

**Właściciel:** maintainer dokumentacji (rola „Documentation maintainer” z nagłówka) wykonuje przegląd; agent może przygotować diff, ale potwierdzenie przeglądu należy do właściciela roli.

## 4. Kolejność i zależności

A i B są niezależne; B jest szybkie i nie dotyka kodu. Zalecenie: **B pierwsze** (odblokowuje guard na każdym PR, w tym PR-ach DS #423, gdzie `check_docs_freshness.py` dziś pada na tych dwóch plikach jako awaria odziedziczona z `main`), **A równolegle** jako osobny PR. Nie łączyć w jeden PR (inne ryzyka i auto-merge).

## 5. Czego ten plan nie robi

Nie aktualizuje zależności, nie dotyka CI, nie uruchamia EAS ani prebuild, nie zmienia dat dokumentów, nie otwiera Issue ani PR. Ocena SSOT dokumentacji: dla A sprawdzić `docs/` mobile/dev (wersje SDK, instrukcje) po wykonaniu; dla B sam przegląd jest zadaniem.
