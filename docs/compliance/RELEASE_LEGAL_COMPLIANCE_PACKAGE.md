# Release Legal + Compliance Package


| | |
|--|--|
| **Status** | ✅ Active |
| **Owner role** | Documentation maintainer |
| **Last reviewed** | 2026-06-04 |
| **Audience** | See canonical document |
| **lang** | en |
| **translation** | [Polski](../pl/compliance/RELEASE_LEGAL_COMPLIANCE_PACKAGE.md) |
| **canonical_path** | docs/compliance/RELEASE_LEGAL_COMPLIANCE_PACKAGE.md |

---

| | |
|--|--|
| **Status** | ✅ Active |
| **Owner role** | Release Manager / Legal |
| **Last reviewed** | 2026-06-03 |
| **Audience** | Release Manager |
| **Index** | [COMPLIANCE_INDEX.md](./COMPLIANCE_INDEX.md) |

Praktyczny pakiet go-to-market dla każdego release produkcyjnego.

Używaj razem z:
- `docs/reports/RELIABILITY_AUDIT_PLAYBOOK.md`
- `docs/operations/PRE_RELEASE_VERIFICATION.md`

## 1) OSS license compliance checklist

### Third-party notices (JavaScript workspaces + backend)

| Artifact | Location |
|----------|----------|
| Generated notices | [`THIRD_PARTY_NOTICES.md`](../../THIRD_PARTY_NOTICES.md) (repo root) |
| Generator | [`scripts/compliance/generate-third-party-notices.mjs`](../../scripts/compliance/generate-third-party-notices.mjs) |

**Regenerate before release** (from repo root):

```bash
# JavaScript: scans the real pnpm tree of ALL workspaces (admin, mobile, packages/*)
# via `pnpm licenses list --json`; install first (there is no package-lock.json)
pnpm install --frozen-lockfile
node scripts/compliance/generate-third-party-notices.mjs

# Backend: install deps for full pip metadata (recommended)
pip install -r backend/requirements.txt
pip install pip-licenses
node scripts/compliance/generate-third-party-notices.mjs

# CI / pre-release gate (fails on GPL/AGPL/UNKNOWN)
node scripts/compliance/generate-third-party-notices.mjs --check
```

JavaScript rules in `--check`: licenses are SPDX expressions evaluated per `name@version` (the same name may exist in several versions). `OR` passes when at least one option is allowed, `AND` only when all are. Unknown, empty, unparseable or `WITH` expressions, a missing/empty/malformed `pnpm` result, a workspace that is not scanned, or contradictory data (workspace vs. recursive scan, duplicate rows) exit 1. There are no fallback maps and no substring matching. Allowed ids: see `PERMISSIVE_SPDX` in `scripts/compliance/pnpm-licenses.mjs`; copyleft MPL-2.0/LGPL only warns. The scan covers what `pnpm install --frozen-lockfile` installs on the running platform (platform-specific optional packages for other OSes are not visible).

Owner-verified npm exceptions (2026-12-18) exist only for the exact `name@version` and exact license expression listed in `VERIFIED_NPM_PACKAGES` (`scripts/compliance/pnpm-licenses.mjs`): the three `@expo-google-fonts/*` packages (MIT AND OFL-1.1), `caniuse-lite@1.0.30001810` (CC-BY-4.0) and `truncate-utf8-bytes@1.0.2` (WTFPL). Any other version, expression or package with those licenses is still refused. Their required texts (full OFL text and font copyright notices, caniuse-lite attribution) are copied from the installed packages into `THIRD_PARTY_NOTICES.md`. Two fonts come from outside pnpm and are listed in `BUNDLED_FONTS` in the same file: Instrument Sans (OFL-1.1, files in `mobile/assets/fonts`) and the digits of Roboto Medium (Apache-2.0), which `androidx.media3:media3-ui`, a library of `expo-audio`, adds to the Android app. Their texts are copied from the files named there. The mobile app shows the copyright notices of all five fonts (also Press Start 2P, Silkscreen and VT323) and the full text of both licences in Settings, under "Font licences".

Commit the updated `THIRD_PARTY_NOTICES.md` with the release tag.

Każdy release musi mieć komplet:

- [ ] `THIRD_PARTY_NOTICES.md` wygenerowany/odświeżony z aktualnych zależności (patrz powyżej).
- [ ] SBOM wygenerowany dla backend i admin (np. CycloneDX/SPDX) i zarchiwizowany jako artifact release.
- [ ] Skan licencji zależności wykonany (`pip-licenses` + `license-checker` lub równoważne).
- [ ] Wszystkie licencje copyleft (GPL/AGPL/LGPL) przeanalizowane pod kątem dystrybucji i obowiązków.
- [ ] Zależności bez rozpoznanej licencji oznaczone jako blocker (No-Go) do czasu wyjaśnienia.
- [ ] Link do paczki zgodności dodany w notatkach release (repo/tag).

