# Document

| | |
|--|--|
| **Status** | ✅ Active |
| **Owner role** | Documentation maintainer |
| **Last reviewed** | 2026-06-04 |
| **Audience** | Zobacz dokument kanoniczny |
| **lang** | pl |
| **translation** | [English](../../compliance/RELEASE_LEGAL_COMPLIANCE_PACKAGE.md) |
| **canonical_path** | docs/pl/compliance/RELEASE_LEGAL_COMPLIANCE_PACKAGE.md |
---

| | |
|--|--|
| **Stan** | ✅Aktywny |
| **Rola właściciela** | Menedżer ds. wersji / Dział prawny |
| **Ostatnia recenzja** | 2026-06-03 |
| **Publiczność** | Menedżer wersji |
| **Indeks** | [COMPLIANCE_INDEX.md](../../compliance/COMPLIANCE_INDEX.md) |

Praktyczny pakiet wprowadzający na rynek dla każdego wydania produkcyjnego.

Używaj razem z:
- `docs/reports/RELIABILITY_AUDIT_PLAYBOOK.md`
- `docs/operations/PRE_RELEASE_VERIFICATION.md`

## 1) Lista kontrolna zgodności licencji OSS

### Powiadomienia innych firm (workspace JavaScript + backend)

| Artefakt | Lokalizacja |
|---------|----------|
| Wygenerowane powiadomienia | [`THIRD_PARTY_NOTICES.md`](../../../THIRD_PARTY_NOTICES.md) (korzeń repozytorium) |
| Generator | [`scripts/compliance/generate-third-party-notices.mjs`](../../../scripts/compliance/generate-third-party-notices.mjs) |

**Regeneruj przed wydaniem** (z katalogu głównego repozytorium):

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

Reguły JavaScript w `--check`: licencje są wyrażeniami SPDX oceniane dla `nazwa@wersja` (ta sama nazwa może wystąpić w wielu wersjach). `OR` przechodzi, gdy dozwolona jest co najmniej jedna opcja, `AND` tylko gdy wszystkie. Nieznane, puste, niepoprawne lub `WITH` wyrażenia, brak/pusty/niepoprawny wynik `pnpm`, nieskanowany workspace oraz sprzeczne dane (workspace vs skan rekursywny, zduplikowane wiersze) dają exit 1. Brak map zastępczych i dopasowań fragmentów. Dozwolone identyfikatory: `PERMISSIVE_SPDX` w `scripts/compliance/pnpm-licenses.mjs`; copyleft MPL-2.0/LGPL tylko ostrzega. Skan obejmuje to, co `pnpm install --frozen-lockfile` instaluje na bieżącej platformie (opcjonalne paczki innych systemów nie są widoczne).

Zweryfikowane przez właściciela wyjątki npm (2026-12-18) dotyczą wyłącznie dokładnego `name@version` i dokładnego wyrażenia licencji z `VERIFIED_NPM_PACKAGES` (`scripts/compliance/pnpm-licenses.mjs`): trzy paczki `@expo-google-fonts/*` (MIT AND OFL-1.1), `caniuse-lite@1.0.30001810` (CC-BY-4.0) i `truncate-utf8-bytes@1.0.2` (WTFPL). Inna wersja, inne wyrażenie lub inny pakiet z tymi licencjami nadal jest odmową. Wymagane teksty (pełny tekst OFL i noty autorskie czcionek, atrybucja caniuse-lite) są kopiowane z zainstalowanych paczek do `THIRD_PARTY_NOTICES.md`. Dwie czcionki pochodzą spoza pnpm i są wpisane w `BUNDLED_FONTS` w tym samym pliku: Instrument Sans (OFL-1.1, pliki w `mobile/assets/fonts`) i cyfry Roboto Medium (Apache-2.0), które do aplikacji na Androida dokłada `androidx.media3:media3-ui`, biblioteka `expo-audio`. Ich teksty są kopiowane z podanych tam plików. Aplikacja mobilna pokazuje noty autorskie wszystkich pięciu czcionek (także Press Start 2P, Silkscreen i VT323) i pełny tekst obu licencji w Ustawieniach, w „Licencje czcionek”.

Zatwierdź zaktualizowany `THIRD_PARTY_NOTICES.md` razem z tagiem wydania.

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

Skopiuj sekcję poniżej do notatek release:```md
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

## Noty w aplikacji mobilnej (#800)

`scripts/compliance/generate-app-licences.mjs` zbiera wszystkie paczki produkcyjne `@4velo/mobile` z pełnym tekstem licencji do `mobile/generated/licences.json` (plik nie jest w repo). Uruchamia go `mobile/metro.config.js`, więc powstaje przy każdym bundlu: w APK i w poprawce OTA; `driving-apk.yml` ma też osobny krok. Brak tekstu albo niedozwolona licencja zatrzymują budowę.

Źródła tekstu, po kolei:

1. pliki `LICENSE`/`NOTICE` zainstalowanej paczki;
2. kopie z repozytorium paczki w `scripts/compliance/licences/npm/` (lista i uwagi w `sources.json`);
3. pełny tekst licencji wypisany w README paczki.

W aplikacji pokazuje je Ustawienia, „Licencje open source” (offline). Czcionki spoza paczek dochodzą z `BUNDLED_FONTS`.

### Część natywna

`scripts/compliance/licences/native/native.json` to przeglądana przez człowieka lista: każda biblioteka Maven wydania z wersją (`maven`) oraz biblioteki C++ i noty zaszyte w innych bibliotekach (`components`, z nazwami plików `.so`), z tekstami obok. Generator dołącza je do spisu.

Listę bibliotek Maven wydania podaje wtyczka Gradle Licensee (`app.cash.licensee`, Apache-2.0, bez wysyłania danych), dodawana przez `mobile/plugins/withLicensee.js`; nie zmienia APK. `scripts/compliance/check-native-licences.mjs` porównuje jej raport z listą w `mobile-native-smoke.yml` i `driving-apk.yml`: nowa biblioteka, inna wersja albo biblioteka już nieużywana zatrzymują budowę. Po takim zatrzymaniu: pobrać `artifacts.json`, poprawić `maven` i, jeśli trzeba, teksty.

Lista C++ nie jest sprawdzana automatycznie: przy zmianie React Native, Hermes, Skia, MapLibre, MMKV albo Crashlytics trzeba porównać ją z plikami `.so` w APK i z licencjami nowych wersji. Teksty C++ pochodzą z bieżących gałęzi źródłowych projektów, nie z dokładnych tagów.

Nowa biblioteka albo wersja: przeszukać jej artefakt (JAR/AAR, także archiwa w środku) pod kątem plików `NOTICE`; taki plik dołącza się do jej wpisu (Apache-2.0, pkt 4d), a licencję porównuje z POM i z plikiem w repozytorium. Kontrola budowy tego nie robi. Przy zmianie Skia zaktualizować rok FreeType w `freetype-credit.txt`.
