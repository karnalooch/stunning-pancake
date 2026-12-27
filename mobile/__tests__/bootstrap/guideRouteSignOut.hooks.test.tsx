/** The route of one rider (#933) and the sign-in screens: when it goes and when it stays. */
import React from 'react';
import { act, create } from 'react-test-renderer';
import * as SecureStore from 'expo-secure-store';
import { useAuthSession } from '../../src/bootstrap/useAuthSession';
import { getGpsSessionEpoch, setActiveGpsOwner } from '../../src/services/gpsOwner';
import { __closeGuideRouteStoreForTests, GUIDE_ROUTE_STORAGE_ID, saveGuideRoute } from '../../src/services/guideRouteStore';
import { __resetMMKVMock, deleteMMKV, existsMMKV } from '../__mocks__/react-native-mmkv';

jest.mock('../../src/ride/routeGuideSwitch', () => ({ ROUTE_GUIDE_ENABLED: true }));
jest.mock('expo-crypto', () => ({ getRandomBytesAsync: async (size: number) => new Uint8Array(size).fill(1) }));
let mockAccount = 1;
let mockExpire: (() => void) | null = null;
jest.mock('../../src/services/authSession', () => {
  const owner = () => require('../../src/services/gpsOwner');
  class SessionSupersededError extends Error {}
  return {
    SessionSupersededError,
    restoreSessionFromStorage: async () => null,
    loginAndLoadProfile: async () => {
      owner().setActiveGpsOwner(mockAccount);
      return { id: mockAccount };
    },
    clearSession: async () => owner().setActiveGpsOwner(null),
  };
});
jest.mock('../../src/services/apiClient', () => ({
  setOnSessionExpired: (handler: (() => void) | null) => {
    mockExpire = handler;
  },
}));
jest.mock('../../src/services/api', () => ({ AuthService: {} }));
jest.mock('../../src/services/BrandingService', () => ({ BrandingService: { fetch: () => undefined } }));
jest.mock('../../src/services/FirebaseService', () => ({ initFirebase: () => undefined, firebaseCapture: () => undefined }));
jest.mock('../../src/services/socialAuth', () => ({ SocialAuthService: { parseCallbackUrl: () => null } }));
jest.mock('../../src/services/PushNotificationService', () => ({ registerDevicePushToken: async () => undefined }));
jest.mock('../../src/services/gpsEncryptedStorage', () => ({ initializeGpsStorage: async () => null }));

const store = jest.mocked(SecureStore);
const keystore = new Map<string, string>();
const settle = () => act(async () => void (await new Promise(setImmediate)));

let session!: ReturnType<typeof useAuthSession>;
const ready = async () => undefined;
function Screen() {
  session = useAuthSession(ready);
  return null;
}

async function signIn(account: number) {
  mockAccount = account;
  await act(async () => {
    session.auth.mode.set('login');
    session.auth.email.set('a@example.com');
    session.auth.password.set('pw');
  });
  await act(async () => session.handleAuth());
  await settle();
}

async function keepRoute() {
  await act(async () => {
    await saveGuideRoute(
      { name: null, segments: [[{ lat: 0, lon: 0 }, { lat: 0, lon: 0.001 }]] },
      { owner: 1, epoch: getGpsSessionEpoch() },
    );
  });
  expect(existsMMKV(GUIDE_ROUTE_STORAGE_ID)).toBe(true);
}

beforeEach(async () => {
  __resetMMKVMock();
  __closeGuideRouteStoreForTests();
  keystore.clear();
  store.isAvailableAsync.mockResolvedValue(true);
  store.getItemAsync.mockImplementation(async (key) => keystore.get(key) ?? null);
  store.setItemAsync.mockImplementation(async (key, value) => void keystore.set(key, value));
  store.deleteItemAsync.mockImplementation(async (key) => void keystore.delete(key));
  setActiveGpsOwner(null);
  await act(async () => void create(<Screen />));
  await signIn(1);
  await keepRoute();
});

test('signing out removes the route and its key', async () => {
  await act(async () => session.handleLogout());
  await settle();
  expect(existsMMKV(GUIDE_ROUTE_STORAGE_ID)).toBe(false);
  expect(keystore.size).toBe(0);
});

test('a removal that never ends does not hold the sign-out', async () => {
  store.deleteItemAsync.mockImplementation(() => new Promise<void>(() => undefined));
  await act(async () => void session.handleLogout());
  await settle();
  expect(store.deleteItemAsync).toHaveBeenCalled();
  expect(session.auth.isAuthenticated.get()).toBe(false);
  expect(session.auth.mode.get()).toBe('welcome');
});

test('a removal that fails does not keep the rider signed in, and the next account finishes it', async () => {
  (deleteMMKV as jest.Mock).mockImplementationOnce(() => {
    throw new Error('busy');
  });
  store.deleteItemAsync.mockRejectedValueOnce(new Error('busy'));
  await act(async () => session.handleLogout());
  await settle();
  expect(session.auth.isAuthenticated.get()).toBe(false);
  expect(existsMMKV(GUIDE_ROUTE_STORAGE_ID)).toBe(true);
  await signIn(2);
  expect(existsMMKV(GUIDE_ROUTE_STORAGE_ID)).toBe(false);
  expect(keystore.size).toBe(0);
});

test('an expired session keeps the route for the same rider; another rider removes it', async () => {
  await act(async () => mockExpire!());
  await settle();
  expect(existsMMKV(GUIDE_ROUTE_STORAGE_ID)).toBe(true);
  await signIn(1);
  expect(existsMMKV(GUIDE_ROUTE_STORAGE_ID)).toBe(true);
  await act(async () => mockExpire!());
  await signIn(2);
  expect(existsMMKV(GUIDE_ROUTE_STORAGE_ID)).toBe(false);
});
