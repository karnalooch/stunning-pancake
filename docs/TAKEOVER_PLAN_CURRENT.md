# 4VELO — Current Takeover Plan

**Status:** canonical execution index  
**Decision date:** 2026-09-17  
**Last reconciled with `main`:** 2026-09-29 (`384c74ed`)  
**Rule:** one tranche = one small, reviewable responsibility/PR unless a historical tranche already landed in several small PRs. Tranche IDs are stable identifiers; the explicit execution-order section below is authoritative when a later-added tranche is intentionally pulled forward.

## One plan, not two

The partial takeover is no longer a separate execution plan. It is part of the general takeover and is tracked with the same `Txx` tranche IDs used from the beginning.

For takeover tranche status/evidence, this is the stable execution index. For documentation navigation and operational procedures, start from [`docs/README.md`](README.md).

Supporting documents remain useful as detailed contracts/evidence, but they do not define a separate queue:

- [`archive/takeover/TAKEOVER_CLEANUP_PLAN.md`](archive/takeover/TAKEOVER_CLEANUP_PLAN.md) — original detailed T00–T59 cleanup contracts and history;
- [`archive/takeover/PARTIAL_TAKEOVER_PILOT_PLAN.md`](archive/takeover/PARTIAL_TAKEOVER_PILOT_PLAN.md) — historical scope/decision record for the shortened route to pilot;
- [`archive/takeover/P3_PILOT_DATA_SAFETY_AUDIT_2026-09-16.md`](archive/takeover/P3_PILOT_DATA_SAFETY_AUDIT_2026-09-16.md) — detailed data-safety findings and exit criteria;
- `TAKEOVER_DATA_SAFETY_AND_DR.md` — detailed disaster-recovery/data-safety package when merged;
- design/audit documents — detailed UI contracts.

If any stage label (`P3`, `P4`, `P5`, `PPH`, `P6`) conflicts with a tranche below, the tranche table in this document wins for execution order. Stage labels are only human-friendly milestones.

### Reconciliation snapshot — 2026-09-27

This snapshot records the actual repository/runtime state after the September cleanup so older issue text does not reopen already-proven work:

- **2026-09-27 mobile/CI reconciliation:** #278, #282, #286, #287 and #288 are merged on `main`. Ordinary PR validation is lane-classified; pure JS/UI work does not pay for Android Gradle/release proof, native-affecting work retains clean debug proof, and heavyweight full/release validation is explicit through the Full Release lane. T81 and T82 repo-side slices are landed. T83-A Profile merged in #292; T83-B Explore merged in #294; T83-C Compete/City Hub merged in #296; T83-D merged in #298 and closes the remaining production-screen Frozen UI migration gap across Settings, GPS Diagnostics, Segments, Marketplace, Performance Trends and Global Leaderboard. Repo-side production-screen Frozen UI v1.2 implementation is complete; physical acceptance remains T84. See `design/FROZEN_UI_V1_2_PRODUCTION_SCREEN_AUDIT_2026-09-27.md`.
- **Repository hygiene:** PR #266 merged. Historical/stale non-Dependabot branch refs were pruned; unique unmerged tips were preserved with archive tags before deletion. At cleanup completion the branch set was `main` plus five retained Dependabot branches.
- **Dependabot policy:** ordinary version-update PR generation is disabled; new Dependabot PRs are security-only and grouped per ecosystem. Existing useful PRs may remain open for deliberate review.
- **Operational notifications:** PR #267 merged Slack routing for selected 4VELO operational signals.
- **T94 selective CI:** PR #117 is merged and T94 is **DONE**. Unknown impact still fails safe to FULL coverage; exact-candidate T92 regression remains broader.
- **Android runtime durability:** #256, #258 and #259 are merged/accepted evidence for encrypted GPS recovery, lost-key fail-closed behavior and locked/background GPS durability.
- **Native provenance/build policy:** #257 is merged; #264 is merged and makes raw Windows native builds diagnostic-only while EAS remains pilot/release artifact authority.
- **Runtime boundary:** #265 was closed unmerged during repository cleanup. Its exact head `16ce877b62934b97677961018361bc55acc1eb05` was preserved in the branch-cleanup archive and remains candidate work for #156.
- **T79 Home:** #262 was closed unmerged during repository cleanup. Its exact head `44a66163dfe16e28450eaf4783c3cc562ffbb00d` was preserved in the branch-cleanup archive and can be restored/rebased for final T79 sign-off. Do not describe T79 as currently ACTIVE until that work is reopened.

