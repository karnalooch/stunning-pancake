# Indeks operacji — macierz runbooków


| | |
|--|--|
| **Status** | ✅ Active |
| **Owner role** | Documentation maintainer |
| **Last reviewed** | 2026-09-28 |
| **Audience** | See canonical document |
| **lang** | pl |
| **translation** | [English](../../en/operations/OPERATIONS_INDEX.md) |
| **translation_status** | reviewed |
| **translation_reviewed** | 2026-09-28 |
| **canonical_path** | docs/pl/operations/OPERATIONS_INDEX.md |

---

**Status:** ✅ Active  
**Ostatnia aktualizacja:** 2026-09-28  
**Cel:** Jedna tabela: który dokument, kto go utrzymuje, jak często weryfikować.  
**Standard:** [DOCUMENTATION_STANDARDS.md](../../DOCUMENTATION_STANDARDS.md)

---

## Macierz dokumentów

| Dokument | Cel (skrót) | Rola właściciela | Kadencja aktualizacji |
|----------|-------------|------------------|------------------------|
| [RAILWAY_PRODUCTION_CHECKLIST.md](./RAILWAY_PRODUCTION_CHECKLIST.md) | Gate prod Railway: repo, env, logi Celery | Platform Operator | Po każdej zmianie workerów / przed load testem |
| [RAILWAY_PROD_SIM_CAPACITY.md](./RAILWAY_PROD_SIM_CAPACITY.md) | Peak/off-peak prod sim infra + separacja sim-lab | Platform Operator | Po load teście / codziennie off-peak |
| [RAILWAY_CELERY_MEMORY.md](./RAILWAY_CELERY_MEMORY.md) | SSOT: OOM, `solo`, routing queue, `SCALE_*` | Platform Operator | Po incydencie SIGKILL lub zmianie caps |
| [../RAILWAY_CELERY_SIMULATION.md](../../RAILWAY_CELERY_SIMULATION.md) | Serwis `celery-worker-simulation` | Platform Operator | Przy nowym `railway.json` simulation |
| [RAILWAY_KUBERNETES.md](./RAILWAY_KUBERNETES.md) | Decyzja Railway vs K8s, mapowanie | Tech Lead / DevOps | Kwartalnie lub przed migracją |
| [KUBERNETES.md](./KUBERNETES.md) | `kubectl`, manifesty, HPA | DevOps | Przy zmianie `infrastructure/k8s/` |
| [HOME_LAB.md](./HOME_LAB.md) | Izolowana ścieżka operatora pilota: config, health, migracje, zaszyfrowany backup/restore evidence | Platform Operator | Przed sign-off pilota i po zmianach config/runtime pilota |
| [DRIVING_APK.md](./DRIVING_APK.md) | Ręczny release APK do jazdy testowej (adresy przy uruchomieniu, testowy klucz podpisu) | Platform Operator | Po zmianie workflow lub konfiguracji release mobile |
| [SIMULATOR.md](./SIMULATOR.md) | Batch → live, wizard, FSM | Platform Operator + Admin Owner | Po zmianie API symulatora |
| [LIVE_MAP.md](./LIVE_MAP.md) · [EN](../../en/operations/LIVE_MAP.md) | Live Map: SSE, LOD, ingest ADR 011 | Admin Owner + Platform Operator | Po zmianie `telemetry/live` lub admin Live Map |
| [BROUTER.md](./BROUTER.md) | BRouter, island, `pass=0` | Platform Operator | Po zmianie presetów / volume |
| [OSRM.md](./OSRM.md) | OSRM sim routing, volume, `SCALE_SIM_ROUTING_BACKEND` | Platform Operator | Po deploy serwisu `osrm` |
| [MOBILE.md](./MOBILE.md) | Build EAS, env, GPS recovery | Mobile Lead | Przed release app store |
| [MOBILE_FULL_VISION_VERIFICATION.md](./MOBILE_FULL_VISION_VERIFICATION.md) | Brama testów i warunki gotowości full vision mobile | Mobile Lead + QA Lead | Każdy release mobile / duży merge |
| [MOBILE_STARTUP_HARDENING_PLAYBOOK.md](./MOBILE_STARTUP_HARDENING_PLAYBOOK.md) | Prewencyjny hardening startu przebudowy mobile | Mobile Lead + Release Manager | Na starcie projektu i po incydencie P0/P1 |
| [MOBILE_FIX_FORWARD_PLAYBOOK.md](./MOBILE_FIX_FORWARD_PLAYBOOK.md) | Procedura triage/hotfix/rollback dla regresji mobile | Mobile Lead / On-call | Każdy incydent mobile |
| [MOBILE_CROSS_FUNCTIONAL_REVIEW_PLAYBOOK.md](./MOBILE_CROSS_FUNCTIONAL_REVIEW_PLAYBOOK.md) | Przegląd mobile rola-po-roli i obowiązkowe aktualizacje docs | Product Manager + Mobile Lead | Co sprint i przed release candidate |
| [MOBILE_SPRINT1_REVIEW_PACKET.md](./MOBILE_SPRINT1_REVIEW_PACKET.md) | Gotowy pakiet checklist, template'ów i sign-off na Sprint 1 | Product Manager + Mobile Lead | Start sprintu + midpoint + sprint review |
| [MOBILE_SPRINT1_BOARD_SEED.md](./MOBILE_SPRINT1_BOARD_SEED.md) | Seed boardu Sprint 1: gotowa lista ticketów z AC i priorytetami | Product Manager + Mobile Lead | Planowanie sprintu i grooming |
| [MOBILE_SPRINT1_DAY1_KICKOFF_CHECKLIST.md](./MOBILE_SPRINT1_DAY1_KICKOFF_CHECKLIST.md) | Checklista kickoffu D1: agenda, przydział `P0`, gate dnia | Product Manager + Mobile Lead | Start D1 (09:00) i zamknięcie D1 (17:00) |
| [MOBILE_SPRINT1_DAY1_KICKOFF_NOTES_TEMPLATE.md](./MOBILE_SPRINT1_DAY1_KICKOFF_NOTES_TEMPLATE.md) | Template notatki kickoff D1 z decyzjami, ETA i blockerami | Product Manager + Mobile Lead | Uzupełniany po kickoffie i checkpointach D1 |
| [MOBILE_SPRINT1_DAY1_DAY3_EXECUTION_PLAN.md](./MOBILE_SPRINT1_DAY1_DAY3_EXECUTION_PLAN.md) | Operacyjny plan wykonania D1-D3 dla Sprint 1 | Product Manager + Mobile Lead | Pierwsze 3 dni sprintu i dzienny review |
| [MOBILE_BACKGROUND_TRACKING_MIGRATION.md](./MOBILE_BACKGROUND_TRACKING_MIGRATION.md) | Migracja trackingu tła Android/iOS, KPI, eskalacja | Mobile Lead | Przy zmianie providera GPS / przed releasem |
| [PRE_RELEASE_VERIFICATION.md](./PRE_RELEASE_VERIFICATION.md) | Jednolite gate CI + checklist | Release Manager | Każdy release tag |
| [../DISK_GUARD.md](../../DISK_GUARD.md) | Postgres disk budget | Platform Operator | Przed testem 300k |
| [../SCALE_TEST_300K.md](../../SCALE_TEST_300K.md) | Test 300k | Platform Operator | Planowany test (rzadko) |
| [PERFORMANCE_TESTING.md](./PERFORMANCE_TESTING.md) | Enterprise load: tiers, k6/Locust, raporty JSON, CI | Platform Operator | Przed testem skali / po zmianie ingest |
| [TELEMETRY_LOAD_TEST.md](./TELEMETRY_LOAD_TEST.md) | Telemetry ingest 50k scaffold | Platform Operator | Przed burst 50k |
| [../EVENT_BURST_50K.md](../../EVENT_BURST_50K.md) | Dzień eventu | Platform Operator | Przed eventem |
| [../TROUBLESHOOTING.md](../../TROUBLESHOOTING.md) | Objawy cross-cutting | On-call | Po nowym incydencie |
| [../SIMULATOR_ARCHITECTURE.md](../../SIMULATOR_ARCHITECTURE.md) | Spec implementacji | Backend Lead | Rzadko (spec) |

