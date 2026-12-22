import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { API_PATHS, API_PATHS_FULL, mobileActivityPaths } from '@4velo/api-client';

const mockStore = new Map<string, string>();
jest.mock('../../src/services/mmkvStorage', () => ({
  createAppMmkv: () => ({
    // The language is read while this file is still being loaded.
    getString: (key: string) => mockStore?.get(key),
    set: (key: string, value: string) => void mockStore.set(key, value),
    remove: (key: string) => void mockStore.delete(key),
  }),
}));
jest.mock('../../src/services/FirebaseService', () => ({ firebaseCapture: jest.fn() }));

import { usePlatformNotices } from '../../src/hooks/usePlatformNotices';
import { NoticeService, api, type PlatformNoticeDto } from '../../src/services/api';

const FIVE_MINUTES = 5 * 60 * 1000;
const notice = (id: number, severity: PlatformNoticeDto['severity'] = 'info', ends_at: string | null = null) =>
  ({
    id, severity, ends_at, dismissible: true, starts_at: '2026-12-20T08:00:00Z',
    title_pl: `Tytuł ${id}`, title_en: `Title ${id}`, body_pl: 'Treść', body_en: 'Body',
  }) satisfies PlatformNoticeDto;

describe('addresses', () => {
  test('the notices are asked for at the full address of the server', async () => {
    const asked: string[] = [];
    const { adapter, baseURL } = api.defaults;
    api.defaults.baseURL = 'https://lab.example.test';
    api.defaults.adapter = async (config) => {
      asked.push(api.getUri(config));
      return { data: { notices: [notice(1)] }, status: 200, statusText: 'OK', headers: {}, config };
    };
    try {
      await expect(NoticeService.getActive()).resolves.toEqual([notice(1)]);
      await NoticeService.getActive('a1');
    } finally {
      api.defaults.adapter = adapter;
      api.defaults.baseURL = baseURL;
    }
    expect(asked).toEqual([
      'https://lab.example.test/api/core/notices/active/',
      'https://lab.example.test/api/core/notices/active/?tenant_id=a1',
    ]);
  });

  test('every address for the app starts with /api/ and matches the one for the admin', () => {
    expect(API_PATHS_FULL).toEqual(
      Object.fromEntries(Object.entries(API_PATHS).map(([name, path]) => [name, `/api${path}`])),
    );
    for (const [name, build] of Object.entries(mobileActivityPaths)) {
      expect([name, (build as (id: never) => string)(1 as never)]).toEqual([name, expect.stringMatching(/^\/api\/.+\/$/)]);
    }
  });
});

describe('notices on Today', () => {
  let getActive: jest.SpyInstance;
  let seen: ReturnType<typeof usePlatformNotices>;
  let tree: ReactTestRenderer;

  function Probe({ tenantId }: { tenantId: string | null }) {
    seen = usePlatformNotices(tenantId);
    return null;
  }
  const open = (tenantId: string | null = null) =>
    act(async () => {
      tree = create(<Probe tenantId={tenantId} />);
    });
  const wait = (ms = FIVE_MINUTES) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));

  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-12-20T10:00:00Z') });
    mockStore.clear();
    getActive = jest.spyOn(NoticeService, 'getActive');
  });
  afterEach(() => {
    act(() => tree.unmount());
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  test('the most important one comes first, then the order of the server', async () => {
    getActive.mockResolvedValue([notice(1, 'warning'), notice(2), notice(3), notice(4, 'critical')]);
    await open();
    const order: (number | undefined)[] = [];
    for (let i = 0; i < 5; i += 1) {
      order.push(seen.notice?.id);
      const id = seen.notice?.id;
      if (id) act(() => seen.dismiss(id));
    }
    expect(order).toEqual([4, 1, 2, 3, undefined]);
    expect(getActive).toHaveBeenCalledTimes(1); // closing does not need the network
  });

  test('a closed one does not come back, also after a restart', async () => {
    getActive.mockResolvedValue([notice(1)]);
    await open();
    act(() => seen.dismiss(1));
    expect(seen.notice).toBeNull();
    await wait();
    expect(seen.notice).toBeNull();
    act(() => tree.unmount());
    await open();
    expect(getActive).toHaveBeenCalledTimes(3);
    expect(seen.notice).toBeNull();
  });

  test('a phone that cannot write still closes it', async () => {
    getActive.mockResolvedValue([notice(1)]);
    const set = jest.spyOn(mockStore, 'set').mockImplementation(() => {
      throw new Error('storage');
    });
    await open();
    act(() => seen.dismiss(1));
    await wait();
    expect(seen.notice).toBeNull();
    set.mockRestore();
  });

  test('a lost connection does not take it away before its end', async () => {
    getActive.mockResolvedValueOnce([notice(1, 'critical', '2026-12-20T10:07:00Z')]);
    getActive.mockRejectedValue(new Error('Network Error'));
    await open();
    await wait();
    expect(seen.notice?.id).toBe(1);
    await wait();
    expect(seen.notice).toBeNull();
  });

  test('one withdrawn on the server disappears', async () => {
    getActive.mockResolvedValueOnce([notice(1)]).mockResolvedValue([]);
    await open();
    expect(seen.notice?.id).toBe(1);
    await wait();
    expect(seen.notice).toBeNull();
  });

  test('a late answer for the previous club does not replace the new one', async () => {
    let answerLate!: (value: PlatformNoticeDto[]) => void;
    getActive.mockReturnValueOnce(new Promise((resolve) => (answerLate = resolve)));
    getActive.mockResolvedValue([notice(2)]);
    await open(null);
    await act(async () => tree.update(<Probe tenantId="a1" />));
    await act(async () => answerLate([notice(1)]));
    expect(getActive).toHaveBeenLastCalledWith('a1');
    expect(seen.notice?.id).toBe(2);
  });
});
