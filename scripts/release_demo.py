"""Self-contained rehearsal using the same two public F packages."""

import base64
import datetime
import hashlib
import json
import uuid
import zipfile
from pathlib import Path

HOST, CHANNEL, VERSION, KEY_ID = "https://api.example.com", "proba", "0.0.1", "proba-ota"
SOURCE_SHA = "92f6129de0fb20b6394b159f46210cb55eaa0a27"  # main, 24.12.2026
APK_SHA, APK_NUMBER = "b" * 40, 1  # zmyślone
APK_BUILT, FIX_MADE = "2026-12-23T18:00:00.000Z", "2026-12-23T22:00:00.000Z"
URL = f"{HOST}/api/mobile-updates/{CHANNEL}/manifest/"
ALGORITHM = "rsa-v1_5-sha256"


def config(build):
    return {
        "version": VERSION,
        "updates": {"enabled": True, "url": URL},
        "extra": {"EXPO_PUBLIC_API_URL": HOST, "build": build},
    }


def write_zip(path, files):
    with zipfile.ZipFile(path, "w") as archive:
        for name, data in files.items():
            archive.writestr(zipfile.ZipInfo(name), data)  # bez daty: zawsze te same bajty


def package(path, code):
    digest = hashlib.sha256(code)
    asset = {
        "hash": base64.urlsafe_b64encode(digest.digest()).decode().rstrip("="),
        "key": hashlib.md5(code).hexdigest(),
        "contentType": "application/octet-stream",
        "url": f"{HOST}/api/mobile-updates/{CHANNEL}/assets/{digest.hexdigest()}/",
    }
    info = {
        "schema": 1,
        "sourceSha": SOURCE_SHA,
        "version": VERSION,
        "number": 1,
        "channel": CHANNEL,
        "metadata": {"keyid": KEY_ID, "alg": ALGORITHM},
        "apks": [{"commit": APK_SHA, "number": APK_NUMBER, "builtAt": APK_BUILT}],
        "released": [APK_SHA],
    }
    manifest = {
        "id": str(uuid.uuid5(uuid.NAMESPACE_URL, digest.hexdigest())),
        "createdAt": FIX_MADE,
        "runtimeVersion": VERSION,
        "launchAsset": asset,
        "assets": [],
        "metadata": {},
        "extra": {"expoClient": config({"sha": SOURCE_SHA[:7], "patch": 1, "channel": CHANNEL})},
    }
    write_zip(
        path,
        {
            "info.json": json.dumps(info),
            "manifest.json": json.dumps(manifest),
            f"assets/{digest.hexdigest()}": code,
        },
    )


def apk(path, certificate):
    from driving_apk_ota import PREFIX
    from release_fixture import manifest, resources

    pem = certificate.read_text("ascii").replace("\r\n", "\n")
    if "PRIVATE" in pem or pem.count("BEGIN CERTIFICATE") != 1:
        raise ValueError("STOP: to ma być sam certyfikat")
    settings = {
        "ENABLED": True,
        "EXPO_UPDATE_URL": URL,
        "EXPO_RUNTIME_VERSION": VERSION,
        "EXPO_UPDATES_CHECK_ON_LAUNCH": "NEVER",
        "UPDATES_CONFIGURATION_REQUEST_HEADERS_KEY": json.dumps({"expo-channel-name": CHANNEL}),
        "CODE_SIGNING_METADATA": json.dumps({"keyid": KEY_ID, "alg": ALGORITHM}),
        "CODE_SIGNING_CERTIFICATE": pem,
    }
    built = int(datetime.datetime.fromisoformat(APK_BUILT).timestamp() * 1000)
    write_zip(
        path,
        {
            "assets/app.config": json.dumps(config({"number": APK_NUMBER, "sha": APK_SHA[:7]})),
            "assets/app.manifest": json.dumps({"commitTime": built}),
            "AndroidManifest.xml": manifest(
                [(PREFIX + name, value) for name, value in settings.items()]
            ),
            "resources.arsc": resources(VERSION),
        },
    )


def one_use_key(folder):
    """A key of one run only: (encrypted PEM, certificate, password)."""
    import secrets

    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric import rsa
    from release_offline import example_certificate

    secret = secrets.token_hex(32)
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    pem, cert = folder / "demo.pem", folder / "cert.pem"
    pem.write_bytes(
        key.private_bytes(
            serialization.Encoding.PEM,
            serialization.PrivateFormat.PKCS8,
            serialization.BestAvailableEncryption(secret.encode()),
        )
    )
    cert.write_bytes(example_certificate(key).public_bytes(serialization.Encoding.PEM))
    return pem, cert, secret


def android_tools():
    """Sign a synthetic APK with the bundled zipalign and apksigner and check the result."""
    import tempfile

    import release_offline as offline
    from release_fixture import manifest, resources

    with tempfile.TemporaryDirectory() as name:
        work = Path(name)
        pem, cert, secret = one_use_key(work)
        src = work / "src.apk"
        write_zip(
            src,
            {
                "AndroidManifest.xml": manifest([], package=offline.APPLICATION_ID),
                "resources.arsc": resources(VERSION),
            },
        )
        offline.sign_apk(src, pem, offline.certificate(cert), lambda _: secret)


def demo(report):
    import secrets
    import tempfile

    from release_offline import TRIAL, digest, trial

    report("DEMO • dane sztuczne, klucz jednorazowy. Bez sprawdzania konta i nośnika.")
    with tempfile.TemporaryDirectory() as name:
        work = Path(name)
        pem, cert, secret = one_use_key(work)
        package(work / "paczka.zip", b"proba na sucho, poprawka pierwsza")
        package(work / "paczka2.zip", b"proba na sucho, poprawka druga")
        apk(work / "app.apk", cert)
        sums = {**TRIAL, "app.apk": digest((work / "app.apk").read_bytes())}
        trial(work, pem, cert, sums, lambda _: secrets.token_hex(32), lambda _: secret, report)
    report("DEMO UDANE • dane usunięte. Pełna próba wymaga konta podpis.")
