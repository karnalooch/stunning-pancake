/* eslint-env jest */
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories load the shared world lazily */
/**
 * The same with the clock of the phone's boot (native, #773): it survives a killed app and not a
 * restart of the phone. A phone clock set back during a ride (#772): the ride's own time, its pauses and stops, the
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


/** The native clock: counts on across a killed app (a boot-based reading), starts over after a reboot. */
const mockNative = { offset: 5_000_000 };
jest.mock('../../src/services/monotonicClock', () => ({
  monotonicNowMs: () => mockNative.offset + performance.now(),
  readMonotonic: () => ({ ms: mockNative.offset + performance.now(), sinceBoot: true }),
}));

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
  // No jest.clearAllTimers(): it would also move the monotonic clock, which a real restart does not.
  jest.advanceTimersByTime(5 * S);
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
  mockNative.offset = 5_000_000;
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

const startedAt = new Date('2026-12-21T10:00:00Z').getTime();

describe('with the native clock', () => {
  test('the app is killed after the set-back: the end is still on the clock of the ride, after the start', async () => {
    await ridenThenSetBack();
    startProcess();
    await pass(3);
    await m.endOpenRideOnPhone();
    const [end] = pending();
    expect(new Date(end!.end_time!).getTime()).toBeGreaterThanOrEqual(startedAt);
    expect(end!.ride_seconds!).toBeGreaterThanOrEqual(10);
    expect(end!.ride_seconds!).toBeLessThanOrEqual(40);
  });

  test('the app is killed and the ride goes on: STOP gives the time of the ride, not 0', async () => {
    await ridenThenSetBack();
    startProcess();
    await go(55, 60, 65, 70);
    const result = await stop();
    expect(result.rideSeconds!).toBeGreaterThanOrEqual(14);
    expect(result.rideSeconds!).toBeLessThanOrEqual(45);
    expect(new Date(pending()[0]!.end_time!).getTime()).toBeGreaterThanOrEqual(startedAt);
  });

  test('the phone restarts after the set-back: the clock is the phone clock, nothing is negative or invented', async () => {
    await ridenThenSetBack();
    mockNative.offset = -1_000_000_000;
    startProcess();
    await pass(3);
    const shownNow = screen();
    expect(shownNow.rideWallClockS ?? 0).toBeGreaterThanOrEqual(0);
    await m.endOpenRideOnPhone();
    const [end] = pending();
    expect(end!.ride_seconds ?? 0).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(end!.ride_seconds ?? 0)).toBe(true);
  });

  test('the phone restarts after the set-back (its clock starts lower): the time before it is kept, the end is after the start (#875)', async () => {
    await ridenThenSetBack();
    // The phone runs for 40 s when the app is opened again; the app itself starts for 5 s.
    mockNative.offset = 35_000 - performance.now();
    startProcess();
    await pass(3);
    await m.endOpenRideOnPhone();
    const [end] = pending();
    // About 11 s before the restart, then all the time the phone runs.
    expect(end!.ride_seconds!).toBeGreaterThanOrEqual(11 + 40 + 3 - 2);
    expect(end!.ride_seconds!).toBeLessThanOrEqual(11 + 40 + 3 + 2);
    expect(new Date(end!.end_time!).getTime()).toBeGreaterThanOrEqual(startedAt + end!.ride_seconds! * S);
  });

  test('the phone clock set forward: it is the truth, the ride clock does not hold it back', async () => {
    await go(0, 5, 10);
    jest.setSystemTime(Date.now() + HOUR * S);
    await go(15, 20);
    await m.endOpenRideOnPhone();
    const [end] = pending();
    expect(Math.abs(new Date(end!.end_time!).getTime() - Date.now())).toBeLessThan(5_000);
  });

  test('the phone restarts and the clock was not set back: the ride time is the phone clock time', async () => {
    await go(0, 5, 10, 15, 20);
    mockNative.offset = -1_000_000_000;
    startProcess();
    await pass(10);
    await m.endOpenRideOnPhone();
    const [end] = pending();
    expect(end!.ride_seconds!).toBeGreaterThanOrEqual(10);
    expect(end!.ride_seconds!).toBeLessThanOrEqual(30);
  });

  test('the clock is set back while STOP is being written: the ride time and the end stay on the clock of the ride', async () => {
    await go(0, 5, 10, 15, 20);
    const stopping = ride.stopTracking();
    setBack(HOUR);
    for (let i = 0; i < 20; i += 1) {
      await settle();
      jest.advanceTimersByTime(100);
    }
    const result = await stopping;
    expect(result.rideSeconds!).toBeGreaterThanOrEqual(5);
    expect(result.rideSeconds!).toBeLessThanOrEqual(15);
    expect(new Date(pending()[0]!.end_time!).getTime()).toBeGreaterThanOrEqual(startedAt);
  });
});
