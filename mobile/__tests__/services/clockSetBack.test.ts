/* eslint-env jest */
/**
 * The phone clock is set back during a ride (#696): recording goes on, with a marked gap.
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


const times = () => buffered().map((p) => p.timestamp);
const rising = (t: number[]) => t.every((x, i) => i === 0 || x > t[i - 1]!);
const SPEED = 5;

describe.each([5, 60, 3600])('the clock is set back by %i s during the ride', (back) => {
  test('recording goes on, the times keep rising, the first point after it is marked', async () => {
    await start();
    await go(0);
    for (const m of [5, 10, 15]) await go(m);
    await setBack(back);
    for (const m of [20, 25, 30, 35, 40, 45]) await go(m);
    // The first two positions of the run are not recorded; the third and what follows are.
    expect(metresOf(buffered())).toEqual([0, 5, 10, 15, 30, 35, 40, 45]);
    expect(rising(times())).toBe(true);
    expect(buffered().map((p) => Boolean(p.segment_break))).toEqual([false, false, false, false, false, false, false, false].map((_, i) => i === 4));
    // The way is near, so it is not a gap in the distance.
    expect(numbers().gap).toBe(0);
    expect(await finish()).toHaveLength(8);
  });

  test('the way of the lost time is a gap, not a part of the distance', async () => {
    await start();
    await go(0);
    await go(10);
    await setBack(back);
    for (const m of [500, 501, 502, 503]) await go(m);
    expect(metresOf(buffered())).toEqual([0, 10, 502, 503]);
    expect(numbers()).toEqual({ counted: 10, gap: 492, noted: 492 });
    expect(gaps.getRideGap(RIDE)?.seconds).toBeGreaterThan(0);
    expect(buffered().map((p) => Boolean(p.segment_break))).toEqual([false, false, true, false]);
    expect(rising(times())).toBe(true);
    expect(await finish()).toHaveLength(4);
  });

  test('after a restart of the app: the same, and the time of the gap is not known', async () => {
    await start();
    await go(0);
    await go(10);
    await setBack(back);
    await go(20);
    await killAndReturn();
    ahead = -(back + 10) * 1000; // the restart took its seconds too
    for (const m of [500, 501, 502, 503]) await go(m);
    expect(metresOf(buffered())).toEqual([0, 10, 502, 503]);
    expect(rising(times())).toBe(true);
    expect(gaps.getRideGap(RIDE)).toEqual({ metres: expect.closeTo(492, -1), seconds: undefined });
    expect(await finish()).toHaveLength(4);
  });

  test('a single stale position in between is still dropped', async () => {
    await start();
    await go(0);
    await go(10);
    await position(0, back);
    await go(20);
    await go(30);
    expect(metresOf(buffered())).toEqual([0, 10, 20, 30]);
    expect(buffered().some((p) => p.segment_break)).toBe(false);
  });
});

test('two old positions and then the present: nothing changes', async () => {
  await start();
  await go(0);
  await go(10);
  await position(0, 60);
  await position(5, 59);
  await go(20);
  expect(metresOf(buffered())).toEqual([0, 10, 20]);
});

test('old positions that do not go on in order are not a clock set back', async () => {
  await start();
  await go(0);
  await go(10);
  for (const age of [60, 62, 59, 61]) await position(0, age);
  await go(20);
  expect(metresOf(buffered())).toEqual([0, 10, 20]);
});

test('the first position from the future: recording does not stop when the present follows', async () => {
  await start();
  await go(0);
  ahead = 3600_000;
  await go(10);
  ahead = 0;
  for (const m of [20, 30, 40, 50]) await go(m);
  expect(metresOf(buffered())).toEqual([0, 10, 40, 50]);
  expect(rising(times())).toBe(true);
  expect(await finish()).toHaveLength(4);
});

/** Positions delivered together, each `age` seconds old. */
async function batch(list: [metres: number, age: number][]): Promise<void> {
  const at = ([metres, age]: [number, number]) => ({
    coords: { latitude: 52 + metres / 111_195, longitude: 21, altitude: 100, speed: SPEED, accuracy: 5 },
    timestamp: now + ahead - age * 1000,
  });
  await world().taskHandler!({ data: { locations: list.map(at) } });
}

