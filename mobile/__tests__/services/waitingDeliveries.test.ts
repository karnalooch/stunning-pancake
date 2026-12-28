/* eslint-env jest */
/* eslint-disable @typescript-eslint/no-require-imports -- a new run of JS loads the modules anew */
/**
 * Positions that came while JS was dead (#973). Android keeps them, and the next JS takes them into
 * the same ride and stretch, in order, each once. The GPS code is real, the queue of Android is
 * modelled in `support/waitingQueue`; all places are made up.
 */
import { KILLED, resetWorld, world } from './support/gpsWorld';
import { come, queue, resetQueue } from './support/waitingQueue';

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
let m: typeof import('../../src/services/GpsSyncManager');
let ride: InstanceType<typeof m.GpsSyncManager>;

// The mock of `expo` and this file have to see the same queue after `resetModules`.
jest.mock('./support/waitingQueue', () => {
  const g = globalThis as unknown as { __waitingQueue?: unknown };
  g.__waitingQueue ??= jest.requireActual('./support/waitingQueue');
  return g.__waitingQueue;
});

function startJs(owner: number | null = 1): void {
  m?.stopGpsBackgroundSync();
  jest.resetModules();
  world().taskHandler = null;
  m = require('../../src/services/GpsSyncManager');
  if (owner) m.setActiveGpsOwner(owner);
  ride = new m.GpsSyncManager('dev', owner ?? 1);
}

const place = (metres: number, timestamp: number) => ({
  coords: { latitude: 52 + (metres / 6371e3) * (180 / Math.PI), longitude: 21, altitude: 100, speed: 5, accuracy: 5 },
  timestamp,
});
/** 5 s later the phone is `metres` north of the start; several places: one delivery of all of them. */
async function go(...metres: number[]): Promise<void> {
  now += 5_000 * metres.length;
  await come(metres.map((at, i) => place(at, now - 5_000 * (metres.length - 1 - i))));
}
/** The same while JS is dead. */
function goDead(...metres: number[]): Promise<void> {
  now += 5_000 * metres.length;
  return come(metres.map((at, i) => place(at, now - 5_000 * (metres.length - 1 - i))), true);
}
const stored = (key: string) => JSON.parse(world().mem.get(key) ?? 'null');
const route = () =>
  ((stored('gps_buffer') ?? []) as { lat: number; segment_break?: boolean }[]).map(
    (p) => `${p.segment_break ? '!' : ''}${Math.round(((p.lat - 52) * Math.PI * 6371e3) / 180) || 0}`,
  );
/** Noted for good that positions of the ride are missing. */
const incomplete = () => ((stored('ride_gaps') ?? []) as { activityId: number; incomplete?: boolean }[]).some((g) => g.activityId === RIDE && g.incomplete);
/** The store takes everything but the list of the points, as when only something small fits in. */
const listRefused = () => {
  world().onWrite = (key) => {
    if (key === 'gps_buffer') throw new Error('full');
  };
};
/** The places without the marks of a new stretch. */
const places = () => route().map((p) => p.replace('!', ''));
/** In the ride, and in the gaps nobody recorded. */
const way = () => {
  const { distanceM, unrecordedM } = stored('current_stats');
  return [Math.round(distanceM), Math.round(unrecordedM ?? 0)];
};

beforeAll(() => startJs(), 120_000); // the first load of the app code is slow
beforeEach(async () => {
  resetWorld();
  resetQueue();
  world().online = false;
  world().serverOwners.set(RIDE, 1);
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  jest.spyOn(performance, 'now').mockImplementation(() => now);
  for (const how of ['error', 'warn', 'info'] as const) jest.spyOn(console, how).mockImplementation(() => undefined);
  startJs();
  await ride.startTracking(RIDE);
  m.stopGpsBackgroundSync();
  await go(0);
  await go(25);
});
afterEach(() => jest.restoreAllMocks());

