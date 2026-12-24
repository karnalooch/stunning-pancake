"""Signing a fix of the mobile app (mobile_update_sign.py). Every key is made here and deleted."""

from __future__ import annotations

import base64
import contextlib
import copy
import datetime
import hashlib
import io
import json
import shutil
import socket
import subprocess
import sys
import tempfile
import unittest
import uuid
import warnings
import zipfile
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
import mobile_update_sign as tool
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.x509.oid import ExtendedKeyUsageOID, NameOID
from driving_apk_ota import PREFIX
from test_driving_apk_local import programs_from_path_only
from test_driving_apk_ota import manifest, resources

HOST = "https://api.example.com"
CHANNEL, VERSION, KEY_ID = "proby", "0.3.4", "test"
FIX_SHA, APK_SHA, OTHER_SHA = "a" * 40, "b" * 40, "c" * 40
PASSWORD = "only for this test"
NOW = datetime.datetime.now(datetime.UTC).replace(microsecond=0)
CODE, FONT = b"the code", b"a font"


def ago(**time) -> str:
    return (NOW - datetime.timedelta(**time)).strftime("%Y-%m-%dT%H:%M:%S.000Z")


def new_key() -> rsa.RSAPrivateKey:
    return rsa.generate_private_key(public_exponent=65537, key_size=2048)


def new_certificate(key: rsa.RSAPrivateKey) -> bytes:
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "only for this test")])
    usage = dict.fromkeys(
        ("content_commitment", "key_encipherment", "data_encipherment", "key_agreement",
         "key_cert_sign", "crl_sign", "encipher_only", "decipher_only"), False
    )  # fmt: skip
    return (
        x509.CertificateBuilder()
        .subject_name(name)
        .issuer_name(name)
        .public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(NOW - datetime.timedelta(days=1))
        .not_valid_after(NOW + datetime.timedelta(days=1))
        .add_extension(x509.KeyUsage(digital_signature=True, **usage), critical=True)
        .add_extension(x509.ExtendedKeyUsage([ExtendedKeyUsageOID.CODE_SIGNING]), critical=True)
        .sign(key, hashes.SHA256())
        .public_bytes(serialization.Encoding.PEM)
    )


def pem(key: rsa.RSAPrivateKey, password: str | None) -> bytes:
    protection = (
        serialization.BestAvailableEncryption(password.encode())
        if password
        else serialization.NoEncryption()
    )
    return key.private_bytes(
        serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, protection
    )


def asset(data: bytes, extension: str | None = None) -> dict:
    digest = hashlib.sha256(data)
    entry = {
        "hash": base64.urlsafe_b64encode(digest.digest()).decode().rstrip("="),
        "key": hashlib.md5(data).hexdigest(),  # noqa: S324
        "contentType": "application/octet-stream",
        "url": f"{HOST}/api/mobile-updates/{CHANNEL}/assets/{digest.hexdigest()}/",
    }
    return {**entry, "fileExtension": extension} if extension else entry


def app_config(build: dict) -> dict:
    return {
        "version": VERSION,
        "updates": {"enabled": True, "url": f"{HOST}/api/mobile-updates/{CHANNEL}/manifest/"},
        "extra": {"EXPO_PUBLIC_API_URL": HOST, "build": build},
    }


class SignTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.key, cls.other_key = new_key(), new_key()
        cls.certificate = new_certificate(cls.key)

    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.dir = Path(directory.name)
        (self.dir / "key.pem").write_bytes(pem(self.key, PASSWORD))
        (self.dir / "certificate.pem").write_bytes(self.certificate)
        self.register, self.out = self.dir / "register.jsonl", self.dir / "out"
        self.info = {
            "schema": tool.SCHEMA,
            "sourceSha": FIX_SHA,
            "version": VERSION,
            "number": 1,
            "channel": CHANNEL,
            "metadata": {"keyid": KEY_ID, "alg": tool.ALGORITHM},
            "apks": [{"commit": APK_SHA, "number": 7, "builtAt": ago(hours=3)}],
            "released": [APK_SHA],
        }
        self.manifest = {
            "id": str(uuid.uuid4()),
            "createdAt": ago(hours=1),
            "runtimeVersion": VERSION,
            "launchAsset": asset(CODE),
            "assets": [asset(FONT, ".ttf")],
            "metadata": {},
            "extra": {
                "expoClient": app_config({"sha": FIX_SHA[:7], "patch": 1, "channel": CHANNEL})
            },
        }
        self.files = {hashlib.sha256(data).hexdigest(): data for data in (CODE, FONT)}
        self.apk_config = app_config({"number": 7, "sha": APK_SHA[:7]})
        self.apk_built = NOW - datetime.timedelta(hours=4)
        self.apk_settings = {
            "ENABLED": True,
            "EXPO_UPDATE_URL": self.apk_config["updates"]["url"],
            "EXPO_RUNTIME_VERSION": VERSION,
            "EXPO_UPDATES_CHECK_ON_LAUNCH": "NEVER",
            "UPDATES_CONFIGURATION_REQUEST_HEADERS_KEY": json.dumps({"expo-channel-name": CHANNEL}),
            "CODE_SIGNING_METADATA": json.dumps({"keyid": KEY_ID, "alg": tool.ALGORITHM}),
            "CODE_SIGNING_CERTIFICATE": self.certificate.decode(),
        }
        self.utf8 = False
        self.passwords: list[str] = []

    def package(self) -> Path:
        path = self.dir / "package.zip"
        texts = {
            "info.json": json.dumps(self.info),
            "manifest.json": json.dumps(self.manifest),
            **{f"assets/{digest}": data for digest, data in self.files.items()},
        }
        with zipfile.ZipFile(path, "w") as package:
            for name, text in texts.items():
                package.writestr(zipfile.ZipInfo(name), text)  # No time: always the same bytes.
        return path

    def apk(self) -> Path:
        path = self.dir / "app.apk"
        entries = [(PREFIX + name, value) for name, value in self.apk_settings.items()]
        with zipfile.ZipFile(path, "w") as apk:
            apk.writestr("assets/app.config", json.dumps(self.apk_config))
            built = int(self.apk_built.timestamp() * 1000)
            apk.writestr("assets/app.manifest", json.dumps({"commitTime": built}))
            apk.writestr("AndroidManifest.xml", manifest(entries, utf8=self.utf8))
            apk.writestr("resources.arsc", resources(VERSION))
        return path

    def password(self, prompt: str) -> str:
        self.passwords.append(prompt)
        return PASSWORD

    def sign(self, **changes) -> Path:
        package = self.package()
        asked = {
            "package_path": package,
            "sha256": hashlib.sha256(package.read_bytes()).hexdigest(),
            "apk_path": self.apk(),
            "key_path": self.dir / "key.pem",
            "certificate_path": self.dir / "certificate.pem",
            "register": self.register,
            "out": self.out,
            "new_register": not self.register.exists(),
            "password": self.password,
            **changes,
        }
        self.printed = io.StringIO()
        with contextlib.redirect_stdout(self.printed):
            return tool.sign(**asked)

    def entries(self) -> list[dict]:
        if not self.register.exists():
            return []
        return [json.loads(line) for line in self.register.read_text("utf-8").splitlines()]

    def results(self) -> list[Path]:
        return list(self.out.iterdir()) if self.out.exists() else []

    def assertRefused(self, text: str, **changes) -> None:
        entries, results = self.entries(), self.results()
        with self.assertRaises((tool.Refused, tool.LocalError)) as caught:
            self.sign(**changes)
        self.assertIn(text, str(caught.exception))
        self.assertEqual((self.entries(), self.results()), (entries, results))

    def next_fix(self, number: int, **time) -> None:
        self.info["number"] = number
        self.manifest["extra"]["expoClient"]["extra"]["build"]["patch"] = number
        self.manifest["createdAt"] = ago(**time)

    # --- What it makes ------------------------------------------------------------------------

    def test_signs_without_a_network_what_the_server_releases(self):
        with mock.patch.object(socket, "socket", side_effect=AssertionError("network")):
            result = self.sign()
        self.assertEqual(
            (result / "manifest.json").read_bytes(), json.dumps(self.manifest).encode()
        )
        self.assertEqual(
            {path.name: path.read_bytes() for path in (result / "assets").iterdir()}, self.files
        )
        # The release tool of the server takes the result as it is.
        updates = self.dir / "updates"
        updates.mkdir()
        done = subprocess.run(
            [sys.executable, str(Path(tool.__file__).with_name("mobile_update_release.py")),
             str(result), "--updates", str(updates), "--certificate",
             str(self.dir / "certificate.pem"), "--channel", CHANNEL, "--version", VERSION],
            capture_output=True, text=True, check=False,
        )  # fmt: skip
        self.assertEqual(done.returncode, 0, done.stderr)

    def test_shows_what_it_signs_before_the_password(self):
        shown = []

        def password(prompt: str) -> str:
            shown.append(self.printed.getvalue())
            return PASSWORD

        self.sign(password=password)
        digest = hashlib.sha256((self.dir / "package.zip").read_bytes()).hexdigest()
        for text in (
            FIX_SHA, VERSION, CHANNEL, "number: 1", digest,
            'run "Mobile update"', "branch main and is green", "commits of main and its CI is green",
        ):  # fmt: skip
            self.assertIn(text, shown[0])
        self.assertNotIn(PASSWORD, self.printed.getvalue())

    def test_writes_the_signature_down(self):
        self.sign()
        (entry,) = self.entries()
        digest = hashlib.sha256((self.dir / "package.zip").read_bytes()).hexdigest()
        self.assertEqual(entry["packageSha256"], digest)
        self.assertEqual(entry["sourceSha"], FIX_SHA)
        self.assertEqual((entry["version"], entry["channel"], entry["number"]),
                         (VERSION, CHANNEL, 1))  # fmt: skip

    def test_broken_off_after_the_register_can_be_repeated(self):
        with (
            mock.patch.object(Path, "rename", side_effect=OSError("power cut")),
            self.assertRaises(OSError),
        ):
            self.sign()
        self.assertEqual((len(self.entries()), self.results()), (1, []))
        self.sign()
        self.assertEqual((len(self.entries()), len(self.results())), (1, 1))

    def test_manifest_with_utf8_strings(self):
        self.utf8 = True
        self.sign()

    # --- What it refuses ----------------------------------------------------------------------

    def test_another_digest_is_refused_before_anything_is_read(self):
        with mock.patch.object(tool.zipfile, "ZipFile", side_effect=AssertionError("read")):
            broken = self.dir / "broken.zip"
            broken.write_bytes(b"anything")
            with self.assertRaisesRegex(tool.Refused, "differs"):
                tool.read_package(broken, "0" * 64)
            with self.assertRaisesRegex(tool.Refused, "64 characters"):
                tool.read_package(broken, "abc")

    def test_other_content_of_the_package(self):
        self.files["../x"] = b"x"
        self.assertRefused("something else")

    def test_file_the_fix_does_not_name(self):
        extra = b"extra"
        self.files[hashlib.sha256(extra).hexdigest()] = extra
        self.assertRefused("other files")

    def test_changed_file(self):
        self.files[hashlib.sha256(FONT).hexdigest()] = b"changed"
        self.assertRefused("server would refuse")

    def test_fix_that_does_not_say_what_was_checked(self):
        build = ("extra", "expoClient", "extra", "build")
        cases = {
            "UUID": (("id",), self.manifest["id"].upper()),
            "commit, number": ((*build, "patch"), 2),
            "commit, number or": ((*build, "sha"), OTHER_SHA[:7]),
            "or channel": ((*build, "channel"), "wszyscy"),
            "version of the fix": (("runtimeVersion",), "0.3.5"),
            "every APK": (("createdAt",), ago(hours=3)),
        }
        good = self.manifest
        for text, (path, value) in cases.items():
            with self.subTest(text):
                self.manifest = copy.deepcopy(good)
                place = self.manifest
                for name in path[:-1]:
                    place = place[name]
                place[path[-1]] = value
                self.assertRefused(text)
        self.assertEqual(self.passwords, [])

    def test_released_code_that_is_not_complete(self):
        self.info["released"] = [OTHER_SHA]
        self.assertRefused("complete")
        self.info["apks"] = []
        self.assertRefused("complete")

    def test_apk_that_was_not_compared(self):
        self.apk_config["extra"]["build"]["number"] = 8
        self.assertRefused("not compared")

    def test_fix_older_than_the_apk(self):
        self.apk_built = NOW - datetime.timedelta(hours=1)
        self.assertRefused("not later than the APK")

    def test_apk_with_other_settings(self):
        self.apk_config["extra"]["EXPO_PUBLIC_API_URL"] = "https://other.example.com"
        self.assertRefused("server or setting")

    def test_apk_with_fixes_switched_off(self):
        self.apk_config["updates"]["enabled"] = False
        self.manifest["extra"]["expoClient"]["updates"]["enabled"] = False
        self.assertRefused("does not take fixes")

    def test_file_from_another_host(self):
        font = self.manifest["assets"][0]
        font["url"] = font["url"].replace("api.example.com", "other.example.com")
        self.assertRefused("another host")

    def test_settings_the_phone_reads_from_the_apk(self):
        other = json.dumps({"keyid": "other", "alg": tool.ALGORITHM})
        cases = {
            "ENABLED": False,
            "EXPO_UPDATE_URL": f"https://other.example.com/api/mobile-updates/{CHANNEL}/manifest/",
            "EXPO_RUNTIME_VERSION": "0.3.5",
            "EXPO_UPDATES_CHECK_ON_LAUNCH": "ALWAYS",
            "UPDATES_CONFIGURATION_REQUEST_HEADERS_KEY": '{"expo-channel-name":"wszyscy"}',
            "CODE_SIGNING_METADATA": other,
            "CODE_SIGNING_ALLOW_UNSIGNED_MANIFESTS": True,
        }
        good = self.apk_settings
        for name, value in cases.items():
            with self.subTest(name):
                self.apk_settings = {**good, name: value}
                self.assertRefused(name)
        self.assertEqual(self.passwords, [])

    def test_another_certificate_than_in_the_apk(self):
        self.apk_settings["CODE_SIGNING_CERTIFICATE"] = new_certificate(self.other_key).decode()
        self.assertRefused("another SHA-256 fingerprint")

    def test_right_text_in_another_place_of_the_apk_does_not_count(self):
        right = self.apk_settings["CODE_SIGNING_METADATA"]
        self.apk_settings["CODE_SIGNING_METADATA"] = right.replace(KEY_ID, "other")
        self.apk_settings["OTHER"] = right
        self.assertRefused("CODE_SIGNING_METADATA")

    def test_damaged_apk(self):
        with mock.patch(f"{__name__}.manifest", return_value=b"\3\0\x08\0"):
            self.assertRefused("cannot inspect the APK")

    def test_key_of_another_certificate(self):
        (self.dir / "key.pem").write_bytes(pem(self.other_key, PASSWORD))
        self.assertRefused("does not belong")

    def test_key_without_a_password(self):
        (self.dir / "key.pem").write_bytes(pem(self.key, None))
        self.assertRefused("not protected")

    def test_wrong_password(self):
        self.assertRefused("wrong password", password=lambda prompt: "wrong")

    def test_password_is_never_typed_in_the_open(self):
        def without_terminal(prompt):
            warnings.warn("echo", tool.getpass.GetPassWarning, stacklevel=2)
            return PASSWORD

        with (
            mock.patch.object(tool.getpass, "getpass", without_terminal),
            self.assertRaises(tool.getpass.GetPassWarning),
        ):
            self.sign(password=tool.ask_password)
        self.assertEqual(self.results(), [])

    def test_nothing_of_it_may_lie_in_the_repository(self):
        inside = Path(tool.__file__).with_name("not-there")
        for name in ("key_path", "register", "out"):
            with self.subTest(name):
                self.assertRefused("outside the repository", **{name: inside})

    def test_directory_left_by_a_run_that_was_broken_off(self):
        (self.out / ".new-abc").mkdir(parents=True)
        self.assertRefused(".new-abc is left")
        self.assertEqual(self.passwords, [])

    # --- The register -------------------------------------------------------------------------

    def test_number_and_date_have_to_grow(self):
        self.sign()
        self.next_fix(1, minutes=30)
        self.assertRefused("higher than 1")
        self.next_fix(2, hours=2)
        self.assertRefused("not later than fix 1")
        self.next_fix(2, minutes=30)
        self.sign()
        self.assertEqual([entry["number"] for entry in self.entries()], [1, 2])

    def test_earlier_fix_has_to_be_in_released_code(self):
        self.sign()
        self.next_fix(2, minutes=30)
        self.info["sourceSha"] = OTHER_SHA
        self.manifest["extra"]["expoClient"]["extra"]["build"]["sha"] = OTHER_SHA[:7]
        self.assertRefused(f"does not list the fix {FIX_SHA}")
        self.info["released"].append(FIX_SHA)
        self.sign()

    def test_register_has_to_be_there_and_readable(self):
        self.assertRefused("there is no register", new_register=False)
        self.sign()
        self.assertRefused("there already", new_register=True)
        good = self.register.read_text("utf-8")
        self.next_fix(2, minutes=30)
        for text, message in ((good + "{}\n", "line 2"), (good.rstrip(), "not finished")):
            with self.subTest(message):
                self.register.write_text(text, encoding="utf-8")
                self.assertRefused(message)