### Mobile visual authority

For current mobile visual implementation, authority is:

1. `docs/design/PRODUCT_UX_V2.md` — product direction, IA and user journeys;
2. `docs/design/MOBILE_VISUAL_COMPOSITION_ARCHITECTURE_V1.md` — screen hierarchy, map/data/control/brand planes and asset-off rule;
3. `docs/design/MOBILE_UI_DESIGN_CONTRACT_V1.md` — subordinate Frozen UI v1.2 palette/typography/readability baseline;
4. current asset-governance documents.

`MOBILE_UI_VISUAL_PROTECTION_ARCHITECTURE_V1.md` and pre-T00 visual decisions are historical evidence only. They cannot override Product UX v2 or the current composition contract. New decorative asset work is composition-gated rather than treated as an automatic queue.

## Status vocabulary

- `DONE` — merged to `main` and its repo-side contract is complete.
- `PARTIAL` — meaningful implementation exists, but the tranche still lacks required runtime/owner evidence.
- `PLANNED` — not started as a complete tranche.
- `ACTIVE` — open implementation PR exists.
- `BLOCKED` — the next required action needs the owner or a specific environment.

## How the pilot fits into the general takeover

| Milestone label | Tranches used in the master plan |
| --- | --- |
| Data-safety gate (formerly P3) | existing `T01`, `T05`, `T13`, `T14`, `T16`, `T57` plus `T60–T76` |
| CI affected-test execution foundation (late-added, pulled forward) | `T94` |
| Mobile UI + UX polish (formerly P4) | `T77–T84` |
| Panels & operations (formerly P5) | `T85–T87` |
| Pre-pilot hardening & polish | existing `T28–T30`, `T58`, `T59` plus `T88–T92` |
| Small-group pilot (formerly P6) | `T93` |

This keeps the useful milestone names without creating a second numbering system to remember.

---

# Master tranche register

## T00–T59 — original takeover program

These retain their original IDs. Only statuses/notes below are refreshed where later pilot work produced clear evidence.

