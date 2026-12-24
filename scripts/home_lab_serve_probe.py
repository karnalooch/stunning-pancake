#!/usr/bin/env python3
"""CI probe: the running home-lab stack behaves correctly behind a TLS-terminating proxy.

Simulates what Tailscale Serve does (TLS termination + `X-Forwarded-Proto: https` + the
original `Host`) against the real containers started with DEBUG=0 and an exact ALLOWED_HOSTS.
All host names are fictional. Exit code 0 only if every check passes.

Then, only in CI because it changes .env.home and recreates the backend: fixes of the app (#560)
are off, are handed out once switched on, and are off again after `updates-off`.
"""

from __future__ import annotations

import base64
import datetime
import hashlib
import http.client
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding, rsa
from cryptography.x509.oid import ExtendedKeyUsageOID, NameOID

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import home_lab  # noqa: E402

LAB_HOST = os.environ.get("HOME_LAB_PROBE_HOST", "lab.example.test")
BACKEND = ("127.0.0.1", 8000)
TELEMETRY = ("127.0.0.1", 8001)
FAILURES: list[str] = []


def request(address, method, path, headers=None, body=None):
    connection = http.client.HTTPConnection(*address, timeout=15)
    connection.request(method, path, body=body, headers=headers or {})
    response = connection.getresponse()
    response.read()
    result = (response.status, response.getheader("Location") or "")
    connection.close()
    return result


def check(name: str, ok: bool, detail: str) -> None:
    print(f"{'PASS' if ok else 'FAIL'}: {name} ({detail})")
    if not ok:
        FAILURES.append(name)


def write_signed_fix(folder: Path) -> tuple[bytes, bytes, str]:
    """A made-up fix in the layout of core.mobile_updates; its key never leaves the memory."""
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "home lab CI")])
    now = datetime.datetime.now(datetime.UTC)
    usage = dict.fromkeys(
        ("content_commitment", "key_encipherment", "data_encipherment", "key_agreement",
         "key_cert_sign", "crl_sign", "encipher_only", "decipher_only"), False,
    )
    certificate = (
        x509.CertificateBuilder()
        .subject_name(name).issuer_name(name).public_key(key.public_key()).serial_number(1)
        .not_valid_before(now - datetime.timedelta(days=1))
        .not_valid_after(now + datetime.timedelta(days=1))
        .add_extension(x509.KeyUsage(digital_signature=True, **usage), critical=True)
        .add_extension(x509.ExtendedKeyUsage([ExtendedKeyUsageOID.CODE_SIGNING]), critical=True)
        .sign(key, hashes.SHA256())
    )
    (folder / "certificate.pem").write_bytes(
        certificate.public_bytes(serialization.Encoding.PEM)
    )

    code = b"the code of a made-up fix"
    digest = hashlib.sha256(code)
    version = home_lab.UPDATES_HEADERS["expo-runtime-version"]
    file_path = f"/api/mobile-updates/proby/assets/{digest.hexdigest()}/"
    manifest = json.dumps({
        "id": "00000000-0000-4000-8000-000000000001",
        "createdAt": "2026-12-20T12:00:00.000Z",
        "runtimeVersion": version,
        "launchAsset": {
            "key": hashlib.md5(code, usedforsecurity=False).hexdigest(),
            "hash": base64.urlsafe_b64encode(digest.digest()).decode().rstrip("="),
            "url": f"https://{LAB_HOST}{file_path}",
            "contentType": "application/javascript",
        },
        "assets": [],
        "metadata": {},
        "extra": {"expoClient": {"extra": {"build": {"patch": 1, "channel": "proby"}}}},
    }).encode()
    signature = base64.b64encode(key.sign(manifest, padding.PKCS1v15(), hashes.SHA256())).decode()

    channel = folder / "releases" / "proby"
    release = channel / "android" / version / "r1"
    release.mkdir(parents=True)
    (channel / "assets").mkdir()
    (channel / "assets" / digest.hexdigest()).write_bytes(code)
    (release / "manifest.json").write_bytes(manifest)
    (release / "signature").write_text(f'sig="{signature}", keyid="main", alg="rsa-v1_5-sha256"')
    (release.parent / "current").write_text("r1")
    return manifest, code, file_path


