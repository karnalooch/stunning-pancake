/* eslint-env jest */
/**
 * The phone may open a ride with a position it remembers from before the start (#561).
 * The GPS code is real; all places are made up.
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

jest.setTimeout(30_000);

const RIDE = 901;
const START = 1_700_000_000_000;
/** True time, how much the phone clock is ahead of it, and when the process began. */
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
async function killAndReturn(): Promise<void> {
  m.stopGpsBackgroundSync();
  now += 5000;
  launch();
  await m.restoreRideTrackingAfterRelaunch();
}

/** A position `metres` north of the start, taken `age` seconds before it arrives. */
async function position(metres: number, age = 0, accuracy = 5): Promise<void> {
  const coords = {
    latitude: 52 + (metres / 6371e3) * (180 / Math.PI), longitude: 21, altitude: 100, speed: 5, accuracy,
  };
  await world().taskHandler!({ data: { locations: [{ coords, timestamp: now - age * 1000 }] } });
}
async function go(metres: number, seconds = 2): Promise<void> {
  now += seconds * 1000;
  await position(metres);
}
async function start(id = RIDE): Promise<void> {
  await mgr.startTracking(id);
  m.stopGpsBackgroundSync();
  now += 1000;
}

type Point = { lat: number; seq: number; segment_break?: boolean; timestamp: number; activity_id: number; user_id: number };
const stored = (key: string) => JSON.parse(world().mem.get(key) ?? 'null');
const buffered = (): Point[] => stored('gps_buffer') ?? [];
const metresOf = (points: Point[]) =>
  points.map((p) => Math.round(((p.lat - 52) * Math.PI * 6371e3) / 180) || 0);
const isHeld = () => stored('tracking_state').heldPosition != null;
const numbers = () => {
  const { distanceM, unrecordedM } = stored('current_stats');
  return {
    counted: Math.round(distanceM), gap: Math.round(unrecordedM ?? 0), noted: Math.round(gaps.getRideGapM(RIDE)),
  };
};

/** Ends the ride and gives back the times of its points; the server refuses gaps and repetitions. */
async function finish(id = RIDE): Promise<number[]> {
  world().online = true;
  if (m.getOpenRideState() !== null) await mgr.stopTracking();
  await m.recoverGpsDataOnLaunch();
  expect(world().finalized.has(id)).toBe(true);
  expect(buffered().filter((p) => p.activity_id === id)).toEqual([]);
  const sent = world().batches.filter((b) => b.activityId === id);
  const points = sent.flatMap((b) => b.seqs.map((seq, i) => ({ seq, time: b.times![i]! })));
  const times = points.sort((a, b) => a.seq - b.seq).map((p) => p.time);
  // Each point once, and the order of the numbers is the order of the ride.
  expect(times).toEqual([...new Set(times)].sort((a, b) => a - b));
  return times;
}

beforeEach(() => {
  resetWorld();
  world().online = false;
  world().serverOwners.set(RIDE, 1);
  now = START;
  ahead = 0;
  jest.spyOn(Date, 'now').mockImplementation(() => now + ahead);
  jest.spyOn(performance, 'now').mockImplementation(() => now - born);
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  launch();
});
afterEach(() => {
  m.stopGpsBackgroundSync();
  jest.restoreAllMocks();
});

