"""The fix of the mobile app before it is signed (mobile_update_package.py)."""

from __future__ import annotations

import base64
import contextlib
import copy
import datetime
import hashlib
import io
import json
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
import mobile_update_package as tool

from scripts.test_mobile_runtime_boundary import APP, AppRepository

API = "https://api.example.com"
TELEMETRY = "https://ingest.example.com"
CHANNEL = "proby"
VERSION = "0.3.4"

JOB = """\
name: {name}
jobs:
  build:
    env:
      EAS_BUILD_PROFILE: production
      EXPO_PUBLIC_ENABLE_FIREBASE: "{firebase}"
      SOURCE_SHA: ${{{{ github.sha }}}}
{number}    steps:
      - uses: actions/checkout
      - run: {run}
"""
APK_WORKFLOW = ".github/workflows/driving-apk.yml"
UPDATE_WORKFLOW = ".github/workflows/mobile-update.yml"
CERTIFICATE = "mobile/certs/ota.pem"


def job(name: str, firebase: str = "false", run: str = "make", number: str = "") -> str:
    return JOB.format(name=name, firebase=firebase, run=run, number=number)


FILES = {
    **APP,
    APK_WORKFLOW: job("APK", number="      MOBILE_BUILD_NUMBER: ${{ github.run_number }}\n"),
    UPDATE_WORKFLOW: job("fix"),
    CERTIFICATE: "the public certificate\n",
}


def released(*commits: str) -> dict[str, str]:
    listed = [{"name": "an APK", "commit": commit} for commit in commits]
    return {"mobile/released-code.json": json.dumps({"released": listed})}


def run(number: int, commit: str, **changes) -> dict:
    return {
        "id": 1000 + number,
        "run_number": number,
        "run_attempt": 1,
        "head_sha": commit,
        "status": "completed",
        "conclusion": "success",
        "created_at": "2026-12-01T10:00:00Z",
        "updated_at": "2026-12-01T10:40:00Z",
        **changes,
    }


class GitHub:
    """Answers as the API does."""

    def __init__(self, apks: list[dict], ci: list[dict]) -> None:
        self.apks, self.ci = apks, ci
        self.attempts: dict[str, dict] = {}
        self.total: int | None = None
        self.asked: list[str] = []

    def __call__(self, path: str) -> dict:
        self.asked.append(path)
        if path in self.attempts:
            return self.attempts[path]
        runs = self.ci if "/ci.yml/" in path else self.apks
        page = int(path.partition("&page=")[2].partition("&")[0])
        total = len(runs) if self.total is None else self.total
        return {"total_count": total, "workflow_runs": runs[100 * (page - 1) : 100 * page]}


class RepositoryTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name) / "repo"
        self.root.mkdir()
        self.repo = AppRepository(self.root, FILES)
        self.apk = self.repo.base
        self.head = self.repo.commit({**released(self.apk), "mobile/src/App.tsx": "fixed\n"})
        self.github = GitHub([run(7, self.apk)], [run(1, self.head)])

    def check(self, commit: str | None = None, number: int = 1) -> dict:
        return tool.check(self.github, commit or self.head, number, self.root)

    def assertRefused(self, text: str, call=None, *args) -> None:
        with self.assertRaises(tool.Refused) as caught:
            (call or self.check)(*args)
        self.assertIn(text, str(caught.exception))