test('JS dies twice in a ride: everything that came meanwhile is in it, in order and once', async () => {
  await goDead(50);
  await goDead(75, 100);
  startJs();
  await go(125);
  await goDead(150);
  await goDead(175);
  startJs();
  await go(200);
  await go(225);
  expect(route()).toEqual(['0', '25', '50', '75', '100', '125', '150', '175', '200', '225']);
  // Nothing is lost, so nothing is told apart as a gap.
  expect(way()).toEqual([225, 0]);
  expect(queue.saved.slice(-1)).toEqual([queue.number]);
});

test('a long death of JS is not taken for a clock set back (#696)', async () => {
  for (let i = 2; i < 42; i += 1) await goDead(i * 25);
  startJs();
  await go(42 * 25);
  expect(route()).toEqual(Array.from({ length: 43 }, (_, i) => String(i * 25)));
  expect(way()).toEqual([42 * 25, 0]);
});

test.each<[string, number[], () => Promise<void>]>([
  ['several in one', [50, 75, 100], async () => {
    await goDead(50);
    await goDead(75, 100);
  }],
  ['more than one turn', [50, 75, 100, 125, 150, 175, 200], async () => {
    for (let at = 50; at <= 200; at += 25) await goDead(at);
  }],
  // The later one is held until the next position tells whether it is true.
  ['a gap inside of one', [50, 600], () => {
    now += 125_000;
    return come([place(50, now - 120_000), place(600, now)], true);
  }],
])('the process is killed at any write while it takes them (%s): every place once', async (_name, places0, die) => {
  await die();
  const end = places0.at(-1)!;
  const mem = new Map(world().mem);
  const kept = JSON.stringify(queue.kept);
  const from = now;
  const wrong: string[] = [];
  let kills = 0;
  for (let at = 1; ; at += 1) {
    world().mem = new Map(mem);
    queue.kept = JSON.parse(kept);
    queue.number = 1_002 + (JSON.parse(kept) as { number: number }[]).filter((k) => k.number > 1_002).length;
    now = from;
    startJs();
    world().ops = 0;
    world().crashAtOp = at;
    // Whatever is caught on the way: this JS does nothing more.
    let killed = false;
    await go(end + 25).catch((e: Error) => {
      killed = e.message === KILLED;
    });
    const done = world().crashAtOp !== null;
    world().crashAtOp = null;
    startJs();
    await go(end + 50);
    const places = route().map((p) => p.replace('!', ''));
    const all = [0, 25, ...places0, end + 25, end + 50].map(String);
    // The filter notes a point before the point is stored, so the one being written may be missing.
    const missing = all.filter((p) => !places.includes(p));
    if (places.length !== new Set(places).size || missing.length > 1 || way()[0]! + way()[1]! !== end + 50) {
      wrong.push(`${at}: ${route().join(' ')} way ${way().join('+')}`);
    }
    if (killed) kills += 1;
    if (done) break;
  }
  expect(wrong).toEqual([]);
  expect(kills).toBeGreaterThan(10);
});

test('very many of them are taken in parts, and the present ones wait for their turn; STOP takes the rest', async () => {
  for (let i = 2; i < 232; i += 1) await goDead(i * 25);
  startJs();
  await go(232 * 25);
  expect(route()).toHaveLength(102);
  await go(233 * 25);
  expect(route()).toHaveLength(202);
  await go(234 * 25);
  expect(route()).toEqual(Array.from({ length: 235 }, (_, i) => String(i * 25)));
  for (let i = 235; i < 365; i += 1) await goDead(i * 25);
  await ride.pauseTracking();
  expect(route()).toEqual(Array.from({ length: 365 }, (_, i) => String(i * 25)));
  expect(way()).toEqual([364 * 25, 0]);
});

