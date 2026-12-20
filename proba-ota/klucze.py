"""Test keys for the trial (#560, step 0). Private keys stay outside the repository.

    python proba-ota/klucze.py <directory outside the repository>

Copies to mobile/proba only the two public certificates that go into the APK.
"""

import datetime
import ipaddress
import shutil
import sys
from pathlib import Path

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.x509.oid import ExtendedKeyUsageOID, NameOID

sys.stdout.reconfigure(encoding="utf-8")
REPO = Path(__file__).resolve().parents[1]
DAY = datetime.timedelta(days=1)


def usage(**on):
    names = "digital_signature content_commitment key_encipherment data_encipherment key_agreement"
    names += " key_cert_sign crl_sign encipher_only decipher_only"
    return x509.KeyUsage(**{name: name in on for name in names.split()})


def certificate(name, key, days, marks, issuer=None):
    """Signed by `issuer` (certificate, key) or by itself."""
    subject = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, name)])
    now = datetime.datetime.now(datetime.UTC)
    builder = (
        x509.CertificateBuilder()
        .subject_name(subject)
        .issuer_name(issuer[0].subject if issuer else subject)
        .public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - DAY)
        .not_valid_after(now + days * DAY)
    )
    for mark, critical in marks:
        builder = builder.add_extension(mark, critical=critical)
    return builder.sign(issuer[1] if issuer else key, hashes.SHA256())


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    out = Path(sys.argv[1]).resolve()
    if out.is_relative_to(REPO):
        print("Podaj katalog poza repozytorium.")
        return 1
    if out.exists() and any(out.iterdir()):
        print(f"{out} nie jest pusty. Nowe klucze nie pasowałyby do zbudowanego APK.")
        return 1
    out.mkdir(parents=True, exist_ok=True)

    def save(name, key, cert):
        (out / f"{name}.key").write_bytes(
            key.private_bytes(
                serialization.Encoding.PEM,
                serialization.PrivateFormat.PKCS8,
                serialization.NoEncryption(),
            )
        )
        if cert:
            (out / f"{name}.pem").write_bytes(cert.public_bytes(serialization.Encoding.PEM))

    def new():
        return rsa.generate_private_key(public_exponent=65537, key_size=3072)

    code = [
        (usage(digital_signature=1), True),
        (x509.ExtendedKeyUsage([ExtendedKeyUsageOID.CODE_SIGNING]), True),
    ]
    # 60 days: the trial of an expired certificate moves the clock of the emulator past it.
    key = new()
    save("ota", key, certificate("4VELO proba OTA", key, 60, code))
    key = new()
    save("obcy", key, certificate("obcy klucz", key, 60, code))

    ca_key = new()
    ca = certificate(
        "4VELO proba HTTPS CA",
        ca_key,
        3650,
        [
            (x509.BasicConstraints(ca=True, path_length=0), True),
            (usage(key_cert_sign=1, crl_sign=1), True),
        ],
    )
    save("https-ca", ca_key, ca)
    key = new()
    names = [x509.IPAddress(ipaddress.ip_address(ip)) for ip in ("10.0.2.2", "127.0.0.1")]
    server = certificate(
        "10.0.2.2",
        key,
        800,
        [
            (x509.SubjectAlternativeName([*names, x509.DNSName("localhost")]), False),
            (x509.ExtendedKeyUsage([ExtendedKeyUsageOID.SERVER_AUTH]), False),
            (x509.BasicConstraints(ca=False, path_length=None), True),
        ],
        issuer=(ca, ca_key),
    )
    save("https", key, server)

    shutil.copy(out / "ota.pem", REPO / "mobile" / "proba" / "ota-cert.pem")
    shutil.copy(out / "https-ca.pem", REPO / "mobile" / "proba" / "https-ca.pem")
    print(f"Klucze są w {out}. Do repozytorium trafiły tylko dwa certyfikaty w mobile/proba.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
