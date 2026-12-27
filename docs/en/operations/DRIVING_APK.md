# Driving APK (Adam test only)
| | |
|--|--|
| **Status** | Active |
| **Owner role** | Platform maintainer |
| **Last reviewed** | 2026-12-27 |
| **Audience** | Operator |
| **lang** | en |
| **translation** | [Polski](../../pl/operations/DRIVING_APK.md) |
| **translation_status** | reviewed |
| **translation_reviewed** | 2026-12-27 |
| **canonical_path** | docs/en/operations/DRIVING_APK.md |

---

Manual GitHub Actions workflow `.github/workflows/driving-apk.yml` that builds a **release APK for a test ride** against a private HTTPS backend (e.g. [Tailscale Serve](./HOME_LAB.md) on the test computer). It never runs on push, pull request or schedule, does not use EAS, and leaves `pilot-local`, preview and production profiles unchanged. Test data only. The workflow accepts only optional `expected_sha` and only `contents: read`; retention is 3 days.

<!-- GUI -->
## Sign a 4VELO release on Windows

1. Verify the trusted ZIP digest independently and extract the entire folder privately. Double-click “Podpisz wydanie 4VELO.exe”. “Demo bez nośnika” runs F4–F11 with a synthetic APK and an ephemeral key.
2. For the December 26 rehearsal restart into the isolated podpis account without GitHub credentials, agents, remote access or network. Choose “Próba OTA”. Type the SHA-256 of paczka.zip from the phone and the trial key fingerprint from the card; the app does not show them first. Insert only the rehearsal drive when prompted. F4 and F5 must reject a bad digest and password. Enter the correct password for F6. Wait for F11 and “PRÓBA UDANA”. Remove the key before reconnecting. The app does not change services or networking.
3. After the workflows land, use the online account with GitHub CLI under Program Files and contents read and Actions dispatch permissions. Disconnect drives, select “Zbuduj”, confirm main and after success choose “Pobierz” for the same main and provide the /runs/ ID. A download may take up to 30 minutes. Write down the plaintext SHA-256 on the phone from the run summary in Actions; the app does not show it. Keep one encrypted ZIP in Public\Documents\4velo-wydania. The current APK disables OTA, so the OTA workflow will refuse the build.
4. Offline on podpis choose “Sprawdź i podpisz wydanie”. Verify the successful run, CI, revision and version on the phone. Type the plaintext digest from the phone; only then does the app show it. Enter the key password. Output goes to Wynik-4VELO under the profile. Preserve and back up the register. Unplug the drive. Upload is disabled.
5. First OTA signature of a key: without ota-rejestr.jsonl the app asks you to type the whole OTA certificate fingerprint from the card and only then creates the register. If the key has signed anything before, cancel and restore a copy of the register. The app refuses a new register when it sees a trace of a signature: ota-used.txt next to the key on the drive (it records the certificate fingerprint there after a successful signature) or a folder in Wynik-4VELO. A signature from the command line (mobile_update_sign.py) does not write that file. An empty register also means stop.

The rehearsal expects app.apk, paczka.zip and paczka2.zip in Public\Documents\4velo-ota, ota-cert.pem under the profile in 4VELO-OTA, no register, and 4VELO-OTA\ota-key.pem on the drive. Use the approved Git for Windows OpenSSL. Trial output is temporary.
For releases the private 4VELO-OTA directory requires distinct ota-cert.pem and signing-cert.pem with independently approved OTA.sha256 and APK.sha256, plus decrypt-cert.pem and decrypt-key.pem. OTA also needs the signed app.apk. Use encrypted PEM keys on removable media in 4VELO-OTA\ota-key.pem or 4VELO-APK\signing-key.pem. Only an APK with applicationId com.sport.athlete is signed. APK requires Microsoft JDK 17.0.18.8-hotspot. Stop on any mismatch. Never copy production keys for rehearsal.
<!-- GUI -->

## Building the signing app

After the merge, in PowerShell 7, from a clean checkout at the merged commit. The script refuses a commit that is not on `main`, and a script that differs from the one of that commit. It needs Python 3.12.10 (64-bit), Android build-tools 36.0.0, the JDK and Git for Windows named above, and the network (git, pip). Dependencies go into its own venv with [pinned hashes](../../../scripts/release_gui_requirements.txt).

```powershell
pwsh -File scripts\build_release_gui.ps1 -SourceSha <40 characters> -Python <python.exe> `
    -BuildTools <build-tools\36.0.0> -Destination <new folder>
