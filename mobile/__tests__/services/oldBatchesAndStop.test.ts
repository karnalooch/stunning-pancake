/* eslint-env jest */
/* eslint-disable @typescript-eslint/no-require-imports -- a new run of JS loads the modules anew */
/**
 * An update of the app in the middle of a ride: the queue still has a batch of an old app with two
 * rides of two accounts (#471), and Android keeps deliveries that no JS has recorded (#973). Then
 * comes STOP. The GPS code is real, the queue of Android is modelled, and all places are made up.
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
// A refused request is not repeated after a real wait.
jest.mock('../../src/services/waitOnScreen', () => ({ waitOnScreen: async () => false }));
// The mock of `expo` and this file have to see the same queue after `resetModules`.
jest.mock('./support/waitingQueue', () => {
  const g = globalThis as unknown as { __waitingQueue?: unknown };
  g.__waitingQueue ??= jest.requireActual('./support/waitingQueue');
  return g.__waitingQueue;
});

jest.setTimeout(120_000);

const A = 1;
const B = 2;
/** The ride of A that is being recorded. */
const RIDE = 901;
/** An earlier ride of B, ended and not sent. */
const OLD = 101;
/** The last place that no JS has recorded. */
const LAST = 8;

let now = 1_700_000_000_000;
let bootAt = 0;
let m: typeof import('../../src/services/GpsSyncManager');
let ride: InstanceType<typeof m.GpsSyncManager>;

function startJs(account: number | null = A): void {
  m?.stopGpsBackgroundSync();
  jest.resetModules();
  world().taskHandler = null;
  m = require('../../src/services/GpsSyncManager');
  m.setActiveGpsOwner(account);
  ride = new m.GpsSyncManager('dev', account);
}
async function signIn(account: number): Promise<void> {
  m.setActiveGpsOwner(account);
  await m.recoverGpsDataOnLaunch();
}

const place = (i: number) => ({
  coords: { latitude: 52 + ((i * 25) / 6371e3) * (180 / Math.PI), longitude: 21, altitude: 100, speed: 5, accuracy: 5 },
  timestamp: now,
});
/** 5 s later the phone is at place `i`, 25 m after the one before. */
async function go(i: number, dead = false): Promise<void> {
  now += 5_000;
  await come([place(i)], dead);
}
function goLate(i: number) {
  now += 5_000;
  return comeLate([place(i)]);
}

type Point = { activity_id: number; user_id: number; lat: number; seq: number };
type Entry = { client_batch_id: string; activity_id: number; state: string; points: (Point | null)[] };
const stored = <T>(key: string) => JSON.parse(world().mem.get(key) ?? '[]') as T[];
const waiting = () => [...stored<Entry>('gps_outbox').flatMap((e) => e.points), ...stored<Point>('gps_buffer')] as Point[];
const placeOf = (lat: number) => Math.round(((lat - 52) * Math.PI * 6371e3) / 180 / 25) || 0;
const sent = (id: number) => world().batches.filter((b) => b.activityId === id);
/** Every place of the ride of A, on the server and on the phone. */
const recorded = () =>
  [...sent(RIDE).flatMap((b) => b.lats!), ...waiting().filter((p) => p.activity_id === RIDE).map((p) => p.lat)]
    .map(placeOf)
    .sort((a, b) => a - b);
const upTo = (last: number) => Array.from({ length: last + 1 }, (_, i) => i);
const ends = () => stored<{ activity_id: number; end_time?: string }>('pending_finalizations').filter((e) => e.activity_id === RIDE);
const gap = () => stored<{ activityId: number; owner: number; incomplete?: boolean }>('ride_gaps').find((g) => g.activityId === RIDE);
const incomplete = () => Boolean(gap()?.incomplete);

