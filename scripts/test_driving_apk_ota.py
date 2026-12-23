"""Every APK, key and certificate here is made by the test in a temporary directory."""

import contextlib
import datetime
import hashlib
import io
import os
import shutil
import ssl
import struct
import subprocess
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest import mock

import driving_apk_ota as ota

HOST = "https://api.example.com"
URL = f"{HOST}/api/mobile-updates/proby/manifest/"
HEADERS = '{"expo-channel-name":"proby"}'
SIGNING = '{"keyid":"test-key","alg":"rsa-v1_5-sha256"}'
RUNTIME = 0x7F0B0002  # A reference: the build keeps the version in a resource.
NAME, VALUE = 0x01010003, 0x01010024
DAY = datetime.timedelta(days=1)


# --- The smallest files with the layout that aapt2 writes ---


def chunk(kind: int, header: bytes, body: bytes) -> bytes:
    return struct.pack("<HHI", kind, 8 + len(header), 8 + len(header) + len(body)) + header + body


def string_pool(texts: list[str], utf8: bool = False) -> bytes:
    offsets, data = [], b""
    for text in texts:
        offsets.append(len(data))
        if utf8:
            raw = text.encode()
            for size in (len(text), len(raw)):
                data += bytes([size >> 8 | 0x80, size & 0xFF] if size > 0x7F else [size])
            data += raw + b"\0"
        else:
            size = len(text)
            data += struct.pack("<HH", size >> 16 | 0x8000, size & 0xFFFF) if size > 0x7FFF else (
                struct.pack("<H", size)
            )  # fmt: skip
            data += text.encode("utf-16-le") + b"\0\0"
    data += b"\0" * (-len(data) % 4)
    head = struct.pack("<IIIII", len(texts), 0, 0x100 if utf8 else 0, 28 + 4 * len(texts), 0)
    return chunk(0x0001, head, struct.pack(f"<{len(texts)}I", *offsets) + data)


def manifest(entries, parents=("manifest", "application"), utf8=False, twice=False) -> bytes:
    """`entries`: (name, value); int is a reference. `twice`: with a second, empty application."""
    pool = ["name", "value"]  # Their numbers are in the resource map, in this order.

    def text(value: str) -> int:
        if value not in pool:
            pool.append(value)
        return pool.index(value)

    def typed(value) -> tuple[int, int]:
        if isinstance(value, bool):
            return 0x12, 0xFFFFFFFF if value else 0
        if isinstance(value, int):
            return 0x01, value
        if isinstance(value, float):
            return 0x10, int(value)
        return 0x03, text(value)

    def start(tag: str, *attributes) -> bytes:
        body = struct.pack("<IIHHHHHH", 0xFFFFFFFF, text(tag), 20, 20, len(attributes), 0, 0, 0)
        for number, value in attributes:
            body += struct.pack("<IIIHBBI", 0, number, 0xFFFFFFFF, 8, 0, *typed(value))
        return chunk(0x0102, bytes(8), body)

    def end(tag: str) -> bytes:
        return chunk(0x0103, bytes(8), struct.pack("<II", 0xFFFFFFFF, text(tag)))

    nodes = b"".join(start(tag) for tag in parents)
    for name, value in entries:
        nodes += start("meta-data", (0, name), *([] if value is None else [(1, value)]))
        nodes += end("meta-data")
    for tag in reversed(parents):
        nodes += end(tag)
        if twice and tag == "application":
            nodes += start(tag) + end(tag)
    ids = chunk(0x0180, b"", struct.pack("<II", NAME, VALUE))
    return chunk(0x0003, b"", string_pool(pool, utf8) + ids + nodes)


def resources(*values: str, flags: int = 0) -> bytes:
    """string/2 of package 0x7f, type 0x0b, with one value for each configuration."""
    types = b""
    for number in range(len(values)):
        entry = struct.pack("<HHIHBBI", 8, 0, 0, 8, 0, 0x03, number)
        config = struct.pack("<I", 4)
        head = struct.pack("<BBHII", 0x0B, flags, 0, 3, 20 + len(config) + 12) + config
        types += chunk(0x0201, head, struct.pack("<III", 0xFFFFFFFF, 0xFFFFFFFF, 0) + entry)
    package = chunk(0x0200, struct.pack("<I", 0x7F) + bytes(276), string_pool(["x"]) + types)
    return chunk(0x0002, struct.pack("<I", 1), string_pool(list(values)) + package)


