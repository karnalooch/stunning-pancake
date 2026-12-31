/* eslint-env jest */
/**
 * One ride recorded a few times: with the fixed fields, with the rider's grid (#719, P2), with a
 * grid that fails on the way, with the layout edited during the ride (P4), and with the map as a
 * field (P6b): working, and throwing in its render, its effect and an event, and with a route
 * followed on the screen (#933).
 * Points, distance and the final package have to be the same.
 * Real screen and hooks on the real GPS pipeline; the phone, the server and the time are fake.
 */
import { resetWorld, world } from '../services/support/gpsWorld';

jest.setTimeout(180_000);

let mockGridEnabled = false;
let mockMapEnabled = false;
/** The route followed (#933): none (switched off), or one the rider is on, away from, or that fails. */
let mockGuide: 'on' | 'off' | 'broken' | 'throws' | null = null;
let mockFelt: string[] = [];
let mockLoads = 0;
jest.mock('../../src/ride/routeGuideSwitch', () => ({
  get ROUTE_GUIDE_ENABLED() {
    return mockGuide !== null;
  },
}));
jest.mock('../../src/services/guideRouteStore', () => ({
  loadGuideRoute: async () => {
    mockLoads += 1;
    // The rider goes north along 21°E. A broken route: preparing it throws.
    const line = mockGuide === 'on'
      ? [{ lat: 51.999, lon: 21 }, { lat: 52.05, lon: 21 }]
      : [{ lat: 51.9, lon: 21.02 }, { lat: 52.1, lon: 21.02 }];
    return { name: null, segments: mockGuide === 'broken' ? null : [line] };
  },
}));
jest.mock('../../src/ride/rideViews', () => ({
  get RIDE_GRID_ENABLED() {
    return mockGridEnabled;
  },
  get RIDE_MAP_ENABLED() {
    return mockMapEnabled;
  },
}));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: () => undefined }), useIsFocused: () => true }));
/** Where the map is made to throw, and how often it was mounted. */
let mockThrows: 'render' | 'effect' | null = null;
let mockMounts = 0;
jest.mock('@maplibre/maplibre-react-native', () => {
  const { forwardRef, useImperativeHandle, useState } = jest.requireActual('react');
  const Map = ({ children }: { children?: React.ReactNode }) => {
    useState(() => (mockMounts += 1));
    if (mockThrows === 'render') throw new Error('made up');
    return children ?? null;
  };
  const Camera = forwardRef((_: object, ref: unknown) => {
    useImperativeHandle(ref, () => ({
      easeTo: () => {
        if (mockThrows === 'effect') throw new Error('made up');
      },
    }));
    return null;
  });
  return { Map, Camera, GeoJSONSource: ({ children }: { children?: React.ReactNode }) => children, Layer: () => null };
});
/** The other store of the phone, with the layout; it stays when the process ends. */
const mockAppStore = new Map<string, string>();
jest.mock('../../src/bootstrap/storage', () => ({
  getAppStorage: () => ({
    getString: (key: string) => mockAppStore.get(key),
    set: (key: string, value: string) => void mockAppStore.set(key, value),
    delete: (key: string) => mockAppStore.delete(key),
    contains: (key: string) => mockAppStore.has(key),
  }),
}));
jest.mock('../../src/services/gpsBackgroundProofLogging', () => ({
  isGpsBackgroundProofEnabled: () => false,
  logGpsBackgroundProof: () => undefined,
}));
/** The listeners of the app and of the map; a broken state makes the one of the map throw. */
let mockNetwork: ((state: unknown) => void)[] = [];
jest.mock('@react-native-community/netinfo', () => {
  const real = require('../services/support/gpsWorld').factories.netInfo();
  const api = real.default ?? real;
  const add = api.addEventListener;
  api.addEventListener = (listener: (state: unknown) => void) => {
    // Only the map's: the recording's own listeners are not to be called from the test.
    const stop = add(listener);
    if (!String(new Error().stack).includes('RideMapField')) return stop;
    mockNetwork.push(listener);
    return () => {
      mockNetwork = mockNetwork.filter((one) => one !== listener);
      stop();
    };
  };
  return real;
});
jest.mock('expo-location', () => require('../services/support/gpsWorld').factories.location());
jest.mock('expo-task-manager', () => require('../services/support/gpsWorld').factories.taskManager());
jest.mock('../../src/services/FirebaseService', () => ({
  firebaseCapture: jest.fn(),
  setAnalyticsEvent: jest.fn(),
  initFirebase: jest.fn(),
}));
jest.mock('../../src/services/gpsLocalExport', () => ({ saveLocalRideSnapshot: async () => null }));
jest.mock('../../src/services/gpsWsIngest', () => ({
  WS_INGEST_ENABLED: false,
  postTelemetryBatchViaWs: async () => null,
}));
jest.mock('../../src/services/gpsTelemetryUrl', () => ({ TELEMETRY_URL: 'http://telemetry.test' }));
jest.mock('../../src/services/gpsEncryptedStorage', () => require('../services/support/gpsWorld').factories.encryptedStorage());
jest.mock('../../src/services/gpsFinalization', () => require('../services/support/gpsWorld').factories.finalization());
jest.mock('axios', () => require('../services/support/gpsWorld').factories.axios());
jest.mock('../../src/services/apiClient', () => require('../services/support/gpsWorld').factories.apiClient());
jest.mock('../../src/services/api', () => ({
  ActivityService: {
    createSession: (body: Record<string, unknown>, handoff?: import('../../src/services/sessionDurability').SessionStartHandoff) =>
      require('../../src/services/sessionDurability').createSessionWithDurability(body, handoff),
  },
}));
jest.mock('../../src/game/progression', () => ({ recordRideComplete: jest.fn() }));
jest.mock('../../src/game/quests', () => ({ syncRideQuestProgress: jest.fn() }));
jest.mock('../../src/features/ride/controller/applyRideCompletionEffects', () => ({
  applyDurableRideCompletionEffects: jest.fn(),
}));
jest.mock('../../src/bootstrap/e2eGpsRecoveryHarness', () => ({
  runE2eGpsRecoveryHarnessIfEnabled: async () => undefined,
}));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireActual('react-native').View }));
jest.mock('expo-battery', () => ({
  getBatteryLevelAsync: async () => 0.8,
  addBatteryLevelListener: () => ({ remove: () => undefined }),
}));
jest.mock('../../src/theme/useAlpineFonts', () => ({ useAlpineFonts: () => undefined }));
jest.mock('../../src/services/HapticService', () => ({
  HapticService: {
    trigger: (pattern: string) => {
      if (!pattern.startsWith('route')) return;
      mockFelt.push(pattern);
      if (mockGuide === 'throws') throw new Error('made up');
    },
  },
}));
jest.mock('../../src/services/VoiceCueService', () => ({
  VoiceCueService: { setLanguage: () => undefined, setEnabled: () => undefined, speak: async () => undefined },
}));

