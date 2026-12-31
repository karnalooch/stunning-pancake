/** Why there are no results: no connection and an answer of the server are said differently (#515). */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

const mockHistory = jest.fn();
let mockCached: unknown[] | null = null;
jest.mock('../../src/services/api', () => ({ ActivityService: { getHistory: () => mockHistory() } }));
jest.mock('../../src/services/apiRetry', () => ({ withRetry: (load: () => Promise<unknown>) => load() }));
jest.mock('../../src/services/OfflineCacheService', () => ({
  OfflineCacheService: {
    currentOwner: () => ({ owner: 1, epoch: 0 }),
    historyAfter: async (cause: unknown) =>
      mockCached && jest.requireActual('../../src/services/appError').isTemporaryNetworkError(cause)
        ? { items: mockCached, savedAt: 5 }
        : null,
    setHistory: () => undefined,
  },
}));
jest.mock('../../src/hooks/useGameProgress', () => ({ useGameProgress: () => ({ progression: { streakDays: 0 } }) }));

import { useRiderStats } from '../../src/hooks/useRiderStats';
import { NetworkAppError } from '../../src/services/appError';
import { setActiveGpsOwner } from '../../src/services/gpsOwner';

test.each([
  ['no connection', new NetworkAppError('x', { status: undefined }), true],
  ['an answer of the server', new NetworkAppError('x', { status: 500 }), false],
])('%s', async (_name, cause, noConnection) => {
  mockHistory.mockRejectedValue(cause);
  let stats!: ReturnType<typeof useRiderStats>;
  const Reader = () => {
    stats = useRiderStats();
    return null;
  };
  await act(async () => {
    TestRenderer.create(<Reader />);
  });
  expect(stats).toMatchObject({ error: true, noConnection, items: [], loading: false });

  // The same reason is known when the rides come from the phone.
  mockCached = [{ id: 1 }];
  await act(async () => stats.refresh());
  mockCached = null;
  expect(stats).toMatchObject({ error: false, offline: true, noConnection, items: [{ id: 1 }], savedAt: 5 });
});

test('another account signs in while the tab stays open: the rides of the first one go at once', async () => {
  setActiveGpsOwner(1);
  mockHistory.mockResolvedValue([{ id: 1 }]);
  let stats!: ReturnType<typeof useRiderStats>;
  const Reader = () => {
    stats = useRiderStats();
    return null;
  };
  await act(async () => {
    TestRenderer.create(<Reader />);
  });
  expect(stats.items).toEqual([{ id: 1 }]);

  let answerA!: (items: unknown[]) => void;
  mockHistory.mockReturnValueOnce(new Promise((resolve) => { answerA = resolve; }));
  mockHistory.mockResolvedValue([{ id: 2 }]);
  act(() => void stats.refresh());
  act(() => setActiveGpsOwner(null));
  expect(stats).toMatchObject({ items: [], loading: true });
  await act(async () => setActiveGpsOwner(2));
  await act(async () => answerA([{ id: 1 }, { id: 3 }])); // asked for the first account
  expect(stats).toMatchObject({ items: [{ id: 2 }], loading: false });
});
