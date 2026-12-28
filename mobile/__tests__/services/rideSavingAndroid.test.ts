/* eslint-env jest */
/**
 * The real Kotlin on a plain JVM (#973). RideSaving: a ride that is not being saved brings up one
 * notification, and a missing GPS signal or a sleeping phone does not. RideDeliveries: the positions
 * wait on the disk until JS has stored them. RideRevival: a ride without a
 * screen gets a new JS, within the limit, and nothing else does. ErrorRecoveryHandler of expo-updates
 * with our patch: the process of such a ride lives, and in all other cases it is as in the original.
 * It needs `kotlinc`, which the CI runner has; without it the test is skipped, in CI it fails.
 */
import { execFileSync, spawnSync } from 'child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';

const MAIN = join(__dirname, '../../modules/ride-notification/android/src/main');
const OURS = ['RideSaving.kt', 'RideDeliveries.kt', 'RideSavingStart.kt', 'RideRevival.kt'].map((f) => join(MAIN, 'java/com/fourvelo/ridenotification', f));
const inPackage = (name: string, path: string) =>
  join(dirname(require.resolve(`${name}/package.json`, { paths: [__dirname] })), 'android/src/main/java/expo/modules', path);
const RECOVERY = ['ErrorRecoveryHandler.kt', 'ErrorRecoveryDelegate.kt'].map((f) => inPackage('expo-updates', `updates/errorrecovery/${f}`));
const hasKotlin = spawnSync('kotlinc', ['-version']).status === 0;

/** Every package of the stubs in its own file, as Kotlin wants it. */
const stubs = (support: string, out: string) =>
  readFileSync(join(support, 'stubs.kt.txt'), 'utf8').split(/^(?=package )/m).map((part, i) => {
    const file = join(out, `Stubs${i}.kt`);
    writeFileSync(file, part);
    return file;
  });

(hasKotlin || process.env.CI ? test : test.skip).each([
  ['Android notices by itself that a ride is not being saved', 'rideSaving', OURS, 'com.fourvelo.ridenotification.RideSavingTest'],
  ['what a dead JS did not get waits on the disk, encrypted', 'rideSaving', OURS, 'com.fourvelo.ridenotification.RideDeliveriesTest'],
  ['a ride without a screen gets a new JS, once', 'rideSaving', OURS, 'com.fourvelo.ridenotification.RideRevivalTest'],
  ['the last step of expo-updates', 'errorRecovery', RECOVERY, 'expo.modules.updates.errorrecovery.ErrorRecoveryTest'],
])('%s', (_name, dir, sources, main) => {
  const support = join(__dirname, 'support', dir);
  const out = mkdtempSync(join(tmpdir(), 'ride-saving-'));
  try {
    const jar = join(out, 'test.jar');
    execFileSync('kotlinc', [
      ...stubs(support, out), ...sources, join(support, `${main.split('.').pop()}.kt`), '-nowarn', '-include-runtime', '-d', jar,
    ], { stdio: 'pipe' });
    const run = spawnSync('java', ['-cp', jar, `${main}Kt`], { encoding: 'utf8' });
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

test('expo-location hands a delivery to RideSaving at the one place where it goes to JS, and a fault there stops nothing', () => {
  const consumer = readFileSync(inPackage('expo-location', 'location/taskConsumers/LocationTaskConsumer.kt'), 'utf8');
  expect(consumer.replace(/\s+/g, ' ')).toContain(
    'try { onHandedOver?.invoke(data) } ' +
      'catch (e: Throwable) { Log.w(TAG, "Delivery not kept for the ride: ${e.javaClass.simpleName}") } mTask?.execute(data, null, callback)',
  );
  expect(consumer.match(/\.execute\(/g)).toHaveLength(1);
});

test('expo-updates ends the process at one place only, and asks about the ride right before it', () => {
  const handler = readFileSync(RECOVERY[0]!, 'utf8').replace(/\s+/g, ' ');
  expect(handler).toMatch(/Task\.CRASH -> \{ if \(hasToLive\(\)\) \{ [^}]* startOver\(\) return \} [^}]* crash\(\) \}/);
  expect(handler.match(/throwException\(/g)).toHaveLength(1);
  expect(readFileSync(inPackage('expo-updates', 'updates/errorrecovery/ErrorRecovery.kt'), 'utf8')).toContain(
    'var keepProcess: (() -> Boolean)? = null',
  );
});
