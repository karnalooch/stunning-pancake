"""Offline operations. Only fixed tools, no shell, no user password in child processes."""

import contextlib
import datetime
import io
import json
import os
import re
import secrets
import subprocess
import tempfile
import zipfile
from pathlib import Path

import driving_apk_local as apk
import driving_apk_ota
import driving_apk_verify as verify
import mobile_update_sign as ota
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives.serialization import pkcs7, pkcs12
from cryptography.x509.oid import NameOID
from release_actions import LIMIT, Stop, digest, require, unpack

SDK = Path(__file__).parent / "android"
JAVA = Path(r"C:\Program Files\Microsoft\jdk-17.0.18.8-hotspot\bin\java.exe")
JAVA_SHA256 = "6c249239de543fa6bf52f2236b776cc6b978234c743ad179318a7e7bf7fb635f"
# `android.package` of mobile/app.config.js: the only app this program signs.
APPLICATION_ID = "com.sport.athlete"
# Kept next to the OTA key: fingerprints of the certificates that signed already. The register is
# on the computer; without this a lost register would look like a key that never signed.
USED_MARK = "ota-used.txt"
TOOLS = {
    "apksigner.jar": "3716d9311e55d2b0918a2fd9d54ba9e406c5f6abeea700b287f11259bc163dec",
    "zipalign.exe": "c503c7da88bd4f6cddbcc8d3febd41e1e5022a525147f05f8caf4602353409c0",
}
TRIAL = {
    "app.apk": "6522be86b0ca4874da881d579f3f9b1b376c008e1f924c64e65a2a4791eba9bc",
    "paczka.zip": "8a81da00fff86e2d5e1bb68aee29bcb0774672cb8f23a49a5a024c33ee3699f9",
    "paczka2.zip": "c9a734d20c5a6ba52adfab5e6a8afb9fcadff59d051e76bd83e290bfb426068f",
}


def fingerprint(cert):
    return cert.fingerprint(hashes.SHA256()).hex()


def certificate(path):
    return x509.load_pem_x509_certificate(path.read_bytes())


def identity(cert, expected):
    require(
        fingerprint(cert) == expected.replace(":", "").lower(),
        "Odcisk certyfikatu różni się od zapisanego.",
    )
    now = datetime.datetime.now(datetime.UTC)
    require(
        cert.not_valid_before_utc <= now < cert.not_valid_after_utc
        and isinstance(cert.public_key(), rsa.RSAPublicKey)
        and cert.public_key().key_size >= 2048,
        "Certyfikat jest nieważny lub ma niewłaściwy klucz.",
    )


def decrypt(cms, folder, expected):
    cert = certificate(folder / "decrypt-cert.pem")
    identity(cert, expected)
    key = serialization.load_pem_private_key((folder / "decrypt-key.pem").read_bytes(), None)
    require(key.public_key() == cert.public_key())
    return pkcs7.pkcs7_decrypt_der(cms, cert, key, [])


def android(command, *args, data=b""):
    path = SDK / command
    require(digest(path.read_bytes()) == TOOLS[command], "Niezgodna suma narzędzia Android.")
    if command.endswith(".jar"):
        require(digest(JAVA.read_bytes()) == JAVA_SHA256, "Niezgodna suma środowiska Java.")
    cmd = [JAVA, "-jar", path] if command.endswith(".jar") else [path]
    result = subprocess.run(
        [*cmd, *args],
        input=data,
        capture_output=True,
        timeout=180,
        cwd=SDK,
        creationflags=0x08000000 if os.name == "nt" else 0,
        env={k: os.environ[k] for k in ("SystemRoot", "TEMP", "TMP", "USERPROFILE") if k in os.environ},
    )
    require(result.returncode == 0, f"{command} odrzucił APK. Sprawdź format i podpis.")
    return result.stdout.decode("utf-8", errors="replace")


def signer(path):
    return apk.parse_signer(android("apksigner.jar", "verify", "--print-certs", "-v", path))


def verify_final(path, cert):
    require(
        not apk.check_final_signer(signer(path), fingerprint(cert)),
        "APK nie ma poprawnego podpisu v2/v3 oczekiwanego wydawcy.",
    )


