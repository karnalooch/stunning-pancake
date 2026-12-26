/**
 * START, pause, resume, a failed STOP and STOP with the rider's grid switched on (#719), also with the
 * layout editor open, through the real bridge, NavigationShell and useRideLifecycle. Only the recording service and the phone are fake.
 */
import React from 'react';
import { BackHandler, Linking } from 'react-native';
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
jest.mock('../../src/ride/rideViews', () => ({ RIDE_GRID_ENABLED: true, RIDE_MAP_ENABLED: false }));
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
jest.mock('react-native-unistyles', () => ({
  useUnistyles: () => ({ theme: { colors: {} }, rt: { themeName: 'grandPrix' } }),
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
jest.mock('../../src/services/OfflineCacheService', () => ({ OfflineCacheService: { getHistory: () => null } }));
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
  startRideSession: jest.fn(async () => 501),
  pauseRideSession: jest.fn(async () => true),
  resumeRideSession: jest.fn(async () => true),
  stopRideSession: jest.fn(),
}));

import { LegacyNavigationBridge } from '../../src/app/navigation/LegacyNavigationBridge';
import { useRideLifecycle } from '../../src/bootstrap/useRideLifecycle';
import { STOP_HOLD_MS } from '../../src/components/ride/useHoldToEnd';
import type { RideControllerNotice } from '../../src/features/ride/controller/RideController';
import { ROUTE_PATHS } from '../../src/navigation/routeContract';
import { SCREEN_LAYOUT_STORAGE_KEY } from '../../src/ride/screenLayout';
import { pauseRideSession, resumeRideSession, startRideSession, stopRideSession } from '../../src/services/rideSessionService';

const USER = { id: 1, username: 'rider', tenant_id: null };
let tree: TestRenderer.ReactTestRenderer;
let ride: ReturnType<typeof useRideLifecycle>;

function App() {
  const [notice, setNotice] = React.useState<RideControllerNotice | null>(null);
  const current = useRideLifecycle({ onEdgeMessage: setNotice });
  React.useLayoutEffect(() => {
    ride = current;
  });
  return (
    <LegacyNavigationBridge
      user={USER}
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

const layout = () => mockStore.get(SCREEN_LAYOUT_STORAGE_KEY);
/** START from its screen, with two screens of the rider's own. */
async function start() {
  jest.clearAllMocks();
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

afterEach(() => act(() => tree.unmount()));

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
  const backs: (() => unknown)[] = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, listener) => {
    const own = () => listener();
    backs.push(own);
    return { remove: () => void backs.splice(backs.indexOf(own), 1) };
  });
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
    await act(async () => expect(backs[backs.length - 1]!()).toBe(true));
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
