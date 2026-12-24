/* eslint-env jest */
/**
 * The first position after a gap in the recording may be in a wrong place, with a new time and a
 * good accuracy (#876). It waits for the next one, like the first position of a ride (#561).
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
  launch();
  await m.restoreRideTrackingAfterRelaunch();
}

const located = (metres: number, age = 0, accuracy = 5, speed = 5) => ({
  coords: { latitude: 52 + (metres / 6371e3) * (180 / Math.PI), longitude: 21, altitude: 100, speed, accuracy },
  timestamp: now + ahead - age * 1000,
});
const give = (...locations: object[]) => world().taskHandler!({ data: { locations } });
/** `seconds` later the phone says: `metres` north of the start. */
async function go(metres: number, seconds = 2, accuracy = 5, speed = 5): Promise<void> {
  now += seconds * 1000;
  await give(located(metres, 0, accuracy, speed));
}

type Point = { lat: number; seq: number; segment_break?: boolean; timestamp: number };
const stored = (key: string) => JSON.parse(world().mem.get(key) ?? 'null');
const buffered = (): Point[] => stored('gps_buffer') ?? [];
const places = () => buffered().map((p) => Math.round(((p.lat - 52) * Math.PI * 6371e3) / 180) || 0);
const marked = () => buffered().flatMap((p, i) => (p.segment_break ? [i] : []));
const held = () => {
  const position = stored('tracking_state').heldPosition?.position;
  return position ? Math.round(((position.coords.latitude - 52) * Math.PI * 6371e3) / 180) : null;
};
const numbers = () => {
  const { distanceM, unrecordedM, unrecordedS } = stored('current_stats');
  const noted = gaps.getRideGap(RIDE);
  expect([Math.round(noted.metres), noted.metres ? noted.seconds : undefined]).toEqual([
    Math.round(unrecordedM ?? 0), unrecordedM ? unrecordedS : undefined,
  ]);
  return { counted: Math.round(distanceM), gap: Math.round(unrecordedM ?? 0), seconds: unrecordedS };
};

/** Ends the ride and gives back the times of its points; the server refuses gaps and repetitions. */
async function finish(): Promise<number[]> {
  world().online = true;
  if (m.getOpenRideState() !== null) await mgr.stopTracking();
  await m.recoverGpsDataOnLaunch();
  expect(world().finalized.has(RIDE)).toBe(true);
  expect(buffered()).toEqual([]);
  const points = world().batches.flatMap((b) => b.seqs.map((seq, i) => ({ seq, time: b.times![i]! })));
  const times = points.sort((a, b) => a.seq - b.seq).map((p) => p.time);
  // Each point once, and the order of the numbers is the order of the ride.
  expect(times).toEqual([...new Set(times)].sort((a, b) => a - b));
  return times;
}

/** 20 m recorded, then the phone is off for `seconds`. */
async function rideThenGap(): Promise<void> {
  await mgr.startTracking(RIDE);
  m.stopGpsBackgroundSync();
  for (const metres of [0, 10, 20]) await go(metres);
}

beforeEach(async () => {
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
  await rideThenGap();
});
afterEach(async () => {
  m.stopGpsBackgroundSync();
  // The sending the last call started ends before the environment does.
  await m.retryPendingFinalization().catch(() => false);
  jest.restoreAllMocks();
});

/** The true place after the gap, 340 m from the last point, and a wrong one 920 m from it. */
const TRUE = 360;
const WRONG = -560;

