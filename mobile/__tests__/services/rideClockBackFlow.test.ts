/* eslint-env jest */
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories load the shared world lazily */
/**
 * A phone clock set back during a ride (#772): the ride's own time, its pauses and stops, the
 * counter on the screen, the end. The GPS code is real; the server and the phone are those of
 * support/gpsWorld. A clock is set back with jest.setSystemTime: the clock nobody can set goes on.
 */
import { resetWorld, world } from './support/gpsWorld';

jest.mock('../../src/services/gpsBackgroundProofLogging', () => ({
  isGpsBackgroundProofEnabled: () => false,
  logGpsBackgroundProof: () => undefined,
}));
jest.mock('@react-native-community/netinfo', () => require('./support/gpsWorld').factories.netInfo());
jest.mock('expo-location', () => require('./support/gpsWorld').factories.location());
jest.mock('expo-task-manager', () => require('./support/gpsWorld').factories.taskManager());
jest.mock('../../src/services/FirebaseService', () => ({
  firebaseCapture: jest.fn(),
  setAnalyticsEvent: jest.fn(),
}));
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

const A = 901;
const S = 1_000;
const HOUR = 3600;

type Mgr = typeof import('../../src/services/GpsSyncManager');
let m: Mgr;
let ride: InstanceType<Mgr['GpsSyncManager']>;
let shown: import('../../src/services/GpsSyncManager').TrackingStats;

const settle = async () => {
  for (let i = 0; i < 60; i += 1) await new Promise((r) => setImmediate(r));
};
async function pass(seconds: number): Promise<void> {
  for (let i = 0; i < seconds; i += 1) {
    await settle();
    jest.advanceTimersByTime(S);
  }
  await settle();
}

/** A new process: its memory is lost, the store is not. */
function startProcess(): void {
  m?.stopGpsBackgroundSync();
  const now = Date.now();
  jest.clearAllTimers();
  jest.setSystemTime(now + 5 * S);
  jest.resetModules();
  world().taskHandler = null;
  world().deliveryTask = null;
  const { AppState } = require('react-native') as typeof import('react-native');
  (AppState as unknown as { currentState: string }).currentState = 'active';
  const owner = require('../../src/services/gpsOwner') as typeof import('../../src/services/gpsOwner');
  m = require('../../src/services/GpsSyncManager') as Mgr;
  owner.noteScreensDecideAccount();
  m.setActiveGpsOwner(1);
  ride = new m.GpsSyncManager('dev', 1);
  ride.setUpdateCallback((next) => {
    shown = next!;
  });
}

const setBack = (seconds: number) => jest.setSystemTime(Date.now() - seconds * S);

async function go(...list: number[]): Promise<void> {
  for (const metres of list) {
    jest.advanceTimersByTime(S);
    await world().taskHandler!({
      data: {
        locations: [{
          coords: { latitude: 52 + metres / 111_195, longitude: 21, altitude: 100, speed: 5, accuracy: 5 },
          timestamp: Date.now(),
        }],
      },
    });
    await settle();
  }
}

/** What the ride screen shows now. */
function screen() {
  ride.startStatsUpdates();
  return shown;
}
const stored = () => JSON.parse(world().mem.get('current_stats') ?? '{}') as { stoppedS?: number };
const pending = () =>
  JSON.parse(world().mem.get('pending_finalizations') ?? '[]') as Array<{
    activity_id: number;
    end_time?: string;
    ride_seconds?: number;
  }>;

async function stop() {
  let result: Awaited<ReturnType<typeof ride.stopTracking>> | undefined;
  void ride.stopTracking().then((r) => (result = r));
  for (let i = 0; i < 20 && !result; i += 1) {
    await settle();
    if (!result) jest.advanceTimersByTime(100);
  }
  expect(result).toBeDefined();
  return result!;
}

/** A ride of about 9 s, then the clock set back an hour, then about 9 s more. */
async function ridenThenSetBack(): Promise<void> {
  await go(0, 5, 10, 15, 20);
  setBack(HOUR);
  await go(25, 30, 35, 40, 45, 50);
}