/** The queue as the old app wrote it: the oldest points of the store, under the number of the first ride. */
function mixWithOld(extra: object = {}, damaged = false): void {
  const { mem } = world();
  const old = [1, 2, 3].map((seq) => ({
    device_id: 'dev', user_id: B, activity_id: OLD, lat: 53 + seq * 0.0001, lon: 21, altitude_m: 0, speed_ms: 3,
    accuracy_m: 5, timestamp: 1_690_000_000 + seq, seq, idempotency_key: `${OLD}:${1_690_000_000 + seq}:${seq}`,
  }));
  const points = [...old, ...(damaged ? [null] : []), ...stored<Point>('gps_buffer')];
  mem.delete('gps_buffer');
  mem.set('gps_outbox', JSON.stringify([
    { client_batch_id: 'old', points, created_at: 1, attempts: 1, state: 'pending', activity_id: OLD, point_count: points.length, max_seq: 3, ...extra },
  ]));
  mem.set('pending_finalizations', JSON.stringify([{ activity_id: OLD, distance_m: 70, attempts: 1 }]));
}

/** `work` in the first break of JS. */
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

/** One batch is one ride, and each point comes once. */
function expectOnlyWholeRides(): void {
  for (const b of world().batches) expect(new Set([b.activityId, ...b.pointActivityIds]).size).toBe(1);
  for (const id of [OLD, RIDE]) {
    const seqs = sent(id).flatMap((b) => b.seqs);
    expect(new Set(seqs).size).toBe(seqs.length);
  }
}
/** Both accounts have sent their own ride, whole, and nothing waits. */
function expectAllThere(places: number[], endMs?: number): void {
  expectOnlyWholeRides();
  expect(sent(OLD).flatMap((b) => b.seqs).sort()).toEqual([1, 2, 3]);
  expect(recorded()).toEqual(places);
  expect(waiting()).toEqual([]);
  expect([...world().finalized.keys()].sort()).toEqual([OLD, RIDE]);
  if (endMs !== undefined) expect(Date.parse(world().finalized.get(RIDE)!.endTime!)).toBe(endMs);
}

const PATHS: [string, () => Promise<unknown>][] = [
  ['STOP', () => ride.stopTracking()],
  ['the end from the crash screen', () => m.endOpenRideOnPhone()],
];
const EVERY = PATHS.flatMap(([name, stop]) =>
  ['pending', 'syncing', 'acked'].map((state) => [name, state, stop] as [string, string, () => Promise<unknown>]),
);

async function rideAfterUpdate(extra: object = {}, damaged = false): Promise<void> {
  mixWithOld(extra, damaged);
  for (let i = 3; i <= LAST; i += 1) await go(i, true);
  startJs();
}

beforeAll(() => startJs(), 120_000); // the first load of the app code is slow
beforeEach(async () => {
  resetWorld();
  resetQueue();
  world().online = false;
  world().serverOwners = new Map([[RIDE, A], [OLD, B]]);
  bootAt = now - 3_600_000;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  jest.spyOn(performance, 'now').mockImplementation(() => now - bootAt);
  for (const how of ['error', 'warn', 'info', 'log'] as const) jest.spyOn(console, how).mockImplementation(() => undefined);
  startJs();
  await ride.startTracking(RIDE);
  m.stopGpsBackgroundSync();
  for (const i of [0, 1, 2]) await go(i);
});
afterEach(() => {
  noBreaks();
  m.stopGpsBackgroundSync();
  jest.restoreAllMocks();
});

describe.each(EVERY)('%s, the old batch was %s', (_name, state, stop) => {
  test('without coverage, with a late delivery from after the press: each account sends its own ride', async () => {
    await rideAfterUpdate({ state });
    const pressedAt = now;
    inFirstBreak(async () => {
      const late = goLate(LAST + 1);
      await late.tell();
      late.write();
    });
    await stop();
    expect(ends().map((e) => Date.parse(e.end_time!))).toEqual([pressedAt]);
    expect(recorded()).toEqual(upTo(LAST));
    expect(incomplete()).toBe(false);

    startJs(null);
    world().online = true;
    await signIn(B);
    expect(sent(RIDE)).toEqual([]);
    expect([...world().finalized.keys()]).toEqual([OLD]);
    expect(waiting().every((p) => p.user_id === A)).toBe(true);
    await signIn(A);
    expectAllThere(upTo(LAST), pressedAt);
    expect(incomplete()).toBe(false);
  });

  test('the end is recorded, then the store refuses: a loss is noted for A, and both rides are sent', async () => {
    await rideAfterUpdate({ state });
    const pressedAt = now + 5_000;
    const late = goLate(LAST + 1);
    let refused = false;
    world().onWrite = (key) => {
      // Not by the write of `pending_finalizations`: the ride of B gets its owner there before the end.
      if (key !== 'tracking_state' || refused || ends().length === 0) return;
      refused = true;
      late.write();
      throw new Error('full');
    };
    await stop().catch(() => undefined);
    world().onWrite = null;
    expect(refused).toBe(true);
    expect(gap()).toMatchObject({ owner: A, incomplete: true });

    startJs(null);
    world().online = true;
    await signIn(A);
    expect(sent(OLD)).toEqual([]);
    await signIn(B);
    expectAllThere(upTo(LAST), pressedAt);
    expect(gap()).toMatchObject({ owner: A, incomplete: true });
  });
});

