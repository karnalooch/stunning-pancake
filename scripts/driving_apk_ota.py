"""Fail-closed check of the Expo OTA settings inside a built APK (#560).

    python scripts/driving_apk_ota.py off <apk>
    python scripts/driving_apk_ota.py on <apk>

`off`: the APK must say that updates are disabled. A missing setting is refused, because the
library then takes them as enabled.

`on`: the APK must carry exactly the settings named in the environment. A mistake here can be
mended only with another APK:

    OTA_EXPECTED_URL                 https://<name>/api/mobile-updates/<channel>/manifest/
    OTA_EXPECTED_CHANNEL             channel sent in the `expo-channel-name` header
    OTA_EXPECTED_VERSION             runtime version, the same as the version of the app
    OTA_EXPECTED_KEY_ID              `keyid` of the signing key
    OTA_EXPECTED_CERTIFICATE_SHA256  fingerprint of the public certificate (64 hex, colons allowed)

The settings are read from the binary AndroidManifest.xml and resources.arsc, as the phone reads
them, not from a printout of aapt2: that one changes the line breaks of the certificate. Needs
only Python and openssl. Prints names of settings, never their values: logs are public.

Whether a fix fits the native part of the APK is a matter of the tool that prepares the fix: it
compares commits, and the APK holds no mark of its native part.
"""

from __future__ import annotations

import datetime
import hashlib
import json
import os
import re
import shutil
import ssl
import struct
import subprocess
import sys
import tempfile
import zipfile
from collections.abc import Iterator, Mapping
from pathlib import Path
from typing import NamedTuple

from driving_apk_inputs import EndpointError, normalize_endpoint
from driving_apk_verify import normalize_fingerprint

PREFIX = "expo.modules.updates."
ALGORITHM = "rsa-v1_5-sha256"
# Off in the library unless the APK turns them on; each one weakens the check of a fix.
MUST_BE_OFF = (
    "CODE_SIGNING_INCLUDE_MANIFEST_RESPONSE_CERTIFICATE_CHAIN",
    "CODE_SIGNING_ALLOW_UNSIGNED_MANIFESTS",
    "DISABLE_ANTI_BRICKING_MEASURES",
)
# Every setting that may be in an APK with updates on; any other one is refused.
KNOWN = {
    "ENABLED",
    "EXPO_UPDATE_URL",
    "EXPO_RUNTIME_VERSION",
    "EXPO_UPDATES_CHECK_ON_LAUNCH",
    "EXPO_UPDATES_LAUNCH_WAIT_MS",  # The build always writes it; without a check at start unused.
    "UPDATES_CONFIGURATION_REQUEST_HEADERS_KEY",
    "CODE_SIGNING_METADATA",
    "CODE_SIGNING_CERTIFICATE",
    *MUST_BE_OFF,
}

# The same forms as in backend/core/mobile_updates.py.
_CHANNEL = re.compile(r"[a-z0-9][a-z0-9-]{0,31}")
_VERSION = re.compile(r"[0-9]{1,5}\.[0-9]{1,5}\.[0-9]{1,5}")
_KEY_ID = re.compile(r"[A-Za-z0-9_-]{1,64}")
_SHA256 = re.compile(r"[0-9A-Fa-f]{64}|[0-9A-Fa-f]{2}(?::[0-9A-Fa-f]{2}){31}")
# One certificate and nothing else. Without its line breaks the phone cannot read it.
_PEM = re.compile(
    r"-----BEGIN CERTIFICATE-----\r?\n(?:[A-Za-z0-9+/=]{1,76}\r?\n)+-----END CERTIFICATE-----\s*"
)

Value = str | bool | None  # None: a value of a kind that no update setting has


class ApkError(ValueError):
    """Value-free reason why the APK or the expectations cannot be used."""


class Expected(NamedTuple):
    url: str
    channel: str
    version: str
    key_id: str
    certificate_sha256: str


# --- Android binary files (frameworks/base ResourceTypes.h) -----------------------------------

