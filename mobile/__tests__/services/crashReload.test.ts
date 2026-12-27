/* eslint-env jest */
/* eslint-disable @typescript-eslint/no-require-imports -- a new run of JS loads the modules anew */
/**
 * A fatal error of JS in a ride (#973). The GPS code and its store are real; the phone and the server
 * are those of support/gpsWorld. A reload is a new load of the modules over the same store.
 */
import { resetWorld, world } from './support/gpsWorld';

jest.mock('@react-native-community/netinfo', () => require('./support/gpsWorld').factories.netInfo());
jest.mock('expo-location', () => require('./support/gpsWorld').factories.location());
jest.mock('expo-task-manager', () => require('./support/gpsWorld').factories.taskManager());
const mockCapture = jest.fn();
jest.mock('../../src/services/FirebaseService', () => ({
  firebaseCapture: (...args: unknown[]) => mockCapture(...args),
  setAnalyticsEvent: jest.fn(),
}));
jest.mock('../../src/services/gpsLocalExport', () => ({ saveLocalRideSnapshot: async () => null }));
jest.mock('../../src/services/gpsWsIngest', () => ({ WS_INGEST_ENABLED: false, postTelemetryBatchViaWs: async () => null }));
jest.mock('../../src/services/gpsTelemetryUrl', () => ({ TELEMETRY_URL: 'http://telemetry.test' }));
jest.mock('../../src/services/gpsEncryptedStorage', () => require('./support/gpsWorld').factories.encryptedStorage());
jest.mock('../../src/services/gpsFinalization', () => require('./support/gpsWorld').factories.finalization());
jest.mock('../../src/services/apiClient', () => require('./support/gpsWorld').factories.apiClient());
jest.mock('axios', () => require('./support/gpsWorld').factories.axios());

let mockOta = false;
jest.mock('expo-updates', () => ({
  get isEnabled() {
    return mockOta;
  },
}));
const mockReload = jest.fn<Promise<void>, [string]>();
/** The clock of the phone's boot; null: a build without it. */
let mockBoot: number | null = 0;
const mockSaved = jest.fn();
jest.mock('expo', () => ({
  ...jest.requireActual('expo'),
  reloadAppAsync: (reason: string) => mockReload(reason),
  requireOptionalNativeModule: (name: string) =>
    name === 'RideNotification' && mockBoot !== null
      ? { elapsedRealtimeMs: () => mockBoot, update: () => undefined, clear: () => undefined, rideSaved: mockSaved }
      : null,
}));

jest.setTimeout(30_000);

const RIDE = 901;
const MIN = 60_000;
const KEY = 'gps_crash_reload';
type Mgr = typeof import('../../src/services/GpsSyncManager');
type Handler = (error: unknown, isFatal?: boolean) => void;
let m: Mgr;
let ride: InstanceType<Mgr['GpsSyncManager']>;
let handler: Handler;
const before = jest.fn<void, [unknown, boolean?]>();

const pass = (ms: number) => {
  jest.setSystemTime(Date.now() + ms);
  if (mockBoot !== null) mockBoot += ms;
};

/** A new run of JS; the store and the clock of the phone stay. */
function startJs({ ready = true, screen = true } = {}): void {
  m?.stopGpsBackgroundSync();
  jest.resetModules();
  // The timers go with the old JS. Jest sets its clock back together with them.
  const now = Date.now();
  jest.useFakeTimers({ now, doNotFake: ['performance', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'hrtime'] });
  world().taskHandler = null;
  (require('react-native') as typeof import('react-native')).Platform.OS = 'android';
  handler = before;
  Object.assign(globalThis, {
    ErrorUtils: { getGlobalHandler: () => handler, setGlobalHandler: (next: Handler) => void (handler = next) },
  });
  m = require('../../src/services/GpsSyncManager') as Mgr;
  (require('../../src/services/crashReload') as typeof import('../../src/services/crashReload')).installCrashReload();
  const marks = require('../../src/bootstrap/startMarks') as typeof import('../../src/bootstrap/startMarks');
  if (ready) marks.noteCodeReady();
  if (screen) marks.noteFirstScreen();
  m.setActiveGpsOwner(1);
  ride = new m.GpsSyncManager('dev', 1);
}

