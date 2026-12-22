"""Fixes of the mobile app handed out to phones (#560). The key is made anew for each run."""

from __future__ import annotations

import base64
import datetime
import email
import email.policy
import hashlib
import json
import logging
from pathlib import Path

import pytest
from cryptography import x509
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding, rsa
from cryptography.x509.oid import ExtendedKeyUsageOID, NameOID
from django.test import Client

from core.log_redaction import redact_sentry_event, redact_sentry_transaction

pytestmark = pytest.mark.django_db

VERSION = "0.4.0"
BUNDLE = b"the code of the fix"
IMAGE = b"an image"
ASK = {"expo-protocol-version": "1", "expo-platform": "android", "expo-runtime-version": VERSION}


def new_key():
    return rsa.generate_private_key(public_exponent=65537, key_size=2048)


@pytest.fixture(scope="module")
def key():
    return new_key()


def signature_of(body: bytes, key) -> str:
    sig = base64.b64encode(key.sign(body, padding.PKCS1v15(), hashes.SHA256())).decode()
    return f'sig="{sig}", keyid="main", alg="rsa-v1_5-sha256"'


def digest_of(content: bytes) -> str:
    return hashlib.sha256(content).hexdigest()


def key_of(content: bytes) -> str:
    return hashlib.md5(content, usedforsecurity=False).hexdigest()


class Releases:
    """Writes to the disk what the release tool will write."""

    def __init__(self, root, key):
        self.root, self.key = root, key

    def file(self, content: bytes, channel="proby", **more) -> dict:
        folder = self.root / channel / "assets"
        folder.mkdir(parents=True, exist_ok=True)
        (folder / digest_of(content)).write_bytes(content)
        raw = base64.urlsafe_b64encode(hashlib.sha256(content).digest()).decode().rstrip("=")
        url = f"https://updates.test/api/mobile-updates/{channel}/assets/{digest_of(content)}/"
        return {"key": key_of(content), "hash": raw, "url": url, **more}

    def manifest(
        self,
        channel="proby",
        version=VERSION,
        patch=2,
        date="2026-12-20T12:00:00.000Z",
        code=BUNDLE,
    ) -> dict:
        return {
            "id": "00000000-0000-4000-8000-000000000002",
            "createdAt": date,
            "runtimeVersion": version,
            "launchAsset": self.file(code, channel, contentType="application/javascript"),
            "assets": [self.file(IMAGE, channel, contentType="image/png", fileExtension=".png")],
            "metadata": {},
            "extra": {"expoClient": {"extra": {"build": {"patch": patch, "channel": channel}}}},
        }

    def directive(self, channel="proby", version=VERSION, date="2026-12-20T13:00:00.000Z") -> dict:
        return {
            "type": "rollBackToEmbedded",
            "parameters": {"commitTime": date},
            "extra": {"channel": channel, "runtimeVersion": version},
        }

    def publish(
        self, content, kind="manifest", channel="proby", version=VERSION, signature=None, name="r2"
    ) -> bytes:
        # Not the shortest form: the bytes have to come out as they were signed.
        body = json.dumps(content, indent=1, ensure_ascii=False).encode()
        folder = self.root / channel / "android" / version / name
        folder.mkdir(parents=True, exist_ok=True)
        (folder / f"{kind}.json").write_bytes(body)
        signature = signature_of(body, self.key) if signature is None else signature
        if signature:
            (folder / "signature").write_text(signature, encoding="ascii")
        (folder.parent / "current").write_text(name + "\n", encoding="ascii")
        return body


def key_usage(**on) -> x509.KeyUsage:
    names = ("digital_signature", "content_commitment", "key_encipherment", "data_encipherment")
    names += ("key_agreement", "key_cert_sign", "crl_sign", "encipher_only", "decipher_only")
    return x509.KeyUsage(**{name: on.get(name, False) for name in names})


SIGNS = key_usage(digital_signature=True)
CODE = x509.ExtendedKeyUsage([ExtendedKeyUsageOID.CODE_SIGNING])
# Fixed dates, not days from now: the tests of the release tool stop the clock on a day of their own,
# and a certificate made "yesterday" would begin after that day.
ALWAYS = (
    datetime.datetime(2000, 1, 1, tzinfo=datetime.UTC),
    datetime.datetime(9999, 1, 1, tzinfo=datetime.UTC),
)