_STRING_POOL, _TABLE, _XML, _RESOURCE_MAP = 0x0001, 0x0002, 0x0003, 0x0180
_START_ELEMENT, _END_ELEMENT = 0x0102, 0x0103
_PACKAGE, _TYPE = 0x0200, 0x0201
_IS_REFERENCE, _IS_STRING, _IS_BOOLEAN = 0x01, 0x03, 0x12
_ATTR_NAME, _ATTR_VALUE = 0x01010003, 0x01010024
_NONE = 0xFFFFFFFF


class Chunk(NamedTuple):
    kind: int
    start: int
    body: int  # where the header ends
    end: int


def _chunk(data: bytes, start: int, limit: int) -> Chunk:
    kind, header, size = struct.unpack_from("<HHI", data, start)
    if header < 8 or size < header or start + size > limit:
        raise ApkError("a damaged Android binary file")
    return Chunk(kind, start, start + header, start + size)


def _chunks(data: bytes, start: int, end: int) -> Iterator[Chunk]:
    while start < end:
        chunk = _chunk(data, start, end)
        yield chunk
        start = chunk.end


def _root(data: bytes, kind: int) -> Chunk:
    root = _chunk(data, 0, len(data))
    if root.kind != kind:
        raise ApkError("an Android binary file of another kind")
    return root


def _strings(data: bytes, pool: Chunk) -> list[str]:
    count, _styles, flags, strings = struct.unpack_from("<IIII", data, pool.start + 8)
    found = []
    for offset in struct.unpack_from(f"<{count}I", data, pool.body):
        at = pool.start + strings + offset
        if flags & 0x100:  # UTF-8: length in characters, length in bytes, text
            at += 2 if data[at] & 0x80 else 1
            length, at = data[at], at + 1
            if length & 0x80:
                length, at = (length & 0x7F) << 8 | data[at], at + 1
            coding = "utf-8"
        else:
            (length,), at = struct.unpack_from("<H", data, at), at + 2
            if length & 0x8000:
                length = (length & 0x7FFF) << 16 | struct.unpack_from("<H", data, at)[0]
                at += 2
            length, coding = length * 2, "utf-16-le"
        if at + length > pool.end:
            raise ApkError("a damaged Android binary file")
        found.append(data[at : at + length].decode(coding, "replace"))
    return found


def _resource_strings(table: bytes, resource: int) -> set[Value]:
    """Every value of a resource, one for each configuration (language, screen...)."""
    root = _root(table, _TABLE)
    pool: list[str] | None = None
    found: set[Value] = set()
    for chunk in _chunks(table, root.body, root.end):
        if chunk.kind == _STRING_POOL and pool is None:
            pool = _strings(table, chunk)
        if chunk.kind != _PACKAGE:
            continue
        if struct.unpack_from("<I", table, chunk.start + 8)[0] != resource >> 24:
            continue
        for part in _chunks(table, chunk.body, chunk.end):
            if part.kind != _TYPE or table[part.start + 8] != resource >> 16 & 0xFF:
                continue
            flags = table[part.start + 9]
            count, entries = struct.unpack_from("<II", table, part.start + 12)
            if flags:  # Sparse or short offsets: not used by our build, so not guessed.
                raise ApkError("resources.arsc has a layout this check does not know")
            index = resource & 0xFFFF
            if index >= count:
                continue
            offset = struct.unpack_from("<I", table, part.body + 4 * index)[0]
            if offset == _NONE:
                continue
            entry = part.start + entries + offset
            size, entry_flags = struct.unpack_from("<HH", table, entry)
            if entry_flags & 0x9:  # A bag of values or a compact entry.
                raise ApkError("resources.arsc has a layout this check does not know")
            kind, value = struct.unpack_from("<BI", table, entry + size + 3)
            found.add(pool[value] if pool is not None and kind == _IS_STRING else None)
    return found


