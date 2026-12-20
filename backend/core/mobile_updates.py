"""Hands out fixes of the mobile app in the Expo Updates protocol, version 1 (#560).

The server only passes on what was signed elsewhere: it holds no private key, signs nothing
and has no address that takes files. The phone checks the signature again; here it is checked
so that a broken or foreign package never leaves the server. Off by default.

Files under ``MOBILE_UPDATES_DIR``, written by the release tool::

    <channel>/assets/<sha256 in hex>                      files of all releases of the channel
    <channel>/android/<version>/current                   name of the release handed out now
    <channel>/android/<version>/<release>/manifest.json   exactly the signed bytes
    <channel>/android/<version>/<release>/signature       value of ``expo-signature``

A release that takes the app back to the code in the APK has ``directive.json`` instead of
``manifest.json``. ``current`` is written last, so a half-copied release is never seen.

The version is the one of the APK. A change of native code always raises it, so a fix of one
version cannot reach an app with other native code.

The phone also sends the id of its installation and the text of the last crash in headers.
They are not read here, and ``core.log_redaction`` keeps them out of error reports.
"""

from __future__ import annotations

import base64
import binascii
import datetime
import functools
import hashlib
import json
import logging
import re
import secrets
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

from cryptography import x509
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import padding, rsa
from cryptography.x509.oid import ExtendedKeyUsageOID
from django.conf import settings
from django.http import FileResponse, Http404, HttpRequest, HttpResponse
from django.urls import reverse
from django.utils import timezone
from django.views.decorators.http import require_safe

logger = logging.getLogger(__name__)

PLATFORM = "android"
_CHANNEL = re.compile(r"[a-z0-9][a-z0-9-]{0,31}")
_VERSION = re.compile(r"\d{1,5}\.\d{1,5}\.\d{1,5}")
_RELEASE = re.compile(r"[A-Za-z0-9][A-Za-z0-9-]{0,63}")
_DIGEST = re.compile(r"[0-9a-f]{64}")
_SIGNATURE = re.compile(
    r'sig="(?P<sig>[A-Za-z0-9+/]+={0,2})", keyid="[A-Za-z0-9_-]{1,64}", alg="rsa-v1_5-sha256"'
)
_EXTENSION = re.compile(r"\.?[A-Za-z0-9]{1,16}")
_DATE = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z")
_MAX_TEXT = 1_000_000


class BrokenRelease(Exception):
    """What lies on the server must not be handed out. The message goes to the log."""


def _channel_dir(asked: str) -> Path:
    """The directory of a channel; 404 when updates are off or there is no such channel.

    Its name comes from the settings: no text of a request ever becomes a part of a path.
    """
    if settings.MOBILE_UPDATES_ENABLED and settings.MOBILE_UPDATES_DIR:
        for channel in settings.MOBILE_UPDATES_CHANNELS:
            if channel == asked and _CHANNEL.fullmatch(channel):
                return Path(settings.MOBILE_UPDATES_DIR).resolve() / channel
    raise Http404


def _version_dir(root: Path, asked: str) -> Path | None:
    """The directory of a version of the app. None when it has no fix."""
    platform = _inside(root, PLATFORM)
    if not platform.is_dir():
        return None
    try:
        return next((path for path in platform.iterdir() if path.name == asked), None)
    except OSError as error:
        raise BrokenRelease("the list of versions cannot be read") from error


def _inside(root: Path, *parts: str) -> Path:
    """A path below `root`, also after following links."""
    path = root.joinpath(*parts)
    if not path.resolve().is_relative_to(root):
        raise BrokenRelease("a path leads out of the directory with updates")
    return path


def _read(path: Path) -> bytes:
    try:
        with path.open("rb") as file:
            data = file.read(_MAX_TEXT + 1)
    except OSError as error:
        raise BrokenRelease(f"{path.name} cannot be read") from error
    if len(data) > _MAX_TEXT:
        raise BrokenRelease(f"{path.name} is too long")
    return data


@functools.lru_cache(maxsize=4096)
def _hashes(path: Path, _size: int, _mtime_ns: int) -> tuple[str, str]:
    """SHA-256 of a file, and the key under which the phone has to keep it.

    The key is the MD5 that the build gives to the files inside the APK, so the phone does not
    download again what it has. It only tells files apart; SHA-256 guards the content.
    """
    sha256, key = hashlib.sha256(), hashlib.md5(usedforsecurity=False)
    with path.open("rb") as file:
        while part := file.read(1 << 20):
            sha256.update(part)
            key.update(part)
    return sha256.hexdigest(), key.hexdigest()


