/* eslint-env jest */
/* eslint-disable @typescript-eslint/no-require-imports -- a new process loads the modules anew */
/**
 * The line of the ride made of the stored points (#964), and the recording that knows nothing of it.
 * The GPS code is real; the phone and the server are those of support/gpsWorld. All places are made up.
 */
import { resetWorld, world } from './support/gpsWorld';

jest.mock('../../src/services/gpsBackgroundProofLogging', () => ({
  isGpsBackgroundProofEnabled: () => false,
  logGpsBackgroundProof: () => undefined,
}));
jest.mock('@react-native-community/netinfo', () => require('./support/gpsWorld').factories.netInfo());
jest.mock('expo-location', () => require('./support/gpsWorld').factories.location());
jest.mock('expo-task-manager', () => require('./support/gpsWorld').factories.taskManager());
const mockCapture = jest.fn();
jest.mock('../../src/services/FirebaseService', () => ({
  firebaseCapture: (...args: unknown[]) => mockCapture(...args),
  setAnalyticsEvent: jest.fn(),
}));
jest.mock('../../src/services/gpsLocalExport', () => ({ saveLocalRideSnapshot: async () => null }));
jest.mock('../../src/services/gpsWsIngest', () => ({ WS_INGEST_ENABLED: false, postTelemetryBatchViaWs: async () => null }));
jest.mock('../../src/services/gpsTelemetryUrl', () => ({ TELEMETRY_URL: 'http://telemetry.test' }));
jest.mock('../../src/services/gpsEncryptedStorage', () => require('./support/gpsWorld').factories.encryptedStorage());
jest.mock('../../src/services/gpsFinalization', () => require('./support/gpsWorld').factories.finalization());
jest.mock('../../src/services/apiClient', () => require('./support/gpsWorld').factories.apiClient());
jest.mock('axios', () => require('./support/gpsWorld').factories.axios());
let mockOn = true;
jest.mock('../../src/ride/rideViews', () => ({
  RIDE_GRID_ENABLED: true,
  RIDE_MAP_ENABLED: true,
  get RIDE_TRAIL_FROM_RECORDING() {
    return mockOn;
  },
}));

jest.setTimeout(30_000);

const RIDE = 901;
/** 20 m north with every step. */
const STEP = 20 / 111_320;
type Mgr = typeof import('../../src/services/GpsSyncManager');
type Trail = typeof import('../../src/ride/recordedLine');
let m: Mgr;
let trail: Trail;
let ride: InstanceType<Mgr['GpsSyncManager']>;
let appState: { currentState: string };
let listeners: ((state: string) => void)[] = [];

const flush = async () => {
  for (let i = 0; i < 40; i += 1) await new Promise((r) => setImmediate(r));
};
/** `signedIn` null: Android started the app without a screen. */
function startProcess(signedIn: number | null = 1): void {
  m?.stopGpsBackgroundSync();
  jest.resetModules();
  world().taskHandler = null;
  listeners = [];
  const { AppState, Platform } = require('react-native') as typeof import('react-native');
  Platform.OS = 'android';
  appState = AppState as unknown as { currentState: string };
  appState.currentState = 'background';
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    listeners.push(listener as (state: string) => void);
    return { remove: () => undefined } as never;
  });
  m = require('../../src/services/GpsSyncManager') as Mgr;
  require('../../src/services/recordedTrail');
  trail = require('../../src/ride/recordedLine') as Trail;
  if (signedIn !== null) m.setActiveGpsOwner(signedIn);
  ride = new m.GpsSyncManager('dev', 1);
}
const screen = (state: 'active' | 'background') => {
  appState.currentState = state;
  listeners.forEach((listener) => listener(state));
};

