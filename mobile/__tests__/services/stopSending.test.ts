/* eslint-env jest */
/**
 * STOP does not keep the rider waiting for the server (#658): the result comes within 2 s from
 * what is in the phone, and the same sending goes on. The GPS code is real, the server and the
 * phone are those of support/gpsWorld; the timers are moved by the tests.
 */
import { resetWorld, withoutGaps, world } from './support/gpsWorld';

jest.mock('../../src/services/gpsBackgroundProofLogging', () => ({
  isGpsBackgroundProofEnabled: () => false,
  logGpsBackgroundProof: () => undefined,
}));
jest.mock('@react-native-community/netinfo', () => require('./support/gpsWorld').factories.netInfo());
jest.mock('expo-location', () => require('./support/gpsWorld').factories.location());
jest.mock('expo-task-manager', () => require('./support/gpsWorld').factories.taskManager());
jest.mock('../../src/services/FirebaseService', () => ({
  firebaseCapture: jest.fn(),
  setAnalyticsEvent: jest.fn(),
}));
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
const NEXT_RIDE = 902;
const S = 1_000;

type Mgr = typeof import('../../src/services/GpsSyncManager');
type Stop = Awaited<ReturnType<InstanceType<Mgr['GpsSyncManager']>['stopTracking']>>;
let m: Mgr;
let ride: InstanceType<Mgr['GpsSyncManager']>;
let n: number;

const settle = async () => {
  for (let i = 0; i < 60; i += 1) await new Promise((r) => setImmediate(r));
};
/** Time goes by, a second at a time, with everything that happens in it. */
async function pass(seconds: number): Promise<void> {
  for (let i = 0; i < seconds; i += 1) {
    await settle();
    jest.advanceTimersByTime(S);
  }
  await settle();
}

/** The app opened (again): its memory is lost, the store is not. */
function startProcess(owner = 1): void {
  jest.resetModules();
  world().taskHandler = null;
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { AppState } = require('react-native') as typeof import('react-native');
  (AppState as unknown as { currentState: string }).currentState = 'active';
  m = require('../../src/services/GpsSyncManager') as Mgr;
  /* eslint-enable @typescript-eslint/no-require-imports */
  m.setActiveGpsOwner(owner);
  ride = new m.GpsSyncManager('dev', owner);
}

async function positions(count: number): Promise<void> {
  for (let i = 0; i < count; i += 1) {
    n += 1;
    jest.setSystemTime(Date.now() + 10 * S);
    await world().taskHandler!({
      data: {
        locations: [{
          coords: { latitude: 52 + n * 0.0003, longitude: 21, altitude: 100, speed: 3, accuracy: 5 },
          timestamp: Date.now(),
        }],
      },
    });
  }
}

/** STOP, and how long its result took. */
async function stop(): Promise<Stop & { tookMs: number }> {
  const from = Date.now();
  let result: (Stop & { tookMs: number }) | undefined;
  void ride.stopTracking().then((r) => (result = { ...r, tookMs: Date.now() - from }));
  for (let i = 0; i < 20 && !result; i += 1) {
    await settle();
    if (!result) jest.advanceTimersByTime(100);
  }
  await settle();
  expect(result).toBeDefined();
  return result!;
}

function offline(): void {
  world().online = false;
  world().patchFailures = Infinity;
}
function online(): void {
  world().online = true;
  world().patchFailures = 0;
}
/** Requests that get no answer until they are released: the connection is dead. */
function deadConnection(): { release: () => void } {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  world().gate = gate;
  world().patchGate = gate;
  return {
    release: () => {
      world().gate = null;
      world().patchGate = null;
      release();
    },
  };
}

type StoredPoint = { activity_id: number; seq: number };
const read = <T,>(key: string): T[] => JSON.parse(world().mem.get(key) ?? '[]') as T[];
const stored = (id: number) =>
  [...read<StoredPoint>('gps_buffer'), ...read<{ points: StoredPoint[] }>('gps_outbox').flatMap((b) => b.points)]
    .filter((p) => p.activity_id === id)
    .map((p) => p.seq)
    .sort((a, b) => a - b);
const received = (id: number) =>
  world().batches.filter((b) => b.activityId === id).flatMap((b) => b.seqs).sort((a, b) => a - b);