describe('a position from before the start', () => {
  test.each([
    ['adds no way', 300, 60],
    ['makes no gap in the recording', 700, 102],
  ])('%s', async (_what, metres, age) => {
    await start();
    await position(-metres, age);
    expect(buffered()).toEqual([]);
    expect(isHeld()).toBe(true);
    await go(0);
    await go(10);
    expect(numbers()).toEqual({ counted: 10, gap: 0, noted: 0 });
    expect(metresOf(buffered())).toEqual([0, 10]);
    expect(isHeld()).toBe(false);
    expect(await finish()).toHaveLength(2);
  });

  test.each([[300, 60], [700, 102]])('the same after a pause: %i m, %i s', async (metres, age) => {
    await start();
    await go(0);
    await go(10);
    await mgr.pauseTracking();
    now += 600_000;
    await mgr.resumeTracking();
    now += 1000;
    await position(5000 - metres, age);
    await go(5000);
    await go(5010);
    expect(numbers()).toEqual({ counted: 20, gap: 0, noted: 0 });
    expect(metresOf(buffered())).toEqual([0, 10, 5000, 5010]);
    expect(await finish()).toHaveLength(4);
  });

  test('the remembered position handed over again with a fresh time (#701): not a ride point, no way, no average', async () => {
    await start();
    await position(-300, 60);
    expect(isHeld()).toBe(true);
    // The same place, now with the time of the delivery: it does not say the first one is true.
    await position(-300, 0);
    expect(isHeld()).toBe(true);
    expect(buffered()).toEqual([]);
    await go(0);
    await go(10);
    expect(numbers()).toEqual({ counted: 10, gap: 0, noted: 0 });
    expect(metresOf(buffered())).toEqual([0, 10]);
    expect(await finish()).toHaveLength(2);
  });

  test('both positions come at once', async () => {
    await start();
    const at = (metres: number, age: number) => ({
      coords: { latitude: 52 + metres / 111_195, longitude: 21, altitude: 100, speed: 5, accuracy: 5 },
      timestamp: now - age * 1000,
    });
    await world().taskHandler!({ data: { locations: [at(-700, 102), at(0, 0)] } });
    expect(metresOf(buffered())).toEqual([0]);
  });

  test('the same one again, or one too inaccurate to record, decides nothing', async () => {
    await start();
    await position(-700, 102);
    now += 2000;
    await position(-700, 104);
    await position(0, 0, 200);
    expect(buffered()).toEqual([]);
    expect(isHeld()).toBe(true);
    await go(0);
    expect(metresOf(buffered())).toEqual([0]);
  });

  test.each([
    ['another remembered one', -300, 40],
    ['the same one with a time newer by 20 ms', -700, 101.98],
  ])('two old positions in a row, %s: neither is recorded (#701)', async (_what, metres, age) => {
    await start();
    await position(-700, 102);
    if (age > 100) now += 1;
    else now += 2000;
    await position(metres, age);
    expect(buffered()).toEqual([]);
    expect(isHeld()).toBe(true);
    await go(0);
    await go(10);
    expect(metresOf(buffered())).toEqual([0, 10]);
    expect(numbers()).toEqual({ counted: 10, gap: 0, noted: 0 });
  });

  test('two old positions after a resume (#701)', async () => {
    await start();
    await go(0);
    await go(10);
    await mgr.pauseTracking();
    now += 600_000;
    await mgr.resumeTracking();
    now += 1000;
    await position(4300, 102);
    now += 1000;
    await position(4700, 40);
    await go(5000);
    await go(5010);
    expect(metresOf(buffered())).toEqual([0, 10, 5000, 5010]);
    expect(numbers()).toEqual({ counted: 20, gap: 0, noted: 0 });
  });

  test('killed with two old positions seen: the first one is recorded, the ride goes on', async () => {
    await start();
    await position(-700, 102);
    now += 2000;
    await position(-300, 40);
    await killAndReturn();
    await go(0);
    // After a gap in the recording that one waits for the next one (#876).
    await go(10);
    expect(metresOf(buffered())).toEqual([-700, 0, 10]);
    expect(await finish()).toHaveLength(3);
  });

  test('up to 10 s it is recorded at once', async () => {
    await start();
    await position(-20, 11); // it arrives a second after the start
    expect(metresOf(buffered())).toEqual([-20]);
  });
});

describe('a phone with a wrong clock', () => {
  test.each([12, 60, 3600, 86_400])('%i s fast: every position is recorded', async (fast) => {
    ahead = fast * 1000;
    await start();
    await position(0);
    await go(10, 30); // the rider stood for a while
    await go(20);
    await mgr.pauseTracking();
    now += 60_000;
    await mgr.resumeTracking();
    now += 1000;
    await position(20);
    await go(30, 30);
    expect(metresOf(buffered())).toEqual([0, 10, 20, 20, 30]);
    expect(numbers()).toEqual({ counted: 30, gap: 0, noted: 0 });
    expect(await finish()).toHaveLength(5);
  });

  test.each([[3600], [-60]])('%i s wrong: an old position is still told apart', async (wrong) => {
    ahead = wrong * 1000;
    await start();
    await position(-700, 102);
    await go(0, 5);
    await go(10);
    await go(20);
    expect(metresOf(buffered())).toEqual([0, 10, 20]);
    expect(numbers()).toEqual({ counted: 20, gap: 0, noted: 0 });
  });

  // The price of #701: such a phone records nothing more in the first 5 s.
  test('3600 s fast: the first seconds after the start wait, the way is still counted', async () => {
    ahead = 3600_000;
    await start();
    await position(0);
    await go(10);
    expect(buffered()).toEqual([]);
    await go(30, 5);
    expect(metresOf(buffered())).toEqual([0, 30]);
    expect(numbers()).toEqual({ counted: 30, gap: 0, noted: 0 });
  });

  test('slow by more than the position is old: recorded as before', async () => {
    ahead = -300_000;
    await start();
    await position(-300, 102);
    expect(metresOf(buffered())).toEqual([-300]);
  });

  test.each([[-60], [60]])('the clock is changed by %i s before the second position: recorded', async (change) => {
    ahead = 60_000;
    await start();
    await position(0);
    expect(isHeld()).toBe(true);
    ahead += change * 1000;
    await go(10);
    expect(metresOf(buffered())).toEqual([0, 10]);
    expect(await finish()).toHaveLength(2);
  });

  test('the second one is as late as the first: both are recorded', async () => {
    await start();
    await position(-300, 60);
    now += 5000;
    await position(-290, 60);
    expect(metresOf(buffered())).toEqual([-300, -290]);
  });

  test('the second one is fresher, but from before the start too: the third one decides', async () => {
    await start();
    await position(-700, 102);
    now += 5000;
    await position(-300, 40);
    expect(isHeld()).toBe(true);
    await go(0);
    expect(metresOf(buffered())).toEqual([0]);
    expect(await finish()).toHaveLength(1);
  });
});

