/* eslint-env jest */
/* eslint-disable @typescript-eslint/no-require-imports -- a new process loads the modules anew */
/**
 * Leaving the route told behind a dark screen (#933, A1), and the recording that knows nothing of
 * it. The GPS code and the guidance are real; the phone and the server are those of
 * support/gpsWorld. All places are made up.
 */
import { resetWorld, world } from './support/gpsWorld';
import type { GuideRoute } from '../../src/ride/gpxRoute';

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

const mockSwitch = { route: true, behind: true };
jest.mock('../../src/ride/routeGuideSwitch', () => ({
  get ROUTE_GUIDE_ENABLED() {
    return mockSwitch.route;
  },
  get ROUTE_GUIDE_BEHIND_ENABLED() {
    return mockSwitch.behind;
  },
}));
const mockLoad = jest.fn<Promise<GuideRoute | null>, [number]>();
jest.mock('../../src/services/guideRouteStore', () => ({ loadGuideRouteOfRide: (owner: number) => mockLoad(owner) }));
const mockVibrate = jest.fn<void, [string]>();
jest.mock('../../src/services/HapticService', () => ({ HapticService: { trigger: (p: string) => mockVibrate(p) } }));
const mockSpeak = jest.fn<Promise<void>, [string]>();
jest.mock('../../src/services/VoiceCueService', () => ({ VoiceCueService: { speak: (w: string) => mockSpeak(w) } }));
const mockChannel = jest.fn();
const mockShow = jest.fn();
const mockDismiss = jest.fn();
jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 5 },
  AndroidNotificationVisibility: { PUBLIC: 1 },
  setNotificationChannelAsync: (...a: unknown[]) => mockChannel(...a),
  scheduleNotificationAsync: (...a: unknown[]) => mockShow(...a),
  dismissNotificationAsync: (...a: unknown[]) => mockDismiss(...a),
}));

jest.setTimeout(30_000);

const RIDE = 901;
/** The rider goes north along 21°E, 33 m with every position. */
const lat = (position: number) => 52 + position * 0.0003;
/** The route turns away after the 4th position and is back at the 20th. */
const ROUTE: GuideRoute = {
  name: 'Do domu',
  segments: [
    [[51.99, 21], [lat(4), 21], [lat(4), 21.05], [lat(20), 21.05], [lat(20), 21], [52.03, 21]].map(([a, o]) => ({ lat: a!, lon: o! })),
  ],
};
/** Positions 6, 7 and 8 are more than 50 m away. */
const TOLD_AT = 8;

type Mgr = typeof import('../../src/services/GpsSyncManager');
type Owner = typeof import('../../src/services/gpsOwner');
let m: Mgr;
let owner: Owner;
let ride: InstanceType<Mgr['GpsSyncManager']>;
let progress: typeof import('../../src/ride/guideProgress');
let listeners: ((state: string) => void)[] = [];
let appState: { currentState: string };

const flush = async () => {
  for (let i = 0; i < 40; i += 1) await new Promise((r) => setImmediate(r));
};

/** `signedIn` null: Android started the app without a screen. */
function startProcess(signedIn: number | null = 1): void {
  m?.stopGpsBackgroundSync();
  jest.resetModules();
  world().taskHandler = null;
  listeners = [];
  const { AppState, Platform } = require('react-native') as typeof import('react-native');
  Platform.OS = 'android';
  appState = AppState as unknown as { currentState: string };
  appState.currentState = 'background';
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    listeners.push(listener as (state: string) => void);
    return { remove: () => undefined } as never;
  });
  owner = require('../../src/services/gpsOwner') as Owner;
  m = require('../../src/services/GpsSyncManager') as Mgr;
  require('../../src/services/routeGuideBehind');
  progress = require('../../src/ride/guideProgress');
  if (signedIn !== null) m.setActiveGpsOwner(signedIn);
  ride = new m.GpsSyncManager('dev', 1);
}
const screen = (state: 'active' | 'background') => {
  appState.currentState = state;
  listeners.forEach((listener) => listener(state));
};

