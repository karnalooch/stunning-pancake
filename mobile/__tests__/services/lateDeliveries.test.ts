/* eslint-env jest */
/* eslint-disable @typescript-eslint/no-require-imports -- a new run of JS loads the modules anew */
/**
 * Android needs longer than its limit to write a delivery down (#973): JS gets it without knowing
 * whether it is kept. When STOP or a pause has come in between, JS does not record it, and the ride is
 * incomplete only until it is proven that nothing is missing. A real loss stays noted for good. The GPS
 * code is real, the queue of Android is modelled, and all places are made up.
 */
import { KILLED, resetWorld, world } from './support/gpsWorld';
import { come, comeLate, queue, resetQueue } from './support/waitingQueue';

jest.mock('expo', () => require('./support/waitingQueue').expoWithQueue());
jest.mock('@react-native-community/netinfo', () => require('./support/gpsWorld').factories.netInfo());
jest.mock('expo-location', () => require('./support/gpsWorld').factories.location());
jest.mock('expo-task-manager', () => require('./support/gpsWorld').factories.taskManager());
jest.mock('../../src/services/FirebaseService', () => ({ firebaseCapture: jest.fn(), setAnalyticsEvent: jest.fn() }));
jest.mock('../../src/services/gpsLocalExport', () => ({ saveLocalRideSnapshot: async () => null }));
jest.mock('../../src/services/gpsWsIngest', () => ({ WS_INGEST_ENABLED: false, postTelemetryBatchViaWs: async () => null }));
jest.mock('../../src/services/gpsTelemetryUrl', () => ({ TELEMETRY_URL: 'http://telemetry.test' }));
jest.mock('../../src/services/gpsEncryptedStorage', () => require('./support/gpsWorld').factories.encryptedStorage());
jest.mock('../../src/services/gpsFinalization', () => require('./support/gpsWorld').factories.finalization());
jest.mock('../../src/services/apiClient', () => require('./support/gpsWorld').factories.apiClient());
jest.mock('axios', () => require('./support/gpsWorld').factories.axios());

jest.setTimeout(60_000);

const RIDE = 901;
let now = 1_700_000_000_000;
/** When the phone was switched on. */
let bootAt = 0;
let m: typeof import('../../src/services/GpsSyncManager');
let ride: InstanceType<typeof m.GpsSyncManager>;

// The mock of `expo` and this file have to see the same queue after `resetModules`.
jest.mock('./support/waitingQueue', () => {
  const g = globalThis as unknown as { __waitingQueue?: unknown };
  g.__waitingQueue ??= jest.requireActual('./support/waitingQueue');
  return g.__waitingQueue;
});

function startJs(): void {
  m?.stopGpsBackgroundSync();
  jest.resetModules();
  world().taskHandler = null;
  m = require('../../src/services/GpsSyncManager');
  m.setActiveGpsOwner(1);
  ride = new m.GpsSyncManager('dev', 1);
}

const place = (metres: number, timestamp: number) => ({
  coords: { latitude: 52 + (metres / 6371e3) * (180 / Math.PI), longitude: 21, altitude: 100, speed: 5, accuracy: 5 },
  timestamp,
});
/** 5 s later the phone is at place `i`, 25 m after the one before. */
async function go(i: number, dead = false): Promise<void> {
  now += 5_000;
  await come([place(i * 25, now)], dead);
}
/** The same, but Android is slow to write it down. */
function goLate(i: number) {
  now += 5_000;
  return comeLate([place(i * 25, now)]);
}
async function goDead(from: number, to: number): Promise<void> {
  for (let i = from; i <= to; i += 1) await go(i, true);
}
const stored = (key: string) => JSON.parse(world().mem.get(key) ?? 'null');
type Point = { lat: number };
/** Every place of the ride, also those that are put away for sending. */
const recorded = () =>
  [...((stored('gps_outbox') ?? []) as { points: Point[] }[]).flatMap((e) => e.points), ...((stored('gps_buffer') ?? []) as Point[])].map(
    (p) => Math.round(((p.lat - 52) * Math.PI * 6371e3) / 180 / 25) || 0,
  );
const upTo = (last: number) => Array.from({ length: last + 1 }, (_, i) => i);
const ends = () => ((stored('pending_finalizations') ?? []) as { end_time: string }[]).map((e) => Date.parse(e.end_time));
const gap = () => ((stored('ride_gaps') ?? []) as { activityId: number; incomplete?: boolean }[]).find((g) => g.activityId === RIDE);
const incomplete = () => Boolean(gap()?.incomplete);
/** `work` in the first break of JS; `isLast`: only when STOP has nothing left to take. */
const inFirstBreak = (work: () => Promise<void> | void) => {
  let done = false;
  Object.defineProperty(world(), 'hasStartedGate', {
    configurable: true,
    get: () => {
      if (done) return null;
      done = true;
      return work() ?? null;
    },
    set: () => undefined,
  });
};
const noBreaks = () => Object.defineProperty(world(), 'hasStartedGate', { configurable: true, writable: true, value: null });

