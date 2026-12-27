/* eslint-env jest */
/**
 * The real RideSaving.kt and RideSavingStart.kt on a plain JVM (#973): a ride that is not being saved brings up one
 * notification, and a missing GPS signal or a sleeping phone does not.
 * It needs `kotlinc`, which the CI runner has; without it the test is skipped, in CI it fails.
 */
import { execFileSync, spawnSync } from 'child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';

const SUPPORT = join(__dirname, 'support/rideSaving');
const MAIN = join(__dirname, '../../modules/ride-notification/android/src/main');
const SOURCES = ['RideSaving.kt', 'RideSavingStart.kt'].map((f) => join(MAIN, 'java/com/fourvelo/ridenotification', f));
const hasKotlin = spawnSync('kotlinc', ['-version']).status === 0;

/** Every package of the stubs in its own file, as Kotlin wants it. */
const stubs = (out: string) =>
  readFileSync(join(SUPPORT, 'stubs.kt.txt'), 'utf8').split(/^(?=package )/m).map((part, i) => {
    const file = join(out, `Stubs${i}.kt`);
    writeFileSync(file, part);
    return file;
  });

(hasKotlin || process.env.CI ? test : test.skip)('Android notices by itself that a ride is not being saved', () => {
  const out = mkdtempSync(join(tmpdir(), 'ride-saving-'));
  try {
    const jar = join(out, 'test.jar');
    execFileSync('kotlinc', [
      ...stubs(out), ...SOURCES, join(SUPPORT, 'RideSavingTest.kt'), '-nowarn', '-include-runtime', '-d', jar,
    ], { stdio: 'pipe' });
    const run = spawnSync('java', ['-cp', jar, 'com.fourvelo.ridenotification.RideSavingTestKt'], { encoding: 'utf8' });
    expect(`${run.stdout}${run.stderr}`.trim()).toBe('ok');
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}, 180_000);

test('Android makes RideSavingStart in every process, for this app only', () => {
  const manifest = readFileSync(join(MAIN, 'AndroidManifest.xml'), 'utf8');
  expect(manifest.match(/<provider[^>]*>/)?.[0].replace(/\s+/g, ' ')).toBe(
    '<provider android:name="com.fourvelo.ridenotification.RideSavingStart" ' +
      'android:authorities="${applicationId}.ridesaving" android:exported="false" />',
  );
});

test('expo-location numbers a delivery at the one place where it goes to JS, and a fault there stops nothing', () => {
  const dir = dirname(require.resolve('expo-location/package.json', { paths: [__dirname] }));
  const consumer = readFileSync(
    join(dir, 'android/src/main/java/expo/modules/location/taskConsumers/LocationTaskConsumer.kt'),
    'utf8',
  );
  expect(consumer.replace(/\s+/g, ' ')).toContain(
    'try { onHandedOver?.invoke()?.let { data.putDouble("delivery", it.toDouble()) } } ' +
      'catch (e: Throwable) { Log.w(TAG, "Delivery without a number", e) } mTask?.execute(data, null, callback)',
  );
  expect(consumer.match(/\.execute\(/g)).toHaveLength(1);
});
