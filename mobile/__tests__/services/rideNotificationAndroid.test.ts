/* eslint-env jest */
/**
 * The real RideNotification.kt with a fake Android around it, on a plain JVM (#576):
 * nothing is left in the notification shade, whenever the GPS service ends.
 * It needs `kotlinc`, which the CI runner has; without it the test is skipped, in CI it fails.
 */
import { execFileSync, spawnSync } from 'child_process';
import { mkdtempSync, readdirSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

const SOURCE = '../../modules/ride-notification/android/src/main/java/com/fourvelo/ridenotification/RideNotification.kt';
const hasKotlin = spawnSync('kotlinc', ['-version']).status === 0;

(hasKotlin || process.env.CI ? test : test.skip)('no notification outlives the GPS service', () => {
  const out = mkdtempSync(join(tmpdir(), 'ride-notification-'));
  try {
    const fakes = join(__dirname, 'support/rideNotification');
    const jar = join(out, 'test.jar');
    execFileSync('kotlinc', [
      join(__dirname, SOURCE),
      ...readdirSync(fakes).map((file) => join(fakes, file)),
      '-nowarn', '-include-runtime', '-d', jar,
    ]);
    const run = spawnSync('java', ['-cp', jar, 'com.fourvelo.ridenotification.RideNotificationTestKt'], {
      encoding: 'utf8',
    });
    expect(`${run.stdout}${run.stderr}`.trim()).toBe('ok');
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}, 180_000);
