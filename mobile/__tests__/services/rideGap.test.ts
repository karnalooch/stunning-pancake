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
jest.mock('../../src/services/rideElevation', () => {
  const real = jest.requireActual('../../src/services/rideElevation');
  const mock = {
    ...real,
    broken: false,
    countElevation: (...args: unknown[]) => {
      if (mock.broken) throw new Error('broken');
      return real.countElevation(...args);
    },
  };
  return mock;
});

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
let altitude: number | null = 100;
let altitudeAccuracy = 5;
async function go(distance: number, seconds: number): Promise<void> {
  metres += distance;
  at += seconds;
  const coords = {
    latitude: 52 + (metres / 6371e3) * (180 / Math.PI), longitude: 21, altitude, altitudeAccuracy, speed: 5, accuracy: 5,
  };
  await world().taskHandler!({ data: { locations: [{ coords, timestamp: at * 1000 }] } });
}
const ride = async (points: number) => {
  for (let i = 0; i < points; i += 1) await go(10, 2);
};

/** The way made since then. */
const distanceFrom = (place: number) => metres - place;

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
  altitude = 100;
  altitudeAccuracy = 5;
  at = 1_900_000_000;
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  launch();
  await mgr.startTracking(RIDE);
  await ride(3); // 20 m
});
afterEach(async () => {
  m.stopGpsBackgroundSync();
  // The sending the last call started ends before the environment does.
  await m.retryPendingFinalization().catch(() => false);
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
  // The first position after a gap waits for the next one (#876).
  await ride(1);
  expect(numbers()).toEqual([50, 900, 900]);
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
    await ride(1);
    expect(numbers()).toEqual([30, 720, 720]);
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
    await go(700, 240)
      .then(() => ride(1))
      .catch((e: Error) => expect(e.message).toBe(KILLED));
    const survived = world().crashAtOp !== null;
    world().crashAtOp = null;
    await killAndReturn();
    await ride(2);
    const [distance, gap, kept] = numbers();
    // Killed before the point was counted, the gap reaches to the next one, 10 m and 2 s further;
    // or to the one after it, as the kill took both the one that waited and the one that decided.
    expect(seconds()).toEqual([240 + (gap! - 700) / 5, 240 + (gap! - 700) / 5]);
    expect(20 + distanceFrom(m0)).toBe(distance! + gap!);
    expect([700, 710, 720]).toContain(gap);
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
    await ride(1);
    expect(seconds()).toEqual([220, 220]);
  });

  test('an earlier gap without a time: the time stays unknown, the length goes on', async () => {
    await go(700, 120);
    await ride(1);
    // As an older version leaves it.
    const { unrecordedS: _s, ...old } = stored('current_stats');
    world().mem.set('current_stats', JSON.stringify(old));
    world().mem.set('ride_gaps', JSON.stringify([{ activityId: RIDE, owner: 1, metres: 700 }]));
    expect(seconds()).toEqual([undefined, undefined]);
    await killAndReturn();
    await go(400, 300);
    await ride(1);
    expect(numbers()).toEqual([40, 1100, 1100]);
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
  await ride(1);
  expect(numbers()).toEqual([40, 700, 700]);
});

