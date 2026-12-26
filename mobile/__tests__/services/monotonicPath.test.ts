/* eslint-env jest */
/**
 * The clock of the gaps counts sleep (#773, #792): through the real path (the location task, the
 * delivery, the filter) the time of a gap after a set-back is the one that really passed, asleep
 * or not. `performance.now` does not count sleep; `monotonicNowMs` does. Going back to it turns
 * these tests red. The GPS code is real; all places are made up.
 */
import { KILLED, resetWorld, world } from './support/gpsWorld';

jest.mock('../../src/services/gpsBackgroundProofLogging', () => ({
  isGpsBackgroundProofEnabled: () => false,
  logGpsBackgroundProof: () => undefined,
}));
jest.mock('@react-native-community/netinfo', () => require('./support/gpsWorld').factories.netInfo());
jest.mock('expo-location', () => require('./support/gpsWorld').factories.location());
jest.mock('expo-task-manager', () => require('./support/gpsWorld').factories.taskManager());
jest.mock('../../src/services/FirebaseService', () => ({ firebaseCapture: jest.fn(), setAnalyticsEvent: jest.fn() }));
jest.mock('../../src/services/gpsLocalExport', () => ({ saveLocalRideSnapshot: async () => null }));
jest.mock('../../src/services/gpsWsIngest', () => ({
  WS_INGEST_ENABLED: false,
  postTelemetryBatchViaWs: async () => null,
}));
jest.mock('../../src/services/gpsTelemetryUrl', () => ({ TELEMETRY_URL: 'http://telemetry.test' }));
jest.mock('../../src/services/gpsEncryptedStorage', () => require('./support/gpsWorld').factories.encryptedStorage());
jest.mock('../../src/services/gpsFinalization', () => require('./support/gpsWorld').factories.finalization());
jest.mock('../../src/services/apiClient', () => require('./support/gpsWorld').factories.apiClient());
jest.mock('axios', () => require('./support/gpsWorld').factories.axios());


/** What the phone has slept since the process began: performance.now() does not count it. */
let slept = 0;
jest.mock('../../src/services/monotonicClock', () => ({
  // The native clock: it counts sleep, so it is the true time since the process began.
  monotonicNowMs: () => (globalThis as unknown as { __trueMonoMs: () => number }).__trueMonoMs(),
  readMonotonic: () => ({ ms: (globalThis as unknown as { __trueMonoMs: () => number }).__trueMonoMs(), sinceBoot: true }),
}));

jest.setTimeout(30_000);

const RIDE = 901;
const START = 1_700_000_000_000;
let now = START;
let ahead = 0;
let born = START;
let m: typeof import('../../src/services/GpsSyncManager');
let gaps: typeof import('../../src/services/rideGaps');
let mgr: InstanceType<typeof m.GpsSyncManager>;

function launch(owner: number | null = 1): void {
  jest.resetModules();
  world().taskHandler = null;
  born = now;
  /* eslint-disable @typescript-eslint/no-require-imports */
  m = require('../../src/services/GpsSyncManager');
  gaps = require('../../src/services/rideGaps');
  /* eslint-enable @typescript-eslint/no-require-imports */
  if (owner != null) m.setActiveGpsOwner(owner);
  mgr = new m.GpsSyncManager('dev', owner);
}
async function position(metres: number, age = 0): Promise<void> {
  const coords = { latitude: 52 + (metres / 6371e3) * (180 / Math.PI), longitude: 21, altitude: 100, speed: 5, accuracy: 5 };
  await world().taskHandler!({ data: { locations: [{ coords, timestamp: now + ahead - age * 1000 }] } });
}
async function go(metres: number, seconds = 1): Promise<void> {
  now += seconds * 1000;
  await position(metres);
}
/** The phone sleeps: true time passes, performance.now() does not move. */
const sleep = (seconds: number) => {
  now += seconds * 1000;
  slept += seconds * 1000;
};
const setBack = (seconds: number) => {
  ahead -= seconds * 1000;
};
type Point = { timestamp: number; segment_break?: boolean };
const buffered = (): Point[] => JSON.parse(world().mem.get('gps_buffer') ?? 'null') ?? [];

beforeEach(() => {
  resetWorld();
  world().online = false;
  world().serverOwners.set(RIDE, 1);
  now = START;
  ahead = 0;
  slept = 0;
  (globalThis as unknown as { __trueMonoMs: () => number }).__trueMonoMs = () => now - born;
  jest.spyOn(Date, 'now').mockImplementation(() => now + ahead);
  jest.spyOn(performance, 'now').mockImplementation(() => now - born - slept);
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  launch();
});
afterEach(() => {
  m.stopGpsBackgroundSync();
  jest.restoreAllMocks();
});

const ride = async () => {
  await mgr.startTracking(RIDE);
  m.stopGpsBackgroundSync();
  now += 1000;
  await go(0);
  await go(10);
};

describe('the time of a gap after a set-back counts sleep', () => {
  test.each([600, 3000])('asleep for %i s, then the clock set back an hour: the gap is the time that passed', async (asleep) => {
    await ride();
    sleep(asleep);
    setBack(3600);
    // The first positions after it are a run in real time, two deliveries: the third is recorded.
    for (const metres of [500, 501, 502, 503]) await go(metres);
    const gap = gaps.getRideGap(RIDE);
    expect(gap?.metres).toBeGreaterThan(400);
    // The run began after the sleep, but the last recorded point is from before it: the gap is
    // from that point to the first recorded one, sleep and all (a few seconds of positions more).
    expect(gap?.seconds).toBeGreaterThanOrEqual(asleep);
    expect(gap?.seconds).toBeLessThan(asleep + 20);
    // The times of the ride keep rising by what passed.
    const times = buffered().map((p) => p.timestamp);
    expect(times.every((t, i) => i === 0 || t > times[i - 1]!)).toBe(true);
    expect(times[times.length - 1]! - times[1]!).toBeGreaterThanOrEqual(asleep);
  });

  test('two deliveries on either side of a sleep are two deliveries: the clock of the delivery is the same one', async () => {
    await ride();
    // A set-back in the middle of a ride that goes on, a sleep between the first deliveries of the run.
    setBack(3600);
    await go(20);
    sleep(300);
    for (const metres of [30, 31, 32, 33]) await go(metres);
    // Not lost whole: the ride goes on after the run, times rising, one gap.
    const points = buffered();
    // The run goes on across the sleep (its own times follow the real time, sleep included), so the
    // first recorded point comes one position earlier than if the delivery clock lost the sleep.
    expect(points).toHaveLength(5);
    expect(points.filter((p) => p.segment_break)).toHaveLength(1);
    const times = points.map((p) => p.timestamp);
    expect(times.every((t, i) => i === 0 || t > times[i - 1]!)).toBe(true);
  });
});
