/* eslint-env jest */
/**
 * The phone clock is set back while the first, old position waits for the next one (#899): every
 * position after it has an earlier time, and all of them were passed over.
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
/** What the phone slept since then: `performance.now()` does not count it. */
let slept = 0;
let m: typeof import('../../src/services/GpsSyncManager');
let gaps: typeof import('../../src/services/rideGaps');
let mgr: InstanceType<typeof m.GpsSyncManager>;

function launch(owner: number | null = 1): void {
  jest.resetModules();
  world().taskHandler = null;
  born = now;
  slept = 0;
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
  slept = 0;
  jest.spyOn(Date, 'now').mockImplementation(() => now + ahead);
  jest.spyOn(performance, 'now').mockImplementation(() => now - born - slept);
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  launch();
});
afterEach(() => {
  m.stopGpsBackgroundSync();
  jest.restoreAllMocks();
});

/** The phone sleeps: true time passes, `performance.now()` does not move. */
const sleep = (seconds: number) => {
  now += seconds * 1000;
  slept += seconds * 1000;
};
const truePoints = () => metresOf(buffered()).filter((x) => x >= 0).length;
const oldPoints = () => metresOf(buffered()).filter((x) => x < 0).length;
const rising = () => buffered().every((p, i, all) => i === 0 || p.timestamp > all[i - 1]!.timestamp);
/** `n` true positions, a second and five metres apart, from the place of the start. */
async function ride(n: number): Promise<void> {
  for (let i = 0; i < n; i += 1) await go(i * 5);
}
/** The first position is one the phone remembers, from 102 s ago and `metres` away; it waits. */
async function oldOneWaits(metres: number, resumed = false): Promise<void> {
  await start();
  if (resumed) {
    await go(0);
    await go(5);
    await mgr.pauseTracking();
    now += 60_000;
    await mgr.resumeTracking();
    now += 1000;
  }
  await position(-metres, 102);
  expect(isHeld()).toBe(true);
}

describe.each([['the start', false], ['a resume', true]])('the clock set back while the first position after %s waits', (_what, resumed) => {
  const before = resumed ? { points: 2, way: 5 } : { points: 0, way: 0 };

  // From 95 to 108 s the times of the true ones begin about where the old one is.
  test.each([12, 60, 95, 100, 103, 106, 108, 120, 600])('%i s: recording goes on, the way from the old place is not counted', async (back) => {
    for (const metres of [300, 700]) {
      if (metres === 700) {
        m.stopGpsBackgroundSync();
        resetWorld();
        world().online = false;
        world().serverOwners.set(RIDE, 1);
        ahead = 0;
        launch();
      }
      await oldOneWaits(metres, resumed);
      await setBack(back);
      await ride(60);
      // As after a set-back during a ride: at most two single positions are lost.
      expect(truePoints() - before.points).toBeGreaterThanOrEqual(58);
      expect(numbers().counted).toBeLessThanOrEqual(before.way + 295);
      expect(numbers().counted).toBeGreaterThanOrEqual(before.way + 285);
      expect(rising()).toBe(true);
      expect(isHeld()).toBe(false);
    }
  });

  test('a ride longer than the set-back', async () => {
    await oldOneWaits(700, resumed);
    await setBack(120);
    await ride(300);
    expect(truePoints() - before.points).toBeGreaterThanOrEqual(298);
    expect(numbers().counted).toBeGreaterThanOrEqual(before.way + 1485);
    expect(numbers().counted).toBeLessThanOrEqual(before.way + 1495);
    expect(rising()).toBe(true);
    const points = buffered().length;
    expect(await finish()).toHaveLength(points);
  });

  test.each([60, 600])('%i s, in batches of 20: at most one batch is lost', async (back) => {
    await oldOneWaits(700, resumed);
    await setBack(back);
    for (let b = 0; b < 4; b += 1) {
      now += 20_000;
      const locations = Array.from({ length: 20 }, (_, i) => ({
        coords: { latitude: 52 + ((b * 20 + i) * 5) / 111_195, longitude: 21, altitude: 100, speed: 5, accuracy: 5 },
        timestamp: now + ahead - (19 - i) * 1000,
      }));
      await world().taskHandler!({ data: { locations } });
    }
    expect(truePoints() - before.points).toBeGreaterThanOrEqual(60);
    expect(numbers().counted).toBeLessThanOrEqual(before.way + 395);
    expect(rising()).toBe(true);
  });

  test.each([['before', true], ['after', false]])('the app is killed, the clock set back %s that', async (_when, first) => {
    await oldOneWaits(700, resumed);
    if (first) await setBack(600);
    await killAndReturn();
    if (!first) await setBack(600);
    await ride(60);
    expect(truePoints() - before.points).toBeGreaterThanOrEqual(58);
    expect(numbers().counted).toBeLessThanOrEqual(before.way + 295);
    expect(rising()).toBe(true);
  });

  test('STOP: the old one is the only point, as without a set-back', async () => {
    await oldOneWaits(700, resumed);
    await setBack(600);
    expect(await finish()).toHaveLength(before.points + 1);
    expect(world().finalized.get(RIDE)!.distance).toBeCloseTo(before.way, 0);
  });
});

