/* eslint-env jest */
/**
 * Batches of positions left by an app from before one batch meant one ride (#471). Such a batch is
 * the oldest points of the store, whatever they were, under the number of the first ride: also the
 * points of two accounts together. After an update each account gets and sends only its own.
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
jest.mock('../../src/services/gpsWsIngest', () => ({ WS_INGEST_ENABLED: false, postTelemetryBatchViaWs: async () => null }));
jest.mock('../../src/services/gpsTelemetryUrl', () => ({ TELEMETRY_URL: 'http://telemetry.test' }));
jest.mock('../../src/services/gpsEncryptedStorage', () => require('./support/gpsWorld').factories.encryptedStorage());
jest.mock('../../src/services/gpsFinalization', () => require('./support/gpsWorld').factories.finalization());
jest.mock('../../src/services/apiClient', () => require('./support/gpsWorld').factories.apiClient());
// A refused request is not repeated after a real wait.
jest.mock('../../src/services/waitOnScreen', () => ({ waitOnScreen: async () => false }));

type Manager = typeof import('../../src/services/GpsSyncManager');
type Point = { user_id: number | null; activity_id: number | null; seq: number; timestamp: number; lat: number };
type Entry = {
  client_batch_id: string; owner_user_id?: number | null; points: Point[]; state: string; attempts: number;
  created_at: number; activity_id: number | null; point_count: number; max_seq: number; incomplete?: boolean;
};

/**
 * The rules of the real telemetry (durable_routes.py, db.py): one batch is one ride of one account
 * with numbers in a row; a point is stored once for its ride, time and number; a number of a batch
 * stands for one content. A ride ends when receipts cover it, so `world().batches` gets the points
 * that a receipt covers for the first time.
 */
const mockServer = {
  points: new Map<string, number>(),
  /** Requests to store a point it already had. */
  repeated: 0,
  receipts: new Map<string, string>(),
  covered: new Set<string>(),
};
const mockKey = (p: Point) => `${p.activity_id}:${p.seq}:${p.timestamp}`;
jest.mock('axios', () => ({
  __esModule: true,
  default: {
    isAxiosError: (error: { response?: unknown }) => Boolean(error.response),
    post: async (_url: string, body: { packets: Point[]; client_batch_id: string; activity_id: number }) => {
      const w = (require('./support/gpsWorld') as typeof import('./support/gpsWorld')).world();
      const refuse = (status: number) => {
        throw Object.assign(new Error(`HTTP ${status}`), { response: { status, headers: {} } });
      };
      const { packets, client_batch_id: id, activity_id: ride } = body;
      const users = new Set(packets.map((p) => p.user_id));
      // The token is of the ride's owner.
      if ([...users].some((user) => user !== null && user !== w.serverOwners.get(ride))) refuse(403);
      const numbers = packets.map((p) => p.seq).sort((a, b) => a - b);
      if (users.size !== 1 || users.has(null) || numbers.some((seq, i) => seq !== numbers[0]! + i)) refuse(422);
      if (packets.some((p) => p.activity_id !== ride)) refuse(409);
      const content = JSON.stringify(packets);
      const receipt = mockServer.receipts.get(id);
      if (receipt !== undefined && receipt !== content) refuse(409);
      if (packets.some((p) => (mockServer.points.get(mockKey(p)) ?? p.lat) !== p.lat)) refuse(409);
      if (receipt === undefined) {
        mockServer.receipts.set(id, content);
        mockServer.repeated += packets.filter((p) => mockServer.points.has(mockKey(p))).length;
        const fresh = packets.filter((p) => !mockServer.covered.has(mockKey(p)));
        for (const p of packets) {
          mockServer.points.set(mockKey(p), p.lat);
          mockServer.covered.add(mockKey(p));
        }
        w.batches.push({ activityId: ride, pointActivityIds: fresh.map((p) => p.activity_id), seqs: fresh.map((p) => p.seq), clientBatchId: id });
      }
      if (w.lostAnswers > 0) {
        w.lostAnswers -= 1;
        throw new Error('no answer');
      }
      return { status: 202, data: { client_batch_id: id, acked: true, inserted: packets.length } };
    },
  },
}));

const A = 1;
const B = 2;
const RIDE_A = 101;
const RIDE_B = 102;

let m: Manager;
/** The process ends and the app starts again; nobody is signed in yet. */
function launch(): void {
  m?.stopGpsBackgroundSync();
  jest.resetModules();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  m = require('../../src/services/GpsSyncManager') as Manager;
}
async function signIn(account: number): Promise<void> {
  m.setActiveGpsOwner(account);
  await m.recoverGpsDataOnLaunch();
}

