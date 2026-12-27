"""Signs a fix of the mobile app made by .github/workflows/mobile-update.yml. Works offline (#560).

    python scripts/mobile_update_sign.py open <file.zip.cms> --keys <dir> --out <package.zip>
    python scripts/mobile_update_sign.py sign <package.zip> --sha256 <from the run summary>
        --apk <the APK on the phone> --key <pem> --certificate <pem>
        --register <file> --out <dir>

`sign` compares the package with the SHA-256 copied by hand from the summary of the run before
it reads anything inside, then with the APK the fix is for. It shows what is to be signed and
asks for the password of the key; the bytes are signed as they came. The result passes the
check of the server and is what scripts/mobile_update_release.py takes.

Every signature is in the register before the result appears. The register is a text file with
one JSON line for each signed fix; number and date have to be higher than in all of them. Keep a
copy of it apart from the server. The first time add --new-register.

Needs Python with Django and cryptography, and openssl. Connects to nothing.
"""

from __future__ import annotations

import argparse
import base64
import datetime
import getpass
import hashlib
import io
import json
import os
import re
import sys
import tempfile
import uuid
import warnings
import zipfile
from collections.abc import Callable
from pathlib import Path
from typing import NamedTuple

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding, rsa
from django.conf import settings
from driving_apk_local import LocalError, decrypt, refuse_inside_repo
from driving_apk_ota import ApkError, Expected, Value, check_on, read_settings

SCHEMA = 1
ALGORITHM = "rsa-v1_5-sha256"
MAX_PACKAGE = 200_000_000  # The code and files of the app take about 10 MB.
CHECK_ON_PHONE = """\
Before you type the password, check on GitHub on the phone:
  - the run "Mobile update" with this packageSha256 is from the branch main and is green;
  - its commit is this sourceSha, is on the list of commits of main and its CI is green."""
_ENTRY = re.compile(r"info\.json|manifest\.json|assets/([0-9a-f]{64})")
_SHA256 = re.compile(r"[0-9a-f]{64}")
_SPACE = re.compile(r"\s+")


class Refused(ValueError):
    """Why there is no signature."""


class Package(NamedTuple):
    sha256: str
    info: dict
    body: bytes  # exactly the bytes to be signed
    manifest: dict
    assets: dict[str, bytes]


class Apk(NamedTuple):
    config: dict
    built_at: datetime.datetime
    settings: dict[str, list[Value]]  # of updates, as the phone reads them


def read_package(path: Path, sha256: str) -> Package:
    expected = _SPACE.sub("", sha256).lower()
    if not _SHA256.fullmatch(expected):
        raise Refused("--sha256 must be the 64 characters from the summary of the run")
    with path.open("rb") as file:
        data = file.read(MAX_PACKAGE + 1)
    # Of the bytes that are used below, so the file cannot change in between.
    if hashlib.sha256(data).hexdigest() != expected:
        raise Refused("this is not the package from the summary: its SHA-256 differs")
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        entries = archive.infolist()
        names = [entry.filename for entry in entries]
        if len(set(names)) != len(names) or not all(map(_ENTRY.fullmatch, names)):
            raise Refused("the package holds something else than a fix")
        if sum(entry.file_size for entry in entries) > MAX_PACKAGE:
            raise Refused("the package is too big")
        content = {name: archive.read(name) for name in names}
    info, body = content.pop("info.json"), content.pop("manifest.json")
    info = json.loads(info)
    if info["schema"] != SCHEMA:
        raise Refused("the package was made for another version of this tool")
    assets = {name.removeprefix("assets/"): data for name, data in content.items()}
    return Package(expected, info, body, json.loads(body), assets)


def read_apk(path: Path) -> Apk:
    with zipfile.ZipFile(path) as archive:
        config = json.loads(archive.read("assets/app.config"))
        embedded = json.loads(archive.read("assets/app.manifest"))
    try:
        found = read_settings(path)
    except ApkError as error:
        raise Refused(str(error)) from error
    except Exception as error:  # A damaged binary file can fail anywhere.
        raise Refused(f"cannot inspect the APK: {type(error).__name__}") from error
    built_at = datetime.datetime.fromtimestamp(embedded["commitTime"] / 1000, datetime.UTC)
    return Apk(config, built_at, found)


def _date(text: str) -> datetime.datetime:
    return datetime.datetime.fromisoformat(text)


def _without_build(config: dict) -> tuple:
    extra = {name: value for name, value in config["extra"].items() if name != "build"}
    return config["version"], config["updates"], extra


def check_package(package: Package) -> None:
    """The manifest says the same as the checks made before the build."""
    info, manifest = package.info, package.manifest
    if str(uuid.UUID(manifest["id"])) != manifest["id"]:
        raise Refused("the id of the fix is not a UUID in its usual form")
    build = manifest["extra"]["expoClient"]["extra"]["build"]
    if build != {
        "sha": info["sourceSha"][:7],
        "patch": info["number"],
        "channel": info["channel"],
    }:
        raise Refused("the commit, number or channel of the fix is not the one that was checked")
    if manifest["runtimeVersion"] != info["version"]:
        raise Refused("the version of the fix is not the one that was checked")
    released = set(info["released"])
    if not info["apks"] or any(apk["commit"] not in released for apk in info["apks"]):
        raise Refused("the package does not say that released-code.json is complete")
    if any(_date(manifest["createdAt"]) <= _date(apk["builtAt"]) for apk in info["apks"]):
        raise Refused("the fix is not later than every APK of its version")


