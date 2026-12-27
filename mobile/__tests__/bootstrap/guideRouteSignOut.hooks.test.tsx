/** The route of one rider (#933) and the sign-in screens: when it goes, stays and is spoken of. */
import React from 'react';
import { act, create } from 'react-test-renderer';
import * as SecureStore from 'expo-secure-store';
import { useAuthSession } from '../../src/bootstrap/useAuthSession';
import { useI18n } from '../../src/i18n/useI18n';
import { AuthAlpine } from '../../src/presentation/entry/AuthAlpine';
import { getGpsSessionEpoch, setActiveGpsOwner } from '../../src/services/gpsOwner';
import { __closeGuideRouteStoreForTests, clearGuideRoute, GUIDE_ROUTE_STORAGE_ID, saveGuideRoute } from '../../src/services/guideRouteStore';
import { __resetMMKVMock, __returnToAppMMKVMock, createMMKV, existsMMKV } from '../__mocks__/react-native-mmkv';

jest.mock('../../src/ride/routeGuideSwitch', () => ({ ROUTE_GUIDE_ENABLED: true }));
jest.mock('react-native-safe-area-context', () =>
  jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
// Only what is said above the button that ends a ride left open; the button has its own tests.
jest.mock('../../src/updates/EndOpenRide', () => ({
  EndOpenRide: ({ note }: { note: string }) => {
    const { Text: Note } = require('react-native');
    return <Note testID="ride-left-note">{note}</Note>;
  },
}));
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
/** What the store still holds; the file itself may stay until the next start of the app (#952). */
const left = () => (existsMMKV(GUIDE_ROUTE_STORAGE_ID) ? createMMKV({ id: GUIDE_ROUTE_STORAGE_ID }).getAllKeys() : []);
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
  expect(left()).toEqual([]);
  expect(keystore.size).toBe(0);
  expect(() => __returnToAppMMKVMock()).not.toThrow(); // #952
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
  store.deleteItemAsync.mockRejectedValueOnce(new Error('busy'));
  await act(async () => session.handleLogout());
  await settle();
  expect(session.auth.isAuthenticated.get()).toBe(false);
  expect(keystore.size).toBe(1);
  await signIn(2);
  expect(left()).toEqual([]);
  expect(keystore.size).toBe(0);
});

test('an expired session keeps the route for the same rider; another rider removes it', async () => {
  await act(async () => mockExpire!());
  await settle();
  expect(left()).toEqual(['route']);
  await signIn(1);
  expect(left()).toEqual(['route']);
  await act(async () => mockExpire!());
  await signIn(2);
  expect(left()).toEqual([]);
  expect(keystore.size).toBe(0);
});

/** What the sign-in screen, opened now, says about a ride that was not ended. */
async function noteOnSignInScreen(): Promise<string> {
  let tree!: ReturnType<typeof create>;
  await act(async () => {
    tree = create(
      <AuthAlpine auth={session.auth} onSubmit={jest.fn()} onModeChange={jest.fn()}
        onSocialLogin={jest.fn()} onDismissBanner={jest.fn()} />,
    );
  });
  await settle();
  const note = tree.root.findAllByProps({ testID: 'ride-left-note' })[0]!.props.children as string;
  await act(async () => tree.unmount());
  return note;
}

test('the sign-in screen speaks of guidance only while a route is kept', async () => {
  const { t } = useI18n.getState();
  await act(async () => mockExpire!());
  await settle();
  expect(await noteOnSignInScreen()).toBe(`${t.entry.rideLeftOpen} ${t.routeGuide.afterSignIn}`);

  await signIn(1);
  await act(async () => session.handleLogout());
  await settle();
  expect(await noteOnSignInScreen()).toBe(t.entry.rideLeftOpen);
});

test('the sign-in screen without a route says nothing about guidance', async () => {
  await act(async () => void (await clearGuideRoute()));
  await act(async () => mockExpire!());
  await settle();
  const { t } = useI18n.getState();
  expect(await noteOnSignInScreen()).toBe(t.entry.rideLeftOpen);
});
