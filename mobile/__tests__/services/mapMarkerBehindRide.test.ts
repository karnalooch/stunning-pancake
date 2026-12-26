/* eslint-env jest */
/* eslint-disable @typescript-eslint/no-require-imports -- a new process loads the modules anew */
/**
 * The marker of the map (#719) behind a dark screen: there the timers stand, so a position takes
 * it away, and the recording of the ride knows nothing of it. The GPS code and the marker are
 * real; the phone and the server are those of support/gpsWorld.
 */
import { resetWorld, world } from './support/gpsWorld';

jest.mock('../../src/services/gpsBackgroundProofLogging', () => ({
  isGpsBackgroundProofEnabled: () => false,
  logGpsBackgroundProof: () => undefined,
}));
jest.mock('@react-native-community/netinfo', () => require('./support/gpsWorld').factories.netInfo());
jest.mock('expo-location', () => require('./support/gpsWorld').factories.location());
jest.mock('expo-task-manager', () => require('./support/gpsWorld').factories.taskManager());
const mockCapture = jest.fn();
jest.mock('../../src/services/FirebaseService', () => ({
  firebaseCapture: (...args: unknown[]) => mockCapture(...args),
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

/** The memory of the app: it outlives the process, like the GPS store of gpsWorld. */
const mockApp = new Map<string, string>();
jest.mock('../../src/bootstrap/storage', () => ({
  ...jest.requireActual('../../src/bootstrap/storage'),
  getAppStorage: () => ({
    getString: (key: string) => mockApp.get(key),
    set: (key: string, value: string) => void mockApp.set(key, value),
    delete: (key: string) => void mockApp.delete(key),
  }),
}));
/** Time that passes while no timer runs. */
const mockSlept = { ms: 0 };
jest.mock('../../src/services/monotonicClock', () => ({
  monotonicNowMs: () => performance.now() + mockSlept.ms,
  readMonotonic: () => ({ ms: performance.now() + mockSlept.ms, sinceBoot: false }),
}));

jest.setTimeout(30_000);

const RIDE = 901;
type Mgr = typeof import('../../src/services/GpsSyncManager');
type Guard = typeof import('../../src/map/mapCrashGuard');
let m: Mgr;
let guard: Guard;

const flush = async () => {
  for (let i = 0; i < 40; i += 1) await new Promise((r) => setImmediate(r));
};

function startProcess(): void {
  jest.resetModules();
  world().taskHandler = null;
  const { AppState, Platform } = require('react-native') as typeof import('react-native');
  Platform.OS = 'android';
  (AppState as { currentState: string }).currentState = 'background';
  m = require('../../src/services/GpsSyncManager') as Mgr;
  guard = require('../../src/map/mapCrashGuard') as Guard;
  m.setActiveGpsOwner(1);
}

let n = 0;
/** A position 10 s and about 33 m after the one before; how the task ended, or that it did not. */
async function position(): Promise<unknown> {
  n += 1;
  const location = {
    coords: { latitude: 52 + n * 0.0003, longitude: 21, altitude: 100, speed: 3, accuracy: 5 },
    timestamp: Date.now() + n * 10_000,
  };
  let ended: unknown = 'held';
  void world().taskHandler!({ data: { locations: [location] } }).then(
    (value) => (ended = { value }),
    (error: Error) => (ended = { error: error.message }),
  );
  await flush();
  return ended;
}
const DONE = { value: undefined };

/** The points that wait in the phone; the first one of a ride is sent at once. */
const waiting = () => JSON.parse(world().mem.get('gps_buffer') ?? '[]') as { activity_id: number; seq: number }[];
const marker = () => (JSON.parse(mockApp.get('map_crash_guard_v1')!) as { running: boolean }).running;

/** `usual`: the ride was started here. `held`: Android brought the app back (#493). */
type Way = 'usual' | 'held';
async function rideWithMapLetGo(way: Way): Promise<void> {
  startProcess();
  await new m.GpsSyncManager('dev', 1).startTracking(RIDE);
  expect(await position()).toEqual(DONE);
  expect([world().batches.flatMap((b) => b.seqs), waiting()]).toEqual([[1], []]);
  if (way === 'held') {
    m.stopGpsBackgroundSync();
    startProcess();
  }
  expect(guard.armMap('901')).toBe(true);
  guard.releaseMap();
}
const WAYS: [Way, unknown][] = [
  ['usual', DONE],
  ['held', 'held'],
];

// The first load of the app code is slow; a test that timed out would run into the next.
beforeAll(() => startProcess(), 120_000);
beforeEach(() => {
  resetWorld();
  world().serverOwners.set(RIDE, 1);
  mockApp.clear();
  mockCapture.mockClear();
  mockSlept.ms = 0;
  n = 0;
  // The timers stand, and so does the phone clock, for equal points in two rides.
  jest.useFakeTimers({
    now: new Date('2026-12-26T12:00:00Z'),
    doNotFake: ['performance', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'hrtime'],
  });
});
afterEach(() => {
  m.stopGpsBackgroundSync();
  jest.useRealTimers();
});

describe.each(WAYS)('%s task', (way, end) => {
  test('a position after 6 s takes the marker away: a death later is no crash of the map', async () => {
    await rideWithMapLetGo(way);
    mockSlept.ms = 6_000;
    expect(await position()).toEqual(end);
    expect(marker()).toBe(false);
    expect(waiting()).toHaveLength(1);
    startProcess();
    expect(guard.mapState('901')).toBe('ready');
  });

  test('a position after 3 s leaves it, the next one after 6 s does not', async () => {
    await rideWithMapLetGo(way);
    mockSlept.ms = 3_000;
    expect(await position()).toEqual(end);
    expect(marker()).toBe(true);
    mockSlept.ms = 6_000;
    expect(await position()).toEqual(DONE);
    expect(marker()).toBe(false);
    expect(waiting()).toHaveLength(2);
  });

  test('a recording that fails takes it away too, and its error stays the result', async () => {
    await rideWithMapLetGo(way);
    mockSlept.ms = 6_000;
    world().onRead = () => {
      throw new Error('storage');
    };
    expect(await position()).toEqual(way === 'usual' ? { error: 'storage' } : 'held');
    world().onRead = null;
    expect(marker()).toBe(false);
    if (way === 'held') expect(mockCapture).toHaveBeenCalledWith(new Error('storage'), 'BACKGROUND_LOCATION_TASK_ERROR');
  });

  test('it is asked only when the position is stored', async () => {
    await rideWithMapLetGo(way);
    const stored: number[] = [];
    jest.spyOn(guard, 'releaseIfDue').mockImplementation(() => void stored.push(waiting().length));
    await position();
    await position();
    expect(stored).toEqual([1, 2]);
  });

  test.each([
    ['throws', () => { throw new Error('map'); }],
    ['never ends', () => new Promise<void>(() => undefined)],
  ])('a marker that %s changes neither the points nor the result', async (_how, broken) => {
    const ride = async (breaks: boolean) => {
      resetWorld();
      world().serverOwners.set(RIDE, 1);
      n = 0;
      await rideWithMapLetGo(way);
      const asked = jest.spyOn(guard, 'releaseIfDue');
      if (breaks) asked.mockImplementation(broken);
      const ends = [await position(), await position(), await position()];
      expect(asked).toHaveBeenCalledTimes(3);
      m.stopGpsBackgroundSync();
      return { ends, points: waiting(), sent: world().batches.map((b) => b.seqs), stats: world().mem.get('current_stats') };
    };
    const usual = await ride(false);
    expect(usual.ends).toEqual([end, DONE, DONE]);
    expect(usual.points).toHaveLength(3);
    expect(usual.stats).toBeDefined();
    mockApp.clear();
    expect(await ride(true)).toEqual(usual);
    expect(mockCapture).not.toHaveBeenCalled();
  });
});
