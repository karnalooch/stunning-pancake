/* eslint-env jest */
/**
 * The distance and the average start at the first accurate position (#701). The GPS code is
 * real; all places are made up. The server has the same rule: `test_start_fix.py`.
 */
import { resetWorld, world } from './support/gpsWorld';
import type { StoredStats, TrackingStats } from '../../src/services/gpsSyncStorage';
import { countFromStartFix } from '../../src/services/rideStartFix';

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

jest.setTimeout(30_000);

const RIDE = 902;
const START = 1_700_000_000_000;
let now = START;
let m: typeof import('../../src/services/GpsSyncManager');
let mgr: InstanceType<typeof m.GpsSyncManager>;
let stats: TrackingStats;
let metres = 0;

/** A position `north` metres of the start, taken `seconds` after the previous step. */
async function at(seconds: number, north: number, accuracy = 5): Promise<void> {
  now += seconds * 1000;
  const coords = { latitude: 52 + (north / 6371e3) * (180 / Math.PI), longitude: 21, altitude: 100, speed: 1.2, accuracy };
  await world().taskHandler!({ data: { locations: [{ coords, timestamp: now }] } });
}
function read(): TrackingStats {
  mgr.startStatsUpdates();
  return stats;
}
const recorded = () => (JSON.parse(world().mem.get('gps_buffer') ?? '[]') as unknown[]).length;
/** `count` accurate positions, 10 m and 8 s apart, from `north` on. */
async function walk(north: number, count: number, accuracy = 5): Promise<void> {
  for (let i = 1; i <= count; i++) await at(8, north + i * 10, accuracy);
}

beforeEach(async () => {
  resetWorld();
  world().online = false;
  world().serverOwners.set(RIDE, 1);
  now = START;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  jest.spyOn(performance, 'now').mockImplementation(() => now - START);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  jest.resetModules();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  m = require('../../src/services/GpsSyncManager');
  m.setActiveGpsOwner(1);
  mgr = new m.GpsSyncManager('dev', 1);
  mgr.setUpdateCallback((next) => {
    stats = next!;
  });
  await mgr.startTracking(RIDE);
  m.stopGpsBackgroundSync();
});
afterEach(async () => {
  await mgr.stopTracking();
  m.stopGpsBackgroundSync();
  jest.restoreAllMocks();
});

// Ride 162: 37 m of accuracy at 2 s, the next position 48 s later, 12 m away, 5 m of accuracy.
test('a rough first position: counted from the first accurate one, every point is kept', async () => {
  await at(2, 0, 37);
  expect(read().distanceM).toBe(0);
  expect(read().rideWallClockS).toBe(2); // the ride and its time are on from START
  await at(48, 12, 5);
  expect(read().distanceM).toBe(0);
  expect(read().stoppedS).toBe(50); // none of it is moving time
  await walk(12, 3);
  expect(read().distanceM).toBeCloseTo(30, 0);
  expect(read().rideWallClockS).toBe(74);
  expect(read().rideWallClockS! - read().stoppedS!).toBe(24);
  expect(recorded()).toBe(5);
});

test('an accurate first position: nothing of the way is left out', async () => {
  await at(3, 0, 20);
  await walk(0, 3);
  expect(read().distanceM).toBeCloseTo(30, 0);
  expect(read().stoppedS).toBe(3);
});

test('no accurate position for 60 s: the ride is counted from the first one', async () => {
  await at(2, 0, 30);
  await walk(0, 7, 30); // 56 s after the first
  expect(read().distanceM).toBe(0);
  await at(8, 80, 30);
  expect(read().distanceM).toBeCloseTo(80, 0);
  expect(read().stoppedS).toBe(2);
  await walk(80, 2, 30);
  expect(read().distanceM).toBeCloseTo(100, 0);
});

test('an accurate position after those 60 s takes nothing back', async () => {
  await at(2, 0, 30);
  await walk(0, 8, 30);
  await at(8, 90, 5);
  expect(read().distanceM).toBeCloseTo(90, 0);
});

test('STOP before an accurate position: the held way is sent with the ride', async () => {
  await at(2, 0, 30);
  await walk(0, 3, 30);
  world().online = true;
  const result = await mgr.stopTracking();
  expect(result.releasedDistanceM).toBeCloseTo(30, 0);
  expect(world().finalized.get(RIDE)?.distance).toBeCloseTo(30, 0);
});

test('STOP after an accurate position says nothing about a held way', async () => {
  await at(2, 0, 30);
  await at(8, 10);
  await walk(10, 2);
  world().online = true;
  const result = await mgr.stopTracking();
  expect(result.releasedDistanceM).toBeUndefined();
  expect(world().finalized.get(RIDE)?.distance).toBeCloseTo(20, 0);
});

test('a ride begun by an older version goes on as it was', () => {
  const stats = { distanceM: 500 } as StoredStats;
  expect(countFromStartFix(stats, { accuracy_m: 5, timestamp: START / 1000 }, 100)).toBe(stats);
});