test.each(['pending', 'acked'])('STOP with coverage divides the batch (%s) and ends only the ride of A', async (state) => {
  await rideAfterUpdate({ state });
  world().online = true;
  const pressedAt = now;
  await expect(ride.stopTracking()).resolves.toMatchObject({ finalized: true, pendingUpload: 0, rideId: RIDE });
  expect([...world().finalized.keys()]).toEqual([RIDE]);
  expect(waiting().map((p) => [p.activity_id, p.user_id])).toEqual([[OLD, B], [OLD, B], [OLD, B]]);
  await signIn(B);
  expectAllThere(upTo(LAST), pressedAt);
});

test('the store does not take the divided batch: STOP keeps its end, and the next start sends all', async () => {
  await rideAfterUpdate();
  world().online = true;
  const pressedAt = now;
  const before = world().mem.get('gps_outbox');
  world().onWrite = (key) => {
    if (key === 'gps_outbox') throw new Error('full');
  };
  await expect(ride.stopTracking()).rejects.toThrow('full');
  m.stopGpsBackgroundSync();
  expect(world().mem.get('gps_outbox')).toBe(before);
  expect(world().batches).toEqual([]);
  expect(m.getOpenRideState()).toBeNull();
  expect(ends().map((e) => Date.parse(e.end_time!))).toEqual([pressedAt]);

  startJs(null);
  world().onWrite = null;
  await signIn(A);
  await signIn(B);
  expectAllThere(upTo(LAST), pressedAt);
});

test.each([
  ['known', { owner_user_id: B }],
  // Its owner is noted when the queue is read, so STOP cannot even read it while the store refuses.
  ['not noted', {}],
])('STOP fails before the end is recorded (owner of the old ride %s): the ride goes on, and the next STOP ends it', async (name, owner) => {
  await rideAfterUpdate({ state: 'acked' });
  world().mem.set('pending_finalizations', JSON.stringify([{ activity_id: OLD, distance_m: 70, attempts: 1, ...owner }]));
  world().onWrite = (key) => {
    if (key === 'pending_finalizations') throw new Error('full');
  };
  await expect(ride.stopTracking()).rejects.toThrow('full');
  world().onWrite = null;
  world().online = true;
  await m.processGpsOutbox();
  expect(sent(RIDE)).toHaveLength(1);
  await go(LAST + 1);
  await go(LAST + 2);
  const pressedAt = now;
  await expect(ride.stopTracking()).resolves.toMatchObject({ finalized: true });
  await signIn(B);
  expectAllThere(upTo(LAST + 2), pressedAt);
  if (name === 'known') expect(incomplete()).toBe(false);
});

test('a damaged point in the old batch: STOP numbers the rest anew, and each account still sends its own', async () => {
  await rideAfterUpdate({}, true);
  await ride.stopTracking();
  expect(recorded()).toEqual(upTo(LAST));
  world().online = true;
  await signIn(A);
  expect(sent(OLD)).toEqual([]);
  await signIn(B);
  expectOnlyWholeRides();
  expect(sent(OLD).flatMap((b) => b.seqs)).toHaveLength(3);
  expect(recorded()).toEqual(upTo(LAST));
  expect([...world().finalized.keys()].sort()).toEqual([OLD, RIDE]);
});