let n = 0;
const place = (accuracy = 5) => {
  n += 1;
  return {
    coords: { latitude: lat(n), longitude: 21, altitude: 100, speed: 3, accuracy },
    timestamp: Date.now() + n * 10_000,
  };
};
/** Hands positions over together; how the task ended, or that it did not. */
async function deliver(locations: ReturnType<typeof place>[]): Promise<unknown> {
  let ended: unknown = 'held';
  void world().taskHandler!({ data: { locations } }).then(
    (value) => (ended = { value }),
    (error: Error) => (ended = { error: error.message }),
  );
  await flush();
  return ended;
}
/** One position after another, up to the n-th of the ride. */
async function rideTo(last: number): Promise<void> {
  while (n < last) await deliver([place()]);
}
const felt = () => mockVibrate.mock.calls.map(([pattern]) => pattern);
const shown = () => mockShow.mock.calls.map(([request]) => (request as { content: { body: string } }).content.body);
const later = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
};

const unhandled = jest.fn();
beforeAll(() => {
  process.on('unhandledRejection', unhandled);
  startProcess(); // the first load of the app code is slow
}, 120_000);
afterAll(() => void process.off('unhandledRejection', unhandled));
let warned: jest.SpyInstance;
beforeEach(async () => {
  resetWorld();
  world().serverOwners.set(RIDE, 1);
  mockSwitch.route = true;
  mockSwitch.behind = true;
  mockLoad.mockReset().mockResolvedValue(ROUTE);
  mockVibrate.mockReset();
  mockSpeak.mockReset().mockResolvedValue(undefined);
  mockChannel.mockReset().mockResolvedValue({ id: 'route-guide' });
  mockShow.mockReset().mockResolvedValue('route-guide');
  mockDismiss.mockReset().mockResolvedValue(undefined);
  mockCapture.mockClear();
  unhandled.mockClear();
  warned = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  n = 0;
  jest.useFakeTimers({
    now: new Date('2026-12-27T12:00:00Z'),
    doNotFake: ['performance', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'hrtime'],
  });
  // Otherwise the time of the ride would depend on how fast this computer is.
  jest.spyOn(performance, 'now').mockImplementation(() => Date.now());
  startProcess();
  await ride.startTracking(RIDE);
});
afterEach(async () => {
  await flush();
  m.stopGpsBackgroundSync();
  jest.useRealTimers();
  jest.restoreAllMocks();
  expect(unhandled).not.toHaveBeenCalled();
});

describe('what the rider is told', () => {
  test('off the route after three positions, once; back on it once; one notification without a sound', async () => {
    await rideTo(TOLD_AT - 1);
    expect(felt()).toEqual([]);
    await rideTo(19);
    expect(felt()).toEqual(['route_left']);
    expect(shown()).toEqual(['Jesteś poza trasą (ok. 130 m)']);
    await rideTo(24);
    expect(felt()).toEqual(['route_left', 'route_back']);
    expect(shown()).toEqual(['Jesteś poza trasą (ok. 130 m)', 'Znów na trasie']);
    expect(mockSpeak.mock.calls).toEqual(shown().map((words) => [words]));
    // Nothing of the route, the place or the ride goes to the phone.
    expect(mockShow.mock.calls[0]).toEqual([
      {
        identifier: 'route-guide',
        content: { title: 'Prowadzenie po trasie', body: 'Jesteś poza trasą (ok. 130 m)', sound: false },
        trigger: { channelId: 'route-guide' },
      },
    ]);
    expect(mockChannel).toHaveBeenCalledWith('route-guide', expect.objectContaining({ sound: null, enableVibrate: false }));
    expect(mockLoad.mock.calls).toEqual([[1]]);
  });

  test('with the app in front the task counts and changes nothing, and reads the route all the same', async () => {
    screen('active');
    await rideTo(12);
    expect(felt()).toEqual([]);
    expect(progress.guideProgress(`1/${RIDE}`).last).toBeNull();
    expect(mockLoad).toHaveBeenCalledTimes(1);
    screen('background');
    // The first one after the change may be old: then three.
    await rideTo(15);
    expect(felt()).toEqual([]);
    await rideTo(16);
    expect(felt()).toEqual(['route_left']);
  });

  test('what the screen told is not told again, and opening the app removes the notification', async () => {
    await rideTo(5);
    const key = progress.guideKey(1, RIDE);
    progress.keepGuideProgress(key, { ...progress.guideProgress(key), off: true });
    await rideTo(14);
    expect(felt()).toEqual([]);
    mockDismiss.mockClear();
    screen('active');
    expect(mockDismiss.mock.calls).toEqual([['route-guide']]);
  });

  test('many positions at once: one signal, for how it stands at the end', async () => {
    await rideTo(2);
    await deliver(Array.from({ length: 12 }, () => place()));
    expect(felt()).toEqual(['route_left']);
    await rideTo(15);
    await deliver(Array.from({ length: 10 }, () => place()));
    expect(felt()).toEqual(['route_left', 'route_back']);
  });

  test.each([
    ['a pause', async () => {
      await ride.pauseTracking();
      jest.setSystemTime(Date.now() + 1_000);
      await ride.resumeTracking();
    }],
    ['more than 30 s without a position', async () => jest.setSystemTime(Date.now() + 40_000)],
  ])('%s starts the count again; what was told stays told', async (_what, break_) => {
    await rideTo(TOLD_AT - 1);
    await break_();
    await rideTo(TOLD_AT + 2);
    expect(felt()).toEqual([]);
    await rideTo(TOLD_AT + 3);
    expect(felt()).toEqual(['route_left']);
    await break_();
    await rideTo(TOLD_AT + 9);
    expect(felt()).toEqual(['route_left']);
  });

  test('silent on pause and after STOP', async () => {
    await rideTo(TOLD_AT - 1);
    await ride.pauseTracking();
    await rideTo(12);
    expect(felt()).toEqual([]);
    await ride.resumeTracking();
    void ride.stopTracking();
    await flush();
    await rideTo(18);
    expect(felt()).toEqual([]);
  });
});