const PATHS: [string, () => Promise<unknown>][] = [
  ['STOP', () => ride.stopTracking()],
  ['the end from the crash screen', () => m.endOpenRideOnPhone()],
];

beforeAll(() => startJs(), 120_000); // the first load of the app code is slow
beforeEach(async () => {
  resetWorld();
  resetQueue();
  world().online = false;
  world().serverOwners.set(RIDE, 1);
  bootAt = now - 3_600_000;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  jest.spyOn(performance, 'now').mockImplementation(() => now - bootAt);
  for (const how of ['error', 'warn', 'info'] as const) jest.spyOn(console, how).mockImplementation(() => undefined);
  startJs();
  await ride.startTracking(RIDE);
  m.stopGpsBackgroundSync();
  await go(0);
  await go(1);
  await goDead(2, 21);
  startJs();
});
afterEach(() => {
  noBreaks();
  m.stopGpsBackgroundSync();
  jest.restoreAllMocks();
});

describe.each(PATHS)('a late delivery meets %s', (_name, stop) => {
  test('it came after the press: nothing of the ride is missing', async () => {
    const pressedAt = now;
    inFirstBreak(async () => {
      const late = goLate(22);
      await late.tell();
      // Until it is proven, the ride counts as incomplete.
      expect(incomplete()).toBe(true);
      late.write();
    });
    await stop();
    expect(ends()).toEqual([pressedAt]);
    expect(recorded()).toEqual(upTo(21));
    expect(incomplete()).toBe(false);
    // A ride without a gap takes no place.
    expect(gap()).toBeUndefined();
  });

  test('it came after the press and was never written: the ride is complete all the same', async () => {
    inFirstBreak(async () => {
      const late = goLate(22);
      await late.tell();
      late.refuse();
    });
    await stop();
    expect(recorded()).toEqual(upTo(21));
    expect(incomplete()).toBe(false);
  });

  test.each([
    ['before JS hears of it', true],
    ['after JS has heard of it', false],
  ])('it came before the press and is written %s: it is in the ride', async (_when, isFirst) => {
    const late = goLate(22);
    inFirstBreak(async () => {
      if (isFirst) late.write();
      await late.tell();
      if (!isFirst) late.write();
    });
    await stop();
    expect(recorded()).toEqual(upTo(22));
    expect(incomplete()).toBe(false);
  });

  test('STOP has taken it, and only then JS hears of it: it is in the ride', async () => {
    const late = goLate(22);
    late.write();
    let breaks = 0;
    Object.defineProperty(world(), 'hasStartedGate', {
      configurable: true,
      get: () => {
        breaks += 1;
        return recorded().length === 23 && breaks < 1_000 ? ((breaks = 1_000), late.tell()) : null;
      },
      set: () => undefined,
    });
    await goDead(23, 27);
    await stop();
    expect(breaks).toBeGreaterThanOrEqual(1_000);
    expect(recorded()).toEqual(upTo(27));
    expect(incomplete()).toBe(false);
  });

  test.each<[string, (late: ReturnType<typeof goLate>) => void]>([
    ['is not accepted', (late) => late.refuse()],
    ['leaves nothing at all', () => undefined],
  ])('it came before the press and %s: the loss is noted for good', async (_how, fate) => {
    const late = goLate(22);
    inFirstBreak(async () => {
      await late.tell();
      fate(late);
    });
    await stop();
    expect(recorded()).toEqual(upTo(21));
    expect(incomplete()).toBe(true);
    startJs();
    await m.recoverGpsDataOnLaunch();
    expect(incomplete()).toBe(true);
  });

  test('it came before the press, and JS hears of it only when the end is recorded: the loss is noted', async () => {
    const late = goLate(22);
    await stop();
    await late.tell();
    expect(recorded()).toEqual(upTo(21));
    expect(incomplete()).toBe(true);
  });

  test('it came after the press, and JS hears of it only when the end is recorded: nothing is missing', async () => {
    let late!: ReturnType<typeof goLate>;
    inFirstBreak(() => {
      late = goLate(22);
    });
    await stop();
    await late.tell();
    expect(incomplete()).toBe(false);
  });

  test('it came before the press and is written when the ride has been counted: the loss is noted', async () => {
    const late = goLate(22);
    world().onWrite = (key) => {
      if (key !== 'pending_finalizations' || queue.kept.some((k) => k.number === late.number)) return;
      late.write();
    };
    await stop();
    world().onWrite = null;
    expect(recorded()).toEqual(upTo(21));
    expect(incomplete()).toBe(true);
    // It stays with Android, encrypted.
    expect(queue.saved).not.toContain(late.number);
  });

  test('JS dies at any write after it has heard of it: the next one proves the same', async () => {
    const mem = new Map(world().mem);
    const phone = JSON.stringify(queue);
    const from = now;
    const wrong: string[] = [];
    let kills = 0;
    for (let at = 1; ; at += 1) {
      Object.assign(world(), { mem: new Map(mem), taskRegistered: true, onWrite: null, onRead: null });
      Object.assign(queue, JSON.parse(phone));
      now = from;
      startJs();
      const before = goLate(22);
      before.write();
      let writes = 0;
      let left: { mem: Map<string, string>; phone: string; taskRegistered: boolean } | null = null;
      inFirstBreak(async () => {
        await before.tell();
        now += 1_000;
        const after = goLate(23);
        after.write();
        await after.tell();
        world().onWrite = () => {
          writes += 1;
          if (writes < at) return;
          left ??= { mem: new Map(world().mem), phone: JSON.stringify(queue), taskRegistered: world().taskRegistered };
          world().onRead = () => {
            throw new Error(KILLED);
          };
          throw new Error(KILLED);
        };
      });
      const pressedAt = now;
      await stop().catch(() => undefined);
      noBreaks();
      Object.assign(world(), { onWrite: null, onRead: null });
      if (!left) break;
      kills += 1;
      m.stopGpsBackgroundSync();
      const { phone: queueThen, ...rest } = left as { mem: Map<string, string>; phone: string; taskRegistered: boolean };
      Object.assign(world(), rest);
      Object.assign(queue, JSON.parse(queueThen));
      startJs();
      await m.recoverGpsDataOnLaunch();
      if (ends().length === 0) await go(24);
      for (let i = 0; i < 50; i += 1) await new Promise((r) => setImmediate(r));
      // The filter notes a point before the point is stored, so the one being written may be missing.
      const missing = upTo(22).filter((p) => !recorded().includes(p));
      const isRight = ends()[0] === pressedAt && missing.length <= 1 && Math.max(...recorded()) <= 22 && !incomplete();
      if (!isRight) wrong.push(`${at}: end ${ends()[0]! - pressedAt}, missing ${missing.join()}, ${JSON.stringify(gap())}`);
    }
    expect(wrong).toEqual([]);
    expect(kills).toBeGreaterThan(10);
  });

  test('that STOP fails: the ride goes on, and the delivery is in it', async () => {
    let late!: ReturnType<typeof goLate>;
    inFirstBreak(async () => {
      late = goLate(22);
      await late.tell();
      world().onWrite = (key) => {
        if (key === 'pending_finalizations') throw new Error('full');
      };
    });
    await expect(stop()).rejects.toThrow('full');
    world().onWrite = null;
    m.stopGpsBackgroundSync();
    expect(incomplete()).toBe(true);
    late.write();
    await go(23);
    expect(recorded()).toEqual(upTo(23));
    expect(incomplete()).toBe(false);
  });
});

test('a pause in the middle of it: complete once the resume has taken it', async () => {
  let paused: Promise<unknown> | undefined;
  const late = goLate(22);
  inFirstBreak(() => {
    paused = ride.pauseTracking();
  });
  await late.tell();
  await paused;
  expect(incomplete()).toBe(true);
  late.write();
  await ride.resumeTracking();
  m.stopGpsBackgroundSync();
  expect(recorded()).toEqual(upTo(22));
  expect(incomplete()).toBe(false);
});

test('a ride known to be incomplete stays so, whatever is proven about a late delivery', async () => {
  world().mem.set('ride_gaps', JSON.stringify([{ activityId: RIDE, owner: 1, metres: 0, seconds: 0, incomplete: true }]));
  inFirstBreak(async () => {
    const late = goLate(22);
    await late.tell();
    late.write();
  });
  await ride.stopTracking();
  expect(incomplete()).toBe(true);
});

test('late, but no STOP: it is recorded at once, once, also when JS dies right after it', async () => {
  const late = goLate(22);
  late.write();
  await late.tell();
  startJs();
  await go(23);
  expect(recorded()).toEqual(upTo(23));
  expect(incomplete()).toBe(false);
});
