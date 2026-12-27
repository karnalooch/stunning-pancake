"""Temporary data only. No account, media, GitHub or service access.

The signing tests with real apksigner and zipalign need TEST_ANDROID_TOOLS: a build-tools 36.0.0
folder (CI sets it; without it they are skipped) and Java.
"""

import contextlib
import io
import json
import os
import re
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
import release_demo
import release_gui as gui
import release_offline as offline
import test_mobile_update_sign as fixture
from release_actions import Build, Stop, digest
from test_driving_apk_ota import manifest, resources

SHA = "a" * 40
RUN = "1234"
ANDROID = os.environ.get("TEST_ANDROID_TOOLS")
ANY_SHA256 = re.compile(r"(?:[0-9a-f]{2}[\s:]?){32}", re.I)


@contextlib.contextmanager
def android_tools():
    """The `android` folder of the program, filled from TEST_ANDROID_TOOLS.

    On Windows the pins of the program stay as they are. Elsewhere zipalign and Java are other
    files than on the signing computer, so only there their sums are those of the test machine.
    """
    source = Path(ANDROID)
    windows = os.name == "nt"
    jar = source / "lib" / "apksigner.jar"
    files = {
        "apksigner.jar": jar if jar.is_file() else source / "apksigner.jar",
        "zipalign.exe": source / ("zipalign.exe" if windows else "zipalign"),
    }
    with tempfile.TemporaryDirectory() as name:
        folder = Path(name)
        for target, origin in files.items():
            # A link, so zipalign still finds its libraries next to the original.
            (shutil.copyfile if windows else os.symlink)(origin, folder / target)
        with patch.object(offline, "SDK", folder):
            if windows:
                yield
                return
            java = Path(shutil.which("java")).resolve()
            sums = {target: digest((folder / target).read_bytes()) for target in files}
            with patch.multiple(
                offline, JAVA=java, JAVA_SHA256=digest(java.read_bytes()), TOOLS=sums
            ):
                yield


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

    def ota_release(self):
        """A package for the OTA path: its envelope, plain bytes and the APK builder."""
        data = fixture.SignTests()
        self.addCleanup(data.doCleanups)
        data.key = fixture.new_key()
        (self.work / "ota-key.pem").write_bytes(fixture.pem(data.key, self.secret))
        data.certificate = fixture.new_certificate(data.key)
        (self.work / "ota-cert.pem").write_bytes(data.certificate)
        fp = offline.fingerprint(offline.certificate(self.work / "ota-cert.pem"))
        (self.work / "OTA.sha256").write_text(fp)
        data.setUp()
        build = Build("OTA", SHA, fixture.VERSION, 1)
        plain = data.package().read_bytes()
        return data, build, plain, self.envelope(build, plain), fp

    def test_first_register_needs_a_person_and_no_earlier_signature(self):
        data, build, plain, raw, fp = self.ota_release()
        shutil.copyfile(data.apk(), self.work / "app.apk")
        out, register = self.work / "out", self.work / "ota-rejestr.jsonl"
        mark = self.work / offline.USED_MARK
        args = [raw, build, RUN, digest(plain), self.work, self.work, lambda _: self.secret, out]
        asked, warned = [], []

        def yes(value):
            asked.append(value)
            return True

        # The APK of the fixture is not signed; its signature is the matter of another test.
        with patch.object(offline, "verify_final"):
            for refused in (None, lambda _: False, lambda _: "yes"):
                with self.assertRaises(Stop):
                    offline.release(*args, refused)
            with self.assertRaises(offline.ota.Refused):
                offline.release(*args[:6], lambda _: "wrong", out, yes)

            # A refusal or a cancel while the password is asked for is not a wrong password.
            def cancel(_):
                raise Stop("Anulowano.")

            with self.assertRaisesRegex(Stop, "Anulowano"):
                offline.release(*args[:6], cancel, out, lambda _: True)
            self.assertFalse(register.exists() or mark.exists() or out.exists())

            result = offline.release(*args, yes)
            self.assertTrue((result / "signature").is_file())
            self.assertEqual(asked, [fp, fp])
            self.assertEqual(len(register.read_text().splitlines()), 1)
            self.assertEqual(mark.read_text().split(), [fp])

            def refused_without_asking():
                asked.clear()
                with self.assertRaises(Stop):
                    offline.release(*args, yes)
                self.assertEqual(asked, [])
                self.assertFalse(register.exists() and register.stat().st_size)

            register.unlink()
            refused_without_asking()  # The mark on the key drive says so.
            mark.unlink()
            refused_without_asking()  # The folder of the signed fix says so.
            shutil.rmtree(out)
            register.write_text("")
            refused_without_asking()  # An empty register is a damaged one, not a first one.

            register.unlink()
            with patch.object(offline, "mark_used", side_effect=OSError("read only")):
                result = offline.release(*args, yes, warned.append)
            self.assertTrue((result / "signature").is_file())
            self.assertEqual(len(warned), 1)

    def test_only_our_application_is_signed(self):
        cert = self.work / "ota-cert.pem"
        build = Build("APK", SHA, "0.0.1", 42)
        config = {
            "version": build.version,
            "android": {"versionCode": 42, "package": offline.APPLICATION_ID},
            "extra": {"build": {"number": 42, "sha": SHA[:7]}},
        }
        fp = offline.fingerprint(offline.certificate(cert)).upper()
        ours, evil = offline.APPLICATION_ID, "com.example.evil"
        read = offline.driving_apk_ota.application_id
        self.assertEqual(read(manifest([], package=[(ours, ours)])), ours)
        for package in (
            None,
            "com.sport.athlete.e2e",
            "com.example.other",
            [(evil, ours)],  # Android reads the raw text: this APK would install as the other one.
            [(ours, evil)],
            [(None, ours)],
            [(evil, 7), (ours, ours)],  # Android takes the first attribute of the name.
        ):
            buf = io.BytesIO()
            with zipfile.ZipFile(buf, "w") as z:
                z.writestr("AndroidManifest.xml", manifest([], package=package))
                z.writestr("assets/app.config", json.dumps(config))
            raw = self.envelope(build, buf.getvalue())
            with (
                patch.object(offline.verify, "EXPECTED_SIGNER_SHA256", fp),
                patch.object(offline, "signer", return_value={"sha256": fp}),
                patch.object(offline, "sign_apk") as sign,
                self.assertRaises((Stop, offline.driving_apk_ota.ApkError)),
            ):
                offline.release(
                    raw,
                    build,
                    RUN,
                    digest(buf.getvalue()),
                    self.work,
                    self.work,
                    lambda _: self.secret,
                    self.work / "out",
                )
            sign.assert_not_called()
        config_js = Path(__file__).parents[1] / "mobile" / "app.config.js"
        self.assertIn(f'"package": "{offline.APPLICATION_ID}"', config_js.read_text("utf-8"))

    @unittest.skipUnless(ANDROID, "TEST_ANDROID_TOOLS: build-tools 36.0.0")
    def test_bundled_tools_of_the_self_test(self):
        with android_tools():
            release_demo.android_tools()

    @unittest.skipUnless(ANDROID, "TEST_ANDROID_TOOLS: build-tools 36.0.0")
    def test_apksigner(self):
        with android_tools():
            self.android_roundtrip()

    @unittest.skipUnless(ANDROID, "TEST_ANDROID_TOOLS: build-tools 36.0.0")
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
        with android_tools():
            with self.assertRaises(Stop):
                offline.release(*args)
            signed = offline.sign_apk(
                data.apk(),
                self.work / "signing-key.pem",
                offline.certificate(self.work / "signing-cert.pem"),
                lambda _: self.secret,
            )
            shutil.copyfile(signed, base)
            with self.assertRaises(Stop):  # No register and nobody to ask for a first one.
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
            z.writestr("AndroidManifest.xml", manifest([], package=offline.APPLICATION_ID))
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


