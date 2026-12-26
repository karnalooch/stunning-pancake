"""Temporary data only. No account, media, GitHub or service access."""

import io
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).parent))
import release_actions as actions
import release_offline as offline
import test_mobile_update_sign as fixture
from release_actions import Build, Stop, digest
from test_driving_apk_ota import manifest, resources

SHA = "a" * 40
RUN = "1234"


def artifact(build, cms=b"encrypted", plain=b"plain", transport="b" * 64, extra=None):
    apk = build.kind == "APK"
    meta = {
        "sourceSha": build.sha,
        "workflowRunId": RUN,
        "file": build.filename,
        "encryptedFileSha256": digest(cms),
        "transportCertSha256": transport,
        "plainApkSha256" if apk else "plainPackageSha256": digest(plain),
        "versionCode" if apk else "number": build.number,
        "versionName": build.version,
    }
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as archive:
        archive.writestr("manifest.json", json.dumps(meta))
        archive.writestr(build.filename, cms)
        archive.writestr("SHA256SUMS", f"{digest(cms)}  {build.filename}\n")
        if extra:
            archive.writestr(extra, "x")
    return buf.getvalue()


class ActionsTests(unittest.TestCase):
    def test_only_exact_successful_run(self):
        for kind, (workflow, name, prefix, _) in actions.WORKFLOWS.items():
            build = Build(kind, SHA, "1.2.3", 9)
            raw = artifact(build)
            run = dict(
                repository={"full_name": actions.REPO},
                head_repository={"full_name": actions.REPO},
                event="workflow_dispatch",
                head_branch="main",
                head_sha=SHA,
                id=int(RUN),
                workflow_id=workflow,
                path=f".github/workflows/{name}.yml",
                run_number=9,
                status="completed",
                conclusion="success",
            )
            item = dict(
                name=f"{prefix}-ENCRYPTED-{SHA}",
                expired=False,
                workflow_run=run,
                size_in_bytes=len(raw),
                id=2,
                digest="sha256:" + digest(raw),
            )
            items = dict(total_count=1, artifacts=[item])
            with patch.object(actions, "api", side_effect=[run, items, raw]):
                self.assertEqual(actions.download(build, RUN), raw)
            with patch.object(actions, "api") as api:
                actions.dispatch(build)
                self.assertEqual(api.call_args.args[1]["inputs"]["expected_sha"], SHA)
            for field in (
                "repository",
                "head_repository",
                "workflow_id",
                "path",
                "head_sha",
                "event",
                "head_branch",
                "conclusion",
                "status",
            ):
                with patch.object(
                    actions, "api", return_value={**run, field: {"full_name": "other"}}
                ):
                    with self.assertRaises(Stop):
                        actions.download(build, RUN)
            with patch.object(actions, "api", side_effect=[run, items, raw + b"x"]):
                with self.assertRaises(Stop):
                    actions.download(build, RUN)
            with self.assertRaises(Stop):
                actions.unpack(artifact(build, extra="../bad"), build, RUN)
            with self.assertRaises(Stop):
                actions.unpack(raw, Build(kind, SHA, "1.2.4", 9), RUN)

    def test_no_publication_without_all_conditions(self):
        channel = Mock()
        for args in [
            (None, True, True, True),
            (channel, False, True, True),
            (channel, True, False, True),
            (channel, True, True, False),
        ]:
            with self.assertRaises(Stop):
                actions.publish("export", *args)
        channel.assert_not_called()
        actions.publish("export", channel, True, True, True)
        channel.assert_called_once_with("export")


class OfflineTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.work = Path(tmp.name)
        self.secret = os.urandom(18).hex()
        for role in ("ota", "signing", "decrypt"):
            key = fixture.new_key()
            (self.work / f"{role}-key.pem").write_bytes(
                fixture.pem(key, None if role == "decrypt" else self.secret)
            )
            cert = self.work / f"{role}-cert.pem"
            cert.write_bytes(fixture.new_certificate(key))
            fp = offline.fingerprint(offline.certificate(cert))
            if role != "decrypt":
                (self.work / ("OTA.sha256" if role == "ota" else "APK.sha256")).write_text(fp)

    def test_trial(self):
        cert = self.work / "ota-cert.pem"
        with patch.multiple(fixture, CHANNEL="proba", VERSION="0.0.1", KEY_ID="proba-ota"):
            data = fixture.SignTests()
            self.addCleanup(data.doCleanups)
            data.key, data.certificate = fixture.new_key(), cert.read_bytes()
            data.setUp()
            shutil.copyfile(data.apk(), self.work / "app.apk")
            shutil.copyfile(data.package(), self.work / "paczka.zip")
            data.manifest["id"] = str(fixture.uuid.uuid4())
            shutil.copyfile(data.package(), self.work / "paczka2.zip")
        sums = {name: digest((self.work / name).read_bytes()) for name in offline.TRIAL}
        steps = []
        args = (
            self.work,
            self.work / "ota-key.pem",
            cert,
            sums,
            lambda _: "wrong",
            lambda _: self.secret,
            steps.append,
        )
        offline.trial(*args)
        self.assertEqual([s.split()[0] for s in steps], [f"F{i}" for i in range(4, 12)])
        self.assertNotIn(self.secret, str(steps))
        with self.assertRaises(Stop):
            offline.trial(*args)

    def envelope(self, build, plain):
        cert = self.work / "decrypt-cert.pem"
        cms = subprocess.run(
            ["openssl", "cms", "-encrypt", "-binary", "-aes-256-cbc", "-outform", "DER", str(cert)],
            input=plain,
            capture_output=True,
            check=True,
        ).stdout
        fp = offline.fingerprint(offline.certificate(cert))
        self.assertEqual(offline.decrypt(cms, self.work, fp), plain)
        with self.assertRaises(Stop):
            offline.decrypt(cms, self.work, "0" * 64)
        return artifact(build, cms, plain, fp)

    def test_cms(self):
        self.envelope(Build("OTA", SHA, "0.0.1", 1), b"binary\r\n\x00")

    @unittest.skipUnless(
        os.name == "nt" and "TEST_ANDROID_TOOLS" in os.environ, "Windows build-tools 36 fixture"
    )
    def test_apksigner(self):
        with patch.object(offline, "SDK", Path(os.environ["TEST_ANDROID_TOOLS"])):
            self.android_roundtrip()

    @unittest.skipUnless(
        os.name == "nt" and "TEST_ANDROID_TOOLS" in os.environ, "Windows build-tools 36 fixture"
    )
    def test_signed_base_required_for_ota(self):
        data = fixture.SignTests()
        self.addCleanup(data.doCleanups)
        data.key = fixture.new_key()
        data.certificate = (self.work / "ota-cert.pem").read_bytes()
        data.setUp()
        build = Build("OTA", SHA, fixture.VERSION, 1)
        plain = data.package().read_bytes()
        raw = self.envelope(build, plain)
        base = self.work / "app.apk"
        shutil.copyfile(data.apk(), base)
        args = (
            raw,
            build,
            RUN,
            digest(plain),
            self.work,
            self.work,
            lambda _: self.secret,
            self.work / "out",
        )
        with patch.object(offline, "SDK", Path(os.environ["TEST_ANDROID_TOOLS"])):
            with self.assertRaises(Stop):
                offline.release(*args)
            signed = offline.sign_apk(
                data.apk(),
                self.work / "signing-key.pem",
                offline.certificate(self.work / "signing-cert.pem"),
                lambda _: self.secret,
            )
            shutil.copyfile(signed, base)
            with self.assertRaises(offline.ota.Refused):
                offline.release(*args)
            register = self.work / "ota-rejestr.jsonl"
            register.write_text(
                json.dumps(
                    {
                        "createdAt": fixture.ago(days=1),
                        "number": 1,
                        "version": "0.0.1",
                        "channel": "older",
                        "sourceSha": SHA,
                        "packageSha256": "0" * 64,
                    }
                )
                + "\n"
            )
            result = offline.release(*args)
            self.assertTrue((result / "signature").is_file())
            with self.assertRaises(offline.ota.Refused):
                offline.release(*args)
            self.assertEqual(len(register.read_text().splitlines()), 2)

    def android_roundtrip(self):
        build = Build("APK", SHA, "0.0.1", 42)
        src = self.work / "test.apk"
        config = {
            "version": build.version,
            "android": {"versionCode": 42},
            "extra": {"build": {"number": 42, "sha": SHA[:7]}},
        }
        with zipfile.ZipFile(src, "w") as z:
            z.writestr("AndroidManifest.xml", manifest([]))
            z.writestr("resources.arsc", resources("0.0.1"))
            z.writestr("assets/app.config", json.dumps(config))
        cert = offline.certificate(self.work / "ota-cert.pem")
        key = self.work / "ota-key.pem"
        with tempfile.TemporaryDirectory() as name:
            invalid = Path(name) / src.name
            shutil.copyfile(src, invalid)
            with self.assertRaises(offline.ota.Refused):
                offline.sign_apk(invalid, key, cert, lambda _: "wrong")
        plain = offline.sign_apk(src, key, cert, lambda _: self.secret).read_bytes()
        raw = self.envelope(build, plain)
        args = (self.work, self.work, lambda _: self.secret, self.work / "out")
        with self.assertRaises(Stop):
            offline.release(raw, build, RUN, digest(plain), *args)
        with patch.object(
            offline.verify, "EXPECTED_SIGNER_SHA256", offline.fingerprint(cert).upper()
        ):
            with self.assertRaises(Stop):
                offline.release(raw, build, RUN, "0" * 64, *args)
            final = offline.release(raw, build, RUN, digest(plain), *args)
            with self.assertRaises(Stop):
                offline.release(raw, build, RUN, digest(plain), *args)
            with self.assertRaises(Stop):
                offline.verify_final(final, cert)
            final.write_bytes(final.read_bytes()[:100])
            with self.assertRaises(Stop):
                offline.signer(final)
        self.assertFalse(list(self.work.rglob("*.p12")))


