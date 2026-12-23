"""Local (4velo-home) half of the driving-APK pipeline. Keys never leave this machine.

GitHub builds the APK, signs it with the public Expo debug key (an intermediate, not
installable trust) and uploads it ONLY encrypted to a public certificate. This script
runs on the owner's server, outside the repository's CI:

  init-keys   create a decryption key pair and the final signing key pair (once)
  sign        decrypt -> verify the SHA-256 shown in the GitHub run summary -> strip the
              debug signature -> zipalign -> sign with the local key -> verify the result
              has the local certificate and NOT the debug one

Private keys are created with mode 0600 in a 0700 directory, are never printed and never
belong in the repository (--keys and --out inside the repository are refused). Requires
openssl; `sign` also needs Android build-tools exactly 36.0.0 (the version Gradle uses;
apksigner 37 prints a different layout) under $ANDROID_HOME/build-tools/36.0.0.

  check-endpoints  BEFORE setting/changing the GitHub secrets: verify that the backend and
                   telemetry addresses are canonical and answer as the right service
                   (reads DRIVING_APK_API_URL / DRIVING_APK_TELEMETRY_URL from the
                   environment; prints no address). No check inside the build can detect
                   two swapped secrets, so this is the only guard against that mistake.
"""

from __future__ import annotations

import argparse
import hmac
import os
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

from driving_apk_inputs import EndpointError, normalize_endpoint
from driving_apk_verify import (
    BUILD_TOOLS_VERSION,
    EXPECTED_SIGNER_SHA256,
    find_build_tools,
    normalize_fingerprint,
    parse_apksigner_sha256,
)

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_KEYS = Path.home() / ".4velo-driving-apk-keys"
SIGNATURE_ENTRY = re.compile(r"^META-INF/[^/]+\.(RSA|DSA|EC|SF|MF)$", re.IGNORECASE)
SHA256_HEX = re.compile(r"^[0-9a-fA-F]{64}$")


class LocalError(RuntimeError):
    """Value-free failure message."""


def run(cmd: list[str], **kwargs) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, check=False, capture_output=True, text=True, **kwargs)


def need(tool: str) -> str:
    path = shutil.which(tool)
    if not path:
        raise LocalError(f"required tool not found: {tool}")
    return path


def build_tool(name: str) -> str:
    """Executable from the pinned build-tools directory (never PATH, never another version)."""
    try:
        directory = find_build_tools(os.environ.get("ANDROID_HOME"))
    except ValueError as exc:
        raise LocalError(str(exc)) from exc
    for ext in ("", ".exe", ".bat"):
        candidate = directory / f"{name}{ext}"
        if candidate.is_file():
            return str(candidate)
    raise LocalError(f"{name} missing in build-tools {BUILD_TOOLS_VERSION}")


def refuse_inside_repo(path: Path, what: str) -> Path:
    resolved = path.expanduser().resolve()
    if resolved == REPO_ROOT or REPO_ROOT in resolved.parents:
        raise LocalError(f"{what} must be outside the repository (keys/APKs are never committed)")
    return resolved


def sha256_file(path: Path) -> str:
    import hashlib

    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def cert_fingerprint(cert_pem: Path) -> str:
    result = run(
        [need("openssl"), "x509", "-in", str(cert_pem), "-noout", "-fingerprint", "-sha256"]
    )
    if result.returncode != 0:
        raise LocalError("cannot read certificate")
    return normalize_fingerprint(result.stdout.split("=", 1)[1])


def init_keys(keys: Path) -> None:
    keys = refuse_inside_repo(keys, "--keys")
    openssl = need("openssl")
    if keys.exists() and any(keys.iterdir()):
        raise LocalError("key directory is not empty; refusing to overwrite")
    keys.mkdir(parents=True, exist_ok=True, mode=0o700)
    os.chmod(keys, 0o700)
    for name, subject, days in (
        ("decrypt", "/CN=4velo driving-apk transport (test)", "3650"),
        ("signing", "/CN=4velo driving-apk signing (test)", "36500"),
    ):
        key, cert = keys / f"{name}-key.pem", keys / f"{name}-cert.pem"
        result = run(
            [
                openssl, "req", "-x509", "-newkey", "rsa:4096", "-sha256", "-nodes",
                "-days", days, "-subj", subject, "-keyout", str(key), "-out", str(cert),
            ]
        )  # fmt: skip
        if result.returncode != 0:
            raise LocalError(f"openssl failed creating the {name} key pair")
        os.chmod(key, 0o600)
    print(f"keys directory: {keys} (mode 700; private keys never leave this machine)")
    print(f"decrypt-cert.pem SHA-256: {cert_fingerprint(keys / 'decrypt-cert.pem')}")
    print(f"signing-cert.pem SHA-256: {cert_fingerprint(keys / 'signing-cert.pem')}")
    print(f"Publish only the PUBLIC certificate as the GitHub secret: {keys / 'decrypt-cert.pem'}")