| ID | Tranche | Current status | Evidence / note |
| --- | --- | --- | --- |
| T00 | Publish master cleanup plan | DONE | PR #60 |
| T01 | Signing key removal + guard + rotation closure | BLOCKED | Repo-side removal/guard landed in #93; owner still must prove persistent external key and rotate/revoke any previously active exposed value. See T68. |
| T02 | Emergency LLM proxy lockdown | DONE | PR #66 |
| T03 | Tenant destructive simulator authority | DONE | PR #65 |
| T04 | Tenant moderator privilege review | DONE | PR #68 |
| T05 | Telemetry auth (HTTP + WS / activity-scoped token) | DONE | PR #89 |
| T06 | Telemetry read/privacy isolation | DONE | #366 closed / PR #367 merged (`fca1617a`). Authenticated Django SSE/HTTP/replay is the production read authority; legacy direct FastAPI raw reads/browser WS are retired and the route-surface regression contract is gated by CI. |
| T07 | MFA mandatory for administrators | DONE | PR #69 |
| T08 | OAuth state enforcement + provider binding | DONE | PR #70 |
| T09 | Tenant webhook admin / SSRF | DONE | PR #71 |
| T10 | Department / moderation / heatmap tenant scope | DONE | PR #72 |
| T11 | Real PostgreSQL RLS enforcement | DONE | PR #83 |
| T12 | B2B billing isolate or disable | DONE | #368 closed / PR #369 merged (`384c74ed`). Rewards B2B billing is default-OFF, fails closed without Stripe config, binds checkout to TENANT_ADMIN/GLOBAL_OWNER + authoritative tenant scope, removes mock-success billing paths and consolidates Stripe configuration authority. |
| T13 | Telemetry packet/batch contract validation | DONE | PR #95 |
| T14 | Telemetry durable ACK lifecycle | DONE | PR #95; pilot mode qualification strengthened by T62. |
| T15 | Telemetry multi-worker broadcast via Redis | NOT REQUIRED | T06 / #367 retires the only FastAPI live-read WebSocket consumer and keeps authenticated Django SSE/HTTP/replay as read authority. Cross-worker FastAPI fanout has no current consumer; reopen only if a FastAPI live subscriber surface is deliberately reintroduced. Remaining inert broadcaster code is cleanup debt, not a release requirement. |
| T16 | Mobile telemetry bearer + WS auth | DONE | PR #89 |
| T17 | Backend startup migrations out of replica | DONE | #370 / PR #374 merged. Django schema mutation is detached from normal web startup, with explicit Home Lab/Kubernetes migration ownership and T73 runtime-role separation preserved. |
| T18 | Telemetry schema out of worker startup | DONE | #371 / PR #379 merged (`79ed8dce`). FastAPI lifespan is read-only for schema readiness; explicit one-shot telemetry schema owners exist for Home Lab and Kubernetes, and runtime telemetry does not receive migration-owner credentials. |
| T19 | True PostGIS pytest backend gate | ACTIVE | #372 / PR #380 adds blocking `backend/test_rls.py` execution to Full / Release Validation against the real PostGIS service, with fail-closed workflow contract coverage. |
| T20 | Telemetry integration gate | PLANNED | Pilot-critical integration evidence. |
| T21 | Mobile CI filter + test integrity | DONE | PR #59 |
| T22 | CI path routing + aggregate check | DONE | PR #61 |
| T23 | Fail-closed security gates | PLANNED | Required where security inventory is promoted to release gate. |
| T24 | Docker publish gated by CI | DONE | PR #63 |
| T25 | Quality baseline scripts unified | PLANNED | Full takeover quality cleanup. |
| T26 | Audit scripts truthful | PLANNED | Full takeover quality cleanup. |
| T27 | Dependency manifest ownership + Dependabot | PARTIAL | PR #266 normalizes Dependabot to security-only grouped updates and removes routine version-update PR noise. Broader dependency-manifest ownership remains for later cleanup. |
| T28 | Security/dependency inventory, commit-bound | DONE | #322 / PR #327. Exact source head `18467e27` (PR merge candidate `8dd3fd5f`) passed CI #2348: backend `pip-audit` with no vulnerability suppression reported zero known vulnerabilities; workspace `pnpm audit --audit-level=high` reported zero; blocking Trivy HIGH/CRITICAL reported zero for backend requirements, pnpm lockfile and telemetry requirements; CodeQL Python + JS/TS and Dependency Review were GREEN. Evidence: `security/T28_SECURITY_DEPENDENCY_INVENTORY_2026-09-28.md`. |
| T29 | Backend Python runtime remediation | NOT REQUIRED | T28 found no backend runtime vulnerability requiring pre-pilot remediation. Reopen only for a new confirmed runtime HIGH/CRITICAL or another concrete blocker. |
| T30 | Node dependency remediation | NOT REQUIRED | T28 found no Node workspace HIGH/CRITICAL vulnerability requiring pre-pilot remediation. Reopen only for a new confirmed runtime blocker. |
| T31 | DRF/GIS direction decision + prototype | PLANNED | Post-pilot unless concrete blocker. |
| T32 | Mobile overrides → pnpm workspace authority | DONE | #263 closed / PR #365 merged (`d7c2c0b0`). Root/mobile package names are disambiguated, `pnpm-workspace.yaml` is the single override authority and selector/identity guards are enforced by CI. |
| T33 | Expo/EAS canonical configuration + E2E secrets | PARTIAL | Pilot-local/profile prerequisites landed across #85/#86/#88; #257 adds generated-native provenance validation; #264 makes Windows raw native builds diagnostic-only and keeps EAS as artifact authority. Remaining canonical runtime/appVersion closure is tracked by #156/#157. |
| T34 | Firebase gate + platform config safety | PARTIAL | Pilot Firebase-off/platform gating landed across #88/#90; broader release contract remains. |
| T35 | Conservative admin dead-code/export cleanup | PLANNED | Post-pilot cleanup. |
| T36 | Admin MapLibre loader consolidation | PLANNED | Post-pilot cleanup. |
| T37 | Mobile dead-code/dev-deps prune | PLANNED | Post-pilot cleanup. |
| T38 | Token content check + ownership | PLANNED | Post-pilot unless gate requires it. |
| T39 | API client generated canon + drift CI | PLANNED | Pull forward only if pilot API contract needs it. |
| T40 | Decompose activities/admin_views.py | PLANNED | Post-pilot structural cleanup. |
| T41 | Decompose activities/services.py | PLANNED | Post-pilot structural cleanup. |
| T42 | Decompose activities/simulator_state.py | PLANNED | Post-pilot structural cleanup. |
| T43 | Decompose activities/garmin_simulator.py | PLANNED | Post-pilot structural cleanup. |
| T44 | Decompose users/views.py | PLANNED | Post-pilot structural cleanup. |
| T45 | Consolidate test/dev/validation runners | PLANNED | Full takeover quality cleanup. |
| T46 | i18n manifest completeness + lifecycle modes | PLANNED | Non-blocking unless pilot flow exposes a concrete gap. |
| T47 | Dev-command normalization | PLANNED | Absorbed conceptually into DX0 T88–T90 for the pilot path; broader cleanup can continue later. |
| T48 | Configuration & deployment truth | PLANNED | Required operational subset belongs in T87 before pilot. |
| T49 | Home-lab entry integration | PLANNED | Required operational subset belongs in DX0 T88–T90. |
| T50 | ADR identity migration | PLANNED | Documentation cleanup. |
| T51 | Mobile design as-built vs target | PARTIAL | UI audit/design direction now has newer evidence in #91; remaining cleanup is non-blocking. |
| T52 | Admin roadmap/runbook reconciliation | PLANNED | Operational subset is covered by T85–T87. |
| T53 | Reports/archive lifecycle hardening | PLANNED | Post-pilot documentation cleanup. |
| T54 | GTM ownership + claim labelling | PLANNED | Post-pilot. |
| T55 | Documentation navigation + takeover updates | PLANNED | Final docs cleanup after current plan stabilizes. |
| T56 | Orphan investigation | PLANNED | Post-pilot cleanup. |
| T57 | Business-integrity backup/restore + measured RPO/RTO | DONE | Real home-lab drill passed 2026-09-18: encrypted backup → isolated restore → business snapshot/invariant match → restricted-runtime critical-path smoke. Measured RPO 64.397 s / RTO 4.344 s against plan targets 24 h / 4 h. PR #115 contains blocker fixes discovered by the drill. |
| T58 | Home-lab release gate | ACTIVE | #325 implements a two-level release check: the existing cheap artifact gate remains CI-safe, while explicit `--pilot` mode consumes `docs/security/PILOT_RELEASE_EVIDENCE.json`, binds a secret-free report to the exact checkout and fails closed unless every required pre-T58 item is PASS. Current expected result is NO-GO while T68/T76/T84/T85/T86 remain unresolved. |
| T59 | Release-candidate declaration | PLANNED | Final pre-pilot declaration after T92 + required gates. |

