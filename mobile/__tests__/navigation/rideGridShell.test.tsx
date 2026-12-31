/**
 * START, pause, resume, a failed STOP and STOP with the rider's grid switched on (#719), also with the
 * layout editor open, through the real bridge, NavigationShell and useRideLifecycle. Only the recording service and the phone are fake.
 */
import React from 'react';
import { BackHandler, Linking, StatusBar, StyleSheet } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

// The old look's screens, which this ride never opens, as in alpineRoutes.test.tsx.
function mockOld(name: string) {
  return { [name]: () => null };
}
jest.mock('../../src/navigation/ProductTabBar', () => mockOld('ProductTabBar'));
jest.mock('../../src/screens/RideDashboardScreen', () => mockOld('RideDashboardScreen'));
jest.mock('../../src/screens/StartRideScreen', () => mockOld('StartRideScreen'));
jest.mock('../../src/screens/CityHubScreen', () => mockOld('CityHubScreen'));
jest.mock('../../src/screens/AthleteProfileScreen', () => mockOld('AthleteProfileScreen'));
jest.mock('../../src/screens/TrainingLogScreen', () => mockOld('TrainingLogScreen'));
jest.mock('../../src/screens/SettingsScreen', () => mockOld('SettingsScreen'));
jest.mock('../../src/screens/GpsDiagnosticsScreen', () => mockOld('GpsDiagnosticsScreen'));
jest.mock('../../src/screens/ClubsDirectoryScreen', () => mockOld('ClubsDirectoryScreen'));
jest.mock('../../src/screens/SegmentsScreen', () => mockOld('SegmentsScreen'));
jest.mock('../../src/screens/ExploreMapScreen', () => mockOld('ExploreMapScreen'));
jest.mock('../../src/screens/ActivityDetailScreen', () => mockOld('ActivityDetailScreen'));
jest.mock('../../src/screens/PerformanceTrendsScreen', () => mockOld('PerformanceTrendsScreen'));
jest.mock('../../src/screens/GlobalLeaderboardScreen', () => mockOld('GlobalLeaderboardScreen'));
jest.mock('../../src/screens/MarketplaceScreen', () => mockOld('MarketplaceScreen'));
jest.mock('../../src/components/navigation/StackScreenHeader', () => mockOld('StackScreenHeader'));
jest.mock('../../src/screens/ActiveRideHUDScreen', () => mockOld('ActiveRideHUDScreen'));
jest.mock('../../src/screens/RideSummaryScreen', () => mockOld('RideSummaryScreen'));
jest.mock('../../src/screens/VisionGalleryScreen', () => mockOld('VisionGalleryScreen'));
jest.mock('../../src/components/ui/EdgeStateBanner', () => mockOld('EdgeStateBanner'));
jest.setTimeout(30_000);
let mockMapBuilt = false;
jest.mock('../../src/ride/rideViews', () => ({
  RIDE_GRID_ENABLED: true,
  get RIDE_MAP_ENABLED() {
    return mockMapBuilt;
  },
}));
const mockStore = new Map<string, string>();
jest.mock('../../src/bootstrap/storage', () => ({
  ...jest.requireActual('../../src/bootstrap/storage'),
  getAppStorage: () => ({
    getString: (key: string) => mockStore.get(key),
    set: (key: string, value: string) => void mockStore.set(key, value),
    contains: (key: string) => mockStore.has(key),
    getAllKeys: () => [...mockStore.keys()],
  }),
}));
jest.mock('react-native-safe-area-context', () =>
  jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
let mockTheme = 'grandPrix';
jest.mock('react-native-unistyles', () => ({
  useUnistyles: () => ({ theme: { colors: {} }, rt: { themeName: mockTheme } }),
}));
jest.mock('react-native-view-shot', () => ({ captureRef: async () => '' }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: async () => false }));
jest.mock('expo-location', () => ({
  getLastKnownPositionAsync: async () => null,
  getForegroundPermissionsAsync: async () => ({ status: 'granted' }),
  getBackgroundPermissionsAsync: async () => ({ status: 'granted' }),
  hasStartedLocationUpdatesAsync: async () => false,
}));
jest.mock('../../src/theme/useAlpineFonts', () => ({ useAlpineFonts: () => undefined }));
jest.mock('../../src/components/DevEnvironmentBanner', () => ({ DevEnvironmentBanner: () => null }));
jest.mock('../../src/components/RideMapView', () => ({ RideMapView: () => null }));
jest.mock('../../src/hooks/useBatteryPct', () => ({ useBatteryPct: () => 80 }));
jest.mock('../../src/hooks/useMotionPolicy', () => ({ useMotionPolicy: () => ({ allowSpriteAnim: false }) }));
jest.mock('../../src/hooks/usePlatformNotices', () => ({
  usePlatformNotices: () => ({ notice: null, dismiss: () => undefined }),
}));
jest.mock('../../src/hooks/useRiderStats', () => ({
  useRiderStats: () => ({ items: [], latest: null, loading: false, offline: false, error: false, refresh: async () => undefined }),
}));
jest.mock('../../src/services/api', () => ({ ActivityService: { getHistory: async () => [] } }));
jest.mock('../../src/services/OfflineCacheService', () => ({ OfflineCacheService: { currentOwner: () => ({ owner: 1, epoch: 0 }), historyAfter: async () => null } }));
jest.mock('../../src/services/FirebaseService', () => ({ firebaseCapture: () => undefined, setAnalyticsEvent: () => undefined }));
jest.mock('../../src/services/HapticService', () => ({ HapticService: { trigger: () => undefined, medium: () => undefined, success: () => undefined, heavy: () => undefined } }));
jest.mock('../../src/services/VoiceCueService', () => ({
  VoiceCueService: { setLanguage: () => undefined, setEnabled: () => undefined, speak: async () => undefined },
}));
jest.mock('../../src/game/progression', () => ({ recordRideComplete: jest.fn() }));
jest.mock('../../src/game/quests', () => ({ syncRideQuestProgress: jest.fn() }));
jest.mock('../../src/features/ride/controller/applyRideCompletionEffects', () => ({
  applyDurableRideCompletionEffects: jest.fn(),
}));
let mockOpenRide: 'active' | 'paused' | null = null;
jest.mock('../../src/services/GpsSyncManager', () => ({
  getGpsSyncStatus: () => ({ pendingPoints: 0, ingestPaused: false, pauseUntil: 0 }),
  isRideTrackingActive: () => mockOpenRide === 'active',
  isTrackingRecoveryPending: () => false,
  setActiveGpsOwner: jest.requireActual('../../src/services/gpsOwner').setActiveGpsOwner,
  lockGpsOwner: jest.requireActual('../../src/services/gpsOwner').lockGpsOwner,
  startGpsBackgroundSync: () => undefined,
  subscribeGpsDelivered: () => () => undefined,
  hasRideWaitingToBeSent: () => false,
  isRideWaitingToBeSent: () => false,
  lastMomentOfWaitingRides: () => null,
  hasUnfinishedRideOf: async () => false,
  getOpenRideState: () => mockOpenRide,
  getOpenRideId: () => null,
}));
let mockStats: (stats: object) => void = () => undefined;
jest.mock('../../src/services/rideSessionService', () => ({
  getRideGpsManager: () => ({
    setUpdateCallback: (callback: typeof mockStats) => (mockStats = callback),
    startStatsUpdates: () => undefined,
  }),
  restoreRideSessionIfNeeded: async () => null,
  startRideSession: jest.fn(async () => { mockOpenRide = 'active'; return 501; }),
  pauseRideSession: jest.fn(async () => true),
  resumeRideSession: jest.fn(async () => true),
  stopRideSession: jest.fn(),
}));

