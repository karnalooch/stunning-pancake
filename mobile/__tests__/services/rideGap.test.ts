/* eslint-env jest */
/**
 * A part of the ride the phone did not record (#497): told apart, never added to
 * the distance, counted once whatever write the process dies at. GPS code is real.
 */
import { KILLED, resetWorld, SEQ_BLOCK, world } from './support/gpsWorld';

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
let m: typeof import('../../src/services/GpsSyncManager');
let gaps: typeof import('../../src/services/rideGaps');
let mgr: InstanceType<typeof m.GpsSyncManager>;

function launch(): void {
  jest.resetModules();
  world().taskHandler = null;
  /* eslint-disable @typescript-eslint/no-require-imports */
  m = require('../../src/services/GpsSyncManager');
  gaps = require('../../src/services/rideGaps');
  /* eslint-enable @typescript-eslint/no-require-imports */
  m.setActiveGpsOwner(1);
  mgr = new m.GpsSyncManager('dev', 1);
}
async function killAndReturn(): Promise<void> {
  m.stopGpsBackgroundSync();
  launch();
  await m.restoreRideTrackingAfterRelaunch();
}

/** Where the rider is (metres north of the start) and when. */
let metres = 0;
let at = 0;
async function go(distance: number, seconds: number): Promise<void> {
  metres += distance;
  at += seconds;
  const coords = {
    latitude: 52 + (metres / 6371e3) * (180 / Math.PI), longitude: 21, altitude: 100, speed: 5, accuracy: 5,
  };
  await world().taskHandler!({ data: { locations: [{ coords, timestamp: at * 1000 }] } });
}
const ride = async (points: number) => {
  for (let i = 0; i < points; i += 1) await go(10, 2);
};

const stored = (key: string) => JSON.parse(world().mem.get(key) ?? 'null');
const numbers = () => {
  const { distanceM, unrecordedM } = stored('current_stats');
  return [Math.round(distanceM), Math.round(unrecordedM ?? 0), Math.round(gaps.getRideGapM(RIDE))];
};
/** Seconds of the gaps: what the screens get, and the note for the history. */
const seconds = () => [stored('current_stats').unrecordedS, gaps.getRideGap(RIDE).seconds];
const marked = () =>
  (stored('gps_buffer') as { seq: number; segment_break?: boolean }[]).filter((p) => p.segment_break).map((p) => p.seq);

beforeEach(async () => {
  resetWorld();
  world().online = false;
  world().serverOwners.set(RIDE, 1);
  metres = 0;
  at = 1_900_000_000;
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  launch();
  await mgr.startTracking(RIDE);
  await ride(3); // 20 m
});
afterEach(() => {
  m.stopGpsBackgroundSync();
  jest.restoreAllMocks();
});

test('a gap under 90 s is counted as until now; a longer one is told apart', async () => {
  await go(300, 89);
  expect(numbers()).toEqual([320, 0, 0]);
  await go(700, 91);
  await ride(2);
  expect(numbers()).toEqual([340, 700, 700]);
  expect(marked()).toEqual([5]);
});

test('several gaps in one ride add up and each marks one point', async () => {
  await go(700, 120);
  await ride(2);
  await go(400, 300);
  await ride(2);
  expect(numbers()).toEqual([60, 1100, 1100]);
  expect(marked()).toEqual([4, 7]);
});

test.each([32, 58, 3600])('standing for %i s is not a gap', async (seconds) => {
  await go(10, seconds);
  await ride(1);
  expect(numbers()).toEqual([40, 0, 0]);
  expect(marked()).toEqual([]);
});

test('a pause is not a gap, whatever way was made during it; a gap after it is', async () => {
  await go(700, 120);
  await mgr.pauseTracking();
  metres += 5000;
  at += 1800;
  await mgr.resumeTracking();
  await ride(3);
  expect(numbers()).toEqual([40, 700, 700]);
  expect(marked()).toEqual([4, 5]);
  await go(200, 100);
  expect(numbers()).toEqual([40, 900, 900]);
});

test('the process is killed and returns after a while: the way between is told apart', async () => {
  await killAndReturn();
  await go(700, 240);
  await killAndReturn();
  await ride(2);
  expect(numbers()).toEqual([40, 700, 700]);
});

describe('the app is restarted during a ride: new points are numbered in a new block (#542)', () => {
  const places = () => (stored('gps_buffer') as { seq: number }[]).map((p) => p.seq % SEQ_BLOCK);
  const finish = async () => {
    world().online = true;
    await mgr.stopTracking();
    // The fake server refuses a block with a gap or a number used twice.
    expect(world().finalized.has(RIDE)).toBe(true);
    return world().batches.flatMap((b) => b.seqs).length;
  };

  test.each([
    [89, [340, 0, 0], []],
    [91, [40, 300, 300], [1]],
  ])('a break of %i s', async (seconds, expected, markedPlaces) => {
    await killAndReturn();
    await go(300, seconds);
    await ride(2);
    expect(places()).toEqual([1, 2, 3, 1, 2, 3]);
    expect(numbers()).toEqual(expected);
    expect(marked().map((seq) => seq % SEQ_BLOCK)).toEqual(markedPlaces);
    expect(await finish()).toBe(6);
    expect(Math.round(gaps.getRideGapM(RIDE))).toBe(expected[2]);
  });

  test('the phone forgot points it had sent: the gap begins at the last one it knows', async () => {
    const disk = new Map(world().mem);
    await ride(2);
    world().online = true;
    await m.processGpsOutbox(5);
    await m.uploadBufferSnapshot(5);
    world().online = false;
    world().mem = disk;
    await killAndReturn();
    await go(700, 240);
    expect(numbers()).toEqual([20, 720, 720]);
    expect(marked().map((seq) => seq % SEQ_BLOCK)).toEqual([1]);
  });
});