def write_certificate(path, key, dates=ALWAYS, marks=(SIGNS, CODE)) -> None:
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "test")])
    builder = (
        x509.CertificateBuilder()
        .subject_name(name)
        .issuer_name(name)
        .public_key(key.public_key())
        .serial_number(1)
        .not_valid_before(dates[0])
        .not_valid_after(dates[1])
    )
    for mark in marks:
        builder = builder.add_extension(mark, critical=True)
    certificate = builder.sign(key, hashes.SHA256())
    path.write_bytes(certificate.public_bytes(serialization.Encoding.PEM))


@pytest.fixture
def releases(tmp_path, settings, key):
    write_certificate(tmp_path / "cert.pem", key)
    root = tmp_path / "updates"
    root.mkdir()
    settings.MOBILE_UPDATES_ENABLED = True
    settings.MOBILE_UPDATES_DIR = str(root)
    settings.MOBILE_UPDATES_CERTIFICATE = str(tmp_path / "cert.pem")
    settings.MOBILE_UPDATES_CHANNELS = ["proby", "wszyscy"]
    return Releases(root, key)


def ask(channel="proby", **headers):
    return Client().get(
        f"/api/mobile-updates/{channel}/manifest/", headers={**ASK, **headers}, secure=True
    )


def fetch(path: str):
    return Client().get(path, secure=True)


def part_of(response) -> tuple[str, bytes, str]:
    """(name, bytes, signature) of the only part, taken apart the way the phone does it."""
    boundary = response["Content-Type"].split("boundary=")[1].encode()
    start, part, end = response.content.split(b"--" + boundary)
    assert (start, end) == (b"", b"--\r\n")
    head, body = part.removeprefix(b"\r\n").split(b"\r\n\r\n", 1)
    headers = email.message_from_bytes(head, policy=email.policy.HTTP)
    name = headers["content-disposition"].params["name"]
    return name, body.removesuffix(b"\r\n"), headers["expo-signature"]


def assert_refused(response, caplog, reason: str) -> None:
    """Neither a fix nor "there is none", and the phone does not hear why."""
    assert (response.status_code, response.content) == (503, b"Update unavailable")
    assert reason in caplog.text


def test_a_signed_fix_comes_out_byte_for_byte(releases, key):
    body = releases.publish(releases.manifest())
    response = ask()
    assert response.status_code == 200
    assert response["Content-Type"].startswith("multipart/mixed; boundary=")
    assert response["expo-protocol-version"] == "1"
    assert response["expo-sfv-version"] == "0"
    assert response["Cache-Control"] == "private, max-age=0"
    # With such a header the phone would hide other fixes.
    assert "expo-manifest-filters" not in response
    name, received, header = part_of(response)
    assert (name, received) == ("manifest", body)
    sig = base64.b64decode(header.split('sig="')[1].split('"')[0])
    key.public_key().verify(sig, received, padding.PKCS1v15(), hashes.SHA256())
    with pytest.raises(InvalidSignature):
        new_key().public_key().verify(sig, received, padding.PKCS1v15(), hashes.SHA256())

    manifest = json.loads(received)
    for asset, content in ((manifest["launchAsset"], BUNDLE), (manifest["assets"][0], IMAGE)):
        file = fetch(asset["url"].removeprefix("https://updates.test"))
        assert file.status_code == 200
        assert b"".join(file.streaming_content) == content
        assert "immutable" in file["Cache-Control"]


def test_a_signed_way_back_to_the_code_in_the_apk(releases):
    body = releases.publish(releases.directive(), kind="directive")
    name, received, header = part_of(ask())
    assert (name, received) == ("directive", body)
    assert header.startswith('sig="')


@pytest.mark.parametrize("kind", ["manifest", "directive"])
def test_without_a_proper_signature_nothing_goes_out(releases, caplog, kind):
    content = getattr(releases, kind)()
    body = json.dumps(content, indent=1).encode()
    for signature, reason in (
        ("", "no signature"),
        ("none", "no signature"),
        (signature_of(body, releases.key) + "\r\nx: y", "no signature"),
        (signature_of(body, new_key()), "does not match"),
        (signature_of(body + b" ", releases.key), "does not match"),
        ('sig="AAAAA", keyid="main", alg="rsa-v1_5-sha256"', "does not match"),
    ):
        caplog.clear()
        releases.publish(content, kind=kind, signature=signature)
        assert_refused(ask(), caplog, reason)