const points = (user: number | null, ride: number, count: number, from = 1) =>
  Array.from({ length: count }, (_, i) => {
    const seq = from + i;
    const timestamp = 1_900_000_000 + ride * 1000 + seq;
    return {
      device_id: 'dev', user_id: user, activity_id: ride, lat: 52 + seq * 0.0001, lon: 21, altitude_m: 0,
      speed_ms: 3, accuracy_m: 5, timestamp, seq, idempotency_key: `${ride}:${timestamp}:${seq}`,
    };
  });
/** The queue as the old app wrote it: no owner of a batch, the number of the first point's ride. */
function leave(batches: ReturnType<typeof points>[], ends: number[], extra: object = {}): void {
  const { mem } = world();
  mem.set('gps_buffer_schema', '2');
  mem.set('gps_outbox', JSON.stringify(batches.map((all, i) => ({
    client_batch_id: `old-${i}`, points: all, created_at: 1, attempts: 1, state: 'pending',
    activity_id: all[0]!.activity_id, point_count: all.length, max_seq: Math.max(...all.map((p) => p.seq)), ...extra,
  }))));
  mem.set('pending_finalizations', JSON.stringify(ends.map((activity_id) => ({ activity_id, distance_m: 70, attempts: 1 }))));
}
const queue = () => JSON.parse(world().mem.get('gps_outbox') ?? '[]') as Entry[];
const kept = () => queue().flatMap((entry) => entry.points).map((p) => `${p.activity_id}:${p.seq}:${p.user_id}`).sort();
const sent = () => world().batches.flatMap((b) => b.seqs.map((seq, i) => `${b.pointActivityIds[i]}:${seq}`)).sort();
/** Like the server: one batch, one ride. */
const onlyWholeRides = () => world().batches.every((b) => b.pointActivityIds.every((id) => id === b.activityId));

function reset(): void {
  resetWorld();
  world().serverOwners = new Map([[RIDE_A, A], [RIDE_B, B]]);
  Object.assign(mockServer, { points: new Map(), repeated: 0, receipts: new Map(), covered: new Set() });
}
beforeEach(() => {
  reset();
  launch();
});
afterEach(() => m.stopGpsBackgroundSync());

const both = (extra: object = {}) => leave([[...points(A, RIDE_A, 3), ...points(B, RIDE_B, 2)]], [RIDE_A, RIDE_B], extra);
/** Every point is on the server once, both rides are ended and nothing waits. */
function expectAllThere(rides: string[] = ['101:1', '101:2', '101:3', '102:1', '102:2']): void {
  expect([...mockServer.points.keys()].map((key) => key.split(':').slice(0, 2).join(':')).sort()).toEqual(rides);
  expect([...world().finalized.keys()].sort()).toEqual([RIDE_A, RIDE_B]);
  expect(queue()).toEqual([]);
}

test('A -> B: A sends only their own positions, those of B wait for B', async () => {
  both();
  await signIn(A);
  expect(onlyWholeRides()).toBe(true);
  expect(sent()).toEqual(['101:1', '101:2', '101:3']);
  expect(kept()).toEqual(['102:1:2', '102:2:2']);
  expect([...world().finalized.keys()]).toEqual([RIDE_A]);

  m.setActiveGpsOwner(null);
  await signIn(B);
  expect(onlyWholeRides()).toBe(true);
  expect(sent()).toEqual(['101:1', '101:2', '101:3', '102:1', '102:2']);
  expect([...world().finalized.keys()]).toEqual([RIDE_A, RIDE_B]);
  expect(queue()).toEqual([]);
});

test('B signs in first: gets their own ride and nothing of A', async () => {
  both();
  await signIn(B);
  expect(sent()).toEqual(['102:1', '102:2']);
  expect(kept()).toEqual(['101:1:1', '101:2:1', '101:3:1']);
  expect([...world().finalized.keys()]).toEqual([RIDE_B]);
});

test('A -> signed out -> A: nothing goes while nobody is signed in, then A sends, and B still waits', async () => {
  both();
  world().online = false;
  await signIn(A);
  m.setActiveGpsOwner(null);
  world().online = true;
  await m.recoverGpsDataOnLaunch();
  await m.processGpsOutbox();
  expect(sent()).toEqual([]);
  expect(kept()).toHaveLength(5);

  launch();
  await signIn(A);
  expect(sent()).toEqual(['101:1', '101:2', '101:3']);
  expect(kept()).toEqual(['102:1:2', '102:2:2']);
});

