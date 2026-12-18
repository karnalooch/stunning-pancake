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