import { LegacyNavigationBridge } from '../../src/app/navigation/LegacyNavigationBridge';
import { useRideLifecycle } from '../../src/bootstrap/useRideLifecycle';
import { STOP_HOLD_MS } from '../../src/components/ride/useHoldToEnd';
import type { RideControllerNotice } from '../../src/features/ride/controller/RideController';
import { ROUTE_PATHS } from '../../src/navigation/routeContract';
import { setSimpleRide, SIMPLE_RIDE_STORAGE_KEY } from '../../src/ride/simpleRide';
import { ALPINE_DAY, ALPINE_NIGHT_RIDE } from '../../src/theme/alpineIvory';
import { pauseRideSession, resumeRideSession, startRideSession, stopRideSession } from '../../src/services/rideSessionService';

// Whole rides with real time for holding STOP; a busy machine needs more than 5 s.
jest.setTimeout(30_000);

/** The layout of the signed-in account (#471). */
const SCREEN_LAYOUT_STORAGE_KEY = 'ride_screen_layout_1';
const USER = { id: 1, username: 'rider', tenant_id: null };
/** Signs in somebody else, or nobody, as AppRoot does: without an account there is no shell. */
let setUser: (user: typeof USER | null) => void = () => undefined;
let tree: TestRenderer.ReactTestRenderer;
let ride: ReturnType<typeof useRideLifecycle>;