const upTo = (count: number) => Array.from({ length: count }, (_, i) => i + 1);
const queue = () => read<{ activity_id: number; end_time: string; elevation_gain_m?: number }>('pending_finalizations');

/** The most requests for points on their way at the same time, and the batches asked about. */
function watchIngest() {
  const seen = { now: 0, most: 0, asked: 0 };
  /* eslint-disable-next-line @typescript-eslint/no-require-imports */
  const axios = (require('axios') as { default: { post: (...a: unknown[]) => Promise<unknown> } }).default;
  const post = axios.post;
  axios.post = async (...args) => {
    seen.now += 1;
    seen.asked += 1;
    seen.most = Math.max(seen.most, seen.now);
    try {
      return await post(...args);
    } finally {
      seen.now -= 1;
    }
  };
  return seen;
}

beforeEach(async () => {
  jest.useFakeTimers({ now: new Date('2026-12-20T10:00:00Z'), doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  resetWorld();
  world().serverOwners.set(RIDE, 1).set(NEXT_RIDE, 1);
  n = 0;
  startProcess();
  await ride.startTracking(RIDE);
});
afterEach(() => {
  m.stopGpsBackgroundSync();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('a server that answers: STOP gives the final result, nothing is left for later', async () => {
  await positions(6);
  const result = await stop();
  expect(result).toMatchObject({ finalized: true, pendingUpload: 0, rideSeconds: 60 });
  expect(result.sending).toBeUndefined();
  expect(world().finalizeCalls).toEqual([RIDE]);
});

test('without coverage: the result within 2 s with the ride in the phone; sent and ended once when it is back', async () => {
  offline();
  await positions(6);
  const pressedAt = new Date().toISOString();
  const result = await stop();
  expect(result.tookMs).toBeLessThanOrEqual(2 * S);
  expect(result).toMatchObject({ finalized: false, pendingUpload: 6, rideSeconds: 60 });
  expect(stored(RIDE)).toEqual(upTo(6));
  expect(queue()).toMatchObject([{ activity_id: RIDE, end_time: pressedAt, elevation_gain_m: 0 }]);
  expect(result.elevationGainM).toBe(0); // the recorded one, for the summary (#638)
  expect(world().taskRegistered).toBe(false); // GPS is off

  await pass(60);
  expect(await result.sending).toMatchObject({ finalized: false, pendingUpload: 6 });
  expect(stored(RIDE)).toEqual(upTo(6));
  online();
  await pass(400);
  expect(received(RIDE)).toEqual(upTo(6));
  expect(world().finalizeCalls).toEqual([RIDE]);
  expect(world().finalized.get(RIDE)).toMatchObject({ endTime: pressedAt, rideSeconds: 60 });
  expect([stored(RIDE), queue()]).toEqual([[], []]);
});

test('a dead connection: the result within 2 s; the same sending ends when the server answers', async () => {
  await positions(6);
  const connection = deadConnection();
  const result = await stop();
  expect(result.tookMs).toBeLessThanOrEqual(2 * S);
  expect(result).toMatchObject({ finalized: false, pendingUpload: 6, rideSeconds: 60 });
  await pass(60);
  expect(world().finalizeCalls).toEqual([]);
  connection.release();
  await settle();
  expect(await result.sending).toMatchObject({ finalized: true, pendingUpload: 0, rideSeconds: 60, elevationGainM: 0 });
  expect(received(RIDE)).toEqual(upTo(6));
  expect(world().finalizeCalls).toEqual([RIDE]);
  expect([stored(RIDE), queue()]).toEqual([[], []]);
});

test('the sending fails after the result: the ride stays in the phone and is sent later', async () => {
  await positions(6);
  const connection = deadConnection();
  const result = await stop();
  world().onRead = (key) => {
    if (key !== 'gps_outbox') return;
    world().onRead = null;
    throw new Error('unreadable');
  };
  connection.release();
  await settle();
  expect(await result.sending).toBeNull();
  await pass(400);
  expect(received(RIDE)).toEqual(upTo(6));
  expect(world().finalizeCalls).toEqual([RIDE]);
});

test('the next ride starts while the last one is being sent: their points and numbers do not mix', async () => {
  await positions(6);
  const connection = deadConnection();
  const result = await stop();
  await ride.startTracking(NEXT_RIDE);
  await positions(4);
  await pass(40); // also the sending of the new ride begins
  expect(m.getOpenRideState()).toBe('active');
  connection.release();
  await settle();
  expect(await result.sending).toMatchObject({ finalized: true });
  // The end of the old sending leaves the new ride alone.
  expect(m.getOpenRideState()).toBe('active');
  expect(world().taskRegistered).toBe(true);
  expect(world().finalizeCalls).toEqual([RIDE]);
  await positions(3);
  expect(await stop()).toMatchObject({ finalized: true, pendingUpload: 0 });
  expect([received(RIDE), received(NEXT_RIDE)]).toEqual([upTo(6), upTo(7)]);
  expect(world().batches.every((b) => b.pointActivityIds.every((id) => id === b.activityId))).toBe(true);
  const ids = world().batches.map((b) => b.clientBatchId);
  expect(new Set(ids).size).toBe(ids.length);
  expect(world().finalizeCalls).toEqual([RIDE, NEXT_RIDE]);
  expect(world().patches.every((p) => p.coords.length <= 7)).toBe(true);
});

test.each([
  ['before anything was sent', 'route'],
  ['after the points arrived, without an answer', 'answer'],
])('the app killed during the sending (%s): after opening the ride arrives and ends once', async (_name, when) => {
  await positions(6);
  const pressedAt = new Date().toISOString();
  if (when === 'answer') {
    world().lostAnswers = Infinity;
    await stop();
    expect(received(RIDE)).toEqual(upTo(6));
    world().lostAnswers = 0;
  } else {
    deadConnection();
    await stop();
  }
  expect(stored(RIDE)).toEqual(upTo(6));
  m.stopGpsBackgroundSync();
  jest.clearAllTimers(); // the process is gone, and what waited in it
  world().gate = null;
  world().patchGate = null;

  startProcess();
  await m.restoreRideTrackingAfterRelaunch(1);
  expect(m.getOpenRideState()).toBeNull();
  void m.recoverGpsDataOnLaunch();
  await pass(60);
  expect(received(RIDE)).toEqual(upTo(6));
  expect(withoutGaps(received(RIDE))).toBe(true);
  expect(world().finalizeCalls).toEqual([RIDE]);
  expect(world().finalized.get(RIDE)).toMatchObject({ endTime: pressedAt });
  expect([stored(RIDE), queue()]).toEqual([[], []]);
});

test('signing out during the sending: the ride waits for its owner, the next account neither sees nor sends it', async () => {
  offline();
  await positions(6);
  const result = await stop();
  m.setActiveGpsOwner(null);
  online();
  await pass(60);
  expect(await result.sending).toMatchObject({ finalized: false });
  expect([received(RIDE), world().finalizeCalls]).toEqual([[], []]);

  m.setActiveGpsOwner(2);
  expect(m.isTrackingRecoveryPending()).toBe(false);
  await m.runManualGpsRecovery();
  expect([received(RIDE), stored(RIDE)]).toEqual([[], upTo(6)]);

  m.setActiveGpsOwner(1);
  expect(m.isTrackingRecoveryPending()).toBe(true); // "a ride waits to be sent" is shown again
  await m.runManualGpsRecovery();
  expect([received(RIDE), world().finalizeCalls]).toEqual([upTo(6), [RIDE]]);
});

test('"Send now" during the sending waits for it instead of starting another one', async () => {
  await positions(6);
  const ingest = watchIngest();
  const connection = deadConnection();
  let routes = 0;
  world().onPatchRequest = () => { routes += 1; };
  const result = await stop();
  let done: boolean | undefined;
  void m.runManualGpsRecovery().then((ok) => (done = ok));
  void m.runManualGpsRecovery();
  await pass(5);
  expect([routes, ingest.asked, done]).toEqual([1, 0, undefined]);
  connection.release();
  await settle();
  expect(done).toBe(true);
  expect(await result.sending).toMatchObject({ finalized: true });
  expect([routes, ingest.asked, ingest.most]).toEqual([1, 1, 1]);
  expect(world().finalizeCalls).toEqual([RIDE]);
});

test('"Send now" of the next account does not wait for the sending of the previous one', async () => {
  await positions(6);
  const connection = deadConnection();
  await stop();
  m.setActiveGpsOwner(2);
  await expect(m.runManualGpsRecovery()).resolves.toBe(true);
  connection.release();
  await settle();
  expect(received(RIDE)).toEqual([]);
});