## T60–T76 — pilot data-safety work added by the partial takeover

| ID | Tranche | Status | Evidence / acceptance |
| --- | --- | --- | --- |
| T60 | Define project-wide critical-data ACK invariant + P3 audit | DONE | PR #96, ADR 015 + evidence matrix. |
| T61 | Mobile GPS durability + honest pending finalization | DONE | PR #94. No silent outbox truncation/no-op durability fallback/false finalize success. |
| T62 | Pilot DB-backed telemetry ACK mode | DONE | PR #97. Pilot home lab forces direct DB-backed ACK instead of unproven volatile Redis ACK. |
| T63 | Canonical route reconciliation + durable finalization barrier | DONE | PR #98. Durable telemetry receipts + route rebuild before durable finalize. |
| T64 | Bind activity creation to authenticated tenant | DONE | PR #99. |
| T65 | Fail closed on cross-tenant activity detail/GPX reads | DONE | PR #100. |
| T66 | Prevent public/profile self-service tenant rebinding | DONE | PR #101. |
| T67 | Enforce club tenant isolation | DONE | PR #102. |
| T68 | Signing-key rotation/revocation proof | BLOCKED | #343 owns the remaining OWNER ACTION REQUIRED. Confirm external persistent key; prove old exposed value never active or rotate/revoke it. No secret value in evidence. |
| T69 | Encrypt GPS data at rest on Android | DONE | PR #106 implements the protected storage boundary. Runtime evidence is strengthened by #256 encrypted GPS recovery, #258 lost-key fail-closed behavior and #259 locked/background durability/process-death recovery. |
| T70 | Audit log append-only/tamper-resistant contract + critical-action coverage | DONE | PR #108. |
| T71 | Central PII/token/GPS log redaction | DONE | PR #109. |
| T72 | Delete/export/retention contract | DONE | PR #110. |
| T73 | Database runtime-role + worker tenant-context hardening | DONE | PR #111. |
| T74 | Critical-write idempotency inventory | DONE | PR #112. Critical retries use durable request identities/constraints where business effects could duplicate. |
| T75 | TLS/transport + backup confidentiality verification | DONE | PR #113. Loopback-only pilot transport plus AES-256-GCM backup confidentiality/retention are repo-gated; no external TLS/provider claim is inferred. |
| T76 | Android/home-lab chaos and restart matrix | PARTIAL | #157 (milestone v0.4.0) tracks the remaining physical scenarios; #344 was closed as not planned on 2026-12-21 and the T76 evidence stays PARTIAL. Harness foundation exists and #259 accepts locked/background GPS durability plus activity-identity recovery after process death. The residual harness requires the exact CI `mobile-runtime` artifact and verifies the SHA-256 of the APK actually installed on the device before evidence can finalize. Remaining PASS evidence is still physical: offline, screen-off, kill/restart and finish/finalization/commit-response scenarios not already proven by #256/#258/#259. |