@pytest.mark.parametrize("certificate", ["", "missing.pem", "broken"])
def test_without_the_public_certificate_nothing_goes_out(
    releases, caplog, settings, tmp_path, certificate
):
    (tmp_path / "broken").write_text("x")
    settings.MOBILE_UPDATES_CERTIFICATE = str(tmp_path / certificate) if certificate else ""
    releases.publish(releases.manifest())
    assert_refused(ask(), caplog, "certificate")


@pytest.mark.parametrize("kind", ["manifest", "directive"])
@pytest.mark.parametrize(
    ("first_day", "last_day", "reason"), [(-10, -1, "has expired"), (1, 10, "is not valid yet")]
)
def test_outside_the_dates_of_the_certificate_nothing_goes_out(
    releases, caplog, tmp_path, key, kind, first_day, last_day, reason
):
    releases.publish(getattr(releases, kind)(), kind=kind)
    assert ask().status_code == 200
    now = datetime.datetime.now(datetime.UTC)
    dates = [now + datetime.timedelta(days=days) for days in (first_day, last_day)]
    write_certificate(tmp_path / "cert.pem", key, dates)
    assert_refused(ask(), caplog, reason)


@pytest.mark.parametrize("kind", ["manifest", "directive"])
@pytest.mark.parametrize(
    "marks",
    [
        (),
        (SIGNS,),
        (CODE,),
        (key_usage(key_cert_sign=True), CODE),
        (SIGNS, x509.ExtendedKeyUsage([ExtendedKeyUsageOID.SERVER_AUTH])),
    ],
)
def test_with_a_certificate_not_made_for_signing_code_nothing_goes_out(
    releases, caplog, tmp_path, key, kind, marks
):
    releases.publish(getattr(releases, kind)(), kind=kind)
    write_certificate(tmp_path / "cert.pem", key, marks=marks)
    assert_refused(ask(), caplog, "the public certificate")


@pytest.mark.parametrize(
    "date",
    [
        "2026-12-20T13:00:00Z",
        "2026-12-20T13:00:00.000+00:00",
        "2026-12-20T13:00:00.000+01:00",
        "2026-12-20 13:00:00.000Z",
        "2026-12-20T13:00:00.000000Z",
        "2026-12-20T13:00:00.000Z\n",
        "2026-13-20T13:00:00.000Z",
        "2026-12-20T25:00:00.000Z",
        1797771600000,
        "",
        None,
    ],
)
def test_a_date_the_phone_reads_in_another_way_is_refused(releases, date):
    releases.publish({**releases.manifest(), "createdAt": date})
    assert ask().status_code == 503
    folder = releases.root / "proby" / "android" / VERSION / "r2"
    (folder / "manifest.json").unlink()
    releases.publish({**releases.directive(), "parameters": {"commitTime": date}}, kind="directive")
    assert ask().status_code == 503


@pytest.mark.parametrize("which", ["launchAsset", "asset"])
@pytest.mark.parametrize(
    "wrong",
    [None, "", "bundle", key_of(b"another"), digest_of(BUNDLE)[:32], key_of(BUNDLE).upper()],
)
def test_a_file_under_a_key_not_of_its_content_is_refused(releases, caplog, which, wrong):
    manifest = releases.manifest()
    asset = manifest["launchAsset"] if which == "launchAsset" else manifest["assets"][0]
    asset.update(key=wrong)
    releases.publish(manifest)
    assert_refused(ask(), caplog, "without the key")
    caplog.clear()
    del asset["key"]
    releases.publish(manifest)
    assert_refused(ask(), caplog, "without the key")


@pytest.mark.parametrize("extension", [None, "", ".", "../png", "a/b", 1])
def test_a_file_without_an_extension_is_refused(releases, caplog, extension):
    manifest = releases.manifest()
    manifest["assets"][0]["fileExtension"] = extension
    releases.publish(manifest)
    assert_refused(ask(), caplog, "without a file extension")
    caplog.clear()
    del manifest["assets"][0]["fileExtension"]
    releases.publish(manifest)
    assert_refused(ask(), caplog, "without a file extension")


def test_no_fix(releases):
    for other_version in (None, "0.4.1"):
        if other_version:
            releases.publish(releases.manifest(version=other_version), version=other_version)
        response = ask()
        assert (response.status_code, response.content) == (204, b"")
        assert response["expo-protocol-version"] == "1"


