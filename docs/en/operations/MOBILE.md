# Mobile — build, release, GPS recovery

| | |
|--|--|
| **Status** | ✅ Active |
| **Owner role** | Documentation maintainer |
| **Last reviewed** | 2026-09-30 |
| **Audience** | See canonical document |
| **lang** | en |
| **translation** | [Polski](../../pl/operations/MOBILE.md) |
| **translation_status** | reviewed |
| **translation_reviewed** | 2026-09-29 |
| **canonical_path** | docs/en/operations/MOBILE.md |

---

| | |
|--|--|
| **Status** | ✅ Active |
| **Owner role** | Mobile Lead |
| **Last reviewed** | 2026-09-30 |
| **Target** | Build and release the React Native/Expo app; handle GPS/telemetry failures in the field. |
| **Audience** | Mobile Lead, Platform Operator (env), QA |
| **GPS architecture** | [DATA_RESILIENCE.md](../../DATA_RESILIENCE.md) |
| **Code** | `mobile/src/services/GpsSyncManager.ts`, `gpsSyncStorage.ts`, `App.tsx` |

---

## Prerequisites

| Requirement | Notes |
|-------------|-------|
| Node.js / pnpm | Node.js 24.21.0 LTS + pnpm 12.4.2 (root monorepo toolchain) |
| EAS CLI | Use the repository-pinned `eas-cli@24.7.0` through `pnpm --dir mobile ...` scripts; no global install required. |
| Expo account | Access to the EAS project |
| Android phone | Android 10 or newer (`minSdkVersion` 29 in `mobile/app.config.js`). The app does not install on an older one. CI checks it in the built APK |
| Env | Only **public** `EXPO_PUBLIC_*` prefixes (no repo secrets) |

---

## Canonical Windows Android preflight / new-PC bootstrap

`scripts/android-env.ps1` is the only Android SDK/JDK resolver for local Windows tooling. `scripts/android-preflight.ps1` is the fail-closed verification layer above it. The preflight **does not build or install an APK**.

On a newly prepared Windows machine:

1. Install the repository toolchain: Node.js **24.21.0**, pnpm **12.4.2**, Git, Android Studio with JDK 17/JBR, Android SDK Platform Tools and an emulator image if required.
2. Clone the repository to a reasonably short path and run the toolchain-only check:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/android-preflight.ps1 -ToolchainOnly
```

3. Resolve any reported duplicate SDK/ADB authority before continuing. `ANDROID_SDK_ROOT`, `ANDROID_HOME`, PATH `adb.exe` and any running adb server must all agree on the same SDK.
4. Start exactly one emulator or connect one authorized device. If more than one is online, pass `-DeviceId <serial>`.
5. Install an approved dev/pilot artifact using the normal EAS/CI evidence path. Preflight does not create an APK.
6. For `pilot-local`, configure localhost transport:

```powershell
adb reverse tcp:8000 tcp:8000
adb reverse tcp:8001 tcp:8001
# optional when Metro must be reached through USB:
adb reverse tcp:8081 tcp:8081
```

7. Run the strict device/package/reverse check:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/android-preflight.ps1 -RequirePilotReverse
```

The strict check validates:
- Node/pnpm/JDK versions;
- canonical Android SDK and `adb.exe` path;
- stale/foreign adb processes and duplicate PATH authorities;
- exactly one selected Android target (or explicit `-DeviceId`);
- installed package identity `com.sport.athlete`;
- listeners on adb/Metro/backend/telemetry ports `5037/8081/8000/8001`;
- Metro ownership when port 8081 is already occupied;
- current `adb reverse` state;
- exact Git SHA and tool paths/versions.

Every external command is bounded by `-TimeoutSeconds` (default 15 s). Successful runs write a secret-free provenance JSON under ignored `artifacts/android-preflight/`; the raw adb serial is not recorded, only a short SHA-256-derived device identifier.

### Fast Refresh vs Apply Changes vs full native rebuild

| Change | Use |
|---|---|
| JS/TS screen, state, copy or styling only | **Fast Refresh** / reload from Metro. Do not rebuild native code. |
| Temporary hand-edited generated Android debug code while diagnosing a native problem | Android Studio **Apply Changes** may be used only as a local diagnostic. Generated `mobile/android/**` is not release authority and must not become the proof source. |
| Expo config plugin, `app.config.js`, native dependency, committed native/plugin path, package/runtime boundary or any other native-affecting input | Use a **full clean native rebuild/reinstall** through the approved exact-SHA proof path (Gumball broker / explicit release proof / EAS). |
| Unsure whether a change is native-affecting | Treat it as native-affecting and use the explicit proof path; do not broaden automatic PR/main APK builds. |

Before any runtime acceptance or Maestro session, run the strict preflight again if SDK/JDK/ADB/device/ports changed since the last proof.

---

## Environment variables (names only)

| Variable | Purpose |
|----------|---------|
| `EXPO_PUBLIC_API_URL` | Django REST API (prod/staging) |
| `EXPO_PUBLIC_TELEMETRY_URL` | FastAPI telemetry (Railway default) |
| `EXPO_PUBLIC_SOCIAL_LOGIN` | `true` shows Google and Facebook on the sign-in and registration screens. Off by default (unset or any other value). Read at build time, so a change needs a new build. Turn it on only when the server has `GOOGLE_CLIENT_ID` and `FACEBOOK_APP_ID`; without them its login address answers HTTP 501. |
| `EXPO_PUBLIC_OLD_LOOK` | `true` brings the old look of the app back. Off by default (unset or any other value): the app always has the new look, also when the old one was stored on the phone earlier. Read at build time. The variable goes away together with the old screens after the first good ride in the new look. |

Remote profiles read these from their selected EAS Environment (`development` / `preview` / `production`); local development may use a gitignored `.env`. `pilot-local` is the only profile that intentionally pins localhost endpoints in `eas.json`. **Do not** document production URL values in tables — use variable names only.

---

## Build and release (Mobile Lead)

### 1. Development

```bash
# from the monorepo root
pnpm install --frozen-lockfile
pnpm --dir mobile start
```

### 2. Preview / internal (EAS)

1. Log in with the pinned CLI: `pnpm --dir mobile dlx eas-cli@24.7.0 login`
2. Profile from `eas.json` (e.g. preview)
3. `pnpm --dir mobile build:preview:android` (or `pnpm --dir mobile build:preview:ios`)

### 2a. Windows local native diagnostic — not a release artifact

The canonical pilot/preview/production artifacts are the pinned **EAS profiles** above. A raw local Expo prebuild + Gradle compile is diagnostic only.

For Windows diagnosis:

```powershell
# monorepo root
. .\scripts\android-env.ps1
pnpm install --frozen-lockfile
pnpm --dir mobile build:diagnostic:android:windows
```

Policy:

- use a short workspace path when Windows/CMake/Ninja path pressure is observed;
- do not switch the monorepo to hoisted linking as a path-length workaround;
- do not treat a local Gradle APK as preview/production provenance;
- do not use ad-hoc `reactNativeArchitectures` overrides in release-grade instructions;
- an ABI-limited build is allowed only as an explicitly recorded emulator diagnostic;
- package/version/runtimeVersion release authority remains the repository SSOT + EAS profile + native provenance gate.

The historical `build:local:preview:android` script is a compatibility alias to the diagnostic command and must not be interpreted as an EAS preview build. New documentation and automation must use `build:diagnostic:android:windows`.

### 3. Production store

1. The product version has one source of truth: repository-root `version.json`.
2. Change it with `pnpm version:set -- <MAJOR.MINOR.PATCH> --prerelease <id>` (for example `dev` or `rc.1`), or omit `--prerelease` for a stable release.
3. Verify the contract with `pnpm version:check`. `mobile/app.config.js` reads only numeric `MAJOR.MINOR.PATCH` from the SSOT as the user-visible application version.
4. Run the platform-specific pinned scripts `pnpm --dir mobile build:prod:android` / `pnpm --dir mobile build:prod:ios`. EAS owns the native build identifiers of store builds (`android.versionCode` / `ios.buildNumber`) and auto-increments them for production builds.
5. Submit with the pinned CLI after QA, for example `pnpm --dir mobile dlx eas-cli@24.7.0 submit --platform android --profile production`.
6. A stable Git tag must be exactly `vMAJOR.MINOR.PATCH`, must match `version.json`, and is rejected while `prerelease` is non-empty.
7. **Gate:** [PRE_RELEASE_VERIFICATION.md](./PRE_RELEASE_VERIFICATION.md) + smoke API (`EXPO_PUBLIC_API_URL`).

Do not manually edit `versionCode`, `buildNumber`, `mobile/package.json`, `admin/package.json`, or the Expo version in `app.config.js`. The versioning contract owns those values; root `app.json` is no longer an Expo configuration source.

### Which number grows when

