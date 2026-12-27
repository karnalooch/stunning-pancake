/** The store of the route from a file (#933): the account, the sign-out and every way it can fail. */
import * as SecureStore from 'expo-secure-store';
import {
  createMMKV,
  deleteMMKV,
  existsMMKV,
  __resetMMKVMock,
  __restartMMKVMock,
  __returnToAppMMKVMock,
} from '../__mocks__/react-native-mmkv';
import { lockGpsOwner, setActiveGpsOwner, setOfflineGpsOwner, getGpsSessionEpoch } from '../../src/services/gpsOwner';
import {
  __closeGuideRouteStoreForTests,
  clearGuideRoute,
  GUIDE_ROUTE_KEY_ALIAS,
  GUIDE_ROUTE_STORAGE_ID,
  loadGuideRoute,
  loadGuideRouteOfRide,
  reconcileGuideRoute,
  guideRouteKept,
  saveGuideRoute,
} from '../../src/services/guideRouteStore';
import type { GuideRoute } from '../../src/ride/gpxRoute';

let mockEnabled = true;
jest.mock('../../src/ride/routeGuideSwitch', () => ({
  get ROUTE_GUIDE_ENABLED() {
    return mockEnabled;
  },
}));
let mockByte = 171;
jest.mock('expo-crypto', () => ({ getRandomBytesAsync: async (size: number) => new Uint8Array(size).fill(mockByte++) }));

const mmkv = { createMMKV: createMMKV as jest.Mock, existsMMKV: existsMMKV as jest.Mock, deleteMMKV: deleteMMKV as jest.Mock };
const store = jest.mocked(SecureStore);
let keystore = new Map<string, string>();

const ROUTE: GuideRoute = { name: 'made up', segments: [[{ lat: 0, lon: 0 }, { lat: 0, lon: 0.001 }]] };
const session = (owner = 1) => ({ owner, epoch: getGpsSessionEpoch() });
const save = (route = ROUTE) => saveGuideRoute(route, session());
const hasFile = () => mmkv.existsMMKV(GUIDE_ROUTE_STORAGE_ID);
const stored = () => createMMKV({ id: GUIDE_ROUTE_STORAGE_ID }).getString('route');
/** What the store still holds; the file itself may stay until the next start of the app (#952). */
const left = () => (existsMMKV(GUIDE_ROUTE_STORAGE_ID) ? createMMKV({ id: GUIDE_ROUTE_STORAGE_ID }).getAllKeys() : []);
const restart = () => {
  __restartMMKVMock();
  __closeGuideRouteStoreForTests();
};
/** The store as the app holds it: the object MMKV made last. */
const openStore = () => mmkv.createMMKV.mock.results.at(-1)!.value as { clearAll: jest.Mock; encrypt: jest.Mock };
const fail = () => {
  throw new Error('busy');
};

beforeEach(() => {
  __resetMMKVMock();
  jest.clearAllMocks();
  __closeGuideRouteStoreForTests();
  mockEnabled = true;
  mockByte = 171;
  keystore = new Map();
  store.isAvailableAsync.mockResolvedValue(true);
  store.getItemAsync.mockImplementation(async (key) => keystore.get(key) ?? null);
  store.setItemAsync.mockImplementation(async (key, value) => void keystore.set(key, value));
  store.deleteItemAsync.mockImplementation(async (key) => void keystore.delete(key));
  setActiveGpsOwner(null);
  setActiveGpsOwner(1);
});

test('its own file, AES-256 and a key of 32 characters from 16 bytes', async () => {
  await expect(save()).resolves.toBe('saved');
  expect(keystore.get(GUIDE_ROUTE_KEY_ALIAS)).toBe('ab'.repeat(16));
  expect(mmkv.createMMKV).toHaveBeenCalledWith({
    id: GUIDE_ROUTE_STORAGE_ID,
    encryptionKey: 'ab'.repeat(16),
    encryptionType: 'AES-256',
  });
  await expect(loadGuideRoute()).resolves.toEqual(ROUTE);
});

