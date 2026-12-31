"""Read-only preflight for isolated real-GPS APK evidence. Never invokes adb."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess

PACKAGE = 'com.sport.athlete.test'
API = 'http://localhost:8000'
TELEMETRY = 'http://localhost:8001'


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def digest(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def verify_metadata(manifest, config, *, source_sha, core_tree, apk_sha, config_sha):
    for value, length in ((source_sha, 40), (core_tree, 40), (apk_sha, 64), (config_sha, 64)):
        require(re.fullmatch(r'[0-9a-f]{%d}' % length, value), 'invalid expected digest')
    expected = dict(sourceHeadSha=source_sha, builtGitSha=source_sha, coreTreeSha=core_tree,
                    apkSha256=apk_sha, resolvedConfigSha256=config_sha, packageId=PACKAGE,
                    buildProfile='pilot-local', isolatedGpsTest=True, updatesEnabled=False,
                    visionFixtures=False, runtimeAcceptance=True, firebaseEnabled=False,
                    e2eAutoLogin=False, apiUrl=API, telemetryUrl=TELEMETRY)
    for key, value in expected.items():
        require(type(manifest.get(key)) is type(value) and manifest[key] == value,
                f'manifest mismatch: {key}')
    require(config.get('name') == '4VELO TEST' and config.get('scheme') == 'fourvelo-test',
            'resolved test identity mismatch')
    require(config.get('android', {}).get('package') == PACKAGE, 'resolved package mismatch')
    require(config.get('updates', {}).get('enabled') is False, 'OTA not disabled')
    extra = config.get('extra', {})
    require(extra.get('isolatedGpsTest') is True, 'missing isolated config flag')
    require(extra.get('EXPO_PUBLIC_API_URL') == API and extra.get('EXPO_PUBLIC_TELEMETRY_URL') == TELEMETRY,
            'resolved endpoint mismatch')
    for key in ('EXPO_PUBLIC_VISION_FIXTURES', 'EXPO_PUBLIC_E2E_AUTO_LOGIN',
                'EXPO_PUBLIC_ENABLE_FIREBASE', 'EXPO_PUBLIC_TELEMETRY_WS_INGEST',
                'EXPO_PUBLIC_SOCIAL_LOGIN',
                'EXPO_PUBLIC_E2E_SKIP_ONBOARDING', 'EXPO_PUBLIC_E2E_GPS_RECOVERY',
                'EXPO_PUBLIC_E2E_GPS_LOST_KEY', 'EXPO_PUBLIC_E2E_GPS_BACKGROUND_PROOF'):
        require(extra.get(key, '') in ('', 'false', '0'), f'forbidden resolved {key}')
    for key in ('EXPO_PUBLIC_E2E_EMAIL', 'EXPO_PUBLIC_E2E_PASSWORD', 'EXPO_PUBLIC_LLM_API_KEY'):
        require(key not in extra, 'forbidden resolved credential field')
    require(not config.get('android', {}).get('googleServicesFile'), 'Firebase config present')
    require(not any('firebase' in str(plugin).lower() for plugin in config.get('plugins', [])),
            'Firebase plugin present')


def verify_apk_tool_output(badging, signing, expected_cert):
    packages = re.findall(r"(?m)^package: name='([^']+)'", badging)
    require(packages == [PACKAGE], 'actual APK package is not the isolated test package')
    certs = re.findall(r'(?mi)^Signer #\d+ certificate SHA-256 digest: ([0-9a-f]{64})\s*$', signing)
    require(re.fullmatch(r'[0-9a-f]{64}', expected_cert), 'invalid expected test signing fingerprint')
    require([c.lower() for c in certs] == [expected_cert], 'APK signer does not match expected test key')


def main():
    p = argparse.ArgumentParser(description=__doc__)
    for arg in ('apk', 'manifest', 'resolved-config', 'aapt', 'apksigner'):
        p.add_argument('--' + arg, required=True, type=Path)
    for arg in ('source-sha', 'core-tree', 'test-cert-sha256'):
        p.add_argument('--' + arg, required=True)
    args = p.parse_args()
    try:
        m = json.loads(args.manifest.read_text(encoding='utf-8-sig'))
        c = json.loads(args.resolved_config.read_text(encoding='utf-8-sig'))
        verify_metadata(m, c, source_sha=args.source_sha, core_tree=args.core_tree,
                        apk_sha=digest(args.apk), config_sha=digest(args.resolved_config))
        badging = subprocess.check_output([str(args.aapt), 'dump', 'badging', str(args.apk)], text=True, stderr=subprocess.PIPE)
        signing = subprocess.check_output([str(args.apksigner), 'verify', '--print-certs', str(args.apk)], text=True, stderr=subprocess.PIPE)
        verify_apk_tool_output(badging, signing, args.test_cert_sha256)
    except (OSError, ValueError, TypeError, AttributeError, subprocess.SubprocessError) as error:
        # Do not echo arbitrary subprocess output, config contents or secrets.
        print('BLOCKED: isolated APK evidence failed:', type(error).__name__)
        return 1
    print('PASS: isolated test APK identity and declared evidence; no device action performed')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
