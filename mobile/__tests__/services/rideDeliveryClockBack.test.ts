/* eslint-env jest */
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories load the shared world lazily */
/**
 * Sending by WorkManager (#759) and a phone clock set back (#761) together (#777). The GPS code
 * is real; the server and the phone are those of support/gpsWorld, all places are made up.
 * A clock is set back with jest.setSystemTime: the clock nobody can set goes on, as on a phone.
 */
import { resetWorld, world } from './support/gpsWorld';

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

/** What the app asked of WorkManager, and the answers of the runs. */
const mockWork: string[] = [];
/** The session in the keystore: whose it is, and what the server says about it. */
const mockSession = { account: null as number | null, refused: false };

jest.mock('../../src/services/rideDeliveryWork', () => ({
  RIDE_DELIVERY_TASK: '4velo-ride-delivery',
  scheduleRideDelivery: () => mockWork.push('schedule'),
  cancelRideDelivery: () => mockWork.push('cancel'),
  reportRideDeliveryRun: (runId: string, done: boolean) => mockWork.push(`${runId}:${done}`),
}));
// Like authSession.ts: the stored tokens, confirmed by asking the server for the profile.
jest.mock('../../src/services/authSession', () => {
  const owner = jest.requireActual('../../src/services/gpsOwner');
  return {
    restoreSessionFromStorage: async () => {
      if (mockSession.account == null) return null;
      owner.lockGpsOwner();
      return owner.getGpsSessionEpoch();
    },
    loadSessionProfile: async () => {
      if (!require('./support/gpsWorld').world().online) throw new Error('offline');
      if (mockSession.refused) {
        // apiClient removes the tokens of a refused session.
        mockSession.account = null;
        throw new Error('refused');
      }
      return { id: mockSession.account };
    },
    suspendSession: () => owner.lockGpsOwner(),
  };
});
jest.mock('../../src/services/authTokenStorage', () => ({
  authTokenStorage: { getAccessToken: async () => (mockSession.account == null ? null : 'access') },
}));

jest.setTimeout(30_000);

const A = 901;
const B = 902;
const S = 1_000;
const HOUR = 3600;

type Mgr = typeof import('../../src/services/GpsSyncManager');
let m: Mgr;
let ride: InstanceType<Mgr['GpsSyncManager']>;

const settle = async () => {
  for (let i = 0; i < 60; i += 1) await new Promise((r) => setImmediate(r));
};
async function pass(seconds: number): Promise<void> {
  for (let i = 0; i < seconds; i += 1) {
    await settle();
    jest.advanceTimersByTime(S);
  }
  await settle();
}

/** A new process: its memory is lost, the store is not. Without screens: started for a task. */
function startProcess({ screens }: { screens: boolean }): void {
  m?.stopGpsBackgroundSync();
  // Clearing the fake timers also turns the clock back to its start: keep the time of the phone.
  const now = Date.now();
  jest.clearAllTimers();
  jest.setSystemTime(now + 5 * S);
  jest.resetModules();
  world().taskHandler = null;
  world().deliveryTask = null;
  const { AppState } = require('react-native') as typeof import('react-native');
  (AppState as unknown as { currentState: string }).currentState = screens ? 'active' : 'background';
  const owner = require('../../src/services/gpsOwner') as typeof import('../../src/services/gpsOwner');
  m = require('../../src/services/GpsSyncManager') as Mgr;
  require('../../src/services/rideDeliveryTask');
  if (screens) {
    owner.noteScreensDecideAccount();
    m.setActiveGpsOwner(1);
  }
  ride = new m.GpsSyncManager('dev', 1);
}

/** The phone clock, and with it the time of every position, is set back. */
function setBack(seconds: number): void {
  jest.setSystemTime(Date.now() - seconds * S);
}

