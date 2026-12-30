/** What a report says about the phone (#557): only the agreed fields, never a place, a person or a message. */
import { readFileSync } from 'fs';
import { join } from 'path';
import { Platform } from 'react-native';
import { createMMKV } from 'react-native-mmkv';

const mockLocation = {
  getForegroundPermissionsAsync: jest.fn(),
  getBackgroundPermissionsAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(),
};
jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: () => mockLocation.getForegroundPermissionsAsync(),
  getBackgroundPermissionsAsync: () => mockLocation.getBackgroundPermissionsAsync(),
  getLastKnownPositionAsync: () => mockLocation.getLastKnownPositionAsync(),
}));
const mockBattery = jest.fn();
jest.mock('expo-battery', () => ({ isBatteryOptimizationEnabledAsync: () => mockBattery() }));
const mockNotifications = jest.fn();
jest.mock('expo-notifications', () => ({ getPermissionsAsync: () => mockNotifications() }));
const mockNet = jest.fn();
jest.mock('@react-native-community/netinfo', () => ({ __esModule: true, default: { fetch: () => mockNet() } }));
let mockSync = { pendingPoints: 0, ingestPaused: false };
let mockOverdue = false;
jest.mock('../../src/services/GpsSyncManager', () => ({
  getGpsSyncStatus: () => mockSync,
  isTrackingRecoveryPending: () => mockOverdue,
}));
let mockPatch: number | undefined;
jest.mock('../../src/services/appBuild', () => ({
  getAppBuild: () => ({ version: '0.3.14', number: 9, patch: mockPatch, sha: '7979510' }),
}));

import { collectDiagnostics } from '../../src/services/feedbackDiagnostics';
import { firebaseCapture } from '../../src/services/FirebaseService';
import { lockGpsOwner, setActiveGpsOwner } from '../../src/services/gpsOwner';
import {
  KEEP_ERRORS_MS,
  REPORTED_ERROR_CODES,
  __restartErrorLogForTests,
  getRecentErrors,
  installErrorLog,
  noteError,
} from '../../src/services/recentErrors';
import { stringsEn } from '../../src/i18n/strings.en';
import { stringsPl } from '../../src/i18n/strings.pl';
import { feedbackLines } from '../../src/presentation/alpine/feedbackLines';

const phone = (constants: object) => Object.defineProperty(Platform, 'constants', { configurable: true, get: () => constants });
const ALL = {
  app_version: '0.3.14',
  build_number: 9,
  patch_number: 2,
  phone_model: 'samsung SM-S911B',
  android_version: '15',
  location_permission: 'always',
  precise_location: true,
  notifications_allowed: true,
  battery_saving: false,
  gps_accuracy_m: 5,
  gps_age_s: 90,
  network: 'wifi',
  upload_state: 'idle',
  pending_points: 0,
};

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-20T12:00:00Z') });
  Platform.OS = 'android';
  phone({ Manufacturer: 'samsung', Model: 'SM-S911B', Release: '15', Fingerprint: 'secret/finger', Serial: 'S1', DeviceName: 'Telefon Ani' });
  mockLocation.getForegroundPermissionsAsync.mockResolvedValue({ status: 'granted', android: { accuracy: 'fine' } });
  mockLocation.getBackgroundPermissionsAsync.mockResolvedValue({ status: 'granted' });
  mockLocation.getLastKnownPositionAsync.mockReset().mockResolvedValue({
    coords: { latitude: 51.234567, longitude: 19.876543, altitude: 188.4, accuracy: 4.6, speed: 7.3 },
    timestamp: Date.now() - 90_000,
  });
  mockBattery.mockResolvedValue(false);
  mockNotifications.mockResolvedValue({ status: 'granted' });
  mockNet.mockResolvedValue({ type: 'wifi', isConnected: true, details: { ssid: 'Dom', ipAddress: '10.0.0.7' } });
  mockSync = { pendingPoints: 0, ingestPaused: false };
  mockOverdue = false;
  mockPatch = 2;
  setActiveGpsOwner(null);
});
afterEach(() => {
  jest.useRealTimers();
  Platform.OS = 'ios';
});

