"""Puts a signed fix of the mobile app where the server hands it out (#560).

Run by ``scripts/mobile_update_release.py``.

The package is a directory with ``manifest.json`` or ``directive.json``, ``signature`` and
``assets/<sha256>``. It is made and signed elsewhere: there is no key here.

It makes the same checks as the server and refuses a number not higher or a date not later than
that of any release so far. Nothing that lies there is changed or deleted. To withdraw a fix,
release the earlier code under a higher number.

A run that was broken off can be repeated with the same package.
"""

from __future__ import annotations

import datetime
import os
from pathlib import Path

from django.utils import timezone

from core import mobile_updates as server
from core.mobile_updates import PLATFORM, BrokenRelease, Release

MAX_NUMBER = 1_000_000


def _name(release: Release) -> str:
    """Comes from the signed part, so one number is always one directory."""
    if release.rank.number is not None:
        return f"r{release.rank.number}"
    return "back-" + "".join(sign for sign in release.rank.date if sign.isalnum())


def _check_limits(release: Release) -> None:
    """Releases stay for good, so one of these would stop all later ones."""
    if release.rank.number is not None and release.rank.number > MAX_NUMBER:
        raise BrokenRelease(f"the number is higher than {MAX_NUMBER}")
    date = datetime.datetime.fromisoformat(release.rank.date)
    if date > timezone.now():
        raise BrokenRelease("the date is in the future")


def _write(path: Path, data: bytes) -> None:
    """The whole file or none, under its final name."""
    unfinished = path.with_name(f".new-{path.name}")
    unfinished.write_bytes(data)
    os.replace(unfinished, path)


def _same(folder: Path, release: Release) -> bool:
    """Is it this very release, left by a run that was broken off?"""
    files = {f"{release.kind}.json": release.body, "signature": release.signature.encode()}
    return {path.name for path in folder.iterdir()} == set(files) and all(
        (folder / name).read_bytes() == data for name, data in files.items()
    )


def publish(package: Path, updates: Path, channel: str, version: str) -> str:
    """The name of the release that is handed out from now on; BrokenRelease when refused."""
    if not server._CHANNEL.fullmatch(channel) or not server._VERSION.fullmatch(version):
        raise BrokenRelease("the channel or the version has another form")
    if not updates.is_dir():
        raise BrokenRelease("the directory with updates is missing")
    package, root = package.resolve(), updates.resolve() / channel
    release = server._check_release(package, channel, version)
    _check_limits(release)

    name = _name(release)
    releases = server._inside(root, PLATFORM, version)
    folder = releases / name
    if folder.exists() and not _same(folder, release):
        raise BrokenRelease(f"release {name} is already there and stays as it is")
    if releases.is_dir():
        server._check_newest(root, releases, name, release.rank)

    # Files first, then the release, then the pointer to it.
    assets = server._inside(root, "assets")
    assets.mkdir(parents=True, exist_ok=True)
    for digest in release.files:
        # One that is there already is used by other releases; a damaged one raises.
        if server._asset(root, digest) is None:
            _write(assets / digest, (package / "assets" / digest).read_bytes())
            server._asset(root, digest)
    if not folder.exists():
        # The server passes over a name with a dot.
        unfinished = releases / f".new-{name}"
        unfinished.mkdir(parents=True, exist_ok=True)
        (unfinished / f"{release.kind}.json").write_bytes(release.body)
        (unfinished / "signature").write_bytes(release.signature.encode())
        unfinished.rename(folder)
    _write(releases / "current", f"{name}\n".encode())

    if server._current_release(root, channel, version) != release:
        raise BrokenRelease("the server would hand out something else")
    return name