let step = 0;
async function deliver(): Promise<void> {
  pass(5_000);
  step += 1;
  const coords = { latitude: 52 + step * 0.0002, longitude: 21, altitude: 100, speed: 4, accuracy: 5 };
  const event = { data: { locations: [{ coords, timestamp: Date.now() }] }, executionInfo: { eventId: `e${step}` } };
  world().taskHandler!(event).catch(() => undefined);
  for (let i = 0; i < 40; i += 1) await new Promise((r) => setImmediate(r));
}
const crash = (what = 'broken') => {
  const error = new TypeError(what);
  handler(error, true);
  return error;
};
const note = () => JSON.parse(world().mem.get(KEY) ?? 'null') as Record<string, unknown> | null;
/** All of the ride in the store, without the note about reloads. */
const rideInStore = () => [...world().mem].filter(([key]) => key !== KEY);

beforeAll(() => startJs(), 120_000); // the first load of the app code is slow
beforeEach(async () => {
  resetWorld();
  world().serverOwners.set(RIDE, 1);
  mockOta = false;
  mockBoot = 5_000_000;
  mockReload.mockReset().mockResolvedValue(undefined);
  [before, mockCapture, mockSaved].forEach((mock) => mock.mockReset());
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  jest.spyOn(console, 'info').mockImplementation(() => undefined);
  jest.useFakeTimers({ now: new Date('2026-12-27T12:00:00Z') });
  step = 0;
  startJs();
  await ride.startTracking(RIDE);
  await deliver();
  await deliver();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('a fatal error reloads JS once, leaves the ride as it was, and its next point proves it', async () => {
  const stored = rideInStore();
  crash();
  crash('again, before the reload');
  expect(mockReload).toHaveBeenCalledTimes(1);
  expect(before).not.toHaveBeenCalled();
  expect(mockCapture).toHaveBeenCalledTimes(2);
  expect(rideInStore()).toEqual(stored);
  expect(note()).toMatchObject({ ride: RIDE, owner: 1, tries: 1, goesOn: false });

  // A point of the old JS, which is still there, proves nothing.
  await deliver();
  expect(note()).toMatchObject({ goesOn: false });

  startJs();
  expect(note()).toMatchObject({ goesOn: false });
  await deliver();
  expect(note()).toMatchObject({ ride: RIDE, tries: 1, goesOn: true });
  const { activityId } = JSON.parse(world().mem.get('tracking_state')!) as { activityId: number };
  expect(activityId).toBe(RIDE);
});

test('a run that fails before its first position: what it still stores is no proof', async () => {
  startJs();
  crash();
  await deliver();
  expect(note()).toMatchObject({ tries: 1, goesOn: false });
});

test('an error that is not fatal is for the handler of before', () => {
  const error = new Error('x');
  handler(error, false);
  expect(before.mock.calls).toEqual([[error, false]]);
  expect(mockReload).not.toHaveBeenCalled();
});

test('once in 10 minutes and three times in a ride, by a clock nobody can set', async () => {
  const again = async (ms: number) => {
    startJs();
    pass(ms);
    // The phone clock says a day later: it does not count.
    jest.setSystemTime(Date.now() + 24 * 60 * MIN);
    before.mockClear();
    mockReload.mockClear();
    crash();
    return [mockReload.mock.calls.length, before.mock.calls.length];
  };
  crash();
  expect(await again(10 * MIN - 1)).toEqual([0, 1]);
  expect(await again(1)).toEqual([1, 0]);
  expect(await again(10 * MIN)).toEqual([1, 0]);
  expect(note()).toMatchObject({ tries: 3 });
  expect(await again(60 * MIN)).toEqual([0, 1]);
});

test('after a restart of the phone the 10 minutes begin anew, the count of the ride does not', () => {
  crash();
  startJs();
  mockBoot = 60_000;
  crash();
  expect(mockReload).toHaveBeenCalledTimes(2);
  expect(note()).toMatchObject({ tries: 2 });
});

test.each<[string, () => unknown]>([
  ['a pause', () => ride.pauseTracking()],
  ['an ended ride', () => ride.stopTracking()],
  ['a build without the clock of the boot', () => void (mockBoot = null)],
  ['a store that does not keep the count', () => void (world().onWrite = (key) => {
    if (key === KEY) throw new Error('full');
  })],
])('%s: no reload, the handler of before gets the error', async (_name, given) => {
  await given();
  const error = crash();
  expect(mockReload).not.toHaveBeenCalled();
  expect(before.mock.calls).toEqual([[error, true]]);
});

test('a start belongs to expo-updates, with and without a screen', () => {
  mockOta = true;
  const tries = (options: Parameters<typeof startJs>[0], ms: number) => {
    world().mem.delete(KEY);
    startJs(options);
    pass(ms);
    mockReload.mockClear();
    crash();
    return mockReload.mock.calls.length;
  };
  expect(tries({}, 10_000)).toBe(0);
  expect(tries({}, 10_001)).toBe(1);
  expect(tries({ screen: false }, 10_000)).toBe(0);
  expect(tries({ screen: false }, 10_001)).toBe(1);
  expect(tries({ ready: false, screen: false }, 60_000)).toBe(0);
  mockOta = false;
  expect(tries({}, 0)).toBe(1);
  expect(tries({ ready: false, screen: false }, 60_000)).toBe(0);
});

test('a refused reload: the handler of before gets the error, once', async () => {
  mockReload.mockRejectedValue(new Error('no screen'));
  const error = crash();
  await deliver();
  jest.advanceTimersByTime(10_000);
  expect(before.mock.calls).toEqual([[error, true]]);
});

test.each<[string, () => unknown]>([
  ['a timer', () => jest.advanceTimersByTime(5_000)],
  // `deliver` moves only the clock: the timers stand, as behind a dark screen.
  ['a position', () => deliver()],
])('a reload that silently does not come: %s hands the error over', async (_name, later) => {
  const error = crash();
  await Promise.resolve();
  expect(before).not.toHaveBeenCalled();
  await later();
  expect(before.mock.calls).toEqual([[error, true]]);
});

test('Android is told that the ride is saved at its start and after each delivery, not when the store fails', async () => {
  const calls = mockSaved.mock.calls.length;
  expect(calls).toBe(3);
  await deliver();
  expect(mockSaved).toHaveBeenCalledTimes(calls + 1);
  world().onWrite = () => {
    throw new Error('full');
  };
  await deliver();
  expect(mockSaved).toHaveBeenCalledTimes(calls + 1);
});

test('the log tells which run of JS got which event and what became of it, without a place', async () => {
  startJs();
  const lines = jest.mocked(console.info).mock.calls;
  lines.length = 0;
  Object.assign(globalThis, { __DEV__: false });
  try {
    await deliver();
    await ride.pauseTracking();
    await deliver();
  } finally {
    Object.assign(globalThis, { __DEV__: true });
  }
  const events = lines.map(([line]) => String(line)).filter((line) => line.startsWith('[GPS EVENT]'));
  // The first event of a run that did not start the ride is held (#493).
  expect(events.map((line) => line.replace(/run=\w+/, 'run'))).toEqual([
    '[GPS EVENT] run id=e3 came, will be held',
    '[GPS EVENT] run id=e3 stored',
    '[GPS EVENT] run id=e4 came',
    '[GPS EVENT] run id=e4 no ride',
  ]);
  expect(new Set(events.map((line) => /run=(\w+)/.exec(line)?.[1])).size).toBe(1);
});