def update_settings(manifest: bytes, table: bytes) -> dict[str, list[Value]]:
    """Values of `expo.modules.updates.*` in <application>, under the name without the prefix.

    A list, because a name set twice must be refused, not resolved by a guess.
    """
    root = _root(manifest, _XML)
    pool: list[str] = []
    ids: tuple[int, ...] = ()
    path: list[str] = []
    applications = 0
    found: dict[str, list[Value]] = {}

    def value_of(kind: int, value: int) -> Value:
        if kind == _IS_STRING:
            return pool[value]
        if kind == _IS_BOOLEAN:
            return value != 0
        if kind == _IS_REFERENCE:
            values = _resource_strings(table, value)
            # Another value for some language would be another setting on that phone.
            return values.pop() if len(values) == 1 else None
        return None

    for chunk in _chunks(manifest, root.body, root.end):
        if chunk.kind == _STRING_POOL:
            pool = _strings(manifest, chunk)
        elif chunk.kind == _RESOURCE_MAP:
            ids = struct.unpack_from(f"<{(chunk.end - chunk.body) // 4}I", manifest, chunk.body)
        elif chunk.kind == _END_ELEMENT:
            path.pop()
        elif chunk.kind == _START_ELEMENT:
            _ns, tag, first, size, count = struct.unpack_from("<IIHHH", manifest, chunk.body)
            path.append(pool[tag])
            applications += path == ["manifest", "application"]
            if path != ["manifest", "application", "meta-data"]:
                continue
            attributes: dict[int, list[Value]] = {_ATTR_NAME: [], _ATTR_VALUE: []}
            for number in range(count):
                at = chunk.body + first + number * size
                name = struct.unpack_from("<I", manifest, at + 4)[0]
                kind, value = struct.unpack_from("<BI", manifest, at + 15)
                # The phone goes by the number of an attribute, not by its text.
                known = ids[name] if name < len(ids) else 0
                if known == _ATTR_NAME and kind != _IS_STRING:
                    raise ApkError("a meta-data entry whose name is not plain text")
                if known in attributes:
                    attributes[known].append(value_of(kind, value))
            for name in attributes[_ATTR_NAME]:
                if isinstance(name, str) and name.startswith(PREFIX):
                    values = attributes[_ATTR_VALUE] or [None]
                    found.setdefault(name.removeprefix(PREFIX), []).extend(values)
    if applications != 1:
        raise ApkError("the manifest does not have exactly one application")
    return found


def application_id(manifest: bytes) -> str:
    """`package` of <manifest> in the binary AndroidManifest.xml: the name Android installs."""
    root = _root(manifest, _XML)
    pool: list[str] = []
    for chunk in _chunks(manifest, root.body, root.end):
        if chunk.kind == _STRING_POOL:
            pool = _strings(manifest, chunk)
        elif chunk.kind == _START_ELEMENT:  # The first element is the root.
            _ns, tag, first, size, count = struct.unpack_from("<IIHHH", manifest, chunk.body)
            if pool[tag] != "manifest":
                break
            found = []
            for number in range(count):
                at = chunk.body + first + number * size
                namespace, name, raw = struct.unpack_from("<III", manifest, at)
                kind, value = struct.unpack_from("<BI", manifest, at + 15)
                if namespace == _NONE and pool[name] == "package":
                    found.append((raw, kind, value))
            if len(found) != 1:
                break
            # Android takes the raw text of an attribute when there is one, not the typed value,
            # so both have to say the same.
            ((raw, kind, value),) = found
            if kind != _IS_STRING or raw == _NONE or pool[raw] != pool[value]:
                raise ApkError("the two forms of the package name differ")
            return pool[value]
    raise ApkError("the manifest does not name exactly one package")


def read_settings(apk: Path) -> dict[str, list[Value]]:
    with zipfile.ZipFile(apk) as archive:
        names = archive.namelist()
        for name in ("AndroidManifest.xml", "resources.arsc"):
            if names.count(name) != 1:
                raise ApkError(f"the APK does not have exactly one {name}")
        return update_settings(archive.read("AndroidManifest.xml"), archive.read("resources.arsc"))


# --- What is expected -------------------------------------------------------------------------


def read_expected(env: Mapping[str, str]) -> Expected:
    def take(name: str, form: re.Pattern[str]) -> str:
        value = env.get(name, "")
        if not form.fullmatch(value):
            raise ApkError(f"{name} is missing or has another form")
        return value

    channel = take("OTA_EXPECTED_CHANNEL", _CHANNEL)
    url = env.get("OTA_EXPECTED_URL", "")
    route = f"/api/mobile-updates/{channel}/manifest/"
    if not url.endswith(route):
        raise ApkError("OTA_EXPECTED_URL is missing or is not the manifest of the channel")
    try:
        # The same rules as for the other addresses of the APK: https and a public-style name.
        normalize_endpoint("the server in OTA_EXPECTED_URL", url.removesuffix(route))
    except EndpointError as error:
        raise ApkError(str(error)) from error
    return Expected(
        url=url,
        channel=channel,
        version=take("OTA_EXPECTED_VERSION", _VERSION),
        key_id=take("OTA_EXPECTED_KEY_ID", _KEY_ID),
        certificate_sha256=normalize_fingerprint(take("OTA_EXPECTED_CERTIFICATE_SHA256", _SHA256)),
    )