test('how far a delivery is dealt with is written together with the ride, not after it', async () => {
  await goDead(50, 75);
  startJs();
  world().crashKey = 'gps_last_delivery';
  await expect(go(100)).rejects.toThrow(KILLED);
  expect(stored('tracking_state').delivered).toEqual({ n: 1_003, at: 1 });
  // Whatever the filter would say of its positions now, they are not looked at again.
  const kept = queue.kept.find((k) => k.number === 1_003)!;
  kept.locations = [place(80, now + 1_000), place(90, now + 2_000)];
  startJs();
  await go(125);
  expect(route()).toEqual(['0', '25', '50', '75', '100', '125']);
});

test('events of deliveries it has already taken come late, one by one: nothing is recorded again (#696)', async () => {
  for (const at of [50, 75, 100, 125, 150]) await goDead(at);
  startJs();
  await go(175);
  for (const { number, locations } of queue.kept.slice(2, 7)) {
    now += 5_000;
    await world().taskHandler!({ data: { locations, delivery: number, kept: true } });
  }
  now += 5_000;
  await go(200);
  expect(route()).toEqual(['0', '25', '50', '75', '100', '125', '150', '175', '200']);
  expect(way()).toEqual([200, 0]);
});

test('the phone loses power and the store of the app is older than the queue: they are taken again', async () => {
  const mem = new Map(world().mem);
  await go(50);
  await go(75);
  world().mem = new Map(mem);
  startJs();
  await go(100);
  expect(route()).toEqual(['0', '25', '50', '75', '100']);
  expect(way()).toEqual([100, 0]);
});

test('the store is full for a while: the deliveries wait and are not given up', async () => {
  world().onWrite = () => {
    throw new Error('full');
  };
  for (const at of [50, 75, 100, 125, 150]) await go(at).catch(() => undefined);
  listRefused();
  for (const at of [175, 200, 225]) await go(at).catch(() => undefined);
  world().onWrite = null;
  await go(250);
  expect(route()).toEqual(['0', '25', '50', '75', '100', '125', '150', '175', '200', '225', '250']);
  expect(incomplete()).toBe(false);
});

test('the last delivery before a pause cannot be stored: the resume waits for the store and takes it', async () => {
  listRefused();
  await go(50).catch(() => undefined);
  await ride.pauseTracking();
  now += 60_000;
  await expect(ride.resumeTracking()).rejects.toThrow('full');
  expect(stored('tracking_state').isPaused).toBe(true);
  world().onWrite = null;
  await ride.resumeTracking();
  m.stopGpsBackgroundSync();
  await go(75);
  expect(places()).toEqual(['0', '25', '50', '75']);
  expect(incomplete()).toBe(false);
});

test('STOP works although the last delivery cannot be stored: the ride is noted as incomplete', async () => {
  listRefused();
  await go(50).catch(() => undefined);
  // Only the sending fails on the full store. The end itself is recorded.
  await ride.stopTracking().catch(() => undefined);
  world().onWrite = null;
  expect(stored('pending_finalizations')).toHaveLength(1);
  expect(incomplete()).toBe(true);
  // Android still has it, for its owner.
  expect(queue.kept.find((k) => k.number === 1_003)!.taken).toBe(0);
});

test('the Keystore does not answer for a while: the present ones wait too, and then all are recorded', async () => {
  await goDead(50);
  startJs();
  queue.unreadable = true;
  await go(75).catch(() => undefined);
  await go(100).catch(() => undefined);
  expect(route()).toEqual(['0', '25']);
  queue.unreadable = false;
  await go(125);
  expect(route()).toEqual(['0', '25', '50', '75', '100', '125']);
  expect(way()).toEqual([125, 0]);
});

test('the Keystore does not answer any more: after a minute the ride goes on, with a marked gap', async () => {
  await goDead(50);
  startJs();
  queue.unreadable = true;
  for (let i = 3; i < 16; i += 1) await go(i * 25).catch(() => undefined);
  expect(route()).toEqual(['0', '25', '!375']);
  await go(400);
  expect(way()).toEqual([50, 350]);
  expect(incomplete()).toBe(true);
});

