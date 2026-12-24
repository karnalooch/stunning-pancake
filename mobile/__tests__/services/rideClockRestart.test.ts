/* eslint-env jest */
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories load the shared world lazily */
/**
 * The phone restarts during a ride and its clock is set back (#875). The time ridden before the
 * restart must not be lost and the end must not come before the start. What is counted is never
 * more than what really passed.
 *
 * `performance.now()` of the fake timers is the real time here: nobody sets it, and a restart of
 * the phone or of the app does not touch it. The clock of the phone's boot is told apart from it.
 */
import { resetWorld, world } from './support/gpsWorld';

/** The clock since the phone was started; `fails` tells which of its readings do not work. */
const mockBoot = { offsetMs: 0, reads: 0, fails: (_read: number): boolean => false };
jest.mock('expo', () => ({
  ...jest.requireActual('expo'),
  requireOptionalNativeModule: (name: string) =>
    name === 'RideNotification'
      ? {
          elapsedRealtimeMs: () => {
            mockBoot.reads += 1;
            if (mockBoot.fails(mockBoot.reads)) throw new Error('native');
            return performance.now() + mockBoot.offsetMs;
          },
        }
      : null,
}));
/** While `closed`, the store has to be opened first, and that waits for `gate`. */
const mockStore: { closed: boolean; gate: Promise<void> | null } = { closed: false, gate: null };
jest.mock('../../src/services/gpsEncryptedStorage', () => {
  const real = require('./support/gpsWorld').factories.encryptedStorage();
  return {
    ...real,
    getGpsStorage: () => (mockStore.closed ? null : real.getGpsStorage()),
    initializeGpsStorage: async () => {
      if (mockStore.gate) await mockStore.gate;
      return real.initializeGpsStorage();
    },
  };
});
jest.mock('@react-native-community/netinfo', () => require('./support/gpsWorld').factories.netInfo());
jest.mock('expo-location', () => require('./support/gpsWorld').factories.location());
jest.mock('expo-task-manager', () => require('./support/gpsWorld').factories.taskManager());
jest.mock('../../src/services/gpsBackgroundProofLogging', () => ({
  isGpsBackgroundProofEnabled: () => false,
  logGpsBackgroundProof: () => undefined,
}));
jest.mock('../../src/services/FirebaseService', () => ({ firebaseCapture: () => undefined, setAnalyticsEvent: () => undefined }));
jest.mock('../../src/services/gpsLocalExport', () => ({ saveLocalRideSnapshot: async () => null }));
jest.mock('../../src/services/gpsWsIngest', () => ({ WS_INGEST_ENABLED: false, postTelemetryBatchViaWs: async () => null }));
jest.mock('../../src/services/gpsTelemetryUrl', () => ({ TELEMETRY_URL: 'http://telemetry.test' }));
jest.mock('../../src/services/gpsFinalization', () => require('./support/gpsWorld').factories.finalization());
jest.mock('../../src/services/apiClient', () => require('./support/gpsWorld').factories.apiClient());
jest.mock('axios', () => require('./support/gpsWorld').factories.axios());

jest.setTimeout(30_000);

const RIDE = 901;
const NEXT = 902;
const S = 1_000;
const HOUR = 3600;
const STARTED = Date.parse('2026-12-21T10:00:00Z');

type Mgr = typeof import('../../src/services/GpsSyncManager');
let m: Mgr;
let ride: InstanceType<Mgr['GpsSyncManager']>;
let shown: import('../../src/services/GpsSyncManager').TrackingStats | null = null;
let realStart = 0;
let metres = 0;

const settle = async () => {
  for (let i = 0; i < 30; i += 1) await new Promise((r) => setImmediate(r));
};
/** Seconds that really passed since the start of the ride. */
const reallyPassed = () => (performance.now() - realStart) / S;
const setClockBack = (seconds: number) => jest.setSystemTime(Date.now() - seconds * S);
const setUptime = (seconds: number) => {
  mockBoot.offsetMs = seconds * S - performance.now();
};
const uptime = () => (performance.now() + mockBoot.offsetMs) / S;

async function pass(seconds: number): Promise<void> {
  jest.advanceTimersByTime(seconds * S);
  await settle();
}

/** A new process. The store is not opened yet. */
function startApp(): void {
  m?.stopGpsBackgroundSync();
  jest.resetModules();
  world().taskHandler = null;
  const { AppState } = require('react-native') as typeof import('react-native');
  (AppState as unknown as { currentState: string }).currentState = 'active';
  const owner = require('../../src/services/gpsOwner') as typeof import('../../src/services/gpsOwner');
  m = require('../../src/services/GpsSyncManager') as Mgr;
  owner.noteScreensDecideAccount();
  m.setActiveGpsOwner(1);
  ride = new m.GpsSyncManager('dev', 1);
}