function App() {
  const [notice, setNotice] = React.useState<RideControllerNotice | null>(null);
  const [user, changeUser] = React.useState<typeof USER | null>(USER);
  const current = useRideLifecycle({ onEdgeMessage: setNotice });
  React.useLayoutEffect(() => {
    ride = current;
  });
  React.useLayoutEffect(() => {
    setUser = changeUser;
  }, []);
  if (!user) return null;
  return (
    <LegacyNavigationBridge
      user={user}
      ride={current}
      openOnRide={false}
      startRideError={null}
      clearStartRideError={() => undefined}
      rideEdgeMessage={notice}
      clearRideEdgeMessage={() => setNotice(null)}
      setRideEdgeMessage={setNotice}
      onLogout={() => undefined}
    />
  );
}

const settle = () =>
  act(async () => {
    for (let i = 0; i < 30; i += 1) await new Promise((r) => setImmediate(r));
  });
const all = (testID: string) => tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === testID);
const find = (testID: string) => {
  const found = tree.root.findAllByProps({ testID });
  if (!found.length) throw new Error(`${testID} is not on the screen`);
  return found[0]!;
};
const label = (testID: string) => find(testID).props.accessibilityLabel as string;
const press = async (testID: string) => {
  await act(async () => void find(testID).props.onPress());
  await settle();
};
const holdEnd = async (testID: string) => {
  await act(async () => void find(testID).props.onPressIn());
  await act(async () => void (await new Promise((r) => setTimeout(r, STOP_HOLD_MS + 50))));
  await settle();
};
const grid = () => [all('ride-grid').length, all('ride-grid-dots').length && label('ride-grid-dots')];

/** Breaks the drawing of the editor. */
let mockBrokenEditor = false;
jest.mock('../../src/components/ride/layoutEditor/LayoutGrid', () => {
  const actual = jest.requireActual('../../src/components/ride/layoutEditor/LayoutGrid');
  return {
    ...actual,
    LayoutGrid: (props: object) => {
      if (mockBrokenEditor) throw new Error('drawing');
      return actual.LayoutGrid(props);
    },
  };
});
/** The system "Back": the newest listener that wants it. */
const catchBack = () => {
  const backs: (() => unknown)[] = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, listener) => {
    const own = () => listener();
    backs.push(own);
    return { remove: () => void backs.splice(backs.indexOf(own), 1) };
  });
  return async () => {
    await act(async () => void [...backs].reverse().find((one) => one()));
    await settle();
  };
};
const layout = () => mockStore.get(SCREEN_LAYOUT_STORAGE_KEY);
/** START from its screen, with two screens of the rider's own. */
async function start() {
  jest.clearAllMocks();
  act(() => setSimpleRide(false));
  mockStore.clear();
  mockOpenRide = null;
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  const fields = (...data: string[]) => ({ fields: data.map((d) => ({ data: d, size: 'small' })) });
  mockStore.set(
    SCREEN_LAYOUT_STORAGE_KEY,
    JSON.stringify({ version: 1, screens: [fields('speed', 'distance'), fields('elevation', 'time')] }),
  );
  jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(`fourvelo://${ROUTE_PATHS.startRide}`);
  await act(async () => {
    tree = TestRenderer.create(<App />);
  });
  await act(async () => void (await ride.onUserSessionReady(USER.id)));
  await settle();

  await press('start-ride-primary');
  expect(startRideSession).toHaveBeenCalledTimes(1);
  expect(ride).toMatchObject({ isRecording: true, rideId: '501' });
  expect(grid()).toEqual([1, 'Ekran 1 z 2']);
}

