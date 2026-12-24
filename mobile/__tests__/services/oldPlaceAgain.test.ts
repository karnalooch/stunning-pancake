/* eslint-env jest */
/**
 * The place the phone remembers from before the start, given again with a fresh time after the
 * first 5 s (#780): it waits until the next positions tell whether the rider really is there.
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
// No native clock, as in every test; without this each reading of it looks for the module on the disk.
jest.mock('expo', () => ({ requireOptionalNativeModule: () => null }));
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
async function position(metres: number, age = 0, accuracy = 5, speed = 5): Promise<void> {
  const coords = {
    latitude: 52 + (metres / 6371e3) * (180 / Math.PI), longitude: 21, altitude: 100, speed, accuracy,
  };
  await world().taskHandler!({ data: { locations: [{ coords, timestamp: now + ahead - age * 1000 }] } });
}
async function go(metres: number, seconds = 1): Promise<void> {
  now += seconds * 1000;
  await position(metres);
}
/** The phone clock, and with it the time of every position, is set back. */
async function setBack(seconds: number): Promise<void> {
  ahead -= seconds * 1000;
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

const truePoints = () => metresOf(buffered()).filter((x) => x >= 0).length;
const oldPoints = () => metresOf(buffered()).filter((x) => x < 0).length;
const rising = () => buffered().every((p, i, all) => i === 0 || p.timestamp > all[i - 1]!.timestamp);
/** `n` true positions, a second and five metres apart, from the place of the start. */
async function ride(n: number, seconds = 1, from = 0): Promise<void> {
  for (let i = 0; i < n; i += 1) await go((from + i) * 5 * seconds, seconds);
}
async function twoPointsAndResume(): Promise<void> {
  await go(0);
  await go(5);
  await mgr.pauseTracking();
  now += 60_000;
  await mgr.resumeTracking();
  now += 1000;
}
const heldTime = () => stored('tracking_state').heldPosition?.position.timestamp;
/** The remembered place 102 s old, then once more with a fresh time, `at` seconds after the start. */
async function oldPlaceAgain(metres: number, at: number[] = [6], resumed = false): Promise<void> {
  await start();
  if (resumed) await twoPointsAndResume();
  const from = now - 1000;
  await position(-metres, 102);
  for (const s of at) {
    now = from + s * 1000;
    await position(-metres);
  }
  expect(isHeld()).toBe(true);
}
async function newWorld(): Promise<void> {
  m.stopGpsBackgroundSync();
  resetWorld();
  world().online = false;
  world().serverOwners.set(RIDE, 1);
  ahead = 0;
  launch();
}
type Given = [metres: number, secondsAgo: number];
async function batch(given: Given[]): Promise<void> {
  const locations = given.map(([metres, ago]) => ({
    coords: { latitude: 52 + (metres / 6371e3) * (180 / Math.PI), longitude: 21, altitude: 100, speed: 5, accuracy: 5 },
    timestamp: now + ahead - ago * 1000,
  }));
  await world().taskHandler!({ data: { locations } });
}

describe.each([['the start', false], ['a resume', true]])('the remembered place again, 5 s or more after %s', (_what, resumed) => {
  const before = resumed ? { points: 2, way: 5 } : { points: 0, way: 0 };

  test.each([[[5]], [[8]], [[5, 8]], [[2, 6]], [[30]], [[6, 7, 8, 9, 10, 11, 12]]])('at %j s: no point, no way from it', async (at) => {
    // 100 m is the nearest one that is told apart, with a position every second.
    for (const metres of [100, 300, 700]) {
      await newWorld();
      await oldPlaceAgain(metres, at, resumed);
      await ride(60);
      expect([truePoints(), oldPoints()]).toEqual([before.points + 60, 0]);
      expect(numbers()).toEqual({ counted: before.way + 295, gap: 0, noted: 0 });
      expect(rising()).toBe(true);
      expect(await finish()).toHaveLength(before.points + 60);
    }
  });

  test('in batches of 20, the old place at the end of the first one', async () => {
    await start();
    if (resumed) await twoPointsAndResume();
    await position(-700, 102);
    now += 20_000;
    await batch([...Array.from({ length: 10 }, (_, i): Given => [i * 5, 10 - i]), [-700, 0]]);
    now += 20_000;
    await batch(Array.from({ length: 20 }, (_, i): Given => [(i + 11) * 5, 19 - i]));
    expect([truePoints(), oldPoints()]).toEqual([before.points + 30, 0]);
    expect(numbers()).toEqual({ counted: before.way + 150, gap: 0, noted: 0 });
  });
});

test('the old place between the true ones, and the ones before it are kept', async () => {
  await oldPlaceAgain(700);
  for (let i = 0; i < 2; i += 1) await go(i * 5);
  await go(-700);
  for (let i = 3; i < 10; i += 1) await go(i * 5);
  expect(metresOf(buffered())).toEqual([0, 5, 15, 20, 25, 30, 35, 40, 45]);
  expect(numbers()).toEqual({ counted: 45, gap: 0, noted: 0 });
});

test('once told apart it does not come back later in the ride, also after a silence', async () => {
  await oldPlaceAgain(300);
  await ride(10);
  await go(-300, 40);
  await go(100, 1);
  await go(105, 1);
  expect(oldPoints()).toBe(0);
  expect(numbers()).toEqual({ counted: 105, gap: 0, noted: 0 });
});

// Near, the way from it soon becomes possible: then nothing tells it from the rider's own place.
test('the limit: 100 m away and a position every 2 s, it stays a point of the ride with its way', async () => {
  await oldPlaceAgain(100);
  await ride(30, 2);
  expect([truePoints(), oldPoints()]).toEqual([29, 1]);
  expect(numbers()).toEqual({ counted: 390, gap: 0, noted: 0 });
});

// Otherwise what today is recorded at once would wait in the memory, and be lost with the app.
test('compared with the last one that would be recorded: a standing repetition is not', async () => {
  await oldPlaceAgain(150);
  for (let i = 0; i < 6; i += 1) {
    now += 1000;
    await position(-150, 0, 5, 0);
  }
  await go(0);
  expect(isHeld()).toBe(false);
  expect(metresOf(buffered())).toEqual([-150, 0]);
});

describe('the rider really is in the remembered place', () => {
  test('stands and then goes: every position is recorded with its own time', async () => {
    await oldPlaceAgain(0);
    const first = heldTime() / 1000;
    for (let i = 0; i < 3; i += 1) await go(0, 5);
    expect(buffered()).toEqual([]);
    await ride(20, 1, 1);
    expect(metresOf(buffered())).toEqual([0, 0, 0, 0, ...Array.from({ length: 20 }, (_, i) => (i + 1) * 5)]);
    expect(buffered().slice(0, 5).map((p) => p.timestamp - first)).toEqual([0, 5, 10, 15, 16]);
    expect(numbers()).toEqual({ counted: 100, gap: 0, noted: 0 });
    expect(await finish()).toHaveLength(24);
  });

  test('stands for longer than 90 s: recorded then, and the standing is not riding', async () => {
    await oldPlaceAgain(0);
    for (let i = 0; i < 9; i += 1) await go(0, 10);
    expect(buffered()).toEqual([]);
    await go(0, 10);
    expect(buffered()).toHaveLength(11);
    expect(rising()).toBe(true);
    await ride(20, 1, 1);
    expect(numbers()).toEqual({ counted: 100, gap: 0, noted: 0 });
    // From the start to the last position there: 6 s and 100 s.
    expect(Math.round(stored('current_stats').stoppedS)).toBe(106);
  });

  test('the 90 s are not of the phone clock: set forward, it decides nothing', async () => {
    await oldPlaceAgain(0);
    await setBack(-600);
    await go(0, 10);
    expect(isHeld()).toBe(true);
    expect(buffered()).toEqual([]);
  });

  test.each([1, 2])('%i wrong ones after it are refused', async (wrong) => {
    await oldPlaceAgain(0);
    for (let i = 0; i < wrong; i += 1) await go(5000 + i, 1);
    await ride(20, 1, 1);
    expect(metresOf(buffered())).toEqual([0, ...Array.from({ length: 20 }, (_, i) => (i + 1) * 5)]);
    expect(numbers()).toEqual({ counted: 100, gap: 0, noted: 0 });
  });

  test('two wrong ones, that place again, then one wrong more: not three in a row', async () => {
    await oldPlaceAgain(0);
    for (const metres of [5000, 5001, 0, 5002]) await go(metres);
    await ride(20, 1, 1);
    expect(metresOf(buffered())).toEqual([0, 0, ...Array.from({ length: 20 }, (_, i) => (i + 1) * 5)]);
    expect(numbers()).toEqual({ counted: 100, gap: 0, noted: 0 });
  });

  test('wrong ones that do not agree with one another are refused, however many', async () => {
    await oldPlaceAgain(0);
    for (const metres of [5000, 9000, 2000, 7000, 3000]) await go(metres);
    await ride(20, 1, 1);
    expect(metresOf(buffered()).filter((x) => x > 100)).toEqual([]);
    expect(numbers()).toEqual({ counted: 100, gap: 0, noted: 0 });
  });

  test('silence, then a position far away: a gap in the recording (#876)', async () => {
    await oldPlaceAgain(0);
    await go(500, 100);
    await go(505);
    await go(510);
    expect(metresOf(buffered())).toEqual([0, 500, 505, 510]);
    expect(numbers()).toEqual({ counted: 10, gap: 500, noted: 500 });
  });
});

describe('the start of the counting (#701) and the stops', () => {
  const kept = () => {
    const { distanceM, stoppedS, stoppedM, startFix, unrecordedM, countedAtMs } = stored('current_stats');
    return { distanceM: Math.round(distanceM), stoppedS: Math.round(stoppedS), stoppedM, startFix, unrecordedM, countedAtMs };
  };

  test('the same numbers as with no old position', async () => {
    const rides: ReturnType<typeof kept>[] = [];
    for (const old of [false, true]) {
      await newWorld();
      now = START;
      await start();
      if (old) await position(-700, 102);
      now += 5000;
      if (old) await position(-700);
      // Two rough ones, then a stop of 20 s on the way.
      now += 1000;
      await position(0, 0, 30);
      now += 1000;
      await position(5, 0, 30);
      await ride(10, 1, 2);
      await go(55, 20);
      await ride(10, 1, 12);
      rides.push(kept());
    }
    expect(rides[1]).toEqual(rides[0]);
    expect(rides[0]!.distanceM).toBe(95);
    // From the start to the first accurate one, and the stop.
    expect(rides[0]!.stoppedS).toBe(29);
  });

  test.each([-600, 60, 600])('the clock set back by %i s while it waits: the ride time it came at is not moved', async (back) => {
    await oldPlaceAgain(700);
    now += 40_000;
    await setBack(back);
    await ride(20);
    expect(oldPoints()).toBe(1);
    expect(Math.round(stored('current_stats').stoppedS)).toBe(6);
  });

  test('a pause while it waits: the standing before the pause is kept', async () => {
    await oldPlaceAgain(0);
    now += 30_000;
    await mgr.pauseTracking();
    expect(isHeld()).toBe(false);
    expect(buffered()).toHaveLength(1);
    expect(Math.round(stored('current_stats').stoppedS)).toBe(36);
  });
});

describe('an older position after it, the clock unchanged: it decides nothing', () => {
  test.each([['the same process', false], ['the app killed meanwhile', true]])('%s', async (_what, killed) => {
    for (const [metres, ago] of [[-700, 60], [-300, 200], [-740, 15]] as Given[]) {
      await newWorld();
      await oldPlaceAgain(700);
      const held = heldTime();
      if (killed) await killAndReturn();
      await position(metres, ago);
      expect(heldTime()).toBe(held);
      expect(buffered()).toEqual([]);
      await ride(60);
      expect([truePoints(), oldPoints()]).toEqual([60, 0]);
      expect(numbers()).toEqual({ counted: 295, gap: 0, noted: 0 });
      expect(await finish()).toHaveLength(60);
    }
  });
});

// As when it was recorded at once: the filter tells a clock set back by three positions in a row.
describe('the clock set back while it waits: it is recorded and recording goes on', () => {
  test.each([60, 600])('%i s', async (back) => {
    await oldPlaceAgain(700);
    now += 20_000;
    await setBack(back);
    await ride(60);
    expect([truePoints(), oldPoints()]).toEqual([58, 1]);
    // The way from the old place is told apart, not added to the ride.
    expect(numbers()).toEqual({ counted: 285, gap: 710, noted: 710 });
    expect(await finish()).toHaveLength(59);
  });

  test('the next one is wrong: refused, the true ones are not', async () => {
    await oldPlaceAgain(700);
    await setBack(60);
    await go(5000);
    await ride(60);
    expect(metresOf(buffered()).filter((x) => x > 300)).toEqual([]);
    expect(truePoints()).toBeGreaterThanOrEqual(57);
    expect(numbers().counted).toBeLessThanOrEqual(285);
  });

  test('then a remembered position older than it: it decides nothing', async () => {
    await oldPlaceAgain(700);
    await setBack(20);
    await position(-1500, 60);
    expect(isHeld()).toBe(true);
    expect(buffered()).toEqual([]);
  });

  test('the app is killed too', async () => {
    await oldPlaceAgain(700);
    await setBack(600);
    await killAndReturn();
    await ride(60);
    expect([truePoints(), oldPoints()]).toEqual([58, 1]);
    expect(numbers()).toEqual({ counted: 285, gap: 710, noted: 710 });
    expect(rising()).toBe(true);
  });
});

describe('nothing more tells: it is recorded, as before', () => {
  test('STOP', async () => {
    await oldPlaceAgain(700);
    await go(0);
    expect(await finish()).toHaveLength(1);
  });

  test('a pause, then a ride on', async () => {
    await oldPlaceAgain(700);
    await go(0);
    await mgr.pauseTracking();
    expect([truePoints(), oldPoints()]).toEqual([0, 1]);
    now += 60_000;
    await mgr.resumeTracking();
    await ride(10);
    expect([truePoints(), oldPoints()]).toEqual([10, 1]);
    expect(numbers()).toEqual({ counted: 45, gap: 0, noted: 0 });
  });

  test('signing out: recorded at once with the positions after it', async () => {
    await oldPlaceAgain(0);
    await go(0, 5);
    m.setActiveGpsOwner(null);
    expect(isHeld()).toBe(false);
    expect(buffered()).toHaveLength(2);
    m.setActiveGpsOwner(1);
    expect(await finish()).toHaveLength(2);
  });
});

describe('the app is killed at any write', () => {
  /** The position during which it is killed; whether the rider is in the old place; the points after it. */
  const STEPS: Record<string, { at: number; before: () => Promise<void>; dying: () => Promise<void> }> = {
    'the repeated one takes the place of the first': {
      at: 700,
      before: async () => { await start(); await position(-700, 102); now += 5000; },
      dying: () => position(-700),
    },
    'the third one leaves it out': {
      at: 700,
      before: async () => { await oldPlaceAgain(700); await go(0); await go(5); now += 1000; },
      dying: () => position(10),
    },
    'the next one records it and all that waits': {
      at: 0,
      before: async () => { await oldPlaceAgain(0); await go(0, 5); await go(0, 5); now += 1000; },
      dying: () => position(5),
    },
  };

  test.each(Object.keys(STEPS))('%s: each point once, no way from the old place', async (name) => {
    const { at, before, dying } = STEPS[name]!;
    let deaths = 0;
    const heldAfter = new Set<number>();
    for (let op = 1; ; op += 1) {
      await newWorld();
      await before();
      const first = heldTime();
      world().ops = 0;
      world().crashAtOp = op;
      const dead = await dying().then(() => world().crashAtOp === null, (error: Error) => {
        expect(error.message).toBe(KILLED);
        return true;
      });
      world().crashAtOp = null;
      if (dead && isHeld()) heldAfter.add(heldTime() - first);
      await killAndReturn();
      for (let i = 3; i < 23; i += 1) await go(i * 5);
      expect(rising()).toBe(true);
      expect(metresOf(buffered()).filter((x) => x >= 15)).toHaveLength(20);
      expect(numbers().counted).toBeLessThanOrEqual(110);
      if (at === 0 || !name.startsWith('the repeated')) expect(oldPoints()).toBe(0);
      // Killed before the swap: another process does not know the clock and records the first one, as before.
      else expect(oldPoints()).toBeLessThanOrEqual(1);
      await finish();
      if (!dead) break;
      deaths += 1;
    }
    expect(deaths).toBeGreaterThanOrEqual(1);
    // The swap is one write: there is always one of the two, never none.
    if (name.startsWith('the repeated')) expect([...heldAfter].every((x) => x === 0 || x > 100_000)).toBe(true);
  });
});