def decrypt(encrypted: Path, keys: Path, out: Path) -> None:
    result = run(
        [
            need("openssl"), "cms", "-decrypt", "-binary", "-inform", "DER",
            "-in", str(encrypted), "-recip", str(keys / "decrypt-cert.pem"),
            "-inkey", str(keys / "decrypt-key.pem"), "-out", str(out),
        ]
    )  # fmt: skip
    if result.returncode != 0:
        raise LocalError("decryption failed (wrong key or damaged file)")


def strip_signatures(src: Path, dst: Path) -> list[str]:
    removed: list[str] = []
    with zipfile.ZipFile(src) as zin, zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED) as zout:
        for info in zin.infolist():
            if SIGNATURE_ENTRY.match(info.filename):
                removed.append(info.filename)
                continue
            compress = (
                zipfile.ZIP_STORED
                if info.compress_type == zipfile.ZIP_STORED
                else zipfile.ZIP_DEFLATED
            )
            zout.writestr(info, zin.read(info.filename), compress_type=compress)
    return removed


def parse_signer(verify_output: str) -> dict[str, str]:
    info: dict[str, str] = {}
    try:
        info["sha256"] = parse_apksigner_sha256(verify_output)
    except ValueError:
        return {}
    for line in verify_output.splitlines():
        if line.startswith("Signer #1 certificate DN:"):
            info["dn"] = line.split(":", 1)[1].strip()
        elif re.match(r"Verified using v[23]\b.*: true", line):
            info["v2v3"] = "true"
    return info


def is_debug_signer(info: dict[str, str]) -> bool:
    return (
        info.get("sha256") == EXPECTED_SIGNER_SHA256
        or "android debug" in info.get("dn", "").lower()
    )


def check_final_signer(info: dict[str, str], expected_sha256: str) -> list[str]:
    errors: list[str] = []
    if is_debug_signer(info):
        errors.append("result is still signed with the debug key")
    if info.get("sha256") != normalize_fingerprint(expected_sha256):
        errors.append("result is not signed with the local signing certificate")
    if info.get("v2v3") != "true":
        errors.append("result has no verified v2/v3 signature")
    return errors


def sign(encrypted: Path, expected_sha256: str, out_dir: Path, keys: Path) -> Path:
    if not SHA256_HEX.match(expected_sha256):
        raise LocalError("expected SHA-256 must be 64 hex characters (from the run summary)")
    out_dir = refuse_inside_repo(out_dir, "--out")
    keys = refuse_inside_repo(keys, "--keys")
    zipalign, apksigner, openssl = build_tool("zipalign"), build_tool("apksigner"), need("openssl")
    signing_fp = cert_fingerprint(keys / "signing-cert.pem")
    out_dir.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="4velo-apk-") as tmp_name:
        tmp = Path(tmp_name)
        os.chmod(tmp, 0o700)
        plain = tmp / "plain.apk"
        decrypt(encrypted, keys, plain)
        actual = sha256_file(plain)
        if not hmac.compare_digest(actual.lower(), expected_sha256.lower()):
            raise LocalError("SHA-256 of the decrypted APK differs from the run summary; refusing")
        with zipfile.ZipFile(plain) as archive:
            if "AndroidManifest.xml" not in archive.namelist():
                raise LocalError("decrypted file is not an APK")
        stripped, aligned = tmp / "stripped.apk", tmp / "aligned.apk"
        strip_signatures(plain, stripped)
        if run([zipalign, "-f", "-p", "4", str(stripped), str(aligned)]).returncode != 0:
            raise LocalError("zipalign failed")
        pk8 = tmp / "signing-key.pk8"
        conv = run(
            [openssl, "pkcs8", "-topk8", "-nocrypt", "-inform", "PEM", "-outform", "DER",
             "-in", str(keys / "signing-key.pem"), "-out", str(pk8)]
        )  # fmt: skip
        if conv.returncode != 0:
            raise LocalError("cannot convert the signing key")
        os.chmod(pk8, 0o600)
        final = out_dir / f"4velo-ADAM-{actual[:12]}.apk"
        signed = run(
            [apksigner, "sign", "--key", str(pk8), "--cert", str(keys / "signing-cert.pem"),
             "--out", str(final), str(aligned)]
        )  # fmt: skip
        # apksigner leaves <out>.idsig next to the APK; never keep it (also after a failure).
        Path(f"{final}.idsig").unlink(missing_ok=True)
        if signed.returncode != 0:
            final.unlink(missing_ok=True)
            raise LocalError("apksigner sign failed")
        verify = run([apksigner, "verify", "--print-certs", "-v", str(final)])
        errors = check_final_signer(
            parse_signer(verify.stdout) if verify.returncode == 0 else {}, signing_fp
        )
        if errors:
            final.unlink(missing_ok=True)
            raise LocalError("; ".join(errors))
    print("OK: SHA-256 of the GitHub artifact matched; result signed with the local key")
    print(f"signer certificate SHA-256: {signing_fp}")
    print(f"final APK: {final}")
    print(f"final APK SHA-256: {sha256_file(final)}")
    return final