class CheckTests(RepositoryTest):
    def test_js_change_passes_and_is_described(self):
        info = self.check(number=3)
        self.assertEqual(info["sourceSha"], self.head)
        self.assertEqual((info["version"], info["number"]), (VERSION, 3))
        self.assertEqual(
            info["apks"], [{"commit": self.apk, "number": 7, "builtAt": "2026-12-01T10:40:00Z"}]
        )
        self.assertEqual(info["released"], [self.apk])
        ci = next(path for path in self.github.asked if "/ci.yml/" in path)
        for part in (f"head_sha={self.head}", "event=push", "branch=main"):
            self.assertIn(part, ci)

    def test_number_out_of_range(self):
        for number in (0, -1, tool.MAX_NUMBER + 1):
            with self.subTest(number):
                self.assertRefused("number of the fix", self.check, None, number)

    def test_ci_has_to_be_green(self):
        self.github.ci = []
        self.assertRefused("CI has not run")
        self.github.ci = [run(1, self.head, conclusion="failure")]
        self.assertRefused("not green")
        self.github.ci = [run(1, self.head, status="in_progress", conclusion=None)]
        self.assertRefused("not green")

    def test_only_the_newest_ci_counts(self):
        later = run(2, self.head, conclusion="failure", created_at="2026-12-02T10:00:00Z")
        self.github.ci = [run(1, self.head), later]
        self.assertRefused("not green")

    def test_there_has_to_be_an_apk(self):
        self.github.apks = [run(7, self.apk, conclusion="failure")]
        self.assertRefused("no APK")

    def test_apk_of_another_version_does_not_count(self):
        other = self.repo.commit(
            {"version.json": '{"version": "0.3.5"}', "mobile/plugins/a.js": "x"}
        )
        self.github.apks.append(run(8, other))
        self.assertEqual([apk["number"] for apk in self.check()["apks"]], [7])

    def test_apk_that_is_being_built(self):
        self.github.apks.append(run(8, self.apk, status="in_progress", conclusion=None))
        self.assertRefused("being built")

    def test_success_hidden_by_a_later_attempt_counts(self):
        native = self.repo.commit({"mobile/plugins/a.js": "x\n"})
        self.github.apks.append(run(8, native, run_attempt=2, conclusion="failure"))
        self.github.attempts["actions/runs/1008/attempts/1"] = run(8, native)
        self.assertRefused(f"does not list {native}")

    def test_list_of_runs_cut_short(self):
        self.github.total = 2
        self.assertRefused("not complete")

    def test_every_page_of_runs_is_read(self):
        failed = [run(100 + n, self.apk, conclusion="failure") for n in range(100)]
        self.github.apks = [*failed, run(7, self.apk)]
        self.assertEqual(self.check()["apks"][0]["number"], 7)

    def test_unreadable_commit_of_an_apk(self):
        self.github.apks.append(run(8, "0" * 40))
        self.assertRefused("git fetch failed")

    def test_apk_missing_from_released_code(self):
        self.github.apks.append(run(8, self.repo.git("rev-parse", "HEAD")))
        self.assertRefused("released-code.json does not list")

    def test_differs_from_any_one_of_the_apks(self):
        cases = {
            "patch": ({"patches/expo-location@55.1.15.patch": "+b\n"}, "native part"),
            "lockfile": (
                {"pnpm-lock.yaml": APP["pnpm-lock.yaml"].replace("sha512-map", "sha512-new")},
                "native part",
            ),
            "setting": (
                {APK_WORKFLOW: FILES[APK_WORKFLOW].replace('"false"', '"true"')},
                "EXPO_PUBLIC_ENABLE_FIREBASE",
            ),
        }
        for name, (files, text) in cases.items():
            with self.subTest(name):
                # The second APK is the odd one; the first and the fix are alike.
                self.repo.git("reset", "-q", "--hard", self.apk)
                odd = self.repo.commit(files)
                self.repo.git("reset", "-q", "--hard", self.apk)
                head = self.repo.commit(released(self.apk, odd))
                self.github.apks = [run(7, self.apk), run(8, odd)]
                self.github.ci = [run(1, head)]
                self.assertRefused(text, self.check, head)

    def test_setting_only_the_fix_has(self):
        extra = job("fix").replace("    env:\n", "    env:\n      EXPO_PUBLIC_NEW: x\n")
        head = self.repo.commit({UPDATE_WORKFLOW: extra})
        self.github.ci = [run(1, head)]
        self.assertRefused("EXPO_PUBLIC_NEW", self.check, head)

    def test_setting_changed_inside_a_step_cannot_be_compared(self):
        for text in ("EXPO_PUBLIC_X=1 make", "echo EAS_BUILD_PROFILE=x"):
            with self.subTest(text):
                head = self.repo.commit({UPDATE_WORKFLOW: job("fix", run=text)})
                self.github.ci = [run(1, head)]
                self.assertRefused("in a step", self.check, head)

    def test_settings_in_an_env_file(self):
        for name in (".env", ".env.production", ".env.local"):
            with self.subTest(name):
                self.repo.git("reset", "-q", "--hard", self.head)
                head = self.repo.commit({f"mobile/{name}": "EXPO_PUBLIC_X=1\n"})
                self.github.ci = [run(1, head)]
                self.assertRefused(f"mobile/{name}", self.check, head)

    def test_settings_in_an_env_file_of_an_apk(self):
        odd = self.repo.commit({"mobile/.env": "EXPO_PUBLIC_X=1\n"})
        self.repo.git("rm", "-q", "mobile/.env")
        head = self.repo.commit(released(self.apk, odd))
        self.github.apks.append(run(8, odd))
        self.github.ci = [run(1, head)]
        self.assertRefused(f"{odd} has settings", self.check, head)

    def test_example_of_an_env_file_is_no_setting(self):
        head = self.repo.commit({"mobile/.env.example": "EXPO_PUBLIC_X=\n"})
        self.github.ci = [run(1, head)]
        self.assertEqual(self.check(head)["sourceSha"], head)

    def test_github_that_does_not_answer(self):
        failed = mock.Mock(returncode=1, stdout=b"", stderr=b"")
        with mock.patch("subprocess.run", return_value=failed):
            self.assertRefused("does not answer", tool.github("a/b"), "actions/runs?x")