describe('a pause after the clock was set back (#696)', () => {
  test.each([5, 3600])('%i s back, a pause, a resume: the times keep rising and nothing is lost', async (back) => {
    await start();
    for (const m of [0, 10, 20]) await go(m);
    await setBack(back);
    for (const m of [30, 40, 50, 60, 70]) await go(m);
    const before = buffered().length;
    await mgr.pauseTracking();
    now += 30_000;
    await mgr.resumeTracking();
    now += 1000;
    for (const m of [500, 510, 520]) await go(m);
    expect(buffered()).toHaveLength(before + 3);
    expect(rising(times())).toBe(true);
    // The way of the pause is not counted.
    expect(numbers()).toEqual({ counted: 90, gap: 0, noted: 0 });
    expect(await finish()).toHaveLength(before + 3);
  });

  test('the clock set back during the pause: the ride goes on after the last point', async () => {
    await start();
    for (const m of [0, 10, 20]) await go(m);
    await mgr.pauseTracking();
    now += 30_000;
    await setBack(3600);
    await mgr.resumeTracking();
    now += 1000;
    for (const m of [500, 510, 520]) await go(m);
    expect(metresOf(buffered())).toEqual([0, 10, 20, 500, 510, 520]);
    expect(rising(times())).toBe(true);
    expect(numbers()).toEqual({ counted: 40, gap: 0, noted: 0 });
    expect(await finish()).toHaveLength(6);
  });
});

describe('positions delivered twice or late are not a clock set back (#696)', () => {
  test('the same batch twice: each position once', async () => {
    await start();
    now += 6000;
    const same: [number, number][] = [0, 1, 2, 3, 4, 5].map((i) => [i * 10, 5 - i]);
    await batch(same);
    await batch(same);
    await batch(same);
    expect(metresOf(buffered())).toEqual([0, 10, 20, 30, 40, 50]);
    expect(numbers().counted).toBe(50);
    expect(buffered().some((p) => p.segment_break)).toBe(false);
    expect(await finish()).toHaveLength(6);
  });

  test('an older batch after a newer one is left out', async () => {
    await start();
    now += 12_000;
    await batch([0, 1, 2, 3, 4, 5].map((i) => [100 + i * 10, 5 - i] as [number, number]));
    await batch([0, 1, 2, 3, 4, 5].map((i) => [i * 10, 11 - i] as [number, number]));
    expect(metresOf(buffered())).toEqual([100, 110, 120, 130, 140, 150]);
    expect(numbers()).toEqual({ counted: 50, gap: 0, noted: 0 });
    await go(160);
    expect(metresOf(buffered()).at(-1)).toBe(160);
    expect(rising(times())).toBe(true);
  });
});

describe.each([15, 20, 60])('positions come in batches of %i, a second apart (#696)', (n) => {
  /** The next batch: `n` positions, the newest taken now, five metres apart. */
  let metres = 0;
  const next = async () => {
    now += n * 1000;
    const list = Array.from({ length: n }, (_, i): [number, number] => [(metres += 5), n - 1 - i]);
    await batch(list);
  };

  beforeEach(() => {
    metres = 0;
  });

  test.each([90, 3600])('the clock set back by %i s: the first batch is lost, the others are recorded', async (back) => {
    await start();
    await next();
    await next();
    const before = buffered().length;
    expect(before).toBe(2 * n);
    await setBack(back);
    for (let i = 0; i < 4; i += 1) await next();
    expect(buffered()).toHaveLength(before + 3 * n);
    expect(rising(times())).toBe(true);
    expect(buffered().filter((p) => p.segment_break)).toHaveLength(1);
    expect(await finish()).toHaveLength(before + 3 * n);
  });

  test('a late batch after a newer one, then the present: nothing is lost, nothing is shifted', async () => {
    await start();
    await next();
    const late: [number, number][] = Array.from({ length: n }, (_, i) => [i * 5, 2 * n - i]);
    await batch(late);
    await next();
    expect(buffered()).toHaveLength(2 * n);
    expect(buffered().some((p) => p.segment_break)).toBe(false);
    expect(rising(times())).toBe(true);
  });
});