test('without an owner: each ride goes only to the account the server names', async () => {
  leave([[...points(null, RIDE_A, 2), ...points(null, RIDE_B, 2)]], [RIDE_A, RIDE_B]);
  const C = 3;
  await signIn(C);
  expect(sent()).toEqual([]);
  expect(kept()).toEqual(['101:1:null', '101:2:null', '102:1:null', '102:2:null']);

  await signIn(A);
  expect(sent()).toEqual(['101:1', '101:2']);
  expect(kept()).toEqual(['102:1:null', '102:2:null']);

  await signIn(B);
  expect(sent()).toEqual(['101:1', '101:2', '102:1', '102:2']);
  expect([...world().finalized.keys()]).toEqual([RIDE_A, RIDE_B]);
});

test('a batch a later version already gave to A: the positions of B go back to B', async () => {
  leave([[...points(A, RIDE_A, 2), ...points(B, RIDE_B, 2)]], [RIDE_A, RIDE_B], { owner_user_id: A });
  await signIn(A);
  expect(sent()).toEqual(['101:1', '101:2']);
  await signIn(B);
  expect(sent()).toEqual(['101:1', '101:2', '102:1', '102:2']);
});

test('one ride with positions of two accounts is sent by nobody and stays', async () => {
  leave([[...points(A, RIDE_A, 2), ...points(B, RIDE_A, 2, 3)]], [RIDE_A]);
  await signIn(A);
  await signIn(B);
  expect(sent()).toEqual([]);
  expect(kept()).toEqual(['101:1:1', '101:2:1', '101:3:2', '101:4:2']);
  expect(world().finalized.size).toBe(0);
});

test('two rides of one account in one batch are both sent and ended', async () => {
  world().serverOwners.set(RIDE_B, A);
  leave([[...points(A, RIDE_A, 2), ...points(A, RIDE_B, 1)], points(A, RIDE_B, 2, 2)], [RIDE_A, RIDE_B]);
  await signIn(A);
  expect(onlyWholeRides()).toBe(true);
  expect(sent()).toEqual(['101:1', '101:2', '102:1', '102:2', '102:3']);
  expect([...world().finalized.keys()]).toEqual([RIDE_A, RIDE_B]);
});

test('a batch of one ride keeps its number: the server may already have it', async () => {
  leave([points(A, RIDE_A, 2), points(B, RIDE_B, 2)], []);
  const before = queue();
  await signIn(A);
  expect(world().batches.map((b) => b.clientBatchId)).toEqual(['old-0']);
  expect(queue()).toEqual([before[1]]);
});

/*
 * `acked`: an answer came for the whole batch and the app died before removing it. The server does
 * not confirm two rides together, so nothing is known about each of them.
 */
describe.each([
  ['has nothing of it', []],
  ['has only the ride of A', [RIDE_A]],
  ['has only the ride of B', [RIDE_B]],
  ['has all of it', [RIDE_A, RIDE_B]],
])('a confirmed batch of two rides, not removed yet, when the server %s', (_name, there) => {
  test('is sent again by ride: nothing is missing and nothing is stored twice', async () => {
    both({ state: 'acked' });
    const known = queue()[0]!.points.filter((p) => there.includes(p.activity_id!));
    for (const p of known) mockServer.points.set(mockKey(p), p.lat);
    await signIn(A);
    expect(kept()).toEqual(['102:1:2', '102:2:2']);
    await signIn(B);
    expectAllThere();
    expect(mockServer.repeated).toBe(known.length);
  });
});

test('a confirmed batch of one ride is removed without sending, as before', async () => {
  leave([points(A, RIDE_A, 2)], [], { state: 'acked' });
  await signIn(A);
  expect(mockServer.receipts.size).toBe(0);
  expect(queue()).toEqual([]);
});

test('the answer for a divided batch is lost: the same number comes again and is stored once', async () => {
  both({ state: 'acked' });
  world().lostAnswers = 1;
  await signIn(A);
  expect(kept()).toHaveLength(5);
  launch();
  await signIn(A);
  await signIn(B);
  expectAllThere();
  expect(mockServer.receipts.size).toBe(2);
  expect(mockServer.repeated).toBe(0);
});

test('points already put in the next batch too are stored once', async () => {
  // The old app died between writing a batch and clearing the buffer.
  leave([[...points(A, RIDE_A, 2), ...points(B, RIDE_B, 2)], points(B, RIDE_B, 3)], [RIDE_A, RIDE_B]);
  await signIn(A);
  await signIn(B);
  expectAllThere(['101:1', '101:2', '102:1', '102:2', '102:3']);
  expect(mockServer.repeated).toBe(2);
});

