"""The tool that puts signed fixes of the mobile app on the server (#560)."""

from __future__ import annotations

import json
import os
import shutil
import stat
import subprocess
import sys
from pathlib import Path

import pytest

from core import mobile_update_release as tool
from core.mobile_updates import BrokenRelease
from core.test_mobile_updates import (  # noqa: F401  (key and releases are fixtures)
    BUNDLE,
    VERSION,
    ask,
    day,
    digest_of,
    key,
    new_key,
    part_of,
    releases,
    signature_of,
)

pytestmark = pytest.mark.django_db


@pytest.fixture(autouse=True)
def today(monkeypatch):
    import datetime

    now = datetime.datetime(2026, 12, 21, tzinfo=datetime.UTC)
    monkeypatch.setattr(tool.timezone, "now", lambda: now)


@pytest.fixture
def pack(releases, tmp_path):  # noqa: F811
    """Makes a signed package and returns its directory."""
    maker = type(releases)(tmp_path / "work", releases.key)
    made = iter(range(100))

    def make(kind="manifest", by=None, **content) -> Path:
        folder = tmp_path / "packages" / str(next(made))
        maker.root = folder / "work"
        body = json.dumps(getattr(maker, kind)(**content)).encode()
        (folder / "work").mkdir(parents=True, exist_ok=True)
        assets = folder / "work" / content.get("channel", "proby") / "assets"
        if assets.is_dir():
            assets.rename(folder / "assets")
        (folder / f"{kind}.json").write_bytes(body)
        (folder / "signature").write_text(signature_of(body, by or releases.key))
        return folder

    make.publish = lambda *args, **content: tool.publish(
        make(*args, **content), releases.root, "proby", VERSION
    )
    return make


def everything(root: Path) -> dict:
    files = {path for path in root.rglob("*") if path.is_file() and path.name != ".lock"}
    return {path: path.read_bytes() for path in files}


def folder_of(releases, number: int) -> Path:  # noqa: F811
    return next((releases.root / "proby" / "android" / VERSION).glob(f"r{number}-*"))


def number_now() -> int:
    manifest = json.loads(part_of(ask())[1])
    return manifest["extra"]["expoClient"]["extra"]["build"]["patch"]


def test_one_fix_after_another(pack):
    for number in (4, 5, 6):
        done = pack.publish(patch=number, date=day(number), code=b"%d" % number)
        assert done.name.startswith(f"r{number}-")
        assert not done.held_back
        assert number_now() == number


def test_what_is_not_newer_is_refused_and_changes_nothing(pack, releases):  # noqa: F811
    pack.publish(patch=4, date=day(4))
    before = everything(releases.root)
    for content, reason in (
        ({"patch": 3, "date": day(5)}, "number is not higher"),
        ({"patch": 4, "date": day(5)}, "number is not higher"),
        ({"patch": 5, "date": day(3)}, "date is not later"),
        ({"patch": 5, "date": day(4)}, "date is not later"),
        ({"patch": 5, "date": day(22)}, "in the future"),
        ({"patch": 1_000_001, "date": day(5)}, "higher than"),
        ({"patch": 5, "date": day(5), "channel": "wszyscy"}, "another channel"),
        ({"patch": 5, "date": day(5), "version": "0.4.1"}, "another version"),
        ({"patch": 5, "date": day(5), "by": new_key()}, "signature does not match"),
        ({"kind": "directive", "date": day(3)}, "date is not later"),
        ({"kind": "directive", "date": day(22)}, "in the future"),
    ):
        with pytest.raises(BrokenRelease, match=reason):
            pack.publish(**content)
        assert everything(releases.root) == before, content


def test_a_fix_is_withdrawn_by_the_earlier_code_under_a_higher_number(pack, releases):  # noqa: F811
    pack.publish(patch=4, date=day(4), code=b"good")
    pack.publish(patch=5, date=day(5), code=b"bad")
    before = everything(releases.root)
    pack.publish(patch=6, date=day(6), code=b"good")
    assert number_now() == 6
    pointer = releases.root / "proby" / "android" / VERSION / "current"
    after = everything(releases.root)
    assert {path: after[path] for path in before if path != pointer} == {
        path: data for path, data in before.items() if path != pointer
    }


def test_the_way_back_and_a_fix_after_it(pack):
    pack.publish(patch=4, date=day(4))
    assert pack.publish("directive", date=day(5)).name.startswith("back-20261205T120000000Z-")
    assert part_of(ask())[0] == "directive"
    with pytest.raises(BrokenRelease, match="number is not higher"):
        pack.publish(patch=3, date=day(6))
    pack.publish(patch=5, date=day(6))
    assert number_now() == 5