test('one that Android has not kept does not wait for those it cannot read', async () => {
  await goDead(50);
  startJs();
  queue.unreadable = true;
  queue.refuses = true;
  await go(75);
  await go(100);
  expect(route()).toEqual(['0', '25', '!75', '100']);
});

test.each<[string, boolean]>([['STOP', false], ['a pause and a resume', true]])(
  'the Keystore does not answer at %s: nothing is taken, and the ride is noted as incomplete',
  async (_name, resumed) => {
    await goDead(50);
    startJs();
    queue.unreadable = true;
    if (resumed) {
      await ride.pauseTracking();
      expect(incomplete()).toBe(false);
      now += 60_000;
      // The ride must not stand still for it.
      await expect(ride.resumeTracking()).resolves.toBe(true);
      m.stopGpsBackgroundSync();
    } else {
      await ride.stopTracking();
    }
    expect(incomplete()).toBe(true);
    expect(queue.kept.find((k) => k.number === 1_003)!.taken).toBe(0);
  },
);

test('one that ends JS each time is given up after two times, with a mark, and the rest goes on', async () => {
  await goDead(50);
  await goDead(75);
  queue.kept.find((k) => k.number === 1_003)!.taken = 2;
  startJs();
  await go(100);
  expect(route()).toEqual(['0', '25', '!75', '100']);
  expect(way()).toEqual([50, 50]);
  expect(incomplete()).toBe(true);
});

test.each<[string, () => Promise<unknown>]>([
  ['STOP', () => ride.stopTracking()],
  ['a pause', () => ride.pauseTracking()],
])('one that is lost right before %s: no position follows, so the ride itself says it', async (_name, end) => {
  await goDead(50);
  queue.kept.at(-1)!.taken = 2;
  startJs();
  await end();
  expect(incomplete()).toBe(true);
  // Not a length: nobody knows it, and the screens show nothing they cannot tell.
  expect(stored('ride_gaps')).toEqual([{ activityId: RIDE, owner: 1, metres: 0, seconds: 0, incomplete: true }]);
});

test('a loss that no good position follows before STOP is noted too', async () => {
  queue.number += 5;
  now += 5_000;
  const poor = place(50, now);
  await come([{ ...poor, coords: { ...poor.coords, accuracy: 900 } }]);
  expect(incomplete()).toBe(false);
  await ride.stopTracking();
  expect(incomplete()).toBe(true);
});

test('one that Android could not keep is marked as lost', async () => {
  queue.refuses = true;
  await goDead(50);
  queue.refuses = false;
  await goDead(75);
  startJs();
  await go(100);
  expect(route()).toEqual(['0', '25', '!75', '100']);
});

test.each<[string, () => Promise<unknown>]>([
  ['STOP', () => ride.stopTracking()],
  ['the end from the crash screen', () => m.endOpenRideOnPhone()],
  ['a pause', () => ride.pauseTracking()],
  ['a sign-out', async () => m.setActiveGpsOwner(null)],
  ['the sign-in of another account', async () => m.setActiveGpsOwner(2)],
])('%s first takes what a dead JS left, and nothing comes after it', async (_name, end) => {
  await goDead(50);
  await goDead(75);
  startJs();
  await end();
  await new Promise((r) => setImmediate(r));
  const all = [...((stored('gps_outbox') ?? []) as { points: { lat: number }[] }[]).flatMap((e) => e.points), ...(stored('gps_buffer') ?? [])];
  expect(all).toHaveLength(4);
  expect(way()).toEqual([75, 0]);
  expect(queue.watched).toBeNull();
  await go(500).catch(() => undefined);
  expect(way()).toEqual([75, 0]);
});