/** A position `metres` north of the start, a second after the one before. */
async function go(...list: number[]): Promise<void> {
  for (const metres of list) {
    jest.advanceTimersByTime(S);
    await world().taskHandler!({
      data: {
        locations: [{
          coords: { latitude: 52 + metres / 111_195, longitude: 21, altitude: 100, speed: 5, accuracy: 5 },
          timestamp: Date.now(),
        }],
      },
    });
    await settle();
  }
}

async function stop(): Promise<void> {
  let done = false;
  void ride.stopTracking().then(() => (done = true));
  for (let i = 0; i < 20 && !done; i += 1) {
    await settle();
    if (!done) jest.advanceTimersByTime(100);
  }
  expect(done).toBe(true);
}

let runs = 0;
/** WorkManager runs the task, as it does with a network. */
async function runTask(): Promise<string> {
  const runId = `run-${(runs += 1)}`;
  let finished = false;
  void world().deliveryTask!({ data: { runId } }).then(() => (finished = true));
  for (let i = 0; i < 60 && !finished; i += 1) await pass(1);
  expect(finished).toBe(true);
  return runId;
}

function offline(): void {
  world().online = false;
  world().patchFailures = Infinity;
}
function online(): void {
  world().online = true;
  world().patchFailures = 0;
}

const read = <T,>(key: string): T[] => JSON.parse(world().mem.get(key) ?? '[]') as T[];
const queued = () => read<{ activity_id: number }>('pending_finalizations').map((p) => p.activity_id);
const metresOf = (lat: number) => Math.round((lat - 52) * 111_195) || 0;

/** What the server got of a ride, in the order of the numbers. */
function received(id: number): { seq: number; metres: number; time: number }[] {
  return world().batches
    .filter((b) => b.activityId === id)
    .flatMap((b) => b.seqs.map((seq, i) => ({ seq, metres: metresOf(b.lats![i]!), time: b.times![i]! })))
    .sort((a, b) => a.seq - b.seq);
}

/** Sent whole and once: these places, numbers not repeated, times rising, ended once. */
function expectWhole(id: number, metres: number[]): void {
  const points = received(id);
  expect(points.map((p) => p.metres)).toEqual(metres);
  expect(new Set(points.map((p) => p.seq)).size).toBe(points.length);
  const times = points.map((p) => p.time);
  expect(times).toEqual([...new Set(times)].sort((a, b) => a - b));
  expect(world().finalizeCalls.filter((c) => c === id)).toEqual([id]);
  expect(queued()).not.toContain(id);
  expect(read<{ activity_id: number }>('gps_buffer').filter((p) => p.activity_id === id)).toEqual([]);
}

/**
 * Ride A with the clock set back an hour in its middle, stopped without coverage. The first two
 * positions after a set-back are not recorded: they tell it apart from one stale position.
 */
const A_PLACES = [0, 5, 10, 15, 30, 35, 40];
async function rideAStoppedOffline(): Promise<void> {
  offline();
  await go(0, 5, 10, 15);
  setBack(HOUR);
  await go(20, 25, 30, 35, 40);
  await stop();
  await pass(5);
  expect(queued()).toEqual([A]);
  expect(world().batches).toEqual([]);
}