class ScreenTests(unittest.TestCase):
    """What is on the screen before the person has typed the SHA-256."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.work = Path(tmp.name)
        self.screen: list[str] = []
        self.prompts: list[str] = []
        for name, value in (("confirm", self.screen.append), ("guard", lambda: None)):
            patcher = patch.object(gui, name, value)
            patcher.start()
            self.addCleanup(patcher.stop)

    def answers(self, *values):
        """`ask` that records what was visible when each value was asked for."""
        left = list(values)

        def ask(prompt, secret=False):
            self.prompts.append("\n".join([*self.screen, prompt]))
            return left.pop(0)

        return patch.object(gui, "ask", ask)

    def test_signing_shows_the_sum_only_after_it_was_typed(self):
        build = Build("OTA", SHA, "0.0.1", 1)
        plain = digest(b"plain")
        name = f"4velo-OTA-0.0.1-1-{SHA}-{RUN}.zip"
        (self.work / name).write_bytes(artifact(build))
        for typed, released in (("0" * 64, False), (f" {plain.upper()} ", True)):
            self.screen.clear()
            self.prompts.clear()
            with (
                patch.object(gui, "INBOX", self.work),
                patch.object(gui, "medium", return_value=self.work),
                patch.object(gui.offline, "release", return_value="done") as release,
                self.answers(typed),
            ):
                if released:
                    gui.sign(self.screen.append)
                else:
                    with self.assertRaises(Stop):
                        gui.sign(self.screen.append)
            self.assertNotIn(plain, "".join(self.prompts))
            self.assertEqual(release.called, released)
            if released:
                self.assertEqual(release.call_args.args[3], plain)
                self.assertIn(plain, "".join(self.screen))
            else:
                self.assertNotIn(plain, "".join(self.screen))

    def test_trial_asks_for_both_sums_without_showing_them(self):
        trial = self.work / "trial"
        trial.mkdir()
        sums = {}
        for name in offline.TRIAL:
            (trial / name).write_bytes(name.encode())
            sums[name] = digest(name.encode())
        key = fixture.new_key()
        (self.work / "ota-cert.pem").write_bytes(fixture.new_certificate(key))
        fp = offline.fingerprint(offline.certificate(self.work / "ota-cert.pem"))
        card = ":".join(fp[i : i + 2] for i in range(0, 64, 2)).upper()
        for typed, run in (((sums["paczka.zip"], card), True), (("0" * 64,), False)):
            self.screen.clear()
            self.prompts.clear()
            with (
                patch.object(gui, "TRIAL", trial),
                patch.object(gui, "LOCAL", self.work),
                patch.object(gui, "medium", return_value=self.work),
                patch.object(gui.offline, "TRIAL", sums),
                patch.object(gui.offline, "trial") as rehearsal,
                self.answers(*typed),
            ):
                if run:
                    gui.run_trial(self.screen.append)
                else:
                    with self.assertRaises(Stop):
                        gui.run_trial(self.screen.append)
            self.assertEqual(rehearsal.called, run)
            self.assertNotRegex(self.prompts[0], ANY_SHA256)
            self.assertNotRegex("".join(self.screen), ANY_SHA256)

    def test_download_does_not_show_the_sum(self):
        build = Build("OTA", SHA, "0.0.1", 1)
        with (
            patch.object(gui, "connected"),
            patch.object(gui, "INBOX", self.work / "inbox"),
            patch.object(gui.online, "approved", return_value=build),
            patch.object(gui.online, "download", return_value=artifact(build)),
            self.answers("1", RUN),
        ):
            gui.github("OTA", True, self.screen.append)
        self.assertNotIn(digest(b"plain"), "".join(self.screen))

    def test_first_register_is_asked_for_with_the_fingerprint_from_the_card(self):
        fp = "ab" * 32
        with self.answers(fp.upper()):
            self.assertIs(gui.first_use(fp), True)
        self.assertNotRegex(self.prompts[0], ANY_SHA256)
        with self.answers("cd" * 32), self.assertRaises(Stop):
            gui.first_use(fp)


class BuildRecipeTests(unittest.TestCase):
    def test_every_build_dependency_has_one_version_and_a_hash(self):
        scripts = Path(__file__).parent
        text = (scripts / "release_gui_requirements.txt").read_text("utf-8").replace("\\\n", "")
        lines = [line for line in text.splitlines() if line and not line.startswith("#")]
        for line in lines:
            self.assertRegex(line, r"^[a-z0-9-]+==[0-9.]+\s+--hash=sha256:[0-9a-f]{64}$")
        backend = (scripts.parent / "backend" / "requirements.txt").read_text("utf-8")
        django = next(line for line in lines if line.startswith("django=="))
        self.assertIn(django.split()[0], backend.splitlines())


class DownloadTests(unittest.TestCase):
    def test_a_download_has_more_time_than_a_call_and_says_when_it_runs_out(self):
        done = Mock(returncode=0, stdout=b"")
        with patch.object(actions.subprocess, "run", return_value=done) as run:
            actions.api("commits/main")
            actions.api("actions/artifacts/1/zip", binary=True)
        self.assertEqual(
            [call.kwargs["timeout"] for call in run.call_args_list], [180, 1800]
        )
        expired = subprocess.TimeoutExpired("gh", 1)
        with patch.object(actions.subprocess, "run", side_effect=expired):
            with self.assertRaisesRegex(Stop, "w wyznaczonym czasie"):
                actions.api("actions/artifacts/1/zip", binary=True)


SHELL = str(gui.PS) if gui.PS.is_file() else shutil.which("pwsh")


@unittest.skipUnless(SHELL, "PowerShell")
class NetworkCheckTests(unittest.TestCase):
    """The network lines of the isolation check, with made-up network cards."""

    CALL = "[Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()"

    @staticmethod
    def card(kind, status="Up"):
        net = "[Net.NetworkInformation."
        return (
            "([pscustomobject]@{} "
            "| Add-Member -PassThru ScriptMethod get_OperationalStatus "
            f"{{{net}OperationalStatus]'{status}'}} "
            "| Add-Member -PassThru ScriptMethod get_NetworkInterfaceType "
            f"{{{net}NetworkInterfaceType]'{kind}'}})"
        )

    def status(self, *cards, call=None):
        self.assertEqual(gui.CHECK.count(self.CALL), 1)
        network = gui.CHECK.split("if (Get-Process")[0]
        script = network.replace(self.CALL, call or f"@({','.join(cards)})") + "exit 0\n"
        return subprocess.run(
            [SHELL, "-NoProfile", "-NonInteractive", "-Command", script],
            capture_output=True,
            timeout=60,
        ).returncode

    def test_every_connected_card_counts_also_a_virtual_one(self):
        self.assertEqual(self.status(self.card("Ethernet")), 11)  # also vEthernet of Hyper-V
        self.assertEqual(self.status(self.card("Loopback"), self.card("Wireless80211")), 11)
        self.assertEqual(self.status(self.card("Loopback"), self.card("Tunnel")), 0)
        self.assertEqual(self.status(self.card("Loopback"), self.card("Ethernet", "Down")), 0)

    def test_a_failed_read_refuses(self):
        broken = (
            "([pscustomobject]@{} | Add-Member -PassThru ScriptMethod get_OperationalStatus "
            "{throw 'no status'})"
        )
        for failed in (
            self.status(call="$(throw 'no list')"),
            self.status(broken),
            self.status(call="@()"),
        ):
            # Neither free nor "unplug the cable": the check could not be made.
            self.assertNotIn(failed, (0, 11))


class AccountTests(unittest.TestCase):
    def test_isolation_and_key_removal(self):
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