def sign_apk(src, key_file, cert, password):
    """apksigner gets a one-use encrypted store. The PEM password stays in this process."""
    tmp = src.parent
    stripped, aligned, final = tmp / "stripped.apk", tmp / "aligned.apk", tmp / "signed.apk"
    apk.strip_signatures(src, stripped)
    android("zipalign.exe", "-p", "4", stripped, aligned)
    key = ota.load_key(key_file.read_bytes(), cert, password)
    token = secrets.token_hex(32).encode()
    store = tmp / "one-use.p12"
    try:
        ota._write(
            store,
            pkcs12.serialize_key_and_certificates(
                b"release", key, cert, None, serialization.BestAvailableEncryption(token)
            ),
        )
        android(
            "apksigner.jar",
            "sign",
            "--ks",
            store,
            "--ks-pass",
            "stdin",
            "--v4-signing-enabled",
            "false",
            "--out",
            final,
            aligned,
            data=token + b"\n",
        )
    finally:
        store.unlink(missing_ok=True)
    verify_final(final, cert)
    return final


def sign_update(src, sha, base, key, cert, register, out, password, new=False):
    with contextlib.redirect_stdout(io.StringIO()):
        return ota.sign(src, sha, base, key, cert, register, out, new, password)


def signed_before(medium, fp, out):
    """Any trace that this key signed a fix, when there is no register to say so."""
    mark = medium / USED_MARK
    if os.path.lexists(mark) and fp in mark.read_text("ascii").split():
        return True
    # A signed fix is a folder in the output folder; a signed APK is a file.
    return out.is_dir() and any(p.is_dir() for p in out.iterdir())


def mark_used(medium, fp):
    mark = medium / USED_MARK
    if not (os.path.lexists(mark) and fp in mark.read_text("ascii").split()):
        require(not mark.is_symlink())
        ota._write(mark, f"{fp}\n".encode("ascii"), "ab")


def release(
    raw, build, run, expected, local, medium, password, out, first_use=None, warn=lambda _: None
):
    """`first_use(fingerprint)` must return True only after the person asked for a new register."""
    cms, plain_sha, number, transport = unpack(raw, build, run)
    require(expected == plain_sha, "Suma z telefonu nie zgadza się z metadanymi.")
    plain = decrypt(cms, local, transport)
    require(digest(plain) == expected, "Suma po odszyfrowaniu jest inna.")
    apk_cert, ota_cert = (
        certificate(local / name) for name in ("signing-cert.pem", "ota-cert.pem")
    )
    for kind, cert in (("APK", apk_cert), ("OTA", ota_cert)):
        identity(cert, (local / f"{kind}.sha256").read_text("ascii").strip())
    keys = [
        c.public_key().public_numbers()
        for c in (apk_cert, ota_cert, certificate(local / "decrypt-cert.pem"))
    ]
    require(len(set(keys)) == 3, "Klucze APK, OTA i transportu muszą być różne.")
    with tempfile.TemporaryDirectory() as work:
        src = Path(work) / "plain"
        ota._write(src, plain)
        if build.kind == "APK":
            with zipfile.ZipFile(src) as z:
                require(
                    len(set(z.namelist())) == len(z.namelist())
                    and sum(i.file_size for i in z.infolist()) <= 3 * LIMIT
                )
                config = json.loads(z.read("assets/app.config"))
                # What Android installs, not what assets/app.config says about itself.
                manifest = z.read("AndroidManifest.xml")
            require(
                driving_apk_ota.application_id(manifest) == APPLICATION_ID,
                "To nie jest aplikacja 4VELO (inny applicationId).",
            )
            require(
                config["version"] == build.version
                and not verify.check_expo_build(config, str(number), build.sha)
                and signer(src).get("sha256") == verify.EXPECTED_SIGNER_SHA256
            )
            final = out / f"4velo-ADAM-{expected[:12]}.apk"
            require(not final.exists(), "Ten wynik już istnieje.")
            signed = sign_apk(src, medium / "signing-key.pem", apk_cert, password)
            out.mkdir(exist_ok=True)
            ota._write(final, signed.read_bytes())
            return final
        package = ota.read_package(src, expected)
        info = package.info
        require(
            info["version"] == build.version
            and info["sourceSha"] == build.sha
            and info["number"] == number
            and re.fullmatch("[a-z0-9-]{1,48}", info["channel"])
        )
        base = local / "app.apk"
        verify_final(base, apk_cert)
        register = local / "ota-rejestr.jsonl"
        fp = fingerprint(ota_cert)
        new = not os.path.lexists(register)
        if new:
            require(
                not signed_before(medium, fp, out),
                "Brak rejestru, a jest ślad podpisu (ota-used.txt lub folder w Wynik-4VELO). "
                "Przywróć kopię rejestru.",
            )
            require(
                first_use is not None and first_use(fp) is True,
                "Bez rejestru OTA i bez potwierdzenia pierwszego podpisu.",
            )
        else:
            require(
                bool(ota.read_register(register, False)),
                "Rejestr OTA jest pusty. Przywróć kopię, nie zakładaj nowego.",
            )
        result = sign_update(
            src,
            expected,
            base,
            medium / "ota-key.pem",
            local / "ota-cert.pem",
            register,
            out,
            password,
            new,
        )
        try:
            mark_used(medium, fp)
        except (OSError, UnicodeError, Stop):
            # The signature is made and written down: keep the result, tell the person.
            warn("UWAGA • nie zapisano znacznika ota-used.txt na nośniku.")
        return result


