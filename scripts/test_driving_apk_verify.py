import contextlib
import io
import json
import os
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest import mock

import driving_apk_verify as v

FIXTURES = Path(__file__).parent / "fixtures" / "driving_apk"
API = "https://api.example.com"
TEL = "https://tel.example.com:8443"
GOOD = {
    "updates": {"enabled": False},
    "extra": {"EXPO_PUBLIC_API_URL": API, "EXPO_PUBLIC_TELEMETRY_URL": TEL},
}
GRADLE = """
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            signingConfig signingConfigs.debug
            minifyEnabled true
        }
    }
"""


class DrivingApkVerifyTests(unittest.TestCase):
    def test_good_config_passes(self):
        self.assertEqual(v.check_expo_public(GOOD, API, TEL), [])

    def test_endpoint_mismatch_fixtures_e2e_and_ota_fail(self):
        cases = {
            "api": {
                **GOOD,
                "extra": {**GOOD["extra"], "EXPO_PUBLIC_API_URL": "https://x.example.com"},
            },
            "tel": {
                **GOOD,
                "extra": {**GOOD["extra"], "EXPO_PUBLIC_TELEMETRY_URL": "http://localhost:8001"},
            },
            "fixtures": {**GOOD, "extra": {**GOOD["extra"], "EXPO_PUBLIC_VISION_FIXTURES": "true"}},
            "autologin": {**GOOD, "extra": {**GOOD["extra"], "EXPO_PUBLIC_E2E_AUTO_LOGIN": "true"}},
            "ota": {**GOOD, "updates": {"enabled": True}},
        }
        for name, cfg in cases.items():
            with self.subTest(name=name):
                self.assertTrue(v.check_expo_public(cfg, API, TEL))

    def test_fixtures_explicitly_false_is_allowed(self):
        cfg = {**GOOD, "extra": {**GOOD["extra"], "EXPO_PUBLIC_VISION_FIXTURES": "false"}}
        self.assertEqual(v.check_expo_public(cfg, API, TEL), [])

    def test_ambiguous_or_local_hosts_are_refused_in_the_resolved_config_too(self):
        for bad in (
            "https://127.2",
            "https://%31%32%37.0.0.2",
            "https://localhost",
            "https://10.1.2.3",
        ):
            for role in ("api", "telemetry"):
                with self.subTest(bad=bad, role=role):
                    api, tel = (bad, TEL) if role == "api" else (API, bad)
                    cfg = {
                        **GOOD,
                        "extra": {"EXPO_PUBLIC_API_URL": api, "EXPO_PUBLIC_TELEMETRY_URL": tel},
                    }
                    errors = v.check_expo_public(cfg, api, tel)
                    self.assertTrue(errors)
                    for error in errors:
                        self.assertNotIn("127", error)
                        self.assertNotIn("%31", error)

    def test_merged_apk_manifest_dump_must_not_allow_cleartext(self):
        ok = (
            'E: manifest\n  A: package="com.sport.athlete" (Raw: "com.sport.athlete")\n'
            "    E: uses-sdk\n"
            "      A: http://schemas.android.com/apk/res/android:minSdkVersion(0x0101020c)=29\n"
            "      A: http://schemas.android.com/apk/res/android:targetSdkVersion(0x01010270)=36\n"
            "    E: application\n"
            "      A: http://schemas.android.com/apk/res/android:allowBackup(0x01010280)=false\n"
        )
        self.assertEqual(v.check_apk_manifest_dump(ok), [])
        for extra in (
            "      A: http://schemas.android.com/apk/res/android:usesCleartextTraffic(0x010104ec)=true\n",
            "      A: http://schemas.android.com/apk/res/android:usesCleartextTraffic(0x010104ec)=(type 0x12)0xffffffff\n",
            "      A: http://schemas.android.com/apk/res/android:networkSecurityConfig(0x01010527)=@0x7f150002\n",
            "      A: http://schemas.android.com/apk/res/android:cleartextTrafficPermitted(0x01010600)=true\n",
        ):
            with self.subTest(extra=extra):
                self.assertTrue(v.check_apk_manifest_dump(ok + extra))
        self.assertEqual(
            v.check_apk_manifest_dump(
                ok
                + "      A: http://schemas.android.com/apk/res/android:usesCleartextTraffic(0x010104ec)=false\n"
            ),
            [],
        )
        self.assertTrue(v.check_apk_manifest_dump("E: manifest\n"))
        for wrong in (ok.replace(")=29", ")=24"), ok.replace("minSdkVersion", "maxSdkVersion")):
            with self.subTest(wrong=wrong):
                self.assertTrue(v.check_min_sdk(wrong))
                self.assertTrue(v.check_apk_manifest_dump(wrong))

    def test_config_must_carry_the_number_and_sha_of_this_run(self):
        sha = "0123456789abcdef0123456789abcdef01234567"
        good = {"android": {"versionCode": 9}, "extra": {"build": {"number": 9, "sha": "0123456"}}}
        self.assertEqual(v.check_expo_build(good, "9", sha), [])
        for wrong in (
            {},
            {**good, "android": {}},
            {**good, "android": {"versionCode": 1}},
            {**good, "android": {"versionCode": "9"}},
            {**good, "extra": {}},
            {**good, "extra": {"build": {"number": 8, "sha": "0123456"}}},
            {**good, "extra": {"build": {"number": 9, "sha": "7654321"}}},
        ):
            with self.subTest(wrong=wrong):
                self.assertTrue(v.check_expo_build(wrong, "9", sha))
        self.assertTrue(v.check_expo_build(good, "9", "0123456"))

    def test_build_number_must_be_above_the_one_every_earlier_apk_had(self):
        self.assertEqual(v.check_build_number("2"), [])
        self.assertEqual(v.check_build_number("2100000000"), [])
        for bad in ("", "0", "1", "-3", "09", "9.1", "9\n", "x", "2100000001", "99999999999"):
            with self.subTest(bad=bad):
                self.assertTrue(v.check_build_number(bad))

    def test_built_apk_must_have_exactly_the_number_of_this_run(self):
        line = "  A: http://schemas.android.com/apk/res/android:versionCode(0x0101021b)={}\n"
        self.assertEqual(v.check_version_code(line.format(9), "9"), [])
        for dump in ("", line.format(1), line.format(90), line.format(9) * 2):
            with self.subTest(dump=dump):
                self.assertTrue(v.check_version_code(dump, "9"))
        self.assertTrue(v.check_version_code(line.format(1), "1"))

    def test_commands_of_the_workflow_fail_on_a_wrong_number(self):
        sha = "0123456789abcdef0123456789abcdef01234567"
        env = {"EXPO_PUBLIC_API_URL": API, "EXPO_PUBLIC_TELEMETRY_URL": TEL, "SOURCE_SHA": sha}
        config = {
            **GOOD,
            "android": {"versionCode": 9},
            "extra": {**GOOD["extra"], "build": {"number": 9, "sha": sha[:7]}},
        }
        attr = "A: http://schemas.android.com/apk/res/android:"
        dump = (
            f'A: package="com.sport.athlete"\n{attr}versionCode(0x0101021b)=9\n'
            f"{attr}minSdkVersion(0x0101020c)=29\n"
        )
        with tempfile.TemporaryDirectory() as tmp:
            expo, apk = Path(tmp) / "expo.json", Path(tmp) / "apk.txt"
            expo.write_text(json.dumps(config), encoding="utf-8")
            apk.write_text(dump, encoding="utf-8")
            for number, code in (("9", 0), ("10", 1)):
                for args in (["expo", str(expo)], ["apk-manifest", str(apk)]):
                    with (
                        self.subTest(number=number, args=args[0]),
                        mock.patch.dict(os.environ, {**env, "MOBILE_BUILD_NUMBER": number}),
                        contextlib.redirect_stdout(io.StringIO()),
                        contextlib.redirect_stderr(io.StringIO()),
                    ):
                        self.assertEqual(v.main(["verify", *args]), code)

    def test_manifest_cleartext_and_network_config(self):
        self.assertEqual(v.check_manifest('<application android:allowBackup="false">'), [])
        self.assertEqual(v.check_manifest('<application android:usesCleartextTraffic="false">'), [])
        self.assertTrue(v.check_manifest('<application android:usesCleartextTraffic="true">'))
        self.assertTrue(v.check_manifest('<application android:networkSecurityConfig="@xml/n">'))

    def test_release_signing_must_stay_on_template_debug_key(self):
        self.assertEqual(v.check_release_signing(GRADLE), [])
        self.assertTrue(
            v.check_release_signing(
                GRADLE.replace(
                    "release {\n            signingConfig signingConfigs.debug",
                    "release {\n            signingConfig signingConfigs.upload",
                )
            )
        )

    def test_signer_fingerprint_is_pinned_and_format_tolerant(self):
        colon = ":".join(v.EXPECTED_SIGNER_SHA256[i : i + 2] for i in range(0, 64, 2))
        self.assertEqual(v.check_signer(colon), [])
        self.assertEqual(v.check_signer(v.EXPECTED_SIGNER_SHA256.lower()), [])
        self.assertTrue(v.check_signer("00" * 32))

    def test_keytool_output_with_tab_indent_is_parsed(self):
        # Real `keytool -list -v` output: the fingerprint lines start with TAB + space.
        text = (FIXTURES / "keytool_list_v.txt").read_text(encoding="utf-8")
        self.assertIn("\t SHA256:", text)
        fp = v.parse_keytool_sha256(text)
        self.assertEqual(fp, "15E5F4BCFC0F789735A97C886984C4B8D2097606DE2025DF9C78893AB7658EFE")
        self.assertEqual(v.parse_keytool_sha256(text.replace("\n", "\r\n")), fp)
        self.assertTrue(v.check_signer(fp))  # not the pinned debug key
        debug = ":".join(v.EXPECTED_SIGNER_SHA256[i : i + 2] for i in range(0, 64, 2))
        self.assertEqual(
            v.check_signer(v.parse_keytool_sha256(text.replace(fp_colon(fp), debug))), []
        )

    def test_keytool_parse_fails_closed(self):
        for bad in ("", "SHA1: 00:11\n", "SHA256: nothex\n"):
            with self.assertRaises(ValueError):
                v.parse_keytool_sha256(bad)

    def test_apksigner_36_layout_parsed_and_37_layout_rejected(self):
        ok = (FIXTURES / "apksigner36_print_certs.txt").read_text(encoding="utf-8")
        self.assertEqual(
            v.parse_apksigner_sha256(ok),
            "15E5F4BCFC0F789735A97C886984C4B8D2097606DE2025DF9C78893AB7658EFE",
        )
        # build-tools 37 prints V2/V3 signer blocks: fail closed instead of an empty digest.
        other = (FIXTURES / "apksigner37_print_certs.txt").read_text(encoding="utf-8")
        with self.assertRaises(ValueError):
            v.parse_apksigner_sha256(other)
        with self.assertRaises(ValueError):
            v.parse_apksigner_sha256(ok + ok.replace("#1", "#2"))
        with self.assertRaises(ValueError):
            v.parse_apksigner_sha256("")

    def test_pinned_build_tools_are_required_before_any_build(self):
        with tempfile.TemporaryDirectory() as tmp:
            home = Path(tmp)
            with self.assertRaises(ValueError):
                v.find_build_tools(str(home))
            with self.assertRaises(ValueError):
                v.find_build_tools(None)
            newer = home / "build-tools" / "37.0.0"
            newer.mkdir(parents=True)
            for name in v.BUILD_TOOLS_BINARIES:
                (newer / name).write_text("")
            with self.assertRaises(ValueError):  # only 37 present: still an error
                v.find_build_tools(str(home))
            pinned = home / "build-tools" / v.BUILD_TOOLS_VERSION
            pinned.mkdir()
            for name in v.BUILD_TOOLS_BINARIES[:-1]:
                (pinned / name).write_text("")
            with self.assertRaises(ValueError):
                v.find_build_tools(str(home))
            (pinned / v.BUILD_TOOLS_BINARIES[-1]).write_text("")
            self.assertEqual(v.find_build_tools(str(home)), pinned)

    def apk(self, tmp: str, *dexes: str) -> str:
        path = Path(tmp) / "app.apk"
        with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as archive:
            for i, text in enumerate(dexes, start=1):
                archive.writestr(f"classes{i if i > 1 else ''}.dex", b"dex\n\0" + text.encode())
            # Only compiled code counts.
            archive.writestr("assets/notes.txt", "\0".join(sum(v.PATCH_MARKERS.values(), ())))
        return str(path)

    def test_every_patch_must_be_in_the_compiled_code_of_the_apk(self):
        markers = [marker for texts in v.PATCH_MARKERS.values() for marker in texts]
        with tempfile.TemporaryDirectory() as tmp, contextlib.redirect_stdout(io.StringIO()):
            half = len(markers) // 2
            apk = self.apk(tmp, "\0".join(markers[:half]), "\0".join(markers[half:]))
            self.assertEqual(v.main(["x", "apk-patches", apk]), 0)
            for missing in markers:
                with self.subTest(missing=missing):
                    apk = self.apk(tmp, "\0".join(m for m in markers if m != missing))
                    with contextlib.redirect_stderr(io.StringIO()) as err:
                        self.assertEqual(v.main(["x", "apk-patches", apk]), 1)
                    self.assertIn(missing, err.getvalue())
            with contextlib.redirect_stderr(io.StringIO()):
                self.assertEqual(v.main(["x", "apk-patches", self.apk(tmp)]), 1)
                self.assertEqual(v.main(["x", "apk-patches", str(Path(tmp) / "none.apk")]), 1)

    def test_every_patch_has_a_text_that_only_the_patched_code_has(self):
        patches = {}
        for path in (Path(__file__).parents[1] / "patches").glob("*.patch"):
            patches[path.name.rsplit("@", 1)[0]] = path.read_text(encoding="utf-8").splitlines()
        self.assertEqual(set(patches), set(v.PATCH_MARKERS))
        for library, markers in v.PATCH_MARKERS.items():
            for marker in markers:
                with self.subTest(marker=marker):
                    found = [line[0] for line in patches[library] if marker in line]
                    self.assertEqual(found, ["+"])


def fp_colon(fp: str) -> str:
    return ":".join(fp[i : i + 2] for i in range(0, 64, 2))


if __name__ == "__main__":
    unittest.main()
