# Real GPS isolated Android test (separate from T76/T84 canonical proof)

Not a release, not an OTA, not a physical PASS. Do not run until the exact integrated core and a single build are approved. Never use the normal acceptance harness on an installed real-user package: it installs `com.sport.athlete` and clears it. This profile must remain off by default and is intentionally not wired to existing CI.

## Build-only inputs

On a clean revision incorporating this build metadata, use a test-only signer and the following exact environment (no real user credentials, no production secrets):

```
EAS_BUILD_PROFILE=pilot-local
MOBILE_RUNTIME_ACCEPTANCE=true
MOBILE_ISOLATED_GPS_TEST=true
MOBILE_SOURCE_SHA=<full build revision>
EXPO_PUBLIC_API_URL=http://localhost:8000
EXPO_PUBLIC_TELEMETRY_URL=http://localhost:8001
EXPO_PUBLIC_ENABLE_FIREBASE=false
EXPO_PUBLIC_SOCIAL_LOGIN=false
EXPO_PUBLIC_VISION_FIXTURES=false
EXPO_PUBLIC_TELEMETRY_WS_INGEST=false
```

All E2E flags must be absent or disabled; credential fields must be absent from resolved public config. Social login is disabled to avoid external OAuth; no injected GPS or visual data. Resolve public Expo config and verify `4VELO TEST`, package `com.sport.athlete.test`, scheme `fourvelo-test`, updates disabled. Run existing generated-native provenance check if it accepts this identity without relaxing canonical checks; otherwise add separate narrow validator. Verify actual generated Android package and OTA manifest before compiling. Compare core tree to the reviewed integrated commit (all runtime code unchanged, only build/test files); record the actual build revision separately. Do not dispatch the existing hosted workflow unmodified: it forces fixture mode and canonical package. Any future one-shot hosted build needs explicit cost/scope approval, reachable source revision and separate artifact contract. Do not sign with production key.

## Offline evidence preflight

A future builder writes `manifest.json` with sourceHeadSha, builtGitSha, coreTreeSha, apkSha256, resolvedConfigSha256, packageId, buildProfile, isolatedGpsTest, updatesEnabled, visionFixtures, runtimeAcceptance, firebaseEnabled, e2eAutoLogin, apiUrl, telemetryUrl. Booleans must be genuine JSON booleans. Include original resolved public Expo config as a hashed file. Use the actual audited build SHA/core tree and independently known test-key fingerprint:

```
python scripts/verify_isolated_gps_apk.py --apk <apk> --manifest <manifest.json> --resolved-config <expo-public.json> --aapt <aapt> --apksigner <apksigner> --source-sha <build-sha> --core-tree <reviewed-core-tree> --test-cert-sha256 <approved-test-key-sha256>
```

This wrapper performs no ADB/installation/device action. It checks declared metadata, its file hashes, actual APK package and signer; it does not prove runtime flags embedded in the binary or trust self-attestation alone. Independent native manifest and bundle inspection, exact source/build provenance, and confirmed isolated local test-server routing remain required before any install. Do not use this proof to mark T76/T84 closed.

## Device session (not automated here)

Require one authorized test handset, verify current package listing without touching normal `com.sport.athlete`, and verify the actual installed test APK hash. Before any authorized test-only installation, inspect APK identity/signature and device package inventory, use dedicated synthetic A/B accounts and isolated backend/database with no production routing; set separately authorized adb reverse to those local services, not any live server. Never clear/uninstall/overwrite the real package. If a prior test package is already installed, preserve it until separate disposition is agreed. No native test was performed during preparation.
