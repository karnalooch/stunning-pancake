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

Releases are never changed or deleted, and only the newest one goes out: the one with the
highest number and the latest date of its version and channel. Anything else in ``current``
gives 503, also when its files are asked for. The phone keeps all it has downloaded and starts
the latest of it, so an older fix must not reach it. ``core.mobile_update_release`` puts a
release here.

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
from typing import Any, NamedTuple
from urllib.parse import urlsplit

from cryptography import x509
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import padding, rsa
from cryptography.x509.oid import ExtendedKeyUsageOID
from django.conf import settings
from django.http import FileResponse, Http404, HttpRequest, HttpResponse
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


class Rank(NamedTuple):
    """The place of a release among the others."""

    number: int | None  # None: the way back to the code in the APK
    date: str  # In the one form that sorts as text.


class Release(NamedTuple):
    kind: str  # "manifest" or "directive", also the name of the part in the answer
    body: bytes  # exactly the signed bytes
    signature: str
    files: frozenset[str]  # SHA-256 of the files it needs
    rank: Rank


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


def _date(text: Any) -> str:
    """The phone reads another form as "now" or not at all, and by the date it picks a fix."""
    if not isinstance(text, str) or not _DATE.fullmatch(text):
        raise BrokenRelease("a date in another form")
    datetime.datetime.strptime(text, "%Y-%m-%dT%H:%M:%S.%fZ")  # No 13th month.
    return text


def _rank(kind: str, content: dict[str, Any]) -> Rank:
    if kind == "directive":
        return Rank(None, _date(content["parameters"]["commitTime"]))
    number = content["extra"]["expoClient"]["extra"]["build"].get("patch")
    if type(number) is not int or number < 1:
        raise BrokenRelease("no number of the fix")
    return Rank(number, _date(content["createdAt"]))


def _check_manifest(
    content: dict[str, Any], channel: str, version: str, root: Path
) -> frozenset[str]:
    """SHA-256 of the files of the fix."""
    if content.get("runtimeVersion") != version:
        raise BrokenRelease("signed for another version")
    build = content["extra"]["expoClient"]["extra"]["build"]
    if build.get("channel") != channel:
        raise BrokenRelease("signed for another channel")
    # The phone can choose fixes by it, so a filter could hold a later one back.
    if content.get("metadata") != {}:
        raise BrokenRelease("metadata is not empty")
    for asset in content["assets"]:
        # The phone leaves such a file out without a word.
        extension = asset.get("fileExtension")
        if not isinstance(extension, str) or not _EXTENSION.fullmatch(extension):
            raise BrokenRelease("an asset without a file extension")
    files = set()
    for asset in [content["launchAsset"], *content["assets"]]:
        raw = base64.urlsafe_b64decode(asset["hash"] + "=")
        # The phone compares the text, so it has to be written in the one usual way.
        if len(raw) != 32 or base64.urlsafe_b64encode(raw).decode() != asset["hash"] + "=":
            raise BrokenRelease("an asset without a proper hash")
        digest = raw.hex()
        url = urlsplit(asset["url"])
        own = f"/api/mobile-updates/{channel}/assets/{digest}/"
        if url.scheme != "https" or url.path != own or url.query or url.fragment:
            raise BrokenRelease("the address of an asset is not the one of its hash")
        stored = _asset(root, digest)
        if stored is None:
            raise BrokenRelease("an asset is missing")
        # The phone does not download a file whose key it knows, whatever is inside.
        if asset.get("key") != stored[1]:
            raise BrokenRelease("an asset without the key of its content")
        files.add(digest)
    return frozenset(files)


def _check_directive(content: dict[str, Any], channel: str, version: str) -> None:
    if content.get("type") != "rollBackToEmbedded":
        raise BrokenRelease("an unknown directive")
    # The protocol ties a directive to nothing. Without this one signed for the trial
    # channel could be put on another one.
    extra = content["extra"]
    if extra.get("channel") != channel or extra.get("runtimeVersion") != version:
        raise BrokenRelease("a directive signed for another channel or version")


def _read_release(root: Path, *folder: str) -> tuple[str, bytes, dict[str, Any], Rank]:
    """(kind, bytes, content, rank) of a release, before any check of who signed it."""
    kinds = [
        kind
        for kind in ("manifest", "directive")
        if _inside(root, *folder, f"{kind}.json").is_file()
    ]
    if len(kinds) != 1:
        raise BrokenRelease("a release needs either a manifest or a directive")
    kind = kinds[0]
    body = _read(_inside(root, *folder, f"{kind}.json"))
    try:
        content = json.loads(body)
        return kind, body, content, _rank(kind, content)
    except (KeyError, TypeError, ValueError, AttributeError) as error:
        raise BrokenRelease(f"the {kind} has another shape") from error