test('they could not be stored at the sign-out: they wait for the owner, and another account gets none', async () => {
  await goDead(50);
  startJs();
  listRefused();
  m.setActiveGpsOwner(null);
  expect(stored('tracking_state').isPaused).toBe(true);
  expect(route()).toEqual(['0', '25']);
  // Between the pause and GPS off: not a part of the ride.
  now += 1_000;
  queue.kept.push({ ...queue.kept.at(-1)!, number: 1_004, cameWallMs: now, locations: [place(900, now)] });

  now += 60_000;
  m.setActiveGpsOwner(1);
  // Still full at the resume: also that loses nothing.
  await expect(ride.resumeTracking()).rejects.toThrow('full');
  world().onWrite = null;
  await ride.resumeTracking();
  m.stopGpsBackgroundSync();
  expect(places()).toEqual(['0', '25', '50']);
  await go(75);
  expect(places()).toEqual(['0', '25', '50', '75']);
  expect(incomplete()).toBe(false);
});

test('the next ride, also of another account, gets nothing of the one before', async () => {
  await goDead(50);
  startJs(2);
  world().serverOwners.set(902, 2);
  now += 1_000;
  await ride.startTracking(902);
  m.stopGpsBackgroundSync();
  await go(1_000);
  const points = [...((stored('gps_outbox') ?? []) as { points: object[] }[]).flatMap((e) => e.points), ...stored('gps_buffer')] as { activity_id: number; user_id: number; lat: number }[];
  expect(points.map((p) => [p.activity_id, p.user_id])).toEqual([[RIDE, 1], [RIDE, 1], [RIDE, 1], [902, 2]]);
});