/** What the newest of the mounted ones asks for. */
const statusBar = () => tree.root.findAllByType(StatusBar).at(-1)!.props.barStyle;
const background = (testID: string) => StyleSheet.flatten(all(testID)[0]!.props.style).backgroundColor;

afterEach(() => {
  act(() => tree.unmount());
  mockTheme = 'grandPrix';
  mockMapBuilt = false;
});

test('the whole ride with the grid', async () => {
  await start();
  act(() =>
    mockStats({ speedMs: 8, distanceM: 12_400, rideWallClockS: 1800, lastCoord: [21, 52], gpsSignal: true, elevationGainM: 120 }),
  );
  expect([label('ride-speed'), label('ride-metric-distance')]).toEqual(['Prędkość: 28,8 km/h', 'Dystans: 12,4 km']);
  await act(async () => find('ride-grid-pager').props.onScroll({ nativeEvent: { contentOffset: { x: 10_000 } } }));
  expect(grid()).toEqual([1, 'Ekran 2 z 2']);
  expect(label('ride-metric-elevation')).toMatch(/^Przewyższenie: \d+ m$/);

  await press('ride-pause-button');
  expect(pauseRideSession).toHaveBeenCalledTimes(1);
  expect(ride.ridePaused).toBe(true);
  expect(grid()).toEqual([1, 'Ekran 2 z 2']);
  await press('ride-paused-resume');
  expect(resumeRideSession).toHaveBeenCalledTimes(1);
  expect(ride.ridePaused).toBe(false);

  // The first STOP waits, then fails: the ride goes on with the same grid and can be ended again.
  let fail: (error: Error) => void = () => undefined;
  jest.mocked(stopRideSession).mockImplementationOnce(() => new Promise((_ok, reject) => (fail = reject)));
  mockOpenRide = 'active';
  await holdEnd('ride-stop-button');
  expect(ride.rideStopping).toBe(true);
  expect(all('ride-ending').length).toBe(1);
  expect(grid()).toEqual([1, 'Ekran 2 z 2']);
  await act(async () => fail(new Error('storage')));
  await settle();
  expect(ride).toMatchObject({ isRecording: true, rideStopping: false, rideId: '501' });
  expect(find('ride-stop-failed')).toBeDefined();
  expect(grid()).toEqual([1, 'Ekran 2 z 2']);

  mockOpenRide = null;
  jest.mocked(stopRideSession).mockResolvedValueOnce({ finalized: true, pendingUpload: 0 } as never);
  await holdEnd('ride-stop-button');
  expect(stopRideSession).toHaveBeenCalledTimes(2);
  expect(ride).toMatchObject({ isRecording: false, rideId: null });
  expect(ride.rideFinishState).not.toBeNull();
  // The layout is only read during a ride.
  expect([...mockStore.keys()].filter((key) => key.startsWith('ride_'))).toEqual([SCREEN_LAYOUT_STORAGE_KEY]);
});