def fetch_text(url: str) -> tuple[int, str]:
    import urllib.error
    import urllib.request

    try:
        with urllib.request.urlopen(url, timeout=10) as response:  # noqa: S310 - https only
            return response.status, response.read(4096).decode("utf-8", "replace")
    except urllib.error.HTTPError as exc:
        return exc.code, ""
    except (urllib.error.URLError, OSError):
        return 0, ""


# Paths published by Tailscale Serve (scripts/home_lab.py SERVE_ROUTES; a test keeps them in sync).
# /health/ is deliberately NOT published, so roles are told apart by these two instead.
BACKEND_ROLE_PATH = "/api/users/tenants/public/"  # port 443, public, no login
TELEMETRY_ROLE_PATH = "/api/telemetry/health"  # port 8443, public


def looks_like_backend_tenants(status: int, body: str) -> bool:
    """True for the backend's public tenant list: HTTP 200 and a JSON list (or {"results": [...]})."""
    import json

    if status != 200:
        return False
    try:
        data = json.loads(body)
    except ValueError:
        return False
    if isinstance(data, dict):
        data = data.get("results")
    return isinstance(data, list)


def check_endpoints(api_raw: str | None, telemetry_raw: str | None, fetch=fetch_text) -> list[str]:
    """Role check of the two addresses that will become the GitHub secrets (no values printed)."""
    errors: list[str] = []
    try:
        api = normalize_endpoint("backend address", api_raw)
        telemetry = normalize_endpoint("telemetry address", telemetry_raw)
    except EndpointError as exc:
        return [str(exc)]
    if api == telemetry:
        return ["backend and telemetry addresses are identical"]
    if not looks_like_backend_tenants(*fetch(f"{api}{BACKEND_ROLE_PATH}")):
        errors.append(f"backend address does not answer {BACKEND_ROLE_PATH} like the backend")
    status, _ = fetch(f"{telemetry}{TELEMETRY_ROLE_PATH}")
    if status != 200:
        errors.append(f"telemetry address does not answer {TELEMETRY_ROLE_PATH}")
    status, _ = fetch(f"{api}{TELEMETRY_ROLE_PATH}")
    if status == 200:
        errors.append("backend address also serves telemetry health: addresses may be swapped")
    if looks_like_backend_tenants(*fetch(f"{telemetry}{BACKEND_ROLE_PATH}")):
        errors.append("telemetry address answers like the backend: addresses may be swapped")
    return errors


def main(argv: list[str] | None = None) -> int:
    # Programs only from PATH, also those started by other programs.
    os.environ["NoDefaultCurrentDirectoryInExePath"] = "1"
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--keys", type=Path, default=DEFAULT_KEYS)
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("init-keys")
    sub.add_parser("check-endpoints")
    sp = sub.add_parser("sign")
    sp.add_argument("encrypted", type=Path, help="the .apk.cms artifact from GitHub")
    sp.add_argument("--sha256", required=True, help="APK SHA-256 from the run summary")
    sp.add_argument("--out", type=Path, default=Path.home() / "4velo-apk-out")
    args = parser.parse_args(argv)
    try:
        if args.command == "init-keys":
            init_keys(args.keys)
        elif args.command == "check-endpoints":
            errors = check_endpoints(
                os.environ.get("DRIVING_APK_API_URL"), os.environ.get("DRIVING_APK_TELEMETRY_URL")
            )
            for error in errors:
                print(f"ERROR: {error}", file=sys.stderr)
            print(
                f"check-endpoints: {'FAIL' if errors else 'PASS (roles verified, values not printed)'}"
            )
            return 1 if errors else 0
        else:
            sign(args.encrypted, args.sha256, args.out, args.keys)
    except LocalError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
