/* eslint-env jest */
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories load the shared world lazily */
/**
 * A stopped ride is sent by itself once the network is back, also after the app was closed or
 * the phone restarted (#758). Android's WorkManager runs the task of rideDeliveryTask.ts; here
 * the test runs it. The GPS code is real, the server and the phone are those of support/gpsWorld.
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

const RIDE = 901;
const S = 1_000;

type Mgr = typeof import('../../src/services/GpsSyncManager');
type Owner = typeof import('../../src/services/gpsOwner');
let m: Mgr;
let owner: Owner;
let ride: InstanceType<Mgr['GpsSyncManager']>;
let n: number;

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

/**
 * A new process: its memory is lost, the store is not. With the screens the rider is signed in
 * as usual; without them Android started the app only for a task.
 */
function startProcess({ screens }: { screens: boolean }): void {
  m?.stopGpsBackgroundSync();
  jest.clearAllTimers();
  jest.resetModules();
  world().taskHandler = null;
  world().deliveryTask = null;
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { AppState } = require('react-native') as typeof import('react-native');
  (AppState as unknown as { currentState: string }).currentState = screens ? 'active' : 'background';
  owner = require('../../src/services/gpsOwner') as Owner;
  m = require('../../src/services/GpsSyncManager') as Mgr;
  require('../../src/services/rideDeliveryTask');
  /* eslint-enable @typescript-eslint/no-require-imports */
  if (screens) {
    owner.noteScreensDecideAccount();
    m.setActiveGpsOwner(1);
  }
  ride = new m.GpsSyncManager('dev', 1);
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

async function stop(): Promise<void> {
  let done = false;
  void ride.stopTracking().then(() => (done = true));
  for (let i = 0; i < 20 && !done; i += 1) {
    await settle();
    if (!done) jest.advanceTimersByTime(100);
  }
  expect(done).toBe(true);
}

/** `work` that also waits for timers. */
async function finish<T>(what: string, work: Promise<T>): Promise<T> {
  let done = false;
  void work.finally(() => (done = true)).catch(() => undefined);
  for (let i = 0; i < 60 && !done; i += 1) await pass(1);
  if (!done) throw new Error(`${what} does not end`);
  return work;
}

/** WorkManager runs the task, as it does with a network. */
async function runTask(runId: string): Promise<void> {
  let finished = false;
  void world().deliveryTask!({ data: { runId } }).then(() => (finished = true));
  for (let i = 0; i < 60 && !finished; i += 1) await pass(1);
  expect(finished).toBe(true);
}

function offline(): void {
  world().online = false;
  world().patchFailures = Infinity;
}
function online(): void {
  world().online = true;
  world().patchFailures = 0;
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
const queue = () => read<{ activity_id: number }>('pending_finalizations');
/** Requests for points that reached the server, also those still waiting for its answer. */
let ingestRequests = 0;

/** A ride of six positions, stopped without coverage, and the app closed after it. */
async function rideStoppedOffline(): Promise<void> {
  offline();
  await positions(6);
  await stop();
  await pass(5);
}

beforeEach(async () => {
  jest.useFakeTimers({ now: new Date('2026-12-21T10:00:00Z'), doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  resetWorld();
  world().serverOwners.set(RIDE, 1);
  mockWork.length = 0;
  mockSession.account = 1;
  mockSession.refused = false;
  ingestRequests = 0;
  n = 0;
  startProcess({ screens: true });
  await ride.startTracking(RIDE);
});
afterEach(() => {
  m.stopGpsBackgroundSync();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('STOP without coverage asks for the sending before anything goes to the network', async () => {
  offline();
  await positions(6);
  const requests: string[] = [];
  world().onFinalizeRequest = () => requests.push(`finalize:${mockWork.length}`);
  world().onPatchRequest = () => requests.push(`route:${mockWork.length}`);
  await stop();
  expect(mockWork[0]).toBe('schedule');
  // Every request came after it.
  expect(requests.every((r) => !r.endsWith(':0'))).toBe(true);
  expect(stored(RIDE)).toEqual(upTo(6));
});

test('the app closed after STOP: Android starts it for the task, which signs in and sends the ride once', async () => {
  await rideStoppedOffline();
  startProcess({ screens: false });
  online();
  await runTask('run-1');
  expect(received(RIDE)).toEqual(upTo(6));
  expect(world().finalizeCalls).toEqual([RIDE]);
  expect(mockWork).toContain('run-1:true');
  expect([stored(RIDE), queue()]).toEqual([[], []]);
});

test('the server cannot be reached: the run says to try again, nothing is lost; the next one sends', async () => {
  await rideStoppedOffline();
  startProcess({ screens: false });
  await runTask('run-1');
  expect(mockWork).toContain('run-1:false');
  expect(world().batches).toEqual([]);
  expect(stored(RIDE)).toEqual(upTo(6));
  expect(queue()).toHaveLength(1);

  online();
  await runTask('run-2');
  expect(mockWork).toContain('run-2:true');
  expect(received(RIDE)).toEqual(upTo(6));
  expect(world().finalizeCalls).toEqual([RIDE]);
});

test('a session the server refuses: nothing is sent, the ride stays in the phone, no more tries', async () => {
  await rideStoppedOffline();
  startProcess({ screens: false });
  online();
  mockSession.refused = true;
  await runTask('run-1');
  expect(mockWork).toContain('run-1:true');
  expect(world().batches).toEqual([]);
  expect(world().finalizeCalls).toEqual([]);
  expect(stored(RIDE)).toEqual(upTo(6));
  expect(queue()).toHaveLength(1);
});

test('nobody is signed in: the task sends nothing', async () => {
  await rideStoppedOffline();
  mockSession.account = null;
  startProcess({ screens: false });
  online();
  await runTask('run-1');
  expect(mockWork).toContain('run-1:true');
  expect(world().batches).toEqual([]);
  expect(stored(RIDE)).toEqual(upTo(6));
});

test('the stored session is another account: its rides are sent, this one waits for its owner', async () => {
  await rideStoppedOffline();
  mockSession.account = 2;
  startProcess({ screens: false });
  online();
  await runTask('run-1');
  expect(mockWork).toContain('run-1:true');
  expect(world().batches).toEqual([]);
  expect(stored(RIDE)).toEqual(upTo(6));
});

test('with the app on the screen the task does not sign in by itself', async () => {
  await rideStoppedOffline();
  startProcess({ screens: false });
  owner.noteScreensDecideAccount();
  // The screens have the account from memory only: the server has not confirmed it.
  owner.setOfflineGpsOwner(1);
  online();
  await runTask('run-1');
  expect(mockWork).toContain('run-1:false');
  expect(world().batches).toEqual([]);
  expect(owner.getActiveGpsOwner()).toBe(1);
});

test('the task and the app send at the same time: every batch goes once, the ride ends once', async () => {
  await rideStoppedOffline();
  online();
  world().onIngestRequest = () => (ingestRequests += 1);
  let release!: () => void;
  world().gate = new Promise<void>((resolve) => (release = resolve));
  // The app's own sending is on its way and gets no answer yet.
  await pass(30);
  expect(ingestRequests).toBeGreaterThan(0);
  const before = ingestRequests;
  const run = world().deliveryTask!({ data: { runId: 'run-1' } });
  await pass(2);
  // The task waits for the request already on its way instead of sending it again.
  expect(ingestRequests).toBe(before);
  world().gate = null;
  release();
  await pass(5);
  await run;
  await pass(30);
  expect(received(RIDE)).toEqual(upTo(6));
  expect(ingestRequests).toBe(world().batches.length);
  expect(world().finalizeCalls).toEqual([RIDE]);
  expect(mockWork).toContain('run-1:true');
});

test('in a new process the rider sends by hand while the task runs: no batch goes twice', async () => {
  await rideStoppedOffline();
  startProcess({ screens: true });
  online();
  world().onIngestRequest = () => (ingestRequests += 1);
  let release!: () => void;
  world().gate = new Promise<void>((resolve) => (release = resolve));
  // "Wyślij niewysłane jazdy": a batch is on its way and gets no answer yet.
  const byHand = m.runManualGpsRecovery();
  await pass(2);
  expect(ingestRequests).toBe(1);
  const run = world().deliveryTask!({ data: { runId: 'run-1' } });
  await pass(2);
  // The task takes the result of that request (gpsSyncUpload's _inFlight) instead of sending it again.
  expect(ingestRequests).toBe(1);
  world().gate = null;
  release();
  await pass(5);
  await Promise.all([byHand, run]);
  expect(received(RIDE)).toEqual(upTo(6));
  expect(ingestRequests).toBe(world().batches.length);
  expect(world().finalizeCalls).toEqual([RIDE]);
  expect(mockWork).toContain('run-1:true');
});

test('when the app has sent everything, the planned sending is cancelled', async () => {
  await rideStoppedOffline();
  expect(mockWork).toContain('schedule');
  online();
  await pass(400);
  expect(world().finalizeCalls).toEqual([RIDE]);
  expect(mockWork[mockWork.length - 1]).toBe('cancel');
});

describe('Android', () => {
  beforeEach(() => {
    /* eslint-disable-next-line @typescript-eslint/no-require-imports */
    const { Platform } = require('react-native') as typeof import('react-native');
    jest.replaceProperty(Platform, 'OS', 'android');
  });

  test('an app started only for the task is not closed under the rider (#493): the run never ends', async () => {
    await rideStoppedOffline();
    startProcess({ screens: false });
    /* eslint-disable-next-line @typescript-eslint/no-require-imports */
    const { Platform } = require('react-native') as typeof import('react-native');
    jest.replaceProperty(Platform, 'OS', 'android');
    online();
    let finished = false;
    void world().deliveryTask!({ data: { runId: 'run-1' } }).then(() => (finished = true));
    for (let i = 0; i < 30 && !mockWork.includes('run-1:true'); i += 1) await pass(1);
    expect(mockWork).toContain('run-1:true');
    await pass(10);
    expect(finished).toBe(false);
  });

  test('the rider opens the app while it sends: the run of that app never ends either, a later one does', async () => {
    await rideStoppedOffline();
    startProcess({ screens: false });
    /* eslint-disable-next-line @typescript-eslint/no-require-imports */
    const { Platform } = require('react-native') as typeof import('react-native');
    jest.replaceProperty(Platform, 'OS', 'android');
    online();
    // The screens start and sign in while a request of the task is on its way.
    let opened = false;
    world().onIngestRequest = () => {
      if (opened) return;
      opened = true;
      expect(mockWork).not.toContain('run-1:true');
      owner.noteScreensDecideAccount();
      m.setActiveGpsOwner(1);
    };
    let finished = false;
    void world().deliveryTask!({ data: { runId: 'run-1' } }).then(() => (finished = true));
    const reported = () => mockWork.some((entry) => entry.startsWith('run-1:'));
    for (let i = 0; i < 90 && !reported(); i += 1) await pass(1);
    // WorkManager hears the result as usual: only the event of the task stays open.
    expect(opened).toBe(true);
    expect(reported()).toBe(true);
    await pass(10);
    expect(finished).toBe(false);
    await runTask('run-2');
  });

  test.each([
    ['the sending', false],
    ['a position', true],
  ])('started for %s, opened while it sends, in the middle of the next ride: GPS goes on', async (_what, isPositionFirst) => {
    const NEXT = 902;
    world().serverOwners.set(NEXT, 1);
    await rideStoppedOffline();
    await finish('START', ride.startTracking(NEXT));
    await positions(3);
    // Android ends the process and starts the app without a screen.
    const killedAt = Date.now();
    startProcess({ screens: false });
    // `clearAllTimers` has set the clock back.
    jest.setSystemTime(killedAt + 10 * S);
    /* eslint-disable-next-line @typescript-eslint/no-require-imports */
    const { Platform } = require('react-native') as typeof import('react-native');
    jest.replaceProperty(Platform, 'OS', 'android');
    // As expo-task-manager does: when no event of such an app is open, its receiver goes for good.
    let events = 0;
    let isClosed = false;
    const track = (handler: (event: never) => unknown) => async (event: unknown) => {
      if (isClosed) return;
      events += 1;
      await handler(event as never);
      events -= 1;
      if (events === 0) isClosed = true;
    };
    world().taskHandler = track(world().taskHandler!) as never;
    world().deliveryTask = track(world().deliveryTask!) as never;
    // That event never ends (#493), so nobody can wait for it.
    if (isPositionFirst) void positions(1);
    await pass(1);
    online();
    let opened = false;
    world().onIngestRequest = () => {
      if (opened) return;
      opened = true;
      owner.noteScreensDecideAccount();
      m.setActiveGpsOwner(1);
    };
    void world().deliveryTask!({ data: { runId: 'run-1' } });
    const reported = () => mockWork.some((entry) => entry.startsWith('run-1:'));
    for (let i = 0; i < 90 && !reported(); i += 1) await pass(1);
    expect([opened, reported()]).toEqual([true, true]);
    expect(await finish('the opening', m.resumeTrackingAfterRelaunch(1))).toBe(true);
    await finish('positions after the opening', positions(4));
    await pass(60);
    expect([isClosed, world().taskRegistered, m.recordingRide()?.id]).toEqual([false, true, NEXT]);
    // Each once; a new process numbers its points from a block of its own.
    const points = [...received(NEXT), ...stored(NEXT)];
    expect([points.length, new Set(points).size]).toEqual(isPositionFirst ? [8, 8] : [7, 7]);
    expect(received(RIDE)).toEqual(upTo(6));
    expect(world().finalizeCalls).toEqual([RIDE]);
  });

  test('with the app on the screen the run ends', async () => {
    await rideStoppedOffline();
    online();
    await runTask('run-1');
    expect(mockWork).toContain('run-1:true');
  });
});