describe('a wrong first position after a gap of 321 s (P9b)', () => {
  test.each([['the app goes on', false], ['the phone was restarted', true]])('%s: no false way, the true ones are recorded', async (_what, restarted) => {
    if (restarted) await killAndReturn();
    await go(WRONG, 321);
    expect(places()).toEqual([0, 10, 20]);
    expect(held()).toBe(WRONG);
    await go(TRUE);
    // The wrong one is left out and the true one waits in its place.
    expect(held()).toBe(TRUE);
    await go(TRUE + 10);
    expect(held()).toBeNull();
    expect(places()).toEqual([0, 10, 20, TRUE, TRUE + 10]);
    for (let i = 2; i <= 20; i += 1) await go(TRUE + i * 10);
    expect(numbers()).toEqual({ counted: 220, gap: 340, seconds: 323 });
    expect(marked()).toEqual([3]);
    expect(await finish()).toHaveLength(24);
  });

  test('all of them in one delivery', async () => {
    now += 330_000;
    await give(located(WRONG, 9), located(TRUE, 7), located(TRUE + 10, 5), located(TRUE + 20, 3));
    expect(places()).toEqual([0, 10, 20, TRUE, TRUE + 10, TRUE + 20]);
    expect(numbers()).toEqual({ counted: 40, gap: 340, seconds: 323 });
  });

  test('two wrong ones in a row, far from each other', async () => {
    await go(WRONG, 321);
    await go(2000);
    await go(TRUE);
    await go(TRUE + 10);
    expect(places()).toEqual([0, 10, 20, TRUE, TRUE + 10]);
    expect(numbers()).toEqual({ counted: 30, gap: 340, seconds: 325 });
    expect(await finish()).toHaveLength(5);
  });

  // The known limit: nothing tells two wrong positions that agree from two true ones.
  test('two wrong ones that agree are recorded, as before', async () => {
    await go(WRONG, 321);
    await go(WRONG + 10);
    await go(TRUE);
    expect(places()).toEqual([0, 10, 20, WRONG, WRONG + 10]);
    expect(numbers()).toEqual({ counted: 30, gap: 580, seconds: 321 });
  });

  test('the rider had stood all the time: the true place is no gap and is recorded at once', async () => {
    await go(WRONG, 321);
    await go(25);
    expect(held()).toBeNull();
    await go(35);
    expect(places()).toEqual([0, 10, 20, 25, 35]);
    expect(numbers()).toMatchObject({ counted: 35, gap: 0 });
    expect(marked()).toEqual([]);
  });

  test('the same one handed over again, or a rough one, decides nothing', async () => {
    await go(WRONG, 321);
    const again = located(WRONG);
    now += 1000;
    await give(again);
    await go(TRUE, 1, 200);
    expect(held()).toBe(WRONG);
    await go(TRUE);
    await go(TRUE + 10);
    expect(places()).toEqual([0, 10, 20, TRUE, TRUE + 10]);
  });

  test('the app is killed while the wrong one waits, and while the true one does', async () => {
    await go(WRONG, 321);
    await killAndReturn();
    await go(TRUE);
    await killAndReturn();
    expect(held()).toBe(TRUE);
    await go(TRUE + 10);
    await go(TRUE + 20);
    expect(places()).toEqual([0, 10, 20, TRUE, TRUE + 10, TRUE + 20]);
    expect(numbers()).toEqual({ counted: 40, gap: 340, seconds: 323 });
    expect(await finish()).toHaveLength(6);
  });
});

describe('a true gap: the result is the one from before, no point is lost', () => {
  test.each([['the app goes on', false], ['the phone was restarted', true]])('%s', async (_what, restarted) => {
    if (restarted) await killAndReturn();
    await go(TRUE, 321);
    await go(TRUE + 10);
    await go(TRUE + 20);
    expect(places()).toEqual([0, 10, 20, TRUE, TRUE + 10, TRUE + 20]);
    expect(marked()).toEqual([3]);
    // Numbers in a row: a new block only for the first point of another process.
    const seqs = buffered().map((p) => p.seq);
    expect(seqs.slice(3).map((seq) => seq - seqs[3]!)).toEqual([0, 1, 2]);
    expect(seqs[3]! - seqs[2]! === 1).toBe(!restarted);
    expect(numbers()).toEqual({ counted: 40, gap: 340, seconds: 321 });
    expect(stored('current_stats').gpsActiveTimeS).toBe(329);
    expect(await finish()).toHaveLength(6);
  });

  test('then one wrong position: the true one before it is not the one left out', async () => {
    await go(TRUE, 321);
    await go(WRONG);
    await go(TRUE + 20);
    await go(TRUE + 30);
    expect(places()).toEqual([0, 10, 20, TRUE, TRUE + 20, TRUE + 30]);
    expect(numbers()).toEqual({ counted: 50, gap: 340, seconds: 321 });
    expect(marked()).toEqual([3]);
    expect(await finish()).toHaveLength(6);
  });

  test('then one so far that nobody gets there even from before the gap: it leaves nothing out', async () => {
    await go(TRUE, 321);
    await go(60_000);
    expect(places()).toEqual([0, 10, 20, TRUE]);
    await go(TRUE + 20);
    expect(places()).toEqual([0, 10, 20, TRUE, TRUE + 20]);
    expect(numbers()).toEqual({ counted: 40, gap: 340, seconds: 321 });
  });

  test('a fast descent, 90 km/h', async () => {
    await go(8000, 321, 5, 25);
    for (let i = 1; i <= 10; i += 1) await go(8000 + i * 50, 2, 5, 25);
    expect(places()).toHaveLength(14);
    expect(numbers()).toEqual({ counted: 520, gap: 7980, seconds: 321 });
  });

  test('a ferry, 35 km/h', async () => {
    await go(3000, 321, 5, 10);
    for (let i = 1; i <= 10; i += 1) await go(3000 + i * 20, 2, 5, 10);
    expect(places()).toHaveLength(14);
    expect(numbers()).toEqual({ counted: 220, gap: 2980, seconds: 321 });
  });

  test('positions 100 s apart, each after a gap', async () => {
    for (let i = 1; i <= 4; i += 1) await go(20 + i * 300, 100);
    await go(1230);
    expect(places()).toEqual([0, 10, 20, 320, 620, 920, 1220, 1230]);
    expect(marked()).toEqual([3, 4, 5, 6]);
    expect(numbers()).toEqual({ counted: 30, gap: 1200, seconds: 400 });
  });

  test('the next one stands on the same spot: the one that waited is recorded', async () => {
    await go(TRUE, 321);
    await go(TRUE + 1, 2, 5, 0);
    expect(held()).toBeNull();
    expect(places()).toEqual([0, 10, 20, TRUE]);
    expect(numbers()).toEqual({ counted: 20, gap: 340, seconds: 321 });
  });
});