test('the whole ride with the editor open: every change of the ride goes through, only "Resume" saves', async () => {
  const back = catchBack();
  await start();
  const saved = layout();
  const editor = () => all('layout-editor').length + all('layout-question').length > 0;
  const edit = async (size: string) => {
    await act(async () => void find('ride-metric-distance').props.onLongPress({}));
    await press('layout-field-distance');
    await press(`layout-size-${size}`);
    await press('layout-back');
    expect(editor()).toBe(true);
  };

  await press('ride-pause-button');
  await edit('wide');
  // "Back": the question, the editor again, the question, and the ride screen; the ride is not touched.
  for (const asked of [1, 0, 1]) {
    await back();
    expect(all('layout-question')).toHaveLength(asked);
  }
  await press('layout-confirm');
  expect([editor(), grid(), layout()]).toEqual([false, [1, 'Ekran 1 z 2'], saved]);
  expect(all('active-ride-screen')).toHaveLength(1);
  expect(ride).toMatchObject({ isRecording: true, ridePaused: true, rideId: '501' });
  expect(resumeRideSession).not.toHaveBeenCalled();
  expect(stopRideSession).not.toHaveBeenCalled();

  // Resumed without a touch on this screen, as from the notification.
  await edit('wide');
  await act(async () => void (await ride.resume()));
  await settle();
  expect([editor(), ride.ridePaused]).toEqual([false, false]);
  expect(resumeRideSession).toHaveBeenCalledTimes(1);
  const wide = layout();
  expect(wide).not.toBe(saved);
  expect(all('layout-notice')).toHaveLength(1);

  // A failed STOP: back on the ride screen, with the former layout.
  await press('ride-pause-button');
  await edit('small');
  mockOpenRide = 'paused';
  jest.mocked(stopRideSession).mockRejectedValueOnce(new Error('storage'));
  await holdEnd('ride-paused-stop');
  expect(ride).toMatchObject({ isRecording: true, rideStopping: false, rideId: '501' });
  expect([editor(), grid(), layout()]).toEqual([false, [1, 'Ekran 1 z 2'], wide]);
  expect(find('ride-stop-failed')).toBeDefined();

  // STOP with the question open: the ride ends at once and nothing is saved.
  await edit('small');
  await press('layout-cancel');
  mockOpenRide = null;
  jest.mocked(stopRideSession).mockResolvedValueOnce({ finalized: true, pendingUpload: 0 } as never);
  await holdEnd('ride-paused-stop');
  expect(stopRideSession).toHaveBeenCalledTimes(2);
  expect(ride).toMatchObject({ isRecording: false, rideId: null });
  expect(ride.rideFinishState).not.toBeNull();
  expect([editor(), layout()]).toEqual([false, wide]);
});

/** Changes a field in the editor that is open; "Done" or the ride does the rest. */
async function resize(size: string) {
  await press('layout-field-distance');
  await press(`layout-size-${size}`);
  await press('layout-back');
}

