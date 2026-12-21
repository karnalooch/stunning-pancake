"""Puts a signed fix of the mobile app where the server hands it out (#560).

Run by ``scripts/mobile_update_release.py``.

The package is a directory with ``manifest.json`` or ``directive.json``, ``signature`` and
``assets/<sha256>``. It is made and signed elsewhere: there is no key here.

It makes the same checks as the server and refuses a number not higher or a date not later than
that of any release so far. Nothing that lies there is changed or deleted. To withdraw a fix,
release the earlier code under a higher number.

The name of a release holds the hash of its signed bytes. So a run that was broken off, or a
release damaged by a power cut, is put right by the same package: keep every one that went out.
Files get to the disk before they get their final names.
"""

from __future__ import annotations

import contextlib
import datetime
import hashlib
import os
import sys
from collections.abc import Iterator
from pathlib import Path
from typing import NamedTuple

from django.utils import timezone

from core import mobile_updates as server
from core.mobile_updates import PLATFORM, BrokenRelease, Release

MAX_NUMBER = 1_000_000


class Published(NamedTuple):
    name: str
    held_back: str = ""  # Why the server does not hand it out; empty when it does.


def _name(release: Release) -> str:
    """Comes from the signed bytes, so other content is always another directory."""
    if release.rank.number is not None:
        name = f"r{release.rank.number}"
    else:
        name = "back-" + "".join(sign for sign in release.rank.date if sign.isalnum())
    return f"{name}-{hashlib.sha256(release.body).hexdigest()[:16]}"


def _check_limits(release: Release) -> None:
    """Releases stay for good, so one of these would stop all later ones."""
    if release.rank.number is not None and release.rank.number > MAX_NUMBER:
        raise BrokenRelease(f"the number is higher than {MAX_NUMBER}")
    date = datetime.datetime.fromisoformat(release.rank.date)
    if date > timezone.now():
        raise BrokenRelease("the date is in the future")


def _sync_names(folder: Path) -> None:
    """Makes the names in a directory outlast a power cut."""
    if sys.platform == "win32":
        return  # Windows cannot do it; NTFS keeps a journal of the names.
    handle = os.open(folder, os.O_RDONLY)
    try:
        os.fsync(handle)
    finally:
        os.close(handle)


def _make_dir(folder: Path) -> None:
    if folder.is_dir():
        return
    _make_dir(folder.parent)
    folder.mkdir()
    folder.chmod(0o755)  # The server reads as another user.
    _sync_names(folder.parent)


def _write(path: Path, data: bytes) -> None:
    """The whole file or none, under its final name."""
    unfinished = path.with_name(f".new-{path.name}")
    unfinished.unlink(missing_ok=True)
    with unfinished.open("xb") as file:  # Always a new file, never one that lay there.
        file.write(data)
        if hasattr(os, "fchmod"):
            os.fchmod(file.fileno(), 0o644)
        file.flush()
        os.fsync(file.fileno())
    if hashlib.sha256(unfinished.read_bytes()).digest() != hashlib.sha256(data).digest():
        raise BrokenRelease(f"{path.name} was not written properly")
    os.replace(unfinished, path)
    _sync_names(path.parent)


def _release_dir(releases: Path, name: str) -> Path:
    """The directory of one release: right here, not behind a link."""
    folder = server._inside(releases, name)
    if folder.is_symlink():
        raise BrokenRelease(f"{name} is a link")
    return folder


def _put_asset(root: Path, package: Path, digest: str) -> None:
    """Under the hash of the content only one content is right, so a damaged file is replaced."""
    try:
        if server._asset(root, digest) is not None:
            return
    except BrokenRelease:
        pass
    data = (package / "assets" / digest).read_bytes()
    if hashlib.sha256(data).hexdigest() != digest:
        raise BrokenRelease("an asset does not match its hash")
    _write(server._inside(root, "assets", digest), data)


def _put_release(folder: Path, release: Release) -> None:
    files = {f"{release.kind}.json": release.body, "signature": release.signature.encode()}
    if not folder.exists():
        # The server passes over a name with a dot.
        unfinished = _release_dir(folder.parent, f".new-{folder.name}")
        _make_dir(unfinished)
        for name, data in files.items():
            _write(unfinished / name, data)
        unfinished.rename(folder)
        _sync_names(folder.parent)
        return
    # Its name says what has to be inside: anything else is damage.
    for name, data in files.items():
        path = folder / name
        if not path.is_file() or path.read_bytes() != data:
            _write(path, data)


@contextlib.contextmanager
def _only_run(updates: Path) -> Iterator[None]:
    """One run at a time. The system lets go of the lock also when the run is killed."""
    with server._inside(updates, ".lock").open("ab") as file:
        try:
            if sys.platform == "win32":
                import msvcrt

                file.seek(0)
                msvcrt.locking(file.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl

                fcntl.flock(file, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError as error:
            raise BrokenRelease("another run of the release tool is not finished") from error
        yield


def publish(package: Path, updates: Path, channel: str, version: str) -> Published:
    """Releases a package, or puts its release right; BrokenRelease when refused."""
    if not server._CHANNEL.fullmatch(channel) or not server._VERSION.fullmatch(version):
        raise BrokenRelease("the channel or the version has another form")
    if not updates.is_dir():
        raise BrokenRelease("the directory with updates is missing")
    package, updates = package.resolve(), updates.resolve()
    release = server._check_release(package, channel, version)
    _check_limits(release)
    with _only_run(updates):
        return _publish(package, release, updates / channel, channel, version)


def _publish(package: Path, release: Release, root: Path, channel: str, version: str) -> Published:
    name = _name(release)
    releases = server._inside(root, PLATFORM, version).resolve()
    folder = _release_dir(releases, name)
    _release_dir(releases, f".new-{name}")
    held_back = ""
    try:
        if releases.is_dir():
            server._check_newest(root, releases, name, release.rank)
    except BrokenRelease as error:
        # One that is there already is put right also when it is not the newest.
        if not folder.exists():
            raise
        held_back = str(error)

    # Files first, then the release, then the pointer to it.
    _make_dir(server._inside(root, "assets"))
    for digest in sorted(release.files):
        _put_asset(root, package, digest)
    _make_dir(releases)
    _put_release(folder, release)
    if server._check_release(root, channel, version, PLATFORM, version, name) != release:
        raise BrokenRelease("the release is not what the package holds")
    if not held_back:
        _write(releases / "current", f"{name}\n".encode())
        if server._current_release(root, channel, version) != release:
            raise BrokenRelease("the server would hand out something else")
    return Published(name, held_back)
