/**
 * The kept history is shown only after a failure that is not a refusal, never before an answer, and
 * an answer only to the account that asked. The screens, the hook and the store are real.
 */
import React from 'react';
import * as SecureStore from 'expo-secure-store';
import TestRenderer, { act } from 'react-test-renderer';
import { __resetMMKVMock } from '../__mocks__/react-native-mmkv';

const mockHistory = jest.fn();
const mockDetail = jest.fn();
jest.mock('../../src/services/api', () => ({
  ActivityService: { getHistory: () => mockHistory(), getDetail: () => mockDetail() },
}));
let mockTries = 1;
jest.mock('../../src/services/apiRetry', () => ({
  withRetry: (load: () => Promise<unknown>) => jest.requireActual('../../src/services/apiRetry').withRetry(load, mockTries, 1),
}));
jest.mock('../../src/hooks/useGameProgress', () => ({ useGameProgress: () => ({ progression: { streakDays: 0 } }) }));
jest.mock('expo-crypto', () => ({ getRandomBytesAsync: async (size: number) => new Uint8Array(size).fill(171) }));
jest.mock('../../src/services/FirebaseService', () => ({ firebaseCapture: jest.fn(), setAnalyticsEvent: jest.fn() }));
jest.mock('react-native-safe-area-context', () =>
  jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
// The styles of the two old screens are native; colours do not matter here.
jest.mock('react-native-unistyles', () => {
  const colors = new Proxy({}, { get: () => '#000000' });
  return {
    StyleSheet: { create: (styles: unknown) => (typeof styles === 'function' ? styles({ colors }) : styles) },
    useUnistyles: () => ({ theme: { colors }, rt: { themeName: 'light' } }),
  };
});
jest.mock('../../src/components/RideMapView', () => ({ RideMapView: () => null }));
jest.mock('../../src/map/useRideHoldsMaps', () => ({ useRideHoldsMaps: () => false }));

import { useRiderStats } from '../../src/hooks/useRiderStats';
import { WAITING_LIST_CHECK_MS } from '../../src/hooks/useWaitingRideList';
import { ActivityDetailScreen } from '../../src/screens/ActivityDetailScreen';
import { ActivityAlpine } from '../../src/screens/alpine/ActivityAlpine';
import { HistoryAlpine } from '../../src/screens/alpine/HistoryAlpine';
import { PerformanceTrendsScreen } from '../../src/screens/PerformanceTrendsScreen';
import { TrainingLogScreen } from '../../src/screens/TrainingLogScreen';
import { AuthAppError, NetworkAppError } from '../../src/services/appError';
import { __setGpsStorageForTests } from '../../src/services/gpsEncryptedStorage';
import { lockGpsOwner, setActiveGpsOwner, subscribeActiveGpsOwner } from '../../src/services/gpsOwner';
import { __closeHistoryStoreForTests, readHistory } from '../../src/services/historyStore';
import { OfflineCacheService } from '../../src/services/OfflineCacheService';
import { listWaitingRides } from '../../src/services/waitingRides';

const RIDE = {
  id: 7, type: 'BIKE', distance: 12_400, duration: 3600, start_time: '2026-07-01T08:00:00Z', end_time: null,
  is_verified: true, verification_score: 1,
};
const failure = (status?: number) => new NetworkAppError('x', { status });
const REFUSALS: [string, Error][] = [['403', failure(403)], ['the last 401', new AuthAppError('x')]];
const NO_DECISION: [string, Error][] = [
  ['no answer', failure()], ['408', failure(408)], ['429', failure(429)], ['503', failure(503)],
];

const writes = jest.fn();
const outbox = new Map([['pending_finalizations', JSON.stringify([{ activity_id: -5, owner_user_id: 1, distance_m: 5, attempts: 0 }])]]);
const keptIds = () => readHistory()?.items.map((item) => item.id) ?? null;
let trees: TestRenderer.ReactTestRenderer[] = [];

const settle = () => act(async () => {
  for (let i = 0; i < 5; i += 1) await new Promise((r) => setImmediate(r));
});
async function waitFor(isDone: () => boolean) {
  for (let i = 0; i < 100 && !isDone(); i += 1) await act(async () => new Promise((r) => setTimeout(r, 5)));
  await settle();
}
async function show(element: React.ReactElement) {
  let tree!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    tree = TestRenderer.create(element);
  });
  trees.push(tree);
  await settle();
  return tree;
}
const textOf = (tree: TestRenderer.ReactTestRenderer) =>
  tree.root.findAllByType('Text' as never).map((n) => [n.props.children].flat().join('')).join('|');