describe('no second position comes: the first one is recorded', () => {
  beforeEach(async () => {
    await start();
    await position(-700, 102);
  });
  const old = (START + 1000 - 102_000) / 1000;

  test('STOP', async () => {
    expect(await finish()).toEqual([old]);
  });
  test('STOP pressed twice, without a network first', async () => {
    await mgr.stopTracking();
    await mgr.stopTracking();
    expect(stored('gps_outbox').flatMap((b: { points: Point[] }) => b.points)).toHaveLength(1);
    expect(await finish()).toEqual([old]);
  });
  test('a pause, then STOP', async () => {
    await mgr.pauseTracking();
    expect(await finish()).toEqual([old]);
  });
  test('a pause, a restart and a resume', async () => {
    await mgr.pauseTracking();
    await killAndReturn();
    await mgr.resumeTracking();
    now += 1000;
    expect(metresOf(buffered())).toEqual([-700]);
    await go(0);
    expect(numbers()).toEqual({ counted: 0, gap: 0, noted: 0 });
    expect(await finish()).toHaveLength(2);
  });
  test('a restart, then STOP', async () => {
    await killAndReturn();
    expect(await finish()).toEqual([old]);
  });
  test('a restart before the second position: nobody knows the clock any more', async () => {
    await killAndReturn();
    await go(0);
    await go(10);
    expect(metresOf(buffered())).toEqual([-700, 0, 10]);
    // The gap may begin before the ride, so its time is not known (#565).
    expect(gaps.getRideGap(RIDE)).toEqual({ metres: expect.closeTo(700, 0), seconds: undefined });
    expect(await finish()).toHaveLength(3);
  });

  test('signing out; the account comes back and ends the ride', async () => {
    m.setActiveGpsOwner(null);
    expect(buffered()).toEqual([]);
    expect(stored('tracking_state')).toMatchObject({ activityId: RIDE, userId: 1, isPaused: true });
    expect(isHeld()).toBe(true);
    await go(0); // late: the ride is suspended
    expect(buffered()).toEqual([]);
    m.setActiveGpsOwner(1);
    expect(await finish()).toEqual([old]);
  });

  test('another account starts its own ride', async () => {
    world().serverOwners.set(902, 2);
    m.setActiveGpsOwner(2);
    mgr = new m.GpsSyncManager('dev', 2);
    await start(902);
    expect(buffered()).toMatchObject([{ activity_id: RIDE, user_id: 1 }]);
    expect(isHeld()).toBe(false);
    await go(0);
    await go(10);
    expect(stored('current_stats').distanceM).toBeCloseTo(10, 0);
    expect(await finish(902)).toHaveLength(2);
    expect(world().batches.some((b) => b.activityId === RIDE)).toBe(false);
    m.setActiveGpsOwner(1);
    expect(await finish()).toEqual([old]);
  });
});

test('a ride begun with the older version records everything, as it did', async () => {
  await start();
  const { recordingSince: _r, ...older } = stored('tracking_state');
  world().mem.set('tracking_state', JSON.stringify(older));
  await killAndReturn();
  await position(-300, 60);
  await go(0);
  expect(metresOf(buffered())).toEqual([-300, 0]);
  expect(await finish()).toHaveLength(2);
});