def test_each_channel_has_its_own_address(releases):
    releases.publish(releases.manifest())
    assert ask("wszyscy").status_code == 204
    digest = digest_of(BUNDLE)
    assert fetch(f"/api/mobile-updates/proby/assets/{digest}/").status_code == 200
    assert fetch(f"/api/mobile-updates/wszyscy/assets/{digest}/").status_code == 404
    assert ask("inny").status_code == 404


@pytest.mark.parametrize("kind", ["manifest", "directive"])
def test_a_package_signed_for_another_channel_or_version_is_refused(releases, caplog, kind):
    make = getattr(releases, kind)
    releases.publish(make(channel="proby"), kind=kind, channel="wszyscy")
    assert_refused(ask("wszyscy"), caplog, "another channel")
    caplog.clear()
    releases.publish(make(version="0.3.9"), kind=kind)
    assert_refused(ask(), caplog, "another")


@pytest.mark.parametrize(
    "headers",
    [
        {"expo-runtime-version": ""},
        {"expo-runtime-version": "../../wszyscy/android/0.4.0"},
        {"expo-runtime-version": "0.4"},
        {"expo-platform": "ios"},
        {"expo-platform": ""},
        {"expo-protocol-version": "0"},
    ],
)
def test_a_question_the_server_does_not_know(releases, headers):
    releases.publish(releases.manifest())
    assert ask(**headers).status_code == 400


def test_a_damaged_or_missing_file_stops_the_whole_fix(releases, caplog):
    releases.publish(releases.manifest())
    assert ask().status_code == 200
    file = releases.root / "proby" / "assets" / digest_of(IMAGE)
    file.write_bytes(IMAGE + b"!")
    assert_refused(ask(), caplog, "does not match its hash")
    caplog.clear()
    path = f"/api/mobile-updates/proby/assets/{digest_of(IMAGE)}/"
    assert_refused(fetch(path), caplog, "does not match its hash")
    file.unlink()
    assert fetch(path).status_code == 404
    assert_refused(ask(), caplog, "an asset is missing")
    file.write_bytes(IMAGE)
    assert ask().status_code == 200


def _image(**change):
    return lambda m: m["assets"][0].update(change)


@pytest.mark.parametrize(
    "change",
    [
        _image(hash=None),
        _image(hash=""),
        _image(hash="A" * 43),
        lambda m: m["assets"][0].update(
            hash=m["assets"][0]["hash"][:20] + " " + m["assets"][0]["hash"][20:]
        ),
        lambda m: m["assets"][0].pop("hash"),
        lambda m: m["assets"][0].update(url=m["launchAsset"]["url"]),
        lambda m: m["assets"][0].update(url=m["assets"][0]["url"].replace("https:", "http:")),
        lambda m: m["assets"][0].update(url=m["assets"][0]["url"].replace("proby", "wszyscy")),
        lambda m: m.pop("launchAsset"),
        lambda m: m.update(metadata={"branchName": "x"}),
        lambda m: m["extra"]["expoClient"]["extra"]["build"].update(patch="2"),
        lambda m: m["extra"]["expoClient"]["extra"]["build"].update(patch=0),
        lambda m: m.update(extra=None),
        lambda m: m.update(assets={"a": 1}),
    ],
)
def test_a_signed_manifest_the_phone_could_not_use_is_refused(releases, change):
    manifest = releases.manifest()
    change(manifest)
    releases.publish(manifest)
    assert ask().status_code == 503


def day(number: int) -> str:
    return f"2026-12-{number:02}T12:00:00.000Z"


def test_only_a_higher_and_later_fix_replaces_the_last_one(releases, caplog):
    releases.publish(releases.manifest(patch=4, date=day(4), code=b"four"), name="r4")
    assert ask().status_code == 200
    for patch, date, reason in (
        (3, day(5), "number is not higher"),
        (4, day(5), "number is not higher"),
        (5, day(3), "date is not later"),
        (5, day(4), "date is not later"),
    ):
        caplog.clear()
        releases.publish(releases.manifest(patch=patch, date=date, code=b"another"), name="x")
        assert_refused(ask(), caplog, reason)
        # Its files do not go out either.
        path = f"/api/mobile-updates/proby/assets/{digest_of(b'another')}/"
        assert_refused(fetch(path), caplog, reason)
    # Higher and later: this one goes out, and the files of the one before do not.
    body = releases.publish(releases.manifest(patch=5, date=day(5), code=b"another"), name="x")
    assert part_of(ask())[1] == body
    assert fetch(path).status_code == 200
    assert fetch(f"/api/mobile-updates/proby/assets/{digest_of(b'four')}/").status_code == 404