def check_updates() -> None:
    """Off, on and off again, on the real containers."""
    if os.environ.get("GITHUB_ACTIONS") != "true":
        print("SKIP: fixes of the app; this part changes .env.home, so it runs only in CI")
        return
    status, _ = home_lab.ask_updates()
    check("updates: off by default, nothing prepared, the server runs", status == 404, str(status))

    folder = Path(tempfile.mkdtemp(prefix="4velo-updates-"))
    folder.chmod(0o755)  # The server reads as another user.
    home_lab.set_home_value("MOBILE_UPDATES_HOST_DIR", str(folder / "missing"))
    home_lab.recreate_backend()
    status, _ = home_lab.ask_updates()
    check("updates: off with a missing folder, the server starts", status == 404, str(status))

    ready = folder / "ready"
    ready.mkdir()
    manifest, code, file_path = write_signed_fix(ready)
    home_lab.set_home_value("MOBILE_UPDATES_HOST_DIR", str(ready))
    home_lab.set_home_value("MOBILE_UPDATES_ENABLED", "true")
    home_lab.recreate_backend()
    status, body = home_lab.ask_updates()
    check("updates: on, the signed manifest goes out", status == 200 and manifest in body, str(status))
    status, body = home_lab.ask_updates(file_path)
    check("updates: on, the file goes out", status == 200 and body == code, str(status))
    written = subprocess.run(
        home_lab.compose_command("exec", "-T", "--user", "0", "backend", "touch", "/srv/mobile-updates/x"),
        text=True, capture_output=True, check=False,
    )
    check(
        "updates: the container cannot write to the folder, even as root",
        written.returncode != 0 and "Read-only file system" in written.stderr,
        written.stderr.strip()[-200:],
    )

    home_lab.set_home_value("MOBILE_UPDATES_ENABLED", "false")
    status, _ = home_lab.ask_updates()
    check("updates: the setting alone does not stop them", status == 200, str(status))
    home_lab.set_home_value("MOBILE_UPDATES_ENABLED", "true")
    off = subprocess.run(
        [sys.executable, str(home_lab.ROOT / "scripts" / "home_lab.py"), "updates-off"],
        # Compose puts the shell before the file; the command must not let it.
        env={**os.environ, "MOBILE_UPDATES_ENABLED": "true"},
        text=True, capture_output=True, check=False,
    )
    check("updates: updates-off, also with true in the shell", off.returncode == 0, (off.stdout + off.stderr).strip()[-300:])
    for path in (home_lab.UPDATES_MANIFEST, file_path):
        status, _ = home_lab.ask_updates(path)
        check(f"updates: off again, {path.split('/')[4]}", status == 404, str(status))


def main() -> int:
    proxied = {"Host": LAB_HOST, "X-Forwarded-Proto": "https"}
    login = json.dumps({"username": "nobody", "password": "wrong"})
    json_headers = {"Content-Type": "application/json"}

    status, _ = request(BACKEND, "GET", "/health/", {"Host": "127.0.0.1"})
    check("container/CLI health probe over plain HTTP, DEBUG=0", status == 200, str(status))

    status, _ = request(BACKEND, "GET", "/health/", {"Host": LAB_HOST})
    check("health path exempt from the https redirect", status == 200, str(status))

    status, _ = request(
        BACKEND, "POST", "/api/auth/token/", {**proxied, **json_headers}, login
    )
    check("login behind the proxy reaches the app (no redirect loop)", status == 401, str(status))

    status, location = request(
        BACKEND, "POST", "/api/auth/token/", {"Host": LAB_HOST, **json_headers}, login
    )
    check(
        "without X-Forwarded-Proto the redirect is still active (DEBUG=0)",
        status == 301 and location.startswith(f"https://{LAB_HOST}/"),
        f"{status} {location.split('/')[2] if location.count('/') > 2 else location}",
    )

    status, _ = request(
        BACKEND,
        "POST",
        "/api/auth/token/",
        {"Host": "evil.example.test", "X-Forwarded-Proto": "https", **json_headers},
        login,
    )
    check("a host outside ALLOWED_HOSTS is refused", status == 400, str(status))

    status, _ = request(TELEMETRY, "GET", "/api/telemetry/health")
    check("telemetry health", status == 200, str(status))

    rows = home_lab.parse_compose_ps(
        home_lab.run_capture(home_lab.compose_command("ps", "--format", "json"))
    )
    problems = home_lab.loopback_violations(rows)
    check("db, redis, panel and apps are published on loopback only", not problems, "; ".join(problems))

    check_updates()

    print("ALL SERVE PROBES PASSED" if not FAILURES else f"FAILED: {', '.join(FAILURES)}")
    return 1 if FAILURES else 0


if __name__ == "__main__":
    raise SystemExit(main())