@unittest.skipUnless(os.name == "nt", "Windows account checks")
class AccountTests(unittest.TestCase):
    def test_isolation_and_key_removal(self):
        import release_gui as gui

        with (
            patch.object(gui, "signing_account", return_value=True),
            patch.object(gui, "removable") as drives,
        ):
            with self.assertRaises(Stop):
                gui.connected()
            drives.assert_not_called()
        with (
            patch.object(gui, "signing_account", return_value=False),
            patch.object(gui, "removable", return_value=[Path("dummy")]),
        ):
            with self.assertRaises(Stop):
                gui.connected()
            with self.assertRaises(Stop):
                gui.guard()

    def test_fail_closed_before_key_lookup(self):
        import release_gui as gui

        with (
            tempfile.TemporaryDirectory() as name,
            patch.dict(os.environ, {"APPDATA": name}, clear=True),
            patch.object(gui, "signing_account", return_value=True),
            patch.object(gui.subprocess, "run") as run,
            patch.object(gui, "removable") as drives,
        ):
            for status in (11, 12, 13, 1):
                run.return_value.returncode = status
                with self.assertRaises(Stop):
                    gui.medium("OTA")
            drives.assert_not_called()
            run.return_value.returncode = 0
            drives.return_value = [Path(name), Path(name)]
            with self.assertRaises(Stop):
                gui.medium("APK")
            os.environ["GH_TOKEN"] = "synthetic"
            with self.assertRaises(Stop):
                gui.guard()