def test_the_pointer_moved_back_hands_out_nothing(releases, caplog):
    releases.publish(releases.manifest(patch=4, date=day(4)), name="r4")
    releases.publish(releases.manifest(patch=5, date=day(5)), name="r5")
    assert ask().status_code == 200
    (releases.root / "proby" / "android" / VERSION / "current").write_text("r4")
    assert_refused(ask(), caplog, "not later than that of release r5")


def test_a_way_back_goes_by_its_date_alone(releases, caplog):
    releases.publish(releases.manifest(patch=4, date=day(4)), name="r4")
    for date in (day(3), day(4)):
        caplog.clear()
        releases.publish(releases.directive(date=date), kind="directive", name="back")
        assert_refused(ask(), caplog, "date is not later")
    releases.publish(releases.directive(date=day(5)), kind="directive", name="back")
    assert part_of(ask())[0] == "directive"
    # After it the numbers go on.
    releases.publish(releases.manifest(patch=5, date=day(4)), name="r5")
    assert_refused(ask(), caplog, "date is not later")
    releases.publish(releases.manifest(patch=5, date=day(6)), name="r5")
    assert part_of(ask())[0] == "manifest"
    releases.publish(releases.manifest(patch=3, date=day(7)), name="r6")
    assert_refused(ask(), caplog, "number is not higher")


def test_versions_and_channels_are_counted_apart(releases):
    releases.publish(releases.manifest(patch=9, date=day(9)))
    releases.publish(releases.manifest(patch=1, date=day(1), version="0.4.1"), version="0.4.1")
    releases.publish(releases.manifest("wszyscy", patch=1, date=day(1)), channel="wszyscy")
    assert ask().status_code == 200
    assert ask(**{"expo-runtime-version": "0.4.1"}).status_code == 200
    assert ask("wszyscy").status_code == 200


def test_files_of_one_version_do_not_depend_on_another(releases, caplog):
    releases.publish(releases.manifest(version="0.3.9"), version="0.3.9", signature="none")
    releases.publish(releases.manifest(code=b"good"))
    start = "/api/mobile-updates/proby/assets/"
    assert fetch(f"{start}{digest_of(b'good')}/").status_code == 200
    assert_refused(fetch(f"{start}{digest_of(BUNDLE)}/"), caplog, "no signature")


def test_a_release_that_cannot_be_compared_stops_the_others(releases, caplog):
    releases.publish(releases.manifest(), name="r2")
    folder = releases.root / "proby" / "android" / VERSION
    # Not finished by the release tool: passed over.
    (folder / ".new-r3").mkdir()
    assert ask().status_code == 200
    (folder / "r3").mkdir()
    assert_refused(ask(), caplog, "release r3 cannot be compared")


def test_a_directive_other_than_the_way_back_is_refused(releases, caplog):
    releases.publish({**releases.directive(), "type": "noUpdateAvailable"}, kind="directive")
    assert_refused(ask(), caplog, "unknown directive")


@pytest.mark.parametrize("body", [b"{", b"[]", b"null", b"\xff", b"{}"])
def test_signed_bytes_of_another_shape_are_refused(releases, body):
    releases.publish(releases.manifest())
    folder = releases.root / "proby" / "android" / VERSION / "r2"
    (folder / "manifest.json").write_bytes(body)
    (folder / "signature").write_text(signature_of(body, releases.key))
    assert ask().status_code == 503


def test_a_release_with_both_kinds_or_none_is_refused(releases, caplog):
    releases.publish(releases.manifest())
    folder = releases.root / "proby" / "android" / VERSION
    (folder / "r2" / "directive.json").write_text("{}")
    assert_refused(ask(), caplog, "either a manifest or a directive")
    caplog.clear()
    (folder / "current").write_text("r3")
    assert_refused(ask(), caplog, "either a manifest or a directive")


def test_the_directory_is_missing(releases, caplog, settings):
    settings.MOBILE_UPDATES_DIR += "-gone"
    assert_refused(ask(), caplog, "directory with updates is missing")


