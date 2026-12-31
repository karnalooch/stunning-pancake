import * as SecureStore from 'expo-secure-store';
import { __resetMMKVMock } from '../__mocks__/react-native-mmkv';
import type { ActivityItem, CityHubSummary } from '../../src/services/api';
import { lockGpsOwner, setActiveGpsOwner, setOfflineGpsOwner } from '../../src/services/gpsOwner';
import { __closeHistoryStoreForTests, readHistory } from '../../src/services/historyStore';
import { OfflineCacheService } from '../../src/services/OfflineCacheService';

jest.mock('expo-crypto', () => ({ getRandomBytesAsync: async (size: number) => new Uint8Array(size).fill(171) }));

const mockMem = new Map<string, string>();

jest.mock('../../src/bootstrap/storage', () => ({
  getAppStorage: () => ({
    getString: (key: string) => mockMem.get(key),
    set: (key: string, value: string) => {
      mockMem.set(key, value);
    },
    delete: (key: string) => {
      mockMem.delete(key);
    },
    clearAll: () => mockMem.clear(),
    getAllKeys: () => [...mockMem.keys()],
    contains: (key: string) => mockMem.has(key),
  }),
}));

function ride(id: number): ActivityItem {
  return {
    id,
    type: 'BIKE',
    start_time: '2026-09-19T08:00:00.000Z',
    end_time: '2026-09-19T09:00:00.000Z',
    distance: 30_000,
    duration: 3600,
    is_verified: true,
    verification_score: 1,
  };
}

const city = (name: string) => ({ city_of_week: { name } }) as unknown as CityHubSummary;
const ids = () => readHistory()?.items.map((item) => item.id) ?? null;
/** Every write and removal of the history that was asked for is done. */
const done = () => OfflineCacheService.loadHistory();

describe('OfflineCacheService', () => {
  beforeEach(async () => {
    mockMem.clear();
    __resetMMKVMock();
    __closeHistoryStoreForTests();
    const keystore = new Map<string, string>();
    jest.mocked(SecureStore.isAvailableAsync).mockResolvedValue(true);
    jest.mocked(SecureStore.getItemAsync).mockImplementation(async (key) => keystore.get(key) ?? null);
    jest.mocked(SecureStore.setItemAsync).mockImplementation(async (key, value) => void keystore.set(key, value));
    jest.mocked(SecureStore.deleteItemAsync).mockImplementation(async (key) => void keystore.delete(key));
    setActiveGpsOwner(null);
    setActiveGpsOwner(1);
    OfflineCacheService.setHistory([ride(1)], OfflineCacheService.currentOwner());
    OfflineCacheService.setCityHub(city('A'), OfflineCacheService.currentOwner());
    await done();
  });

  test('the history is not in the ordinary store, and one left there by an older version goes at launch', () => {
    expect(ids()).toEqual([1]);
    expect([...mockMem.keys()]).toEqual(['cache_city_hub']);
    mockMem.set('cache_activity_history', JSON.stringify({ savedAt: Date.now(), owner: 1, data: [ride(5)] }));
    OfflineCacheService.dropExpired();
    expect([...mockMem.keys()]).toEqual(['cache_city_hub']);
    expect(ids()).toEqual([1]);
  });

  test('clear removes the ride history and the city hub', () => {
    expect(ids()).toEqual([1]);
    expect(OfflineCacheService.getCityHub()).toEqual(city('A'));
    OfflineCacheService.clear();
    expect(ids()).toBeNull();
    expect(OfflineCacheService.getCityHub()).toBeNull();
    expect(mockMem.size).toBe(0);
  });

  test('another account, or nobody, never sees it, even if it was not cleared', () => {
    setActiveGpsOwner(2);
    expect([ids(), OfflineCacheService.getCityHub()]).toEqual([null, null]);
    lockGpsOwner();
    expect([ids(), OfflineCacheService.getCityHub()]).toEqual([null, null]);
    setOfflineGpsOwner(1); // the same rider without coverage
    expect(ids()).toEqual([1]);
    expect(OfflineCacheService.getCityHub()).toEqual(city('A'));
  });

  test('an answer to A that arrives after B signed in is not stored', async () => {
    const owner = OfflineCacheService.currentOwner();
    setActiveGpsOwner(2);
    OfflineCacheService.setCityHub(city('B'), OfflineCacheService.currentOwner());
    OfflineCacheService.setCityHub(city('A, late'), owner);
    OfflineCacheService.setHistory([ride(9)], owner);
    await done();
    expect(OfflineCacheService.getCityHub()).toEqual(city('B'));
    expect(ids()).toBeNull();
    expect([...mockMem.values()].join()).not.toContain('late');
  });

  describe('city data older than 15 minutes is deleted, not only hidden', () => {
    const MINUTE = 60_000;
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());
    const savedAgo = (ms: number, owner = 1) =>
      JSON.stringify({ savedAt: Date.now() - ms, owner, data: city('A') });

    test('a fresh one stays, at the start of the app and when read', () => {
      mockMem.set('cache_city_hub', savedAgo(14 * MINUTE));
      OfflineCacheService.dropExpired();
      expect(OfflineCacheService.getCityHub()).toEqual(city('A'));
      expect(mockMem.has('cache_city_hub')).toBe(true);
    });

    test.each<[string, () => string]>([
      ['of this account', () => savedAgo(16 * MINUTE)],
      ['of another account', () => savedAgo(16 * MINUTE, 2)],
      ['with a damaged text', () => '{"savedAt":'],
      ['without the time', () => '{"owner":1,"data":[]}'],
      ['from the future, after the clock was turned back', () => savedAgo(-60 * MINUTE)],
    ])('an old one %s: gone at the start of the app, also when nobody is signed in', (_name, old) => {
      setActiveGpsOwner(null);
      mockMem.clear();
      mockMem.set('cache_city_hub', old());
      OfflineCacheService.dropExpired();
      expect(mockMem.size).toBe(0);
    });

    test('reading deletes it', () => {
      mockMem.set('cache_city_hub', savedAgo(16 * MINUTE));
      expect(OfflineCacheService.getCityHub()).toBeNull();
      expect(mockMem.size).toBe(0);
    });

    test('the app stays open and reads nothing: gone by itself, a newer one in its own time', () => {
      mockMem.clear();
      OfflineCacheService.setCityHub(city('A'), OfflineCacheService.currentOwner());
      jest.advanceTimersByTime(10 * MINUTE);
      OfflineCacheService.setCityHub(city('B'), OfflineCacheService.currentOwner());
      jest.advanceTimersByTime(10 * MINUTE);
      expect(mockMem.size).toBe(1);
      jest.advanceTimersByTime(6 * MINUTE);
      expect(mockMem.size).toBe(0);
    });
  });

  test('an entry of an older version, without an account, is not shown', () => {
    mockMem.set('cache_city_hub', JSON.stringify({ savedAt: Date.now(), data: city('?') }));
    expect(OfflineCacheService.getCityHub()).toBeNull();
  });
});