test('Settings from a paused ride: the way there and back changes nothing of the ride', async () => {
  const back = catchBack();
  mockTheme = 'grandPrixNight';
  await start();
  act(() =>
    mockStats({ speedMs: 8, distanceM: 12_400, rideWallClockS: 1800, lastCoord: [21, 52], gpsSignal: true, elevationGainM: 120 }),
  );
  expect(all('ride-set-up-screen')).toHaveLength(0);
  await press('ride-pause-button');
  const saved = layout();
  const calls = () => [pauseRideSession, resumeRideSession, stopRideSession].map((one) => jest.mocked(one).mock.calls.length);
  const openEditor = async () => {
    await press('ride-set-up-screen');
    await press('settings-ride-layout');
    expect(all('layout-editor')).toHaveLength(1);
  };

  await press('ride-set-up-screen');
  expect(all('ride-settings-screen')).toHaveLength(1);
  // Only what is about the ride screen.
  expect(['settings-history', 'settings-gps', 'settings-ride-layout'].map((id) => all(id).length)).toEqual([0, 0, 1]);
  expect(all('settings-send-unsent')).toHaveLength(0);
  // As dark as the ride screen, from the page to the last text.
  expect(background('ride-settings-screen')).toBe(ALPINE_NIGHT_RIDE.screenFace.colors[0]);
  const texts = all('ride-settings-screen')[0]!.findAll((n) => (n.type as unknown) === 'Text');
  expect(texts.length).toBeGreaterThanOrEqual(5);
  expect(new Set(texts.map((n) => StyleSheet.flatten(n.props.style).color))).toEqual(new Set([ALPINE_NIGHT_RIDE.ink]));
  expect(statusBar()).toBe('light-content');
  expect(['profile-logout-button', 'settings-voice-cues', 'settings-language', 'settings-build'].map((id) => all(id).length)).toEqual([0, 0, 0, 0]);
  await back();
  expect(all('ride-settings-screen')).toHaveLength(0);
  expect(ride).toMatchObject({ isRecording: true, ridePaused: true, rideStopping: false, rideId: '501' });
  expect(calls()).toEqual([1, 0, 0]);

  // The editor has the values of the ride; what it saves is on the ride screen after the way back.
  await openEditor();
  expect(label('layout-field-distance')).toBe('Dystans, 12,4 km, Małe');
  expect(background('ride-layout-screen')).toBe(ALPINE_NIGHT_RIDE.screenFace.colors[0]);
  await resize('wide');
  await press('layout-done');
  expect(all('ride-settings-screen')).toHaveLength(1);
  await back();
  expect(layout()).not.toBe(saved);
  const width = () => StyleSheet.flatten(all('ride-metric-distance')[0]!.props.style).width as number;
  expect(width()).toBeGreaterThan(300);
  expect(calls()).toEqual([1, 0, 0]);

  // "Back" in the editor asks about the changes and goes one step back.
  await openEditor();
  await resize('small');
  await back();
  expect(all('layout-question')).toHaveLength(1);
  await press('layout-confirm');
  expect([all('ride-layout-screen').length, all('ride-settings-screen').length]).toEqual([0, 1]);

  // Resumed from the notification with Settings open: they stay, the way to the editor is closed.
  await act(async () => void (await ride.resume()));
  await settle();
  expect(find('settings-ride-layout').props.detail).toBe('Układ zmienisz na postoju albo na pauzie.');
  expect(find('settings-ride-layout').props.onPress).toBeUndefined();
  await back();
  expect(all('ride-set-up-screen')).toHaveLength(0);

  // The same with the editor open: finished changes are saved and the ride screen says so.
  await press('ride-pause-button');
  await openEditor();
  await resize('small');
  await act(async () => void (await ride.resume()));
  await settle();
  expect([all('ride-layout-screen').length, all('ride-settings-screen').length]).toEqual([0, 0]);
  expect(all('layout-notice')).toHaveLength(1);
  expect(width()).toBeLessThan(300);
  const small = layout();

  // STOP: at once back on the ride screen, nothing asked or saved, also when it fails.
  await press('ride-pause-button');
  await openEditor();
  await resize('wide');
  await press('layout-cancel');
  let fail: (error: Error) => void = () => undefined;
  jest.mocked(stopRideSession).mockImplementationOnce(() => new Promise((_ok, reject) => (fail = reject)));
  mockOpenRide = 'paused';
  let stopped: Promise<unknown> = Promise.resolve();
  await act(async () => void (stopped = ride.handleStopRide()));
  await settle();
  expect([all('ride-layout-screen').length, all('ride-settings-screen').length, all('ride-ending').length]).toEqual([0, 0, 1]);
  await act(async () => {
    fail(new Error('storage'));
    await stopped;
  });
  await settle();
  expect(find('ride-stop-failed')).toBeDefined();
  expect(ride).toMatchObject({ isRecording: true, ridePaused: true, rideId: '501' });
  expect(layout()).toBe(small);

  // The editor fails: the ride screen again, with the grid.
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  mockBrokenEditor = true;
  await press('ride-set-up-screen');
  await press('settings-ride-layout');
  mockBrokenEditor = false;
  expect([all('ride-layout-screen').length, all('ride-settings-screen').length, all('ride-grid').length]).toEqual([0, 0, 1]);
  expect(layout()).toBe(small);
});