**Data-safety exit:** repo-side implementation is complete through T76 and T57 runtime recovery evidence is now accepted. Final exit still requires external evidence for T68 (owner signing-key rotation/revocation proof) and T76 (physical Android/home-lab matrix). Already-DONE T57 and T60–T75 are retained as evidence, not reopened mechanically.

## T94 — CI affected-test / risk-tiered selective execution

**Execution position:** completed before T79. PR #117 merged on 2026-09-18. The ID is late-added and therefore numerically higher; this placement is intentional and does not renumber existing tranches.

| ID | Tranche | Status | Evidence / acceptance |
| --- | --- | --- | --- |
| T94 | CI affected-test planner + risk-tiered selective execution | DONE | PR #117 merged. PR CI computes a deterministic base→head change set and selects the smallest safe test set; unknown/shared/high-risk impact fails safe to broader/FULL coverage. Aggregate CI remains fail-closed and T92 exact-SHA full regression is not replaced by selective execution. |

### T94 contract

The goal is **faster PR feedback without reducing regression confidence**.

Required behavior:

1. compute changed files from the PR base SHA to the candidate head SHA;
2. classify changes deterministically by package/domain and risk tier;
3. use dependency/affected information where it is reliable;
4. for safe mobile leaf changes, run Jest related tests (for example `--findRelatedTests`) plus mandatory safety/visual suites;
5. for backend changes, use an explicit domain-to-test-suite map rather than speculative dynamic import analysis;
6. always run mandatory suites for security/auth, tenant isolation, telemetry/ride lifecycle, GPS/offline durability, migrations/schema, navigation/shared contracts and visual governance when their protected area is touched;
7. choose broader/FULL coverage for shared infrastructure, dependency manifests, CI/build configuration or any unknown/unclassified impact;
8. emit a human-readable CI plan showing **why** each suite ran or why FULL was selected;
9. never let an affected-test optimisation weaken `Aggregate CI gate`, release gates or T92 full regression;
10. keep push-to-main/nightly regression broader than PR-selective execution until evidence justifies any later change.
11. reject zero-test mobile execution in blocking CI: no `--passWithNoTests` in CI/baseline/T94 entrypoints, and missing mandatory suite files are a hard failure.

