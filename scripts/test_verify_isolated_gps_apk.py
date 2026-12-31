import copy
import unittest
from scripts.verify_isolated_gps_apk import verify_metadata, verify_apk_tool_output, PACKAGE, API, TELEMETRY


class IsolationEvidenceTest(unittest.TestCase):
    def setUp(self):
        self.expected = dict(source_sha='a'*40, core_tree='b'*40, apk_sha='c'*64, config_sha='d'*64)
        self.manifest = dict(sourceHeadSha='a'*40, builtGitSha='a'*40, coreTreeSha='b'*40,
                             apkSha256='c'*64, resolvedConfigSha256='d'*64, packageId=PACKAGE,
                             buildProfile='pilot-local', isolatedGpsTest=True, updatesEnabled=False,
                             visionFixtures=False, runtimeAcceptance=True, firebaseEnabled=False,
                             e2eAutoLogin=False, apiUrl=API, telemetryUrl=TELEMETRY)
        self.config = dict(name='4VELO TEST', scheme='fourvelo-test', android={'package': PACKAGE},
                           updates={'enabled': False}, extra={'isolatedGpsTest': True,
                           'EXPO_PUBLIC_API_URL': API, 'EXPO_PUBLIC_TELEMETRY_URL': TELEMETRY})

    def test_exact_metadata(self):
        verify_metadata(self.manifest, self.config, **self.expected)

    def test_reject_any_manifest_mismatch(self):
        for key in self.manifest:
            with self.subTest(key=key):
                modified = {**self.manifest, key: None}
                with self.assertRaises(ValueError):
                    verify_metadata(modified, self.config, **self.expected)

    def test_reject_actual_config_mismatch(self):
        for section, key, wrong in [('android','package','com.sport.athlete'),
                                    ('updates','enabled',True), ('extra','isolatedGpsTest',False),
                                    ('extra','EXPO_PUBLIC_API_URL','https://production.test'),
                                    ('extra','EXPO_PUBLIC_VISION_FIXTURES','true')]:
            with self.subTest(key=key):
                c = copy.deepcopy(self.config)
                c[section][key] = wrong
                with self.assertRaises(ValueError):
                    verify_metadata(self.manifest, c, **self.expected)

    def test_reject_contradictory_resolved_extra(self):
        for key in ('EXPO_PUBLIC_ENABLE_FIREBASE', 'EXPO_PUBLIC_TELEMETRY_WS_INGEST',
                    'EXPO_PUBLIC_SOCIAL_LOGIN'):
            with self.subTest(key=key):
                c = copy.deepcopy(self.config)
                c['extra'][key] = 'true'
                with self.assertRaises(ValueError):
                    verify_metadata(self.manifest, c, **self.expected)
        for key in ('EXPO_PUBLIC_E2E_EMAIL', 'EXPO_PUBLIC_E2E_PASSWORD', 'EXPO_PUBLIC_LLM_API_KEY'):
            for value in ('', 'false', 'synthetic-value'):
                with self.subTest(key=key):
                    c = copy.deepcopy(self.config)
                    c['extra'][key] = value
                    with self.assertRaises(ValueError):
                        verify_metadata(self.manifest, c, **self.expected)

    def test_actual_package_and_signature(self):
        cert = 'e'*64
        signing = f'Signer #1 certificate SHA-256 digest: {cert}\n'
        verify_apk_tool_output(f"package: name='{PACKAGE}' versionCode='1'", signing, cert)
        with self.assertRaises(ValueError):
            verify_apk_tool_output("package: name='com.sport.athlete'", signing, cert)
        with self.assertRaises(ValueError):
            verify_apk_tool_output(f"package: name='{PACKAGE}'", signing, 'f'*64)
        with self.assertRaises(ValueError):
            verify_apk_tool_output(f"package: name='{PACKAGE}'", signing + signing, cert)


if __name__ == '__main__':
    unittest.main()