let n = 0;
const lat = (step: number) => Math.round((52 + step * STEP) * 1e9) / 1e9;
/** The next step of the way, or another one; 5 s later. */
const place = (step = n + 1, accuracy = 5) => {
  n = step;
  jest.setSystemTime(Date.now() + 5_000);
  return { coords: { latitude: lat(step), longitude: 21, altitude: 100, speed: 4, accuracy }, timestamp: Date.now() };
};
async function deliver(...locations: ReturnType<typeof place>[]): Promise<unknown> {
  let ended: unknown = 'held';
  void world().taskHandler!({ data: { locations } }).then(
    (value) => (ended = { value }),
    (error: Error) => (ended = { error: error.message }),
  );
  await flush();
  return ended;
}
const go = async (steps: number) => {
  for (let i = 0; i < steps; i += 1) await deliver(place());
};
/** The steps in each segment, as the map has them. */
const steps = () => trail.recordedLine()?.segments.map((s) => s.map(([, y]) => Math.round((y - 52) / STEP))) ?? null;
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const stored = (key: string) => JSON.parse(world().mem.get(key) ?? '[]') as { points?: unknown[] }[];
/** What the watcher alone reads of the store. */
function readsOf(work: () => void): string[] {
  const keys: string[] = [];
  world().onRead = (key) => void keys.push(key);
  work();
  world().onRead = null;
  return keys;
}
const ask = (sinceMs: number | null = null) => {
  const { positionWatcher } = require('../../src/services/recordedPositions') as typeof import('../../src/services/recordedPositions');
  const state = JSON.parse(world().mem.get('tracking_state')!) as { recordingSince?: { wallMs: number } };
  positionWatcher()?.(() => ({ id: RIDE, owner: 1, sinceMs: sinceMs ?? state.recordingSince?.wallMs ?? null }), []);
};