def check_fits_apk(package: Package, apk: Apk, certificate: x509.Certificate) -> None:
    """The phone with this APK would take the fix and talk to the same servers."""
    info, manifest, config = package.info, package.manifest, apk.config
    build = config["extra"]["build"]
    if not any(
        known["number"] == build["number"] and known["commit"][:7] == build["sha"]
        for known in info["apks"]
    ):
        raise Refused("the fix was not compared with this APK")
    if _date(manifest["createdAt"]) <= apk.built_at:
        raise Refused("the fix is not later than the APK")
    if _without_build(manifest["extra"]["expoClient"]) != _without_build(config):
        raise Refused("the fix has another version, server or setting than the APK")
    route = f"/api/mobile-updates/{info['channel']}/"
    url = config["updates"]["url"]
    if config["updates"].get("enabled") is not True or not url.endswith(f"{route}manifest/"):
        raise Refused("the APK does not take fixes of this channel from our server")
    base = url.removesuffix("manifest/")
    for asset in [manifest["launchAsset"], *manifest["assets"]]:
        digest = base64.urlsafe_b64decode(asset["hash"] + "=").hex()
        if asset["url"] != f"{base}assets/{digest}/":
            raise Refused("the fix has a file from another host than the APK asks")
    metadata = info["metadata"]
    if metadata.keys() != {"keyid", "alg"} or metadata["alg"] != ALGORITHM:
        raise Refused("the fix names another way of signing")
    # The same check as after the build of an APK, now against the values of the package.
    expected = Expected(
        url=url,
        channel=info["channel"],
        version=info["version"],
        key_id=metadata["keyid"],
        certificate_sha256=certificate.fingerprint(hashes.SHA256()).hex().upper(),
    )
    try:
        errors = check_on(apk.settings, expected, datetime.datetime.now(datetime.UTC))
    except ApkError as error:
        raise Refused(str(error)) from error
    if errors:
        raise Refused(f"the APK would not take the fix: {'; '.join(errors)}")


def read_register(path: Path, new: bool) -> list[dict]:
    """Every signature so far. Nothing is signed without it."""
    if new:
        if path.exists():
            raise Refused("the register is there already; leave out --new-register")
        return []
    if not path.is_file():
        raise Refused("there is no register; the first time add --new-register")
    entries = []
    text = path.read_text(encoding="utf-8")
    if text and not text.endswith("\n"):
        raise Refused("the last line of the register is not finished")
    for number, line in enumerate(text.splitlines(), 1):
        try:
            entry = json.loads(line)
            _date(entry["createdAt"])
            known = entry["packageSha256"], entry["sourceSha"], entry["version"], entry["channel"]
            if not all(isinstance(text, str) for text in known) or type(entry["number"]) is not int:
                raise TypeError
        except (KeyError, TypeError, ValueError) as error:
            raise Refused(f"line {number} of the register cannot be read") from error
        entries.append(entry)
    return entries


def check_register(entries: list[dict], entry: dict, released: list[str]) -> bool:
    """Is it to be written down? False for a package that was signed already."""
    if any(earlier["packageSha256"] == entry["packageSha256"] for earlier in entries):
        return False
    for earlier in entries:
        if earlier["version"] != entry["version"]:
            continue
        # A phone may run it, so the ride store had to be checked against it too.
        if earlier["sourceSha"] not in (entry["sourceSha"], *released):
            raise Refused(f"released-code.json does not list the fix {earlier['sourceSha']}")
        if earlier["channel"] != entry["channel"]:
            continue
        if entry["number"] <= earlier["number"]:
            raise Refused(f"the number has to be higher than {earlier['number']}")
        if _date(entry["createdAt"]) <= _date(earlier["createdAt"]):
            raise Refused(f"the fix is not later than fix {earlier['number']}")
    return True


def ask_password(prompt: str) -> str:
    with warnings.catch_warnings():
        # Without a terminal the password would be shown while it is typed.
        warnings.simplefilter("error", getpass.GetPassWarning)
        return getpass.getpass(prompt)


def load_key(
    pem: bytes, certificate: x509.Certificate, password: Callable[[str], str]
) -> rsa.RSAPrivateKey:
    try:
        serialization.load_pem_private_key(pem, password=None)
    except TypeError:
        pass  # It asks for a password, as it should.
    else:
        raise Refused("the key is not protected with a password")
    # Outside the `try`: a refusal or a cancel while asking is not a wrong password.
    typed = password("Password of the key: ")
    try:
        key = serialization.load_pem_private_key(pem, typed.encode())
    except ValueError as error:
        raise Refused("wrong password or a damaged key") from error
    if not isinstance(key, rsa.RSAPrivateKey) or key.public_key() != certificate.public_key():
        raise Refused("the key does not belong to the certificate")
    return key