test('only the line, the name and the account; one route', async () => {
  const extra = { lat: 0.00000049, lon: 0, time: '2000-01-01T00:00:00Z', hr: 150 };
  await save();
  await save({ name: null, segments: [[extra, { lat: 0, lon: 0.002 }]] });
  expect(JSON.parse(stored()!)).toEqual({ v: 1, owner: 1, name: null, segments: [[0, 0, 0, 0.002]] });
  expect(createMMKV({ id: GUIDE_ROUTE_STORAGE_ID }).getAllKeys()).toEqual(['route']);
});

test.each([
  ['the keystore is not there', () => store.isAvailableAsync.mockResolvedValue(false)],
  ['the keystore cannot answer', () => store.getItemAsync.mockRejectedValue(new Error('locked'))],
  ['the key does not stay', () => store.setItemAsync.mockResolvedValue(undefined)],
])('%s: nothing is kept and the answer says so', async (_what, break_) => {
  break_();
  await expect(save()).resolves.toBe('storageUnavailable');
  expect(hasFile()).toBe(false);
});

test('a keystore that cannot answer now does not get a new key', async () => {
  await save();
  __closeGuideRouteStoreForTests();
  store.getItemAsync.mockRejectedValueOnce(new Error('locked'));
  await expect(loadGuideRoute()).resolves.toBeNull();
  store.getItemAsync.mockRejectedValueOnce(new Error('locked'));
  await expect(save()).resolves.toBe('storageUnavailable');
  await expect(loadGuideRoute()).resolves.toEqual(ROUTE);
});

test('a file without its key is not shown and goes with the next route', async () => {
  await save();
  restart();
  keystore.clear();
  await expect(loadGuideRoute()).resolves.toBeNull();
  expect(store.setItemAsync).toHaveBeenCalledTimes(1);
  await expect(save()).resolves.toBe('saved');
  expect(mmkv.deleteMMKV).toHaveBeenCalledWith(GUIDE_ROUTE_STORAGE_ID);
});

test('another account and an unknown one see nothing; an expired session removes nothing', async () => {
  await save();
  lockGpsOwner();
  await expect(loadGuideRoute()).resolves.toBeNull();
  expect(hasFile()).toBe(true);
  setOfflineGpsOwner(2);
  await expect(loadGuideRoute()).resolves.toBeNull();
  setActiveGpsOwner(null);
  setOfflineGpsOwner(1);
  await expect(loadGuideRoute()).resolves.toEqual(ROUTE);
});

test('the same account confirmed keeps the route, another one removes route and key', async () => {
  await save();
  await reconcileGuideRoute(1);
  expect(hasFile()).toBe(true);
  setActiveGpsOwner(2);
  await reconcileGuideRoute(2);
  expect(left()).toEqual([]);
  expect(keystore.size).toBe(0);
});

test.each(['{', 'null', '{"v":2,"owner":1}', '{"v":1,"owner":1,"name":null,"segments":[[0,0,91,0]]}', '{"v":1,"owner":1,"name":null,"segments":[[0,0]]}'])(
  'a damaged entry %s is no route, and goes at the next confirmed account',
  async (entry) => {
    await save();
    createMMKV({ id: GUIDE_ROUTE_STORAGE_ID }).set('route', entry);
    await expect(loadGuideRoute()).resolves.toBeNull();
    await reconcileGuideRoute(1);
    expect(left()).toEqual([]);
    expect(keystore.size).toBe(0);
  },
);

test('sign-out: nothing is left, a new start of the app sees no route and deletes the empty file', async () => {
  await save();
  await clearGuideRoute();
  expect(left()).toEqual([]);
  expect(keystore.size).toBe(0);
  restart();
  await expect(loadGuideRoute()).resolves.toBeNull();
  await expect(guideRouteKept()).resolves.toBe(false);
  await reconcileGuideRoute(1);
  expect(hasFile()).toBe(false);
  expect(() => __returnToAppMMKVMock()).not.toThrow();
});

// #952: the file picker sends the app to the back, and MMKV touches every store at the return.
test('removed and loaded again without a restart: no freed store is used, and the route outlives a restart', async () => {
  const next: GuideRoute = { ...ROUTE, name: 'another' };
  await save();
  await clearGuideRoute();
  expect(() => __returnToAppMMKVMock()).not.toThrow();
  await expect(save(next)).resolves.toBe('saved');
  expect(() => __returnToAppMMKVMock()).not.toThrow();
  await expect(loadGuideRoute()).resolves.toEqual(next);
  expect(keystore.get(GUIDE_ROUTE_KEY_ALIAS)).toBe('ac'.repeat(16)); // not the key of the removed one
  restart();
  await expect(loadGuideRoute()).resolves.toEqual(next);
});