@pytest.mark.parametrize("step", ["rename", "current"])
def test_a_run_broken_off_can_be_repeated(pack, releases, monkeypatch, step):  # noqa: F811
    pack.publish(patch=4, date=day(4))
    package = pack(patch=5, date=day(5), code=b"five")
    with monkeypatch.context() as patched:
        if step == "rename":

            def stop(*_):
                raise OSError("stopped")

            patched.setattr(Path, "rename", stop)
        else:
            write = tool._write

            def stop_at_current(path, data):
                if path.name == "current":
                    raise OSError("stopped")
                write(path, data)

            patched.setattr(tool, "_write", stop_at_current)
        with pytest.raises(OSError, match="stopped"):
            tool.publish(package, releases.root, "proby", VERSION)
    # Before the release is there the last one goes out; then nothing, until it is finished.
    assert ask().status_code == (200 if step == "rename" else 503)
    tool.publish(package, releases.root, "proby", VERSION)
    assert number_now() == 5


DAMAGE = {
    "empty": lambda path: path.write_bytes(b""),
    "missing": lambda path: path.unlink(),
    "cut": lambda path: path.write_bytes(path.read_bytes()[:-9]),
    "zeros": lambda path: path.write_bytes(bytes(path.stat().st_size)),
}


@pytest.mark.parametrize("damage", DAMAGE)
@pytest.mark.parametrize("what", ["manifest.json", "signature", "both", "asset", "current"])
def test_the_same_package_puts_a_damaged_release_right(pack, releases, what, damage):  # noqa: F811
    package = pack(patch=5, date=day(5))
    tool.publish(package, releases.root, "proby", VERSION)
    folder, before = folder_of(releases, 5), everything(releases.root)
    paths = {
        "both": [folder / "manifest.json", folder / "signature"],
        "asset": [releases.root / "proby" / "assets" / digest_of(BUNDLE)],
        "current": [folder.parent / "current"],
    }.get(what, [folder / what])
    for path in paths:
        DAMAGE[damage](path)
    assert ask().status_code != 200
    # Another content under this number does not get in its place.
    with pytest.raises(BrokenRelease):
        pack.publish(patch=5, date=day(6), code=b"another")
    tool.publish(package, releases.root, "proby", VERSION)
    assert everything(releases.root) == before
    assert number_now() == 5


def test_a_damaged_older_release_is_put_right_and_stays_older(pack, releases):  # noqa: F811
    older = pack(patch=4, date=day(4), code=b"good")
    tool.publish(older, releases.root, "proby", VERSION)
    pack.publish(patch=5, date=day(5), code=b"bad")
    before = everything(releases.root)
    (folder_of(releases, 4) / "manifest.json").write_bytes(b"")
    assert ask().status_code == 503
    with pytest.raises(BrokenRelease, match="cannot be compared"):
        pack.publish(patch=6, date=day(6))
    assert "not later than that of release r5-" in (
        tool.publish(older, releases.root, "proby", VERSION).held_back
    )
    assert everything(releases.root) == before
    assert number_now() == 5


@pytest.mark.parametrize("damage", DAMAGE)
def test_a_damaged_file_of_the_good_code_does_not_stop_the_withdrawal(
    pack,
    releases,  # noqa: F811
    damage,
):
    pack.publish(patch=4, date=day(4), code=b"good")
    pack.publish(patch=5, date=day(5), code=b"bad")
    DAMAGE[damage](releases.root / "proby" / "assets" / digest_of(b"good"))
    pack.publish(patch=6, date=day(6), code=b"good")
    assert number_now() == 6


def test_everything_is_on_the_disk_before_it_gets_its_name(pack, releases, monkeypatch):  # noqa: F811
    package = pack(patch=4, date=day(4))
    synced, renamed_in, real_sync, real_replace = set(), set(), os.fsync, os.replace

    def sync(handle):
        synced.add(os.fstat(handle).st_ino)
        renamed_in.discard(os.fstat(handle).st_ino)
        real_sync(handle)

    def replace(source, target):
        assert Path(source).stat().st_ino in synced, target
        renamed_in.add(Path(target).parent.stat().st_ino)
        real_replace(source, target)

    def rename(self, target):
        assert all(path.stat().st_ino in synced for path in self.iterdir())
        renamed_in.add(Path(target).parent.stat().st_ino)
        real_replace(self, target)

    monkeypatch.setattr(tool.os, "fsync", sync)
    monkeypatch.setattr(tool.os, "replace", replace)
    monkeypatch.setattr(Path, "rename", rename)
    tool.publish(package, releases.root, "proby", VERSION)
    assert number_now() == 4
    if os.name != "nt":  # There a directory cannot be synced.
        # The new names too: of files, of the release and of every directory made.
        assert renamed_in == set()
        made = [path for path in releases.root.rglob("*") if path.is_dir()]
        assert {path.parent.stat().st_ino for path in made} <= synced