def _check_release(root: Path, channel: str, version: str, *folder: str) -> Release:
    """A release fit for the phone: signed by us, for this channel and version, and whole."""
    kind, body, content, rank = _read_release(root, *folder)
    signature_file = _inside(root, *folder, "signature")
    if not signature_file.is_file():
        raise BrokenRelease("no signature")
    signature = _read(signature_file).decode("ascii", "replace").strip()
    _check_signature(body, signature)
    files: frozenset[str] = frozenset()
    try:
        if kind == "manifest":
            files = _check_manifest(content, channel, version, root)
        else:
            _check_directive(content, channel, version)
    except (KeyError, TypeError, ValueError, AttributeError) as error:
        raise BrokenRelease(f"the {kind} has another shape") from error
    return Release(kind, body, signature, files, rank)


def _check_newest(root: Path, releases: Path, name: str, rank: Rank) -> None:
    """Higher in number and later in date than every other release of the version.

    A way back has no number, so only its date counts. A release that cannot be read stops the
    others: nobody knows whether it is newer.
    """
    try:
        others = [path.name for path in releases.iterdir() if path.is_dir()]
    except OSError as error:
        raise BrokenRelease("the list of releases cannot be read") from error
    for other in others:
        # Under another name lies only what the release tool has not finished.
        if other == name or not _RELEASE.fullmatch(other):
            continue
        try:
            number, date = _read_release(root, PLATFORM, releases.name, other)[3]
        except BrokenRelease as error:
            raise BrokenRelease(f"release {other} cannot be compared: {error}") from error
        if rank.date <= date:
            raise BrokenRelease(f"the date is not later than that of release {other}")
        if rank.number is not None and number is not None and rank.number <= number:
            raise BrokenRelease(f"the number is not higher than that of release {other}")


def _current_release(root: Path, channel: str, version: str) -> Release | None:
    """What is handed out now, or None when there is no fix."""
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
    release = _check_release(root, channel, releases.name, PLATFORM, releases.name, name)
    _check_newest(root, releases, name, release.rank)
    return release


def _is_handed_out(root: Path, channel: str, digest: str) -> bool:
    """Does the file belong to a fix that is handed out now, for any version of the app?"""
    try:
        platform = _inside(root, PLATFORM)
        names = [path.name for path in platform.iterdir()] if platform.is_dir() else []
    except OSError as error:
        raise BrokenRelease("the list of versions cannot be read") from error
    broken: Exception | None = None
    for version in filter(_VERSION.fullmatch, names):
        try:
            release = _current_release(root, channel, version)
        except (BrokenRelease, OSError) as error:
            broken = error  # Another version can still have the file.
            continue
        if release and digest in release.files:
            return True
    if broken:
        raise broken
    return False


def _answer(response: HttpResponse) -> HttpResponse:
    response["expo-protocol-version"] = "1"
    response["expo-sfv-version"] = "0"
    response["Cache-Control"] = "private, max-age=0"
    return response


def _unavailable(root: Path, error: Exception) -> HttpResponse:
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
    except (BrokenRelease, OSError) as error:  # OSError: no right to read there.
        return _unavailable(root, error)
    if release is None:
        return _answer(HttpResponse(status=204))

    boundary = f"4velo-{secrets.token_hex(16)}"
    head = (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="{release.kind}"\r\n'
        "Content-Type: application/json; charset=utf-8\r\n"
        f"expo-signature: {release.signature}\r\n\r\n"
    )
    return _answer(
        HttpResponse(
            head.encode() + release.body + f"\r\n--{boundary}--\r\n".encode(),
            content_type=f"multipart/mixed; boundary={boundary}",
        )
    )


@require_safe
def mobile_update_asset(request: HttpRequest, channel: str, digest: str) -> HttpResponse:
    """A file of a fix that is handed out now, under the hash of its content."""
    root = _channel_dir(channel)
    if not _DIGEST.fullmatch(digest):
        raise Http404
    try:
        # A number written out again: the text of the request does not go into the path.
        digest = f"{int(digest, 16):064x}"
        stored = _asset(root, digest)
        if stored is not None and not _is_handed_out(root, channel, digest):
            stored = None
        file = stored[0].open("rb") if stored else None
    except (BrokenRelease, OSError) as error:
        return _unavailable(root, error)
    if file is None:
        raise Http404
    response = FileResponse(file, content_type="application/octet-stream")
    response["Cache-Control"] = "private, max-age=31536000, immutable"
    return response