// Near, it may as well be the true first one of a phone whose clock was fast and is now right.
test.each([60, 600])('the old place is near, %i s back: its way is a part of the ride', async (back) => {
  await oldOneWaits(20);
  await setBack(back);
  await ride(60);
  expect(truePoints()).toBeGreaterThanOrEqual(58);
  expect(numbers().counted).toBeGreaterThanOrEqual(305);
  expect(numbers().counted).toBeLessThanOrEqual(315);
  expect(rising()).toBe(true);
});

test('positions far from each other: only the way from the old place is not counted', async () => {
  await oldOneWaits(700);
  await setBack(600);
  for (let i = 0; i < 20; i += 1) await go(i * 100, 10);
  expect(truePoints()).toBeGreaterThanOrEqual(18);
  expect(numbers()).toEqual({ counted: 1900, gap: 0, noted: 0 });
});

test('another process, whose clock happens to agree with the one of the start', async () => {
  now += 119_000; // The app was open for two minutes before the start.
  await oldOneWaits(700);
  await setBack((now + 5000 - START) / 1000);
  await killAndReturn();
  await ride(60);
  expect(oldPoints()).toBe(1);
  expect(truePoints()).toBeGreaterThanOrEqual(58);
  expect(numbers().counted).toBeLessThanOrEqual(295);
  expect(rising()).toBe(true);
});

test('a ride of 900 positions, 600 s back', async () => {
  await oldOneWaits(700);
  await setBack(600);
  for (let i = 0; i < 45; i += 1) {
    now += 20_000;
    await world().taskHandler!({
      data: {
        locations: Array.from({ length: 20 }, (_, k) => ({
          coords: { latitude: 52 + ((i * 20 + k) * 5) / 111_195, longitude: 21, altitude: 100, speed: 5, accuracy: 5 },
          timestamp: now + ahead - (19 - k) * 1000,
        })),
      },
    });
  }
  expect(truePoints()).toBeGreaterThanOrEqual(880);
  expect(numbers().counted).toBeLessThanOrEqual(4495);
});

describe('not a clock set back', () => {
  test('one position older still decides nothing', async () => {
    await oldOneWaits(700);
    now += 6000;
    await position(-300, 130);
    expect(isHeld()).toBe(true);
    expect(buffered()).toEqual([]);
    await ride(60);
    expect([truePoints(), oldPoints()]).toEqual([60, 0]);
    expect(numbers()).toEqual({ counted: 295, gap: 0, noted: 0 });
  });

  test.each([20, 600])('the phone slept for %i s, then one position older still: it decides nothing', async (asleep) => {
    await oldOneWaits(700);
    sleep(asleep);
    await position(-300, asleep + 130);
    expect(isHeld()).toBe(true);
    expect(buffered()).toEqual([]);
  });

  test('the clock set forward, then one position older still: it decides nothing', async () => {
    await oldOneWaits(700);
    await setBack(-600);
    await position(-300, 730);
    expect(isHeld()).toBe(true);
    expect(buffered()).toEqual([]);
  });
});

test('the phone slept, then its clock was set back', async () => {
  await oldOneWaits(700);
  sleep(300);
  await setBack(600);
  await ride(60);
  expect(truePoints()).toBeGreaterThanOrEqual(58);
  expect(numbers().counted).toBeLessThanOrEqual(295);
  expect(rising()).toBe(true);
});

// Another process does not know the clock: after 60 s back the next position is later than the old one
// and says nothing of it, so the way between them is counted, as before.
test.each([60, 600])('%i s back, the app is killed at any write of the position after it: each point once', async (back) => {
  let deaths = 0;
  for (let op = 1; ; op += 1) {
    resetWorld();
    world().online = false;
    world().serverOwners.set(RIDE, 1);
    ahead = 0;
    m.stopGpsBackgroundSync();
    launch();
    await oldOneWaits(700);
    await setBack(back);
    now += 1000;
    world().ops = 0;
    world().crashAtOp = op;
    const dead = await position(0).then(() => world().crashAtOp === null, (error: Error) => {
      expect(error.message).toBe(KILLED);
      return true;
    });
    world().crashAtOp = null;
    await killAndReturn();
    for (let i = 1; i <= 20; i += 1) await go(i * 5);
    expect(metresOf(buffered()).filter((x) => x > 0).length).toBeGreaterThanOrEqual(18);
    expect(oldPoints()).toBe(1);
    expect(rising()).toBe(true);
    if (back === 600) expect(numbers().counted).toBeLessThanOrEqual(100);
    await finish();
    if (!dead) break;
    deaths += 1;
  }
  expect(deaths).toBeGreaterThanOrEqual(1);
});