---

## Narzędzia (repo)

| Artefakt | Cel | Rola | Kadencja |
|----------|-----|------|----------|
| [infrastructure/sim-lab/README.md](../../../infrastructure/sim-lab/README.md) | Izolowany sim-lab: Docker / Railway load test | Platform Operator | Przed ramp 300k (nie prod) |
| [`scripts/load/run-suite.ps1`](../../../scripts/load/run-suite.ps1) | Suite smoke/baseline/stress-50k (lokalny Docker) | Platform Operator | Po zmianie ingest / live-map |
| [`scripts/railway-verify-production.ps1`](../../../scripts/railway-verify-production.ps1) | Weryfikacja routing + simulation (CLI + opcjonalnie GraphQL build config) | Platform Operator | Po deploy workerów Celery |
| [`python scripts/home_lab.py operator-gate`](../../../scripts/home_lab.py) | T87: brama powiązana z commitem — config/health/migracje/zaszyfrowany backup/izolowany restore | Platform Operator | Przed sign-off pilota i po zmianie dokładnego checkoutu/config pilota |
| [`scripts/railway-set-prod-sim-capacity.ps1`](../../../scripts/railway-set-prod-sim-capacity.ps1) | Prod peak/off-peak: routing, osrm, brouter-2 | Platform Operator | Po symulacji / przed oszczędzaniem RAM |
| [`scripts/railway-audit-prod-simlab.ps1`](../../../scripts/railway-audit-prod-simlab.ps1) | Audyt prod vs sim-lab repliki i proxy | Platform Operator | Przed/po zmianie profilu |
| [`.env.railway.local.example`](../../../.env.railway.local.example) | Szablon lokalny (bez sekretów w Git) | Deweloper | Przy onboardingu Railway CLI |