| Number | Where it comes from | When it grows |
|---|---|---|
| Version (`0.3.24`), also the `runtimeVersion` | `version.json`, through `version:set` | When the native part changes (list below) or with a new release |
| Build number (`android.versionCode`) | Driving APK: the run number of `driving-apk.yml`. Store: EAS | With every new APK, also when the version stays the same. Nobody types it in |
| Patch number (OTA) | The package, before it is signed (#560); `scripts/mobile_update_release.py` makes sure it grows | With every patch: 1, 2, 3… From 1 again after a new version. Changes neither the version nor the build number. Today always "none" |
| Short SHA | The commit of the code that runs | Changes with the code by itself |

All are in the app: Settings, section "About the app"; a tap copies e.g. `4VELO 0.3.14 (9) 7979510`, and with patch 2 `4VELO 0.3.14 (9.2) …`. The build number is always that of the installed APK, also when a patch runs. A build made without a number (e.g. a local one) shows only what it knows, and copies a patch in words: `4VELO 0.3.14 (patch 2) …`. The number and the SHA enter the config at build time (`MOBILE_BUILD_NUMBER`, `MOBILE_SOURCE_SHA`).

| Change | How it gets to the phone |
|---|---|
| `mobile/app.config.js`, a native package, `mobile/modules/**`, `mobile/plugins/**`, permissions, icon, splash screen, the version of Expo or React Native | Only a new APK and a higher version |
| JS/TS code alone, texts, images used by the screens | Today also a new APK, with the same version. Once OTA is on (#560), only these changes can go as a patch |

The driving APK has OTA off and its verification checks that. Versions 0.3.20, 0.3.21 and 0.3.22 also ship without OTA; OTA will be turned on in a later APK, together with the new ride screen ([D-010](../../product/DECISIONS.md), in Polish; #560). Turning it on changes `mobile/app.config.js`, so it needs a new APK and a higher version.

The app's part of OTA is already in the code (`mobile/src/updates/`), but with OTA off it checks, downloads and restarts nothing; only ending a ride after a crash works (below). Once it is on:

- By itself the app only checks whether there is a patch: at the start and after a return to the app, at most once an hour, never during a ride. Started by Android in the background (a ride to send, a GPS position) it does not ask; it asks once it is opened. Nothing covers the screen.
- "Install now" downloads the patch and restarts the app at once. It does not work during a ride, a pause, or while START or STOP is being done; the state of the ride is checked again right before the restart. START always works at once, also during a download: then the app does not restart, and the patch waits for a press after the ride. The only exception is the moment when the app is already restarting: START is then refused before a ride is created. For a request of a ride on its way (points, the ride's number, the route, the end) and for a renewal of the session the app waits at most 20 s, until the result is stored on the phone (`rideRequests.ts`). What only waits for the network or for a repetition holds nothing back. Sending a batch may take longer than 20 s; the ride is then kept safe not by this limit but by the fact that each of these requests can be repeated without a loss and without a second ride.
- Before downloading the app refuses a patch from another channel, without a number, or with a number not higher than the current one.
- The bar with the patch stands next to the main screens (`index.ts`), so it works before signing in and on the crash screen too.
- When the screens have crashed and a ride that was not ended lies on the phone, "End and save the ride" stands next to the bar; it is held like the usual "End". It works without the network, with nobody signed in, after a restart, and with OTA off. First it records the end of the ride on the phone, then it turns GPS off. The ride still belongs to the account that started it, and only that account sends it once it signs in. A paused ride, or one left by a sign-out, ends at the moment when recording ceased. The screen shows no route, distance or account. A failed write ends nothing: it can be tried again. The patch can be installed only after the ride has been ended.
- The same button is on the entry screens when nobody is signed in and a ride that was not ended lies on the phone. Above it a short note says that the ride may still be recording, that it need not be ended to sign in, and that once ended it is sent by the account that started it. "Ending the ride…" and a failed save stay visible on another entry screen.
- The crash screen shows a short code, e.g. `E-3F9A`, instead of a technical text. The same fault gives the same code; it is in the phone log too (`[APP] crash …`).
- Known limit: when Android closes the app during a ride, the library starts the newest patch that is already downloaded.

### Update server (#560)

The code is in `backend/core/mobile_updates.py`, off by default (`MOBILE_UPDATES_*` in the [configuration](../CONFIGURATION.md)). The server only hands out what was signed elsewhere: it has no key and no password, signs nothing and takes no files.

- `GET /api/mobile-updates/<channel>/manifest/`: the Expo protocol, version 1. The fix has to be for the same version of the app. A change of native code always raises the version, so a fix cannot reach an APK with another native part. Without a fix the answer is 204.
- `GET /api/mobile-updates/<channel>/assets/<sha256>/`: a file of a fix, under the hash of its content. Only files of the fix that is handed out now; others give 404.
- The server hands out the chosen fix only when it has the highest number and the latest date of all releases of that version in the channel. Going back to the code in the APK has no number, so only its date counts. Otherwise it answers 503, also when one of the releases cannot be read. This is checked with every answer, also when files are downloaded.
- Before handing a fix out the server checks its signature with the public certificate and the dates of that certificate, the channel, the version, the number of the fix, and that every file is there and matches its hash. It also refuses a package the phone would not take or would silently take in another way: a certificate without Digital Signature and Code Signing, a date in a form other than `2026-12-20T13:00:00.000Z`, a file without `fileExtension` (except the main code file, where it is not required) and a file whose `key` is not the MD5 of its content. MD5 is the key under which the build keeps the files inside the APK, so the phone does not download them again. SHA-256 guards the content. If anything is wrong it answers 503 and the reason is only in the log. The phone checks the signature and the hashes again.
- Going back to the code in the APK is a separate signed directive (`directive.json`). The channel and the version have to be in its signed `extra` part.
- The id of the installation and the text of the error, which the library sends in headers, are neither read nor stored by the server; they are not in reports to Sentry either.

#### Making and signing a fix

1. Run the workflow `mobile-update.yml` by hand from `main` and give the number of the fix. It builds no APK, signs nothing and releases nothing. It refuses when:
   - CI of the commit is not green;
   - the native part, the build settings (`EXPO_PUBLIC_*`, `EAS_BUILD_PROFILE` and the others in `driving-apk.yml`) or the public certificate differ from **any** APK of this version;
   - an APK of this version is missing from `mobile/released-code.json`;
   - the finished code fails the checks made on the code of an APK: each address in its role, no login bypass, Hermes;
   - the commit of the fix or of an APK holds a file `mobile/.env*` (other than `.example`), as it would change the settings outside the workflow;
   - something cannot be read or compared.
2. Download the encrypted file from the run and decrypt it: `python scripts/mobile_update_sign.py open <file.zip.cms> --keys <directory with the transport keys> --out <package.zip>`.
3. Sign it. Copy the SHA-256 from the summary of the run on GitHub, opened on a phone; the APK is the one the phones have:

```bash
python scripts/mobile_update_sign.py sign <package.zip> --sha256 <SHA-256> --apk <file.apk> --key <key.pem> --certificate <certificate.pem> --register <register> --out <directory>
```

Windows operators may use [Podpisz wydanie 4VELO](DRIVING_APK.md) for the encrypted package. The workflow accepts an optional `expected_sha` and includes public `manifest.json` metadata alongside ciphertext and checksum.

- The tool connects to nothing. It compares the hash of the package first and only then reads what is inside. It reads the update settings of the APK as the phone does and makes the same check as after the build of an APK. It refuses another host, version, setting, `keyid` or certificate than in the APK, a wrong UUID and a date not later than the build of the APK.
- Before it asks for the password it shows the commit, version, channel, number and hash. A key without a password is refused.
- **Before you type the password, check on GitHub on the phone:**
  - the run "Mobile update" with this SHA-256 is from the branch `main` and is green;
  - its commit is the same SHA, is on the list of commits of `main` and its CI is green.
- Every signature is written to the register before the result appears. The number and date have to be higher than in the earlier entries of the same version and channel, and the commits of the earlier fixes of the version have to be in `mobile/released-code.json`. The first time add `--new-register`. Keep a copy of the register outside the server too.
- Repeat a run that was broken off with the same package: the result is the same, without a second entry. When it left a directory `.new-*` among the results, the tool refuses: look at it and delete it, then repeat.
- It needs Python with Django and cryptography (versions in `backend/requirements.txt`) and `openssl` in `PATH`. It takes programs only from `PATH` (on Windows this needs Python 3.12); run it from the directory of the repository, not from the one with downloaded files. The key, the register and the result have to lie outside the repository.

When you change the settings in `driving-apk.yml`, change them in `mobile-update.yml` too; a test guards it. For now the workflow always refuses, because fixes are switched off in the configuration of the app.

#### Releasing and withdrawing a fix

A signed package (`manifest.json` or `directive.json`, `signature`, `assets/<sha256>`) is released by:

```bash
python scripts/mobile_update_release.py <package> --updates <MOBILE_UPDATES_DIR> --certificate <certificate.pem> --channel proby --version 0.4.0
```

- It makes the same checks as the server. It refuses a number not higher than the last one, a date not later or in the future, and a number above 1,000,000.
- The content of a release never changes: the tool deletes nothing and can only bring back exactly what was in the package. The name of a release holds the hash of its signed content, e.g. `r5-1a2b3c4d5e6f7081`. Do not change or delete it by hand either, and do not move the file `current` back: the server then answers 503, and once a release is deleted it does not know there was one.
- **Keep every package that was released, also outside the server.** When a run is broken off, or a power cut damages a release, run the tool again with the same package: it brings back missing and damaged files. Until then the server may answer 503. Putting an older release right does not change which one is handed out. When several are damaged, start with the newest.
- One run of the tool works at a time; a second one is refused. Always run it from the same system: Windows and WSL may not see each other's locks.
- Rights: the server only reads the directory, and only the person who releases writes there. Directories have 755, files 644; the tool sets this on what it creates. Without the right to read the server answers 503 and the reason is in the log.
- After every release ask the server for the manifest. It should be 200 with the new number in `patch`; after going back to the code in the APK, `rollBackToEmbedded`:

```bash
curl -sS -i -H 'expo-protocol-version: 1' -H 'expo-platform: android' -H 'expo-runtime-version: 0.4.0' https://<server address>/api/mobile-updates/proby/manifest/
```

- **Withdrawing a fix:** release the earlier code as a new package, with a higher number and a later date. When no. 5 is broken, the good code of no. 4 goes out as no. 6. Going back to the code in the APK (`directive.json`) needs a date later than all releases; the next fix after it still has a higher number. **This way back cannot be used yet:** the server takes it, but no tool makes and signs it.

Known limit: the phone refuses a fix of another channel or with a lower number only after downloading it, and at the next start the library picks the one with the latest date from what is downloaded. So when the server fails and hands out such a package signed with our key, the phone cannot defend itself: it runs at the next start. A package without our signature is always refused by the phone.

On the home server the directory and the certificate are mounted read-only and handing out is off. [HOME_LAB.md](HOME_LAB.md#fixes-of-the-app-ota) describes the settings and switching off with one command.

Still missing: a tool for the signed way back to the code in the APK and a limit of requests before it is opened beyond the private network.

### Compatibility of the ride store

A patch changes the code under a ride that is already on the phone, and withdrawing it changes the code back. So `mobile/__tests__/services/rideStoreCompat.test.ts` runs the code of the released APK and the present one in turn on the same store: during a ride, in a pause, after the end and after the app was closed at each write, also for rides started without a network (since 0.3.19). The result has to be the same as without a change of code. The test is in the mandatory GPS suite of CI.

`mobile/released-code.json` names the released code (name and commit). For a new APK and every released patch add the commit and keep the earlier ones. Remove an entry only when no phone runs that code any more. What older code does not know yet is said by `LACKS` in the test; a version without an entry has to know everything.

The rest of the phone memory is checked the same way, in both directions, by `phoneStoreCompat.test.tsx`: the GPS store and its key, the tokens and the account number, feedback reports that wait and drafts, the language, the look, closed notices and the map crash marker. A value only the other version knows must not stop the app.

Known and accepted effects of withdrawing a patch: at most one position is lost, an old first one that waited for a decision (#561). A position waiting after a gap in the recording is always recorded by older code, also a wrong one (#876). A ride without any other position stays on the phone as not sent. The length of a gap in the recording stays, but its time becomes unknown, so the gap tile gives no average (#565). When the change to 0.3.19 or older code comes in the first minute of a ride, before an accurate position, the distance of the ride leaves out the way before the change, on the server too (#824). When the distance from the phone differs from the recorded way by more than 15% (short rides), the server does not confirm such a ride automatically. Every point stays.

### Native runtime / appVersion boundary

Expo uses `runtimeVersion.policy = appVersion`. CI therefore fails closed when a change can alter the native runtime without moving the numeric `version.json.version` boundary.

A numeric appVersion bump is required when a PR changes:

- a direct native-sensitive mobile dependency such as Expo modules, React Native modules, Firebase native modules, MapLibre or Skia;
- the version, file or patch of a native package in `pnpm-lock.yaml`, also of an indirect one and one changed only through `overrides`;
- `patches/**`;
- `expo.autolinking` in `mobile/package.json`;
- `mobile/app.config.js`, or an added `app.config.ts`, `app.config.json`, `app.json`, `app.plugin.js` or `react-native.config.js`/`.ts`;
- the fonts built into the APK: `InstrumentSans-Regular.ttf` and `InstrumentSans-Bold.ttf` in `mobile/assets/fonts/`;
- committed `mobile/plugins/**`, `mobile/modules/**`, `mobile/android/**` or `mobile/ios/**` paths.

The new version has to be higher than the version of the base branch. When the gate names a change that is not in the pull request, the branch is behind its base: update it.

Pure JS/UI changes do not require a runtime bump merely because they change application code. Neither do packages without native code (such as axios or React Navigation), development tools and packages of the admin panel. Changing only `version.json.prerelease` also does not move the Expo runtime boundary; the numeric `version` must change.

The list of inputs and one fingerprint of the native part of a commit come from `scripts/mobile_native_fingerprint.py`, shared by this gate and the preparation of a package. It reads git objects, not the working files, so the result is the same on Windows and Linux. A package is native when its name says so or when it requires React Native or Expo; in doubt it counts. Autolinking reads `devDependencies` too, so a native module added only there counts as well.

The Mobile CI lane compares these rules with the installed packages (`--check-installed node_modules`). When a package with native code is not counted, the check is red: add it to `NATIVE_EXACT` or `NATIVE_PREFIXES`.

The blocking implementation is `scripts/validate_mobile_runtime_boundary.py` in the Mobile CI lane. It runs on pull requests and pushes, where a trusted base SHA exists; scheduled CI still exercises the unit contract without inventing a comparison base.

A patch works only in a package that Gradle compiles. An Expo package with `publication` in its `expo-module.config.json` comes as a ready AAR file, without the patch, until it is listed in `expo.autolinking.android.buildFromSource` (`mobile/package.json`). `expo-task-manager` needs `unimodules-app-loader` there too; `expo-modules-core` is always compiled. `headlessAppPatches.test.ts` guards it. `python scripts/driving_apk_verify.py apk-patches <file.apk>` checks a built APK: it looks in the compiled code for texts that only the patched code has. The driving APK build does it by itself; a new patch needs an entry in `PATCH_MARKERS`. A package added to `buildFromSource` is no Maven library any more, so take it off `scripts/compliance/licences/native/native.json`; its licence stays in the list of npm packages.

### Cost-aware Android native smoke

`.github/workflows/mobile-native-smoke.yml` keeps cheap routing for mobile/workspace changes, but **neither a routine PR nor an ordinary push/merge to `main` compiles an APK automatically**. A native-affecting diff may show that proof is needed, while the expensive `expo prebuild --clean` + Gradle work is deferred to an explicit exact-SHA proof.

When a PR really needs a native artifact, the preferred path is the Gumball Proof Broker:

```text
/gumball proof android-native-release
```

The `proof:android-native-release` label is equivalent. For an open PR, the broker resolves the current PR head; for an explicit trusted request on a merged PR, it binds GitHub's recorded `merge_commit_sha` and the PR base branch. Closed-unmerged PRs remain blocked, and automatic post-merge dispatch remains disabled. The broker rejects duplicate queued/running work and dispatches `mobile-native-smoke.yml` for that exact SHA with `release=true`. This makes `merge -> exact-SHA runtime/visual proof` a supported path without reopening the PR or creating a synthetic commit. Direct `workflow_dispatch` remains an operator fallback. Full / Release Validation explicitly requests the same heavyweight proof for nightly/release/tag/reusable runs. Status labels and result comments are bookkeeping only once the broker has resolved the authoritative proof outcome. A later GitHub API failure is reported as `WARN` and must not invalidate `DISPATCH`, `ALREADY_RUNNING`, reuse/rerun/defer or status-only results, nor create a duplicate heavyweight run for the same deterministic request id. Fresh dispatch and rerun API calls themselves remain fail-closed.

Pure JS/UI changes under `mobile/src/**`, mobile tests, docs/design, and other non-native changes remain covered by the normal quality lanes without Gradle. Ambiguous dependency/toolchain changes remain fail-closed in classification and may require an explicit proof; **they do not justify an automatic APK build on a PR or `main`**.

#### Native build proof gate (#657)

The CI job `Native build proof` compiles nothing. On a pull request with a native change it requires a successful **release** build of the exact head SHA; otherwise `Aggregate CI gate` is red. A pull request without native changes passes at once.

- **Native** means `is_mobile_native_affecting_path` in `scripts/plan_affected_tests.py`: `mobile/modules/**`, `mobile/plugins/**`, committed `android/`/`ios/`, the Expo and EAS config, the files built into the APK (icons, fonts, Google Services), patches, `package.json`, `mobile/package.json`, the pnpm lock and workspace files and `version.json`. Deleted and moved files count. `mobile/app.config.ts`, `mobile/app.plugin.js` and `mobile/react-native.config.js` are native too; `mobile/babel.config.js`, `mobile/metro.config.js` and `mobile/index.ts` are outside this gate.
- **Compared with** the default branch (merge base), not the pull request base: a pull request stacked on an unmerged native change needs a proof too. No common ancestor or a missing ref is red.
- **Proof** is a `workflow_dispatch` run of `mobile-native-smoke.yml` whose `manifest.json` names that SHA. It must run on `main`, or on the commit itself when the pull request does not change that workflow. A debug-only run (`release=false`) does not count. A successful build from `full-release.yml` is not accepted as proof either. A newer failed build of the same SHA, a debug one too, overrides an earlier successful one.
- **Refresh:** nothing reruns by itself. After the build run `gh run rerun <CI run id> --failed` or use "Re-run failed jobs". A new commit, also an update from `main`, needs a new build.
- **Artifact retention** is 7 days. A check that is already green stays green; a later rerun needs the build repeated with `gh run rerun <build run id>` (the broker reuses the old successful run).
- **Forks:** the broker does not build fork code. After review, push the same commit to a branch in this repository and build it there; the SHA is the same. Dependabot branches are in this repository, so the broker works.
- **Merge queue** is not used. `ci.yml` has no `merge_group` trigger, so a queue would need it and a proof for the queued SHA.

Do not force proof with an empty commit or by broadening a trigger. If an exact-SHA artifact has already been built and verified, reuse it instead of rebuilding the same SHA.

### Verification after build

| Check | Expected |
|-------|----------|
| App start | No crash on splash |
| Login/API | `EXPO_PUBLIC_API_URL` reachable |
| Telemetry | Points reach `EXPO_PUBLIC_TELEMETRY_URL` |
| Recovery | See § Test recovery |

---

## Client behavior (GPS/network)

| Mechanism | Description |
|-----------|-------------|
| **MMKV buffer** | GPS point buffer (up to 2000); overflow → `gps_buffer_overflow` |
| **Outbox** | Telemetry batches after failed upload; retry every 30 s |
| **START** | Location permission (“Allow all the time”) comes first, only then is the ride created on the server. A refusal leaves no ride behind, and the message says what to choose and where. The same goes for the location of the phone switched off (#911): the library would take the request without an error and never give a position. It is checked before the ride is created and again right before recording; the message has a button to the settings. **Resuming after a pause** asks the same, and refused, the ride stays paused and STOP works. An approximate location does not block, but the ride screen says that the route may not be recorded. No GPS signal and a phone that does not answer the check do not block. START still needs the server |
| **pending_session** | The START intent, saved before the POST. Another START of the same kind uses it and so gets the same ride even if only the answer was lost. Recovery does not turn it into a ride when nothing was recorded for it: it drops it |
| **NetInfo** | On online: `flushGpsUploadQueues()` |
| **Dead connection (Android)** | React Native sends its requests over one HTTP/2 connection, which may stop working without any sign when the network goes away. `HttpConnections.kt` in `mobile/modules/ride-notification` pings it every 20 s; without an answer the connection closes after 20–40 s and the next attempt opens a new one. It covers axios and fetch requests, not images, the map or WebSocket |
| **AppState** | Unsubscribes NetInfo in background; on `active` — flush + subscription while the background sync runs |
| **Sending with the screen off** | React Native stops its JS timers then, so during a ride the recording of a position starts the sending too: the point is stored on the phone first, then the sending starts and the recording does not wait for it. At most once in 2 minutes, one at a time and without repetitions; on the screen still every 30 s. A wait for a repetition ends when the screen goes off, and the batch goes back to the queue. When the answer with a renewed token was lost, the next attempt comes after 30 s already, because the server repeats it for a minute only. A request without an answer is ended by the time limit of Android's HTTP client, not by a JS timer |
| **After STOP** | STOP ends the background sync. If points or the finalization are still queued, the app repeats the delivery by itself and then finishes the ride; no reopening and no recovery button. The gap grows from 5 s to 5 min, coverage coming back or opening the app asks sooner (never closer than 5 s), `Retry-After` is respected. The same happens after a restart. On Android also without the app open (row below). Only the confirmed account that recorded the ride sends it |
| **Sending without the app open (Android)** | At STOP and whenever an ended ride waits in the queue, the `mobile/modules/ride-delivery` module asks Android to send it (WorkManager, `androidx.work`). Android runs it once the network is back, also with the screen off, after the app was killed and after the phone restarted. The app then starts without screens, confirms the session stored on the phone with the server and sends with the same code as on the screen, so points and the finalization are not duplicated when the app and Android send at the same time. A failed try comes back after 1, 2 and 5 min, then every 15 min; battery saving may delay it. Seven days after the first request without success it expires; a new ride does not move that date. Once it expired, a new request with a new date comes with the next STOP and with every start of the app, also one by the system without screens, e.g. after a phone restart. The request is dropped when nothing waits. Without a stored session or for another account nothing is sent. The library adds ordinary permissions to the APK that ask the user nothing (among them starting after a phone restart); there are no new consents |
| **Offline cache** | Ride history and city data belong to one account and are removed after 15 minutes and when its session ends |
| **GPX export** | "Export GPX" in the details of a ride gets the file from the server and opens the share window of the phone. The file is made only on request, in the cache of the app, and goes away at the next export, start of the app, sign-out or change of the account. Before the first file of an account the app says that it shows the exact route, where it starts and ends, and the times. The server keeps the times of the points for 30 days, so an older ride cannot be exported. No internet, a ride not fully sent and a ride without a route have their own messages |
| **Route from a GPX file** (on: `ROUTE_GUIDE_ENABLED`) | On Start: "Load a route (GPX)", its name and "Remove the route"; while a ride is open (of any account, also when its state cannot be read) there are no such buttons. On the ride screen a bar: what is left to the end, "You are off the route" and "Back on the route", with a vibration and, with the voice on, speech. Off the route: more than 50 m after taking off the accuracy, for 3 new positions in a row; back below 30 m; a position with unknown accuracy or worse than 50 m does not count. Silent on pause. The bar counts only with the app in front. Warnings with the screen off are still switched off (`ROUTE_GUIDE_BEHIND_ENABLED = false`, works only together with the first switch). Once on, the GPS task counts the same after a position is stored, the phone vibrates and shows one notification without a sound, a place or the name of the route; it goes when the app is opened. The same leaving is not told again when the screen comes on. It also warns after the session expired and in an app brought back without a screen, always by the route of the ride's owner. Battery saver and Do Not Disturb may silence the vibration. The map (only when it is on) draws the route under the line ridden; the camera does not follow it. When the session expires during a ride, the sign-in screen says that guidance comes back with the same account. The route stays on the phone, encrypted; signing out and another account remove it. Recording and sending rides are not touched. Not tried on a phone (#933) |
| **Feedback reports** | "Send feedback" in Settings and on the ride summary. A report is first saved on the phone in its own encrypted store (`feedback-encrypted-v1`, own key), then sent by itself to `POST /api/activities/beta-feedback/`. The gap between attempts grows up to 5 min, `Retry-After` is respected, and every attempt carries the same `report_id`. This queue is separate from the GPS one and sends nothing during a ride. A report leaves only from the confirmed account that wrote it; after sign-out it waits for that account, and is deleted after 30 days once another account uses the phone. A text not sent yet stays as a draft in the same store, one for each account, also after the app is killed or the session expires; the 30 days apply to it too. The diagnostics are not kept in the draft. They are the fields listed in [API](../../API.md), shown in full before sending, and can be switched off |
| **Launch recovery** | `recoverGpsDataOnLaunch()` — HUD banner |
| **Unsent points banner** | The button, vibration and voice are only for an ended ride that did not go out despite retries, also during the next ride. Points of the running ride are told only by the status bar, when the oldest waits for more than 90 s (three sending cycles); the app sends them by itself. What counts is the time of waiting on the phone, not the time of the GPS position: the first position may be from before the start. The wait goes on after the app is killed and after a clock change. Everything goes away by itself once sent |
| **GPS label in the HUD** | Whether the phone receives GPS now, regardless of sending. “Searching” after 30 s without a newer position accurate to 80 m. While standing still the app reads the last position known to the phone, and the speed with it, so after a few seconds it shows 0: with the app on the screen it asks after 1.5 s of silence, in the background after 10 s. When the phone has moved by more than 150 m and recording got nothing, the label does not say “GPS OK”. Until recording has got one position accurate to 80 m since START or a resume, a position known to the phone does not count: another app, e.g. navigation, may have ordered it (#912). Ordering again in the same process, e.g. after the account is confirmed, resets nothing here |
| **Where the distance starts** | Recording and ride time begin at START; distance and average begin at the first position accurate to 20 m or better (#701). Until then the distance is 0 and the way is held. With no such position 60 s after the first one (or a ride ended sooner) it is counted from the first. Exception: when the second position is already accurate it is counted from that one, even after those 60 s, as nothing is known in between. Every point is recorded and sent. The server accepts either way of counting in its distance check (an older app counts from the first position). The rule: `rideStartFix.ts` and `backend/activities/start_fix.py` |
| **Numbers in the notification (Android)** | Our own module `mobile/modules/ride-notification` writes the time, distance and speed into the notification of the GPS service, also on the lock screen. It creates no second notification or channel. Android counts the time; the distance and speed change with a new position, at most every 5 s. After 15 s without a new position the speed is “—”, after 60 s it says “No new positions since HH:MM”, also while standing. The age counts from the GPS time of the position, also on a phone with a wrong clock. During a pause and after STOP the notification disappears. Before GPS goes off the module finishes what it is writing and shows nothing more; the end of the ride waits for that at most 300 ms. The module only displays: without it, or after its failure, the usual text stays and recording goes on. Whether the lock screen hides the content depends on the phone settings |
| **Ride not being saved (Android, prototype)** | `RideSaving.kt` in the same module watches the saving without JS (#973). The `expo-location` patch numbers every delivery of positions to JS, and JS confirms the number of the delivery it has stored; later ones go on waiting. The module starts together with the process (`RideSavingStart`), so it also sees the deliveries of an app started without a screen. When a delivery has waited for 20 s of the phone being awake, or for 20 s with three of them there, a separate notification “4VELO: the ride is not being recorded” comes up once, on a channel of high importance, with a vibration (two pairs) and without a sound. The channel is made with the first such notification, also after an update from 0.3.23 (22), which did not have it; what the user sets for it later stays. The “Haptic Feedback” switch in the app does not cover it, the settings of the phone do. It goes when saving resumes, at a pause and at STOP. Working off what an earlier process left is saving too: while JS confirms a new delivery at least every 10 s, it does not come up. A missing GPS signal does not bring it up, and positions refused by the filter count as handled. **Without the permission for notifications, or with the channel switched off, nothing is visible**, only an entry in the log of the phone; Do Not Disturb may hide it. It does not work while the process is dead and Android has not started it again. An entry of the watching that the phone did not store is tried again with later positions; when the end of a ride cannot be stored, the file of the entry is removed, and an entry that stays all the same neither resumes nor shows anything by itself |
| **Fatal JS error in a ride (Android, prototype)** | React Native then leaves a white screen, and the recording may stop. While a ride is being recorded, `crashReload.ts` reloads JS (`reloadAppAsync` of `expo`, which downloads no fix): at most once in 10 minutes for the whole phone and 3 times in a ride. `RideRevival.kt` keeps the limit in a file outside of backups, counts by the clock since the phone started and stores it before the attempt; without a sure record there is no reload, and signing out does not reset it. The ride, its points and the queue stay; the screen shows Today with “Back to ride”. Only the next stored point of that ride counts as success. At a pause, without a ride, with the limit used up and, with OTA fixes on, for 10 s after the first screen (without a screen: after the code got ready) the previous handler gets the error (#973) |
| **Fatal JS error without a screen (Android, prototype)** | Without a screen Expo does not reload JS, and `expo-updates` ends the process as its last step; Android brings it back late or never. The `expo-updates` patch asks `RideRevival.kt` at that one place. The process stays only when a ride is going on for certain (the watching has a ride, and the GPS service is at work or a position of this stretch came to this process within the last minute) and there is no screen at all. JS then starts anew in the same process, within the same limit: the old one ends first, then the new one begins. A pause, STOP or sign-out meanwhile calls the start off, and a screen opened meanwhile starts JS by itself (one from before the end of the old JS is made anew, so that it does not stay white). With the limit used up the process lives and the watching shows “the ride is not being recorded”. In every other case, also without an answer in 1 s, all is as before. Taking back a faulty OTA fix is unchanged, also at the next error in the same process. It does not cover a native crash or a lack of memory (#973) |
| **Deliveries waiting for JS (Android, prototype)** | During a ride `RideDeliveries.kt` writes every delivery of positions to the disk before JS gets it (#973). It is a queue, not a second record of the ride: the next JS first takes the waiting deliveries from it in order, through the same filter, into the same ride and stretch, and only then the present one (at most 100 with each new delivery). It takes them 5 at a time and gives way in between, so that a touch and the screen do not wait; so does STOP, which takes all of them. Positions after the press of STOP are not a part of the ride: once its end is recorded the phone deletes them, and when STOP fails they go into the ride, which goes on. The press of STOP goes to the store before anything waits for it (`gps_pressed_stop`: the ride with its account, the stretch and both clocks). When JS or the process dies before the end is recorded, the next JS first ends that ride at the moment of the press and turns GPS off, also when another account or none is signed in; only the owner sends it. When the store does not take this note, STOP works without it. A delivery that after a restart of the phone cannot be told to be from before STOP stays encrypted on the phone, and the ride is noted as incomplete. Android waits 2 s at most for a delivery to be written and then gives it to JS as `late`: nobody knows yet whether it is kept. When a pause or STOP keeps JS from recording such a delivery, or one that was not kept, the ride is incomplete for the time being, with the number of the delivery (`doubts` in `ride_gaps`). That goes only when this very delivery has been recorded, or when its time proves that it came after STOP and the end is recorded; otherwise it stays. So a delivery from before STOP that is written only when the ride has been counted leaves a mark for good. A pause, a sign-out and a change of account take all of them at once, without breaks. When the filter refuses a position of a waiting delivery, the log has the number of the delivery and a code of the reason, without a place. JS confirms a delivery only when it is in the store of the ride; its file goes after a minute at the earliest, also after a pause and STOP, because a loss of power may take the store of JS back (when the process ended before that, a later one cleans up). A delivery taken for the second time is known by its number and by the place in it, stored together with the state of the ride. The files: `noBackupFilesDir/ride-deliveries`, outside of the backup, AES-256-GCM with a key of its own in the Android Keystore (it works with the screen locked), and the account, ride, stretch and number are sealed with them. Only the fields that JS uses are written; without a working key nothing is, and no place or account gets to the log. Up to 12,000 deliveries in a stretch (16 h with one every 5 s); a full queue takes no new ones and overwrites nothing. Only damage of the delivery itself or the death of JS while recording it uses up a try, never a failed write or a Keystore that refuses for a moment. A delivery that is damaged, was not accepted, or had JS die with it twice leaves its number alone: JS is told of the loss, marks the gap and notes with the ride on the phone for good that it is incomplete (`incomplete` in `ride_gaps`; History and the details of the ride then say “The recording may be incomplete”). So do all deliveries when the key is lost, that is when the Keystore certainly does not have it. While the Keystore does not answer, new deliveries wait behind the old ones, for a minute at most; then the ride goes on with a marked gap, noted as incomplete, and the old ones stay on the disk. Within the 30 days only a delivery that JS has confirmed is removed. Neither the end nor the beginning of a ride removes anything JS has not taken: after a pause and a sign-out the resume takes it (and is refused while the store takes no writes), and after STOP the ride is noted as incomplete and the files stay encrypted for up to 30 days. **Only the start of the next stretch or ride counts these 30 days**, so somebody who never rides again keeps them until the app is removed or its data cleared; the privacy policy and the DPIA have to cover it. The queue begins only when Android hands positions to the app, and when the system kills the process in the very moment a point is written, that one position may be lost |
| **Lost positions (Android)** | The app remembers the number of the last delivery it dealt with. When a number is missing (the delivery was not in the queue of the row above either), or a new process took the ride over, the way to the next position is marked as a gap (“not recorded”), however short, and is not added to the distance on the phone. **The server does not know of it**: it takes the distance of the ride from the phone, but checks it against its own track, where a gap begins at 90 s and 50 m. So it adds a shorter loss to that track, and when the difference is over 15% of the distance, the ride stays unverified although it is honest. A loss between the last stored position and STOP cannot be measured (#973) |
| **“Check GPS” before a ride** | The screen reads the location permission and whether it is precise, battery saving (Android) and the notification permission. For a problem it opens the phone settings, and when that fails it says where to look. No answer from the phone is “Could not be checked”, never “fine”. Steps for Xiaomi (also Redmi and POCO) and Samsung appear only on a phone of that brand. They and notifications on the lock screen are only advice, because the app cannot read them. At “Start recording” a calm note appears when the phone saves battery at the cost of 4VELO, refused the location or gives only an approximate one; it does not block the start. The notice that part of a ride waits to be sent neither appears nor gives up its place while the Start screen is open: when the ride has just been sent, an empty place stays, so that the buttons do not jump under the finger and a touch on “Start recording” does not land on “Back to Today” (#828). The next time the screen is opened it says what is true then. The answer to a “Send now” that worked takes exactly the place of that notice; the message that sending failed appears above the buttons and moves them |
| **Notification during a ride** | The text is in the language of the app: “4VELO: ride in progress”. After a change of the language during a ride the new text comes with the next start of GPS. The notification has its own channel of default importance, without sound or vibration, and shows on the lock screen (`expo-location` patch); the former silent channel is removed. Phone settings (the lock screen switch of the app, Do Not Disturb) may still hide it. At START the app asks to allow notifications when they are not allowed; a refusal does not stop the ride. |
| **Ride look** | The ride screen, pause and summary always have the new look (the old one only in a build with `EXPO_PUBLIC_OLD_LOOK`). A link to the ride opened without one says so and leads to Today. The ride screen has no map and no bottom bar during a ride, and uses dark colours at night (20–6). What the phone does not measure is “—”: speed without a GPS signal or during a pause, and heart rate (“No reading”). “End” has to be held for about 1 s: a permanent line under the buttons says so, and the button shows the progress. How long it was held is told by the times of the touch from the phone as well, so STOP works while the app is busy (#973). With a large text the speed stays visible and the message about unsent data is below it |
| **Fields and editor** | During a ride the screen draws the grid of fields from the layout stored on the phone (#719; constant `RIDE_GRID_ENABLED` in `mobile/src/ride/rideViews.ts`, on). The editor opens when a field is held for 0.6 s while standing or on pause, from “Set up ride screen” on pause, and from Settings → “Ride screen” (without a ride or on pause). The map is one of the fields (`RIDE_MAP_ENABLED` on): by default there are two screens, the second one with the map. “Simple ride screen” in Settings brings back the fixed fields, and the layout stays saved. A failure of the grid brings the fixed fields back until the end of the ride, also after a restart. Recording and sending do not depend on the grid |
| **Map on the ride screen** (on, constant `RIDE_MAP_ENABLED`) | A field of the grid, so it also needs `RIDE_GRID_ENABLED`. MapLibre is created only on the open screen with a map, with “Maps” on, the app in front, a position of this ride, STOP not pressed and the crash marker stored; otherwise the field says why. The position is a copy of what the screen has. The line is made of the points stored on the phone (`mobile/src/services/recordedTrail.ts`, the constant `RIDE_TRAIL_FROM_RECORDING`): after each position the GPS task calls its watchers (`recordedPositions.ts`), and this one reads the new points, so the way ridden behind a dark screen is on the map. It only reads; its error does not reach the recording, and the map then goes back to the line of the readings of the screen. The line is kept in memory only, in segments, for one ride of one account; it goes after STOP, on signing out and with another account. The map says when the recording has a gap and when the beginning of the line is missing (Android closed the app and the earlier points are already sent). “Near” 16, “Far” 15, no gestures, a dark style at night. Without a network the background and the line show. An error of the map leaves a text in the field, the grid and the ride buttons go on working. After the app closed with the map it is turned on by hand on a pause, and before the next ride also in Settings → Maps when there is certainly no open ride; after a second failure in one ride it stays off until that ride ends. The M6 trials on an emulator and on a phone: NOT RUN |
| **Brightness on the ride screen (Android)** | A round sun in the bottom row, also during a pause. Held for 0.9 s it grows into a belt with “Auto”, the percent and a knob; the finger drags on without lifting, and the belt hides 3 s after the last touch (not by itself with a screen reader). Opening alone changes nothing: the finger has to reach the knob. When the phone is on automatic brightness Android does not tell the level: the knob is then only an outline with no percent, at 80% by day and 30% at night, and it too waits for the finger; a touch on the track beside it changes nothing. A screen reader starts from the same levels. At least 25% by day and 10% at night. Only the 4VELO window changes, with no permission: `WRITE_SETTINGS` is blocked in `app.config.js`. The phone brightness returns after STOP, on leaving the ride screen, in the background and after an error; back on the same ride the chosen level is set again, and the next ride starts on “Auto”. After an app crash the phone brightness and “Auto” remain: the choice is kept in memory only. Without the `ExpoBrightness` module (an older APK) there is no sun; after a module error the sun is disabled. Recording, GPS and sending know nothing about brightness (#704) |
| **Vibrations instead of sounds** | The app plays no sounds of its own. Start and resume are one pulse, pause two, end three, and the warning two pairs: when a start, pause or resume fails, or an ended ride waits to be sent. Start, pause and resume vibrate only after the action has its result, not at the touch; the message is always on the screen. Voice cues are off by default; the switch in Settings turns them on, and an earlier choice stays. The “Haptic Feedback” switch silences these pulses too |
| **Ride summary** | A ride recorded on the phone is headed “Ride saved” with a small state: “Sent” only after the server confirmed it, otherwise “Waiting to be sent”; after a failed STOP and after a restart the earlier messages stay. “Share” is the main action, the way back is secondary. The distance, the part not recorded, the time, the climb and the standing come from the moment the end of the ride is recorded, not from the screen, which may be a few seconds older (#864). The new summary stops showing “waiting” by itself once the app has sent and finished the ride; no rewards are granted for such a ride. After a failed STOP the summary does not follow the sending, which could be about another ride. A ride found after a restart is shown without a distance, because it is not available then. A ride without movement (0 m) has a summary too: the time, the same word about sending and “The phone did not register any movement.”; it earns no rewards (#569) |
| **Elevation gain** | Counted on the phone from GPS altitude, only from accepted positions (`rideElevation.ts`). GPS altitude wanders by a few metres all the time, so it counts only after at least 30 m of way, smoothed along it, and a climb from 5 m up. A jump no road can have, a pause and a gap in the recording add nothing, and an unknown altitude (Android then gives 0) is passed over. A pause on the spot (up to 30 m) keeps the climb begun before it; a longer way during a pause and a gap in the recording begin the counting anew. After a pause on the spot the phone may read the altitude on another level: it compares 5 altitudes before the pause with 5 after it and moves the level only when they clearly differ, so one wrong altitude changes nothing. Changes of up to 3 m, and with a noisy altitude also larger ones, can still count as a climb. The thresholds are at the top of that file; they will be fitted to rides of a known climb. At STOP the phone records it in whole metres with the end of the ride and sends it to the server (`elevation_gain_m`); the summary and the ride details show that recorded number with "about", because GPS altitude is not exact. The ride screen shows it without that word. When an older version of the app counted a part of the ride, the counting failed, or the phone knew the altitude on less than 90% of the distance, there is no number: both screens show a dash and a screen reader says "no data". Rides saved earlier look the same in the details. None of this stops the recording, the STOP or the sending. The notification and the history do not show the elevation gain. The points and the GPX file keep the altitudes of the phone, so another app may count differently from them (#500, #638) |
| **Gap in the recording** | More than 90 s without a point and a move of more than 50 m plus the error of both positions. Time alone is not enough: while standing the phone is silent too, but the first point after it is near. The straight-line length is shown apart (“about 0.7 km not recorded”) in the summary, the history, the ride details and under the map in Discover, and is not in the distance, including the one sent to the server. The summary hints that the phone may have put the app to sleep, or that the GPS signal was lost, and leads to “Check GPS”. A pause is not a gap. A shorter gap is counted into the distance. The first position after a gap waits for the next accurate one, stored on the phone with the state of the ride: when the way between them is impossible by the limits of the filter, but possible from the last point before the gap, the waiting one is left out and the new one waits. In every other case, and at a pause, STOP or after a restart, it is recorded. Two wrong positions that agree still pass. When they come right after a true first one, that one is left out and the true ones after them are refused until the way back from the wrong ones is possible by the limits; the distance is then too long (an accepted limit: three positions do not tell which are wrong). The first position in a fast train may be left out; the gap then lasts until it slows down (#876). The ride screen shows the average only from 60 s of ride time and 200 m on, before that there is “—” (#701). The average also leaves out standing without a pause (lights, a rest): the time and the way of stretches of 10 s or more moving under 2.5 km/h; a silence still going on is taken off from 15 s. This covers slower walking too. The distance and the ride time shown do not change. The server and the ride details in History count the average over the whole ride time, standing included; the app labels it “Avg. with stops” (ride details, Trends, the share text without a picture). The average speed does not count the time of the gap, just as the distance does not count its way. When that time is not known (a ride from an older version, or a gap that may have begun before the start), there is “—” with the reason instead: “gap in recording” on the ride screen and a sentence next to the gap in the summary and the details. When the time of the gap is known, that sentence says the average does not count it (#565). Only the phone that recorded the ride knows the length and the time of the gap (`ride_gaps`, no coordinates): after a reinstall, on another phone and for older rides there is no information. The map and the server still join the points with a straight line (#497) |
| **Ride time and pauses** | At STOP the phone records the ride time from the screen, without the pauses, and sends it with the end of the ride (`ride_seconds` in `finalize-durable`). The server saves it in `duration` and marks that in `duration_without_pauses`; the start and the end stay as they are. So the summary, the details and the history show the same time and the same average. A value that is negative, longer than from the start to the end, or not a number is left out, and the ride still ends. A ride without this value (ended earlier, by an older app or on an older server) has the time from the start to the end: the app then says “may include pauses”, and “at least” next to the average. The same goes for a ride suspended by a sign-out and ended later. The server is deployed first, then the app (#617) |
| **Elevation gain on the server** | The phone may send the elevation gain with the end of the ride (`elevation_gain_m` in `finalize-durable`, in meters). The field is optional. The server saves it once, at the end of the ride: a repeated end neither changes nor clears it. A value that is negative, above 50,000 m, or not a number is left out, and the ride still ends. An empty field means "not known"; every ride saved earlier has it. The export of the account data has it too. Deploy the server first, then the app (#638) |
| **Phone clock set back** | A position carries the time of the phone clock. One position older than the last recorded point by more than 2 s is stale and is dropped; so is a position delivered again (the same raw time and place as one of the 20 latest recorded) and an older batch after a newer one. A clock set back (#696) is at least three positions in a row, each later than the one before, that came in at least two deliveries (one call of the position handler is one delivery, told apart by an explicit number, not by a time gap) and last as long by the clock nobody can set (`monotonicNowMs`: on Android `elapsedRealtime` from the native `RideNotification` module, which also counts the time the phone sleeps; `performance.now` without the module) as by their own times (the time of the newest position of consecutive deliveries is compared with the moment they were processed, so uneven batches, e.g. 5 and 15 s, do not matter; within 2 s or half of it) and last at least 1 s: a single batch delivered at once, even of 60 positions processed for longer than a second, is not one. With batches (screen off, background) at most two deliveries are lost: the one in which the clock was set back (its positions from the set-back on) and the next one, in which the run is recognised (the positions before it is recognised). Then the third is recorded with `segment_break`, and the times of it and of the following points are shifted so that they follow the last recorded point by as long as passed since it was taken (the moment the delivery was processed less the age of the position within the batch, so the length of a batch does not inflate the gap; `timeShiftS` in the filter state). The server sorts the route by time, so the raw set-back time would mix it up. The positions of the run before it is recognised are not recorded. The way from the last point, when longer than the error of both positions, is not in the distance but in the gap in the recording (`ride_gaps`). The time of that gap is known only if the last point was processed in the same run of the app and was no more than 3 s late by the phone clock; otherwise the gap is recorded with an unknown time (average “—”) and the time of the point is the last one plus 1 s. A pause and a resume keep the shift and the time of the last point (the way of the pause is not counted); if the clock was set back during the pause, the first point after the resume gets the time of the last one plus 1 s. The size of the set-back is kept in the local filter state (`backS`) and in the proof log `CLOCK_SET_BACK`; it is not sent to the server. The `expo-location` library is patched (`patches/expo-location@55.1.15.patch`, `LocationTaskConsumer.kt`) and built from source (`expo.autolinking.android.buildFromSource` in `mobile/package.json`), because the prebuilt AAR has the old conditions. The patch: (1) skips only a repeated position, not an older one (two places), (2) with the screen off or in the background measures the interval between positions with `elapsedRealtimeNanos`, not with the time of the position, which after a clock set back would be negative and hold the positions back from JS until the clock catches up. If the clock is later set forward again the shift stays, so the times of the points run ahead until the end of the ride The ride time, pauses and the end (`end_time`, `ride_seconds`) come from the ride's own clock (`rideClock.ts`): the start plus the time counted by the monotonic clock (`monotonicNowMs`), but only when the phone clock is behind it by more than 2 s; a clock that is ahead or about right is the truth. A set-back longer than the ride therefore gives neither `ride_seconds` 0 nor an end before the start (#772). The time counted is noted in the anchor of the ride (`ride_clock_anchor`, field `last`): when a new process opens the store, with every delivery of positions, at a pause and a resume, and every 30 s while the timers of the app run. A restart of the phone during the ride therefore does not lose the time before the last note (#875): when the clock of the boot reads less than in that note, all the time the phone has run since the restart is added. The kind of the clock and its value come from one reading; a reading of another clock, or of another run of the app without the native clock, adds nothing. The end of a ride is never before its start, also for a ride of 0.3.18, which has no anchor and is counted on the phone clock. Limits while the clock is set back (the time may be too short, never too long): (1) the time the phone was off cannot be counted; (2) when the phone has already run for longer than at the last note when the app is first opened after the restart, the restart is not recognised and as much time as the phone had run at that note is missing too (possible only when the phone was switched on shortly before the ride); (3) a rider who stands with the screen off gets no positions and no notes, so a restart then loses the stop since the last position; (4) when the phone restarted with the right clock and the clock was set back only later, the time the phone was off is missing. The stops (`stoppedS`) are counted on the phone clock, as the times of the points are, and the start of a pause is kept on both clocks (`pausedAtMs` on the ride's, `pausedWallMs` on the phone's) so that a pause does not add the set-back time to the stops. An end before the start from an older app is saved by the server as the start (#875). |
| **Position from before the start** | The phone may open a ride with an old position it remembers; the same after a resume. The first position older than the start or resume by more than 10 s waits in the store of the phone together with the ride, without a number. The next one decides; in the first 5 s after the start or resume a second position that is also older than it by more than 10 s neither decides nor is recorded (two remembered ones in a row, or one twice with a newer time, #701): the phone clock cannot be fast by more than its delay, so what the first one is older beyond that and beyond 10 s is true, and it is left out. In every other case it is recorded: both are late, the ride ends, the account changes, the app was started anew or somebody changed the clock. During a pause or after sign-out it keeps waiting with the ride, until a resume, STOP or a new ride. In the first 5 s a position with the same coordinates as the held one (the remembered position handed over again with a new time) does not decide either. When the clock was set back by more than 5 s while it waited (#899), a position with an earlier time than the held one decides too: the held one is recorded and the ride goes on from the next one, as after a pause, so the way between them, when longer than the error of both, is neither in the distance nor in the gap. Without a clock set back, also after the phone slept, an earlier position decides nothing. After the app is started anew the clock of the start is not known: any earlier position records the held one, and after a set-back smaller than the age of the old position the way from it may be counted. The `expo-location` patch no longer substitutes the “last known location” (`lastLocation`) when the system gave no result, because it may be from before the start |
| **Ride without a single point** | The server ends a ride without points only when the phone says so (`no_points: true` in `finalize-durable`), and only when it has no point and no receipt of that ride itself; otherwise it refuses (409 `points_exist`). Without the field it answers as before, so older apps work without changes. The phone first asks as always and adds the field only after a 409, when it is sure: no number was given to a point, the note about the numbers is readable and the distance is 0. Such a ride left by an older version ends by itself after the update. A phone that lost points it had numbered does not say so, and the ride stays open. One extreme case is left: when the phone loses power before the first point and its number are written for good, nothing on it tells of that point, so the ride ends as one without points. Deploy the server first, then the app (#443) |
| **Ride numbered only on the phone** (#788) | A ride may have a local, negative number before the server numbers it (#796: when the server cannot be asked (no network, a limit, a 5xx outage, or an account signed in only offline) Start begins the ride on the phone; a refusal of the server (4xx) is still a refusal and no ride starts; only for the account that is signed in right now and was confirmed before; the start intent stored by the failed Start is removed because the table `ride_server_ids` holds the same request, and the ride of the phone for the same ride (type, event) takes over its `start_time` and `client_request_id` (the server may have made it already); when the recording of a ride with a number of the phone did not begin (GPS refused, the account changed) and it has no point, no end is queued for it (an empty end would make an empty ride on the server), and its recording state and the row of its number are removed; a row that already has a number from the server stays and its end is queued and, as the ride has no point, the server closes it when the phone says so (`no_points`, #443); the recovery, at the start of the app and after every confirmation of the account, sweeps the rows a cut-short start of an earlier run left, and leaves the rows of this run, a START that is going on and a ride that is recording or paused; so no empty ride appears when the network is back and it does not count as waiting for a number; an intent older than 6 hours is dropped and does not hold the next START to its old date (the ride may already exist on the server); a ride without a number shows on the GPS screen ("waits for its number from the server") and History never opens a ride with a local number; when the network returns the first sending of points, the end or the route numbers the ride, also from WorkManager). Everything stored for the ride (points, queue, state, gaps in the recording) stays under the local number; the durable table `ride_server_ids` (`rideIds.ts`) holds the request that creates its session (type, `start_time`, event, `client_request_id`, owner) and the server's number once there is one. The server's number is asked for only where something leaves the phone: before a batch of points (points and their `idempotency_key` go with the server's number, what is stored on the phone does not change), before `finalize-durable` and the route PATCH. Creating the session is one at a time and idempotent (the server returns the same ride for the same `client_request_id`, made at START and stored with the ride (#806); a ride started by an older version has none and is repeated without it, and the server knows it by its `start_time`; after going back to a version that does not know the id, repeating a ride whose server number was not stored may make it on the server a second time), so a lost answer, a restart of the app or sending at once from the app and WorkManager make no second ride and no second point. Only the signed-in owner of the ride creates its session; another account's ride waits. Without a network nothing leaves, and STOP records the end and waits. The gap in the recording of a ride is found also by the server's number. The server's number is accepted only when the answer has the same `start_time` as the request and no other local ride of the phone has that number; otherwise the ride keeps waiting (the server in burst mode used to hand back an open ride without comparing; now it does so only for a start with the same `start_time`, also in the queue after a 429). A refusal by the server (4xx other than 408/429) is stored with the ride and reported, and the question is repeated hourly, and after five refusals once a day and right after an app update (it never stops; 401 is the sign-in, not a refusal, and is not counted); only the rider's "Send now" (not the background delivery) resets the count; a wait longer than a day (a clock set back) does not hold the question; the GPS screen shows the number of refused rides; `Retry-After` holds every sender. An unreadable `ride_server_ids` table is set aside (one copy `ride_server_ids_unreadable[_1|_2]`, at most three, no repeats, none overwritten) only just before a fresh table is written for a new ride, not on a read; rides of the damaged table lose their link to a number (their points stay on the phone and do not leave on their own); without an active owner, or when the table cannot be written, no ride is made on the phone and START fails; on a write error the app shows "Could not start ride". Only the signed-in owner of a ride may get its number; a change of account while the session is created discards the answer. Rows of rides the server has finished are cut to the newest 200. The server deletes points older than 30 days: a ride left unsent longer loses them on the server |
| **Two STOPs at once** | A second STOP of the same ride before the first one ends gets the result of the first: the ride and the rewards count once. After an error STOP can be pressed again |
| **STOP in progress or failed** | From the press until the result the screen shows “Ending the ride…”, tells a screen reader and blocks the buttons. The end of the ride is stored on the phone at once, and STOP waits for the sending 1.5 s at most: then the summary is shown from what is in the phone, and the same sending goes on in the background; when it ends, the ride counts towards progress and quests. “Send now” waits for it instead of starting another one (#658). If STOP failed before the ride was ended on the phone, the ride stays on the screen and can be ended again without a restart. If STOP was already recorded, the ride is over: GPS goes off and the app keeps trying to send it by itself, which the summary says. While the phone storage cannot be read, the screen shows no speed and no “GPS OK”, and the ride goes on. A failed pause or resume is said under the buttons until the next attempt |
| **Account and ride** | Session expiry and signing in again to the same account close delivery and the ride screen, but recording on the phone continues. Signing out or signing in to another account pauses the ride; it waits for its owner. “Logout” in Settings always asks first. When a ride of this account is being recorded or is paused, it warns only about that ride; otherwise, when ended rides wait, it gives their number from the queue (read only, when the window opens). When the store on the phone cannot be read, the window says nothing about rides and signing out still works |
| **Process killed during a ride (Android)** | The system may bring the app back in the background by itself, and recording goes on in the same ride. When opened, the app starts the same location task again, because the GPS notification and service may start only from the screen; until then Android may report positions less often. An app brought back in the background deliberately leaves one task event unfinished, because `expo-task-manager` would close it 2 s after the last one (a white screen, or recording without new points, #493). The same goes for an app started in the background to send a ride, also when somebody opens it meanwhile (#910) |
| **Opening the app while Android hands over an event** (#910) | The upload of an unsent ride or a GPS position may come before JS is loaded. The library then takes the app for one running in the background and closes it 2 s after the event is handled. The patches of `expo-modules-core` and `expo-task-manager` close JS only when no screen exists. With a screen, JS and the receiver of events stay, and the state is the same as after an ordinary opening; without the patches every later position was lost. The screens are counted from `Application.onCreate`. The log shows it under `AppScreens`, `HeadlessAppLoader` and `TaskService`, without positions. |
| **Start without coverage, no ride in progress** | The last signed-in account stays signed in also when it cannot be checked: at once without a network, after 10 s when the server does not answer. Today opens, says that a stopped ride waits to be sent, and the app confirms the account by itself later, as below. Until then the app does not send rides, reports or the notification token by itself (choosing a city in unfinished first steps sends a profile change: the rider does that). A new ride can be started also without the internet: see the row "Ride numbered only on the phone". A refusal (400/401) ends in the login screen. The login screen also stays when no account is remembered, or when a ride of another account is being recorded (#673) |
| **Restart without coverage during a ride** | When the account cannot be checked (no network, timeout, 429, 5xx), the app opens the ride screen of the last signed-in account with pause, resume and STOP. Only the account id is remembered, in the secure store with the tokens; without a match with the ride's owner the login screen stays. Nothing is sent until the server confirms the account; the app retries by itself (5 s up to 60 s, `Retry-After` respected) and then delivers what is pending. A refusal (400/401) ends in the login screen |

MMKV diagram and keys: [DATA_RESILIENCE.md](../../DATA_RESILIENCE.md).

---

## Files (implementation)

| File | Role |
|------|------|
| `GpsSyncManager.ts` | Background task, upload, recovery, NetInfo |
| `gpsSyncStorage.ts` | MMKV keys, buffer, outbox |
| `rideSessionService.ts` | Django activity session |
| `App.tsx` | App shell; delegates to `src/app/useRideLifecycle.ts` |

---

## E2E (Maestro)

| Step | Command |
|------|---------|
| Install deps (monorepo root) | `pnpm install --frozen-lockfile` |
| Install Maestro CLI (once) | `pnpm mobile:install-maestro` (root) or `pnpm --dir mobile install:maestro` |
| Dev build on device/emulator | `pnpm --dir mobile build:dev:android` (EAS development client) |
| Run all flows | `pnpm mobile:test:e2e` (root) or `pnpm --dir mobile test:e2e` |
| Single flow | `pnpm --dir mobile test:e2e:auth` |

Flows live in `mobile/.maestro/flows/`. Requires **Java 17+**, **adb** (Android SDK platform-tools), and an online emulator/device with `com.sport.athlete` installed.

For `ride-lifecycle.yaml`, set env vars `E2E_EMAIL` and `E2E_PASSWORD` before running Maestro.

---

## Test recovery (QA / Mobile Lead)

1. Enable `[GPS]` logs in Metro — recovery logs buffer/outbox size.
2. Airplane mode → off → outbox should drain.
3. Kill app while riding → restart → recovery banner / resume route.

---

## Troubleshooting

| Symptom | Likely cause | Action |
|---------|--------------|--------|
| No GPS upload | Bad `EXPO_PUBLIC_TELEMETRY_URL` / CORS | Check EAS env; [TROUBLESHOOTING.md](../TROUBLESHOOTING.md) |
| Session does not start | API down / auth | `EXPO_PUBLIC_API_URL`, token |
| Recovery banner persists | Large outbox | Dev: clear MMKV; prod: wait for flush + network |
| `gps_buffer_overflow` | >2000 points in buffer | Restore network + flush; shorten offline ride |
| EAS build fail | Credentials / profiles | `pnpm --dir mobile dlx eas-cli@24.7.0 credentials`, build log |

---

## Rollback release (Release Manager)

1. Store: pause rollout % or rollback in store console.
2. EAS: rebuild previous git tag with the pinned `pnpm --dir mobile build:prod:*` scripts.
3. API: if breaking change — rollback backend per [DEPLOYMENT.md](../DEPLOYMENT.md).

---

## Related

- [MOBILE_BACKGROUND_TRACKING_MIGRATION.md](./MOBILE_BACKGROUND_TRACKING_MIGRATION.md) — background tracking migration (Android/iOS, KPI, escalation)
- [DATA_RESILIENCE.md](../../DATA_RESILIENCE.md)
- [ADR-005](../../adr/005-telemetry-tracking.md)
- [TROUBLESHOOTING.md](../TROUBLESHOOTING.md)
- [OPERATIONS_INDEX.md](./OPERATIONS_INDEX.md)
- [../admin/P0_SMOKE_CHECKLIST.md](../../admin/P0_SMOKE_CHECKLIST.md) (admin smoke; not run on device)