type Ride = ReturnType<typeof import('../../src/bootstrap/useRideLifecycle').useRideLifecycle>;
let ride: Ride;
let tree: import('react-test-renderer').ReactTestRenderer;
let act: typeof import('react-test-renderer').act;
let gps: typeof import('../../src/services/GpsSyncManager');
let failedAction: 'stop' | null = null;

const tick = async (rounds = 40) => {
  for (let i = 0; i < rounds; i += 1) await new Promise((r) => setImmediate(r));
};
const press = (action: () => unknown) =>
  act(async () => {
    await action();
    await tick();
  });
const has = (testID: string) => tree.root.findAllByProps({ testID }).length > 0;
const find = (testID: string) => tree.root.findAllByProps({ testID })[0]!;
const scroll = (event: object) => press(() => find('ride-grid-pager').props.onScroll(event));

/** The app starts as in a new process; the store of the phone stays. */
async function launch(): Promise<void> {
  jest.resetModules();
  world().taskHandler = null;
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { AppState } = require('react-native') as typeof import('react-native');
  jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: () => undefined } as never);
  AppState.currentState = 'active'; // the map is mounted only in front
  const React = require('react') as typeof import('react');
  const TestRenderer = require('react-test-renderer') as typeof import('react-test-renderer');
  const { useRideLifecycle } = require('../../src/bootstrap/useRideLifecycle');
  const { RideAlpine } = require('../../src/screens/alpine/RideAlpine') as typeof import('../../src/screens/alpine/RideAlpine');
  gps = require('../../src/services/GpsSyncManager');
  /* eslint-enable @typescript-eslint/no-require-imports */
  act = TestRenderer.act;
  function Card() {
    ride = useRideLifecycle();
    return React.createElement(RideAlpine, {
      ...ride,
      isPaused: ride.ridePaused,
      isStopping: ride.rideStopping,
      failedAction,
      onPause: () => void ride.pause(),
      onResume: () => void ride.resume(),
      onStop: () => void ride.handleStopRide(),
    });
  }
  await press(() => {
    tree = TestRenderer.create(React.createElement(Card));
  });
  await press(() => ride.onUserSessionReady(1));
}
function kill(): void {
  gps.stopGpsBackgroundSync();
  act(() => tree.unmount());
  jest.clearAllTimers();
}