def _asset(channel_dir: Path, digest: str) -> tuple[Path, str] | None:
    """The file with this content and its key. None when there is none."""
    path = _inside(channel_dir, "assets", digest)
    if not path.is_file():
        return None
    try:
        stat = path.stat()
        # Counted once for each state of the file, not with every request.
        found, key = _hashes(path, stat.st_size, stat.st_mtime_ns)
    except OSError as error:
        raise BrokenRelease("an asset cannot be read") from error
    if found != digest:
        raise BrokenRelease("an asset does not match its hash")
    return path, key


def _check_use(certificate: x509.Certificate) -> None:
    """Without these two marks the phone refuses every fix."""
    try:
        marks = certificate.extensions
        signs = marks.get_extension_for_class(x509.KeyUsage).value.digital_signature
        uses = marks.get_extension_for_class(x509.ExtendedKeyUsage).value
    except (x509.ExtensionNotFound, x509.DuplicateExtension, ValueError) as error:
        raise BrokenRelease("the public certificate does not say what it is for") from error
    if not signs or ExtendedKeyUsageOID.CODE_SIGNING not in uses:
        raise BrokenRelease("the public certificate is not for signing code")


def _check_signature(body: bytes, header: str) -> None:
    """Signed with the key of the public certificate that is also built into the APK?"""
    match = _SIGNATURE.fullmatch(header)
    if match is None:
        raise BrokenRelease("no signature")
    try:
        pem = Path(settings.MOBILE_UPDATES_CERTIFICATE or "").read_bytes()
        certificate = x509.load_pem_x509_certificate(pem)
        key = certificate.public_key()
    except (OSError, ValueError) as error:
        raise BrokenRelease("the public certificate cannot be read") from error
    # The phone refuses a fix outside these dates too.
    if timezone.now() < certificate.not_valid_before_utc:
        raise BrokenRelease("the public certificate is not valid yet")
    if timezone.now() > certificate.not_valid_after_utc:
        raise BrokenRelease("the public certificate has expired")
    _check_use(certificate)
    if not isinstance(key, rsa.RSAPublicKey):
        raise BrokenRelease("the public certificate has another kind of key")
    try:
        signature = base64.b64decode(match["sig"], validate=True)
        key.verify(signature, body, padding.PKCS1v15(), hashes.SHA256())
    except (InvalidSignature, binascii.Error) as error:
        raise BrokenRelease("the signature does not match") from error


def _check_date(text: Any) -> None:
    """The phone reads another form as "now" or not at all, and by the date it picks a fix."""
    if not isinstance(text, str) or not _DATE.fullmatch(text):
        raise BrokenRelease("a date in another form")
    datetime.datetime.strptime(text, "%Y-%m-%dT%H:%M:%S.%fZ")  # No 13th month.


def _check_manifest(content: dict[str, Any], channel: str, version: str, root: Path) -> None:
    if content.get("runtimeVersion") != version:
        raise BrokenRelease("signed for another version")
    build = content["extra"]["expoClient"]["extra"]["build"]
    if build.get("channel") != channel:
        raise BrokenRelease("signed for another channel")
    patch = build.get("patch")
    if type(patch) is not int or patch < 1:
        raise BrokenRelease("no number of the fix")
    # The phone can choose fixes by it, so a filter could hold a later one back.
    if content.get("metadata") != {}:
        raise BrokenRelease("metadata is not empty")
    _check_date(content["createdAt"])
    for asset in content["assets"]:
        # The phone leaves such a file out without a word.
        extension = asset.get("fileExtension")
        if not isinstance(extension, str) or not _EXTENSION.fullmatch(extension):
            raise BrokenRelease("an asset without a file extension")
    for asset in [content["launchAsset"], *content["assets"]]:
        raw = base64.urlsafe_b64decode(asset["hash"] + "=")
        # The phone compares the text, so it has to be written in the one usual way.
        if len(raw) != 32 or base64.urlsafe_b64encode(raw).decode() != asset["hash"] + "=":
            raise BrokenRelease("an asset without a proper hash")
        digest = raw.hex()
        url = urlsplit(asset["url"])
        own = reverse("mobile-update-asset", args=[channel, digest])
        if url.scheme != "https" or url.path != own or url.query or url.fragment:
            raise BrokenRelease("the address of an asset is not the one of its hash")
        stored = _asset(root, digest)
        if stored is None:
            raise BrokenRelease("an asset is missing")
        # The phone does not download a file whose key it knows, whatever is inside.
        if asset.get("key") != stored[1]:
            raise BrokenRelease("an asset without the key of its content")