SHA = "a" * 40
INFO = {
    "schema": tool.SCHEMA,
    "sourceSha": SHA,
    "version": VERSION,
    "number": 5,
    "apks": [{"commit": "b" * 40, "number": 7, "builtAt": "2026-12-01T10:40:00Z"}],
    "released": ["b" * 40],
    "sameVersion": ["b" * 40],
}
PUBLIC = {
    "name": "4VELO",
    "version": VERSION,
    "runtimeVersion": {"policy": "appVersion"},
    "updates": {
        "enabled": True,
        "url": f"{API}/api/mobile-updates/{CHANNEL}/manifest/",
        "requestHeaders": {"expo-channel-name": CHANNEL},
    },
    "extra": {
        "EXPO_PUBLIC_API_URL": API,
        "EXPO_PUBLIC_TELEMETRY_URL": TELEMETRY,
        "build": {"sha": SHA[:7]},
    },
}
FULL = copy.deepcopy(PUBLIC)
FULL["updates"] |= {
    "codeSigningMetadata": {"keyid": "test", "alg": tool.ALGORITHM},
    "codeSigningCertificate": "./certs/ota.pem",
}
CODE = tool.bundle.HBC_MAGIC + b"code"
STRINGS = [
    f"4velo-endpoint:api={API}",
    f"4velo-endpoint:telemetry={TELEMETRY}",
    API,
    TELEMETRY,
]


def dump(strings: list[str]) -> str:
    lines = [f"s{n}[ASCII, 0..1]: {text}" for n, text in enumerate(strings)]
    return "\n".join(["Global String Table:", *lines, "Function<global>"])


def change(config: dict, *path: str, to: object) -> dict:
    changed = copy.deepcopy(config)
    place = changed
    for name in path[:-1]:
        place = place[name]
    place[path[-1]] = to
    return changed


