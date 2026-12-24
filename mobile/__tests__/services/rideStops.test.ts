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
async function at(north: number, speed: number, accuracy = 5): Promise<void> {
  const coords = { latitude: 52 + (north / 6371e3) * (180 / Math.PI), longitude: 21, altitude: 100, speed, accuracy };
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
const average = () => ((read().distanceM - read().stoppedM!) / movingS()) * 3.6;
/** `seconds` later, `way` metres further. */
async function move(way: number, seconds: number, accuracy = 5): Promise<void> {
  now += seconds * 1000;
  metres += way;
  await at(metres, way / seconds, accuracy);
}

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
  // The start case brings its own first position.
  if (!expect.getState().currentTestName!.startsWith('start:')) await at(0, 0);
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
  // Only the 5 m of the segment that held the stop.
  expect(read().stoppedM).toBeCloseTo(5, 0);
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
  expect(result.stoppedMeters).toBe(0);
  expect(result.rideSeconds).toBe(420);
});

test('the limits: slower than 0.7 m/s is standing, from 10 s on', () => {
  expect(isStop(7, 10)).toBe(false); // exactly 0.7 m/s
  expect(isStop(6.9, 10)).toBe(true);
  expect(isStop(7.1, 10)).toBe(false);
  expect(isStop(0, 10)).toBe(true);
  expect(isStop(0, 9.999)).toBe(false);
});

test('a stop still going on: from 15 s, and in a pause only up to it', () => {
  const stats = { countedAtMs: START } as StoredStats;
  const riding = { isPaused: false, pausedAtMs: null } as TrackingState;
  const paused = { isPaused: true, pausedAtMs: START + 40_000 } as TrackingState;
  expect(openStopS(stats, riding, START + 14_999)).toBe(0);
  expect(openStopS(stats, riding, START + 15_000)).toBe(15);
  expect(openStopS(stats, paused, START + 600_000)).toBe(40);
});

test('a slow gap is still a gap, not a stop as well', async () => {
  await ride(120);
  stand(300);
  metres += 100; // 0.33 m/s on the straight line, but more than the error: not recorded
  await at(metres, 1);
  // The first position after a gap waits for the next one (#876).
  await ride(1);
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
  await ride(1);
  expect(read().unrecordedS).toBeCloseTo(300, 0);
  expect(read().stoppedS).toBe(0);
});

// Ride 162 on 0.3.18, rebuilt from its totals: 13 slow segments of 372 s and 136 m, the rest
// 612 m in 504 s. The screen showed 5.34 km/h; without the way of the stops it is 4.37.
test('ride 162: a walk loses the way of its stops together with their time', async () => {
  for (let i = 0; i < 60; i++) {
    await move(10.2, 8.4);
    if (i % 5 === 4) await move(10.2, 28); // 12 slow segments
  }
  await move(13.6, 36);
  expect(read().distanceM).toBeCloseTo(748, -1);
  expect(read().stoppedS).toBeCloseTo(372, 0);
  expect(read().stoppedM).toBeCloseTo(136, -1);
  expect(average()).toBeCloseTo(4.37, 1);
  expect((read().distanceM / movingS()) * 3.6).toBeCloseTo(5.34, 1);
});

// The first position of that ride: 37 m of error, the next one 48.5 s later and 12 m away.
test('start: an inaccurate first position leaves no way without its time', async () => {
  now += 2_400;
  await at(0, 0, 37);
  await move(12, 48.5, 4.7);
  // Counted from the second position (#701, rideStartFix.ts): no way before it, and none of the
  // 50.9 s since START, in whole seconds, is moving time.
  expect(read().distanceM).toBe(0);
  expect(read().stoppedM).toBe(0);
  expect(read().stoppedS).toBe(50);
  await move(7, 6);
  // 7 m in 6 s, as walked; it was 9.1 km/h, then 3.4 with the wait from START in it.
  expect(read().distanceM).toBeCloseTo(7, 1);
  expect(average()).toBeCloseTo(4.2, 1);
});

test('walking with a position every 14 s: the silence in between is not taken off', async () => {
  for (let i = 0; i < 10; i++) await move(10, 14);
  const before = average();
  stand(14);
  expect(read().stoppedS).toBe(0);
  now -= 14_000;
  await move(10, 14);
  expect(average()).toBeCloseTo(before, 1);
});

test('STOP gives the summary the way counted while standing', async () => {
  await ride(60);
  await move(10, 40);
  const result = await mgr.stopTracking();
  expect(result.stoppedMeters).toBeCloseTo(10, 0);
  expect(result.stoppedSeconds).toBeCloseTo(40, 0);
});

test('after a restart the way of the stops is read back; a damaged one counts as none', async () => {
  await ride(60);
  await move(10, 40);
  const reopened = new m.GpsSyncManager('dev', 1);
  reopened.setUpdateCallback((next) => {
    stats = next!;
  });
  reopened.startStatsUpdates();
  expect(stats.stoppedM).toBeCloseTo(10, 0);
  // NaN is written to the store as null.
  const stored = JSON.parse(world().mem.get('current_stats')!) as object;
  world().mem.set('current_stats', JSON.stringify({ ...stored, stoppedM: NaN }));
  reopened.startStatsUpdates();
  expect(stats.stoppedM).toBe(0);
  await move(10, 40);
  expect(read().stoppedM).toBeCloseTo(10, 0);
});

test('a pause after a silence of 10 to 15 s keeps no stop', async () => {
  await ride(60);
  stand(14);
  await mgr.pauseTracking();
  expect(read().stoppedS).toBe(0);
  expect(movingS()).toBe(74);
});