beforeEach(async () => {
  jest.useFakeTimers({ now: new Date('2026-12-21T10:00:00Z'), doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  resetWorld();
  world().serverOwners.set(A, 1);
  world().serverOwners.set(B, 1);
  mockWork.length = 0;
  mockSession.account = 1;
  mockSession.refused = false;
  runs = 0;
  startProcess({ screens: true });
  await ride.startTracking(A);
});
afterEach(() => {
  m.stopGpsBackgroundSync();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('the clock set back again while the app is closed: the task sends the ride from a new process', async () => {
  await rideAStoppedOffline();
  // A safeguard only: nothing below depends on this second set-back. It would fail this test if
  // sending ever came to depend on the phone clock.
  setBack(HOUR);
  startProcess({ screens: false });
  online();
  const run = await runTask();
  expectWhole(A, A_PLACES);
  expect(mockWork).toContain(`${run}:true`);
});

test('ride B recorded while the task sends A, with another set-back: B stays open, both end once', async () => {
  await rideAStoppedOffline();
  online();
  let asked = 0;
  world().onIngestRequest = () => (asked += 1);
  let release!: () => void;
  world().gate = new Promise<void>((resolve) => (release = resolve));
  // The app opened again, with no sending of its own on its way: only the task sends A.
  startProcess({ screens: true });
  let finished = false;
  void world().deliveryTask!({ data: { runId: 'during-b' } }).then(() => (finished = true));
  await pass(2);
  // A's points are on their way, without an answer, before B starts.
  expect(asked).toBe(1);
  expect(world().batches).toEqual([]);
  await ride.startTracking(B);
  await go(100, 105, 110);
  setBack(HOUR);
  await go(115, 120, 125, 130);
  // A's request is still without an answer while B records.
  expect(finished).toBe(false);
  expect(world().finalizeCalls).toEqual([]);
  world().gate = null;
  release();
  for (let i = 0; i < 60 && !finished; i += 1) await pass(1);
  expect(finished).toBe(true);
  await pass(60);

  expectWhole(A, A_PLACES);
  // The task and the sending of the running app leave B open.
  expect(m.getOpenRideState()).toBe('active');
  expect(queued()).toEqual([]);
  expect(world().finalizeCalls).toEqual([A]);

  await go(135, 140);
  await stop();
  await pass(60);
  await runTask();
  expectWhole(B, [100, 105, 110, 125, 130, 135, 140]);
  expectWhole(A, A_PLACES);
});

test('B paused, the app killed, the clock set back in the pause: the task sends A, B goes on and ends once', async () => {
  await rideAStoppedOffline();
  await ride.startTracking(B);
  await go(100, 105, 110);
  await ride.pauseTracking();
  m.stopGpsBackgroundSync();
  setBack(HOUR);

  startProcess({ screens: false });
  online();
  await runTask();
  expectWhole(A, A_PLACES);
  // The paused ride is not the task's to end; its points may go ahead.
  expect(world().finalizeCalls).toEqual([A]);
  expect(queued()).toEqual([]);
  expect(m.getOpenRideState()).toBe('paused');

  startProcess({ screens: true });
  await m.restoreRideTrackingAfterRelaunch();
  expect(await ride.resumeTracking()).toBe(true);
  await go(500, 505, 510);
  await stop();
  await pass(60);
  await runTask();
  expectWhole(B, [100, 105, 110, 500, 505, 510]);
  expectWhole(A, A_PLACES);
  // The way of the pause is not counted.
  expect(world().finalized.get(B)!.distance).toBeCloseTo(20, 0);
});

test('points the server does not take: the task does not end the ride before them', async () => {
  await rideAStoppedOffline();
  startProcess({ screens: false });
  online();
  world().ingestFailures = Infinity;
  const first = await runTask();
  expect(world().finalizeCalls).toEqual([]);
  expect(mockWork).toContain(`${first}:false`);
  world().ingestFailures = 0;
  await runTask();
  expectWhole(A, A_PLACES);
});

/**
 * #772: the ride time and the end come from the ride's own clock (rideClock.ts: the start plus what
 * the monotonic clock counted), so a set-back longer than the ride changes neither.
 */
test('after a set-back of an hour the ride has its real ride time and ends after its start (#772)', async () => {
  const started = Date.now();
  await rideAStoppedOffline();
  online();
  await runTask();
  const done = world().finalized.get(A)!;
  // About 9 s were ridden: nothing like 0, and nothing like the hour that was set back.
  expect(done.rideSeconds).toBeGreaterThanOrEqual(8);
  expect(done.rideSeconds).toBeLessThanOrEqual(12);
  expect(Date.parse(done.endTime!)).toBeGreaterThanOrEqual(started);
  expect(Date.parse(done.endTime!) - started).toBeLessThanOrEqual(15_000);
});