describe('whose route', () => {
  test('an app started without a screen, nobody signed in: the ride goes on and so do the warnings', async () => {
    await rideTo(3);
    startProcess(null);
    // The 4th starts the reading, the 5th may be old, and then three.
    await rideTo(TOLD_AT - 1);
    expect(felt()).toEqual([]);
    await rideTo(TOLD_AT);
    expect(felt()).toEqual(['route_left']);
    expect(mockLoad.mock.calls).toEqual([[1], [1]]);
  });

  test('a session that ends, also during the reading: the warnings go on', async () => {
    const reading = later<GuideRoute | null>();
    mockLoad.mockReturnValue(reading.promise);
    await rideTo(1);
    owner.lockGpsOwner();
    reading.resolve(ROUTE);
    await rideTo(4);
    owner.lockGpsOwner();
    await rideTo(TOLD_AT);
    expect(felt()).toEqual(['route_left']);
    expect(mockLoad).toHaveBeenCalledTimes(1);
  });

  test.each([
    ['the rider signs out', () => owner.setActiveGpsOwner(null)],
    ['the rider signs out after the session ended', () => {
      owner.lockGpsOwner();
      owner.setActiveGpsOwner(null);
    }],
    ['another account signs in after the session ended', () => {
      owner.lockGpsOwner();
      owner.setOfflineGpsOwner(2);
    }],
  ])('%s during the reading: nothing is kept, and it is silent', async (_what, change) => {
    const reading = later<GuideRoute | null>();
    mockLoad.mockReturnValueOnce(reading.promise).mockResolvedValue(null);
    await rideTo(2);
    mockDismiss.mockClear();
    change();
    expect(mockDismiss.mock.calls).toEqual([['route-guide']]);
    reading.resolve(ROUTE);
    await rideTo(12);
    // Back on the account: the ride waits paused, and the route of before is not in memory.
    owner.setActiveGpsOwner(1);
    await ride.resumeTracking();
    await rideTo(18);
    expect(felt()).toEqual([]);
    expect(mockLoad).toHaveBeenCalledTimes(2);
  });

  test('an A callback suspended before reading storage cannot feed B route after B starts and loads it', async () => {
    await rideTo(3); // A's route is loaded.
    const encrypted = require('../../src/services/gpsEncryptedStorage') as typeof import('../../src/services/gpsEncryptedStorage');
    const storage = await encrypted.initializeGpsStorage();
    const delayedRead = later<Awaited<ReturnType<typeof encrypted.initializeGpsStorage>>>();
    const original = encrypted.initializeGpsStorage;
    jest.spyOn(encrypted, 'initializeGpsStorage').mockImplementationOnce(() => delayedRead.promise);
    // All of these positions are well away from B's route, and arrived while A rode.
    const stale = Array.from({ length: 5 }, (_, i) => ({
      coords: { latitude: lat(12 + i), longitude: 21, altitude: 100, speed: 3, accuracy: 5 },
      timestamp: Date.now() + i * 10_000,
    }));
    const old = world().taskHandler!({ data: { locations: stale } });
    owner.setActiveGpsOwner(2);
    jest.setSystemTime(Date.now() + 1000);
    const B = RIDE + 1;
    world().serverOwners.set(B, 2);
    await new m.GpsSyncManager('dev', 2).startTracking(B);
    // Load B's route with a real callback, then keep one known on-route position.
    await deliver([place()]);
    await deliver([{ ...place(), coords: { ...place().coords, latitude: lat(1) } }]);
    expect(mockLoad.mock.calls).toEqual([[1], [2]]);
    const before = progress.guideProgress(`2/${B}`);
    const alerts = felt();
    delayedRead.resolve(storage ?? await original());
    await old;
    await flush();
    expect(progress.guideProgress(`2/${B}`)).toEqual(before);
    expect(felt()).toEqual(alerts);
    expect(shown()).toEqual([]);
  });

  test('a sign-out forgets the route and what was told', async () => {
    await rideTo(TOLD_AT);
    expect(progress.guideProgress(`1/${RIDE}`).off).toBe(true);
    owner.setActiveGpsOwner(null);
    expect(progress.guideProgress(`1/${RIDE}`)).toMatchObject({ off: false, last: null });
    await rideTo(24);
    expect(felt()).toEqual(['route_left']);
  });

  test.each([
    ['a pause', () => ride.pauseTracking()],
    ['STOP', () => ride.stopTracking()],
  ])('%s during the reading: no signal', async (_what, end) => {
    const reading = later<GuideRoute | null>();
    mockLoad.mockReturnValue(reading.promise);
    await rideTo(3);
    void end();
    await flush();
    reading.resolve(ROUTE);
    await rideTo(12);
    expect(felt()).toEqual([]);
  });
});

