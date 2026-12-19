import type { ActivityItem, CityHubSummary } from '../../src/services/api';
import { lockGpsOwner, setActiveGpsOwner, setOfflineGpsOwner } from '../../src/services/gpsOwner';
import { OfflineCacheService } from '../../src/services/OfflineCacheService';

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
const ids = () => OfflineCacheService.getHistory()?.map((item) => item.id) ?? null;

describe('OfflineCacheService', () => {
  beforeEach(() => {
    mockMem.clear();
    setActiveGpsOwner(null);
    setActiveGpsOwner(1);
    OfflineCacheService.setHistory([ride(1)], 1);
    OfflineCacheService.setCityHub(city('A'), 1);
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

  test('an answer to A that arrives after B signed in is not stored', () => {
    const owner = OfflineCacheService.currentOwner();
    setActiveGpsOwner(2);
    OfflineCacheService.setCityHub(city('B'), 2);
    OfflineCacheService.setCityHub(city('A, late'), owner);
    OfflineCacheService.setHistory([ride(9)], owner);
    expect(OfflineCacheService.getCityHub()).toEqual(city('B'));
    expect(ids()).toBeNull();
    expect([...mockMem.values()].join()).not.toContain('late');
  });

  test('an entry of an older version, without an account, is not shown', () => {
    mockMem.set('cache_city_hub', JSON.stringify({ savedAt: Date.now(), data: city('?') }));
    expect(OfflineCacheService.getCityHub()).toBeNull();
  });
});