class MakeTests(RepositoryTest):
    def setUp(self):
        super().setUp()
        self.export = self.root.parent / "export"
        (self.export / "assets").mkdir(parents=True)
        (self.export / "index.hbc").write_bytes(CODE)
        (self.export / "assets" / "abc").write_bytes(b"a font")
        self.describe({"bundle": "index.hbc", "assets": [{"path": "assets/abc", "ext": "ttf"}]})
        self.out = self.root.parent / "package.zip"
        self.info = {
            **INFO,
            "sourceSha": self.head,
            "sameVersion": [self.apk],
        }
        self.public = change(PUBLIC, "extra", "build", to={"sha": self.head[:7]})
        self.full = FULL
        self.strings = STRINGS
        self.env = {
            "EAS_BUILD_PROFILE": "production",
            "EXPO_PUBLIC_ENABLE_FIREBASE": "false",
            "EXPO_PUBLIC_API_URL": API,
            "EXPO_PUBLIC_TELEMETRY_URL": TELEMETRY,
        }

    def describe(self, android: dict) -> None:
        text = json.dumps({"fileMetadata": {"android": android}})
        (self.export / "metadata.json").write_text(text, encoding="utf-8")

    def make(self) -> None:
        with mock.patch.object(tool.bundle, "disassemble", return_value=dump(self.strings)):
            tool.make(
                self.export,
                self.public,
                self.full,
                self.info,
                Path("hermesc"),
                self.out,
                self.env,
                self.root,
            )

    def assertRefused(self, text: str, call=None, *args) -> None:
        super().assertRefused(text, call or self.make, *args)
        self.assertFalse(self.out.exists())

    def test_package(self):
        before = datetime.datetime.now(datetime.UTC).replace(microsecond=0)
        self.make()
        with zipfile.ZipFile(self.out) as package:
            info = json.loads(package.read("info.json"))
            manifest = json.loads(package.read("manifest.json"))
            files = {
                name.removeprefix("assets/"): package.read(name)
                for name in package.namelist()
                if name.startswith("assets/")
            }
        self.assertEqual(info["channel"], CHANNEL)
        self.assertEqual(info["metadata"], {"keyid": "test", "alg": tool.ALGORITHM})
        self.assertEqual(set(files.values()), {CODE, b"a font"})
        launch, (font,) = manifest["launchAsset"], manifest["assets"]
        for asset, content in ((launch, CODE), (font, b"a font")):
            digest = hashlib.sha256(content)
            self.assertEqual(files[digest.hexdigest()], content)
            self.assertEqual(base64.urlsafe_b64decode(asset["hash"] + "="), digest.digest())
            self.assertEqual(asset["key"], hashlib.md5(content).hexdigest())  # noqa: S324
            self.assertEqual(
                asset["url"], f"{API}/api/mobile-updates/{CHANNEL}/assets/{digest.hexdigest()}/"
            )
        self.assertNotIn("fileExtension", launch)
        self.assertEqual(font["fileExtension"], ".ttf")
        self.assertRegex(manifest["createdAt"], r"^[-0-9]{10}T[:0-9]{8}\.\d{3}Z$")
        self.assertGreaterEqual(datetime.datetime.fromisoformat(manifest["createdAt"]), before)
        self.assertEqual(manifest["runtimeVersion"], VERSION)
        self.assertEqual(manifest["metadata"], {})
        client = manifest["extra"]["expoClient"]
        self.assertEqual(
            client["extra"].pop("build"), {"sha": self.head[:7], "patch": 5, "channel": CHANNEL}
        )
        expected = copy.deepcopy(self.public)
        del expected["extra"]["build"]
        self.assertEqual(client, expected)

    def test_settings_of_the_run(self):
        for name, value in (
            ("EAS_BUILD_PROFILE", "preview"),
            ("EXPO_PUBLIC_E2E_AUTO_LOGIN", "true"),
        ):
            with self.subTest(name):
                before = dict(self.env)
                self.env[name] = value
                self.assertRefused(name)
                self.env = before

    def test_config_of_the_app(self):
        login = change(self.public, "extra", "EXPO_PUBLIC_E2E_AUTO_LOGIN", to="true")
        cases = {
            "switched off": change(self.public, "updates", "enabled", to=False),
            "no channel": change(self.public, "updates", "requestHeaders", to={}),
            "from our server": change(self.public, "updates", "url", to="https://u.expo.dev/x"),
            "differs from version.json": change(self.public, "version", to="0.3.5"),
            "runtimeVersion": change(self.public, "runtimeVersion", to="1"),
            "extra.build": change(self.public, "extra", "build", to={"sha": "b" * 7}),
            "EXPO_PUBLIC_API_URL": change(
                self.public, "extra", "EXPO_PUBLIC_API_URL", to=TELEMETRY
            ),
            "bypass": login,
        }
        for text, public in cases.items():
            with self.subTest(text):
                self.public = public
                self.assertRefused(text)

    def test_signing_key_the_app_expects(self):
        for name, value in (
            ("codeSigningMetadata", None),
            ("codeSigningMetadata", {"keyid": "test", "alg": "other"}),
            ("codeSigningMetadata", {"keyid": 'a"b', "alg": tool.ALGORITHM}),
            ("codeSigningCertificate", None),
        ):
            with self.subTest(name=name, value=value):
                self.full = change(FULL, "updates", name, to=value)
                self.assertRefused("certificate" if name.endswith("Certificate") else "key")

    def test_another_certificate_than_in_an_apk(self):
        self.info["sourceSha"] = self.repo.commit({CERTIFICATE: "another\n"})
        self.public = change(self.public, "extra", "build", to={"sha": self.info["sourceSha"][:7]})
        self.assertRefused("another public certificate")

    def test_code_has_to_be_hermes(self):
        (self.export / "index.hbc").write_bytes(b"var a = 1;")
        self.assertRefused("not Hermes")

    def test_swapped_endpoints_in_the_code(self):
        self.strings = [
            f"4velo-endpoint:api={TELEMETRY}",
            f"4velo-endpoint:telemetry={API}",
            API,
            TELEMETRY,
        ]
        self.assertRefused("the api client in the bundle")

    def test_export_of_another_shape(self):
        self.describe({"bundle": "index.hbc"})
        self.assertRefused("another shape")
        self.describe({"bundle": "index.hbc", "assets": [{"path": "../repo/a", "ext": "x"}]})
        self.assertRefused("lacks a file")

    def test_clock_behind_an_apk(self):
        self.info["apks"] = [{**INFO["apks"][0], "builtAt": "2999-01-01T00:00:00Z"}]
        self.assertRefused("clock")

    def test_nothing_printed_holds_an_address(self):
        files = {}
        for name, content in (("public", self.public), ("full", self.full), ("info", self.info)):
            files[name] = self.root.parent / f"{name}.json"
            files[name].write_text(json.dumps(content), encoding="utf-8")
        printed = io.StringIO()
        failure = RuntimeError(f"cannot reach {API}")
        with (
            mock.patch.object(tool, "make", side_effect=failure),
            contextlib.redirect_stdout(printed),
            contextlib.redirect_stderr(printed),
        ):
            code = tool.main(
                ["make", "--export", str(self.export), "--public-config", str(files["public"]),
                 "--full-config", str(files["full"]), "--info", str(files["info"]),
                 "--hermesc", "x", "--out", str(self.out)]
            )  # fmt: skip
        self.assertEqual(code, 1)
        self.assertIn("RuntimeError", printed.getvalue())
        self.assertNotIn("example.com", printed.getvalue())


if __name__ == "__main__":
    unittest.main()