// The accepted limit Z1: worse than before #876 (290 m and all 26 true ones). Three positions do not tell
// it from the wrong first one followed by two true ones, the case this code is for.
test('a true gap, then two wrong ones that agree: they win, and the true ones wait until the way back is possible', async () => {
  await go(30);
  await go(40);
  const first = 380; // 340 m further
  const wrong = first - 920;
  await go(first, 321);
  await go(wrong);
  await go(wrong);
  const later = Array.from({ length: 25 }, (_, i) => first + (i + 1) * 10);
  for (const metres of later) await go(metres);
  expect(places()).toEqual([0, 10, 20, 30, 40, wrong, wrong, ...later.slice(-4)]);
  expect(numbers()).toEqual({ counted: 1210, gap: 580, seconds: 323 });
  expect(await finish()).toHaveLength(11);
});

// The filter refuses everything over 120 km/h. Before, the first position in the train was recorded
// and 1560 m of the train's way were counted once it slowed down; now the gap lasts until then.
test('a train, 140 km/h: nothing of its way is counted', async () => {
  let metres = 6000;
  await go(metres, 321, 5, 39);
  for (let i = 0; i < 20; i += 1) await go((metres += 78), 2, 5, 39);
  const slow = metres;
  for (let i = 1; i <= 20; i += 1) await go(slow + i * 10);
  expect(places()).toEqual([0, 10, 20, ...Array.from({ length: 21 }, (_, i) => slow + i * 10)]);
  expect(numbers()).toEqual({ counted: 220, gap: slow - 20, seconds: 361 });
  expect(await finish()).toHaveLength(24);
});

describe('no other position comes: the one that waits is recorded, once', () => {
  beforeEach(() => go(TRUE, 321));
  const whole = { counted: 20, gap: 340, seconds: 321 };

  test('STOP right after the gap', async () => {
    now += 1000;
    const result = await mgr.stopTracking();
    expect(result.pendingUpload).toBe(4);
    expect(numbers()).toEqual(whole);
    expect(await finish()).toHaveLength(4);
    expect(world().finalized.get(RIDE)!.distance).toBeCloseTo(20, 0);
  });

  test('a restart, then STOP', async () => {
    await killAndReturn();
    expect(await finish()).toHaveLength(4);
    expect(numbers()).toEqual(whole);
  });

  test('a pause: recorded with it, the way of the pause is not counted', async () => {
    await mgr.pauseTracking();
    expect(held()).toBeNull();
    expect(places()).toEqual([0, 10, 20, TRUE]);
    expect(numbers()).toEqual(whole);
    now += 600_000;
    expect(await mgr.resumeTracking()).toBe(true);
    m.stopGpsBackgroundSync();
    await go(5000);
    await go(5010);
    expect(places()).toEqual([0, 10, 20, TRUE, 5000, 5010]);
    expect(marked()).toEqual([3, 4]);
    expect(numbers()).toEqual({ ...whole, counted: 30 });
    expect(await finish()).toHaveLength(6);
  });

  test('the rider stands 5 minutes, then a pause or STOP: the time standing is left out as before', async () => {
    now += 300_000;
    const disk = new Map(world().mem);
    await mgr.pauseTracking();
    // With the 2 s before the first position of the ride.
    expect(stored('current_stats').stoppedS).toBe(302);
    for (const restarted of [false, true]) {
      world().mem = new Map(disk);
      if (restarted) await killAndReturn();
      expect((await mgr.stopTracking()).stoppedSeconds).toBe(302);
    }
  });

  test('signing out; the account comes back and ends the ride', async () => {
    m.setActiveGpsOwner(null);
    expect(held()).toBe(TRUE);
    now += 60_000;
    m.setActiveGpsOwner(1);
    expect(await finish()).toHaveLength(4);
    expect(numbers()).toEqual(whole);
  });

  test('ended from the crash screen', async () => {
    await killAndReturn();
    await m.endOpenRideOnPhone();
    expect(numbers()).toEqual(whole);
    expect(await finish()).toHaveLength(4);
  });

  test('another ride begins', async () => {
    world().serverOwners.set(902, 1);
    await mgr.startTracking(902);
    m.stopGpsBackgroundSync();
    expect(places()).toEqual([0, 10, 20, TRUE]);
    expect(gaps.getRideGap(RIDE)).toEqual({ metres: expect.closeTo(340, 0), seconds: 321 });
    expect(held()).toBeNull();
  });
});