let north = 0;
/** Seconds of riding at 5 m/s; recording gets a position every other second. */
async function go(seconds: number): Promise<void> {
  for (let i = 0; i < seconds; i += 1) {
    await act(async () => {
      await jest.advanceTimersByTimeAsync(1000);
      north += 5;
      if (i % 2 === 1) {
        const coords = {
          latitude: 52 + (north / 6371e3) * (180 / Math.PI), longitude: 21, altitude: 100 + north / 50, accuracy: 5, speed: 5,
        };
        world().lastKnown = () => ({ coords, timestamp: Date.now() }) as never;
        await world().taskHandler!({ data: { locations: [{ coords, timestamp: Date.now() }] } });
      }
      await tick(5);
    });
  }
}
async function holdEnd(testID: string) {
  await press(() => find(testID).props.onPressIn());
  await press(() => jest.advanceTimersByTimeAsync(1000));
}

/** The rider's own second screen, so there is something to swipe to. */
const TWO_SCREENS = JSON.stringify({
  version: 1,
  screens: [['speed', 'distance', 'time'], ['avgSpeed', 'elevation', 'clock', 'battery']].map((screen) => ({
    fields: screen.map((data) => ({ data, size: 'small' })),
  })),
});

/** The second screen is the map; the fields the test holds stay on both. */
const MAP_SCREEN = JSON.stringify({
  version: 1,
  screens: [
    { fields: ['speed', 'distance', 'time'].map((data) => ({ data, size: 'small' })) },
    { fields: [{ data: 'map', size: 'large' }, { data: 'speed', size: 'small' }] },
  ],
});

const MAP_LOOKS = ['a map', 'a map throwing in render', 'a map throwing in an effect', 'a map throwing in an event'] as const;
type Look = 'the fixed fields' | 'the grid' | 'a failing grid' | 'an edited grid' | (typeof MAP_LOOKS)[number];

