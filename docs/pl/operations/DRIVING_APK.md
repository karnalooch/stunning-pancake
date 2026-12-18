# Driving APK (tylko test Adama)
| | |
|--|--|
| **Status** | Active |
| **Owner role** | Platform maintainer |
| **Last reviewed** | 2026-12-18 |
| **Audience** | Operator |
| **lang** | pl |
| **translation** | [English](../../en/operations/DRIVING_APK.md) |
| **translation_status** | reviewed |
| **translation_reviewed** | 2026-12-18 |
| **canonical_path** | docs/pl/operations/DRIVING_APK.md |

---

Ręczny workflow GitHub Actions `.github/workflows/driving-apk.yml` buduje **release APK do jazdy testowej** z prywatnym backendem HTTPS (np. [Tailscale Serve](./HOME_LAB.md) na komputerze testowym). Nie uruchamia się przy push, pull request ani harmonogramie, nie używa EAS i nie zmienia profili `pilot-local`, preview ani production. Tylko dane testowe.

## Co wpisujesz przy uruchomieniu

| Wartość | Gdzie | Reguła (sprawdzana przed budową) |
|---|---|---|
| Adres backendu, np. `https://<host>.<tailnet>.ts.net` | wejście `api_url` **albo** sekret repo `DRIVING_APK_API_URL` | `https`, nazwa DNS, bez IP / localhost / `.local` / `.internal`, bez danych logowania, ścieżki i query |
| Adres telemetrii, np. `https://<host>.<tailnet>.ts.net:8443` | wejście `telemetry_url` **albo** sekret `DRIVING_APK_TELEMETRY_URL` | te same reguły. Telemetria jest wymagana: punkty i finalizacja jazdy idą przez nią |

Start: GitHub -> Actions -> *Driving APK (Adam test only)* -> Run workflow (gałąź `main`).

## Czy nazwa hosta będzie widoczna?

Repo i Actions są publiczne.

- **Wejścia** widać na stronie uruchomienia i w nagłówku logu: nazwa hosta jest publiczna.
- **Sekrety** (Settings -> Secrets and variables -> Actions): GitHub maskuje dokładną wartość sekretu w logach, a krok workflow maskuje też formy hosta wyprowadzone z sekretu (bez `https://`, bez portu), więc w logach jest `***`. Zalecane.
- **Nie do uniknięcia:** nazwa hosta jest wbudowana w APK, a artefakty publicznego repo może pobrać każdy zalogowany użytkownik GitHub. Przy HTTPS z Tailscale nazwa `*.ts.net` jest też publiczna w logach certyfikatów (CT). Dostęp pozostaje prywatny (tylko tailnet), więc ujawniona jest nazwa, nie dostęp. Wybierz neutralną nazwę maszyny.

## Podpis - ważne

Release jest podpisany **publicznym kluczem debug szablonu Expo** (wygenerowany projekt używa `signingConfigs.debug`), SHA-256 certyfikatu `FA:C6:17:45:DC:09:03:78:6F:B9:ED:E6:2A:96:2B:39:9F:73:48:F0:BB:6F:89:9B:83:32:66:75:91:03:3B:9C`. Dlatego:

- artefakt nazywa się `4velo-ADAM-TEST-ONLY-<sha>`; nigdy go nie publikuj ani nie udostępniaj, nie używaj w Google Play;
- klucz jest taki sam w każdym buildzie, a workflow kończy się błędem, jeśli się zmieni, więc nowszy APK instaluje się **na wierzch** starego i zachowuje dane lokalne (niewysłane jazdy). Wszystkie buildy mają ten sam `versionCode`; instalacja na wierzch powinna działać, ale **nie sprawdzono na telefonie (NOT RUN)**. Nie odinstalowuj przed aktualizacją: skasuje to niewysłane jazdy;
- ktokolwiek może podpisać APK tym kluczem, więc ochrona aktualizacji Androida jest słaba; akceptowalne wyłącznie dla danych testowych.

## Co ma APK

`TELEMETRY_WS_INGEST=false`, Firebase wyłączony, `VISION_FIXTURES` wyłączone, brak zmiennych E2E/auto-logowania, cleartext wyłączony (sprawdzane w wygenerowanym projekcie i w zbudowanym APK), OTA Expo wyłączone. Działają też strażniki release `EAS_BUILD_PROFILE=production` z `mobile/app.config.js`.

## Wynik

Artefakt `4velo-ADAM-TEST-ONLY-<pełny SHA>` przez **3 dni**: APK, `SHA256SUMS`, `manifest.json` (bez adresów). Porównaj SHA-256 z podsumowaniem runu przed instalacją (`certutil -hashfile <apk> SHA256` w Windows).