describe('the notification waits for its channel', () => {
  test.each([
    ['the app was opened', () => screen('active')],
    ['the ride was paused', () => ride.pauseTracking()],
    ['the rider signed out', () => owner.setActiveGpsOwner(null)],
    ['the rider is back on the route', () => rideTo(20)],
  ])('meanwhile %s: it is not shown', async (_what, meanwhile) => {
    const slow = later<object>();
    mockChannel.mockReturnValueOnce(slow.promise);
    await rideTo(TOLD_AT);
    await meanwhile();
    mockShow.mockClear();
    slow.resolve({ id: 'route-guide' });
    await flush();
    expect(shown()).toEqual([]);
  });

  test('no channel: nothing on any other one; the vibration was there', async () => {
    mockChannel.mockResolvedValue(null);
    await rideTo(TOLD_AT);
    expect(felt()).toEqual(['route_left']);
    expect(mockShow).not.toHaveBeenCalled();
  });

  test('opened while Android was putting it up: it goes', async () => {
    const slow = later<string>();
    mockShow.mockReturnValueOnce(slow.promise);
    await rideTo(TOLD_AT);
    screen('active');
    mockDismiss.mockClear();
    slow.resolve('route-guide');
    await flush();
    expect(mockDismiss.mock.calls).toEqual([['route-guide']]);
  });
});

test.each([
  ['the guidance', () => (mockSwitch.route = false)],
  ['the warnings behind the screen', () => (mockSwitch.behind = false)],
])('%s switched off: nobody looks at the positions and nothing is asked', async (_what, off) => {
  off();
  jest.clearAllMocks();
  startProcess();
  await rideTo(TOLD_AT);
  const { positionWatcher } = require('../../src/services/recordedPositions');
  expect(positionWatcher()).toBeNull();
  expect([mockLoad, mockVibrate, mockShow, mockDismiss].map((f) => f.mock.calls.length)).toEqual([0, 0, 0, 0]);
});