def check_as_server(folder: Path, certificate: Path, package: Package) -> None:
    """The same code that decides on the server whether a fix goes out."""
    if not settings.configured:
        settings.configure(USE_TZ=True)
    settings.MOBILE_UPDATES_CERTIFICATE = str(certificate)
    backend = str(Path(__file__).resolve().parents[1] / "backend")
    if backend not in sys.path:
        sys.path.insert(0, backend)
    from core.mobile_update_release import _check_limits
    from core.mobile_updates import BrokenRelease, _check_release

    info = package.info
    try:
        release = _check_release(folder.resolve(), info["channel"], info["version"])
        _check_limits(release)
    except BrokenRelease as error:
        raise Refused(f"the server would refuse the fix: {error}") from error
    if release.body != package.body or release.files != package.assets.keys():
        raise Refused("the package holds other files than the fix names")


def _write(path: Path, data: bytes, mode: str = "xb") -> None:
    with path.open(mode) as file:
        file.write(data)
        file.flush()
        os.fsync(file.fileno())


def sign(
    package_path: Path,
    sha256: str,
    apk_path: Path,
    key_path: Path,
    certificate_path: Path,
    register: Path,
    out: Path,
    new_register: bool = False,
    password: Callable[[str], str] = ask_password,
) -> Path:
    for path, what in ((key_path, "--key"), (register, "--register"), (out, "--out")):
        refuse_inside_repo(path, what)
    package = read_package(package_path, sha256)
    certificate = x509.load_pem_x509_certificate(certificate_path.read_bytes())
    check_package(package)
    check_fits_apk(package, read_apk(apk_path), certificate)
    info = package.info
    entry = {
        "packageSha256": package.sha256,
        "sourceSha": info["sourceSha"],
        "version": info["version"],
        "channel": info["channel"],
        "number": info["number"],
        "createdAt": package.manifest["createdAt"],
    }
    is_new = check_register(read_register(register, new_register), entry, info["released"])
    final = out / f"{info['version']}-{info['channel']}-{info['number']}-{package.sha256[:12]}"
    if final.exists():
        raise Refused(f"{final.name} is there already")
    for left in out.glob(".new-*"):
        raise Refused(f"{left.name} is left from a run that was broken off; look at it, delete it")

    print("To be signed:")
    for name, value in entry.items():
        print(f"  {name}: {value}")
    print(CHECK_ON_PHONE)
    key = load_key(key_path.read_bytes(), certificate, password)
    signature = base64.b64encode(key.sign(package.body, padding.PKCS1v15(), hashes.SHA256()))
    header = f'sig="{signature.decode()}", keyid="{info["metadata"]["keyid"]}", alg="{ALGORITHM}"'

    out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".new-", dir=out) as unfinished:
        folder = Path(unfinished) / "package"
        (folder / "assets").mkdir(parents=True)
        _write(folder / "manifest.json", package.body)
        _write(folder / "signature", header.encode("ascii"))
        for digest, data in package.assets.items():
            _write(folder / "assets" / digest, data)
        check_as_server(folder, certificate_path, package)
        if is_new:
            line = {**entry, "signedAt": datetime.datetime.now(datetime.UTC).isoformat()}
            _write(register, (json.dumps(line) + "\n").encode(), "xb" if new_register else "ab")
        folder.rename(final)
    return final


def main(argv: list[str] | None = None) -> int:
    # Programs only from PATH, also those started by other programs.
    os.environ["NoDefaultCurrentDirectoryInExePath"] = "1"
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    sub = parser.add_subparsers(dest="command", required=True)
    opening = sub.add_parser("open", help="decrypt the file from GitHub")
    opening.add_argument("encrypted", type=Path)
    opening.add_argument("--keys", type=Path, required=True, help="as in driving_apk_local.py")
    opening.add_argument("--out", type=Path, required=True)
    signing = sub.add_parser("sign", help="check, sign and write down")
    signing.add_argument("package", type=Path)
    signing.add_argument("--sha256", required=True, help="from the summary of the run on GitHub")
    signing.add_argument("--new-register", action="store_true")
    for name in ("--apk", "--key", "--certificate", "--register", "--out"):
        signing.add_argument(name, type=Path, required=True)
    asked = parser.parse_args(argv)
    try:
        if asked.command == "open":
            refuse_inside_repo(asked.out, "--out")
            if asked.out.exists():
                raise Refused(f"{asked.out.name} is there already")
            decrypt(asked.encrypted, asked.keys, asked.out)
            print(f"Decrypted: {asked.out}")
        else:
            final = sign(
                asked.package,
                asked.sha256,
                asked.apk,
                asked.key,
                asked.certificate,
                asked.register,
                asked.out,
                asked.new_register,
            )
            print(f"Signed: {final}")
    except (Refused, LocalError, OSError, getpass.GetPassWarning) as error:
        print(f"Refused: {error}", file=sys.stderr)
        return 1
    except (KeyError, TypeError, ValueError, AttributeError, zipfile.BadZipFile) as error:
        print(f"Refused: a file has another shape ({type(error).__name__})", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