def example_certificate(key):
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "4VELO rehearsal")])
    now = datetime.datetime.now(datetime.UTC)
    return (
        x509.CertificateBuilder()
        .subject_name(name)
        .issuer_name(name)
        .public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - datetime.timedelta(days=1))
        .not_valid_after(now + datetime.timedelta(days=1))
        .add_extension(
            x509.KeyUsage(True, False, False, False, False, False, False, False, False),
            critical=True,
        )
        .add_extension(
            x509.ExtendedKeyUsage([x509.oid.ExtendedKeyUsageOID.CODE_SIGNING]), critical=True
        )
        .sign(key, hashes.SHA256())
    )


def trial(work, key, cert, sums, wrong, correct, report):
    """Isolated F4–F11. Any unexpected success or different refusal aborts."""
    first, second = work / "paczka.zip", work / "paczka2.zip"
    base, out, register = work / "app.apk", work / "wynik", work / "rejestr"
    for name, sha in sums.items():
        require(digest((work / name).read_bytes()) == sha, f"Zmieniono plik próby {name}.")
    a, b = sums[first.name], sums[second.name]
    require(a != b and not out.exists() and not register.exists())
    fp = fingerprint(certificate(cert))
    other = work / "inny.pem"
    ota._write(
        other,
        example_certificate(
            rsa.generate_private_key(public_exponent=65537, key_size=2048)
        ).public_bytes(serialization.Encoding.PEM),
    )

    def unexpected(_):
        raise Stop("Nieoczekiwane żądanie hasła.")

    def refusal(step, reason, src=first, sha=a, password=unexpected, new=False, pem=cert):
        try:
            sign_update(src, sha, base, key, pem, register, out, password, new)
        except ota.Refused as error:
            require(reason in str(error), f"{step} — inna przyczyna odmowy.")
            report(step)
            return
        raise Stop(f"{step} — brak oczekiwanej odmowy.")

    refusal("F4 • odrzucono złą sumę", "its SHA-256 differs", sha=b, new=True)
    refusal(
        "F5 • odrzucono błędne hasło", "wrong password or a damaged key", password=wrong, new=True
    )
    require(not register.exists() and not out.exists())
    result = sign_update(first, a, base, key, cert, register, out, correct, True)
    ota.check_as_server(result, cert, ota.read_package(first, a))
    report("F6 • podpis i weryfikacja serwera poprawne")
    refusal("F7 • rejestr chroniony", "the register is there already", new=True)
    refusal("F8 • odrzucono powtórzony numer", "the number has to be higher than", second, b)
    refusal("F9 • odrzucono obcy certyfikat", "another SHA-256 fingerprint", pem=other)
    require(list(out.iterdir()) == [result] and len(ota.read_register(register, False)) == 1)
    report("F10 • jeden podpis i jeden wpis")
    settings = ota.read_apk(base).settings
    expected = ota.Expected(
        "https://api.example.com/api/mobile-updates/proba/manifest/",
        "proba",
        "0.0.1",
        "proba-ota",
        fp.upper(),
    )
    changed = ("1" if fp[0] == "0" else "0") + fp[1:].upper()
    now = datetime.datetime.now(datetime.UTC)
    require(
        not ota.check_on(settings, expected, now)
        and ota.check_on(settings, expected._replace(certificate_sha256=changed), now)
    )
    report("F11 • APK przyjął tylko właściwy odcisk")