class ProgramsTests(unittest.TestCase):
    def test_programs_come_only_from_path(self):
        with tempfile.TemporaryDirectory() as name, contextlib.redirect_stdout(io.StringIO()):
            asked = ["open", "a.cms", "--keys", name, "--out", str(Path(name) / "package.zip")]
            programs_from_path_only(self, tool.main, asked, "mobile_update_sign.decrypt")


@unittest.skipUnless(shutil.which("openssl"), "needs openssl")
class OpenTests(unittest.TestCase):
    def test_opens_what_the_workflow_encrypts(self):
        with tempfile.TemporaryDirectory() as name:
            folder = Path(name)
            key = new_key()
            (folder / "decrypt-key.pem").write_bytes(pem(key, None))
            (folder / "decrypt-cert.pem").write_bytes(new_certificate(key))
            (folder / "package.zip").write_bytes(b"the package")
            subprocess.run(
                ["openssl", "cms", "-encrypt", "-binary", "-aes-256-cbc", "-outform", "DER",
                 "-in", str(folder / "package.zip"), "-out", str(folder / "a.cms"),
                 str(folder / "decrypt-cert.pem")],
                check=True, capture_output=True,
            )  # fmt: skip
            asked = ["open", str(folder / "a.cms"), "--keys", name, "--out", str(folder / "b.zip")]
            printed = io.StringIO()
            with contextlib.redirect_stdout(printed), contextlib.redirect_stderr(printed):
                self.assertEqual(tool.main(asked), 0, printed.getvalue())
                self.assertEqual(tool.main(asked), 1)  # Never over a file that is there.
            self.assertEqual((folder / "b.zip").read_bytes(), b"the package")


if __name__ == "__main__":
    unittest.main()