/** The phone was off for `offS`; the app is started when the phone runs for `uptimeS`. */
function restartPhone({ uptimeS, offS = 20, backS = HOUR }: { uptimeS: number; offS?: number; backS?: number }): void {
  m.stopGpsBackgroundSync();
  jest.advanceTimersByTime((offS + uptimeS) * S);
  setClockBack(backS);
  setUptime(uptimeS);
  startApp();
}
/** What the app does when it is opened: it takes the ride back. */
const openApp = () => m.restoreRideTrackingAfterRelaunch(1);

const position = (at = Date.now()) => ({
  coords: { latitude: 52 + metres / 111_195, longitude: 21, altitude: 100, speed: 5, accuracy: 5 },
  timestamp: at,
});
/** Rides for that many seconds, a position every second. */
async function go(seconds: number): Promise<void> {
  for (let i = 0; i < seconds; i += 1) {
    jest.advanceTimersByTime(S);
    metres += 5;
    await world().taskHandler!({ data: { locations: [position()] } });
    await settle();
  }
}

function onScreen(): number {
  ride.setUpdateCallback((next) => {
    shown = next;
  });
  ride.setUpdateCallback(() => undefined);
  return shown!.rideWallClockS!;
}
const stored = (key: string) => JSON.parse(world().mem.get(key) ?? 'null');
type End = { activity_id: number; end_time: string; ride_seconds: number };
function endOf(id = RIDE): { rideS: number; afterStartS: number } {
  const end = (stored('pending_finalizations') as End[]).find((e) => e.activity_id === id)!;
  return { rideS: end.ride_seconds, afterStartS: (Date.parse(end.end_time) - STARTED) / S };
}
async function stop(): Promise<void> {
  let done = false;
  void ride.stopTracking().then(() => (done = true));
  for (let i = 0; i < 40 && !done; i += 1) {
    await settle();
    if (!done) jest.advanceTimersByTime(500);
  }
  expect(done).toBe(true);
}

async function start(uptimeS: number): Promise<void> {
  setUptime(uptimeS);
  await ride.startTracking(RIDE);
  realStart = performance.now();
}

beforeEach(() => {
  jest.useFakeTimers({ now: STARTED, doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  Object.assign(mockBoot, { offsetMs: 0, reads: 0, fails: () => false });
  Object.assign(mockStore, { closed: false, gate: null });
  metres = 0;
  resetWorld();
  world().online = false;
  world().serverOwners.set(RIDE, 1).set(NEXT, 1);
  startApp();
});
afterEach(() => {
  m.stopGpsBackgroundSync();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('a restart of the phone and its clock set back', () => {
  /** [the phone runs at the start, the phone runs when the app is opened again] */
  const RESTARTS: [string, number, number][] = [
    ['less than at the start of the ride', 5_000, 30],
    ['more than at the start, less than at the last note', 5, 15],
  ];

  test.each(RESTARTS)('the phone runs %s: the time before it and since it count', async (_name, before, after) => {
    await start(before);
    await go(40);
    restartPhone({ uptimeS: after });
    await openApp();
    await go(5);
    await m.endOpenRideOnPhone();
    const { rideS, afterStartS } = endOf();
    expect(rideS).toBeGreaterThanOrEqual(40 + after + 5 - 1);
    expect(rideS).toBeLessThanOrEqual(reallyPassed());
    expect(afterStartS).toBeGreaterThanOrEqual(rideS);
  });

  test.each(RESTARTS)('in a pause, the phone runs %s: the ride goes on from where it was', async (_name, before, after) => {
    await start(before);
    await go(40);
    await ride.pauseTracking();
    restartPhone({ uptimeS: after });
    expect(await openApp()).toBe('paused');
    expect(onScreen()).toBe(40);
    expect(await ride.resumeTracking()).toBe(true);
    await go(10);
    await stop();
    const { rideS, afterStartS } = endOf();
    expect(rideS).toBeGreaterThanOrEqual(49);
    expect(rideS).toBeLessThanOrEqual(51);
    expect(afterStartS).toBeGreaterThanOrEqual(rideS + after - 1);
  });
});

/** Version 0.3.18 kept no clock of the ride: only the phone clock is left. */
describe('a ride without its own clock ends no earlier than it started', () => {
  const ENDS: [string, () => Promise<unknown>][] = [
    ['STOP', () => stop()],
    ['ended after a crash', () => m.endOpenRideOnPhone()],
    ['the next ride takes its place', () => ride.startTracking(NEXT)],
  ];
  test.each(ENDS)('%s', async (_name, end) => {
    await start(5_000);
    world().mem.delete('ride_clock_anchor');
    await go(10);
    setClockBack(HOUR);
    await end();
    expect(endOf()).toEqual({ rideS: 0, afterStartS: 0 });
  });
});