const fails = () => {
  throw new Error('made up 52.0012');
};
const rejects = async () => fails();
/** What breaks, and whether the vibration is still felt. */
const FAULTS: [string, () => void, string[]][] = [
  ['the reading rejects', () => void mockLoad.mockImplementation(rejects), []],
  ['the reading throws', () => void mockLoad.mockImplementation(fails), []],
  ['the reading never ends', () => void mockLoad.mockReturnValue(new Promise(() => undefined)), []],
  ['the route is broken', () => void mockLoad.mockResolvedValue({ name: null, segments: null } as never), []],
  ['the count throws', () => void jest.spyOn(progress, 'keepGuideProgress').mockImplementation(fails), []],
  ['the vibration throws', () => void mockVibrate.mockImplementation(fails), ['route_left']],
  ['the voice rejects', () => void mockSpeak.mockImplementation(rejects), ['route_left']],
  ['the channel rejects', () => void mockChannel.mockImplementation(rejects), ['route_left']],
  ['the notification rejects', () => void mockShow.mockImplementation(rejects), ['route_left']],
  ['the removal rejects', () => void mockDismiss.mockImplementation(rejects), ['route_left']],
  ['another watcher throws', () => require('../../src/services/recordedPositions').watchRecordedPositions(fails), ['route_left']],
];

/** `held`: Android brought the app back and its first event is never finished (#493). */
describe.each(['usual', 'held'] as const)('%s task: the recording is the same', (way) => {
  async function record(prepare: () => void) {
    resetWorld();
    world().serverOwners.set(RIDE, 1);
    mockVibrate.mockClear();
    n = 0;
    jest.setSystemTime(new Date('2026-12-27T12:00:00Z'));
    startProcess();
    await ride.startTracking(RIDE);
    if (way === 'usual') prepare();
    const ends = [await deliver([place()])];
    if (way === 'held') {
      startProcess();
      prepare();
    }
    while (n < 12) ends.push(await deliver([place()]));
    screen('active');
    screen('background');
    const stats = world().mem.get('current_stats');
    const points = world().mem.get('gps_buffer');
    let stopped = false;
    void ride.stopTracking().then(() => (stopped = true));
    for (let i = 0; i < 5 && !stopped; i += 1) {
      await flush();
      jest.advanceTimersByTime(2_000);
    }
    await flush();
    const w = world();
    return {
      ends, stats, points, stopped, writes: w.ops, final: [...w.finalized], route: w.patches,
      sent: w.batches.map((b) => [b.seqs, b.times, b.lats]),
    };
  }
  let kept: ReturnType<typeof record> | null = null;
  const usual = () => (kept ??= record(() => void mockLoad.mockResolvedValue(null)));

  test('with a route, off it and told so', async () => {
    const without = await usual();
    expect(without.ends).toEqual(without.ends.map((_, i) => (way === 'held' && i === 1 ? 'held' : { value: undefined })));
    expect(JSON.parse(without.points!)).toHaveLength(11);
    expect(without.final).toHaveLength(1);
    expect(await record(() => void mockLoad.mockResolvedValue(ROUTE))).toEqual(without);
    expect(felt()).toEqual(['route_left']);
  });

  test.each(FAULTS)('%s', async (_what, breaks, vibrations) => {
    const without = await usual();
    const broken = await record(() => {
      mockLoad.mockResolvedValue(ROUTE);
      breaks();
    });
    expect(broken).toEqual(without);
    expect(felt()).toEqual(vibrations);
    expect(mockCapture).not.toHaveBeenCalled();
    // Names of errors only.
    expect(JSON.stringify(warned.mock.calls)).not.toContain('52.0012');
  });
});

test('the watcher is asked only when the position is stored, also when the recording fails', async () => {
  const { watchRecordedPositions } = require('../../src/services/recordedPositions') as typeof import('../../src/services/recordedPositions');
  const waiting = () => (JSON.parse(world().mem.get('gps_buffer') ?? '[]') as unknown[]).length;
  await rideTo(1);
  const seen: unknown[] = [];
  watchRecordedPositions((now, positions) => {
    const writes = world().ops;
    seen.push([waiting(), positions.length, now()]);
    expect(world().ops).toBe(writes);
  });
  await rideTo(3);
  const recording = { id: RIDE, owner: 1, sinceMs: expect.any(Number), key: `1.${world().mem.get('ride_wall_start_ms')}` };
  expect(seen).toEqual([[1, 1, recording], [2, 1, recording]]);
  world().onRead = () => {
    world().onRead = null;
    throw new Error('storage');
  };
  expect(await deliver([place()])).toEqual({ error: 'storage' });
  expect(seen).toHaveLength(3);
});
