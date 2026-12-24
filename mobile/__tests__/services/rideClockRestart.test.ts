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

/** The last position was a while ago, so only the button itself can note the time. */
describe('a rider who stands presses a button, then the phone restarts', () => {
  const STOPS: [string, () => Promise<unknown>][] = [
    ['a pause', () => ride.pauseTracking()],
    ['a sign-out', async () => m.setActiveGpsOwner(null)],
  ];
  test.each(STOPS)('%s keeps all the time before it', async (_name, cease) => {
    await start(5_000);
    await go(5);
    await pass(20);
    await cease();
    await settle();
    restartPhone({ uptimeS: 5 });
    expect(await openApp()).toBe('paused');
    await ride.resumeTracking();
    await go(10);
    await stop();
    expect(endOf().rideS).toBeGreaterThanOrEqual(34);
    expect(endOf().rideS).toBeLessThanOrEqual(36);
  });

  test('a resume: the pause before it is not taken from the ride', async () => {
    await start(5_000);
    await go(5);
    await ride.pauseTracking();
    await pass(20);
    await ride.resumeTracking();
    restartPhone({ uptimeS: 5 });
    await openApp();
    await go(10);
    await stop();
    expect(endOf().rideS).toBeGreaterThanOrEqual(5 + 5 + 10 - 1);
    expect(endOf().rideS).toBeLessThanOrEqual(reallyPassed() - 20);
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

describe('what is counted never falls and is never more than what really passed', () => {
  test('the phone runs longer than at the last note: too short, but nothing before the restart is lost', async () => {
    await start(5);
    await go(40);
    restartPhone({ uptimeS: 300 });
    await openApp();
    await go(5);
    await stop();
    // 45 s was the clock of the boot at the last note: this much is not known to be a restart.
    expect(endOf().rideS).toBeGreaterThanOrEqual(40 + 300 - 45 + 5 - 1);
    expect(endOf().rideS).toBeLessThanOrEqual(reallyPassed());
  });

  test('two restarts, the clock set back in each', async () => {
    await start(5_000);
    await go(40);
    restartPhone({ uptimeS: 30 });
    await openApp();
    await go(20);
    restartPhone({ uptimeS: 25 });
    await openApp();
    await go(5);
    await stop();
    expect(endOf().rideS).toBeGreaterThanOrEqual(40 + 30 + 20 + 25 + 5 - 2);
    expect(endOf().rideS).toBeLessThanOrEqual(reallyPassed());
  });

  test('a restart with the right clock: the phone clock is the truth, with the time the phone was off', async () => {
    await start(5_000);
    await go(40);
    restartPhone({ uptimeS: 30, backS: 0 });
    await openApp();
    await go(5);
    await stop();
    expect(Math.abs(endOf().rideS - reallyPassed())).toBeLessThanOrEqual(2);
  });

  test('the clock set forward and then right again leaves no time behind', async () => {
    await start(5_000);
    await go(10);
    setClockBack(-HOUR);
    await go(10);
    expect(onScreen()).toBeGreaterThanOrEqual(HOUR);
    setClockBack(HOUR);
    await go(10);
    await stop();
    expect(endOf().rideS).toBeGreaterThanOrEqual(29);
    expect(endOf().rideS).toBeLessThanOrEqual(31);
  });

  test('a rider who stands gets no positions: the time is noted all the same', async () => {
    await start(5_000);
    await go(10);
    await pass(30);
    await pass(30);
    await pass(30);
    restartPhone({ uptimeS: 20 });
    await openApp();
    expect(onScreen()).toBeGreaterThanOrEqual(10 + 60 + 20);
    expect(onScreen()).toBeLessThanOrEqual(reallyPassed());
  });
});

/**
 * A1: the press is read before the store is opened. A position noted in between is newer than the
 * press; that must not look like a restart, which would add all the time the phone runs.
 */
describe('a position comes between the press and the reading of the clock', () => {
  const ENDS: [string, () => Promise<unknown>][] = [
    ['STOP', () => ride.stopTracking()],
    ['ended after a crash', () => m.endOpenRideOnPhone()],
  ];
  const CLOCKS: [string, number][] = [['set back', HOUR], ['right', 0]];
  test.each(ENDS.flatMap(([name, end]) => CLOCKS.map(([clock, backS]) => [name, clock, end, backS] as const)))(
    '%s, the phone clock is %s: the end is the press',
    async (_name, _clock, end, backS) => {
      await start(5_000);
      await go(20);
      setClockBack(backS);
      let opened = () => undefined as void;
      Object.assign(mockStore, { closed: true, gate: new Promise<void>((resolve) => (opened = resolve)) });
      const ending = end();
      mockStore.gate = null;
      await go(3);
      expect(stored('ride_clock_anchor').last.monoMs / S).toBeCloseTo(uptime(), 0);
      mockStore.closed = false;
      opened();
      for (let i = 0; i < 20; i += 1) {
        await settle();
        jest.advanceTimersByTime(500);
      }
      await ending;
      expect(endOf()).toEqual({ rideS: 20, afterStartS: 20 });
    },
  );

  test('a new process ends the ride: opening the store notes a later reading than the press', async () => {
    await start(5_000);
    await go(20);
    setClockBack(HOUR);
    startApp();
    await m.endOpenRideOnPhone();
    expect(endOf()).toEqual({ rideS: 20, afterStartS: 20 });
  });
});

/** A2: the restart is told by the first note after it, so the opening of the store makes it. */
describe('after a restart the clock of the boot passes the reading of the last note', () => {
  test('in the ride, without a new position: the time on the screen does not fall', async () => {
    await start(60);
    await go(40);
    restartPhone({ uptimeS: 90 });
    await openApp();
    let before = onScreen();
    expect(before).toBeGreaterThanOrEqual(40 + 90 - 1);
    for (let i = 0; i < 25; i += 1) {
      await pass(1);
      expect(onScreen()).toBeGreaterThanOrEqual(before);
      before = onScreen();
    }
    expect(uptime()).toBeGreaterThan(100);
    expect(before).toBeGreaterThanOrEqual(40 + 90 + 25 - 1);
    expect(before).toBeLessThanOrEqual(reallyPassed());
  });

  test('in a pause: the end does not fall and the ride time stays', async () => {
    await start(60);
    await go(40);
    await ride.pauseTracking();
    restartPhone({ uptimeS: 90 });
    await openApp();
    await pass(20);
    expect(uptime()).toBeGreaterThan(100);
    expect(onScreen()).toBe(40);
    await stop();
    expect(endOf().rideS).toBe(40);
    expect(endOf().afterStartS).toBeGreaterThanOrEqual(40 + 90 + 20 - 1);
    expect(endOf().afterStartS).toBeLessThanOrEqual(reallyPassed());
  });
});

/** A3: a reading without the native clock gives a small number that would look like a restart. */
describe('the native clock fails for a moment', () => {
  test('and comes back: nothing is added and nothing is lost', async () => {
    await start(50_000);
    await go(10);
    setClockBack(HOUR);
    mockBoot.fails = () => true;
    await go(5);
    expect(onScreen()).toBeLessThanOrEqual(reallyPassed());
    mockBoot.fails = () => false;
    await go(5);
    await stop();
    expect(endOf()).toEqual({ rideS: 20, afterStartS: 20 });
  });

  test('on every second reading: the kind of the clock is told by the reading itself', async () => {
    await start(50_000);
    await go(10);
    setClockBack(HOUR);
    mockBoot.fails = (read) => read % 2 === 0;
    for (let i = 0; i < 10; i += 1) {
      await go(1);
      expect(onScreen()).toBeLessThanOrEqual(Math.ceil(reallyPassed()));
    }
    await stop();
    expect(endOf().rideS).toBeGreaterThanOrEqual(10);
    expect(endOf().rideS).toBeLessThanOrEqual(21);
  });
});

/** A4: the note never stands in the way of the positions. */
describe('the note of the time and the positions', () => {
  type Point = { seq: number; timestamp: number; lat: number };
  /** All of them: the ones packed to be sent, then the ones that wait. */
  const points = () => [
    ...((stored('gps_outbox') ?? []) as { points: Point[] }[]).flatMap((batch) => batch.points),
    ...((stored('gps_buffer') ?? []) as Point[]),
  ];

  test('the note cannot be written: every position is stored and STOP works', async () => {
    await start(5_000);
    world().onWrite = (key) => {
      if (key === 'ride_clock_anchor') throw new Error('disk full');
    };
    await go(10);
    await ride.pauseTracking();
    await ride.resumeTracking();
    await go(5);
    expect(points().map((p) => p.seq)).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));
    await stop();
    expect(endOf().rideS).toBe(15);
  });

  test('numbers, route and distance are the same with the note and without it', async () => {
    const ridden = async (withClock: boolean) => {
      metres = 0;
      await start(5_000);
      if (!withClock) world().mem.delete('ride_clock_anchor');
      await go(10);
      await ride.pauseTracking();
      await pass(20);
      await ride.resumeTracking();
      await go(10);
      const recorded = points();
      await stop();
      return { points: recorded, stats: stored('current_stats'), ends: stored('pending_finalizations') };
    };
    const withNote = await ridden(true);
    expect(stored('ride_clock_anchor').last).toBeDefined();
    m.stopGpsBackgroundSync();
    resetWorld();
    world().online = false;
    jest.setSystemTime(STARTED);
    startApp();
    const without = await ridden(false);
    expect(stored('ride_clock_anchor')).toBeNull();
    expect(withNote.points).toHaveLength(20);
    expect(withNote).toEqual(without);
  });

  test('a late position after a recorded STOP notes nothing', async () => {
    await start(5_000);
    await go(5);
    await stop();
    const before = world().mem.get('ride_clock_anchor');
    await go(1);
    expect(world().mem.get('ride_clock_anchor')).toBe(before);
  });
});

describe('what another version or a restart left in the store', () => {
  test('a ride of 0.3.19 without a note, the restart before any position: counted from its start', async () => {
    await start(60);
    const { last: _last, ...released } = stored('ride_clock_anchor');
    expect(Object.keys(released).sort()).toEqual(['monoMs', 'run', 'wallMs']);
    world().mem.set('ride_clock_anchor', JSON.stringify(released));
    restartPhone({ uptimeS: 50 });
    await openApp();
    // The anchor itself is as it was: 0.3.19 reads it again after a withdrawn patch.
    expect(stored('ride_clock_anchor')).toMatchObject(released);
    await pass(20);
    expect(uptime()).toBeGreaterThan(60);
    await stop();
    expect(endOf().rideS).toBeGreaterThanOrEqual(50 + 20 - 1);
    expect(endOf().rideS).toBeLessThanOrEqual(reallyPassed());
  });

  test('a ride of 0.3.18 gets no clock of its own', async () => {
    await start(5_000);
    world().mem.delete('ride_clock_anchor');
    startApp();
    await openApp();
    await go(5);
    expect(world().mem.has('ride_clock_anchor')).toBe(false);
  });

  test('a recorded STOP does not change after a restart', async () => {
    await start(5_000);
    await go(30);
    await stop();
    const before = stored('pending_finalizations')[0] as End;
    restartPhone({ uptimeS: 30 });
    await openApp();
    await m.endOpenRideOnPhone();
    expect(stored('pending_finalizations')[0]).toMatchObject({ end_time: before.end_time, ride_seconds: before.ride_seconds });
    world().online = true;
    await m.recoverGpsDataOnLaunch();
    expect(world().finalized.get(RIDE)).toMatchObject({ endTime: before.end_time, rideSeconds: before.ride_seconds });
  });

  test('the next ride closes the old one on its own clock and begins a new one', async () => {
    await start(5_000);
    await go(40);
    restartPhone({ uptimeS: 30 });
    await ride.startTracking(NEXT);
    expect(endOf(RIDE).rideS).toBeGreaterThanOrEqual(40 + 30 - 1);
    expect(endOf(RIDE).rideS).toBeLessThanOrEqual(reallyPassed());
    expect(stored('ride_clock_anchor')).toMatchObject({ wallMs: Date.now() });
    expect(stored('ride_clock_anchor').last).toBeUndefined();
  });
});
