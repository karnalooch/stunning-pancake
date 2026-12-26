/**
 * The whole way a new rider takes on a fresh install: welcome -> sign-in ->
 * onboarding -> Today -> START -> ride screen. Screens, navigation, session and API
 * client are the real ones; native modules, the server and the GPS recorder (covered
 * by its own tests) are replaced.
 */
import React from 'react';
import { StyleSheet } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';

// The whole app is loaded inside the first test; on a cold transform cache that is slow.
jest.setTimeout(30_000);

jest.mock('react-native-unistyles', () => {
  const { grandPrixTheme } = jest.requireActual('../../src/theme/grandPrix');
  return {
    StyleSheet: {
      create: (s: unknown) => (typeof s === 'function' ? s(grandPrixTheme, {}) : s),
      configure: () => undefined,
    },
    useUnistyles: () => ({ theme: grandPrixTheme }),
    UnistylesRuntime: { setTheme: () => undefined },
  };
});
jest.mock('react-native-safe-area-context', () =>
  jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: (c: unknown) => c },
    useSharedValue: (value: unknown) => ({ value }),
    useAnimatedStyle: () => ({}),
    useReducedMotion: () => true,
    withTiming: (v: unknown) => v,
    withRepeat: (v: unknown) => v,
    withSequence: (v: unknown) => v,
    withSpring: (v: unknown) => v,
    cancelAnimation: () => undefined,
    Easing: { linear: 0, ease: 0, inOut: () => 0, out: () => 0, quad: 0, cubic: 0 },
    FadeIn: {},
    FadeOut: {},
    SlideInRight: {},
  };
});
jest.mock('@maplibre/maplibre-react-native', () => ({
  Map: 'Map', Camera: 'Camera', GeoJSONSource: 'GeoJSONSource', Layer: 'Layer', Marker: 'Marker',
}));
jest.mock('react-native-view-shot', () => ({ captureRef: async () => '' }));
jest.mock('expo-battery', () => ({
  getBatteryLevelAsync: async () => 0.02,
  addBatteryLevelListener: () => ({ remove: () => undefined }),
}));
jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: async () => ({ status: 'undetermined' }),
  requestForegroundPermissionsAsync: async () => ({ status: 'granted' }),
  requestBackgroundPermissionsAsync: async () => ({ status: 'granted' }),
  getLastKnownPositionAsync: async () => null,
}));
jest.mock('@expo-google-fonts/press-start-2p', () => ({ useFonts: () => [true] }));
jest.mock('@expo-google-fonts/silkscreen', () => ({}));
jest.mock('@expo-google-fonts/vt323', () => ({}));
jest.mock('../../src/theme/useAlpineFonts', () => ({ useAlpineFonts: () => undefined }));
jest.mock('../../src/services/VoiceCueService', () => ({
  VoiceCueService: { setLanguage: () => undefined, setEnabled: () => undefined, speak: async () => undefined },
}));
jest.mock('../../src/services/FirebaseService', () => ({
  initFirebase: () => undefined,
  firebaseCapture: () => undefined,
  // The frame budget monitor reports here when the machine is late.
  setAnalyticsEvent: () => undefined,
}));
jest.mock('../../src/services/PushNotificationService', () => ({
  registerDevicePushToken: async () => undefined,
}));
jest.mock('../../src/services/apiBaseUrl', () => ({ API_BASE_URL: 'https://api.test' }));
jest.mock('../../src/services/GpsSyncManager', () => ({
  hasUnfinishedRideOf: async () => false,
  isTrackingRecoveryPending: () => false,
  recoverGpsDataOnLaunch: async () => ({
    pendingBuffer: 0, outboxCount: 0, pendingSession: false, pendingFinalization: null,
  }),
  startGpsBackgroundSync: () => undefined,
  subscribeGpsDelivered: () => () => undefined,
  hasRideWaitingToBeSent: () => mockWaiting,
  isRideWaitingToBeSent: () => mockWaiting,
  lastMomentOfWaitingRides: () => (mockWaiting ? 1 : null),
  getOpenRideState: () => mockOpenRide,
  setActiveGpsOwner: jest.requireActual('../../src/services/gpsOwner').setActiveGpsOwner,
  lockGpsOwner: jest.requireActual('../../src/services/gpsOwner').lockGpsOwner,
}));
let mockWaiting = false;
let mockOpenRide: 'active' | null = null;
let mockStats: (stats: object) => void = () => undefined;
jest.mock('../../src/services/rideSessionService', () => ({
  getRideGpsManager: () => ({
    setUpdateCallback: (cb: typeof mockStats) => (mockStats = cb),
    startStatsUpdates: () => undefined,
  }),
  restoreRideSessionIfNeeded: async () => null,
  startRideSession: jest.fn(async () => 501),
  pauseRideSession: jest.fn(async () => true),
  resumeRideSession: jest.fn(async () => true),
  stopRideSession: jest.fn(async () => ({ finalized: false, pendingUpload: 3 })),
}));