def openssl(*args: str) -> None:
    subprocess.run([shutil.which("openssl"), *args], check=True, capture_output=True)


@unittest.skipUnless(shutil.which("openssl"), "openssl not installed")
class DrivingApkOtaTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        folder = tempfile.TemporaryDirectory()
        cls.addClassCleanup(folder.cleanup)
        cls.dir = Path(folder.name)
        usage = "keyUsage=critical,digitalSignature"
        code = "extendedKeyUsage=critical,codeSigning"
        cls.pem = cls.certificate("good", usage, code)
        cls.no_usage = cls.certificate("no-usage", code, key="good")
        cls.other_usage = cls.certificate("other-usage", "keyUsage=keyCertSign", code, key="good")
        cls.no_code = cls.certificate("no-code", usage, key="good")
        # The names of the marks in the subject are not the marks.
        cls.server = cls.certificate(
            "Code Signing", usage, "extendedKeyUsage=serverAuth", key="good"
        )
        cls.elliptic = cls.certificate("elliptic", usage, code, new="ec")
        cls.foreign = cls.certificate("foreign", usage, code)
        # Signed by another key, once under the same name and once under another one.
        cls.same_name = cls.signed_by("foreign", "/CN=foreign")
        cls.issued = cls.signed_by("foreign", "/CN=issued")
        # Its own key, but the name of another issuer.
        cls.certificate("another", key="good")
        cls.other_issuer = cls.signed_by("another", "/CN=issued", key="good")
        cls.sha256 = cls.fingerprint(cls.pem)
        cls.now = datetime.datetime.now(datetime.UTC)

    @classmethod
    def certificate(cls, name, *marks, key=None, new="rsa:2048"):
        args = ["-newkey", new, "-nodes", "-keyout", str(cls.dir / f"{name}.key")]
        if new == "ec":
            args += ["-pkeyopt", "ec_paramgen_curve:prime256v1"]
        if key:
            args = ["-key", str(cls.dir / f"{key}.key")]
        for mark in marks:
            args += ["-addext", mark]
        out = cls.dir / f"{name}.pem"
        openssl("req", "-x509", *args, "-sha256", "-days", "30", "-subj", f"/CN={name}", "-out", str(out))  # fmt: skip
        return out.read_text(encoding="ascii")

    @classmethod
    def signed_by(cls, issuer, subject, key=None):
        request, out, marks = (cls.dir / f"issued.{end}" for end in ("csr", "pem", "ext"))
        marks.write_text("keyUsage=digitalSignature\nextendedKeyUsage=codeSigning\n")
        openssl("req", "-new", "-key", str(cls.dir / "good.key"), "-subj", subject, "-out", str(request))  # fmt: skip
        openssl(
            "x509", "-req", "-in", str(request), "-CA", str(cls.dir / f"{issuer}.pem"),
            "-CAkey", str(cls.dir / f"{key or issuer}.key"), "-set_serial", "7", "-days", "30",
            "-extfile", str(marks), "-out", str(out),
        )  # fmt: skip
        return out.read_text(encoding="ascii")

    @staticmethod
    def fingerprint(pem):
        return hashlib.sha256(ssl.PEM_cert_to_DER_cert(pem)).hexdigest().upper()

    def settings(self, **changed):
        good = {
            "ENABLED": True,
            "EXPO_UPDATE_URL": URL,
            "EXPO_RUNTIME_VERSION": RUNTIME,
            "EXPO_UPDATES_CHECK_ON_LAUNCH": "NEVER",
            "EXPO_UPDATES_LAUNCH_WAIT_MS": 0.0,
            "UPDATES_CONFIGURATION_REQUEST_HEADERS_KEY": HEADERS,
            "CODE_SIGNING_METADATA": SIGNING,
            "CODE_SIGNING_CERTIFICATE": self.pem,
        }
        return {**good, **changed}

    def run_tool(self, mode, entries, env=None, table=None, **layout):
        """(exit code, everything printed) of the tool for an APK with these entries."""
        if isinstance(entries, dict):
            entries = [(ota.PREFIX + name, value) for name, value in entries.items()]
        apk = self.dir / "app.apk"
        with zipfile.ZipFile(apk, "w") as archive:
            archive.writestr("AndroidManifest.xml", manifest(entries, **layout))
            archive.writestr("resources.arsc", table or resources("0.3.20"))
        return self.run_on(mode, apk, env)

    def run_on(self, mode, apk, env=None):
        expected = {
            "OTA_EXPECTED_URL": URL,
            "OTA_EXPECTED_CHANNEL": "proby",
            "OTA_EXPECTED_VERSION": "0.3.20",
            "OTA_EXPECTED_KEY_ID": "test-key",
            "OTA_EXPECTED_CERTIFICATE_SHA256": self.sha256,
            **(env or {}),
        }
        printed = io.StringIO()
        with (
            mock.patch.dict(os.environ, expected),
            contextlib.redirect_stdout(printed),
            contextlib.redirect_stderr(printed),
        ):
            code = ota.main(["ota", mode, str(apk)])
        return code, printed.getvalue()

    def assert_refused(self, result, reason):
        code, printed = result
        self.assertEqual(code, 1, printed)
        self.assertIn(reason, printed)
        self.assertIn("FAIL", printed)
        for value in ("example.com", "https://", "BEGIN", self.pem[40:70], self.sha256[:16]):
            self.assertNotIn(value, printed)

    # --- on ---

    def test_apk_with_every_setting_passes_in_both_text_codings(self):
        for utf8 in (False, True):
            with self.subTest(utf8=utf8):
                code, printed = self.run_tool("on", self.settings(), utf8=utf8)
                self.assertEqual((code, printed), (0, "driving-apk ota on: PASS\n"))

    def test_every_required_setting_must_be_there_once_and_in_the_application(self):
        good = self.settings()
        for name in good.keys() - {"EXPO_UPDATES_LAUNCH_WAIT_MS"}:
            rest = [(ota.PREFIX + key, value) for key, value in good.items() if key != name]
            own = (ota.PREFIX + name, good[name])
            with self.subTest(name=name):
                self.assert_refused(self.run_tool("on", rest), f"{name} is missing")
                self.assert_refused(self.run_tool("on", [*rest, own, own]), f"{name} is set more")
                self.assert_refused(self.run_tool("on", [*rest, (own[0], None)]), name)
        inner = ("manifest", "application", "activity")
        self.assert_refused(self.run_tool("on", good, parents=inner), "ENABLED is missing")

    def test_wrong_values_are_refused(self):
        headers, signing = "UPDATES_CONFIGURATION_REQUEST_HEADERS_KEY", "CODE_SIGNING_METADATA"
        cases = [
            ("ENABLED", False),
            ("ENABLED", "true"),  # The phone reads text as "no value" of a switch.
            ("EXPO_UPDATE_URL", "https://u.expo.dev/00000000-0000-0000-0000-000000000000"),
            ("EXPO_UPDATE_URL", URL.replace("https", "http")),
            ("EXPO_UPDATE_URL", URL.replace("proby", "inny")),
            ("EXPO_UPDATE_URL", URL + "?a=1"),
            ("EXPO_RUNTIME_VERSION", "0.3.19"),
            ("EXPO_RUNTIME_VERSION", "file:fingerprint"),
            ("EXPO_RUNTIME_VERSION", 0x7F0B0009),  # No such resource.
            ("EXPO_UPDATES_CHECK_ON_LAUNCH", "ALWAYS"),
            ("EXPO_UPDATES_CHECK_ON_LAUNCH", "never"),
            (headers, "{}"),
            (headers, "proby"),
            (headers, '["expo-channel-name"]'),
            (headers, HEADERS.replace("proby", "inny")),
            (headers, '{"expo-channel-name":"proby","host":"x"}'),
            (headers, '{"expo-channel-name":"inny","expo-channel-name":"proby"}'),
            (signing, SIGNING.replace("test-key", "root")),
            (signing, SIGNING.replace("sha256", "sha512")),
            (signing, '{"keyid":"test-key"}'),
            (signing, '{"alg":"rsa-v1_5-sha256"}'),
        ]
        for name, value in cases:
            with self.subTest(name=name, value=value):
                self.assert_refused(self.run_tool("on", self.settings(**{name: value})), name)

    def test_switches_that_weaken_the_check_must_be_off(self):
        for name in ota.MUST_BE_OFF:
            with self.subTest(name=name):
                self.assertEqual(self.run_tool("on", self.settings(**{name: False}))[0], 0)
                for value in (True, "false", None):
                    result = self.run_tool("on", self.settings(**{name: value}))
                    self.assert_refused(result, name)

    def test_the_embedded_code_cannot_be_switched_off(self):
        result = self.run_tool("on", self.settings(HAS_EMBEDDED_UPDATE=False))
        self.assert_refused(result, "an update setting this check does not know")

    def test_unknown_setting_is_refused_without_its_name(self):
        result = self.run_tool("on", self.settings(SOMETHING_NEW="x"))
        self.assert_refused(result, "an update setting this check does not know")
        self.assertNotIn("SOMETHING_NEW", result[1])

    def test_runtime_version_must_be_the_same_in_every_configuration(self):
        table = resources("0.3.20", "0.3.20")
        self.assertEqual(self.run_tool("on", self.settings(), table=table)[0], 0)
        others = [resources("0.3.20", f"0.3.{number}") for number in range(10, 18)]
        for table in (*others, resources("0.3.19")):
            result = self.run_tool("on", self.settings(), table=table)
            self.assert_refused(result, "EXPO_RUNTIME_VERSION")
        sparse = resources("0.3.20", flags=1)
        self.assert_refused(self.run_tool("on", self.settings(), table=sparse), "does not know")

    # --- the certificate ---

    def test_wrong_certificates_are_refused_also_when_their_fingerprint_is_expected(self):
        cases = {
            "no_usage": "Digital Signature",
            "other_usage": "Digital Signature",
            "no_code": "Code Signing",
            "server": "Code Signing",
            "elliptic": "RSA",
            "same_name": "signed by its own key",
            "issued": "signed by its own key",
            "other_issuer": "signed by its own key",
        }
        for name, reason in cases.items():
            pem = getattr(self, name)
            env = {"OTA_EXPECTED_CERTIFICATE_SHA256": self.fingerprint(pem)}
            with self.subTest(name=name):
                result = self.run_tool("on", self.settings(CODE_SIGNING_CERTIFICATE=pem), env)
                self.assert_refused(result, reason)
                self.assertEqual(result[1].count("::error::"), 1, result[1])

    def test_another_good_certificate_is_refused(self):
        changed = self.settings(CODE_SIGNING_CERTIFICATE=self.foreign)
        self.assert_refused(self.run_tool("on", changed), "another SHA-256 fingerprint")

    def test_certificate_must_be_one_whole_pem_with_its_line_breaks(self):
        key = (self.dir / "good.key").read_text(encoding="ascii")
        body = self.pem.replace("\n", "\r\n")
        self.assertEqual(self.run_tool("on", self.settings(CODE_SIGNING_CERTIFICATE=body))[0], 0)
        lines = self.pem.splitlines(keepends=True)
        for pem in (
            "",
            self.pem.replace("\n", " "),
            self.pem.replace("\n", "\\n"),
            self.pem + self.foreign,
            self.pem + key,
            key,
            "".join(lines[:3] + lines[-1:]),
        ):
            with self.subTest(length=len(pem)):
                result = self.run_tool("on", self.settings(CODE_SIGNING_CERTIFICATE=pem))
                self.assert_refused(result, "CODE_SIGNING_CERTIFICATE")

    def test_certificate_must_be_valid_now(self):
        def check(now):
            return ota.check_certificate(self.pem, self.sha256, now)

        self.assertEqual(check(self.now), [])
        self.assertEqual(check(self.now - DAY), ["the certificate is not valid yet"])
        self.assertEqual(check(self.now + 29 * DAY), [])
        self.assertEqual(check(self.now + 31 * DAY), ["the certificate has expired"])

    def test_missing_openssl_is_a_refusal(self):
        with mock.patch.object(ota.shutil, "which", return_value=None):
            self.assert_refused(self.run_tool("on", self.settings()), "openssl")

    # --- what is expected ---

    def test_every_expectation_is_required_and_checked(self):
        cases = {
            "OTA_EXPECTED_URL": (
                "", HOST, URL.replace("https", "http"), URL.replace("proby", "inny"),
                URL.replace("api.example.com", "10.0.0.1"), URL.replace("api.", "u:p@api."),
            ),
            "OTA_EXPECTED_CHANNEL": ("", "Proby", "../x", "proby\n"),
            "OTA_EXPECTED_VERSION": ("", "0.3", "v0.3.20", "0.3.20\n"),
            "OTA_EXPECTED_KEY_ID": ("", 'a"b', "a b"),
            "OTA_EXPECTED_CERTIFICATE_SHA256": ("", "00", self.sha256[:-1], self.sha256 + "00"),
        }  # fmt: skip
        for name, values in cases.items():
            for value in values:
                with self.subTest(name=name, value=value):
                    result = self.run_tool("on", self.settings(), {name: value})
                    self.assert_refused(result, "OTA_EXPECTED_")

    def test_fingerprint_may_have_colons_and_lower_case(self):
        pairs = ":".join(self.sha256[at : at + 2] for at in range(0, 64, 2))
        for form in (pairs, self.sha256.lower()):
            env = {"OTA_EXPECTED_CERTIFICATE_SHA256": form}
            self.assertEqual(self.run_tool("on", self.settings(), env)[0], 0)

    # --- off ---

    def test_off_needs_a_clear_no_in_the_apk(self):
        nothing = dict.fromkeys(("OTA_EXPECTED_URL", "OTA_EXPECTED_CHANNEL"), "")
        code, printed = self.run_tool("off", {"ENABLED": False}, nothing)
        self.assertEqual((code, printed), (0, "driving-apk ota off: PASS\n"))
        name = ota.PREFIX + "ENABLED"
        for entries in (
            [],  # The library takes a missing switch as "on".
            [(name, True)],
            [(name, "false")],
            [(name, None)],
            [(name, False), (name, False)],
            [(name, False), (name, True)],
            [("other.ENABLED", False)],
        ):
            with self.subTest(entries=entries):
                self.assert_refused(self.run_tool("off", entries), "ENABLED")

    def test_modes_do_not_pass_for_each_other(self):
        self.assert_refused(self.run_tool("off", self.settings()), "ENABLED")
        self.assert_refused(self.run_tool("on", self.settings(ENABLED=False)), "ENABLED")

    # --- the file ---

    def test_unclear_or_damaged_files_are_refused(self):
        whole = manifest([(ota.PREFIX + "ENABLED", False)])
        apk = self.dir / "damaged.apk"
        for body in (b"", whole[:-8], whole[:60], b"PK" + whole, resources("x"), b"<manifest/>"):
            with self.subTest(size=len(body)):
                with zipfile.ZipFile(apk, "w") as archive:
                    archive.writestr("AndroidManifest.xml", body)
                    archive.writestr("resources.arsc", resources("0.3.20"))
                self.assert_refused(self.run_on("off", apk), "::error::")
        with zipfile.ZipFile(apk, "w") as archive:
            archive.writestr("AndroidManifest.xml", whole)
        self.assert_refused(self.run_on("off", apk), "resources.arsc")
        apk.write_bytes(b"not a zip")
        self.assert_refused(self.run_on("off", apk), "BadZipFile")
        self.assert_refused(self.run_on("off", self.dir / "none.apk"), "FileNotFoundError")

    def test_a_second_application_is_refused(self):
        entries = [(ota.PREFIX + "ENABLED", False)]
        self.assert_refused(self.run_tool("off", entries, twice=True), "exactly one application")
        self.assert_refused(self.run_tool("off", entries, parents=("manifest",)), "exactly one")

    def test_a_name_that_is_not_plain_text_is_refused(self):
        # It could stand for any setting, also for ENABLED.
        entries = [(ota.PREFIX + "ENABLED", False), (RUNTIME, True)]
        self.assert_refused(self.run_tool("off", entries), "not plain text")

    def test_usage(self):
        with contextlib.redirect_stderr(io.StringIO()):
            for args in (["ota"], ["ota", "on"], ["ota", "maybe", "x"], ["ota", "on", "x", "y"]):
                self.assertEqual(ota.main(args), 2)


if __name__ == "__main__":
    unittest.main()