describe('the clock is set back right after the gap: as before', () => {
  // After 5 s the third position is newer than the last point again: it needs no shift and no mark.
  test.each([[5, 1, [3]], [60, 6, [3, 4]], [3600, 6, [3, 4]]])('by %i s', async (back, passedS, marks) => {
    await go(TRUE, 321);
    ahead = -back * 1000;
    for (const i of [1, 2, 3, 4]) await go(TRUE + i * 10);
    // The third position of the run is the first one recorded after a set-back (#696).
    expect(places()).toEqual([0, 10, 20, TRUE, TRUE + 30, TRUE + 40]);
    expect(marked()).toEqual(marks);
    const times = buffered().map((p) => p.timestamp);
    expect(times[4]! - times[3]!).toBeCloseTo(passedS, 3);
    expect(times[5]! - times[4]!).toBeCloseTo(2, 3);
    expect(numbers()).toEqual({ counted: 60, gap: 340, seconds: 321 });
    expect(await finish()).toHaveLength(6);
  });
});

describe('killed at any write: each point once, the way once', () => {
  const STEPS: [string, () => Promise<unknown>, () => Promise<unknown>][] = [
    ['a true gap', () => go(TRUE, 321), () => go(TRUE + 10)],
    ['a wrong one is left out', () => go(WRONG, 321), async () => { await go(TRUE); await go(TRUE + 10); }],
    ['a wrong one is left out, the rider stood', () => go(WRONG, 321), () => go(25)],
    ['STOP', () => go(TRUE, 321), () => mgr.stopTracking()],
    ['a pause', () => go(TRUE, 321), () => mgr.pauseTracking()],
  ];
  test.each(STEPS)('%s', async (name, first, step) => {
    const disk = new Map(world().mem);
    const at = now;
    let deaths = 0;
    for (let op = 1; ; op += 1) {
      resetWorld();
      world().online = false;
      world().serverOwners.set(RIDE, 1);
      world().mem = new Map(disk);
      now = at;
      await killAndReturn();
      world().ops = 0;
      world().crashAtOp = op;
      const dies = async (act: () => Promise<unknown>) => {
        if (world().crashAtOp === null) return;
        await act().catch((e: Error) => expect(e.message).toBe(KILLED));
      };
      await dies(first);
      await dies(step);
      const dead = world().crashAtOp === null;
      world().crashAtOp = null;
      await killAndReturn();
      const open = m.getOpenRideState();
      if (open === 'paused') await mgr.resumeTracking();
      m.stopGpsBackgroundSync();
      const back = now / 1000;
      const last = name.endsWith('stood') ? 35 : TRUE + 30;
      if (open) for (const metres of [last, last + 10, last + 20]) await go(metres);
      const { counted, gap } = numbers();
      // Not a metre of the way to the wrong place and back.
      expect(counted + gap).toBeLessThanOrEqual(last + 20);
      if (!name.startsWith('a wrong')) expect(places().every((p) => p >= 0)).toBe(true);
      expect(places()).not.toContain(WRONG);
      expect((await finish()).filter((t) => t > back)).toHaveLength(open ? 3 : 0);
      if (!dead) break;
      deaths += 1;
    }
    expect(deaths).toBeGreaterThanOrEqual(5);
  });
});
