/* eslint-env jest */
/**
 * The session expires during a ride, and the ride is ended from the sign-in screen (#560).
 * The whole app from AppRoot is real: screens, session, API client and the GPS pipeline with
 * its store. Replaced are only the native modules and the server.
 */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import axios, { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { world } from '../services/support/gpsWorld';

jest.setTimeout(60_000);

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
  getBatteryLevelAsync: async () => 0.5,
  addBatteryLevelListener: () => ({ remove: () => undefined }),
}));
jest.mock('expo-location', () => ({
  ...require('../services/support/gpsWorld').factories.location(),
  getForegroundPermissionsAsync: async () => ({ status: 'granted' }),
  getBackgroundPermissionsAsync: async () => ({ status: 'granted' }),
}));
jest.mock('expo-task-manager', () => require('../services/support/gpsWorld').factories.taskManager());
jest.mock('@react-native-community/netinfo', () => require('../services/support/gpsWorld').factories.netInfo());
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
  setAnalyticsEvent: () => undefined,
}));
jest.mock('../../src/services/PushNotificationService', () => ({ registerDevicePushToken: async () => undefined }));
jest.mock('../../src/services/apiBaseUrl', () => ({ API_BASE_URL: 'https://api.test' }));
jest.mock('../../src/services/gpsTelemetryUrl', () => ({ TELEMETRY_URL: 'https://telemetry.test' }));
jest.mock('../../src/services/gpsWsIngest', () => ({
  WS_INGEST_ENABLED: false,
  postTelemetryBatchViaWs: async () => null,
}));
jest.mock('../../src/services/gpsLocalExport', () => ({ saveLocalRideSnapshot: async () => null }));
jest.mock('../../src/services/gpsEncryptedStorage', () => require('../services/support/gpsWorld').factories.encryptedStorage());

import { AppRoot } from '../../src/app/AppRoot';
import { setOnboardingCompleteForUser } from '../../src/bootstrap/storage';
import { api } from '../../src/services/apiClient';
import { clearSession } from '../../src/services/authSession';
import { stopGpsBackgroundSync, uploadBufferSnapshot } from '../../src/services/GpsSyncManager';
import { createAppMmkv } from '../../src/services/mmkvStorage';

const RIDE = 501;
const OWNER = 7;
const server = {
  serial: 0,
  valid: new Set<string>(),
  points: [] as number[],
  finalized: [] as { path: string; user: number; end_time: string }[],
  /** Requests about the ride, with the account that sent them. */
  aboutRide: [] as number[],
};

async function adapter(config: InternalAxiosRequestConfig) {
  const path = `${config.url}`;
  const token = `${config.headers.Authorization ?? ''}`.replace('Bearer ', '');
  const body = typeof config.data === 'string' ? JSON.parse(config.data) : (config.data ?? {});
  const reply = (status: number, data: unknown) => {
    const response = { status, statusText: '', data, headers: new AxiosHeaders(), config };
    if (status < 300) return response;
    throw new AxiosError('refused', AxiosError.ERR_BAD_REQUEST, config, {}, response);
  };
  const issue = (user: number) => {
    const pair = { access: `a:${user}:${++server.serial}`, refresh: `r:${user}:${server.serial}` };
    server.valid.add(pair.access).add(pair.refresh);
    return reply(200, pair);
  };
  if (path.includes('/auth/token/refresh/')) {
    return server.valid.delete(body.refresh) ? issue(Number(body.refresh.split(':')[1])) : reply(401, { code: 'token_not_valid' });
  }
  if (path.includes('/auth/token/')) return body.username === 'owner' ? issue(OWNER) : reply(401, {});
  if (path.includes('telemetry.test')) {
    server.points.push(...body.packets.map((p: { seq: number }) => p.seq));
    return reply(202, { acked: true, inserted: body.packets.length, client_batch_id: body.client_batch_id });
  }
  if (!server.valid.has(token)) return reply(401, { detail: 'Token not valid' });
  const user = Number(token.split(':')[1]);
  if (path.includes('/users/profile/')) return reply(200, { ok: true, data: { id: user, username: `u${user}`, tenant_id: null } });
  if (new RegExp(`sessions/${RIDE}/`).test(path)) {
    server.aboutRide.push(user);
    if (path.includes('telemetry-token')) {
      return reply(200, { token: 'telemetry', expires_at: '', audience: 'telemetry', activity_id: RIDE });
    }
    if (path.includes('finalize')) server.finalized.push({ path, user, end_time: body.end_time });
    return reply(200, { id: RIDE });
  }
  if (path.includes('/sessions/') && config.method === 'post') return reply(201, { id: RIDE });
  return reply(200, []);
}