let warned: jest.SpyInstance;
beforeAll(() => startProcess(), 120_000); // the first load of the app code is slow
beforeEach(async () => {
  resetWorld();
  world().serverOwners.set(RIDE, 1);
  mockOn = true;
  mockCapture.mockClear();
  warned = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  n = 0;
  jest.useFakeTimers({
    now: new Date('2026-12-27T12:00:00Z'),
    doNotFake: ['performance', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'hrtime'],
  });
  jest.spyOn(performance, 'now').mockImplementation(() => Date.now());
  startProcess();
  await ride.startTracking(RIDE);
});
afterEach(async () => {
  await flush();
  m.stopGpsBackgroundSync();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('behind a dark screen', () => {
  test('10 minutes with sending: one whole line, told to the screen once, when it is back', async () => {
    m.startGpsBackgroundSync();
    screen('active');
    await go(3);
    const told = jest.fn();
    trail.watchRecordedLine(told);
    screen('background');
    await go(120);
    // Most of the points are on the server and no longer on the phone.
    expect(world().batches.length).toBeGreaterThan(2);
    expect(stored('gps_buffer').length + stored('gps_outbox').length).toBeLessThan(60);
    expect(told).not.toHaveBeenCalled();
    expect(steps()).toEqual([range(1, 3)]);
    screen('active');
    expect(told).toHaveBeenCalledTimes(1);
    expect(steps()).toEqual([range(1, 123)]);
    expect(trail.recordedLine()).toMatchObject({ ride: `1/${RIDE}`, gapped: false });
    await go(1);
    expect(steps()).toEqual([range(1, 124)]);
  });

  test('without a network too, and the queue is not read while the buffer goes on', async () => {
    world().online = false;
    m.startGpsBackgroundSync();
    await go(60);
    expect(stored('gps_outbox').length).toBeGreaterThan(0);
    const storage = require('../../src/services/gpsSyncStorage') as typeof import('../../src/services/gpsSyncStorage');
    const real = storage.loadOutbox;
    let byLine = 0;
    jest.spyOn(storage, 'loadOutbox').mockImplementation((store) => {
      if (new Error().stack!.includes('recordedTrail.ts')) byLine += 1;
      return real(store);
    });
    await go(20);
    // At most once after the buffer was moved to the queue, which happens every 2 minutes.
    expect(byLine).toBeLessThanOrEqual(1);
    screen('active');
    expect(steps()).toEqual([range(1, 80)]);
  });

  test('several positions handed over together all make the line; one the filter leaves out does not', async () => {
    await deliver(place(), place(), place());
    await deliver(place(4), place(400), place(5));
    screen('active');
    expect(steps()).toEqual([range(1, 5)]);
  });
});

describe('where the line breaks', () => {
  test('not on a stop, however long', async () => {
    await go(3);
    jest.setSystemTime(Date.now() + 10 * 60_000);
    await go(3);
    screen('active');
    expect(steps()!.flat()).toEqual(range(1, 6));
    expect(trail.recordedLine()!.gapped).toBe(false);
  });

  test('over a hole in the recording, and says so', async () => {
    await go(3);
    jest.setSystemTime(Date.now() + 5 * 60_000);
    n = 40;
    await go(4);
    screen('active');
    expect(steps()).toEqual([range(1, 3), range(41, 44)]);
    expect(trail.recordedLine()!.gapped).toBe(true);
  });

  test('over a pause, which is no gap', async () => {
    await go(3);
    await ride.pauseTracking();
    jest.setSystemTime(Date.now() + 60_000);
    await ride.resumeTracking();
    n = 10;
    await go(4);
    screen('active');
    expect(steps()!.map((s) => s[0])).toEqual([1, expect.any(Number)]);
    expect(steps()!.at(-1)!.at(-1)).toBe(14);
    expect(trail.recordedLine()!.gapped).toBe(false);
  });
});

describe('numbers that do not follow each other', () => {
  test('a new process begins with what is still on the phone and goes on, reading the queue once', async () => {
    world().online = false;
    m.startGpsBackgroundSync();
    await go(30);
    startProcess(null); // Android, without a screen
    await go(3);
    const readsLater = readsOf(() => ask());
    expect(readsLater).not.toContain('gps_outbox');
    m.setActiveGpsOwner(1);
    screen('active');
    expect(steps()!.flat()).toEqual(range(1, 33));
  });

  test('a damaged queue renumbers the points: none is drawn twice, no gap, and the store is not read over and over', async () => {
    await go(5);
    const { GPS_STORAGE_KEYS } = require('../../src/services/gpsSyncStorage');
    world().mem.set(GPS_STORAGE_KEYS.OUTBOX, '{broken');
    await go(3);
    expect(readsOf(() => ask()).filter((key) => /buffer|outbox/.test(key))).toEqual([]);
    screen('active');
    expect(steps()).toEqual([range(1, 8)]);
    expect(trail.recordedLine()!.gapped).toBe(false);
  });

  test('a position that was not stored costs no reading of the points', async () => {
    await go(3);
    await deliver(place(400));
    expect(readsOf(() => ask()).filter((key) => /buffer|outbox/.test(key))).toEqual([]);
  });
});

describe('whether the line has the beginning of the ride', () => {
  const fromStart = () => (screen('active'), trail.recordedLine()!.fromStart);
  /** The limit of points, as a long ride meets it: of every segment only the ends stay. */
  const trimmed = () => {
    const lines = require('../../src/ride/rideTrail') as typeof import('../../src/ride/rideTrail');
    jest.spyOn(lines, 'trimTrail').mockImplementation((segments) => segments.map((s) => [s[0]!, s.at(-1)!]));
  };
  /** 20 m to and fro: the line between its ends is much shorter than the way. */
  const toAndFro = async () => {
    for (let i = 0; i < 20; i += 1) await deliver(place(1 + (i % 2)));
  };

  test('a long line that lost points still has it, also in a new process with the whole ride on the phone', async () => {
    world().online = false;
    trimmed();
    await toAndFro();
    expect(fromStart()).toBe(true);
    expect(steps()!.flat().length).toBeLessThan(5);
    startProcess();
    trimmed();
    await go(1);
    expect(fromStart()).toBe(true);
    expect(steps()!.flat().length).toBeLessThan(5);
  });

  test('not after a new process, with the first points already on the server', async () => {
    m.startGpsBackgroundSync();
    await go(60);
    expect(world().batches.length).toBeGreaterThan(0);
    startProcess();
    await go(1);
    expect(fromStart()).toBe(false);
    // Told once: it does not come back with a longer line.
    await go(20);
    expect(fromStart()).toBe(false);
  });
});

describe('whose line it is, and when it goes', () => {
  const line = () => (screen('active'), trail.recordedLine());

  test('after STOP nothing of it stays, a paused ride keeps it', async () => {
    await go(3);
    await ride.pauseTracking();
    trail.leaveRecordedLine();
    expect(line()).not.toBeNull();
    await ride.resumeTracking();
    let stopped = false;
    void ride.stopTracking().then(() => (stopped = true));
    for (let i = 0; i < 5 && !stopped; i += 1) {
      await flush();
      jest.advanceTimersByTime(2_000);
    }
    trail.leaveRecordedLine();
    expect(trail.recordedLine()).toBeNull();
  });

  test('a ride ended without its screen, after a crash, takes it too', async () => {
    await go(3);
    expect(line()).not.toBeNull();
    await m.endOpenRideOnPhone();
    expect(trail.recordedLine()).toBeNull();
  });

  test('an error there stops neither the end of the ride nor GPS going off', async () => {
    await go(3);
    const left = jest.fn(() => {
      throw new Error('made up 52.0012');
    });
    trail.onRecordedLineLeft(left);
    await m.endOpenRideOnPhone();
    expect(left).toHaveBeenCalledTimes(1);
    expect(m.getOpenRideState()).toBeNull();
    expect(stored('pending_finalizations')).toEqual([expect.objectContaining({ activity_id: RIDE })]);
    expect(world().taskRegistered).toBe(false);
    expect(warned).toHaveBeenCalledWith('[RIDE] line of the ended ride', 'Error');
    expect(JSON.stringify(warned.mock.calls)).not.toContain('52.0012');
  });

  test('signing out takes it at once, also behind a dark screen; another account too', async () => {
    for (const next of [null, 2]) {
      m.setActiveGpsOwner(1);
      await go(3);
      ask();
      screen('active');
      screen('background');
      m.setActiveGpsOwner(next);
      expect(trail.recordedLine()).toBeNull();
      // Nor does it come back with the next positions, or on the screen of the other account.
      await go(2);
      if (next === 2) ask();
      expect(line()).toBeNull();
      screen('background');
      resetWorld();
      world().serverOwners.set(RIDE, 1);
      startProcess();
      n = 0;
      await ride.startTracking(RIDE);
    }
  });

  test('a session that ended keeps it for the same rider', async () => {
    await go(3);
    const { lockGpsOwner } = require('../../src/services/gpsOwner') as typeof import('../../src/services/gpsOwner');
    lockGpsOwner();
    await go(2);
    m.setActiveGpsOwner(1);
    expect(line()).toMatchObject({ ride: `1/${RIDE}` });
    expect(steps()).toEqual([range(1, 5)]);
  });
});

test('it only reads: the store is the same before and after', async () => {
  await go(4);
  startProcess();
  const before = new Map(world().mem);
  const { ops } = world();
  ask();
  screen('active');
  trail.leaveRecordedLine();
  expect(steps()).toEqual([range(2, 4)]); // the first one is on the server only
  expect(world().ops).toBe(ops);
  expect(world().mem).toEqual(before);
});

test('switched off: nobody looks at the positions', async () => {
  mockOn = false;
  startProcess();
  await go(3);
  const { positionWatcher } = require('../../src/services/recordedPositions');
  expect(positionWatcher()).toBeNull();
  screen('active');
  expect(trail.recordedLine()).toBeNull();
});

test('two watchers: an error of one does not stop the other', async () => {
  const { watchRecordedPositions } = require('../../src/services/recordedPositions') as typeof import('../../src/services/recordedPositions');
  const other = jest.fn();
  watchRecordedPositions(() => {
    throw new Error('made up 52.0012');
  });
  watchRecordedPositions(other);
  await go(2);
  expect(other).toHaveBeenCalledTimes(2);
  screen('active');
  expect(steps()).toEqual([range(1, 2)]);
  expect(JSON.stringify(warned.mock.calls)).not.toContain('52.0012');
});

/** `held`: Android brought the app back and its first event is never finished (#493). */
describe.each(['usual', 'held'] as const)('%s task: the recording is the same', (way) => {
  async function record(prepare: () => void) {
    resetWorld();
    world().serverOwners.set(RIDE, 1);
    n = 0;
    jest.setSystemTime(new Date('2026-12-27T12:00:00Z'));
    startProcess();
    await ride.startTracking(RIDE);
    if (way === 'usual') prepare();
    const ends = [await deliver(place())];
    if (way === 'held') {
      startProcess();
      prepare();
    }
    for (let i = 0; i < 12; i += 1) ends.push(await deliver(place()));
    ends.push(await deliver(place(), place(400), place(16)));
    const drawn = (screen('active'), steps());
    screen('background');
    const stats = world().mem.get('current_stats');
    const points = world().mem.get('gps_buffer');
    let stopped = false;
    void ride.stopTracking().then(() => (stopped = true));
    for (let i = 0; i < 5 && !stopped; i += 1) {
      await flush();
      jest.advanceTimersByTime(2_000);
    }
    await flush();
    const w = world();
    const recording = {
      ends, stats, points, stopped, writes: w.ops, final: [...w.finalized], route: w.patches,
      sent: w.batches.map((b) => [b.seqs, b.times, b.lats]),
    };
    return { recording, drawn };
  }
  const storage = () => require('../../src/services/gpsSyncStorage') as typeof import('../../src/services/gpsSyncStorage');
  const fails = () => {
    throw new Error('made up 52.0012');
  };

  test('with the line, without it, and with an error in every place of it', async () => {
    mockOn = false;
    const without = await record(() => undefined);
    expect(without.drawn).toBeNull();
    expect(without.recording.final).toHaveLength(1);
    expect(JSON.parse(without.recording.points!)).toHaveLength(14);
    mockOn = true;
    const withLine = await record(() => undefined);
    expect(withLine.recording).toEqual(without.recording);
    expect(withLine.drawn!.flat()).toEqual([...range(way === 'held' ? 2 : 1, 14), 16]);

    const owner = () => require('../../src/services/gpsOwner') as typeof import('../../src/services/gpsOwner');
    const lines = () => require('../../src/ride/rideTrail') as typeof import('../../src/ride/rideTrail');
    const faults: [string, () => void][] = [
      ['the numbers', () => void jest.spyOn(storage(), 'loadPointSeqState').mockImplementation(fails)],
      ['the points', () => void jest.spyOn(lines(), 'trimTrail').mockImplementation(fails)],
      ['the distance', () => void jest.spyOn(lines(), 'distanceM').mockImplementation(fails)],
      ['the screen', () => void trail.watchRecordedLine(fails)],
      ['the account', () => {
        const real = owner().getActiveGpsOwner;
        // Only when the watcher asks: the recording asks for the account too.
        jest.spyOn(owner(), 'getActiveGpsOwner').mockImplementation(() =>
          new Error().stack!.includes('recordedTrail.ts') ? fails() : real(),
        );
      }],
    ];
    for (const [what, breaks] of faults) {
      const broken = await record(breaks);
      expect([what, broken.recording]).toEqual([what, without.recording]);
    }
    expect(mockCapture).not.toHaveBeenCalled();
    expect(JSON.stringify(warned.mock.calls)).not.toContain('52.0012');
  });
});