test('the note about a gap holds no place, stays after STOP and is only for its account', async () => {
  await go(700, 120);
  await ride(1);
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

describe('the climb (#500)', () => {
  const climbed = () => Math.round(stored('current_stats').elevationGainM);
  /** 200 m of road, up by that much, with a little noise. */
  const road = async (up: number) => {
    const from = altitude!;
    for (let i = 1; i <= 20; i += 1) {
      altitude = from + (up * i) / 20 + (i % 2 ? 0.4 : 0) * (i < 20 ? 1 : 0);
      await go(10, 2);
    }
  };
  const shown = () => {
    let gain: number | undefined;
    mgr.setUpdateCallback((stats) => { gain = stats?.elevationGainM; });
    mgr.setUpdateCallback(() => undefined);
    return Math.round(gain!);
  };

  test('is the same after the app was closed on the way, and on the screen', async () => {
    const run = async (kills: boolean) => {
      for (let i = 0; i < 5; i += 1) {
        await road(8);
        if (kills) await killAndReturn();
      }
      await road(0);
      return stored('current_stats').elevationGainM as number;
    };
    const whole = await run(false);
    expect(whole).toBeGreaterThan(37);
    expect(whole).toBeLessThan(42);
    expect(shown()).toBe(Math.round(whole));
    // The same road again, one more time up.
    const before = climbed();
    altitude = 100;
    await road(0);
    await run(true);
    expect(climbed() - before).toBe(Math.round(whole));
  });

  test('a pause and a gap add nothing', async () => {
    await road(0);
    await mgr.pauseTracking();
    altitude = 160;
    metres += 500;
    at += 600;
    await mgr.resumeTracking();
    await road(0);
    expect(climbed()).toBe(0);
    altitude = 230;
    await go(700, 200);
    await road(0);
    expect(climbed()).toBe(0);
    await road(20);
    await road(0);
    expect(climbed()).toBeGreaterThan(17);
    expect(climbed()).toBeLessThan(22);
  });

  /** A climb of 2 % with a pause at the traffic lights every so many metres. */
  const uphill = async (length: number, every: number) => {
    for (let way = 10; way <= length; way += 10) {
      altitude = 100 + way / 50;
      await go(10, 2);
      if (way % every) continue;
      await mgr.pauseTracking();
      at += 60;
      await mgr.resumeTracking();
    }
    await road(0);
  };
  test.each([300, 100, 1000])('100 m up with a pause every %i m, the phone stays where it was', async (every) => {
    await uphill(5000, every);
    expect(climbed()).toBeGreaterThan(95);
    expect(climbed()).toBeLessThan(102);
  });

  test('a pause on the flat adds nothing, also when the altitude wanders meanwhile', async () => {
    for (let i = 0; i < 10; i += 1) {
      altitude = 100 + (i % 2) * 3;
      await road(0);
      await mgr.pauseTracking();
      at += 600;
      await mgr.resumeTracking();
    }
    expect(climbed()).toBe(0);
  });

  // The phone may come back from a pause on another level (more than JUMP_M, 3 m).
  test.each([6, 8, 10])('a pause on the flat with the altitude %i m higher after it adds nothing', async (shift) => {
    await road(0);
    await mgr.pauseTracking();
    at += 600;
    altitude! += shift;
    await mgr.resumeTracking();
    await road(0);
    await road(0);
    expect(climbed()).toBe(0);
  });

  test('six pauses with the level 0, +8, 0, +8 on the flat add nothing', async () => {
    for (let i = 0; i < 6; i += 1) {
      altitude = 100 + (i % 2) * 8;
      await road(0);
      await mgr.pauseTracking();
      at += 600;
      await mgr.resumeTracking();
    }
    await road(0);
    await road(0);
    expect(climbed()).toBe(0);
  });

  const pause = async () => {
    await mgr.pauseTracking();
    at += 600;
    await mgr.resumeTracking();
  };
  /** A position every 10 m at these altitudes, and a pause after the listed ones. */
  const along = async (altitudes: number[], pauses: number[]) => {
    for (let i = 0; i < altitudes.length; i += 1) {
      altitude = altitudes[i]!;
      await go(10, 2);
      if (pauses.includes(i)) await pause();
    }
  };
  /** 200 m flat, `up` metres at this slope, 200 m flat. */
  const hill = (up: number, slope = 0.05) => {
    const way = Math.round(up / (10 * slope));
    return Array.from({ length: 40 + way }, (_, i) => 100 + up * Math.min(1, Math.max(0, (i - 19) / way)));
  };

  test.each([
    ['the first altitude after it 8 m low', 30, -8],
    ['the last altitude before it 8 m high', 29, 8],
    ['the first altitude after it 8 m high', 30, 8],
    ['the last altitude before it 8 m low', 29, -8],
  ])('one wild value at a pause, %s, moves nothing', async (_what, bad, by) => {
    const flat = Array.from({ length: 60 }, (_, i) => 100 + (i === bad ? by : 0));
    await along(flat, [29]);
    expect(climbed()).toBe(0);
    // And in the middle of a climb of 20 m.
    const up = hill(20);
    up[bad + 10]! += by;
    await along([...up, ...Array<number>(20).fill(120)], [bad + 10]);
    expect(climbed()).toBe(20);
  });

  test('20 pauses on a noisy flat add next to nothing', async () => {
    let seed = 7;
    const noise = () => {
      seed = (seed * 1_664_525 + 1_013_904_223) % 4_294_967_296;
      return (seed / 4_294_967_296 - 0.5) * 8;
    };
    await along(Array.from({ length: 220 }, () => 100 + noise()), Array.from({ length: 20 }, (_, k) => 9 + k * 10));
    expect(climbed()).toBeLessThan(3);
  });

  test.each([0.05, 0.1, 0.15, 0.2])('20 m up at a slope of %f with a pause half way stays whole', async (slope) => {
    await along(hill(20, slope), [19 + Math.round(1 / slope)]);
    expect(climbed()).toBeGreaterThanOrEqual(19);
    expect(climbed()).toBeLessThanOrEqual(20);
  });

  test('a climb goes on through pauses with hardly any way between them', async () => {
    await along(hill(20), [39, 40, 41, 42, 43, 44]);
    expect(climbed()).toBe(20);
  });

  test('a pause before there are enough altitudes leaves out those on another level', async () => {
    await along(Array.from({ length: 80 }, (_, i) => (i >= 30 && i < 36 && i % 2 ? 108 : 100)), [29, 30, 31, 32, 33, 34, 35]);
    expect(climbed()).toBe(0);
  });

  test('another level after a pause is told also with one altitude still on the old one', async () => {
    await along(Array.from({ length: 60 }, (_, i) => (i < 30 || i === 32 ? 100 : 108)), [29]);
    expect(climbed()).toBe(0);
  });

  test('a climb of 20 m stays when the level falls by 8 m over a pause', async () => {
    await along(hill(20).map((value, i) => (i > 39 ? value - 8 : value)), [39]);
    expect(climbed()).toBeGreaterThan(16);
    expect(climbed()).toBeLessThanOrEqual(20);
  });

  test('a climb with a pause every 30 m stays', async () => {
    await along(hill(20), Array.from({ length: 14 }, (_, k) => 19 + k * 3));
    expect(climbed()).toBeGreaterThanOrEqual(19);
    expect(climbed()).toBeLessThanOrEqual(20);
  });

  test('another level after a pause is left out also with a pause every 30 m after it', async () => {
    const level = Array.from({ length: 80 }, (_, i) => (i < 30 ? 100 : 108));
    await along(level, Array.from({ length: 8 }, (_, k) => 29 + k * 3));
    expect(climbed()).toBe(0);
  });

  // Small enough to be a road, so only beginning anew leaves it out.
  test.each([
    ['a pause', async () => { await mgr.pauseTracking(); metres += 90; at += 600; await mgr.resumeTracking(); }],
    ['a gap', async () => { metres += 290; at += 600; }],
  ])('the way up through %s is not counted', async (_what, away) => {
    for (let i = 0; i < 5; i += 1) {
      await road(0);
      await away();
      altitude! += 8;
    }
    await road(0);
    expect(climbed()).toBe(0);
  });

  test.each([0, null])('180, %p, 180 adds nothing, also for an older version after it', async (unknown) => {
    altitude = 180;
    await road(0);
    altitude = unknown;
    await go(10, 2);
    expect(stored('tracking_state').lastAltitude).toBe(180);
    altitude = 180;
    await road(0);
    expect(climbed()).toBe(0);
  });

  test('a fault in it records the ride as usual', async () => {
    await road(8);
    const before = stored('gps_buffer').length;
    const distance = numbers()[0]!;
    const elevation = jest.requireMock<object>('../../src/services/rideElevation');
    Object.assign(elevation, { broken: true });
    await road(8);
    Object.assign(elevation, { broken: false });
    expect(stored('gps_buffer')).toHaveLength(before + 20);
    expect(numbers()[0]).toBe(distance + 200);
    // The altitudes go to the server as the phone gave them.
    expect(stored('gps_buffer').at(-1).altitude_m).toBe(altitude);
  });

  describe('recorded with the end of the ride (#638)', () => {
    const queued = () => stored('pending_finalizations') as { activity_id: number; elevation_gain_m?: number }[];
    const toServer = () => world().finalized.get(RIDE)!.climbM;
    const hill = async () => { await road(20); await road(0); };
    beforeEach(() => {
      world().online = true;
    });

    test('the summary and the server get the same whole metres', async () => {
      await hill();
      const gain = climbed();
      expect(gain).toBeGreaterThan(17);
      expect(await mgr.stopTracking()).toMatchObject({ finalized: true, elevationGainM: gain });
      expect(toServer()).toBe(gain);
    });

    test('a flat ride: 0, which is known', async () => {
      await road(0);
      expect(await mgr.stopTracking()).toMatchObject({ finalized: true, elevationGainM: 0 });
      expect(toServer()).toBe(0);
    });

    test('a pause, a kill, STOP twice and sending much later change nothing', async () => {
      await hill();
      await mgr.pauseTracking();
      await killAndReturn();
      const gain = climbed();
      world().online = false;
      expect(await mgr.stopTracking()).toMatchObject({ finalized: false, elevationGainM: gain });
      world().mem.set('current_stats', '{"distanceM":0,"elevationGainM":900,"climbKnown":true,"climbMissedM":0}');
      launch();
      expect(await mgr.stopTracking()).toMatchObject({ elevationGainM: gain });
      world().online = true;
      await m.recoverGpsDataOnLaunch();
      expect(toServer()).toBe(gain);
    });

    test('ended by the next START or after a crash', async () => {
      await hill();
      const gain = climbed();
      world().online = false;
      const disk = new Map(world().mem);
      await mgr.startTracking(902);
      expect(queued()).toMatchObject([{ activity_id: RIDE, elevation_gain_m: gain }]);
      // The next ride begins from nothing.
      await road(0);
      await mgr.stopTracking();
      expect(queued().find((end) => end.activity_id === 902)).toMatchObject({ elevation_gain_m: 0 });
      m.stopGpsBackgroundSync();
      world().mem = disk;
      launch();
      await m.endOpenRideOnPhone();
      expect(queued()).toMatchObject([{ activity_id: RIDE, elevation_gain_m: gain }]);
    });

    // beforeEach has gone 20 m with an altitude.
    test.each([
      [980, 100, true], [980, 120, false],
      [0, 0, true], [0, 10, false],
    ])('%i m more with an altitude and %i m without it: known = %p', async (withIt, without, known) => {
      const go10 = async (way: number) => { for (let i = 0; i < way; i += 10) await go(10, 2); };
      await go10(withIt / 2);
      altitude = null;
      await go10(without);
      altitude = 100;
      await go10(withIt / 2);
      const result = await mgr.stopTracking();
      expect([result.finalized, result.elevationGainM, toServer()]).toEqual([true, known ? 0 : undefined, known ? 0 : undefined]);
    });

    test('a ride of 0 m with an altitude is known', async () => {
      await mgr.stopTracking();
      world().serverOwners.set(902, 1);
      await mgr.startTracking(902);
      for (let i = 0; i < 5; i += 1) await go(0, 5);
      expect(await mgr.stopTracking()).toMatchObject({ finalized: true, elevationGainM: 0 });
    });

    test('a poor altitude is an altitude', async () => {
      altitudeAccuracy = 90;
      await road(0);
      expect(await mgr.stopTracking()).toMatchObject({ finalized: true, elevationGainM: 0 });
    });

    test('the way without an altitude outlives a pause and a kill', async () => {
      altitude = null;
      await go(10, 2);
      await mgr.pauseTracking();
      await killAndReturn();
      await mgr.resumeTracking();
      await go(10, 2);
      await killAndReturn();
      await go(10, 2);
      // Nothing is counted between the last position before a pause and the first one after it.
      expect(stored('current_stats').climbMissedM).toBeCloseTo(20);
    });

    const setStats = (change: object) =>
      world().mem.set('current_stats', JSON.stringify({ ...stored('current_stats'), ...change }));
    test.each<[string, () => unknown]>([
      ['a fault in the counting, also long before the end', async () => {
        await road(8);
        const elevation = jest.requireMock<object>('../../src/services/rideElevation');
        Object.assign(elevation, { broken: true });
        await go(10, 2);
        Object.assign(elevation, { broken: false });
        await hill();
      }],
      ['a part counted by an older version', async () => { await hill(); setStats({ climbKnown: undefined }); await hill(); }],
      ['a damaged gain', async () => { await hill(); setStats({ elevationGainM: 'x' }); }],
      ['a damaged way without an altitude', async () => { await hill(); setStats({ climbMissedM: 'x' }); }],
      ['a damaged mark', async () => { await hill(); setStats({ climbKnown: 1 }); }],
      ['damaged numbers', async () => { await hill(); world().mem.set('current_stats', '{broken'); }],
    ])('not known after %s; the ride ends and is sent without it', async (_what, happens) => {
      await happens();
      const result = await mgr.stopTracking();
      expect(result.finalized).toBe(true);
      expect(result.elevationGainM).toBeUndefined();
      expect(world().finalized.has(RIDE)).toBe(true);
      expect(toServer()).toBeUndefined();
      expect(m.getOpenRideState()).toBeNull();
    });

    test('not known without any altitude', async () => {
      await mgr.stopTracking();
      world().serverOwners.set(902, 1);
      altitude = null;
      await mgr.startTracking(902);
      for (let i = 0; i < 20; i += 1) await go(10, 2);
      const result = await mgr.stopTracking();
      expect(result.finalized).toBe(true);
      expect(result.elevationGainM).toBeUndefined();
      expect(world().finalized.get(902)!.climbM).toBeUndefined();
    });
  });
});