```

The new folder gets `4VELO-podpis-<12 characters>.zip` and `SHA256SUMS.txt` with the sums of the ZIP and of the EXE. Write them down on the phone. Compare the sum of the ZIP (`Get-FileHash`) before extracting it; the sum of the EXE alone does not cover the rest of the folder. At the end of the build the finished EXE runs the F4–F11 demo and the bundled `zipalign` and `apksigner` with a one-use key.

## One-time setup (repository secrets)

| Secret | Content | Rule (checked before any build; a missing secret fails the run) |
|---|---|---|
| `DRIVING_APK_API_URL` | backend origin, e.g. `https://<host>.<tailnet>.ts.net` | exactly the canonical form `https://<lowercase-name>[:port]` (no trailing dot or slash, no upper case, no spaces/newline: anything the validator would rewrite is rejected); `https`, unambiguous ASCII DNS name; no IP in any notation (`127.2`, `2130706433`, `0x7f.1`), no `%`-escapes, no non-ASCII/punycode, no `localhost` / `.local` / `.internal` / `.lan` / `.home`, no credentials, path, query |
| `DRIVING_APK_TELEMETRY_URL` | telemetry origin, e.g. `https://<host>.<tailnet>.ts.net:8443` | same rules. Telemetry is required: points and ride finalization go through it |
| `DRIVING_APK_ENCRYPTION_CERT` | **public** certificate (PEM) of the transport key | RSA >= 3072, not expired; a private key is rejected |

Error messages never reveal an address. The same ambiguity rules are enforced in `scripts/driving_apk_inputs.py`, `scripts/driving_apk_verify.py` and `mobile/app.config.js` (checked after WHATWG normalization, as the client sees the host).

Generate the keys **on the test server (4velo-home), never in GitHub**:

```bash
sudo apt install -y openssl
# Android build-tools EXACTLY 36.0.0 (the version Gradle uses; apksigner 37 prints another layout)
sdkmanager "build-tools;36.0.0" && export ANDROID_HOME="$HOME/Android/Sdk"
python3 scripts/driving_apk_local.py init-keys
```

This creates `~/.4velo-driving-apk-keys/` (mode 700) with a transport pair (`decrypt-key`) and the owner's signing pair (`signing-key`); it prints only fingerprints. `--keys` and `--out` inside the repository are refused.