describe('batches of different sizes, one after another (#774)', () => {
  /** A batch of `n` positions, the newest taken now, five metres apart; the next comes `n` s later. */
  let metres = 0;
  const send = async (n: number, extraAge = (_i: number) => 0) => {
    now += n * 1000;
    await batch(Array.from({ length: n }, (_, i): [number, number] => [(metres += 5), n - 1 - i + extraAge(i)]));
  };
  beforeEach(() => {
    metres = 0;
  });

  test.each([
    [5, 15],
    [10, 30],
    [3, 8],
  ])('alternating %i and %i: at most two deliveries are lost after a set-back', async (small, big) => {
    await start();
    for (const n of [small, big, small, big]) await send(n);
    const before = buffered().length;
    expect(before).toBe(2 * (small + big));
    await setBack(600);
    const sizes = [small, big, small, big, small, big];
    for (const n of sizes) await send(n);
    const lost = sizes.slice(0, 2).reduce((a, b) => a + b, 0);
    expect(buffered().length).toBeGreaterThanOrEqual(before + sizes.reduce((a, b) => a + b, 0) - lost);
    expect(rising(times())).toBe(true);
    expect(buffered().filter((p) => p.segment_break)).toHaveLength(1);
  });

  // The probe of #774: before the deliveries were compared, nearly all of these were lost.
  test.each([
    [5, 15, 600],
    [15, 5, 600],
    [5, 15, 3600],
    [15, 5, 3600],
  ])('600 positions in batches of %i and %i, the clock set back by %i s: one batch is lost', async (first, second, back) => {
    await start();
    for (const n of [first, second]) await send(n);
    const before = buffered().length;
    expect(before).toBe(first + second);
    await setBack(back);
    for (let sent = 0; sent < 600; sent += first + second) {
      await send(first);
      await send(second);
    }
    expect(buffered()).toHaveLength(before + 600 - first);
    expect(rising(times())).toBe(true);
    expect(buffered().filter((p) => p.segment_break)).toHaveLength(1);
    // Five metres a second: the time over the lost batch is the one that passed.
    const [lastS, nextS] = times().slice(before - 1, before + 1);
    const [lastM, nextM] = metresOf(buffered()).slice(before - 1, before + 1);
    expect(Math.abs(nextS! - lastS! - (nextM! - lastM!) / 5)).toBeLessThanOrEqual(1);
  });

  test('the clock set back in the middle of a batch: the times still rise, the rest is recorded', async () => {
    await start();
    await send(10);
    await send(10);
    const before = buffered().length;
    // The clock is set back after the 5th position of the next batch.
    now += 10_000;
    const list: [number, number][] = Array.from({ length: 10 }, (_, i) => [(metres += 5), 9 - i + (i >= 5 ? 600 : 0)]);
    await batch(list);
    await setBack(600);
    for (let i = 0; i < 4; i += 1) await send(10);
    expect(rising(times())).toBe(true);
    expect(buffered().filter((p) => p.segment_break).length).toBeLessThanOrEqual(1);
    // Two batches, and the part of the broken one, are the most that is lost.
    expect(buffered().length).toBeGreaterThanOrEqual(before + 5 + 20 - 10);
  });

  test.each([5, 20, 60])('set back in the middle of batches of %i: the next delivery is not lost whole (B1)', async (n) => {
    await start();
    await send(n);
    await send(n);
    // The clock goes back in the middle of this batch: its greatest time is from before it.
    now += n * 1000;
    const half = Math.floor(n / 2);
    await batch(
      Array.from({ length: n }, (_, i): [number, number] => [(metres += 5), n - 1 - i + (i >= half ? 600 : 0)]),
    );
    await setBack(600);
    for (let i = 0; i < 4; i += 1) await send(n);
    expect(rising(times())).toBe(true);
    // About half of the broken batch is lost, not the next delivery too: 3, 10 and 30 of 7 batches.
    expect(7 * n - buffered().length).toBeLessThanOrEqual(Math.ceil(n / 2) + 1);
  });

  test('one long batch that is processed slowly is a late batch, not a clock set back', async () => {
    await start();
    await send(10);
    const base = performance.now();
    let slow = 0;
    const spy = jest.spyOn(performance, 'now').mockImplementation(() => base + (slow += 150));
    try {
      // 20 positions older than the last one, processed in about 3 s: one delivery.
      now += 1000;
      await batch(Array.from({ length: 20 }, (_, i): [number, number] => [i, 40 - i]));
    } finally {
      spy.mockRestore();
    }
    expect(buffered().some((p) => p.segment_break)).toBe(false);
    expect(buffered()).toHaveLength(10);
  });
});
