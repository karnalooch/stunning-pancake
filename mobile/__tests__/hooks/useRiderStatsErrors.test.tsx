/** Why there are no results: no connection and an answer of the server are said differently (#515). */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

const mockHistory = jest.fn();
let mockCached: unknown[] | null = null;
jest.mock('../../src/services/api', () => ({ ActivityService: { getHistory: () => mockHistory() } }));
jest.mock('../../src/services/apiRetry', () => ({ withRetry: (load: () => Promise<unknown>) => load() }));
jest.mock('../../src/services/OfflineCacheService', () => ({
  OfflineCacheService: { currentOwner: () => null, getHistory: () => mockCached, setHistory: () => undefined },
}));
jest.mock('../../src/hooks/useGameProgress', () => ({ useGameProgress: () => ({ progression: { streakDays: 0 } }) }));

import { useRiderStats } from '../../src/hooks/useRiderStats';
import { NetworkAppError } from '../../src/services/appError';

test.each([
  ['no connection', new NetworkAppError('x', { status: undefined }), true],
  ['an answer of the server', new NetworkAppError('x', { status: 500 }), false],
  ['something else', new Error('x'), false],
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
  expect(stats).toMatchObject({ error: false, offline: true, noConnection, items: [{ id: 1 }] });
});