/** START, riding, pause, resume, a restart, a failed STOP, riding on and STOP. */
async function record(look: Look, guide: typeof mockGuide = null) {
  mockGuide = guide;
  mockFelt = [];
  mockLoads = 0;
  jest.useFakeTimers({
    now: Date.parse('2026-12-24T10:00:00Z'),
    doNotFake: ['setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask'],
  });
  jest.spyOn(performance, 'now').mockImplementation(() => Date.now());
  mockGridEnabled = look !== 'the fixed fields';
  resetWorld();
  mockAppStore.clear();
  const withMap = (MAP_LOOKS as readonly string[]).includes(look);
  mockMapEnabled = withMap;
  mockThrows = look === 'a map throwing in render' ? 'render' : look === 'a map throwing in an effect' ? 'effect' : null;
  mockMounts = 0;
  if (withMap) mockAppStore.set('maps_enabled', 'true');
  mockAppStore.set('ride_screen_layout_1', withMap ? MAP_SCREEN : TWO_SCREENS);
  north = 0;
  failedAction = null;
  const swipe = async (page: number) => {
    if (look !== 'the grid' && !withMap) return;
    await scroll({ nativeEvent: { contentOffset: { x: page * 454, y: 0 } } });
    expect(find('ride-grid-dots').props.accessibilityLabel).toBe(`Ekran ${page + 1} z 2`);
  };
  /** Holds a field and changes it; what closes the editor comes from the ride. */
  const edit = async (size: 'small' | 'wide') => {
    if (look !== 'an edited grid') return;
    await press(() => find('ride-metric-distance').props.onLongPress({}));
    await press(() => find('layout-field-distance').props.onPress());
    await press(() => find(`layout-size-${size}`).props.onPress());
    await press(() => find('layout-back').props.onPress());
    expect(has('layout-editor')).toBe(true);
  };
  const layout = () => mockAppStore.get('ride_screen_layout_1');
  await launch();
  expect(has('ride-none')).toBe(true);

  world().nextSessionId = 601;
  world().serverOwners.set(601, 1);
  await press(async () => expect(await ride.handleStartRide('BIKE')).toBe(true));
  expect(ride.isRecording).toBe(true);
  expect(has('ride-grid')).toBe(mockGridEnabled);
  await go(20);
  const barShown = has('route-guide');
  await swipe(1);
  if (look === 'a map throwing in an event') await press(() => mockNetwork.forEach((listener) => listener(null)));
  if (withMap) {
    expect(mockMounts).toBeGreaterThan(0);
    expect([look, has('ride-map-failed')]).toEqual([look, look !== 'a map']);
  }
  if (look === 'a failing grid') {
    await scroll({});
    expect(has('ride-grid')).toBe(false);
  }
  await go(20);

  await press(() => find('ride-pause-button').props.onPress());
  expect(ride.ridePaused).toBe(true);
  await press(() => jest.advanceTimersByTimeAsync(30_000));
  await swipe(0);
  await edit('wide');
  await press(() => find('ride-paused-resume').props.onPress());
  expect(ride.ridePaused).toBe(false);
  expect(has('layout-editor')).toBe(false);
  expect(layout() !== (withMap ? MAP_SCREEN : TWO_SCREENS)).toBe(look === 'an edited grid');
  await go(30);

  kill();
  await launch();
  expect(ride.isRecording).toBe(true);
  // A grid that failed does not come back in this ride, also after a restart.
  expect(has('ride-grid')).toBe(look === 'the grid' || look === 'an edited grid' || withMap);
  await go(20);

  const distance = ride.liveDistanceKm;
  // Standing at a light, so the editor opens without a pause.
  const before = layout();
  const here = { latitude: 52 + (north / 6371e3) * (180 / Math.PI), longitude: 21, accuracy: 5, speed: 0 };
  world().lastKnown = () => ({ coords: here, timestamp: Date.now() });
  for (let i = 0; i < 12; i += 1) await press(() => jest.advanceTimersByTimeAsync(1000));
  await edit('small');
  world().onWrite = () => {
    throw new Error('the store of the phone is full');
  };
  await holdEnd('ride-stop-button');
  world().onWrite = null;
  expect(world().finalized.size).toBe(0);
  expect([ride.isRecording, ride.rideStopping]).toEqual([true, false]);
  expect(has('layout-editor')).toBe(false);
  expect(layout()).toBe(before); // STOP drops what was not finished with "Done"
  expect(has('ride-grid')).toBe(look === 'the grid' || look === 'an edited grid' || withMap);
  await swipe(1);
  await go(20);
  expect(ride.liveDistanceKm).toBeGreaterThan(distance);

  await holdEnd('ride-stop-button');
  await press(() => jest.advanceTimersByTimeAsync(60_000));
  expect(ride.isRecording).toBe(false);
  expect(has('ride-none')).toBe(true);

  const w = world();
  const result = {
    points: w.batches
      .flatMap((b) => b.seqs.map((seq, i) => ({ ride: b.pointActivityIds[i], seq, time: b.times![i], lat: b.lats![i] })))
      .sort((a, b) => a.seq - b.seq),
    batches: w.batches.map(({ activityId, seqs }) => ({ activityId, seqs })),
    final: [...w.finalized],
    ends: w.finalizeEnds,
    route: w.patches,
    summary: ride.rideFinishState?.summary,
    locationStarts: w.locationStarts,
    locationStops: w.locationStops,
    writes: w.ops,
  };
  kill();
  jest.useRealTimers();
  seen = { loads: mockLoads, barShown, felt: mockFelt };
  return result;
}

/** What the route did in the last ride. */
let seen: { loads: number; barShown: boolean; felt: string[] };

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('the same ride with the fixed fields, with the grid, with a grid that fails and with an edited one', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
  const fixed = await record('the fixed fields');
  expect(fixed.points.length).toBeGreaterThan(40);
  expect(fixed.final).toEqual([[601, expect.objectContaining({ distance: expect.any(Number), endTime: expect.any(String) })]]);
  expect(fixed.final[0]![1].distance).toBeGreaterThan(400);
  expect(await record('the grid')).toEqual(fixed);
  expect(await record('a failing grid')).toEqual(fixed);
  expect(await record('an edited grid')).toEqual(fixed);
});

test('the same ride with a map and with a map that fails', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  const fixed = await record('the fixed fields');
  for (const look of MAP_LOOKS) expect([look, await record(look)]).toEqual([look, fixed]);
});

test('the same ride with a route followed, also one that is broken or throws', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  const fixed = await record('the fixed fields');
  expect(seen).toEqual({ loads: 0, barShown: false, felt: [] });
  // One load in each of the two processes; off the route it says so once in each.
  const twice = ['route_left', 'route_left'];
  for (const [look, guide, barShown, felt] of [
    ['the fixed fields', 'on', true, []],
    ['the fixed fields', 'off', true, twice],
    ['the fixed fields', 'broken', false, []],
    ['the fixed fields', 'throws', false, twice],
    ['the grid', 'on', true, []],
    ['a map', 'off', true, twice],
  ] as const) {
    expect([look, guide, await record(look, guide)]).toEqual([look, guide, fixed]);
    expect([look, guide, seen]).toEqual([look, guide, { loads: 2, barShown, felt }]);
  }
});