**Fail-safe invariant:** if the planner cannot prove that a narrower test set is safe, it must select **FULL**, never **SKIP**.

## T77–T84 — mobile UI + UX polish

| ID | Tranche | Status | Evidence / acceptance |
| --- | --- | --- | --- |
| T77 | Mobile UI audit + freeze global visual direction | DONE | PR #91. Grand Prix Modern contract is the current direction. |
| T78 | Auth + onboarding implementation | DONE | PR #92. Preserve real auth/onboarding behavior; no fake production team data. |
| T79 | Home screen implementation/polish | PARTIAL | #271 and #277 are merged and the governed Home implementation is on `main`. No implementation PR remains open; residual exact-SHA/physical visual acceptance is carried as validation evidence rather than reopening merged code without a concrete regression. |
| T80 | Active Ride screen implementation/polish | PARTIAL | #275 and #277 are merged with Frozen UI v1.2 live HUD chrome, preserved ride semantics and governed rider marker. Residual exact-SHA/outdoor acceptance remains a validation item; there is no open implementation PR. |
| T81 | Ride Summary implementation/polish | DONE | #286 is merged on `main`: product typography/cards/actions with durable-success vs pending/recovery separation preserved. The old stacked implementation is reconciled and no further native release build is required merely because later JS/UI work touches adjacent screens. |
| T82 | History + Activity Detail implementation/polish | DONE | #288 is merged on `main`: numeric duration contract, canonical detail endpoint, real `route_coords` map, truthful average speed, no static achievement/route placeholders, and explicit empty/error/offline behavior. |
| T83 | Profile + remaining pilot mobile surfaces | DONE | #292 Profile, #294 Explore, #296 Compete/City Hub and #298 final secondary-surface sweep are merged. Production screens are repo-complete for Frozen UI v1.2; fake segment/KOM production fixtures are removed; shared edge-state feedback and error/offline/empty semantics are reconciled. Evidence: `design/FROZEN_UI_V1_2_PRODUCTION_SCREEN_AUDIT_2026-09-27.md`. Physical Android acceptance remains T84. |
| T84 | Physical Android UI/UX validation | BLOCKED | ENVIRONMENT REQUIRED. #157 (milestone v0.4.0) tracks the physical validation; #300 was closed as not planned on 2026-12-21, without a T84 PASS. Exact pilot build, real data, first-use without explanation, outdoor/readability + one-handed check and truthful offline/GPS/sync/summary states are required. `scripts/mobile-runtime-acceptance.ps1` prepares exact-artifact evidence and `physical-signoff.md`; automation alone cannot close T84. |