/** The results at every render, so also what was shown for a moment. */
async function results() {
  const seen: ReturnType<typeof useRiderStats>[] = [];
  const Reader = () => {
    seen.push(useRiderStats());
    return null;
  };
  await show(<Reader />);
  return seen;
}

beforeEach(async () => {
  __resetMMKVMock();
  __closeHistoryStoreForTests();
  const keystore = new Map<string, string>();
  jest.mocked(SecureStore.isAvailableAsync).mockResolvedValue(true);
  jest.mocked(SecureStore.getItemAsync).mockImplementation(async (key) => keystore.get(key) ?? null);
  jest.mocked(SecureStore.setItemAsync).mockImplementation(async (key, value) => void keystore.set(key, value));
  jest.mocked(SecureStore.deleteItemAsync).mockImplementation(async (key) => void keystore.delete(key));
  mockTries = 1;
  mockHistory.mockReset();
  mockDetail.mockReset();
  writes.mockClear();
  __setGpsStorageForTests({ getString: (key) => outbox.get(key), set: writes, delete: writes });
  setActiveGpsOwner(null);
  setActiveGpsOwner(1);
  OfflineCacheService.setHistory([RIDE], OfflineCacheService.currentOwner());
  await OfflineCacheService.loadHistory();
  expect(keptIds()).toEqual([7]);
});
afterEach(() => {
  act(() => trees.forEach((tree) => tree.unmount()));
  trees = [];
  // Whatever happens to the copy, a ride waiting to be sent is not touched.
  expect(writes).not.toHaveBeenCalled();
  expect(listWaitingRides(1)?.map((ride) => ride.id)).toEqual([-5]);
  __setGpsStorageForTests(null);
});

test.each(REFUSALS)('%s: an error without rides at any moment, and no copy for the next screen', async (_name, cause) => {
  mockHistory.mockRejectedValue(cause);
  const seen = await results();
  expect(seen.at(-1)).toMatchObject({ items: [], error: true, offline: false, savedAt: null });
  expect(seen.every((stats) => stats.items.length === 0)).toBe(true);
  expect(keptIds()).toBeNull();
});

test.each(NO_DECISION)('%s: the kept rides', async (_name, cause) => {
  mockHistory.mockRejectedValue(cause);
  expect((await results()).at(-1)).toMatchObject({ items: [{ id: 7 }], error: false, offline: true, savedAt: expect.any(Number) });
  expect(keptIds()).toEqual([7]);
});

test.each<[string, Error]>([['404', failure(404)], ['a fault of the app', new TypeError('x')]])(
  '%s: neither a refusal nor a lack of an answer: not shown, and not removed',
  async (_name, cause) => {
    mockHistory.mockRejectedValue(cause);
    expect((await results()).at(-1)).toMatchObject({ items: [], error: true });
    expect(keptIds()).toEqual([7]);
  },
);

test('a refusal for A that comes when B is signed in does not remove the history of B', async () => {
  const ofA = OfflineCacheService.currentOwner();
  setActiveGpsOwner(2);
  OfflineCacheService.setHistory([{ ...RIDE, id: 20 }], OfflineCacheService.currentOwner());
  await OfflineCacheService.loadHistory();
  await expect(OfflineCacheService.historyAfter(failure(403), ofA)).resolves.toBeNull();
  await expect(OfflineCacheService.historyAfter(failure(503), ofA)).resolves.toBeNull();
  expect(keptIds()).toEqual([20]);
});

