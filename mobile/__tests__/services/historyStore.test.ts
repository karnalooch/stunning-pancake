/** The ride history kept for use without coverage: 30 days, encrypted, one account. */
import * as SecureStore from 'expo-secure-store';
import {
  createMMKV,
  existsMMKV,
  __resetMMKVMock,
  __restartMMKVMock,
  __returnToAppMMKVMock,
} from '../__mocks__/react-native-mmkv';
import type { ActivityItem } from '../../src/services/api';
import { getActiveGpsOwner, getGpsSessionEpoch, lockGpsOwner, setActiveGpsOwner, setOfflineGpsOwner } from '../../src/services/gpsOwner';
import {
  __closeHistoryStoreForTests,
  clearHistory,
  HISTORY_KEY_ALIAS,
  HISTORY_STORAGE_ID,
  openHistory,
  readHistory,
  reconcileHistory,
  saveHistory,
} from '../../src/services/historyStore';

let mockByte = 171;
jest.mock('expo-crypto', () => ({ getRandomBytesAsync: async (size: number) => new Uint8Array(size).fill(mockByte++) }));

const store = jest.mocked(SecureStore);
let keystore = new Map<string, string>();
const DAY = 24 * 60 * 60_000;
const NOW = Date.parse('2026-12-01T10:00:00Z');
const ride = (id: number): ActivityItem => ({
  id, type: 'BIKE', start_time: '2026-11-30T08:00:00Z', end_time: '2026-11-30T09:00:00Z', distance: 30_000,
  duration: 3600, is_verified: true, verification_score: 1,
});
/** Who asks for the history now. */
const session = () => ({ owner: getActiveGpsOwner()!, epoch: getGpsSessionEpoch() });
const ids = () => readHistory()?.items.map((item) => item.id) ?? null;
const keys = () => (existsMMKV(HISTORY_STORAGE_ID) ? createMMKV({ id: HISTORY_STORAGE_ID }).getAllKeys() : []);
/** The app is killed and opened again, without coverage. */
const restart = async (owner: number | null = 1) => {
  __restartMMKVMock();
  __closeHistoryStoreForTests();
  lockGpsOwner();
  if (owner !== null) setOfflineGpsOwner(owner);
  await openHistory();
};

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
  __resetMMKVMock();
  __closeHistoryStoreForTests();
  mockByte = 171;
  keystore = new Map();
  store.isAvailableAsync.mockResolvedValue(true);
  store.getItemAsync.mockImplementation(async (key) => keystore.get(key) ?? null);
  store.setItemAsync.mockImplementation(async (key, value) => void keystore.set(key, value));
  store.deleteItemAsync.mockImplementation(async (key) => void keystore.delete(key));
  setActiveGpsOwner(null);
  setActiveGpsOwner(1);
  await saveHistory([ride(1)], session());
});
afterEach(() => {
  __returnToAppMMKVMock(); // #952: no store is used after its file was deleted
  jest.useRealTimers();
});

test('OFF-J3: its own file, AES-256, with a key kept in the keystore', () => {
  expect(keystore.get(HISTORY_KEY_ALIAS)).toBe('ab'.repeat(16));
  expect(createMMKV).toHaveBeenCalledWith({
    id: HISTORY_STORAGE_ID, encryptionKey: 'ab'.repeat(16), encryptionType: 'AES-256',
  });
});

test('only the fields of the list are stored: no route and no person', async () => {
  const sent = { ...ride(2), route_path: { coordinates: [[21.0123, 52.0123]] }, user_info: { username: 'somebody' } };
  await saveHistory([sent], session());
  const raw = createMMKV({ id: HISTORY_STORAGE_ID }).getString('history_1')!;
  expect(raw).not.toMatch(/52\.0123|route|somebody/);
  expect(readHistory()).toEqual({ savedAt: NOW, items: [ride(2)] });
});

test('OFF-J1: there after 16 minutes, 29 days and a restart; gone after 31 days, also from the phone', async () => {
  jest.setSystemTime(NOW + 16 * 60_000);
  await restart();
  expect(readHistory()).toEqual({ savedAt: NOW, items: [ride(1)] });
  jest.setSystemTime(NOW + 29 * DAY);
  await restart();
  expect(ids()).toEqual([1]);
  jest.setSystemTime(NOW + 31 * DAY);
  expect(ids()).toBeNull(); // the app stayed open
  await restart(null);
  expect(keys()).toEqual([]);
});

test('a clock turned back by up to a day keeps it, one turned back further does not', async () => {
  jest.setSystemTime(NOW - DAY);
  expect(ids()).toEqual([1]);
  jest.setSystemTime(NOW - DAY - 1);
  expect(ids()).toBeNull();
  await restart();
  expect(keys()).toEqual([]);
});