describe('they are taken a few at a time, and JS is free in between', () => {
  /** Every place of the ride, also those that STOP has put away for sending. */
  const recorded = () =>
    [...((stored('gps_outbox') ?? []) as { points: { lat: number }[] }[]).flatMap((e) => e.points), ...((stored('gps_buffer') ?? []) as { lat: number }[])]
      .map((p) => Math.round(((p.lat - 52) * Math.PI * 6371e3) / 180) || 0);
  const upTo = (last: number) => Array.from({ length: last + 1 }, (_, i) => i * 25);
  /** Runs in each break, with the number of places recorded by then; it may take its time. */
  const inBreaks = (work: (n: number) => Promise<void> | void) =>
    Object.defineProperty(world(), 'hasStartedGate', { configurable: true, get: () => work(recorded().length) ?? null, set: () => undefined });
  /** Once, in the first break with 12 places recorded. What it starts takes breaks as well. */
  const inTheMiddle = (work: () => void) => {
    let done = false;
    inBreaks((n) => {
      if (n < 12 || done) return;
      done = true;
      work();
    });
  };
  const noBreaks = () => Object.defineProperty(world(), 'hasStartedGate', { configurable: true, writable: true, value: null });
  const dead = async (from: number, to: number) => {
    for (let i = from; i <= to; i += 1) await goDead(i * 25);
  };

  test.each<[string, () => Promise<unknown>]>([
    ['a position', () => go(42 * 25)],
    ['STOP', () => ride.stopTracking()],
    ['the end from the crash screen', () => m.endOpenRideOnPhone()],
  ])('%s takes 40 of them, never more than 5 without a break', async (_name, take) => {
    await dead(2, 41);
    startJs();
    const at: number[] = [2];
    inBreaks((n) => void at.push(n));
    await take();
    noBreaks();
    at.push(recorded().length);
    expect(Math.max(...at.slice(1).map((n, i) => n - at[i]!))).toBeLessThanOrEqual(6);
    expect(recorded().slice(0, 42)).toEqual(upTo(41));
    expect(incomplete()).toBe(false);
  });

  test('STOP in the middle of it: all until the press, once, and nothing after it', async () => {
    await dead(2, 31);
    startJs();
    let stopping: Promise<unknown> | undefined;
    let pressedAt = 0;
    const later: Promise<void>[] = [];
    inTheMiddle(() => {
      pressedAt = now;
      stopping = ride.stopTracking();
      // The phone goes on giving positions until the end is recorded.
      later.push(go(33 * 25), go(34 * 25));
    });
    await go(32 * 25);
    await stopping;
    noBreaks();
    await Promise.all(later);
    expect(recorded()).toEqual(upTo(32));
    expect(way()).toEqual([32 * 25, 0]);
    expect(incomplete()).toBe(false);
    const ends = stored('pending_finalizations') as { end_time: string }[];
    expect(ends.map((e) => Date.parse(e.end_time))).toEqual([pressedAt]);
    // Nothing of the ride waits in the phone any more.
    expect(queue.saved.slice(-1)).toEqual([queue.number]);
    expect(queue.watched).toBeNull();
  });

  test('that STOP fails: the ride goes on, and what came after the press is in it', async () => {
    await dead(2, 21);
    startJs();
    let failed: Promise<unknown> | undefined;
    const later: Promise<void>[] = [];
    inTheMiddle(() => {
      world().onWrite = (key) => {
        if (key === 'pending_finalizations') throw new Error('full');
      };
      failed = ride.stopTracking().then(() => 'ended', () => 'failed');
      later.push(go(23 * 25));
    });
    await go(22 * 25);
    expect(await failed).toBe('failed');
    noBreaks();
    world().onWrite = null;
    await Promise.all(later);
    m.stopGpsBackgroundSync();
    await go(24 * 25);
    expect(recorded()).toEqual(upTo(24));
    expect(incomplete()).toBe(false);
  });

  test.each<[string, () => Promise<unknown> | void]>([
    ['a pause', () => ride.pauseTracking()],
    ['a sign-out', () => m.setActiveGpsOwner(null)],
    ['the sign-in of another account', () => m.setActiveGpsOwner(2)],
  ])('%s in the middle of it: all of them, once', async (_name, end) => {
    await dead(2, 31);
    startJs();
    let ended: Promise<unknown> | void | undefined;
    inTheMiddle(() => {
      ended = end();
    });
    await go(32 * 25);
    await ended;
    noBreaks();
    expect(recorded()).toEqual(upTo(32));
    expect(stored('tracking_state').isPaused).toBe(true);
    expect(incomplete()).toBe(false);
  });

  test('one that Android has not kept meets a pause in the middle of it: the ride is noted as incomplete', async () => {
    await dead(2, 21);
    startJs();
    queue.refuses = true;
    let ended: Promise<unknown> | undefined;
    inTheMiddle(() => {
      ended = ride.pauseTracking();
    });
    const last = go(22 * 25);
    // Its number alone is here: that it is lost is what the pause would hear.
    queue.kept.pop();
    await last;
    await ended;
    noBreaks();
    expect(recorded()).toEqual(upTo(21));
    expect(incomplete()).toBe(true);
  });

  test('the next positions wait until those before them are recorded', async () => {
    await dead(2, 31);
    startJs();
    const later: Promise<void>[] = [];
    inTheMiddle(() => void later.push(go(33 * 25), go(34 * 25)));
    await go(32 * 25);
    await Promise.all(later);
    noBreaks();
    expect(recorded()).toEqual(upTo(34));
    expect(way()).toEqual([34 * 25, 0]);
  });
});

test('a waiting position that the filter refuses is told by its number and why, never by its place', async () => {
  const info = console.info as jest.Mock;
  await goDead(50);
  now += 2_000;
  // On the spot.
  await come([{ ...place(51, now), coords: { ...place(51, now).coords, speed: 0 } }], true);
  now += 5_000;
  await come([{ ...place(75, now), coords: { ...place(75, now).coords, accuracy: 900 } }], true);
  await goDead(100);
  startJs();
  await go(125);
  expect(places()).toEqual(['0', '25', '50', '100', '125']);
  const said = info.mock.calls.map((c) => c.join(' ')).filter((line) => line.includes('waiting deliver'));
  expect(said).toEqual([
    '[GPS] waiting delivery 1004 refused: stationary_dup',
    '[GPS] waiting delivery 1005 refused: accuracy',
    '[GPS] 4 waiting deliveries recorded',
  ]);
  expect(incomplete()).toBe(false);
});
