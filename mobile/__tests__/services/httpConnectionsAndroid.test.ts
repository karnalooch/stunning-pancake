/* eslint-env jest */
/**
 * A connection that died with the network must not take the requests that follow (#649).
 * The real HttpConnections.kt with a fake React Native and OkHttp, on a plain JVM.
 * It needs `kotlinc`, which the CI runner has; without it that test is skipped, in CI it fails.
 */
import { execFileSync, spawnSync } from 'child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

const MODULE = join(__dirname, '../../modules/ride-notification');
const KOTLIN = join(MODULE, 'android/src/main/java/com/fourvelo/ridenotification');
const hasKotlin = spawnSync('kotlinc', ['-version']).status === 0;

(hasKotlin || process.env.CI ? test : test.skip)('every request asks for pings on its connection', () => {
  const out = mkdtempSync(join(tmpdir(), 'http-connections-'));
  try {
    const fakes = join(__dirname, 'support/httpConnections');
    const jar = join(out, 'test.jar');
    execFileSync('kotlinc', [
      join(KOTLIN, 'HttpConnections.kt'),
      ...readdirSync(fakes).map((file) => join(fakes, file)),
      '-nowarn', '-include-runtime', '-d', jar,
    ]);
    const run = spawnSync('java', ['-cp', jar, 'com.fourvelo.ridenotification.HttpConnectionsTestKt'], {
      encoding: 'utf8',
    });
    expect(`${run.stdout}${run.stderr}`.trim()).toBe('0 20000 20000');
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}, 180_000);

test('the app turns it on by itself: no JS code asks for it', () => {
  const { android } = JSON.parse(readFileSync(join(MODULE, 'expo-module.config.json'), 'utf8'));
  expect(android.modules).toContain('com.fourvelo.ridenotification.HttpConnectionsModule');
  expect(readFileSync(join(KOTLIN, 'HttpConnectionsModule.kt'), 'utf8')).toMatch(
    /OnCreate \{ HttpConnections\.closeDeadOnes\(\) \}/,
  );
});