describe('OFF-J2: the end of the session', () => {
  test('what is open is emptied at once, before anything is awaited; the key goes with it', async () => {
    const cleared = clearHistory();
    expect(keys()).toEqual([]);
    await cleared;
    expect(keystore.size).toBe(0);
    await restart();
    expect([ids(), existsMMKV(HISTORY_STORAGE_ID)]).toEqual([null, true]);
  });

  test('also when the store was not opened since the start, and when the keystore fails', async () => {
    __restartMMKVMock();
    __closeHistoryStoreForTests();
    store.deleteItemAsync.mockRejectedValueOnce(new Error('busy'));
    await clearHistory();
    expect(existsMMKV(HISTORY_STORAGE_ID)).toBe(false);
  });

  test('an answer being written while the rider signs out does not come back', async () => {
    const saving = saveHistory([ride(9)], session());
    setActiveGpsOwner(null);
    void clearHistory();
    await saving;
    setActiveGpsOwner(1);
    await openHistory();
    expect([ids(), keys()]).toEqual([null, []]);
  });

  /** A signs out, and somebody (or A again) signs in. */
  const signOutAndIn = (...owners: number[]) => {
    for (const owner of owners) {
      setActiveGpsOwner(null);
      void clearHistory();
      setActiveGpsOwner(owner);
    }
  };

  test.each([
    ['A signs out and in again', [1]],
    ['B signs in between', [2, 1]],
  ])('%s: a late answer from the first session is dropped, one of the new session is kept', async (_name, owners) => {
    const first = session();
    signOutAndIn(...owners);
    await saveHistory([ride(9)], first);
    expect([ids(), keys()]).toEqual([null, []]);
    await saveHistory([ride(10)], session());
    expect(ids()).toEqual([10]);
  });

  test.each([
    ['A signs out and in again', [1]],
    ['B signs in between', [2, 1]],
  ])('%s while the store is being opened for the answer: dropped too', async (_name, owners) => {
    await restart();
    __restartMMKVMock();
    __closeHistoryStoreForTests();
    let open!: () => void;
    const reading = new Promise<void>((resolve) => { open = resolve; });
    const asked = jest.fn();
    store.getItemAsync.mockImplementationOnce(async (key) => {
      asked();
      await reading;
      return keystore.get(key) ?? null;
    });
    const saving = saveHistory([ride(9)], session());
    for (let i = 0; i < 5; i += 1) await Promise.resolve();
    expect(asked).toHaveBeenCalled();
    // Only the sessions change: what is written then must not wait for a removal to undo it.
    for (const owner of owners) {
      setActiveGpsOwner(null);
      setActiveGpsOwner(owner);
    }
    open();
    await saving;
    expect(ids()).toEqual([1]);
  });

  test('the next account in the same run of the app gets a new key, and reads its own after a restart', async () => {
    setActiveGpsOwner(null);
    void clearHistory();
    setActiveGpsOwner(2);
    await saveHistory([ride(20)], session());
    expect(keystore.get(HISTORY_KEY_ALIAS)).toBe('ac'.repeat(16));
    await restart(2);
    expect([ids(), keys()]).toEqual([[20], ['history_2']]);
  });
});

describe('another account', () => {
  test('never reads it, nor does nobody; an answer for the previous one is dropped', async () => {
    const ofA = session();
    setActiveGpsOwner(2);
    expect(ids()).toBeNull();
    await saveHistory([ride(9)], ofA);
    lockGpsOwner();
    expect(ids()).toBeNull();
    setOfflineGpsOwner(1);
    expect(ids()).toEqual([1]);
  });

  test('confirmed by the server: the history of the previous one goes with its key; its own stays', async () => {
    await reconcileHistory(1);
    expect(ids()).toEqual([1]);
    setActiveGpsOwner(2);
    await reconcileHistory(2);
    expect([keys(), keystore.size]).toEqual([[], 0]);
  });
});

test.each([
  ['there is no keystore', () => store.isAvailableAsync.mockResolvedValue(false)],
  ['the keystore does not answer', () => store.getItemAsync.mockRejectedValue(new Error('busy'))],
  ['the key was not stored', () => store.setItemAsync.mockResolvedValue(undefined)],
])('%s: nothing is stored in any other way', async (_name, breakIt) => {
  await clearHistory();
  breakIt();
  await saveHistory([ride(1)], session());
  expect([ids(), keys()]).toEqual([null, []]);
});

test('a damaged entry is no history and is deleted', async () => {
  createMMKV({ id: HISTORY_STORAGE_ID }).set('history_1', '{"v":1,');
  expect(ids()).toBeNull();
  await openHistory();
  expect(keys()).toEqual([]);
});
