/**
 * Every way into the app's screens in the new look: the five tabs, the list in Settings
 * and all public links. No old screen may appear and none may be a dead end.
 */
import React from 'react';
import { Linking, Share, StatusBar, StyleSheet } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

/** Each old screen is replaced by a marker, so showing one is visible at once. */
function mockOld(name: string) {
  const { View } = jest.requireActual('react-native');
  return { [name]: () => <View testID={`old-look-${name}`} /> };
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
jest.mock('../../src/screens/VisionGalleryScreen', () => ({ VisionGalleryScreen: () => null }));
jest.mock('../../src/components/ui/EdgeStateBanner', () => mockOld('EdgeStateBanner'));
jest.mock('../../src/hooks/useBatteryPct', () => ({ useBatteryPct: () => null }));
jest.mock('../../src/services/VoiceCueService', () => ({
  VoiceCueService: { setLanguage: () => undefined, setEnabled: () => undefined, speak: async () => undefined },
}));

jest.mock('react-native-safe-area-context', () =>
  jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
let mockThemeName = 'grandPrix';
jest.mock('react-native-unistyles', () => ({
  useUnistyles: () => ({ theme: { colors: {} }, rt: { themeName: mockThemeName } }),
}));
const mockCapture = jest.fn();
jest.mock('react-native-view-shot', () => ({ captureRef: (view: unknown) => mockCapture(view) }));
const mockShareFile = jest.fn();
let mockSharingAvailable = true;
jest.mock('expo-sharing', () => ({
  isAvailableAsync: async () => mockSharingAvailable,
  shareAsync: (uri: string) => mockShareFile(uri),
}));
jest.mock('../../src/theme/useAlpineFonts', () => ({ useAlpineFonts: () => undefined }));
jest.mock('../../src/components/DevEnvironmentBanner', () => ({ DevEnvironmentBanner: () => null }));
jest.mock('../../src/components/RideMapView', () => {
  const { createElement } = jest.requireActual('react');
  const { MapSourcesButton } = jest.requireActual('../../src/components/MapSourcesButton');
  const { MapGate } = jest.requireActual('../../src/components/MapGate');
  return { RideMapView: () => createElement(MapGate, null, createElement(MapSourcesButton)) };
});
let mockRoute: [number, number][] = [];
jest.mock('../../src/hooks/useMotionPolicy', () => ({ useMotionPolicy: () => ({ allowSpriteAnim: false }) }));
jest.mock('../../src/hooks/usePlatformNotices', () => ({
  usePlatformNotices: () => ({ notice: null, dismiss: () => undefined }),
}));
const mockShareData = jest.fn(async (_id: number) => ({ type: 'BIKE', distance_km: 12.4, avg_speed: 16, date: 'x' }));
const mockRide = {
  id: 7, type: 'BIKE', distance: 12400, duration: 2730, start_time: '2026-07-01T08:00:00Z', is_verified: true,
};
const mockRefresh = jest.fn(async () => undefined);
jest.mock('../../src/hooks/useRiderStats', () => ({
  useRiderStats: () => ({
    items: [mockRide], latest: mockRide, loading: false, offline: false, error: false, refresh: mockRefresh,
  }),
}));
jest.mock('../../src/services/accountApi', () => ({ AccountService: { getDeletionRequest: async () => null } }));
jest.mock('../../src/services/api', () => ({
  PrivacyService: { getZones: async () => [] },
  ActivityService: { getDetail: async () => ({ ...mockRide, route_coords: mockRoute }), getHistory: async () => [{ ...mockRide, id: 3, start_time: '2026-06-01T08:00:00Z' }, mockRide], getShareData: (id: number) => mockShareData(id) },
}));
jest.mock('../../src/services/OfflineCacheService', () => ({ OfflineCacheService: { currentOwner: () => ({ owner: 1, epoch: 0 }), historyAfter: async () => null } }));
jest.mock('../../src/services/HapticService', () => ({ HapticService: { trigger: () => undefined, medium: () => undefined, success: () => undefined, heavy: () => undefined } }));
jest.mock('../../src/services/GpsSyncManager', () => ({
  getGpsSyncStatus: () => ({ pendingPoints: 3, ingestPaused: false, pauseUntil: 0 }),
  isRideTrackingActive: () => false,
  getOpenRideState: () => null,
  hasRideWaitingToBeSent: () => true,
  isRideWaitingToBeSent: () => true,
  lastMomentOfWaitingRides: () => 1,
  countRidesWaitingToBeSent: () => 1,
  getOpenRideId: () => null,
  isTrackingRecoveryPending: () => true,
}));
jest.mock('expo-location', () => ({
  getLastKnownPositionAsync: async () => null,
  getForegroundPermissionsAsync: async () => ({ status: 'granted' }),
  getBackgroundPermissionsAsync: async () => ({ status: 'denied' }),
  hasStartedLocationUpdatesAsync: async () => false,
}));

// No ride: what a ride does to these maps is in `mapsDuringRide.test.tsx`.
jest.mock('../../src/map/useRideHoldsMaps', () => ({ useRideHoldsMaps: () => false }));
import { NavigationShell } from '../../src/bootstrap/NavigationShell';
import * as brightness from '../../src/components/ride/brightness/useRideBrightness';
import { ROUTE_PATHS } from '../../src/navigation/routeContract';
import { usePresentation } from '../../src/presentation/usePresentation';
import { setMapsOn } from '../../src/map/mapsSwitch';
import { useI18n } from '../../src/i18n/useI18n';
import { RideAlpine } from '../../src/screens/alpine/RideAlpine';

type Props = React.ComponentProps<typeof NavigationShell>;

let tree: TestRenderer.ReactTestRenderer;
const settle = () =>
  act(async () => {
    for (let i = 0; i < 20; i += 1) await new Promise((r) => setImmediate(r));
  });

async function open(url: string | null, overrides: Partial<Props> = {}) {
  jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(url);
  const props = {
    user: { id: 1, username: 'rider', tenant_id: null },
    openOnRide: false,
    isRecording: false,
    ridePaused: false,
    liveSpeed: 5,
    liveDistanceKm: 1.25,
    liveElevationGainM: 0,
    liveElapsedS: 0,
    liveCoord: null,
    gpsSignal: false,
    gpsRecoveryVisible: false,
    unsentPoints: 0,
    gpsRecoveryBusy: false,
    rideFinishState: null,
    startRideError: null,
    rideEdgeMessage: null,
    onLogout: jest.fn(),
    onGpsRecoveryPress: jest.fn(),
    clearStartRideError: jest.fn(),
    clearRideEdgeMessage: jest.fn(),
    setRideEdgeMessage: jest.fn(),
    setRideFinishState: jest.fn(),
    onPauseRide: jest.fn(),
    onResumeRide: jest.fn(),
    onStartRide: jest.fn(async () => true),
    onStopRide: jest.fn(),
    ...overrides,
  } as Props;
  await act(async () => {
    tree = TestRenderer.create(<NavigationShell {...props} />);
  });
  await settle();
  return props;
}

const has = (testID: string) => tree.root.findAllByProps({ testID }).length > 0;
/** The control in front: earlier screens stay mounted underneath. */
const last = (match: (props: Record<string, unknown>) => boolean) => {
  const found = tree.root.findAll((n) => typeof n.props.onPress === 'function' && match(n.props));
  if (!found.length) throw new Error('not on the screen');
  return found[found.length - 1]!;
};
async function press(match: string | ((props: Record<string, unknown>) => boolean)) {
  const target = last(typeof match === 'string' ? (p) => p.testID === match : match);
  await act(async () => void target.props.onPress());
  await settle();
}
const pressBack = (label = 'Wróć') => press((p) => p.accessibilityLabel === label);
const oldLook = () => [
  ...new Set(
    tree.root
      .findAll((n) => typeof n.props.testID === 'string' && n.props.testID.startsWith('old-look-'))
      .map((n) => n.props.testID as string),
  ),
];

afterEach(() => {
  act(() => tree.unmount());
  usePresentation.setState({ presentation: 'alpine' });
  useI18n.getState().setLocale('pl');
});

test('Today reads the history by itself when the server confirms an account that was shown without it (#673)', async () => {
  // Opened without coverage: only the id of the remembered account is known.
  const props = await open(null, { user: { id: 1, tenant_id: null } as Props['user'] });
  expect(has('today-screen')).toBe(true);
  const before = mockRefresh.mock.calls.length;
  await act(async () => {
    tree.update(<NavigationShell {...props} user={{ id: 1, username: 'rider', tenant_id: null } as Props['user']} />);
  });
  await settle();
  expect(mockRefresh.mock.calls.length).toBe(before + 1);
});

test('Today and all five tabs', async () => {
  await open(null);
  expect(has('today-screen')).toBe(true);
  for (const [tab, screen] of [
    ['discover', 'discover-screen'],
    ['club', 'club-screen'],
    ['you', 'you-screen'],
  ] as const) {
    await press(`tab-${tab}`);
    expect(last((p) => p.testID === `tab-${tab}`).props.accessibilityState).toEqual({ selected: true });
    expect(has(screen)).toBe(true);
  }
  await press('tab-start-ride');
  expect(has('start-ride-screen')).toBe(true);
  await press('tab-today');
  expect(oldLook()).toEqual([]);
});

test('everything needed for rides is in Settings, one tap from Today', async () => {
  const props = await open(null);
  await press('home-settings');
  expect(has('settings-screen')).toBe(true);

  await press('settings-history');
  await press('training-activity-7');
  expect(has('activity-detail-distance')).toBe(true);
  await pressBack();
  await pressBack();

  await press('settings-gps');
  expect(has('gps-notifications-row')).toBe(true);
  await press('gps-send-unsent');
  expect(props.onGpsRecoveryPress).toHaveBeenCalledTimes(1);
  await pressBack();

  await press('settings-send-unsent');
  expect(props.onGpsRecoveryPress).toHaveBeenCalledTimes(2);
  await press('profile-logout-button');
  expect(props.onLogout).not.toHaveBeenCalled();
  await press('logout-confirm');
  expect(props.onLogout).toHaveBeenCalledTimes(1);
  expect(oldLook()).toEqual([]);
});

test('the configurable ride screen is on: Settings and a paused ride lead to it (#719)', async () => {
  await open(null);
  await press('home-settings');
  expect(has('settings-gps')).toBe(true);
  expect(has('settings-ride-layout')).toBe(true);
  expect(has('settings-simple-ride')).toBe(true);
  act(() => tree.unmount());
  await open(null, { openOnRide: true, isRecording: true, ridePaused: true, rideId: '501' });
  expect(has('ride-paused-screen')).toBe(true);
  expect(has('ride-grid')).toBe(true);
  // With the map there is a second screen, so the dots show.
  expect(has('ride-grid-dots')).toBe(true);
  await press('ride-set-up-screen');
  expect(has('ride-settings-screen')).toBe(true);
  expect(has('settings-ride-layout')).toBe(true);
  expect(has('settings-simple-ride')).toBe(true);
  // Only the part about rides: no account, history or GPS from a ride.
  expect(has('settings-history')).toBe(false);
  expect(has('settings-gps')).toBe(false);
});

test('a screen in preparation leads to Settings', async () => {
  await open(`fourvelo://${ROUTE_PATHS.clubs}`);
  await press('in-preparation-settings');
  expect(has('settings-screen')).toBe(true);
});

test('You leads to the history and to Settings', async () => {
  await open(null);
  await press('tab-you');
  await press('you-history');
  expect(has('training-activity-7')).toBe(true);
  await pressBack();
  await press('you-screen-settings');
  expect(has('settings-screen')).toBe(true);
  expect(oldLook()).toEqual([]);
});

const STACK_LINKS = [
  'settings', 'trainingLog', 'gpsDiagnostics', 'clubs', 'segments', 'exploreMap',
  'marketplace', 'activityDetail', 'performanceTrends', 'globalLeaderboard',
] as const;
const TAB_LINKS = ['today', 'discover', 'startRide', 'club', 'you'] as const;

test.each(STACK_LINKS)('link %s: new look and a way back to Today', async (route) => {
  await open(`fourvelo://${ROUTE_PATHS[route].replace(':activityId', '7')}`);
  expect(has('today-screen')).toBe(false); // the link did open its own screen
  expect(oldLook()).toEqual([]);
  await pressBack();
  expect(has('today-screen')).toBe(true);
  expect(oldLook()).toEqual([]);
});

test.each(TAB_LINKS)('link %s opens its tab in the new look', async (route) => {
  await open(`fourvelo://${ROUTE_PATHS[route]}`);
  const tab = { today: 'today', discover: 'discover', startRide: 'start-ride', club: 'club', you: 'you' }[route];
  expect(last((p) => p.testID === `tab-${tab}`).props.accessibilityState).toEqual({ selected: true });
  expect(oldLook()).toEqual([]);
});

test('no public link is left out of this test', () => {
  const covered: string[] = [...STACK_LINKS, ...TAB_LINKS, 'tracking'];
  // Vision Gallery: not in production builds.
  expect(Object.keys(ROUTE_PATHS).filter((r) => !covered.includes(r))).toEqual(['visionGallery']);
});

const RIDE_LINK = `fourvelo://${ROUTE_PATHS.tracking}`;

test.each([
  ['pl', 'Licencje czcionek', 'Wróć'],
  ['en', 'Font licences', 'Back'],
] as const)('Settings, font licences and back (%s, #529)', async (locale, title, back) => {
  act(() => useI18n.getState().setLocale(locale));
  await open(`fourvelo://${ROUTE_PATHS.settings}`);
  await press('settings-font-licences');
  expect(has('font-licences-screen')).toBe(true);
  const shown = tree.root.findAllByType('Text' as never).map((n) => [n.props.children].flat().join(''));
  for (const words of [title, 'VT323', 'PREAMBLE', 'This license becomes null and void if any of the above conditions are not met.'])
    expect(shown).toContain(words);
  expect(oldLook()).toEqual([]);
  await pressBack(back);
  expect(has('settings-screen')).toBe(true);
  expect(has('font-licences-screen')).toBe(false);
});

test.each([
  ['pl', 'Źródła i licencja mapy', 'Wróć'],
  ['en', 'Map sources and licence', 'Back'],
] as const)('Settings, sources of the map and back (%s)', async (locale, title, back) => {
  act(() => useI18n.getState().setLocale(locale));
  await open(`fourvelo://${ROUTE_PATHS.settings}`);
  await press('settings-map-licence');
  expect(has('map-licence-screen')).toBe(true);
  const shown = tree.root.findAllByType('Text' as never).map((n) => [n.props.children].flat().join(''));
  for (const words of [title, '© OpenMapTiles', '© OpenStreetMap', 'Mapbox Open Styles are copyright (c) 2014, Mapbox, all rights reserved.'])
    expect(shown).toContain(words);
  const link = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  await press('map-source-OpenStreetMap');
  expect(link).toHaveBeenCalledWith('https://www.openstreetmap.org/copyright');
  link.mockRestore();
  expect(oldLook()).toEqual([]);
  await pressBack(back);
  expect(has('settings-screen')).toBe(true);
});

test('Settings, privacy and contact, and back', async () => {
  await open(`fourvelo://${ROUTE_PATHS.settings}`);
  await press('settings-privacy');
  expect(has('privacy-screen')).toBe(true);
  expect(oldLook()).toEqual([]);
  await pressBack();
  expect(has('settings-screen')).toBe(true);
});

test.each([
  ['settings-password', 'change-password-screen'],
  ['settings-zones', 'zones-screen'],
  ['settings-delete-account', 'delete-account-screen'],
])('Settings, %s and back; not during a ride', async (row, screen) => {
  await open(`fourvelo://${ROUTE_PATHS.settings}`);
  await press(row);
  expect(has(screen)).toBe(true);
  expect(oldLook()).toEqual([]);
  await pressBack();
  expect(has('settings-screen')).toBe(true);
  act(() => tree.unmount());
  await open(`fourvelo://${ROUTE_PATHS.settings}`, { isRecording: true });
  expect(has(row)).toBe(true);
  expect(() => last((p) => p.testID === row)).toThrow('not on the screen');
});

test.each([
  ['pl', 'Licencje open source', 'Wróć'],
  ['en', 'Open source licences', 'Back'],
] as const)('Settings, open source licences, one of them and back (%s)', async (locale, title, back) => {
  act(() => useI18n.getState().setLocale(locale));
  await open(`fourvelo://${ROUTE_PATHS.settings}`);
  await press('settings-licences');
  expect(has('licences-screen')).toBe(true);
  const shown = () => tree.root.findAllByType('Text' as never).map((n) => [n.props.children].flat().join(''));
  // Every entry with its version and licence, as a button a screen reader can name.
  for (const words of [title, 'react', '19.0.0 · MIT', 'some-library', '2.1.0 · Apache-2.0', 'Instrument Sans font', 'OFL-1.1'])
    expect(shown()).toContain(words);
  const row = tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'licence-1')[0]!;
  expect(row.props.accessibilityLabel).toBe('some-library, 2.1.0 · Apache-2.0');
  await press('licence-1');
  // The whole of both texts of it, paragraph by paragraph.
  for (const words of ['some-library', 'Apache License', 'TERMS AND CONDITIONS', 'NOTICE\nThis product includes work of Someone.'])
    expect(shown()).toContain(words);
  expect(shown()).not.toContain('Permission is hereby granted.');
  expect(oldLook()).toEqual([]);
  await pressBack(back);
  expect(has('licences-screen')).toBe(true);
  expect(has('licence-screen')).toBe(false);
  await pressBack(back);
  expect(has('settings-screen')).toBe(true);
});

test('a tap on the sources written on a map opens their links, and back returns to the map', async () => {
  mockRoute = [[1, 1], [1.01, 1.01]];
  act(() => {
    useI18n.getState().setLocale('pl');
    setMapsOn(true);
  });
  await open(`fourvelo://${ROUTE_PATHS.discover}`);
  await press('map-sources');
  expect(has('map-licence-screen')).toBe(true);
  // The tab stays under the open screen, but its map does not (#719).
  expect([has('discover-map'), has('map-sources')]).toEqual([true, false]);
  expect(has('map-source-OpenMapTiles')).toBe(true);
  await pressBack('Wróć');
  expect(has('map-licence-screen')).toBe(false);
  expect(has('discover-screen')).toBe(true);
  expect(has('map-sources')).toBe(true);
  mockRoute = [];
});

test('the ride screen knows that a part of the ride was not recorded (#565)', async () => {
  const average = () => tree.root.findAllByProps({ testID: 'ride-metric-average' })[0]!.props.accessibilityLabel;
  const props = await open(RIDE_LINK, { isRecording: true, unrecordedKm: 0.7, liveElapsedS: 600, liveCoord: [21, 52] });
  expect(average()).toContain('nieznana');
  await act(async () => tree.update(<NavigationShell {...props} unrecordedS={300} />));
  expect(average()).toContain('15,0 km/h');
  await act(async () => tree.update(<NavigationShell {...props} unrecordedKm={0} />));
  expect(average()).toContain('7,5 km/h');
});

test('the ride screen leaves standing out of the average (item 141)', async () => {
  const average = () => tree.root.findAllByProps({ testID: 'ride-metric-average' })[0]!.props.accessibilityLabel;
  const props = await open(RIDE_LINK, { isRecording: true, liveElapsedS: 600, liveCoord: [21, 52] });
  expect(average()).toContain('7,5 km/h');
  await act(async () => tree.update(<NavigationShell {...props} stoppedS={300} />));
  expect(average()).toContain('15,0 km/h');
});

test('link to the ride without a ride: it says so and leads back, nothing to pause or end', async () => {
  await open(RIDE_LINK);
  expect(has('ride-none')).toBe(true);
  expect([has('ride-pause-button'), has('ride-stop-button')]).toEqual([false, false]);
  expect(has('tab-today')).toBe(true);
  await press('ride-none-back');
  expect(has('today-screen')).toBe(true);
  expect(oldLook()).toEqual([]);
});

test.each([
  ['riding', false, 'ride-pause-button'],
  ['paused', true, 'ride-paused-resume'],
])('link to the ride while %s: the new ride screen without the bottom bar', async (_n, ridePaused, button) => {
  await open(RIDE_LINK, { isRecording: true, ridePaused });
  expect(has('active-ride-screen')).toBe(true);
  expect(has(button)).toBe(true);
  expect(has('tab-today')).toBe(false);
  expect(oldLook()).toEqual([]);
});

test.each([
  ['grandPrix', false],
  ['grandPrixNight', true],
])('the ride screen follows the day and night of the app (%s)', async (theme, night) => {
  mockThemeName = theme;
  await open(RIDE_LINK, { isRecording: true, rideId: '601', liveElevationGainM: 12 });
  mockThemeName = 'grandPrix';
  expect(tree.root.findByType(RideAlpine).props).toMatchObject({ night, rideId: '601', liveElevationGainM: 12 });
});

test('a ride in progress: Today leads back to it', async () => {
  await open(null, { isRecording: true });
  expect(has('home-open-start-ride')).toBe(false);
  await press('home-go-to-ride');
  expect(has('active-ride-screen')).toBe(true);
  expect(oldLook()).toEqual([]);
});

test('the summary shows a message (sharing failed) in the new look and leads to Today', async () => {
  const props = await open(null);
  const ended: Partial<Props> = {
    rideFinishState: {
      kind: 'durable-success',
      summary: { distanceKm: 12.4, elapsedS: 1800, elevationGainM: 90 },
    },
    rideEdgeMessage: { title: 'Nie udało się przygotować udostępnienia', message: 'x', variant: 'error' },
  };
  await act(async () => tree.update(<NavigationShell {...props} {...ended} />));
  await settle();
  expect(has('ride-summary-durable-success')).toBe(true);
  expect(has('ride-summary-message')).toBe(true);
  expect(oldLook()).toEqual([]);
  await press('ride-summary-back-home');
  expect(props.setRideFinishState).toHaveBeenCalledWith(null);
  expect(has('ride-summary-screen')).toBe(false);
  expect(oldLook()).toEqual([]);
});

test('STOP: the ride being ended stays until the summary covers it, "no ride" does not flash (#658)', async () => {
  const links = jest.spyOn(Linking, 'addEventListener');
  const props = await open(RIDE_LINK, { isRecording: true, liveElapsedS: 600 });
  await act(async () => tree.update(<NavigationShell {...props} rideStopping />));
  const ended: Partial<Props> = {
    isRecording: false,
    liveElapsedS: 0,
    rideFinishState: {
      kind: 'pending-finalization', pendingUpload: 3, summary: { distanceKm: 12.4, elapsedS: 600, elevationGainM: 90 },
    },
  };
  // Drawn at once, before the effect that opens the summary, and under the summary sliding in.
  act(() => {
    tree.update(<NavigationShell {...props} {...ended} />);
  });
  expect([has('ride-none'), has('active-ride-screen')]).toEqual([false, true]);
  await settle();
  expect([has('ride-none'), has('active-ride-screen')]).toEqual([false, true]);
  expect(has('ride-summary-pending-finalization')).toBe(true);
  await press('ride-summary-back-home');
  expect(has('today-screen')).toBe(true);
  // Opened again without a ride: now it says so.
  await act(async () => links.mock.calls.forEach(([, follow]) => follow({ url: RIDE_LINK })));
  await settle();
  expect(has('ride-none')).toBe(true);
});

test('after a gap the summary leads to the GPS check and Back returns to it (#511)', async () => {
  const props = await open(null);
  const ended: Partial<Props> = {
    rideFinishState: {
      kind: 'durable-success',
      summary: { distanceKm: 12.4, unrecordedKm: 0.7, elapsedS: 1800, elevationGainM: 90 },
    },
  };
  await act(async () => tree.update(<NavigationShell {...props} {...ended} />));
  await settle();
  await press('ride-summary-check-gps');
  expect(has('gps-screen')).toBe(true);
  await pressBack();
  expect(has('gps-screen')).toBe(false);
  expect(has('ride-summary-gap-hint')).toBe(true);
});

describe('sharing from the summary', () => {
  const FAILED = 'Nie udało się przygotować udostępnienia';
  const ended: Partial<Props> = {
    rideFinishState: { kind: 'durable-success', summary: { distanceKm: 12.4, elapsedS: 1800, elevationGainM: 90 } },
  };
  const summary = async () => {
    const props = await open(null);
    await act(async () => tree.update(<NavigationShell {...props} {...ended} />));
    await settle();
    return props;
  };
  beforeEach(() => {
    mockCapture.mockReset().mockResolvedValue('file:///ride.png');
    mockShareFile.mockReset();
  });

  test('photographs a view Android keeps, of the newest ride', async () => {
    const props = await summary();
    await press('ride-summary-share');
    // A collapsable view does not exist on Android: "No view found with reactTag".
    expect(mockCapture.mock.calls[0][0].props.collapsable).toBe(false);
    expect(mockShareData).toHaveBeenLastCalledWith(7);
    expect(mockShareFile).toHaveBeenCalledWith('file:///ride.png');
    expect(props.setRideEdgeMessage).not.toHaveBeenCalled();
  });

  test('without a picture the text says the server average has the stops in it (item 141)', async () => {
    mockSharingAvailable = false;
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
    await summary();
    await press('ride-summary-share');
    expect(share).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining('Śr. z postojami: 16 km/h') }));
    share.mockRestore();
    mockSharingAvailable = true;
  });

  test('a failure is said on the summary and ends with it', async () => {
    mockCapture.mockRejectedValue(new Error('x'));
    const props = await summary();
    await press('ride-summary-share');
    const said = { title: FAILED, message: FAILED, variant: 'error' as const };
    expect(props.setRideEdgeMessage).toHaveBeenCalledWith(said);
    await act(async () => tree.update(<NavigationShell {...props} {...ended} rideEdgeMessage={said} />));
    expect(props.clearRideEdgeMessage).not.toHaveBeenCalled();
    await press('ride-summary-back-home');
    expect(props.clearRideEdgeMessage).toHaveBeenCalledTimes(1);
  });

  test('a failure after leaving the summary is not said on Today', async () => {
    let fail!: (e: Error) => void;
    mockCapture.mockReturnValue(new Promise((_ok, reject) => (fail = reject)));
    const props = await summary();
    await press('ride-summary-share');
    await press('ride-summary-back-home');
    await act(async () => fail(new Error('x')));
    expect(props.setRideEdgeMessage).not.toHaveBeenCalled();
  });

  test('another message stays for Today', async () => {
    const props = await summary();
    const other = { title: 'Inny', message: 'x', variant: 'warning' as const };
    await act(async () => tree.update(<NavigationShell {...props} {...ended} rideEdgeMessage={other} />));
    await press('ride-summary-back-home');
    expect(props.clearRideEdgeMessage).not.toHaveBeenCalled();
  });
});

