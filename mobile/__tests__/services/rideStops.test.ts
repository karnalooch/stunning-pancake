/* eslint-env jest */
/**
 * Standing without a pause does not count in the average speed (item 141); the distance and
 * the ride time stay as they are. The GPS code is real; all places are made up.
 */
import { resetWorld, world } from './support/gpsWorld';
import type { StoredStats, TrackingState, TrackingStats } from '../../src/services/gpsSyncStorage';
import { isStop, openStopS } from '../../src/services/rideStops';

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

const RIDE = 901;
const START = 1_700_000_000_000;
let now = START;
let m: typeof import('../../src/services/GpsSyncManager');
let mgr: InstanceType<typeof m.GpsSyncManager>;
let stats: TrackingStats;
let metres = 0;

/** A position `north` metres of the start, taken and delivered now. */
async function at(north: number, speed: number): Promise<void> {
  const coords = { latitude: 52 + (north / 6371e3) * (180 / Math.PI), longitude: 21, altitude: 100, speed, accuracy: 5 };
  await world().taskHandler!({ data: { locations: [{ coords, timestamp: now }] } });
}
/** 5 m each second. */
async function ride(seconds: number): Promise<void> {
  for (let i = 0; i < seconds; i++) {
    now += 1000;
    metres += 5;
    await at(metres, 5);
  }
}
/** A standing phone says nothing. */
function stand(seconds: number): void {
  now += seconds * 1000;
}
function read(): TrackingStats {
  mgr.startStatsUpdates();
  return stats;
}
const movingS = () => read().rideWallClockS! - read().stoppedS!;
const average = () => (read().distanceM / movingS()) * 3.6;

beforeEach(async () => {
  resetWorld();
  world().online = false;
  world().serverOwners.set(RIDE, 1);
  now = START;
  metres = 0;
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
  await at(0, 0);
});
afterEach(async () => {
  await mgr.stopTracking();
  m.stopGpsBackgroundSync();
  jest.restoreAllMocks();
});

test('5 minutes at the lights without a pause: the average stays, distance and ride time are whole', async () => {
  await ride(120);
  const before = { average: average(), distanceM: read().distanceM, elapsedS: read().rideWallClockS! };
  expect(before.average).toBeCloseTo(18, 0);
  stand(150);
  // Still standing, nothing has arrived yet.
  expect(average()).toBeCloseTo(before.average, 1);
  expect(read().distanceM).toBe(before.distanceM);
  stand(150);
  await ride(1);
  expect(average()).toBeCloseTo(before.average, 0);
  await ride(59);
  expect(average()).toBeCloseTo(18, 0);
  expect(read().rideWallClockS).toBe(before.elapsedS + 360);
  expect(read().distanceM).toBeCloseTo(before.distanceM + 300, 0);
  expect(read().stoppedS).toBeCloseTo(301, 0);
  expect(read().unrecordedM).toBe(0);
});

test('a standing phone that still reports its place now and then', async () => {
  await ride(120);
  for (let i = 0; i < 20; i++) {
    stand(15);
    await at(metres + (i % 2 ? 1 : 3), 0);
  }
  expect(read().stoppedS).toBe(300);
});

test('slow riding and the usual time between two positions are not a stop', async () => {
  await ride(30);
  for (let i = 0; i < 10; i++) {
    stand(12);
    metres += 12; // 1 m/s
    await at(metres, 1);
  }
  stand(9);
  expect(read().stoppedS).toBe(0);
});

test('a stop before a pause is kept, and the pause itself is not counted as a stop', async () => {
  await ride(120);
  stand(100);
  await mgr.pauseTracking();
  stand(600);
  expect(read().stoppedS).toBe(100);
  expect(movingS()).toBe(120);
  await mgr.resumeTracking();
  m.stopGpsBackgroundSync();
  await ride(60);
  expect(read().stoppedS).toBe(100);
  expect(read().rideWallClockS).toBe(280);
});

test('STOP after standing without a pause: the summary gets the stop too', async () => {
  await ride(120);
  stand(300);
  const result = await mgr.stopTracking();
  expect(result.stoppedSeconds).toBe(300);
  expect(result.rideSeconds).toBe(420);
});

test('the limits: slower than 0.7 m/s is standing, from 10 s on', () => {
  expect(isStop(7, 10)).toBe(false); // exactly 0.7 m/s
  expect(isStop(6.9, 10)).toBe(true);
  expect(isStop(7.1, 10)).toBe(false);
  expect(isStop(0, 10)).toBe(true);
  expect(isStop(0, 9.999)).toBe(false);
});

test('a stop still going on: from 10 s, and in a pause only up to it', () => {
  const stats = { countedAtMs: START } as StoredStats;
  const riding = { isPaused: false, pausedAtMs: null } as TrackingState;
  const paused = { isPaused: true, pausedAtMs: START + 40_000 } as TrackingState;
  expect(openStopS(stats, riding, START + 9_999)).toBe(0);
  expect(openStopS(stats, riding, START + 10_000)).toBe(10);
  expect(openStopS(stats, paused, START + 600_000)).toBe(40);
});

test('a slow gap is still a gap, not a stop as well', async () => {
  await ride(120);
  stand(300);
  metres += 100; // 0.33 m/s on the straight line, but more than the error: not recorded
  await at(metres, 1);
  expect(read().unrecordedM).toBeGreaterThan(90);
  expect(read().stoppedS).toBe(0);
});

test('the point after the clock was set back tells no stop', async () => {
  await ride(60);
  stand(300);
  const setBackS = 3600;
  // Three positions in order, in two deliveries at least 1 s apart: the third is recorded.
  for (let i = 0; i < 3; i++) {
    now += 1000;
    const coords = { latitude: 52 + ((metres + i) / 6371e3) * (180 / Math.PI), longitude: 21, altitude: 100, speed: 1, accuracy: 5 };
    jest.mocked(Date.now).mockImplementation(() => now - setBackS * 1000);
    await world().taskHandler!({ data: { locations: [{ coords, timestamp: now - setBackS * 1000 }] } });
  }
  const times = (JSON.parse(world().mem.get('gps_buffer')!) as { timestamp: number }[]).map((p) => p.timestamp);
  expect(times).toHaveLength(62); // the start, 60 of the ride, and the one after the set-back
  expect(times.at(-1)! - times.at(-2)!).toBeGreaterThan(290);
  expect(read().stoppedS).toBe(0);
});

test('a gap in the recording is told apart, not counted as a stop as well', async () => {
  await ride(120);
  stand(300);
  metres += 1500;
  await at(metres, 5);
  expect(read().unrecordedS).toBeCloseTo(300, 0);
  expect(read().stoppedS).toBe(0);
});