test('killed at any write of the point after a gap: the way is counted exactly once', async () => {
  const start = new Map(world().mem);
  const [m0, at0] = [metres, at];
  let died = 0;
  for (let op = 1; ; op += 1) {
    world().mem = new Map(start);
    [metres, at] = [m0, at0];
    await killAndReturn();
    world().ops = 0;
    world().crashAtOp = op;
    await go(700, 240).catch((e: Error) => expect(e.message).toBe(KILLED));
    const survived = world().crashAtOp !== null;
    world().crashAtOp = null;
    await killAndReturn();
    await ride(2);
    const [distance, gap, kept] = numbers();
    expect(seconds()).toEqual(gap === 700 ? [240, 240] : [242, 242]);
    // Killed before the point was counted, the gap reaches to the next one, 10 m further.
    expect(distance! + gap!).toBe(740);
    expect([700, 710]).toContain(gap);
    expect(kept).toBe(gap);
    if (survived) break;
    died += 1;
  }
  expect(died).toBeGreaterThanOrEqual(5);
});

describe('the time of the gaps, for a true average (#565)', () => {
  test('several gaps add up; riding and standing do not count', async () => {
    expect(seconds()).toEqual([0, undefined]);
    await go(10, 3600);
    await go(700, 120);
    await ride(2);
    await go(400, 300);
    await ride(2);
    expect(seconds()).toEqual([420, 420]);
  });

  test('after a restart of the app it goes on from what was stored', async () => {
    await go(700, 120);
    await killAndReturn();
    await go(700, 240);
    await killAndReturn();
    await ride(2);
    expect(seconds()).toEqual([360, 360]);
  });

  test('a pause next to a gap adds nothing', async () => {
    await go(700, 120);
    await mgr.pauseTracking();
    metres += 5000;
    at += 1800;
    await mgr.resumeTracking();
    await ride(3);
    expect(seconds()).toEqual([120, 120]);
    await go(200, 100);
    expect(seconds()).toEqual([220, 220]);
  });

  test('an earlier gap without a time: the time stays unknown, the length goes on', async () => {
    await go(700, 120);
    // As an older version leaves it.
    const { unrecordedS: _s, ...old } = stored('current_stats');
    world().mem.set('current_stats', JSON.stringify(old));
    world().mem.set('ride_gaps', JSON.stringify([{ activityId: RIDE, owner: 1, metres: 700 }]));
    expect(seconds()).toEqual([undefined, undefined]);
    await killAndReturn();
    await go(400, 300);
    expect(numbers()).toEqual([20, 1100, 1100]);
    expect(seconds()).toEqual([undefined, undefined]);
  });

  test.each(['x', null, -5])('a damaged time (%p) counts as unknown', async (value) => {
    await go(700, 120);
    world().mem.set('ride_gaps', JSON.stringify([{ activityId: RIDE, owner: 1, metres: 700, seconds: value }]));
    expect(gaps.getRideGap(RIDE)).toEqual({ metres: 700, seconds: undefined });
  });
});

test('a ride begun with the older version: a mark left on is ignored and a new gap is noticed', async () => {
  const { unrecordedM: _u, countedTo: _c, ...old } = stored('current_stats');
  world().mem.set('current_stats', JSON.stringify(old));
  const key = [...world().mem.keys()].find((k) => world().mem.get(k)!.includes('"segmentBreak"'))!;
  world().mem.set(key, world().mem.get(key)!.replace('"segmentBreak":false', '"segmentBreak":true'));
  expect(gaps.getRideGapM(RIDE)).toBe(0);
  await killAndReturn();
  await ride(1);
  expect(marked()).toEqual([]);
  await go(700, 240);
  expect(numbers()).toEqual([30, 700, 700]);
});

test('the note about a gap holds no place, stays after STOP and is only for its account', async () => {
  await go(700, 120);
  expect(stored('ride_gaps')).toEqual([{ activityId: RIDE, owner: 1, metres: expect.closeTo(700, 0), seconds: 120 }]);
  await mgr.stopTracking();
  await mgr.startTracking(902);
  await ride(2);
  expect(stored('current_stats').unrecordedM).toBe(0);
  expect(Math.round(gaps.getRideGapM(RIDE))).toBe(700);
  expect(gaps.getRideGapM(902)).toBe(0);
  m.setActiveGpsOwner(2);
  expect(gaps.getRideGapM(RIDE)).toBe(0);
  m.setActiveGpsOwner(1);
  world().mem.set('ride_gaps', '{broken');
  expect(gaps.getRideGapM(RIDE)).toBe(0);
});
