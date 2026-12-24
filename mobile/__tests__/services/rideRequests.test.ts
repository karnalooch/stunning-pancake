/* eslint-env jest */
/* eslint-disable @typescript-eslint/no-require-imports -- a new process loads the modules again */
/**
 * A restart into a fix waits for every request of a ride (#884): its points, its number, its route
 * and its end, whichever way they are sent. A request counts until what came of it is in the
 * phone; waiting does not count. The sending and the updates are real, the server and the phone
 * are those of support/gpsWorld.
 */
import { resetWorld, world, type Answer } from './support/gpsWorld';

jest.mock('../../src/services/gpsBackgroundProofLogging', () => ({
  isGpsBackgroundProofEnabled: () => false,
  logGpsBackgroundProof: () => undefined,
}));
jest.mock('@react-native-community/netinfo', () => require('./support/gpsWorld').factories.netInfo());
jest.mock('expo-location', () => require('./support/gpsWorld').factories.location());
jest.mock('expo-task-manager', () => require('./support/gpsWorld').factories.taskManager());
jest.mock('../../src/services/FirebaseService', () => ({ firebaseCapture: jest.fn(), setAnalyticsEvent: jest.fn() }));
jest.mock('../../src/services/gpsLocalExport', () => ({ saveLocalRideSnapshot: async () => null }));
jest.mock('../../src/services/gpsWsIngest', () => ({ WS_INGEST_ENABLED: false, postTelemetryBatchViaWs: async () => null }));
jest.mock('../../src/services/gpsTelemetryUrl', () => ({ TELEMETRY_URL: 'http://telemetry.test' }));
jest.mock('../../src/services/gpsEncryptedStorage', () => require('./support/gpsWorld').factories.encryptedStorage());
jest.mock('../../src/services/apiClient', () => require('./support/gpsWorld').factories.apiClient());
jest.mock('axios', () => require('./support/gpsWorld').factories.axios());
jest.mock('../../src/services/rideDeliveryWork', () => ({
  RIDE_DELIVERY_TASK: '4velo-ride-delivery',
  scheduleRideDelivery: () => undefined,
  cancelRideDelivery: () => undefined,
  reportRideDeliveryRun: () => undefined,
}));
jest.mock('../../src/services/authSession', () => {
  const owner = () => require('../../src/services/gpsOwner');
  return {
    restoreSessionFromStorage: async () => {
      owner().lockGpsOwner();
      return owner().getGpsSessionEpoch();
    },
    loadSessionProfile: async () => ({ id: 1 }),
    suspendSession: () => owner().lockGpsOwner(),
  };
});
jest.mock('../../src/services/authTokenStorage', () => ({ authTokenStorage: { getAccessToken: async () => 'access' } }));
const mockReload = jest.fn();
jest.mock('expo-updates', () => ({
  isEnabled: true,
  isEmbeddedLaunch: true,
  channel: 'proby',
  checkForUpdateAsync: async () => ({ isAvailable: false }),
  fetchUpdateAsync: async () => ({ isNew: true, manifest: { extra: { expoClient: { extra: { build: { patch: 2, channel: 'proby' } } } } } }),
  reloadAsync: () => mockReload(),
}));

jest.setTimeout(60_000);

const S = 1_000;
const POINTS = 6;
let m: typeof import('../../src/services/GpsSyncManager');
let requests: typeof import('../../src/services/rideRequests');
let actions: typeof import('../../src/services/rideActions');
let updates: typeof import('../../src/updates/appUpdate');
let ride: InstanceType<typeof m.GpsSyncManager>;
let n = 0;

const settle = async () => {
  for (let i = 0; i < 30; i += 1) await new Promise((r) => setImmediate(r));
};
async function pass(seconds: number): Promise<void> {
  for (let i = 0; i < seconds; i += 1) {
    await settle();
    jest.advanceTimersByTime(S);
  }
  await settle();
}
const busy = () => requests.isRideRequestInFlight();