// A phone updated from a version with the look switch, set to the old look.
jest.mock('../../src/presentation/usePresentation', () => {
  jest
    .requireActual('../../src/services/mmkvStorage')
    .createAppMmkv()
    .set('presentation-mode', 'legacy');
  return jest.requireActual('../../src/presentation/usePresentation');
});

import { AppRoot } from '../../src/app/AppRoot';
import { AlpineRideActions } from '../../src/components/ride/alpine/AlpineRideActions';
import { RideActionBar } from '../../src/components/ride/RideActionBar';
import { usePresentation } from '../../src/presentation/usePresentation';
import { ActiveRideHUDScreen } from '../../src/screens/ActiveRideHUDScreen';
import { RideSummaryScreen } from '../../src/screens/RideSummaryScreen';
import { StartRideScreen } from '../../src/screens/StartRideScreen';
import { RideAlpine } from '../../src/screens/alpine/RideAlpine';
import { RideSummaryAlpine } from '../../src/screens/alpine/RideSummaryAlpine';
import { StartAlpine } from '../../src/screens/alpine/StartAlpine';
import { clearSession } from '../../src/services/authSession';
import { createAppMmkv } from '../../src/services/mmkvStorage';
import { pauseRideSession, resumeRideSession, startRideSession, stopRideSession } from '../../src/services/rideSessionService';
import { DELIVERY_CHECK_MS } from '../../src/features/ride/useRideDelivered';
import { AlpineTabBar } from '../../src/navigation/AlpineTabBar';
import { ProductTabBar } from '../../src/navigation/ProductTabBar';
import { ALPINE_FONT_FAMILY } from '../../src/theme/alpineIvory';

const NEW_FONTS: string[] = Object.values(ALPINE_FONT_FAMILY);
const USER = { id: 7, username: 'rider', tenant_id: null };
const CITY = { id: 'c1', name: 'Testowo' };

async function server(config: InternalAxiosRequestConfig) {
  const path = `${config.url}`;
  const reply = (data: unknown) => ({ status: 200, statusText: '', data, headers: {}, config });
  if (path.includes('/auth/token/')) return reply({ access: 'a', refresh: 'r' });
  if (path.includes('/tenants/public/')) return reply([CITY]);
  if (path.includes('/users/profile/')) return reply({ ok: true, data: USER });
  if (['/departments/tree/', '/events/', '/notices/', '/sessions/'].some((p) => path.includes(p))) {
    return reply([]);
  }
  throw new AxiosError('Network Error', AxiosError.ERR_NETWORK, config);
}

let tree: TestRenderer.ReactTestRenderer;
const settle = () =>
  act(async () => {
    for (let i = 0; i < 40; i += 1) await new Promise((r) => setImmediate(r));
  });
const find = (testID: string) => tree.root.findAllByProps({ testID })[0];
/** Which look the texts on the screen have: the new one uses its own font for all of them. */
const lookOnScreen = () => {
  const fonts = new Set(
    tree.root
      .findAll((n) => (n.type as unknown) === 'Text')
      .map((n) => (NEW_FONTS.includes(`${StyleSheet.flatten(n.props.style)?.fontFamily}`) ? 'alpine' : 'legacy')),
  );
  return [...fonts].join('+');
};
const press = async (testID: string) => {
  const button = find(testID);
  if (!button) throw new Error(`${testID} is not on the screen`);
  expect(button.props.disabled ?? false).toBe(false);
  await act(async () => void button.props.onPress());
  await settle();
};

// Also after a failure: the app's timers would keep Jest running.
afterEach(async () => {
  act(() => tree.unmount());
  // The next look starts on a fresh install too.
  await clearSession();
  createAppMmkv().clearAll();
});