# --- The checks -------------------------------------------------------------------------------


def _wrong(settings: dict[str, list[Value]], name: str, right: Value) -> list[str]:
    values = settings.get(name, [])
    if not values:
        return [f"{name} is missing"]
    if len(values) > 1:
        return [f"{name} is set more than once"]
    # The text "true" is not True here, and the phone does not take it for a true value either.
    if values[0] != right:
        return [f"{name} differs from the expected value"]
    return []


def _wrong_map(settings: dict[str, list[Value]], name: str, right: dict[str, str]) -> list[str]:
    """A setting that is a JSON object with exactly these texts."""
    values = settings.get(name, [])
    if len(values) != 1 or not isinstance(values[0], str):
        return _wrong(settings, name, "")
    try:
        pairs = json.loads(values[0], object_pairs_hook=lambda found: found)
    except (ValueError, RecursionError):
        return [f"{name} is not JSON"]
    # As pairs, so that a key given twice is refused too.
    if not isinstance(pairs, list) or not all(isinstance(pair, tuple) for pair in pairs):
        return [f"{name} is not a JSON object"]
    if len(pairs) != len(right) or dict(pairs) != right:
        return [f"{name} differs from the expected value"]
    return []


def check_off(settings: dict[str, list[Value]]) -> list[str]:
    return _wrong(settings, "ENABLED", False)


def check_on(
    settings: dict[str, list[Value]], expected: Expected, now: datetime.datetime
) -> list[str]:
    errors = _wrong(settings, "ENABLED", True)
    errors += _wrong(settings, "EXPO_UPDATE_URL", expected.url)
    errors += _wrong(settings, "EXPO_RUNTIME_VERSION", expected.version)
    errors += _wrong(settings, "EXPO_UPDATES_CHECK_ON_LAUNCH", "NEVER")
    errors += _wrong_map(
        settings,
        "UPDATES_CONFIGURATION_REQUEST_HEADERS_KEY",
        {"expo-channel-name": expected.channel},
    )
    errors += _wrong_map(
        settings, "CODE_SIGNING_METADATA", {"keyid": expected.key_id, "alg": ALGORITHM}
    )
    if settings.keys() - KNOWN:
        errors.append("the APK has an update setting this check does not know")
    for name in MUST_BE_OFF:
        if name in settings:
            errors += _wrong(settings, name, False)
    certificates = settings.get("CODE_SIGNING_CERTIFICATE", [])
    if len(certificates) == 1 and isinstance(certificates[0], str):
        errors += check_certificate(certificates[0], expected.certificate_sha256, now)
    else:
        errors += _wrong(settings, "CODE_SIGNING_CERTIFICATE", "")
    return errors


def _openssl(*args: str) -> str | None:
    """Output, or None when openssl refuses. Its messages can hold names, so they are dropped."""
    flags = 0
    if getattr(sys, "frozen", False) and sys.platform == "win32":
        tool = r"C:\Program Files\Git\usr\bin\openssl.exe"
        expected = "21c43808ddc48b9b2133ed4fe9f4f90d77305568ef3bb8291dd05d271e29a54b"
        if hashlib.sha256(Path(tool).read_bytes()).hexdigest() != expected:
            raise ApkError("unexpected OpenSSL binary")
        flags = subprocess.CREATE_NO_WINDOW
    else:
        tool = shutil.which("openssl")
    if not tool:
        raise ApkError("required tool not found: openssl")
    done = subprocess.run([tool, *args], capture_output=True, check=False, creationflags=flags)
    if done.returncode != 0:
        return None
    return done.stdout.decode("utf-8", "replace").replace("\r\n", "\n")