beforeEach(async () => {
  jest.useFakeTimers({ now: new Date('2026-12-21T10:00:00Z'), doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  resetWorld();
  world().online = false;
  world().serverOwners.set(A, 1);
  startProcess();
  await ride.startTracking(A);
});
afterEach(() => {
  m.stopGpsBackgroundSync();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('the counter and the stops after a clock set back', () => {
  test('the counter on the screen goes on from where it was: no jump, no stop', async () => {
    await go(0, 5, 10);
    const before = screen().rideWallClockS!;
    setBack(HOUR);
    await pass(10);
    const after = screen().rideWallClockS!;
    expect(after - before).toBeGreaterThanOrEqual(9);
    expect(after - before).toBeLessThanOrEqual(12);
  });

  test('standing after the set-back counts as standing on the clock of the ride, not the phone clock (stops)', async () => {
    await go(0, 5, 10);
    setBack(HOUR);
    await go(15, 20, 25);
    await pass(40);
    const s = screen();
    expect(s.stoppedS!).toBeGreaterThanOrEqual(35);
    expect(s.stoppedS!).toBeLessThanOrEqual(45);
  });

  test('a pause after the set-back keeps only the stop of the ride, not the hour (B1)', async () => {
    await ridenThenSetBack();
    await ride.pauseTracking();
    expect(stored().stoppedS ?? 0).toBeLessThan(30);
    const s = screen();
    expect(s.stoppedS!).toBeLessThan(30);
    expect(s.rideWallClockS!).toBeLessThan(60);
  });

  test('a pause after the set-back with standing still: the stop is about as long as the standing', async () => {
    await ridenThenSetBack();
    await pass(20);
    await ride.pauseTracking();
    expect(stored().stoppedS!).toBeGreaterThanOrEqual(15);
    expect(stored().stoppedS!).toBeLessThanOrEqual(25);
  });

  test('sign-out after the set-back, then the same account again: the stop is not the hour (B1)', async () => {
    await ridenThenSetBack();
    m.setActiveGpsOwner(null);
    await settle();
    expect(m.getOpenRideState()).toBe('paused');
    await pass(5);
    m.setActiveGpsOwner(1);
    await ride.resumeTracking();
    expect(stored().stoppedS ?? 0).toBeLessThan(30);
    expect(screen().stoppedS!).toBeLessThan(30);
  });

  test('resuming after a pause that began after the set-back: the pause is its own length, the ride time goes on', async () => {
    await ridenThenSetBack();
    const before = screen().rideWallClockS!;
    await ride.pauseTracking();
    await pass(30);
    await ride.resumeTracking();
    await go(55, 60, 65);
    const after = screen().rideWallClockS!;
    expect(after).toBeGreaterThanOrEqual(before);
    expect(after - before).toBeLessThan(15);
  });
});

describe('the end after a clock set back', () => {
  test('STOP records the ride time and an end that is not before the start', async () => {
    await ridenThenSetBack();
    const result = await stop();
    expect(result.rideSeconds).toBeGreaterThanOrEqual(10);
    expect(result.rideSeconds).toBeLessThanOrEqual(30);
    const [end] = pending();
    expect(end?.end_time).toBeDefined();
    const startedAt = new Date('2026-12-21T10:00:00Z').getTime();
    expect(new Date(end!.end_time!).getTime()).toBeGreaterThanOrEqual(startedAt);
    expect(end!.ride_seconds).toBe(result.rideSeconds);
  });

  test('the stops that STOP records are not more than the ride', async () => {
    await ridenThenSetBack();
    await pass(10);
    const result = await stop();
    expect(result.stoppedSeconds ?? 0).toBeLessThanOrEqual(result.rideSeconds!);
  });

  test('STOP pressed a pause after the set-back: the ride time is that of the pause', async () => {
    await ridenThenSetBack();
    await ride.pauseTracking();
    const paused = screen().rideWallClockS!;
    await pass(20);
    const result = await stop();
    expect(Math.abs(result.rideSeconds! - paused)).toBeLessThanOrEqual(2);
  });

  test('a ride left open by a process that died, without the native clock: ended on the phone, the ride time is not negative', async () => {
    await ridenThenSetBack();
    startProcess();
    await pass(3);
    await m.endOpenRideOnPhone();
    const [end] = pending();
    expect(end?.activity_id).toBe(A);
    // Another run without the native clock has only the phone clock: the end may be before the
    // start (the server clamps it), but the seconds are a number that is not negative.
    expect(end!.ride_seconds ?? 0).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(end!.ride_seconds ?? 0)).toBe(true);
  });

  test('END without the ride screens, in the same run: the end is on the clock of the ride', async () => {
    await ridenThenSetBack();
    await m.endOpenRideOnPhone();
    const [end] = pending();
    const startedAt = new Date('2026-12-21T10:00:00Z').getTime();
    expect(new Date(end!.end_time!).getTime()).toBeGreaterThanOrEqual(startedAt);
    expect(end!.ride_seconds!).toBeGreaterThanOrEqual(10);
    expect(end!.ride_seconds!).toBeLessThanOrEqual(30);
  });

  test('a ride never stopped, then another one starts: the first is ended at the moment recording ceased, on its own clock', async () => {
    world().serverOwners.set(902, 1);
    await ridenThenSetBack();
    await ride.startTracking(902);
    const first = pending().find((p) => p.activity_id === A);
    const startedAt = new Date('2026-12-21T10:00:00Z').getTime();
    expect(new Date(first!.end_time!).getTime()).toBeGreaterThanOrEqual(startedAt);
    expect(first!.ride_seconds!).toBeGreaterThanOrEqual(10);
    expect(first!.ride_seconds!).toBeLessThanOrEqual(30);
  });

  test('a ride suspended by sign-out and left open: ended on the phone at the moment it was suspended', async () => {
    await ridenThenSetBack();
    m.setActiveGpsOwner(null);
    await settle();
    await pass(30);
    startProcess();
    await m.endOpenRideOnPhone();
    const [end] = pending();
    expect(end?.ride_seconds ?? 0).toBeGreaterThan(5);
    expect(end?.ride_seconds ?? 0).toBeLessThan(40);
  });
});