Minimalny dowód:
- Artifact: `sbom-backend.json`, `sbom-admin.json`
- Artifact: raport skanu licencji
- Commit/tag: aktualizacja `THIRD_PARTY_NOTICES.md`

## 2) GDPR / data protection checklist

- [ ] Rejestr danych osobowych zaktualizowany (`docs/compliance/RCP.md`).
- [ ] DPA/umowy powierzenia aktywne dla wszystkich processorów (hosting, e-mail, płatności, mapy, analityka).
- [ ] Privacy Policy i Terms of Service odzwierciedlają aktualne przepływy danych.
- [ ] Data retention i deletion flow działają (manualny test usunięcia/anonimizacji).
- [ ] Podstawy prawne dla danych wrażliwych/biometrycznych potwierdzone.
- [ ] Rejestrowanie zgód użytkownika (timestamp + source) działa i jest audytowalne.
- [ ] Mechanizm eksportu/usunięcia danych (DSAR) ma ownera operacyjnego i SLA.
- [ ] Transfery poza EOG (jeśli są) mają podstawę (SCC/adequacy).

No-Go przykłady:
- brak ważnej podstawy prawnej dla nowej kategorii danych,
- brak drogi realizacji DSAR w SLA,
- niezgodność dokumentacji prawnej z faktycznym przetwarzaniem.

## 3) External providers ToS checklist

Zweryfikuj dla każdej integracji aktywnej w release:

- [ ] Stripe (payments/billing): zgodność z ToS, webhook security, PCI scope jasny.
- [ ] Email provider (np. SendGrid/Mailgun): anti-spam, unsubscribe, retention, suppression lists.
- [ ] Maps/routing (Mapbox/Google/BRouter źródła danych): limits, attribution, tiles usage policy.
- [ ] Admin basemap: OpenFreeMap / OSM attribution — `docs/compliance/MAP_BASEMAP_LICENSING.md` (no CARTO `cartocdn.com` in production).
- [ ] Social auth/sharing (Google/Apple/Meta/X): branding guidelines, token handling, approved scopes.
- [ ] Monitoring/analytics (Sentry/Datadog itp.): data minimization, PII scrubbing, retention.

Dla każdej integracji:
- [ ] owner biznesowy i owner techniczny,
- [ ] data classification (PII/non-PII),
- [ ] link do aktualnego ToS/DPA i data ostatniego review.

## 4) Release legal gate (Go/No-Go)

### GO tylko gdy:
- [ ] OSS compliance complete
- [ ] GDPR/data protection complete
- [ ] Provider ToS review complete
- [ ] Brak otwartych krytycznych ryzyk prawnych (P0/P1 legal)
- [ ] Decyzja podpisana przez ownera release i ownera legal/compliance

### NO-GO gdy:
- [ ] brakuje dowodów (SBOM/licensing/report),
- [ ] nowa integracja bez review ToS/DPA,
- [ ] brak decyzji ownera legal/compliance,
- [ ] wykryta niezgodność z polityką danych lub regulacjami.

## 5) Release template (wypełnij dla każdego wydania)

Skopiuj sekcję poniżej do notatek release:

```md
# Release Legal + Compliance Checklist

Release: <version/tag>
Date: <YYYY-MM-DD>
Release owner: <name>
Legal/compliance owner: <name>

## OSS
- THIRD_PARTY_NOTICES updated: [ ] yes [ ] no
- SBOM backend/admin attached: [ ] yes [ ] no
- Dependency license scan attached: [ ] yes [ ] no
- Copyleft/legal review required: [ ] yes [ ] no
Notes:

## GDPR / Data Protection
- RCP updated: [ ] yes [ ] no
- DSAR/export/delete flow verified: [ ] yes [ ] no
- Privacy policy / ToS reviewed: [ ] yes [ ] no
- Processor agreements valid: [ ] yes [ ] no
Notes:

## External Providers
- Stripe reviewed: [ ] yes [ ] no
- Email provider reviewed: [ ] yes [ ] no
- Maps/routing reviewed: [ ] yes [ ] no
- Social/identity reviewed: [ ] yes [ ] no
Notes:

## Decision
- GO / NO-GO: <decision>
- Rationale:
- Approvals:
  - Release owner: <name + date>
  - Legal/compliance owner: <name + date>
```