describe('some points of a ride have a known account and some have none', () => {
  const some = (user: number, ride: number) => [...points(user, ride, 2), ...points(null, ride, 1, 3)];
  const ids = ['101:1', '101:2', '101:3', '102:1', '102:2', '102:3'];

  test.each([['no owner of the batch', {}], ['the batch given to A before', { owner_user_id: A }]])(
    'the server decides about the ride: %s', async (_name, extra) => {
      leave([[...some(A, RIDE_A), ...some(B, RIDE_B)]], [RIDE_A, RIDE_B], extra);
      await signIn(3);
      expect(mockServer.points.size).toBe(0);
      expect(kept()).toHaveLength(6);
      await signIn(A);
      expect(sent()).toEqual(ids.slice(0, 3));
      expect(kept()).toEqual(['102:1:2', '102:2:2', '102:3:null']);
      await signIn(B);
      expectAllThere(ids);
    });

  test('the known account is not the one the server names: nobody sends it, and it stays', async () => {
    leave([[...some(B, RIDE_A), ...points(B, RIDE_B, 1)]], [RIDE_A, RIDE_B]);
    await signIn(A);
    await signIn(B);
    expect(sent()).toEqual(['102:1']);
    expect(kept().map((p) => p.slice(0, 5))).toEqual(['101:1', '101:2', '101:3']);
    expect(kept().slice(0, 2)).toEqual(['101:1:2', '101:2:2']);
  });
});

test.each([[3, 3], [5, 2], [2, 5]])('numbers of the two rides overlap (%d and %d): each part has its own last one', (a, b) => {
  leave([[...points(A, RIDE_A, a), ...points(B, RIDE_B, b)]], []);
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const store = require('../../src/services/gpsSyncStorage') as typeof import('../../src/services/gpsSyncStorage');
  const { getGpsStorage } = jest.requireMock<typeof import('../../src/services/gpsEncryptedStorage')>('../../src/services/gpsEncryptedStorage');
  store.splitMixedBatches(getGpsStorage()!);
  expect(queue().map((e) => [e.activity_id, e.point_count, e.max_seq])).toEqual([[RIDE_A, a, a], [RIDE_B, b, b]]);
  expect(store.peekNextPointSeq(getGpsStorage()!, RIDE_A)).toBe(a + 1);
  expect(store.peekNextPointSeq(getGpsStorage()!, RIDE_B)).toBe(b + 1);
});

test.each(['pending', 'syncing', 'acked'])('a part of a batch that was %s is a batch not sent yet', (state) => {
  both({ state, attempts: 7, created_at: 5, incomplete: true, owner_user_id: A, later: 'unknown' });
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const store = require('../../src/services/gpsSyncStorage') as typeof import('../../src/services/gpsSyncStorage');
  const { getGpsStorage } = jest.requireMock<typeof import('../../src/services/gpsEncryptedStorage')>('../../src/services/gpsEncryptedStorage');
  const old = queue()[0]!;
  store.splitMixedBatches(getGpsStorage()!);
  const parts = queue();
  const part = { client_batch_id: expect.any(String), created_at: 5, attempts: 0, state: 'pending', incomplete: true };
  expect(parts).toEqual([
    { ...part, points: old.points.slice(0, 3), activity_id: RIDE_A, owner_user_id: A, point_count: 3, max_seq: 3 },
    { ...part, points: old.points.slice(3), activity_id: RIDE_B, owner_user_id: B, point_count: 2, max_seq: 2 },
  ]);
  expect(new Set([old, ...parts].map((e) => e.client_batch_id)).size).toBe(3);
  // Done once: the next pass changes nothing.
  store.splitMixedBatches(getGpsStorage()!);
  expect(queue()).toEqual(parts);
});

test.each(['pending', 'syncing', 'acked'])('the app may die at any write (%s): no position is lost or doubled', async (state) => {
  const run = async () => {
    await signIn(A);
    await signIn(B);
  };
  both({ state });
  const start = world().ops;
  await run();
  const writes = world().ops - start;
  expect(writes).toBeGreaterThan(5);

  for (let n = 1; n <= writes; n += 1) {
    reset();
    both({ state });
    launch();
    world().crashAtOp = n;
    await run().catch((error: Error) => expect(error.message).toBe(KILLED));
    world().crashAtOp = null;
    expect(new Set([...sent(), ...kept().map((p) => p.split(':').slice(0, 2).join(':'))]).size).toBe(5);

    launch();
    await run();
    expect(onlyWholeRides()).toBe(true);
    expectAllThere();
  }
});