def _check_directive(content: dict[str, Any], channel: str, version: str) -> None:
    if content.get("type") != "rollBackToEmbedded":
        raise BrokenRelease("an unknown directive")
    _check_date(content["parameters"]["commitTime"])
    # The protocol ties a directive to nothing. Without this one signed for the trial
    # channel could be put on another one.
    extra = content["extra"]
    if extra.get("channel") != channel or extra.get("runtimeVersion") != version:
        raise BrokenRelease("a directive signed for another channel or version")


def _current_release(root: Path, channel: str, version: str) -> tuple[str, bytes, str] | None:
    """(name of the part, signed bytes, signature), or None when there is no fix."""
    if not root.parent.is_dir():
        raise BrokenRelease("the directory with updates is missing")
    releases = _version_dir(root, version)
    if releases is None:
        return None
    pointer = _inside(root, PLATFORM, releases.name, "current")
    if not pointer.exists():
        return None
    name = _read(pointer).decode("ascii", "replace").strip()
    if not _RELEASE.fullmatch(name):
        raise BrokenRelease("the name of the release is not valid")
    kinds = [
        kind
        for kind in ("manifest", "directive")
        if _inside(root, PLATFORM, releases.name, name, f"{kind}.json").is_file()
    ]
    if len(kinds) != 1:
        raise BrokenRelease("a release needs either a manifest or a directive")
    kind = kinds[0]
    body = _read(_inside(root, PLATFORM, releases.name, name, f"{kind}.json"))
    signature_file = _inside(root, PLATFORM, releases.name, name, "signature")
    if not signature_file.is_file():
        raise BrokenRelease("no signature")
    signature = _read(signature_file).decode("ascii", "replace").strip()
    _check_signature(body, signature)
    try:
        content = json.loads(body)
        if kind == "manifest":
            _check_manifest(content, channel, version, root)
        else:
            _check_directive(content, channel, version)
    except (KeyError, TypeError, ValueError, AttributeError) as error:
        raise BrokenRelease(f"the {kind} has another shape") from error
    return kind, body, signature


def _answer(response: HttpResponse) -> HttpResponse:
    response["expo-protocol-version"] = "1"
    response["expo-sfv-version"] = "0"
    response["Cache-Control"] = "private, max-age=0"
    return response


def _unavailable(root: Path, error: BrokenRelease) -> HttpResponse:
    logger.error("Mobile update on channel %s is not handed out: %s", root.name, error)
    return HttpResponse("Update unavailable", status=503, content_type="text/plain")


@require_safe
def mobile_update_manifest(request: HttpRequest, channel: str) -> HttpResponse:
    """The current fix for the version of the asking app; 204 when there is none."""
    root = _channel_dir(channel)
    version = request.headers.get("expo-runtime-version", "")
    if (
        request.headers.get("expo-protocol-version") != "1"
        or request.headers.get("expo-platform") != PLATFORM
        or not _VERSION.fullmatch(version)
    ):
        return HttpResponse("Unsupported request", status=400, content_type="text/plain")
    try:
        release = _current_release(root, channel, version)
    except BrokenRelease as error:
        return _unavailable(root, error)
    if release is None:
        return _answer(HttpResponse(status=204))

    kind, body, signature = release
    boundary = f"4velo-{secrets.token_hex(16)}"
    head = (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="{kind}"\r\n'
        "Content-Type: application/json; charset=utf-8\r\n"
        f"expo-signature: {signature}\r\n\r\n"
    )
    return _answer(
        HttpResponse(
            head.encode() + body + f"\r\n--{boundary}--\r\n".encode(),
            content_type=f"multipart/mixed; boundary={boundary}",
        )
    )


@require_safe
def mobile_update_asset(request: HttpRequest, channel: str, digest: str) -> HttpResponse:
    """A file of a fix, under the hash of its content."""
    root = _channel_dir(channel)
    if not _DIGEST.fullmatch(digest):
        raise Http404
    try:
        # A number written out again: the text of the request does not go into the path.
        stored = _asset(root, f"{int(digest, 16):064x}")
    except BrokenRelease as error:
        return _unavailable(root, error)
    if stored is None:
        raise Http404
    response = FileResponse(stored[0].open("rb"), content_type="application/octet-stream")
    response["Cache-Control"] = "private, max-age=31536000, immutable"
    return response