// The first case changes nothing: the stored old look must not win.
test.each(['alpine', 'legacy'] as const)('a new rider gets from the welcome screen through a ride to its summary (%s look)', async (look) => {
  jest.mocked(startRideSession).mockClear();
  jest.mocked(stopRideSession).mockClear();
  if (look === 'legacy') usePresentation.setState({ presentation: look });
  const seen: string[] = [];
  const step = async (testID: string) => {
    seen.push(lookOnScreen());
    await press(testID);
  };
  jest.spyOn(console, 'log').mockImplementation(() => undefined); // request log of __DEV__
  // apiClient's own instance copies the defaults, so replace the adapter on both.
  axios.defaults.adapter = server;
  jest.requireActual<typeof import('../../src/services/apiClient')>(
    '../../src/services/apiClient',
  ).api.defaults.adapter = server;

  await act(async () => {
    tree = TestRenderer.create(<AppRoot />);
  });
  await settle();

  await step('auth-welcome-login');
  await act(async () => find('auth-email')!.props.onChangeText('rider'));
  await act(async () => find('auth-password')!.props.onChangeText('secret'));
  await step('auth-submit');

  await step('onboarding-city-next');
  await step('onboarding-department-skip');
  await step('onboarding-finish-join');

  await step('home-open-start-ride');
  const shown = (type: React.ElementType) => tree.root.findAllByType(type).length > 0;
  expect(shown(StartAlpine)).toBe(look === 'alpine');
  expect(shown(StartRideScreen)).toBe(look === 'legacy');
  await step('start-ride-primary');
  // Welcome, sign-in, three onboarding steps, Today, Start.
  expect(seen).toEqual(Array(7).fill(look));
  expect(startRideSession).toHaveBeenCalledWith(
    expect.objectContaining({ type: 'BIKE', userId: USER.id }),
  );
  expect(find('active-ride-screen')).toBeDefined();
  expect(find('ride-stop-button')).toBeDefined();
  // One ride screen at a time, each with its own buttons; the new one has no bottom bar.
  const alpine = look === 'alpine';
  expect([shown(RideAlpine), shown(AlpineRideActions)]).toEqual([alpine, alpine]);
  expect([shown(ActiveRideHUDScreen), shown(RideActionBar)]).toEqual([!alpine, !alpine]);
  expect([shown(AlpineTabBar), shown(ProductTabBar)]).toEqual([false, !alpine]);
  if (alpine) expect(lookOnScreen()).toBe('alpine');

  // Ride, then STOP without coverage.
  act(() =>
    mockStats({ speedMs: 8, distanceM: 12400, rideWallClockS: 1800, lastCoord: [21, 52], gpsSignal: true }),
  );
  const words = () =>
    tree.root
      .findAll((n) => (n.type as unknown) === 'Text' && typeof n.props.children === 'string')
      .map((n) => n.props.children)
      .join('|');
  if (alpine) {
    // A failed pause and resume are said on this screen; the next success clears them.
    mockOpenRide = 'active';
    const actions = () => tree.root.findAllByType(AlpineRideActions)[0]!.props;
    jest.mocked(pauseRideSession).mockRejectedValueOnce(new Error('storage'));
    await act(async () => actions().onPause());
    expect([find('ride-pause-failed') != null, actions().isPaused]).toEqual([true, false]);
    await act(async () => actions().onPause());
    expect([find('ride-pause-failed') != null, actions().isPaused]).toEqual([false, true]);
    jest.mocked(resumeRideSession).mockResolvedValueOnce(false);
    await act(async () => actions().onResume());
    expect([find('ride-resume-failed') != null, actions().isPaused]).toEqual([true, true]);
    await act(async () => actions().onResume());
    expect([find('ride-resume-failed') != null, actions().isPaused]).toEqual([false, false]);
    // The first STOP waits, then fails: the ride goes on and the same screen can end it.
    let fail: (e: Error) => void = () => undefined;
    jest.mocked(stopRideSession).mockImplementationOnce(() => new Promise((_ok, reject) => (fail = reject)));
    mockOpenRide = 'active';
    await act(async () => tree.root.findAllByType(AlpineRideActions)[0]!.props.onStop());
    expect(words()).toContain('Kończę jazdę…');
    expect(find('ride-stop-button')!.props.busy).toBe(true);
    await act(async () => fail(new Error('storage')));
    await settle();
    expect(words()).not.toContain('Kończę jazdę…');
    expect(find('ride-stop-failed')).toBeDefined();
    expect(words()).not.toContain('Żadna jazda teraz nie trwa');
    expect([shown(RideSummaryAlpine), find('ride-stop-button')!.props.busy]).toEqual([false, false]);
    mockOpenRide = null;
    jest.mocked(stopRideSession).mockClear();
  }
  mockWaiting = true;
  await act(async () => {
    tree.root.findAllByType(alpine ? AlpineRideActions : RideActionBar)[0]!.props.onStop();
  });
  await settle();
  expect(stopRideSession).toHaveBeenCalledTimes(1);
  expect([shown(RideSummaryAlpine), shown(RideSummaryScreen)]).toEqual([alpine, !alpine]);
  expect(find('ride-summary-pending-finalization')).toBeDefined();
  const tabSets = () => tree.root.findAllByType(alpine ? RideAlpine : ActiveRideHUDScreen).length;
  if (!alpine) {
    await press('ride-summary-back-home');
    expect([shown(RideSummaryScreen), tabSets()]).toEqual([false, 1]);
    return;
  }

  // The app sends the ride itself: the open summary stops waiting, also the message from STOP (#476).
  mockWaiting = false;
  await act(async () => void (await new Promise((r) => setTimeout(r, DELIVERY_CHECK_MS + 200))));
  expect(find('ride-summary-delivered-later')).toBeDefined();
  expect(words()).toContain('Jazda zapisana');
  expect(words()).toContain('Wysłana');
  expect(lookOnScreen()).toBe('alpine');
  expect(words()).not.toMatch(/Czeka na wysłanie|czekają na wysłanie/);

  await press('ride-summary-back-home');
  // Back to the same tabs: a second ride screen would speak every cue twice on the next ride.
  expect([shown(RideSummaryAlpine), tabSets()]).toEqual([false, 1]);
  expect([shown(AlpineTabBar), shown(ProductTabBar)]).toEqual([true, false]);
  expect(words()).not.toContain('czekają na wysłanie');
});