test('status bar: dark on the light screens, light only on the night ride screen', async () => {
  const icons = () => tree.root.findAllByType(StatusBar).map((bar) => bar.props.barStyle);
  await open(null, { isRecording: true });
  expect(icons()).toEqual(['dark-content']);
  act(() => tree.unmount());
  mockThemeName = 'grandPrixNight';
  await open(null);
  await press('tab-start-ride');
  expect(icons()).toEqual(['dark-content']);
  act(() => tree.unmount());
  await open(RIDE_LINK);
  expect(icons().sort()).toEqual(['dark-content', 'light-content']);
  await press('ride-none-back');
  mockThemeName = 'grandPrix';
  expect(icons()).toEqual(['dark-content']);
});

test.each(['tab-today', 'tab-start-ride'])('unsent ride data: %s offers to send it', async (tab) => {
  const props = await open(null, { gpsRecoveryVisible: true });
  await press(tab);
  await press('gps-recovery');
  expect(props.onGpsRecoveryPress).toHaveBeenCalledTimes(1);
});

describe('START touched just as an earlier ride is being sent (#828)', () => {
  /** All that decides where START stands: what is drawn above it on its screen, without opacity. */
  const aboveStart = () => {
    const drawn = tree.root.findAll((n) => typeof n.type === 'string');
    const at = (testID: string) => drawn.findIndex((n) => n.props.testID === testID);
    const [from, to] = [at('start-ride-screen'), at('start-ride-primary')];
    expect([from >= 0, to > from]).toEqual([true, true]);
    return drawn.slice(from, to).map((n) => {
      const { opacity: _opacity, ...style } = (StyleSheet.flatten(n.props.style) ?? {}) as Record<string, unknown>;
      return { type: n.type, style, text: n.children.filter((child) => typeof child === 'string') };
    });
  };
  const update = (props: Props) => act(async () => tree.update(<NavigationShell {...props} />));

  test('it is sent: START stays under the finger, starts the ride, and the empty place is no button', async () => {
    const props = await open(null, { gpsRecoveryVisible: true });
    await press('tab-start-ride');
    const before = aboveStart();
    await update({ ...props, gpsRecoveryVisible: false });
    expect(aboveStart()).toEqual(before);
    const hidden = tree.root.findAll(
      (n) => (n.type as unknown) === 'View' && n.props.pointerEvents === 'none' && n.findAllByProps({ testID: 'gps-recovery' }).length > 0,
    );
    expect(hidden).toHaveLength(1);
    expect(hidden[0]!.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(StyleSheet.flatten(hidden[0]!.props.style).opacity).toBe(0);
    await press('start-ride-primary');
    expect(props.onStartRide).toHaveBeenCalledTimes(1);

    await press('tab-today');
    await press('tab-start-ride');
    expect(has('gps-recovery')).toBe(false);
  });

  test('it turns out to wait: START does not move either, the next visit says it', async () => {
    const props = await open(null);
    await press('tab-start-ride');
    const before = aboveStart();
    await update({ ...props, gpsRecoveryVisible: true });
    expect(aboveStart()).toEqual(before);
    await press('tab-today');
    await press('tab-start-ride');
    expect(last((p) => p.testID === 'gps-recovery').props.disabled).toBe(false);
  });

  const FAILED = { title: 'Część danych GPS nadal czeka', message: 'Dane jazdy są bezpieczne w telefonie.', variant: 'warning' } as const;
  const SENT = { title: 'Punkty GPS wysłane', message: 'Punkty GPS wysłane', variant: 'success' } as const;
  // The ride goes out first, or together with the answer; an earlier try may have failed.
  test.each([
    ['', null, true],
    [' with the ride', null, false],
    [' after a try that failed', FAILED, true],
  ] as const)('"Send now" worked: the answer%s takes the very place of what stood there', async (_name, earlier, sentFirst) => {
    const waiting = { gpsRecoveryVisible: true, rideEdgeMessage: earlier };
    const props = await open(null, waiting);
    await press('tab-start-ride');
    const notices = () =>
      tree.root.findAll((n) => (n.type as unknown) === 'View' && n.props.testID === 'start-ride-notices')[0]!;
    const layOut = (height: number) =>
      act(async () => notices().props.onLayout?.({ nativeEvent: { layout: { height } } }));
    await layOut(300);
    if (sentFirst) await update({ ...props, gpsRecoveryVisible: false });
    await update({ ...props, gpsRecoveryVisible: false, rideEdgeMessage: SENT });
    await layOut(142); // the answer alone is lower; that must not count
    expect(StyleSheet.flatten(notices().props.style)).toEqual({ minHeight: 300 });
    expect(notices().findAllByProps({ testID: 'gps-recovery' })).toEqual([]);
    expect(notices().findAllByProps({ testID: 'start-ride-edge-message' }).length).toBeGreaterThan(0);
    await press('start-ride-primary');
    expect(props.onStartRide).toHaveBeenCalledTimes(1);
  });
});

test('nothing unsent: no such message', async () => {
  await open(null);
  await press('tab-start-ride');
  expect(has('gps-recovery')).toBe(false);
});

test('the old look, with the build flag only, keeps its own screens', async () => {
  usePresentation.setState({ presentation: 'legacy' });
  await open(null);
  expect(oldLook()).toEqual(expect.arrayContaining(['old-look-RideDashboardScreen', 'old-look-ProductTabBar']));
});

test('a ride that ends takes its brightness choice with it (#704)', async () => {
  const forget = jest.spyOn(brightness, 'forgetRideBrightness');
  const props = await open(RIDE_LINK, { isRecording: true });
  forget.mockClear();
  await act(async () => tree.update(<NavigationShell {...props} ridePaused liveElapsedS={60} />));
  expect(forget).not.toHaveBeenCalled(); // a pause is the same ride
  await act(async () => tree.update(<NavigationShell {...props} isRecording={false} />));
  expect(forget).toHaveBeenCalled();
});