/** A new process: its memory and whatever waited in it are gone, the store is not. */
function startProcess({ screens = true } = {}): void {
  m?.stopGpsBackgroundSync();
  jest.clearAllTimers();
  jest.resetModules();
  world().taskHandler = null;
  world().deliveryTask = null;
  const { AppState } = require('react-native') as typeof import('react-native');
  (AppState as unknown as { currentState: string }).currentState = screens ? 'active' : 'background';
  const owner = require('../../src/services/gpsOwner') as typeof import('../../src/services/gpsOwner');
  m = require('../../src/services/GpsSyncManager');
  requests = require('../../src/services/rideRequests');
  actions = require('../../src/services/rideActions');
  updates = require('../../src/updates/appUpdate');
  require('../../src/services/rideDeliveryTask');
  if (screens) {
    owner.noteScreensDecideAccount();
    m.setActiveGpsOwner(1);
  }
  ride = new m.GpsSyncManager('dev', 1);
}
const online = (now: boolean) => Object.assign(world(), { online: now, patchFailures: now ? 0 : Infinity });

/** A ride started without coverage: also its number is still to be asked for. */
async function startOffline(positions = POINTS): Promise<void> {
  online(false);
  const ids = require('../../src/services/rideIds') as typeof import('../../src/services/rideIds');
  const id = ids.registerLocalRide(await store(), {
    owner: 1, type: 'BIKE', start_time: new Date().toISOString(),
  })!;
  await ride.startTracking(id);
  for (let i = 0; i < positions; i += 1) {
    n += 1;
    jest.setSystemTime(Date.now() + 10 * S);
    const coords = { latitude: 52 + n * 0.0003, longitude: 21, altitude: 100, speed: 3, accuracy: 5 };
    await world().taskHandler!({ data: { locations: [{ coords, timestamp: Date.now() }] } });
  }
}
const store = async () =>
  (await (require('../../src/services/gpsEncryptedStorage') as typeof import('../../src/services/gpsEncryptedStorage')).initializeGpsStorage())!;
const read = (key: string) => JSON.parse(world().mem.get(key) ?? 'null');
const stop = () => void actions.asRideAction(() => ride.stopTracking()).catch(() => undefined);

/** START, the ride and STOP without coverage; then the app opens, or Android starts it, with a network. */
async function stoppedBefore({ screens = true } = {}): Promise<void> {
  stop();
  await pass(3);
  startProcess({ screens });
  online(true);
}
/** Every way a ride is sent. */
const ROADS: Record<string, () => Promise<void>> = {
  'after STOP': async () => {
    online(true);
    stop();
  },
  'at launch': async () => {
    await stoppedBefore();
    void m.recoverGpsDataOnLaunch().catch(() => undefined);
  },
  '"Send now"': async () => {
    await stoppedBefore();
    void m.runManualGpsRecovery({ resetRefused: true }).catch(() => undefined);
  },
  'WorkManager': async () => {
    await stoppedBefore({ screens: false });
    void world().deliveryTask!({ data: { runId: 'r' } });
  },
};

/** What the server has stored and not answered yet. */
let arrived: Answer[] = [];
function hold(what: Answer): () => void {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  world().onAnswer = (answer) => {
    arrived.push(answer);
    return answer === what ? gate : undefined;
  };
  return () => {
    world().onAnswer = null;
    release();
  };
}

/** One ride, one end with one time, every point once, nothing left in the phone. */
function expectDeliveredOnce(): void {
  const { batches, finalized, finalizeEnds, idPerStartTime } = world();
  expect(idPerStartTime!.size).toBe(1);
  const [id] = [...idPerStartTime!.values()];
  expect([...finalized.keys()]).toEqual([id]);
  expect(new Set(finalizeEnds).size).toBe(1);
  expect(finalized.get(id!)!.endTime).toBe(finalizeEnds[0]);
  expect(batches.every((b) => b.activityId === id)).toBe(true);
  expect(batches.flatMap((b) => b.seqs).sort((a, b) => a - b)).toEqual(Array.from({ length: POINTS }, (_, i) => i + 1));
  for (const key of ['gps_buffer', 'gps_outbox', 'pending_finalizations']) expect([key, read(key) ?? []]).toEqual([key, []]);
}

/** Where the result of a request is stored. */
const RESULT: Partial<Record<Answer, string[]>> = {
  number: ['ride_server_ids'],
  points: ['gps_outbox'],
  end: ['pending_finalizations', 'ride_server_ids'],
};