describe('the note about the held position is damaged: the ride goes on without it', () => {
  const coords = { latitude: 52, longitude: 21 };
  const STEPS: [string, () => Promise<unknown>][] = [
    ['the next position', () => go(0)],
    ['a pause and a resume', async () => {
      await mgr.pauseTracking();
      expect(await mgr.resumeTracking()).toBe(true);
    }],
    ['STOP', () => mgr.stopTracking()],
    ['a new ride', () => start(902)],
  ];
  test.each<[string, unknown]>([
    ['empty', {}],
    ['a text', 'x'],
    ['a number', 7],
    ['a list', []],
    ['no position', { position: null, nextSeq: 1 }],
    ['no coordinates', { position: { timestamp: START }, nextSeq: 1 }],
    ['no time', { position: { coords }, nextSeq: 1 }],
    ['latitude is a text', { position: { coords: { ...coords, latitude: '52' }, timestamp: START }, nextSeq: 1 }],
    ['no longitude', { position: { coords: { latitude: 52 }, timestamp: START }, nextSeq: 1 }],
    ['no next number', { position: { coords, timestamp: START } }],
  ])('%s', async (_what, heldPosition) => {
    for (const [step, run] of STEPS) {
      resetWorld();
      world().online = false;
      world().serverOwners.set(RIDE, 1);
      now = START;
      m.stopGpsBackgroundSync();
      launch();
      await start();
      world().mem.set('tracking_state', JSON.stringify({ ...stored('tracking_state'), heldPosition }));
      await run();
      if (step === 'STOP') {
        expect(m.getOpenRideState()).toBeNull();
        continue;
      }
      expect(isHeld()).toBe(false);
      await go(10);
      await go(20);
      expect(metresOf(buffered())).toEqual(step === 'the next position' ? [0, 10, 20] : [10, 20]);
      expect(await finish(step === 'a new ride' ? 902 : RIDE)).toHaveLength(step === 'the next position' ? 3 : 2);
    }
  });

  test.each([false, true])('written before it kept the mark of a segment: still recorded (resumed: %s)', async (resumed) => {
    await start();
    if (resumed) {
      await mgr.pauseTracking();
      await mgr.resumeTracking();
      now += 1000;
    }
    await position(-300, 60);
    const { heldPosition: { segmentBreak, ...older }, ...state } = stored('tracking_state');
    expect(segmentBreak).toBe(resumed);
    world().mem.set('tracking_state', JSON.stringify({ ...state, heldPosition: older }));
    await killAndReturn();
    await go(0);
    expect(metresOf(buffered())).toEqual([-300, 0]);
    expect(buffered().map((p) => Boolean(p.segment_break))).toEqual([resumed, false]);
    expect(await finish()).toHaveLength(2);
  });
});

describe('killed at any write', () => {
  const died = async (step: () => Promise<unknown>) => {
    try {
      await step();
      return false;
    } catch (e) {
      expect((e as Error).message).toBe(KILLED);
      return true;
    }
  };
  /** What is done, how fast the phone clock is, and whether the ride ends right after the kill. */
  const STEPS: Record<string, [() => Promise<unknown>, number?, boolean?]> = {
    'the old position': [() => position(-700, 102)],
    'the fresh one that leaves it out': [() => go(0)],
    'the fresh one, and no other comes': [() => go(0), 0, true],
    'the next one on a phone with a fast clock': [() => go(0, 5), 3600],
    STOP: [() => mgr.stopTracking()],
    pause: [() => mgr.pauseTracking()],
    resume: [async () => { await mgr.pauseTracking(); await mgr.resumeTracking(); }],
    'a ride of another account': [async () => {
      world().serverOwners.set(902, 2);
      m.setActiveGpsOwner(2);
      await new m.GpsSyncManager('dev', 2).startTracking(902);
    }],
  };

  test.each(Object.keys(STEPS))('%s', async (name) => {
    const [step, fast, ends] = STEPS[name]!;
    let deaths = 0;
    for (let op = 1; ; op += 1) {
      resetWorld();
      world().online = false;
      world().serverOwners.set(RIDE, 1);
      now = START;
      ahead = (fast ?? 0) * 1000;
      m.stopGpsBackgroundSync();
      launch();
      await start();
      if (name !== 'the old position') await position(fast ? -10 : -700, fast ? 0 : 102);
      world().ops = 0;
      world().crashAtOp = op;
      const dead = (await died(step)) || world().crashAtOp === null;
      world().crashAtOp = null;
      await killAndReturn();
      const before = now / 1000;
      const open = !ends && stored('tracking_state').activityId === RIDE ? m.getOpenRideState() : null;
      if (open === 'paused') await mgr.resumeTracking();
      if (open) {
        now += 1000;
        await go(20, 5);
        await go(30);
      }
      const times = await finish();
      // Nothing that came after the return is lost, and a ride is never left empty.
      expect(times.filter((t) => t > before)).toHaveLength(open ? 2 : 0);
      expect(times.length).toBeGreaterThan(0);
      if (name !== 'the old position' && !name.startsWith('the fresh')) {
        expect(times[0]).toBe((START + 1000 - (fast ? 0 : 102_000)) / 1000);
      }
      if (!dead) break;
      deaths += 1;
    }
    expect(deaths).toBeGreaterThanOrEqual(1);
  });
});
