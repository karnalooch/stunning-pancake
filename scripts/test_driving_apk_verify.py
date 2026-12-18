import unittest

import driving_apk_verify as v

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


if __name__ == "__main__":
    unittest.main()
