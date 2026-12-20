"""Checks the trial APK before anybody installs it (#560, step 0).

python proba-ota/sprawdz_apk.py <apk> <directory with aapt2 and apksigner>
"""

import hashlib
import json
import re
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO / "scripts"))
import driving_apk_verify as driving  # noqa: E402

PACKAGE, LABEL = "com.fourvelo.proba.ota", "4VELO próba OTA"
HOST = "https://10.0.2.2:8443"
META = "expo.modules.updates."
# Any name in a Tailscale network, in both forms Hermes keeps text in.
PRIVATE_HOST = re.compile(rb"[a-z0-9-]\.ts\.net\b|[a-z0-9-]\0\.\0t\0s\0\.\0n\0e\0t\0", re.I)


def tool(directory: str, name: str, *args: str) -> str:
    found = next(
        path for end in ("", ".exe", ".bat") if (path := Path(directory) / f"{name}{end}").is_file()
    )
    done = subprocess.run([str(found), *args], capture_output=True, encoding="utf-8", check=True)
    return done.stdout


def metadata(dump: str) -> dict[str, str]:
    pairs = re.findall(
        r'android:name\(0x01010003\)="([^"]+)"[^\n]*\n\s*A: [^\n]*android:value\(0x01010024\)='
        r'(?:"((?:.|\n)*?)" \(Raw|(\S+))',
        dump,
    )
    return {name: text or other for name, text, other in pairs}


def embedded_certificate(apk: str) -> str:
    """As the phone reads it; aapt2 adds spaces when it prints many lines."""
    with zipfile.ZipFile(apk) as file:
        manifest = file.read("AndroidManifest.xml")
    for coding in ("utf-16-le", "utf-8"):
        start = manifest.find("-----BEGIN CERTIFICATE-----".encode(coding))
        end = "-----END CERTIFICATE-----".encode(coding)
        if start >= 0:
            return manifest[start : manifest.index(end, start) + len(end)].decode(coding) + "\n"
    return ""


def certificate(pem: str) -> dict[str, bool]:
    """What expo-updates wants from it. A mistake here can be mended only with another APK."""

    def openssl(*args: str, text: str | None = None) -> str:
        done = subprocess.run(["openssl", *args], input=text, capture_output=True, encoding="utf-8")
        return done.stdout if done.returncode == 0 else ""

    with tempfile.TemporaryDirectory() as folder:
        file = Path(folder) / "cert.pem"
        file.write_text(pem, encoding="ascii")
        names = openssl("x509", "-in", str(file), "-noout", "-subject", "-issuer").splitlines()
        trusted = openssl("verify", "-check_ss_sig", "-CAfile", str(file), str(file))
        usage = openssl("x509", "-in", str(file), "-noout", "-text")
        valid = openssl("x509", "-in", str(file), "-noout", "-checkend", "0")
    same = len(names) == 2 and names[0].split("=", 1)[1] == names[1].split("=", 1)[1]
    return {
        "samopodpisany": same and trusted.strip().endswith("OK"),
        "Digital Signature": "Digital Signature" in usage,
        "Code Signing": "Code Signing" in usage,
        "ważny dzisiaj": "will not expire" in valid,
    }


def problems(apk: str, tools: str) -> list[str]:
    found: list[str] = []

    def need(right: bool, what: str) -> None:
        print(f"{'OK ' if right else 'ŹLE'} {what}")
        if not right:
            found.append(what)

    badging = tool(tools, "aapt2", "dump", "badging", apk)
    need(f"package: name='{PACKAGE}'" in badging, f"identyfikator {PACKAGE}")
    need(f"application-label:'{LABEL}'" in badging, f"nazwa {LABEL}")
    version = json.loads((REPO / "version.json").read_text(encoding="utf-8"))["version"]
    need(f"versionName='{version}'" in badging, f"wersja {version}")

    dump = tool(tools, "aapt2", "dump", "xmltree", "--file", "AndroidManifest.xml", apk)
    meta = metadata(dump)
    need(
        meta.get(META + "EXPO_UPDATE_URL") == f"{HOST}/api/mobile-updates/proby/manifest/",
        "adres poprawek: serwer próby",
    )
    need(meta.get(META + "ENABLED") == "true", "poprawki włączone")
    need(
        meta.get(META + "EXPO_UPDATES_CHECK_ON_LAUNCH") == "NEVER", "samo sprawdza tylko aplikacja"
    )
    headers = meta.get(META + "UPDATES_CONFIGURATION_REQUEST_HEADERS_KEY", "").replace("\\", "")
    need('"expo-channel-name":"proby"' in headers, "kanał proby")
    signing = meta.get(META + "CODE_SIGNING_METADATA", "").replace("\\", "")
    need('"keyid":"proba"' in signing and '"alg":"rsa-v1_5-sha256"' in signing, "keyid i alg")
    ours = (REPO / "mobile/proba/ota-cert.pem").read_text(encoding="ascii")
    inside = embedded_certificate(apk)
    need(letters(inside) == letters(ours), "testowy certyfikat")
    for what, right in certificate(inside).items():
        need(right, f"certyfikat: {what}")
    for name in (
        "CODE_SIGNING_INCLUDE_MANIFEST_RESPONSE_CERTIFICATE_CHAIN",
        "CODE_SIGNING_ALLOW_UNSIGNED_MANIFESTS",
        "DISABLE_ANTI_BRICKING_MEASURES",
    ):
        need(meta.get(META + name, "false") == "false", f"wyłączone: {name}")

    signer = driving.parse_apksigner_sha256(
        tool(tools, "apksigner", "verify", "--print-certs", apk)
    )
    need(not driving.check_signer(signer), "podpis publicznym kluczem debug")

    with zipfile.ZipFile(apk) as file:
        names = file.namelist()
        content = {name: file.read(name) for name in names}
    need("assets/app.manifest" in names, "spis plików kodu z APK")
    code = content.get("assets/index.android.bundle", b"")
    for role in ("api", "telemetry"):
        need(f"4velo-endpoint:{role}={HOST}".encode() in code, f"adres w kodzie ({role})")
    # Says only where, so that the name does not get into the public log.
    private = [name for name, data in content.items() if PRIVATE_HOST.search(data)]
    need(not private, f"bez nazwy z sieci domowej {private or ''}")
    need(not any(name.endswith((".key", ".p12", ".jks")) for name in names), "bez plików kluczy")
    return found


def letters(pem: str) -> str:
    return re.sub(r"\\n|&#\w+;|\s", "", pem)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        print(__doc__)
        raise SystemExit(2)
    wrong = problems(sys.argv[1], sys.argv[2])
    print("SHA-256", hashlib.sha256(Path(sys.argv[1]).read_bytes()).hexdigest())
    raise SystemExit(1 if wrong else 0)
