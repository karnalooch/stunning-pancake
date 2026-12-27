/* eslint-env jest */
/**
 * The real RideSaving.kt on a plain JVM (#973): a ride that is not being saved brings up one
 * notification, and a missing GPS signal or a sleeping phone does not.
 * It needs `kotlinc`, which the CI runner has; without it the test is skipped, in CI it fails.
 */
import { execFileSync, spawnSync } from 'child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';

const SUPPORT = join(__dirname, 'support/rideSaving');
const SOURCE = '../../modules/ride-notification/android/src/main/java/com/fourvelo/ridenotification/RideSaving.kt';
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
      ...stubs(out), join(__dirname, SOURCE), join(SUPPORT, 'RideSavingTest.kt'), '-nowarn', '-include-runtime', '-d', jar,
    ], { stdio: 'pipe' });
    const run = spawnSync('java', ['-cp', jar, 'com.fourvelo.ridenotification.RideSavingTestKt'], { encoding: 'utf8' });
    expect(`${run.stdout}${run.stderr}`.trim()).toBe('ok');
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}, 180_000);

test('expo-location tells it at the one place where positions go to JS', () => {
  const dir = dirname(require.resolve('expo-location/package.json', { paths: [__dirname] }));
  const consumer = readFileSync(
    join(dir, 'android/src/main/java/expo/modules/location/taskConsumers/LocationTaskConsumer.kt'),
    'utf8',
  );
  expect(consumer.match(/onHandedOver\?\.invoke\(\)\s+mTask\?\.execute\(data, null, callback\)/g)).toHaveLength(1);
  expect(consumer.match(/\.execute\(/g)).toHaveLength(1);
});