**Wymagane env (nazwy tylko):** `RAILWAY_API_TOKEN` (Windows User env); **nie** używać legacy `RAILWAY_TOKEN`.

---

## Szybka ścieżka incydentu (live sim)

| Krok | Rola | Akcja |
|------|------|--------|
| 1 | Platform Operator | `.\scripts\railway-verify-production.ps1` |
| 2 | Platform Operator | Logi: [RAILWAY_PRODUCTION_CHECKLIST.md](./RAILWAY_PRODUCTION_CHECKLIST.md) § Po deploy |
| 3 | Platform Operator | OOM / stuck: [RAILWAY_CELERY_MEMORY.md](./RAILWAY_CELERY_MEMORY.md) |
| 4 | Admin Owner | Reset locks / niski `active_ratio` — [SIMULATOR.md](./SIMULATOR.md) |
| 5 | Release Manager | Jeśli regresja UI: [../admin/P0_SMOKE_CHECKLIST.md](../../admin/P0_SMOKE_CHECKLIST.md) |

---

## Powiązane (admin / compliance)

| Indeks | Kiedy |
|--------|--------|
| [../admin/ADMIN_INDEX.md](../../admin/ADMIN_INDEX.md) | Macierz dokumentów admin |
| [../compliance/COMPLIANCE_INDEX.md](../../compliance/COMPLIANCE_INDEX.md) | Gate legal / RCP |
| [../admin/P1_ROADMAP.md](../../admin/P1_ROADMAP.md) | Priorytety panelu + Paczka 1b |
| [../admin/P0_SMOKE_CHECKLIST.md](../../admin/P0_SMOKE_CHECKLIST.md) | Po deploy admin (**P0 DONE**) |
| [../compliance/RELEASE_LEGAL_COMPLIANCE_PACKAGE.md](../../compliance/RELEASE_LEGAL_COMPLIANCE_PACKAGE.md) | Release publiczny |

---

## Rollback (ogólny)

| Warstwa | Akcja (rola: Platform Operator) |
|---------|----------------------------------|
| Railway deploy | Dashboard → poprzedni deployment serwisu |
| Env caps | Obniż `SCALE_MAX_STARTS_PER_LIVE_TICK` / `SCALE_SIM_BROUTER_*` — SSOT: RAILWAY_CELERY_MEMORY |
| Feature | `SCALE_SIM_ASYNC_ROUTING=0` tylko jako tymczasowy bypass (sync routing w tick) |
| Kod | Revert commit na `main` + redeploy |

Szczegóły per-serwis: [RAILWAY_PRODUCTION_CHECKLIST.md](./RAILWAY_PRODUCTION_CHECKLIST.md).