test('Settings from a paused ride by day are in the day colours', async () => {
  await start();
  await press('ride-pause-button');
  await press('ride-set-up-screen');
  expect(background('ride-settings-screen')).toBe(ALPINE_DAY.bgTop);
  const colors = all('ride-settings-screen')[0]!.findAll((n) => (n.type as unknown) === 'Text').map((n) => StyleSheet.flatten(n.props.style).color);
  expect(colors).not.toContain(ALPINE_NIGHT_RIDE.ink);
  expect(statusBar()).toBe('dark-content');
});

test.each<[string, () => Promise<void>]>([
  ['the grid', async () => act(async () => void find('ride-metric-distance').props.onLongPress({}))],
  ['Settings', async () => {
    await press('ride-set-up-screen');
    await press('settings-ride-layout');
  }],
])('the account changes with the editor open from %s: nothing is saved or shown to the next one', async (_from, open) => {
  catchBack();
  await start();
  await press('ride-pause-button');
  const saved = layout();
  const stored = [...mockStore.entries()];
  await open();
  await resize('wide');
  expect(all('layout-editor')).toHaveLength(1);

  await act(async () => setUser(null));
  await settle();
  await act(async () => void (await ride.onUserSessionReady(2)));
  await act(async () => setUser({ ...USER, id: 2, username: 'next' }));
  await settle();
  expect(['layout-editor', 'layout-question', 'layout-notice', 'ride-layout-screen'].map((id) => all(id).length)).toEqual([0, 0, 0, 0]);
  expect(layout()).toBe(saved);
  expect([...mockStore.entries()]).toEqual(stored);
  // The ride of the other account was neither resumed nor ended by the screen.
  expect(resumeRideSession).not.toHaveBeenCalled();
  expect(stopRideSession).not.toHaveBeenCalled();
});

const simpleRow = () => all('settings-simple-ride')[0]!.props;
const simpleSaid = () => [simpleRow().accessibilityRole, simpleRow().accessibilityState, simpleRow().accessibilityLabel];
/** The row itself, or what reads it when it cannot be changed. */
const simpleLocked = () =>
  tree.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityState?.disabled === true).map((n) => n.props);

test('"Simple ride screen" on pause: fixed fields at once, the recording and the layout untouched', async () => {
  const back = catchBack();
  await start();
  await press('ride-pause-button');
  const saved = layout();
  const calls = () => [startRideSession, pauseRideSession, resumeRideSession, stopRideSession].map((one) => jest.mocked(one).mock.calls.length);

  await press('ride-set-up-screen');
  expect(simpleSaid()).toEqual(['switch', { checked: false }, 'Prosty ekran jazdy, Stałe pola, bez mapy. Twój układ zostaje zapisany.']);
  await press('settings-simple-ride');
  expect(simpleRow().accessibilityState).toEqual({ checked: true });
  expect(mockStore.get(SIMPLE_RIDE_STORAGE_KEY)).toBe('true');
  // The editor still opens, and says when its layout will be seen.
  await press('settings-ride-layout');
  expect(all('layout-simple-ride')[0]!.props.children).toBe('Układ zobaczysz po wyłączeniu prostego ekranu jazdy.');
  await press('layout-done');
  await back();

  // The fixed fields, with the way back to Settings; nothing to hold.
  expect([all('ride-grid').length, all('ride-grid-dots').length, all('ride-set-up-screen').length]).toEqual([0, 0, 1]);
  expect(find('ride-speed')).toBeDefined();
  expect(calls()).toEqual([1, 1, 0, 0]);
  await press('ride-paused-resume');
  expect(all('ride-grid')).toHaveLength(0);
  await press('ride-pause-button');

  await press('ride-set-up-screen');
  await press('settings-simple-ride');
  await back();
  expect(grid()).toEqual([1, 'Ekran 1 z 2']);
  expect(layout()).toBe(saved);
  expect(ride).toMatchObject({ isRecording: true, ridePaused: true, rideId: '501' });
  expect(calls()).toEqual([1, 2, 1, 0]);
});