@pytest.mark.parametrize("what", ["release", "unfinished", "current", "asset", "manifest", "lock"])
def test_nothing_is_written_behind_a_link(pack, releases, tmp_path, what):  # noqa: F811
    package = pack(patch=4, date=day(4))
    name = tool.publish(package, releases.root, "proby", VERSION).name
    folder = releases.root / "proby" / "android" / VERSION
    outside = tmp_path / "outside"
    outside.mkdir()
    (outside / "file").write_bytes(b"stays")
    (outside / "manifest.json").write_bytes(b"stays")
    is_dir = what in ("release", "unfinished")
    link = {
        "release": folder / name,
        "unfinished": folder / f".new-{name}",
        "current": folder / ".new-current",
        "asset": releases.root / "proby" / "assets" / f".new-{digest_of(BUNDLE)}",
        "manifest": folder / name / "manifest.json",
        "lock": releases.root / ".lock",
    }[what]
    if is_dir:
        shutil.rmtree(folder / name)
    elif what == "asset":
        (link.parent / digest_of(BUNDLE)).unlink()
    elif what in ("manifest", "lock"):
        link.unlink()
    try:
        link.symlink_to(outside if is_dir else outside / "file", target_is_directory=is_dir)
    except OSError:
        pytest.skip("this system does not allow links")
    before = {path: (path.read_bytes(), path.stat().st_mode) for path in outside.iterdir()}
    if what in ("release", "unfinished", "lock"):
        with pytest.raises(BrokenRelease, match="leads out"):
            tool.publish(package, releases.root, "proby", VERSION)
    else:
        tool.publish(package, releases.root, "proby", VERSION)
        assert number_now() == 4
    assert {path: (path.read_bytes(), path.stat().st_mode) for path in outside.iterdir()} == before


def test_a_release_behind_a_link_to_another_one_is_refused(pack, releases):  # noqa: F811
    package = pack(patch=5, date=day(5))
    name = tool.publish(package, releases.root, "proby", VERSION).name
    folder = folder_of(releases, 5)
    folder.rename(folder.with_name("other"))
    try:
        folder.symlink_to(folder.with_name("other"), target_is_directory=True)
    except OSError:
        pytest.skip("this system does not allow links")
    with pytest.raises(BrokenRelease, match=f"{name} is a link"):
        tool.publish(package, releases.root, "proby", VERSION)


def test_a_file_that_was_written_badly_does_not_get_its_name(pack, releases, monkeypatch):  # noqa: F811
    def damage(handle):
        if stat.S_ISREG(os.fstat(handle).st_mode):  # Directories are synced too.
            os.ftruncate(handle, 3)

    monkeypatch.setattr(tool.os, "fsync", damage)
    with pytest.raises(BrokenRelease, match="was not written properly"):
        pack.publish(patch=4, date=day(4))
    assert all(path.name.startswith(".new-") for path in everything(releases.root))
    monkeypatch.undo()


def test_one_run_at_a_time(pack, releases):  # noqa: F811
    package = pack(patch=4, date=day(4))
    with tool._only_run(releases.root), pytest.raises(BrokenRelease, match="another run"):
        tool.publish(package, releases.root, "proby", VERSION)
    assert everything(releases.root) == {}
    tool.publish(package, releases.root, "proby", VERSION)
    assert number_now() == 4


@pytest.mark.skipif(os.name == "nt", reason="Windows has no such rights")
def test_the_server_can_read_what_another_user_wrote(pack, releases):  # noqa: F811
    before = os.umask(0o077)
    try:
        pack.publish(patch=4, date=day(4))
    finally:
        os.umask(before)
    for path in (releases.root / "proby").rglob("*"):
        assert path.stat().st_mode & 0o777 == (0o755 if path.is_dir() else 0o644), path


def test_a_package_that_is_not_whole_is_refused(pack, releases):  # noqa: F811
    package = pack()
    (package / "assets" / digest_of(BUNDLE)).unlink()
    with pytest.raises(BrokenRelease, match="an asset is missing"):
        tool.publish(package, releases.root, "proby", VERSION)
    with pytest.raises(BrokenRelease, match="another form"):
        tool.publish(package, releases.root, "../proby", VERSION)
    with pytest.raises(BrokenRelease, match="directory with updates is missing"):
        tool.publish(package, releases.root / "gone", "proby", VERSION)
    assert everything(releases.root) == {}


def test_the_command_needs_no_settings_of_the_server(pack, releases, settings):  # noqa: F811
    script = Path(tool.__file__).parents[2] / "scripts" / "mobile_update_release.py"

    def run(package):
        return subprocess.run(
            [sys.executable, script, package]
            + ["--updates", releases.root, "--certificate", settings.MOBILE_UPDATES_CERTIFICATE]
            + ["--channel", "proby", "--version", VERSION],
            capture_output=True,
            text=True,
            timeout=60,
        )

    # The command looks at the real clock, so the dates are long gone.
    done = run(pack(patch=1, date="2020-01-01T12:00:00.000Z"))
    assert (done.returncode, done.stdout) == (
        0,
        f"Released: proby, {VERSION}, {folder_of(releases, 1).name}\n",
    ), done.stderr
    done = run(pack(patch=2, date="2020-01-01T12:00:00.000Z"))
    assert (done.returncode, done.stdout) == (1, "")
    assert done.stderr.startswith("Refused: the date is not later than that of release r1-")
    assert number_now() == 1