def _signed_part(der: bytes) -> tuple[bytes, bytes]:
    """(signed bytes, signature) of a certificate: its first and last of three elements."""

    def element(at: int) -> tuple[int, int]:
        length, start = der[at + 1], at + 2
        if length & 0x80:
            start += length & 0x7F
            length = int.from_bytes(der[at + 2 : start])
        return start, start + length

    first = element(0)[0]
    body_end = element(first)[1]
    start, end = element(element(body_end)[1])
    return der[first:body_end], der[start + 1 : end]  # The byte before it counts unused bits.


def _marks(text: str, title: str) -> list[str]:
    found = re.findall(rf"^\s*X509v3 {title}:[^\n]*\n\s+([^\n]+)$", text, re.M)
    return [mark.strip() for mark in found[0].split(",")] if len(found) == 1 else []


def check_certificate(pem: str, sha256: str, now: datetime.datetime) -> list[str]:
    """What expo-updates 55 wants from the certificate (codesigning/CertificateChain.kt)."""
    if not _PEM.fullmatch(pem):
        return ["CODE_SIGNING_CERTIFICATE is not exactly one PEM certificate"]
    der = ssl.PEM_cert_to_DER_cert(pem)
    with tempfile.TemporaryDirectory(prefix="4velo-ota-") as folder:
        file, key, body, signature = (
            Path(folder) / name for name in ("certificate.pem", "key.pem", "body", "signature")
        )
        file.write_text(pem, encoding="ascii", newline="")
        text = _openssl(
            "x509", "-in", str(file), "-noout", "-pubkey", "-subject", "-issuer", "-dates",
            "-text", "-certopt", "no_extensions", "-ext", "keyUsage,extendedKeyUsage",
        )  # fmt: skip
        if text is None:
            return ["CODE_SIGNING_CERTIFICATE cannot be read"]
        # Only the signature, as on the phone. `openssl verify` has rules that the phone has not.
        key.write_text(text[: text.find("subject=")], encoding="ascii")
        for path, part in zip((body, signature), _signed_part(der), strict=True):
            path.write_bytes(part)
        itself = _openssl(
            "dgst", "-sha256", "-verify", str(key), "-signature", str(signature), str(body)
        )
    lines = dict(re.findall(r"^(subject|issuer|notBefore|notAfter)=(.*)$", text, re.M))

    errors = []
    if hashlib.sha256(der).hexdigest().upper() != sha256:
        errors.append("the certificate has another SHA-256 fingerprint")
    if itself is None or lines["subject"] != lines["issuer"]:
        errors.append("the certificate is not signed by its own key with SHA-256")
    if not re.search(r"^\s*Public Key Algorithm: rsaEncryption$", text, re.M):
        errors.append("the certificate does not have an RSA key")
    if "Digital Signature" not in _marks(text, "Key Usage"):
        errors.append("the certificate is not marked for Digital Signature")
    if "Code Signing" not in _marks(text, "Extended Key Usage"):
        errors.append("the certificate is not marked for Code Signing")
    try:
        first, last = (
            datetime.datetime.strptime(lines[name], "%b %d %H:%M:%S %Y GMT").replace(
                tzinfo=datetime.UTC
            )
            for name in ("notBefore", "notAfter")
        )
    except (KeyError, ValueError):
        errors.append("the dates of the certificate cannot be read")
    else:
        if now < first:
            errors.append("the certificate is not valid yet")
        if now > last:
            errors.append("the certificate has expired")
    return errors


def main(argv: list[str]) -> int:
    if len(argv) != 3 or argv[1] not in ("on", "off"):
        print("usage: driving_apk_ota.py on|off <apk>", file=sys.stderr)
        return 2
    mode = argv[1]
    try:
        if mode == "off":
            errors = check_off(read_settings(Path(argv[2])))
        else:
            expected = read_expected(os.environ)
            now = datetime.datetime.now(datetime.UTC)
            errors = check_on(read_settings(Path(argv[2])), expected, now)
    except ApkError as error:
        errors = [str(error)]
    except Exception as error:  # A damaged file can fail anywhere; the text may hold values.
        errors = [f"cannot inspect the APK: {type(error).__name__}"]
    for error in errors:
        print(f"::error::{error}", file=sys.stderr)
    print(f"driving-apk ota {mode}: {'FAIL' if errors else 'PASS'}")
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