**Before setting or changing the secrets**, check on the server that the two addresses are not swapped (no check inside the build can detect two swapped secrets, because the build's expectation comes from the same secrets):

```bash
DRIVING_APK_API_URL=... DRIVING_APK_TELEMETRY_URL=... python3 scripts/driving_apk_local.py check-endpoints
```

It verifies that the backend address answers the public `/api/users/tenants/public/` with a JSON list (the shape of the backend; `/health/` is deliberately not published by Serve) and the telemetry address answers `/api/telemetry/health`, and that neither answers like the other service; it prints no address (needs Serve to be on). Paste `decrypt-cert.pem` (public certificate; **never** `decrypt-key.pem`) into the secret `DRIVING_APK_ENCRYPTION_CERT`. Private keys never leave the server.

## Run

GitHub -> Actions -> *Driving APK (Adam test only, encrypted)* -> Run workflow. The workflow runs **only from `main`** (it fails at the first step otherwise) and needs Android build-tools 36.0.0 on the runner (checked before the build starts). The build:

1. validates the three secrets before installing anything;
2. checks the generated project and **the built APK**: merged manifest has no cleartext / `networkSecurityConfig`; the patches of the libraries are in the compiled code; the Hermes bundle really routes the backend address to the API client and the telemetry address to the telemetry client (a mismatch fails the build. Every client reads its address from one shared value (`apiBaseUrl.ts`, `gpsTelemetryUrl.ts`; enforced by `scripts/driving_apk_sources.py`) that the probes `API_ENDPOINT_ROLE_PROBE` / `TELEMETRY_ENDPOINT_ROLE_PROBE` describe. Swapping the **values of the two secrets** is not detected by any check in the build; use `check-endpoints` above);
3. encrypts the APK with `openssl cms` to the public certificate. A plain APK is never an artifact (the step fails if one is present).

Result: artifact `4velo-ADAM-TEST-ONLY-ENCRYPTED-<full SHA>` (3 days): `*.apk.cms`, `SHA256SUMS`, `manifest.json` (no endpoints). The run summary shows the **plain APK SHA-256**.

## Final signature (on 4velo-home)

Download the artifact to the server and run:

```bash
python3 scripts/driving_apk_local.py sign 4velo-ADAM-TEST-ONLY-<sha12>.apk.cms --sha256 <plain APK SHA-256 from the run summary> --out ~/apk-out
```

The script decrypts, compares SHA-256 with the run summary, strips the intermediate signature, runs `zipalign`, signs with the owner's key (never in GitHub) and verifies that the result is signed by it and **not** by a debug key (v2/v3 verified). A leftover `.idsig` file is removed. The output is `4velo-ADAM-<sha12>.apk`. Transfer it to the phone yourself (e.g. over the tailnet).

Authenticity rests on the SHA-256 shown in the public run summary and on trusting the repository's Actions; the artifact itself is readable only with the server's private key.

## Is the host name visible?

The repository and Actions are public. Secrets are masked in logs (the exact value and the host forms derived from it). Not avoidable: the host name is embedded in the APK (which is encrypted in the artifact), and with Tailscale HTTPS the `*.ts.net` name is public in certificate-transparency logs. Reachability stays private (tailnet only). Choose a neutral machine name.

## Updates over an existing install

The owner's key is fixed, so a newer APK installs **over** the old one and keeps unsent rides (do not uninstall first). The build number (`versionCode`) is the run number of `driving-apk.yml`, so every later APK has a higher one. Builds before #555 had `1`, so a new one installs over them too. Install-over was **not tested on a device (NOT RUN)**.

Android does not install an APK with a lower number over a higher one. To go back to earlier code, revert the change on `main` and build a new APK. A re-run of the same run keeps its number and SHA. Do not rename `driving-apk.yml`: GitHub would count from 1 again and the new APK would not install over the old one. The build checks the number in the config and in the finished APK; it is also in the run summary, `manifest.json` and the app (Settings, "About the app").

Keep a backup of `signing-key`: if lost, the app must be reinstalled.

## Test ride 0.3.19

Known limitations and the list of changes are in the [CHANGELOG](../../../CHANGELOG.md), section `v0.3.19-dev`.

Before installing over 0.3.18 (build number 14; this version is number 15):

1. End the ride (STOP) before installing. A ride recording or paused during the update will show a dash instead of the climb.
2. Open the old app with a connection and send the unsent rides. This is a precaution: install-over was not tested on a phone yet.
3. **Do not uninstall** the old app: that deletes the rides stored on the phone.
4. Install the new APK. If Android refuses (another signature or a lower number), stop and report it; do not uninstall.
5. In Settings, "About the app", check version `0.3.19` and the build number of the run. Check that you are still signed in and the history is there.

The ride:

- **Do not change the time of the phone by hand during a ride.**
- Open "Check GPS" before the start.
- After Start ride at least one minute before the first pause.
- Check: standing without a pause (the average does not drop), pause and resume, the sun button, ending without a connection and the ride being sent by itself once the network is back with the app closed, Start without a connection (the ride begins on the phone, its number arrives once the network is back), the ride notification on the lock screen.

## Check of the OTA settings in the APK

`scripts/driving_apk_ota.py` reads the Expo Updates settings from the finished APK (#560). The workflow does not run it yet: it will be connected together with turning OTA on. It needs Python 3.11 or later and `openssl`, no Android tools.

```bash
python scripts/driving_apk_ota.py off <apk>
python scripts/driving_apk_ota.py on <apk>
```

- `off`: `ENABLED` must be in the APK and be `false`. A missing setting is refused, because the library then takes OTA as on.
- `on`: `ENABLED=true`, the exact manifest address, the runtime version, `NEVER` for the check at start, only the expected channel in the headers, `keyid` and the algorithm `rsa-v1_5-sha256`. `disableAntiBrickingMeasures`, accepting unsigned packages and the certificate chain from the response must be off. The certificate: exactly one, with the expected SHA-256 fingerprint, with an RSA key, signed by its own key (SHA-256), marked for Digital Signature and Code Signing, valid today. Any other Expo Updates setting in the APK is refused.

The expected values for `on` come from the environment and all are required:

| Variable | Value |
|---|---|
| `OTA_EXPECTED_URL` | `https://<name>/api/mobile-updates/<channel>/manifest/`; the server follows the same rules as `DRIVING_APK_API_URL` |
| `OTA_EXPECTED_CHANNEL` | the channel |
| `OTA_EXPECTED_VERSION` | the runtime version, that is the version of the app |
| `OTA_EXPECTED_KEY_ID` | `keyid` of the key that signs patches |
| `OTA_EXPECTED_CERTIFICATE_SHA256` | SHA-256 fingerprint of the public certificate |

A setting that is missing, given twice or unreadable is refused too (exit code 1). Messages name only the settings, never their values.

## What the APK has

`TELEMETRY_WS_INGEST=false`, Firebase off, `VISION_FIXTURES` off, no E2E/auto-login variables, Android cleartext off, Expo OTA off. The `EAS_BUILD_PROFILE=production` release guards in `mobile/app.config.js` also run. Never share or publish the APK; it is not for the Play Store.