let tree: TestRenderer.ReactTestRenderer;
const settle = () =>
  act(async () => {
    for (let i = 0; i < 60; i += 1) await new Promise((r) => setImmediate(r));
  });
const find = (testID: string) => tree.root.findAllByProps({ testID })[0];
const press = async (testID: string) => {
  const button = find(testID);
  if (!button) throw new Error(`${testID} is not on the screen`);
  await act(async () => void button.props.onPress());
  await settle();
};
const signIn = async () => {
  if (find('auth-welcome-login')) await press('auth-welcome-login');
  await act(async () => find('auth-email')!.props.onChangeText('owner'));
  await act(async () => find('auth-password')!.props.onChangeText('secret'));
  await press('auth-submit');
};
const stored = (key: string) => JSON.parse(world().mem.get(key) ?? 'null');
const words = () =>
  tree.root
    .findAll((n) => (n.type as unknown) === 'Text')
    .flatMap((n) => n.props.children)
    .filter((c) => typeof c === 'string')
    .join('|');

beforeEach(() => {
  jest.spyOn(console, 'log').mockImplementation(() => undefined); // request log of __DEV__
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  axios.defaults.adapter = adapter;
  api.defaults.adapter = adapter;
  setOnboardingCompleteForUser(OWNER);
});
// Also after a failure: the app's timers would keep Jest running.
afterEach(async () => {
  stopGpsBackgroundSync();
  act(() => tree.unmount());
  await clearSession();
  createAppMmkv().clearAll();
  jest.restoreAllMocks();
});

test('the session expires during a ride, the ride is ended at the sign-in and its owner sends it', async () => {
  await act(async () => {
    tree = TestRenderer.create(<AppRoot />);
  });
  await settle();
  await signIn();
  await press('home-open-start-ride');
  await press('start-ride-primary');
  expect(find('active-ride-screen')).toBeDefined();
  expect(stored('tracking_state')).toMatchObject({ isTracking: true, activityId: RIDE, userId: OWNER });
  const first = Date.now() + 1000;
  const locations = [0, 1, 2, 3].map((i) => ({
    coords: { latitude: 10 + i * 0.0003, longitude: 10, altitude: 100, speed: 3, accuracy: 5 },
    timestamp: first + i * 10_000,
  }));
  await act(async () => world().taskHandler!({ data: { locations } }));
  expect(stored('gps_buffer')).toHaveLength(4);

  // The server no longer accepts the session; the app learns it when it sends points.
  server.valid.clear();
  server.aboutRide = [];
  await act(async () => void (await uploadBufferSnapshot(5)));
  await settle();
  expect(find('active-ride-screen')).toBeUndefined();
  expect(words()).toContain('W telefonie jest niezakończona jazda i może się jeszcze nagrywać.');
  // The ride does go on.
  expect(stored('tracking_state').isTracking).toBe(true);

  const before = Date.now();
  await act(async () => void find('signed-out-end-ride-button')!.props.onPressIn());
  await act(async () => void (await new Promise((r) => setTimeout(r, 1000))));
  await settle();
  expect(words()).toContain('Jazda zakończona i zapisana w telefonie.');
  expect(find('signed-out-end-ride-button')).toBeUndefined();
  const [end] = stored('pending_finalizations');
  expect(end).toMatchObject({ activity_id: RIDE, owner_user_id: OWNER });
  expect(Date.parse(end.end_time)).toBeGreaterThanOrEqual(before);
  expect(stored('tracking_state').isTracking).toBe(false);
  expect(world().taskRegistered).toBe(false);
  expect([server.points, server.finalized, server.aboutRide]).toEqual([[], [], []]);

  await signIn();
  expect(find('auth-submit')).toBeUndefined();
  expect(server.finalized).toEqual([{ path: expect.any(String), user: OWNER, end_time: end.end_time }]);
  expect(server.points).toHaveLength(4);
  expect(stored('pending_finalizations') ?? []).toEqual([]);
  expect(stored('gps_buffer') ?? []).toEqual([]);
});