test('gives exactly the agreed fields; the place, the Wi-Fi name and the phone id stay behind', async () => {
  const found = await collectDiagnostics();
  expect(found).toEqual(ALL);
  expect(JSON.stringify(found)).not.toMatch(/51\.2|19\.8|188|7\.3|Dom|10\.0|secret|S1"|Telefon Ani/);
});

test.each([[undefined], [0], [1.5], [1_000_001]])('patch %s: the field is left out', async (patch) => {
  mockPatch = patch;
  expect(await collectDiagnostics()).not.toHaveProperty('patch_number');
});

test('what is not known is left out and does not take the rest with it', async () => {
  const no = new Error('51.234567');
  mockLocation.getForegroundPermissionsAsync.mockRejectedValue(no);
  mockBattery.mockRejectedValue(no);
  mockNotifications.mockRejectedValue(no);
  mockNet.mockRejectedValue(no);
  phone({ Manufacturer: '(Żółw 🚲', Model: '', Release: 'Baklava' });
  expect(await collectDiagnostics()).toEqual({
    app_version: '0.3.14', build_number: 9, patch_number: 2, phone_model: 'w', upload_state: 'idle', pending_points: 0,
  });
});

test('a dot in the model is left out, because the server would refuse the whole field', async () => {
  phone({ Manufacturer: 'Acme Inc.', Model: 'X 10.1234', Release: '15' });
  expect((await collectDiagnostics()).phone_model).toBe('Acme Inc X 101234');
});

test('permissions: refused, not asked yet, only while using, approximate', async () => {
  const read = async () => {
    const { location_permission, precise_location, gps_accuracy_m } = await collectDiagnostics();
    return [location_permission, precise_location, gps_accuracy_m];
  };
  mockLocation.getForegroundPermissionsAsync.mockResolvedValue({ status: 'denied' });
  expect(await read()).toEqual(['denied', undefined, undefined]);
  mockLocation.getForegroundPermissionsAsync.mockResolvedValue({ status: 'undetermined' });
  expect(await read()).toEqual([undefined, undefined, undefined]);
  expect(mockLocation.getLastKnownPositionAsync).not.toHaveBeenCalled();
  mockLocation.getForegroundPermissionsAsync.mockResolvedValue({ status: 'granted', android: { accuracy: 'coarse' } });
  mockLocation.getBackgroundPermissionsAsync.mockResolvedValue({ status: 'denied' });
  expect(await read()).toEqual(['while_using', false, 5]);
});

test('sending and the network', async () => {
  mockSync = { pendingPoints: 12, ingestPaused: false };
  mockNet.mockResolvedValue({ type: 'none', isConnected: false });
  expect(await collectDiagnostics()).toMatchObject({ upload_state: 'waiting', pending_points: 12, network: 'none' });
  mockOverdue = true;
  mockNet.mockResolvedValue({ type: 'vpn', isConnected: true });
  expect(await collectDiagnostics()).toMatchObject({ upload_state: 'overdue', network: 'other' });
  mockSync = { pendingPoints: 12, ingestPaused: true };
  expect(await collectDiagnostics()).toMatchObject({ upload_state: 'paused' });
});

describe('errors', () => {
  beforeEach(() => jest.spyOn(console, 'warn').mockImplementation(() => undefined));

  test('only codes from the list with the time, the newest first, each once', async () => {
    firebaseCapture(new Error('rider@example.com Bearer abc'), 'API_ERROR');
    firebaseCapture(new Error('x'), 'SOMETHING_ELSE 51.234567');
    jest.advanceTimersByTime(60_000);
    firebaseCapture(new Error('x'), 'GPS_UPLOAD_FAILED');
    jest.advanceTimersByTime(60_000);
    firebaseCapture(new Error('x'), 'API_ERROR');
    expect((await collectDiagnostics()).recent_errors).toEqual([
      { code: 'API_ERROR', at: '2026-12-20T12:02:00.000Z' },
      { code: 'GPS_UPLOAD_FAILED', at: '2026-12-20T12:01:00.000Z' },
    ]);
  });

  test('stay after an expired session of the same account, not for another one or after sign-out', () => {
    setActiveGpsOwner(1);
    firebaseCapture(new Error('x'), 'AUTH_REFRESH_FAILED');
    lockGpsOwner();
    setActiveGpsOwner(1);
    expect(getRecentErrors()).toHaveLength(1);
    lockGpsOwner();
    setActiveGpsOwner(2);
    expect(getRecentErrors()).toEqual([]);
    firebaseCapture(new Error('x'), 'API_ERROR');
    setActiveGpsOwner(null);
    expect(getRecentErrors()).toEqual([]);
  });
});

test.each([['pl', stringsPl], ['en', stringsEn]] as const)('%s: every field that is sent is shown', (locale, t) => {
  const data = { ...ALL, recent_errors: [{ code: 'API_ERROR', at: '2026-12-20T12:02:00.000Z' }] } as never;
  const lines = feedbackLines(data, t, locale);
  expect(lines).toHaveLength(Object.keys(data).length);
  expect(lines.join('\n')).not.toMatch(/undefined|null|object/);
  expect(lines.at(-1)!.replace(/\u200B/g, '')).toContain('API_ERROR');
});

describe('the error log on the phone', () => {
  const day = 24 * 60 * 60 * 1000;
  const file = () => createMMKV({ id: 'error-log-v1' });
  const codes = () => getRecentErrors().map(({ code }) => code);

  beforeEach(() => {
    file().clearAll();
    __restartErrorLogForTests();
  });

  test('outlives the app; only codes and times are written', () => {
    setActiveGpsOwner(1);
    firebaseCapture(new Error('rider@example.com 51.234567,19.876543'), 'APP_CRASH');
    __restartErrorLogForTests();
    expect(codes()).toEqual(['APP_CRASH']);
    expect(JSON.parse(file().getString('log')!)).toEqual({
      account: 1,
      errors: [{ code: 'APP_CRASH', at: '2026-12-20T12:00:00.000Z' }],
    });
  });

  test('after a restart another account does not get it, the same one does', () => {
    setActiveGpsOwner(1);
    noteError('APP_FATAL');
    __restartErrorLogForTests();
    setActiveGpsOwner(1);
    expect(codes()).toEqual(['APP_FATAL']);
    __restartErrorLogForTests();
    setActiveGpsOwner(2);
    expect(codes()).toEqual([]);
  });

  test('drops what is old, from the future, unknown or more than a code and a time', () => {
    const at = (ms: number) => new Date(Date.now() + ms).toISOString();
    file().set(
      'log',
      JSON.stringify({
        account: 1,
        errors: [
          { code: 'API_ERROR', at: at(-KEEP_ERRORS_MS - 1) },
          { code: 'APP_FATAL', at: at(2 * day) },
          { code: '51.234567', at: at(0) },
          null,
          { code: 'APP_CRASH', at: at(-day), message: 'Bearer abc' },
        ],
      }),
    );
    expect(getRecentErrors()).toEqual([{ code: 'APP_CRASH', at: at(-day) }]);
  });

  test('a broken file does not stop the next note', () => {
    file().set('log', '{');
    noteError('API_ERROR');
    expect(codes()).toEqual(['API_ERROR']);
  });

  test('a fatal error is noted and goes on to the handler that was there', () => {
    const global_ = globalThis as { ErrorUtils?: unknown };
    const before = global_.ErrorUtils;
    const previous = jest.fn();
    let handler: (error: unknown, isFatal?: boolean) => void = previous;
    global_.ErrorUtils = {
      getGlobalHandler: () => handler,
      setGlobalHandler: (next: typeof handler) => (handler = next),
    };
    installErrorLog();
    installErrorLog();
    const error = new Error('x');
    handler(error, false);
    expect(codes()).toEqual([]);
    handler(error, true);
    expect(codes()).toEqual(['APP_FATAL']);
    expect(previous.mock.calls).toEqual([[error, false], [error, true]]);
    global_.ErrorUtils = before;
  });

  test('the server accepts every code the app sends', () => {
    const python = readFileSync(join(__dirname, '../../../backend/activities/feedback_diagnostics.py'), 'utf8');
    const list = /ERROR_CODES = frozenset\(\s*\{([^}]*)\}/.exec(python)![1]!;
    expect([...list.matchAll(/"(\w+)"/g)].map((found) => found[1]).sort()).toEqual([...REPORTED_ERROR_CODES].sort());
  });
});