UI is not considered complete because screenshots look good. It must be truthful under real error/offline/synchronization states.

## T85–T87 — panels and operations required by the pilot

| ID | Tranche | Status | Evidence / acceptance |
| --- | --- | --- | --- |
| T85 | Club Admin pilot path validation/polish | PARTIAL | #302 / PR #303 merged (`4989f139`). Repo audit/fixes cover TENANT_ADMIN member management, assignment hierarchy, GLOBAL_OWNER-only account deletion, RBAC revoke hierarchy, authoritative tenant scope and existing own-tenant activity/moderation/club isolation. Evidence: `admin/T85_TENANT_ADMIN_PILOT_VALIDATION.md`. Real pilot-environment TENANT_ADMIN role smoke is still required before DONE. |
| T86 | GLOBAL_OWNER pilot path validation/polish | PARTIAL | #305 / PR #306 merged (`d5f5cd5d`). Repo-side hardening rejects GLOBAL_OWNER self-delete/deactivation/demotion (single + bulk), removes destructive self-actions from the admin UI, makes GLOBAL_OWNER tenant-neutral across supported admin writes and preserves existing platform-wide club/audit scope. Evidence: `admin/T86_GLOBAL_OWNER_PILOT_VALIDATION.md`. Real pilot-environment GLOBAL_OWNER smoke is still required before DONE. |
| T87 | Pilot operator flow | DONE | #308 closed. PR #309 merged (`189a1c4a`), SSOT reconciliation #310 merged (`5085b521`). Exact intended pilot home lab executed `python scripts/home_lab.py operator-gate` on clean commit `5085b5215e6f…`: core services + backend/telemetry/GLOBAL_OWNER admin HTTP PASS, Django migrations current, encrypted backup `4velo-home-20260927-235157.dump.enc` created, isolated restore PASS, evidence `backups/home-lab/evidence/t87-operator-20260927-235202.json` written. Canonical procedure: `en/operations/HOME_LAB.md` / `pl/operations/HOME_LAB.md`. |

## T88–T92 — pre-pilot hardening & polish

Security inventory work keeps its original IDs `T28–T30`; release gate/RC keeps `T58–T59`. New DX/final-validation work is below.

| ID | Tranche | Status | Evidence / acceptance |
| --- | --- | --- | --- |
| T88 | DX0: fix/verify home-lab Compose layering + one canonical startup path | DONE | #313 closed / PR #314 merged (`2b6feffe`). `home_lab.py` is now the single explicit local/pilot Compose control path; CI runs `init` + canonical `config` (including optional profiles) through that same entrypoint; T76 reuses the shared Compose builder; tests lock exactly base `docker-compose.yml` + `docker-compose.home.yml` and exclude implicit `docker-compose.override.yml`. Home Lab validation, Scripts, Backend, Mobile, Admin, Telemetry, E2E/Audit, CodeQL/Trivy and required Aggregate CI were GREEN. |
| T89 | DX0: doctor/preflight + init/up + dev env/toolchain contract | DONE | #317 closed / PR #318 merged (`e8843766`). Read-only `scripts/dev_doctor.py` validates the repo/toolchain/host prerequisites and emits actionable remediation; EN/PL onboarding is reconciled to Node 24.21.0 + pnpm 12.4.2 + Python 3.12. Runtime readiness remains owned by T90. |
| T90 | DX0: cold-start smoke → `DEV ENV READY` | DONE | #319 closed / PR #320 merged (`458d3f39`). Reconciled exact head `7ccf337f` passed Home Lab #145, Full / Release #33 and normal CI #2335 with required `Aggregate CI gate` GREEN. `Cold-start smoke to DEV ENV READY` and exact-SHA evidence upload both passed; artifact `t90-dev-env-ready-36398169101` proves the canonical Home Lab runtime path. Android was correctly skipped because T90 changed no native inputs. Fresh-bootstrap PostGIS ownership and Compose `$...` shell-variable escaping are regression-tested. |
| T91 | Final UI validation on exact pilot candidate | BLOCKED | ENVIRONMENT REQUIRED. #157 (milestone v0.4.0) tracks the real-device exact-RC sign-off; #323 was closed as not planned on 2026-12-21, without a T91 PASS. Use the canonical exact-SHA mobile runtime acceptance harness, then repeat the critical mobile flow and required real failure states on one real Android. T84 evidence may be reused only when SHA/APK/device and covered scenarios are identical. |
| T92 | Full pre-pilot regression on exact SHA | BLOCKED | #157 (milestone v0.4.0) is the successor of the manual exact-SHA gate; #330 was closed as not planned on 2026-12-21, without a T92 PASS. The repo implementation binds T58 preflight, reusable Full Release (Android release artifact + Home Lab + K8s) and a non-selective deep Django/Admin regression to one 40-character candidate SHA, then emits secret-free T92 evidence. Execution remains blocked until T58 PASS and T91 real-device PASS exist for the candidate; T94 selective PR execution never substitutes for T92. |