/** What a screen shows, with the request still open: `answer` ends it. */
function open(request: jest.Mock) {
  let resolve!: (value: unknown) => void;
  let reject!: (cause: unknown) => void;
  request.mockReturnValueOnce(new Promise((yes, no) => { resolve = yes; reject = no; }));
  const after = async (end: () => void) => {
    await act(async () => end());
    await settle();
  };
  return { success: (value: unknown) => after(() => resolve(value)), failure: (cause: Error) => after(() => reject(cause)) };
}
const DISTANCE = /12[.,]4/;
const OF_B = { ...RIDE, distance: 55_500 };
const DISTANCE_OF_B = /55[.,]5/;

describe.each<[string, () => React.ReactElement, jest.Mock, (ride: typeof RIDE) => unknown]>([
  ['History', () => <HistoryAlpine onBack={() => undefined} onOpenActivity={() => undefined} />, mockHistory, (ride) => [ride]],
  ['one ride', () => <ActivityAlpine activityId={7} onBack={() => undefined} />, mockDetail, (ride) => ride],
  ['the old training log', () => <TrainingLogScreen onBack={() => undefined} />, mockHistory, (ride) => [ride]],
  ['the old trends', () => <PerformanceTrendsScreen />, mockHistory, (ride) => [ride]],
  ['the old view of one ride', () => <ActivityDetailScreen activityId={7} />, mockDetail, (ride) => ride],
])('%s', (screen, element, request, answerWith) => {
  test.each(REFUSALS)('%s comes late: nothing before it, nothing after it, and the copy is gone', async (_name, cause) => {
    const server = open(request);
    const tree = await show(element());
    expect(textOf(tree)).not.toMatch(DISTANCE);
    await server.failure(cause);
    expect(textOf(tree)).not.toMatch(DISTANCE);
    expect(keptIds()).toBeNull();
  });

  test.each(NO_DECISION)('%s comes late: the kept ride only after it', async (_name, cause) => {
    const server = open(request);
    const tree = await show(element());
    expect(textOf(tree)).not.toMatch(DISTANCE);
    await server.failure(cause);
    expect(textOf(tree)).toMatch(DISTANCE);
    expect(keptIds()).toEqual([7]);
  });

  test('B signs in on the open screen, then the answer for A comes: only the ride of B', async () => {
    const forA = open(request);
    const tree = await show(element());
    const forB = open(request);
    await act(async () => setActiveGpsOwner(2));
    await forA.success(answerWith(RIDE));
    expect(textOf(tree)).not.toMatch(DISTANCE);
    await forB.success(answerWith(OF_B));
    expect(textOf(tree)).toMatch(DISTANCE_OF_B);
    expect(textOf(tree)).not.toMatch(DISTANCE);
    if (request === mockHistory) expect(readHistory()?.items.map((item) => item.distance)).toEqual([OF_B.distance]);
  });

  test('what A already sees goes at once with the account, before B gets an answer', async () => {
    request.mockResolvedValueOnce(answerWith(RIDE));
    const tree = await show(element());
    expect(textOf(tree)).toMatch(DISTANCE);
    const forB = open(request);
    await act(async () => setActiveGpsOwner(2));
    expect(textOf(tree)).not.toMatch(DISTANCE);
    await forB.failure(failure(503));
    expect(textOf(tree)).not.toMatch(DISTANCE);
  });

  test('A signs out and in again: the answer from before does not count, also when it is a refusal', async () => {
    const before = open(request);
    const tree = await show(element());
    await act(async () => setActiveGpsOwner(null));
    open(request);
    await act(async () => setActiveGpsOwner(1));
    await before.success(answerWith(RIDE));
    expect(textOf(tree)).not.toMatch(DISTANCE);
    expect(keptIds()).toEqual([7]);
  });

  test('the account is not known: nothing is asked or shown until it is', async () => {
    setActiveGpsOwner(null);
    request.mockResolvedValue(answerWith(RIDE));
    const tree = await show(element());
    expect(textOf(tree)).not.toMatch(DISTANCE);
    expect(request).not.toHaveBeenCalled();
    await act(async () => setActiveGpsOwner(1));
    await settle();
    expect(textOf(tree)).toMatch(DISTANCE);
  });

  if (screen !== 'History') return;
  test('a ride waiting to be sent is there while the server is asked, and after a refusal', async () => {
    const server = open(request);
    const tree = await show(element());
    const isWaitingShown = () => tree.root.findAllByProps({ testID: 'history-waiting--5' }).length > 0;
    expect(isWaitingShown()).toBe(true);
    await server.failure(failure(403));
    expect(isWaitingShown()).toBe(true);
  });

  test('the waiting row goes when the account changes and comes back after reopening for its owner', async () => {
    request.mockResolvedValue(answerWith(RIDE));
    const tree = await show(element());
    const rows = (view: TestRenderer.ReactTestRenderer) => view.root.findAllByProps({ testID: 'history-waiting--5' });
    expect(rows(tree)).not.toHaveLength(0);
    await act(async () => setActiveGpsOwner(2));
    expect(rows(tree)).toHaveLength(0);
    __setGpsStorageForTests(null);
    __setGpsStorageForTests({ getString: (key) => outbox.get(key), set: writes, delete: writes });
    const reopened = await show(element());
    expect(rows(reopened)).toHaveLength(0);
    await act(async () => setActiveGpsOwner(1));
    expect(rows(reopened)).not.toHaveLength(0);
  });

  test('a throwing owner listener and a read failure hide A before the next poll and never refresh for A in B', async () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate'] });
    const stored = JSON.stringify([
      { activity_id: -5, owner_user_id: 1, distance_m: 5, attempts: 0 },
      { activity_id: -6, owner_user_id: 2, distance_m: 6, attempts: 0 },
    ]);
    let unavailable = false;
    __setGpsStorageForTests({
      getString: (key) => {
        if (unavailable) throw new Error('test GPS read failed');
        return key === 'pending_finalizations' ? stored : undefined;
      },
      set: writes,
      delete: writes,
    });
    const first = jest.fn(() => { throw new Error('test owner listener failed'); });
    const unsubscribe = subscribeActiveGpsOwner(first);
    const warning = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      request.mockResolvedValue([]);
      const tree = await show(element());
      const has = (id: number) => tree.root.findAllByProps({ testID: `history-waiting-${id}` }).length > 0;
      expect(has(-5)).toBe(true);
      expect(request).toHaveBeenCalledTimes(1);

      unavailable = true;
      const errors: unknown[] = [];
      await act(async () => {
        try { setActiveGpsOwner(2); } catch (error) { errors.push(error); }
      });
      expect(first).toHaveBeenCalledTimes(1);
      expect(has(-5)).toBe(false);
      expect(has(-6)).toBe(false);
      expect(errors).toEqual([]);
      expect(request).toHaveBeenCalledTimes(2);

      await act(async () => jest.advanceTimersByTimeAsync(WAITING_LIST_CHECK_MS));
      expect(has(-5)).toBe(false);
      expect(has(-6)).toBe(false);
      unavailable = false;
      await act(async () => jest.advanceTimersByTimeAsync(WAITING_LIST_CHECK_MS));
      expect(has(-5)).toBe(false);
      expect(has(-6)).toBe(true);
      expect(request).toHaveBeenCalledTimes(2);
      expect(writes).not.toHaveBeenCalled();
    } finally {
      unsubscribe();
      warning.mockRestore();
      jest.useRealTimers();
      __setGpsStorageForTests({ getString: (key) => outbox.get(key), set: writes, delete: writes });
    }
  });
});