beforeEach(async () => {
  jest.useFakeTimers({ now: new Date('2026-12-24T10:00:00Z'), doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  mockReload.mockReset().mockResolvedValue(undefined);
  resetWorld();
  world().idPerStartTime = new Map();
  arrived = [];
  n = 0;
  startProcess();
});
afterEach(async () => {
  // Whatever happened in the test, nothing is counted for ever.
  await pass(1);
  expect(busy()).toBe(false);
  m.stopGpsBackgroundSync();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const cases = Object.keys(ROADS).flatMap((road) =>
  (['number', 'points', 'end', ...(road === 'after STOP' ? ['route'] : [])] as Answer[]).map((what) => [road, what] as const),
);

describe('a request on its way', () => {
  test.each(cases)('%s, %s: counts until its result is stored', async (road, what) => {
    await startOffline();
    const release = hold(what);
    await ROADS[road]!();
    await pass(5);
    expect(arrived).toContain(what);
    expect(actions.isRideActionRunning()).toBe(false);
    expect(busy()).toBe(true);

    const writes: [string, boolean][] = [];
    world().onWrite = (key) => void (RESULT[what]?.includes(key) && writes.push([key, busy()]));
    release();
    await settle();
    world().onWrite = null;
    if (RESULT[what]) expect(writes.length).toBeGreaterThan(0);
    expect(writes.filter(([, counted]) => !counted)).toEqual([]);
    await pass(30);
    expect(busy()).toBe(false);
    expectDeliveredOnce();
  });

  test.each(cases.filter(([, what]) => RESULT[what]))('%s, %s: the phone cannot store the result, it does not count for ever', async (road, what) => {
    await startOffline();
    const release = hold(what);
    await ROADS[road]!();
    await pass(5);
    world().crashKey = RESULT[what]![0]!;
    release();
    await settle();
    expect(world().crashKey).toBeNull();
    m.stopGpsBackgroundSync();
    await pass(30);
    expect(busy()).toBe(false);
    startProcess();
    void m.recoverGpsDataOnLaunch();
    await pass(30);
    expectDeliveredOnce();
  });

  test('a ride without a point: both questions about its end count', async () => {
    await startOffline(0);
    const { NetworkAppError } = require('../../src/services/appError') as typeof import('../../src/services/appError');
    const asked: boolean[] = [];
    world().onFinalizeRequest = () => {
      asked.push(busy());
      throw new NetworkAppError('refused', { status: asked.length === 1 ? 409 : 503 });
    };
    await ROADS['after STOP']!();
    await settle();
    expect(asked).toEqual([true, true]);
    // The second one failed: now it only waits.
    expect(busy()).toBe(false);
    m.stopGpsBackgroundSync();
    await pass(30);
  });

  test('several senders wait for one number: it counts once', async () => {
    await startOffline();
    await stoppedBefore();
    const release = hold('number');
    const all = [m.recoverGpsDataOnLaunch(), m.runManualGpsRecovery(), m.deliverWaitingRides()];
    await pass(2);
    expect([arrived, busy()]).toEqual([['number'], true]);
    release();
    await pass(30);
    await Promise.all(all);
    expect(busy()).toBe(false);
    expectDeliveredOnce();
  });

  /** A ride of an older version: START got no answer, but something was recorded. */
  async function recordedWithoutNumber(): Promise<void> {
    await startOffline();
    const start_time = new Date(Date.now() - 100 * S).toISOString();
    world().mem.set('pending_sessions', JSON.stringify([
      { type: 'BIKE', start_time, owner_user_id: 1, created_at: Date.now(), attempts: 0 },
    ]));
    world().mem.delete('ride_server_ids');
    world().mem.set('tracking_state', JSON.stringify({ ...read('tracking_state'), activityId: null }));
    world().mem.set('gps_buffer', JSON.stringify(read('gps_buffer').map((p: object) => ({ ...p, activity_id: null }))));
    startProcess();
    online(true);
  }
  const endIt = async () => {
    ride = new m.GpsSyncManager('dev', 1);
    stop();
    await pass(30);
  };

  test('the number of a START that got no answer counts until it is stored', async () => {
    await recordedWithoutNumber();
    const release = hold('number');
    void m.recoverGpsDataOnLaunch();
    await pass(2);
    expect([arrived, busy()]).toEqual([['number'], true]);
    const writes: boolean[] = [];
    world().onWrite = (key) => void (['gps_buffer', 'pending_sessions', 'tracking_state'].includes(key) && writes.push(busy()));
    world().onIngestRequest = () => { world().onWrite = null; };
    release();
    await settle();
    expect(writes.length).toBeGreaterThan(2);
    expect(writes.slice(0, 3)).toEqual([true, true, true]);
    await pass(5);
    await endIt();
    expectDeliveredOnce();
  });

  test('the answer with that number is lost with the process: still one ride', async () => {
    await recordedWithoutNumber();
    hold('number');
    void m.recoverGpsDataOnLaunch();
    await pass(2);
    expect(arrived).toEqual(['number']);
    startProcess();
    world().onAnswer = null;
    void m.recoverGpsDataOnLaunch();
    await pass(5);
    expect(world().sessionCreates).toBe(2);
    await endIt();
    expectDeliveredOnce();
  });
});

describe('waiting does not count', () => {
  test.each<[string, () => void]>([
    ['route', () => { world().patchFailures = Infinity; }],
    ['points', () => { world().ingestFailures = Infinity; }],
    ['end', () => { world().finalizeFailures = Infinity; }],
    ['number', () => { world().sessionCreateFails = true; }],
  ])('%s failed: before the repetition nothing is on its way', async (_what, fail) => {
    await startOffline();
    online(true);
    fail();
    stop();
    for (let second = 0; second < 40; second += 1) {
      await settle();
      expect([second, busy()]).toEqual([second, false]);
      jest.advanceTimersByTime(S);
    }
    Object.assign(world(), { patchFailures: 0, ingestFailures: 0, finalizeFailures: 0, sessionCreateFails: false });
    await pass(400);
    expectDeliveredOnce();
  });

  test('a batch that waits for its turn behind such a repetition', async () => {
    const { uploadPointsWithRetry } = require('../../src/services/gpsSyncUpload') as typeof import('../../src/services/gpsSyncUpload');
    const point = (seq: number) => ({ activity_id: 901, user_id: 1, seq, timestamp: seq, lat: 52, lon: 21 }) as never;
    world().ingestFailures = 1;
    const both = [uploadPointsWithRetry([point(1)], 'one'), uploadPointsWithRetry([point(2)], 'two')];
    await settle();
    expect([world().batches.length, busy()]).toEqual([0, false]);
    await pass(5);
    expect((await Promise.all(both)).map((r) => r.acked)).toEqual([true, true]);
  });
});

describe('the process ends after the server stored a request and before its answer', () => {
  test.each<Answer>(['number', 'route', 'points', 'end'])('%s: one ride, one end, every point once', async (what) => {
    await startOffline();
    hold(what);
    await ROADS['after STOP']!();
    await pass(5);
    expect(arrived).toContain(what);
    const pressed = read('pending_finalizations')[0].end_time;
    startProcess();
    world().onAnswer = null;
    void m.recoverGpsDataOnLaunch();
    await pass(30);
    expectDeliveredOnce();
    expect(world().finalizeEnds[0]).toBe(pressed);
    if (what === 'number') expect(world().sessionCreates).toBe(2);
    if (what === 'end') expect(world().finalizeCalls).toHaveLength(2);
  });
});

describe('"Install now"', () => {
  const install = () => {
    updates.useAppUpdate.setState({ fix: 2, step: 'idle' });
    void updates.installFix();
  };

  test.each<Answer>(['number', 'route', 'points', 'end'])('%s on its way after STOP: the restart comes when the result is stored', async (what) => {
    await startOffline();
    const release = hold(what);
    await ROADS['after STOP']!();
    await pass(3);
    install();
    await pass(10);
    expect(mockReload).not.toHaveBeenCalled();
    let atRestart: unknown;
    mockReload.mockImplementation(() => {
      atRestart = [busy(), what === 'end' ? read('pending_finalizations') ?? [] : [], what === 'number' ? Object.values(read('ride_server_ids') as object).map((r) => r.serverId) : [502]];
      return new Promise(() => undefined);
    });
    release();
    await pass(2);
    expect(mockReload).toHaveBeenCalledTimes(1);
    expect(atRestart).toEqual([false, [], [502]]);
  });

  test('without a network a ride that waits holds nothing back', async () => {
    await startOffline();
    online(true);
    world().ingestFailures = Infinity;
    stop();
    await pass(3);
    install();
    await settle();
    expect(mockReload).toHaveBeenCalledTimes(1);
  });

  test('a restart that fails stops neither the sending nor START', async () => {
    mockReload.mockRejectedValue(new Error('x'));
    await startOffline();
    const release = hold('points');
    await ROADS['after STOP']!();
    await pass(3);
    install();
    await pass(25);
    expect(mockReload).toHaveBeenCalledTimes(1);
    expect([updates.useAppUpdate.getState().result, actions.isAppRestarting()]).toEqual(['installFailed', false]);
    release();
    await pass(30);
    expectDeliveredOnce();
    await ride.startTracking(903);
    expect(m.getOpenRideState()).toBe('active');
  });
});