test('A signs out after STOP, and JS hears of a late delivery only with B: it is told in the ride of A alone', async () => {
  await rideAfterUpdate({ state: 'acked' });
  const late = goLate(LAST + 1);
  await ride.stopTracking();
  m.setActiveGpsOwner(null);
  await signIn(B);
  await late.tell();
  expect(gap()).toMatchObject({ owner: A, incomplete: true });
  expect(stored('ride_gaps')).toHaveLength(1);
  const { getRideGap } = require('../../src/services/rideGaps') as typeof import('../../src/services/rideGaps');
  expect(getRideGap(RIDE)).toEqual({ metres: 0 });

  world().online = true;
  await signIn(B);
  expect([...world().finalized.keys()]).toEqual([OLD]);
  await signIn(A);
  expectAllThere(upTo(LAST));
  expect(getRideGap(RIDE).incomplete).toBe(true);
});

test.each([['pending', B, A], ['acked', B, A], ['acked', A, B]])(
  'JS dies at any write of STOP and its sending (%s), then account %d signs in and then %d',
  async (state, first, second) => {
    await rideAfterUpdate({ state });
    const mem = new Map(world().mem);
    const phone = JSON.stringify(queue);
    const from = now;
    const wrong: string[] = [];
    let kills = 0;
    let divided = 0;
    for (let at = 1; ; at += 1) {
      Object.assign(world(), {
        mem: new Map(mem), taskRegistered: true, online: true, onWrite: null, onRead: null,
        batches: [], finalized: new Map(), finalizeCalls: [],
      });
      Object.assign(queue, JSON.parse(phone));
      now = from;
      startJs();
      let writes = 0;
      let left: { mem: Map<string, string>; phone: string; taskRegistered: boolean } | null = null;
      world().onWrite = () => {
        writes += 1;
        if (writes < at) return;
        left ??= { mem: new Map(world().mem), phone: JSON.stringify(queue), taskRegistered: world().taskRegistered };
        world().onRead = () => {
          throw new Error(KILLED);
        };
        world().online = false;
        throw new Error(KILLED);
      };
      await ride.stopTracking().catch(() => undefined);
      m.stopGpsBackgroundSync();
      Object.assign(world(), { onWrite: null, onRead: null });
      if (!left) break;
      kills += 1;
      const { phone: queueThen, ...rest } = left as { mem: Map<string, string>; phone: string; taskRegistered: boolean };
      Object.assign(world(), rest, { online: true });
      Object.assign(queue, JSON.parse(queueThen));
      if (stored<Entry>('gps_outbox').every((e) => e.client_batch_id !== 'old')) divided += 1;

      now += 60_000;
      startJs(null);
      const isNoted = world().mem.has('gps_pressed_stop') || ends().length > 0 || world().finalized.has(RIDE);
      await signIn(first);
      await signIn(second);
      if (!isNoted) {
        // The press itself was not stored: the ride is open, and A ends it.
        startJs(A);
        await ride.stopTracking();
      }
      const missing = upTo(LAST).filter((p) => !recorded().includes(p));
      const extra = recorded().length - new Set(recorded()).size;
      const end = Date.parse(world().finalized.get(RIDE)?.endTime ?? '');
      const oldSeqs = sent(OLD).flatMap((b) => b.seqs).sort().join();
      const isWhole = world().batches.every((b) => b.pointActivityIds.every((id) => id === b.activityId));
      // The filter notes a point before the point is stored, so the one being written may be missing.
      const isRight = missing.length <= 1 && extra === 0 && oldSeqs === '1,2,3' && isWhole && waiting().length === 0
        && world().finalized.size === 2 && (!isNoted || end === from);
      if (!isRight) {
        wrong.push(`${at}: missing ${missing.join()}, twice ${extra}, old ${oldSeqs}, ended ${[...world().finalized.keys()].join()} at ${end - from}, waiting ${waiting().length}`);
      }
    }
    expect(wrong).toEqual([]);
    expect(kills).toBeGreaterThan(20);
    // It died before the batch was divided and after that.
    expect(divided).toBeGreaterThan(0);
    expect(divided).toBeLessThan(kills);
  },
);