describe('asked again', () => {
  const noItems = (seen: ReturnType<typeof useRiderStats>[]) => seen.every((stats) => stats.items.length === 0);

  test('the kept rides on the screen, then a late 403: hidden from the start, and gone', async () => {
    mockHistory.mockRejectedValueOnce(failure(503));
    const seen = await results();
    expect(seen.at(-1)).toMatchObject({ items: [{ id: 7 }], offline: true });
    const from = seen.length;
    const server = open(mockHistory);
    await act(async () => void seen.at(-1)!.refresh());
    expect(seen.at(-1)).toMatchObject({ items: [], loading: true, offline: false, savedAt: null });
    await server.failure(failure(403));
    expect(seen.at(-1)).toMatchObject({ items: [], loading: false, error: true });
    expect(noItems(seen.slice(from))).toBe(true);
    expect(keptIds()).toBeNull();
  });

  test('the kept rides on the screen, then a late 503: back only after it', async () => {
    mockHistory.mockRejectedValueOnce(failure(503));
    const seen = await results();
    const server = open(mockHistory);
    await act(async () => void seen.at(-1)!.refresh());
    expect(seen.at(-1)!.items).toEqual([]);
    await server.failure(failure(503));
    expect(seen.at(-1)).toMatchObject({ items: [{ id: 7 }], offline: true, loading: false });
  });

  test('what the server said in this session stays while it is asked, goes with a 403 and does not come back', async () => {
    mockHistory.mockResolvedValueOnce([{ ...RIDE, id: 9 }]);
    const seen = await results();
    const server = open(mockHistory);
    await act(async () => void seen.at(-1)!.refresh());
    expect(seen.at(-1)).toMatchObject({ items: [{ id: 9 }], loading: true, offline: false });
    const from = seen.length;
    await server.failure(failure(403));
    mockHistory.mockRejectedValueOnce(failure(503));
    await act(async () => void seen.at(-1)!.refresh());
    await settle();
    expect(seen.at(-1)).toMatchObject({ items: [], error: true });
    expect(noItems(seen.slice(from))).toBe(true);
  });

  test('new credentials are being checked on the open screen: asked again only for the next account', async () => {
    mockHistory.mockResolvedValue([RIDE]);
    const seen = await results();
    act(() => lockGpsOwner());
    mockHistory.mockClear();
    const from = seen.length;
    await act(async () => void seen.at(-1)!.refresh());
    await settle();
    expect(mockHistory).not.toHaveBeenCalled();
    expect(noItems(seen.slice(from))).toBe(true);
    mockHistory.mockResolvedValue([{ ...RIDE, id: 20 }]);
    await act(async () => setActiveGpsOwner(2));
    await settle();
    expect(seen.at(-1)!.items.map((item) => item.id)).toEqual([20]);
  });
});

describe('the server is asked up to three times', () => {
  beforeEach(() => { mockTries = 3; });

  test('the kept rides come after the first failure, not after the last', async () => {
    mockHistory.mockRejectedValueOnce(failure(503));
    const second = open(mockHistory);
    const seen = await results();
    await waitFor(() => mockHistory.mock.calls.length === 2);
    expect(seen.at(-1)).toMatchObject({ items: [{ id: 7 }], offline: true, loading: true });
    await second.success([{ ...RIDE, id: 9 }]);
    expect(seen.at(-1)).toMatchObject({ items: [{ id: 9 }], offline: false, loading: false });
  });

  test('refused at the second time: they go, and do not come back with the third', async () => {
    mockHistory.mockRejectedValueOnce(failure(503)).mockRejectedValueOnce(failure(403));
    const third = open(mockHistory);
    const seen = await results();
    await waitFor(() => mockHistory.mock.calls.length === 3);
    expect(seen.at(-1)).toMatchObject({ items: [], loading: true });
    await third.failure(failure(503));
    expect(seen.at(-1)).toMatchObject({ items: [], error: true, loading: false });
    expect(keptIds()).toBeNull();
  });
});