@pytest.mark.parametrize("call", ["is_dir", "is_file", "exists", "iterdir", "open", "stat"])
def test_without_the_right_to_read_there_is_no_answer_but_503(releases, caplog, monkeypatch, call):
    releases.publish(releases.manifest())
    path = f"/api/mobile-updates/proby/assets/{digest_of(BUNDLE)}/"
    real = getattr(Path, call)

    def refuse(self, *args, **kwargs):
        if self.is_relative_to(releases.root):
            raise PermissionError(13, "Permission denied", str(self))
        return real(self, *args, **kwargs)

    monkeypatch.setattr(Path, call, refuse)
    assert_refused(ask(), caplog, "")
    assert_refused(fetch(path), caplog, "")
    assert caplog.text.count("is not handed out") == 2


def test_nothing_outside_the_directory_can_be_read(releases, caplog, tmp_path):
    secret = b"not for phones"
    (tmp_path / digest_of(secret)).write_bytes(secret)
    releases.publish(releases.manifest())
    start = "/api/mobile-updates/"
    for path in (
        f"{start}proby/assets/../../../{digest_of(secret)}/",
        f"{start}proby/assets/..%2f..%2f..%2f{digest_of(secret)}/",
        f"{start}proby/assets/%2e%2e%2f%2e%2e%2fcert.pem/",
        f"{start}proby/assets/..%5c..%5ccert.pem/",
        f"{start}proby/assets/{digest_of(IMAGE).upper()}/",
        f"{start}../manifest/",
        f"{start}%2e%2e/manifest/",
        f"{start}proby%2f..%2fproby/manifest/",
        f"{start}proby%00/manifest/",
    ):
        assert Client().get(path, headers=ASK, secure=True).status_code == 404, path

    pointer = releases.root / "proby" / "android" / VERSION / "current"
    for name in ("../r2", "..", ".", "", "/etc", "r2/../r2", "C:\\r2", "r2\x00"):
        caplog.clear()
        pointer.write_text(name)
        assert_refused(ask(), caplog, "name of the release")


def test_a_link_out_of_the_directory_is_not_followed(releases, caplog, tmp_path):
    secret = b"not for phones"
    (tmp_path / "secret").write_bytes(secret)
    releases.publish(releases.manifest())
    link = releases.root / "proby" / "assets" / digest_of(secret)
    try:
        link.symlink_to(tmp_path / "secret")
    except OSError:
        pytest.skip("this system does not allow links")
    path = f"/api/mobile-updates/proby/assets/{digest_of(secret)}/"
    assert_refused(fetch(path), caplog, "leads out")


def test_switched_off_there_is_no_such_address(releases, settings):
    releases.publish(releases.manifest())
    path = f"/api/mobile-updates/proby/assets/{digest_of(BUNDLE)}/"
    for name, value in (("MOBILE_UPDATES_ENABLED", False), ("MOBILE_UPDATES_DIR", "")):
        before = getattr(settings, name)
        setattr(settings, name, value)
        assert ask().status_code == 404
        assert fetch(path).status_code == 404
        setattr(settings, name, before)
    assert ask().status_code == 200


def test_off_by_default():
    from core import settings as defaults

    assert defaults.MOBILE_UPDATES_ENABLED is False
    assert defaults.MOBILE_UPDATES_DIR == ""


@pytest.mark.parametrize("method", ["post", "put", "patch", "delete"])
def test_nothing_can_be_sent_to_it(releases, method):
    releases.publish(releases.manifest())
    for path in ("manifest/", f"assets/{digest_of(BUNDLE)}/"):
        response = getattr(Client(), method)(f"/api/mobile-updates/proby/{path}", secure=True)
        assert response.status_code == 405


def test_the_installation_and_the_crash_of_the_phone_are_not_kept(releases, caplog):
    sent = {
        "EAS-Client-ID": "installation-canary",
        "Expo-Fatal-Error": "crash-canary",
        "Expo-Recent-Failed-Update-IDs": '"failed-canary"',
        "Expo-Extra-Params": 'a="extra-canary"',
    }
    caplog.set_level(logging.DEBUG)
    releases.publish(releases.manifest(), signature="none")
    files = sorted(releases.root.rglob("*"))
    response = ask(**sent)
    assert response.status_code == 503
    assert "canary" not in caplog.text + str(response.headers) + response.content.decode()
    assert sorted(releases.root.rglob("*")) == files

    event = {"request": {"headers": {**sent, "Expo-Platform": "android"}}, "spans": [1]}
    for hook in (redact_sentry_event, redact_sentry_transaction):
        scrubbed = hook(json.loads(json.dumps(event)))
        assert "canary" not in json.dumps(scrubbed)
        assert scrubbed["request"]["headers"]["Expo-Platform"] == "android"
        assert scrubbed["spans"] == [1]