test('a sign-out and another rider with a route, without a restart: the same', async () => {
  await save();
  setActiveGpsOwner(null);
  await clearGuideRoute();
  expect(() => __returnToAppMMKVMock()).not.toThrow();
  setActiveGpsOwner(2);
  await reconcileGuideRoute(2);
  await expect(loadGuideRoute()).resolves.toBeNull();
  await expect(saveGuideRoute(ROUTE, session(2))).resolves.toBe('saved');
  expect(() => __returnToAppMMKVMock()).not.toThrow();
  restart();
  await expect(loadGuideRoute()).resolves.toEqual(ROUTE);
});

test.each([
  ['the store does not take the new key', () => void openStore().encrypt.mockImplementationOnce(fail)],
  ['the keystore does not take the new key', () => void store.setItemAsync.mockRejectedValueOnce(new Error('busy'))],
])('after a removal %s: said so, and the next try outlives a restart', async (_what, break_) => {
  await save();
  await clearGuideRoute();
  break_();
  await expect(save()).resolves.toBe('storageUnavailable');
  expect(keystore.size).toBe(0);
  await expect(save()).resolves.toBe('saved');
  restart();
  await expect(loadGuideRoute()).resolves.toEqual(ROUTE);
});

test('a store that cannot be emptied: the key still goes and nothing is shown', async () => {
  await save();
  openStore().clearAll.mockImplementationOnce(fail);
  await expect(clearGuideRoute()).resolves.toBeUndefined();
  expect(keystore.size).toBe(0);
  await expect(loadGuideRoute()).resolves.toBeNull();
  await expect(guideRouteKept()).resolves.toBe(false);
  restart();
  await reconcileGuideRoute(2);
  expect(hasFile()).toBe(false);
});

test('a file that cannot be deleted after a restart: the next confirmed account finishes', async () => {
  await save();
  await clearGuideRoute();
  restart();
  mmkv.deleteMMKV.mockImplementationOnce(fail);
  await expect(reconcileGuideRoute(2)).resolves.toBeUndefined();
  expect(hasFile()).toBe(true);
  await reconcileGuideRoute(2);
  expect(hasFile()).toBe(false);
});

test('a key that cannot be removed: the route still goes, the next account finishes', async () => {
  await save();
  store.deleteItemAsync.mockRejectedValueOnce(new Error('busy'));
  await expect(clearGuideRoute()).resolves.toBeUndefined();
  expect(left()).toEqual([]);
  expect(keystore.size).toBe(1);
  await reconcileGuideRoute(2);
  expect(keystore.size).toBe(0);
});

test('a sign-out while the store is being opened: the write does not bring the route back', async () => {
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  store.setItemAsync.mockImplementation(async (key, value) => {
    await held;
    keystore.set(key, value);
  });
  const saving = save();
  await new Promise(setImmediate);
  setActiveGpsOwner(null);
  const clearing = clearGuideRoute();
  release();
  await expect(saving).resolves.toBe('sessionChanged');
  await clearing;
  expect(left()).toEqual([]);
  expect(keystore.size).toBe(0);
});

test('a sign-out right after the write removes it: one queue', async () => {
  const saving = save();
  const clearing = clearGuideRoute();
  await expect(saving).resolves.toBe('saved');
  await clearing;
  expect(left()).toEqual([]);
  expect(keystore.size).toBe(0);
});

test('a session that is over before the write makes no file and no key', async () => {
  const before = session();
  setActiveGpsOwner(null);
  setActiveGpsOwner(1);
  await expect(saveGuideRoute(ROUTE, before)).resolves.toBe('sessionChanged');
  expect(hasFile()).toBe(false);
  expect(store.setItemAsync).not.toHaveBeenCalled();
});

