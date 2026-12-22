# Operations runbooks (English)

| | |
|--|--|
| **Status** | ✅ Active |
| **Owner role** | Documentation maintainer |
| **Last reviewed** | 2026-12-18 |
| **Audience** | See canonical document |
| **lang** | en |
| **translation** | [Polski](../../pl/operations/README.md) |
| **translation_status** | reviewed |
| **translation_reviewed** | 2026-12-18 |
| **canonical_path** | docs/en/operations/README.md |

---

**Status:** ✅ Active
**Last update:** 2026-12-18
**Purpose:** Short guides for Railway, simulator, load testing, pilot, and mobile.
**Matrix (doc · role · cadence):** [OPERATIONS_INDEX.md](./OPERATIONS_INDEX.md)
**Section standard:** [DOCUMENTATION_STANDARDS.md](../DOCUMENTATION_STANDARDS.md)

Polish canonical runbooks: [../../pl/operations/](../../pl/operations/). Legacy URLs under `docs/operations/` are phase-2 redirect stubs.

---

## Railway (production priority)

| Runbook | Description |
|---------|-------------|
| [RAILWAY_PRODUCTION_CHECKLIST.md](./RAILWAY_PRODUCTION_CHECKLIST.md) | Checklist + `scripts/railway-verify-production.ps1` |
| [RAILWAY_CELERY_MEMORY.md](./RAILWAY_CELERY_MEMORY.md) | OOM, routing worker, caps, RAM (SSOT env) |
| [RAILWAY_CELERY_SIMULATION.md](../../RAILWAY_CELERY_SIMULATION.md) | `celery-worker-simulation` |
| [RAILWAY_PROD_SIM_CAPACITY.md](../../pl/operations/RAILWAY_PROD_SIM_CAPACITY.md) | Peak/off-peak prod sim infrastructure, sim-lab separation (Polish only) |

---

## Simulator, routing, scale

| Runbook | Description |
|---------|-------------|
| [SIMULATOR.md](./SIMULATOR.md) | Batch, live map, FSM, wizard Performance |
| [LIVE_MAP.md](./LIVE_MAP.md) | Live Map SSE, LOD, ingest (ADR 011) |
| [BROUTER.md](./BROUTER.md) | BRouter, Polish tiles, `pass=0` |
| [OSRM.md](./OSRM.md) | OSRM sim routing, volume, `SCALE_SIM_ROUTING_BACKEND` |
| [DISK_GUARD.md](../../DISK_GUARD.md) | Postgres disk budget |
| [SCALE_TEST_300K.md](../../SCALE_TEST_300K.md) | 300k test |
| [PERFORMANCE_TESTING.md](./PERFORMANCE_TESTING.md) | Enterprise load: tiers, k6/Locust, JSON reports, CI |
| [TELEMETRY_LOAD_TEST.md](./TELEMETRY_LOAD_TEST.md) | Telemetry ingest 50k scaffold |
| [EVENT_BURST_50K.md](../../EVENT_BURST_50K.md) | Event-day burst |

---

## Infrastructure and release

| Runbook | Description |
|---------|-------------|
| [RAILWAY_KUBERNETES.md](./RAILWAY_KUBERNETES.md) | Railway does **not** host Kubernetes |
| [KUBERNETES.md](./KUBERNETES.md) | k8s manifests |
| [HOME_LAB.md](./HOME_LAB.md) | Isolated pilot operator flow: config, health, migrations, encrypted backup/restore evidence |
| [PRE_RELEASE_VERIFICATION.md](./PRE_RELEASE_VERIFICATION.md) | Pre-release gate |
| [STRAVA_DATA.md](./STRAVA_DATA.md) | Strava switched off: where its rides do not count and what to check in an old database |
| [MOBILE.md](./MOBILE.md) | EAS build, env, GPS recovery |
| [DRIVING_APK.md](./DRIVING_APK.md) | Manual, encrypted release APK for the owner's test ride |
| [MOBILE_FULL_VISION_VERIFICATION.md](./MOBILE_FULL_VISION_VERIFICATION.md) | Full-vision mobile verification gate |
| [MOBILE_STARTUP_HARDENING_PLAYBOOK.md](./MOBILE_STARTUP_HARDENING_PLAYBOOK.md) | Preventive startup hardening playbook |
| [MOBILE_FIX_FORWARD_PLAYBOOK.md](./MOBILE_FIX_FORWARD_PLAYBOOK.md) | Fix-forward and hotfix response playbook |
| [MOBILE_CROSS_FUNCTIONAL_REVIEW_PLAYBOOK.md](./MOBILE_CROSS_FUNCTIONAL_REVIEW_PLAYBOOK.md) | Role-by-role cross-functional mobile review |
| [MOBILE_SPRINT1_REVIEW_PACKET.md](./MOBILE_SPRINT1_REVIEW_PACKET.md) | Ready Sprint 1 checklist and template packet |
| [MOBILE_SPRINT1_BOARD_SEED.md](./MOBILE_SPRINT1_BOARD_SEED.md) | Ready Sprint 1 ticket seed (priority, owner, AC) |
| [MOBILE_SPRINT1_DAY1_KICKOFF_CHECKLIST.md](./MOBILE_SPRINT1_DAY1_KICKOFF_CHECKLIST.md) | Day 1 kickoff checklist (agenda, blocker SLA, 17:00 gate) |
| [MOBILE_SPRINT1_DAY1_KICKOFF_NOTES_TEMPLATE.md](./MOBILE_SPRINT1_DAY1_KICKOFF_NOTES_TEMPLATE.md) | Ready Day 1 kickoff notes template (decisions, owners, ETA, blockers) |
| [MOBILE_SPRINT1_DAY1_DAY3_EXECUTION_PLAN.md](./MOBILE_SPRINT1_DAY1_DAY3_EXECUTION_PLAN.md) | Operational D1-D3 plan: who/what/when for Sprint 1 start |
| [MOBILE_BACKGROUND_TRACKING_MIGRATION.md](./MOBILE_BACKGROUND_TRACKING_MIGRATION.md) | Background tracking migration (native provider, KPI, escalation) |
| [infrastructure/brouter/README.md](../../../infrastructure/brouter/README.md) | BRouter Dockerfile |

---

## Architecture (spec, not runbook)

[SIMULATOR_ARCHITECTURE.md](../../SIMULATOR_ARCHITECTURE.md) — Redis/Celery details; implementation → [SIMULATOR.md](./SIMULATOR.md).