Large Node/pnpm major upgrades are **not** automatic pilot blockers. Do them before pilot only when T28–T30 or DX0 proves they are required for security/reproducibility; otherwise schedule after pilot in a dedicated PR with full CI.

## T93 — small-group pilot

| ID | Tranche | Status | Evidence / acceptance |
| --- | --- | --- | --- |
| T93 | Android pilot with small approved tester group | PLANNED | Starts only after T59 declares the exact candidate and no known pilot blocker remains. Collect real ride, sync, usability and operational evidence; decide expand / fix-and-repeat / stop-and-redesign. |

---

# Current pilot execution order

This is the only short sequence worth remembering:

```text
0. keep the source of truth current:
   this reconciliation + issue/tracker status cleanup

1. close the remaining external/runtime proof:
   T68
   T76 residual physical Android/home-lab scenarios

2. close remaining mobile release trust:
   #156 T80-E is DONE
   runtimeVersion/appVersion boundary is landed
   #157 final MVP trials (v0.4.0) remain open

3. preserve landed Home / Active Ride implementation:
   T79/T80 code is on main
   carry residual exact-SHA/outdoor sign-off into validation
   reopen implementation only for a concrete regression

4. finish pilot mobile UI:
   T81 DONE -> T82 DONE -> T83 DONE -> T84 physical Android validation (#157)

5. panels/operations:
   T85 PARTIAL (#302/#303/#304) -> T86 PARTIAL (#305/#306) -> T87 DONE (#308/#309/#310)

6. pre-pilot:
   T28 -> T29/T30 only where findings require them
   T88 DONE (#313/#314) -> T89 DONE (#317/#318) -> T90 DONE (#319/#320)
   T58
   T91 -> T92
   T59

7. pilot:
   T93
```

Already-DONE evidence (`T05`, `T13`, `T14`, `T16`, `T60–T67`, `T69–T75`, `T77`, `T78`, `T81`, `T82`, `T83`, `T94`) is not repeated unless a concrete regression invalidates it.

# Full takeover after the pilot

A successful pilot does **not** mark the entire takeover complete. Remaining original T00–T59 work stays in this same register. After pilot evidence is reviewed, resume the remaining `PLANNED` tranches by risk/dependency rather than creating another parallel plan.

Typical post-pilot backlog includes structural cleanup, dependency modernization that was not a pilot blocker, dead-code removal, documentation lifecycle work, module decomposition, broader deployment hardening and scale work.

# Working rule

When starting a new task, use the tranche ID from this file in the branch/PR description and report:

1. tranche ID and exact scope;
2. starting `main` SHA;
3. changed files;
4. tests/evidence;
5. remaining blocker, if any;
6. do not mark `DONE` until merge **and** required runtime/owner evidence for that tranche is satisfied.

If you forget where we are, ask only: **“jaka następna transza?”** — this file is the answer.