test('switched off: no file, no key, no key read; removing still works', async () => {
  await save();
  restart();
  mockEnabled = false;
  store.getItemAsync.mockClear();
  mmkv.createMMKV.mockClear();
  await expect(save()).resolves.toBe('storageUnavailable');
  await expect(loadGuideRoute()).resolves.toBeNull();
  expect(store.getItemAsync).not.toHaveBeenCalled();
  expect(mmkv.createMMKV).not.toHaveBeenCalled();
  await clearGuideRoute();
  expect(hasFile()).toBe(false);
  expect(keystore.size).toBe(0);
  await reconcileGuideRoute(1);
  expect(store.getItemAsync).not.toHaveBeenCalled();
  expect(mmkv.createMMKV).not.toHaveBeenCalled();
});

test('rides and reports that wait are not touched', async () => {
  const others = [
    ['gps-buffer-encrypted-v1', '4velo.gps.mmkv.encryption-key-v1', 'gps_buffer'],
    ['feedback-encrypted-v1', '4velo.feedback.mmkv.encryption-key-v1', 'reports'],
  ] as const;
  for (const [id, alias, key] of others) {
    keystore.set(alias, 'k');
    createMMKV({ id }).set(key, 'waiting');
  }
  await save();
  await reconcileGuideRoute(2);
  await clearGuideRoute();
  for (const [id, alias, key] of others) {
    expect(createMMKV({ id }).getString(key)).toBe('waiting');
    expect(keystore.get(alias)).toBe('k');
  }
});

test('nothing is logged, also when everything fails', async () => {
  const spies = (['log', 'warn', 'error', 'info', 'debug'] as const).map((level) =>
    jest.spyOn(console, level).mockImplementation(() => undefined),
  );
  store.setItemAsync.mockRejectedValue(new Error('0.001 made up'));
  await save();
  await loadGuideRoute();
  await clearGuideRoute();
  for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  spies.forEach((spy) => spy.mockRestore());
});

test('whether a route is kept: asked after a queued removal, false with the feature off', async () => {
  setActiveGpsOwner(1);
  await save();
  await expect(guideRouteKept()).resolves.toBe(true);
  mockEnabled = false;
  await expect(guideRouteKept()).resolves.toBe(false);
  mockEnabled = true;
  void clearGuideRoute();
  await expect(guideRouteKept()).resolves.toBe(false);
});

describe('for the ride being recorded (A1)', () => {
  test('its owner gets the route also with nobody signed in; the screen gets nothing then', async () => {
    await save();
    lockGpsOwner();
    await expect(loadGuideRouteOfRide(1)).resolves.toEqual(ROUTE);
    await expect(loadGuideRoute()).resolves.toBeNull();
    // As in an app Android started without a screen.
    __closeGuideRouteStoreForTests();
    await expect(loadGuideRouteOfRide(1)).resolves.toEqual(ROUTE);
  });

  test('nobody else: another ride owner, or another account signed in, also during the reading', async () => {
    await save();
    lockGpsOwner();
    await expect(loadGuideRouteOfRide(2)).resolves.toBeNull();
    setOfflineGpsOwner(2);
    await expect(loadGuideRouteOfRide(1)).resolves.toBeNull();
    lockGpsOwner();
    __closeGuideRouteStoreForTests();
    store.getItemAsync.mockImplementationOnce(async (key) => {
      setOfflineGpsOwner(2);
      return keystore.get(key) ?? null;
    });
    await expect(loadGuideRouteOfRide(1)).resolves.toBeNull();
  });

  test('it writes nothing, makes no key or file and removes nothing', async () => {
    await expect(loadGuideRouteOfRide(1)).resolves.toBeNull();
    expect(hasFile()).toBe(false);
    await save();
    const kept = stored();
    jest.clearAllMocks();
    await loadGuideRouteOfRide(1);
    await loadGuideRouteOfRide(2);
    store.getItemAsync.mockRejectedValue(new Error('locked'));
    __closeGuideRouteStoreForTests();
    await expect(loadGuideRouteOfRide(1)).resolves.toBeNull();
    expect(store.setItemAsync).not.toHaveBeenCalled();
    expect(store.deleteItemAsync).not.toHaveBeenCalled();
    expect(mmkv.deleteMMKV).not.toHaveBeenCalled();
    expect(stored()).toBe(kept);
    mockEnabled = false;
    await expect(loadGuideRouteOfRide(1)).resolves.toBeNull();
  });
});