test('"Simple ride screen" cannot be changed once the ride goes on: it says when it can', async () => {
  await start();
  await press('ride-pause-button');
  await press('ride-set-up-screen');
  expect(simpleLocked()).toEqual([]);
  // Resumed from the notification with Settings open.
  await act(async () => void (await ride.resume()));
  await settle();
  expect(simpleLocked()).toEqual([
    expect.objectContaining({
      accessibilityRole: 'switch',
      accessibilityState: { checked: false, disabled: true },
      accessibilityLabel: 'Prosty ekran jazdy, Zmienisz to przed jazdą albo na pauzie.',
    }),
  ]);
  expect(find('settings-simple-ride').props.onPress).toBeUndefined();
});

test('"Simple ride screen" set before a ride: the ride starts with the fixed fields, without the grid', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(null);
  act(() => setSimpleRide(false));
  mockStore.clear();
  mockOpenRide = null;
  await act(async () => {
    tree = TestRenderer.create(<App />);
  });
  await act(async () => void (await ride.onUserSessionReady(USER.id)));
  await settle();
  await press('home-settings');
  await press('settings-simple-ride');
  expect(mockStore.get(SIMPLE_RIDE_STORAGE_KEY)).toBe('true');
  await act(async () => void (await ride.handleStartRide('BIKE')));
  await settle();
  expect(ride).toMatchObject({ isRecording: true, rideId: '501' });
  expect(all('ride-grid')).toHaveLength(0);
});

test('"Keep the screen on with the map" is offered only when the ride screen can draw a map', async () => {
  jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(null);
  mockStore.clear();
  mockOpenRide = null;
  for (const built of [false, true]) {
    mockMapBuilt = built;
    await act(async () => {
      tree = TestRenderer.create(<App />);
    });
    await act(async () => void (await ride.onUserSessionReady(USER.id)));
    await settle();
    await press('home-settings');
    expect(all('settings-keep-screen-on')).toHaveLength(built ? 1 : 0);
    if (!built) act(() => tree.unmount());
  }
  const row = () => all('settings-keep-screen-on')[0]!.props;
  expect([row().accessibilityState, row().accessibilityLabel]).toEqual([
    { checked: true },
    'Nie wygaszaj ekranu przy mapie, Tylko na ekranie mapy. Zużywa więcej baterii.',
  ]);
  await press('settings-keep-screen-on');
  expect(row().accessibilityState).toEqual({ checked: false });
  expect(mockStore.get('map_keep_screen_on')).toBe('false');
});

test('Settings before a ride: dashes, and a failure comes back to Settings', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(null);
  act(() => setSimpleRide(false));
  mockStore.clear();
  mockOpenRide = null;
  mockTheme = 'grandPrixNight';
  const back = catchBack();
  await act(async () => {
    tree = TestRenderer.create(<App />);
  });
  await act(async () => void (await ride.onUserSessionReady(USER.id)));
  await settle();
  await press('home-settings');
  await press('settings-ride-layout');
  expect(label('layout-field-distance')).toBe('Dystans, Brak pomiaru, Małe');
  expect(background('ride-layout-screen')).toBe(ALPINE_DAY.bgTop); // Settings stay in day colours
  await back();
  expect([all('ride-layout-screen').length, all('settings-screen').length]).toEqual([0, 1]);
  mockBrokenEditor = true;
  await press('settings-ride-layout');
  mockBrokenEditor = false;
  expect([all('ride-layout-screen').length, all('settings-screen').length, all('layout-notice').length]).toEqual([0, 1, 1]);
  expect(layout()).toBeUndefined();
  expect(ride.isRecording).toBe(false);
});
