# Driving APK (Adam test only)
| | |
|--|--|
| **Status** | Active |
| **Owner role** | Platform maintainer |
| **Last reviewed** | 2026-12-18 |
| **Audience** | Operator |
| **lang** | en |
| **translation** | [Polski](../../pl/operations/DRIVING_APK.md) |
| **translation_status** | reviewed |
| **translation_reviewed** | 2026-12-18 |
| **canonical_path** | docs/en/operations/DRIVING_APK.md |

---

Manual GitHub Actions workflow `.github/workflows/driving-apk.yml` that builds a **release APK for a test ride** against a private HTTPS backend (e.g. [Tailscale Serve](./HOME_LAB.md) on the test computer). It never runs on push, pull request or schedule, does not use EAS, and leaves `pilot-local`, preview and production profiles unchanged. Test data only.

## What you enter at run time

| Value | Where | Rule (checked before any build) |
|---|---|---|
| Backend origin, e.g. `https://<host>.<tailnet>.ts.net` | input `api_url` **or** repository secret `DRIVING_APK_API_URL` | `https`, DNS name, no IP / localhost / `.local` / `.internal`, no credentials, path, query |
| Telemetry origin, e.g. `https://<host>.<tailnet>.ts.net:8443` | input `telemetry_url` **or** secret `DRIVING_APK_TELEMETRY_URL` | same rules. Telemetry is required: points and ride finalization go through it |

Start: GitHub -> Actions -> *Driving APK (Adam test only)* -> Run workflow (choose branch `main`).

## Is the host name visible?

The repository and Actions are public.

- **Inputs** are shown on the run page and in the log header: the host name is public.
- **Secrets** (Settings -> Secrets and variables -> Actions): GitHub masks the exact secret value in logs, and a workflow step also masks the host forms derived from it (without `https://`, without port), so logs show `***`. Recommended.
- **Not avoidable:** the host name is embedded in the APK, and artifacts of a public repository can be downloaded by any signed-in GitHub user. With Tailscale HTTPS the `*.ts.net` name is also public in certificate-transparency logs. Reachability stays private (tailnet only), so the exposure is the name, not access. Choose a neutral machine name.

## Signing - important

The release build is signed with the **public Expo template debug key** (the generated project uses `signingConfigs.debug`), certificate SHA-256 `FA:C6:17:45:DC:09:03:78:6F:B9:ED:E6:2A:96:2B:39:9F:73:48:F0:BB:6F:89:9B:83:32:66:75:91:03:3B:9C`. Therefore:

- the artifact is named `4velo-ADAM-TEST-ONLY-<sha>`; never publish or share it, and never use it for the Play Store;
- the key is identical in every build and the workflow fails if it ever changes, so a newer APK installs **over** the old one and keeps local data (unsent rides). All builds have the same `versionCode`; installing over an existing app is expected to work but was **not tested on a device (NOT RUN)**. Do not uninstall before updating: that deletes unsent rides;
- anyone can sign an APK with this key, so Android update protection is weak; this is acceptable only for test data.

## What the APK has

`TELEMETRY_WS_INGEST=false`, Firebase off, `VISION_FIXTURES` off, no E2E/auto-login variables, Android cleartext off (verified in the generated project and in the built APK), Expo OTA off. The `EAS_BUILD_PROFILE=production` release guards in `mobile/app.config.js` also run.

## Result

Artifact `4velo-ADAM-TEST-ONLY-<full SHA>` kept **3 days**: the APK, `SHA256SUMS`, `manifest.json` (no endpoints). Compare the SHA-256 with the run summary before installing (`certutil -hashfile <apk> SHA256` on Windows).
