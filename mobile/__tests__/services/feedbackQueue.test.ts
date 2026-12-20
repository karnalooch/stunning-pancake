/** Reports (#557): kept encrypted, sent once, only from the account that wrote them, never during a ride. */
import * as SecureStore from 'expo-secure-store';
import { AppState } from 'react-native';
import * as mmkv from 'react-native-mmkv';

const mockPost = jest.fn();
jest.mock('../../src/services/apiClient', () => ({ api: { post: (...args: unknown[]) => mockPost(...args) } }));
let mockRiding = false;
jest.mock('../../src/services/GpsSyncManager', () => ({ isRideTrackingActive: () => mockRiding }));
let mockNet: ((state: { isConnected: boolean }) => void)[] = [];
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {
    addEventListener: (cb: (state: { isConnected: boolean }) => void) => {
      mockNet.push(cb);
      return () => {
        mockNet = mockNet.filter((item) => item !== cb);
      };
    },
  },
}));
let mockUuid = 0;
jest.mock('expo-crypto', () => ({
  randomUUID: () => `id-${(mockUuid += 1)}`,
  getRandomBytesAsync: async (size: number) => new Uint8Array(size).fill(7),
}));

import { AuthAppError, NetworkAppError } from '../../src/services/appError';
import {
  __resetFeedbackQueueForTests,
  deleteFeedback,
  getFeedbackReports,
  saveFeedback,
  startFeedbackDelivery,
  type FeedbackDraft,
} from '../../src/services/feedbackQueue';
import { __closeFeedbackStorageForTests } from '../../src/services/feedbackStorage';
import { lockGpsOwner, setActiveGpsOwner, setOfflineGpsOwner } from '../../src/services/gpsOwner';

const { createMMKV, __resetMMKVMock } = mmkv as unknown as { createMMKV: jest.Mock; __resetMMKVMock: () => void };
const secure = SecureStore as jest.Mocked<typeof SecureStore>;
const keys = new Map<string, string>();
const DRAFT: FeedbackDraft = { category: 'BUG', message: ' Mapa znika ', screen: 'settings', diagnostics: { pending_points: 3 } };
const accept = async (_url: string, body: { report_id: string }) => ({ data: { id: 1, status: 'received', report_id: body.report_id } });
const refuse = (status?: number, retryAfterMs = 0) => async () => {
  throw new NetworkAppError('x', { status, retryAfterMs });
};
const run = (ms = 0) => jest.advanceTimersByTimeAsync(ms);
const ids = () => mockPost.mock.calls.map(([, body]) => body.report_id);
const restart = () => {
  __resetFeedbackQueueForTests();
  __closeFeedbackStorageForTests();
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-12-20T12:00:00Z'));
  jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: () => undefined } as never);
  __resetMMKVMock();
  createMMKV.mockClear();
  keys.clear();
  secure.isAvailableAsync.mockResolvedValue(true);
  secure.getItemAsync.mockImplementation(async (key) => keys.get(key) ?? null);
  secure.setItemAsync.mockImplementation(async (key, value) => void keys.set(key, value));
  mockPost.mockReset().mockImplementation(accept);
  mockRiding = false;
  mockUuid = 0;
  restart();
  setActiveGpsOwner(null);
  setActiveGpsOwner(1);
});
afterEach(() => {
  restart();
  jest.useRealTimers();
});

test('sends the report with exactly the agreed fields and removes it', async () => {
  startFeedbackDelivery();
  expect(await saveFeedback(DRAFT, 1)).toEqual({ id: 'id-1' });
  await run();
  expect(mockPost.mock.calls).toEqual([
    ['/api/activities/beta-feedback/',
      { report_id: 'id-1', category: 'BUG', message: 'Mapa znika', screen: 'settings', diagnostics: { pending_points: 3 } }],
  ]);
  expect(await getFeedbackReports()).toEqual([]);
});

test('the store is encrypted with its own key, not that of the GPS store', async () => {
  await saveFeedback(DRAFT, 1);
  expect(createMMKV.mock.calls).toEqual([[{ id: 'feedback-encrypted-v1', encryptionKey: '07'.repeat(32) }]]);
  expect([...keys.keys()]).toEqual(['4velo.feedback.mmkv.encryption-key-v1']);
});

test('without a keystore nothing is written in the open and the rider is told', async () => {
  secure.isAvailableAsync.mockResolvedValue(false);
  expect(await saveFeedback(DRAFT, 1)).toBe('failed');
  expect(createMMKV).not.toHaveBeenCalled();
});

test('a keystore that cannot answer now does not cost the old reports their key', async () => {
  await saveFeedback(DRAFT, 1);
  restart();
  secure.getItemAsync.mockRejectedValueOnce(new Error('locked'));
  expect(await getFeedbackReports()).toEqual([]);
  expect(await getFeedbackReports()).toHaveLength(1);
});

test('without coverage it waits, also through a restart, and goes by itself under the same id', async () => {
  mockPost.mockImplementation(refuse());
  startFeedbackDelivery();
  await saveFeedback(DRAFT, 1);
  await run();
  expect(await getFeedbackReports()).toHaveLength(1);
  restart();
  startFeedbackDelivery();
  await run();
  mockPost.mockImplementation(accept);
  await run(60_000);
  expect(new Set(ids())).toEqual(new Set(['id-1']));
  expect(await getFeedbackReports()).toEqual([]);
  const calls = mockPost.mock.calls.length;
  await run(60 * 60_000);
  expect(mockPost).toHaveBeenCalledTimes(calls);
});

test('coverage coming back brings the next attempt forward', async () => {
  mockPost.mockImplementation(refuse());
  startFeedbackDelivery();
  await saveFeedback(DRAFT, 1);
  await run(10 * 60_000);
  mockPost.mockClear().mockImplementation(accept);
  mockNet.forEach((cb) => cb({ isConnected: false }));
  mockNet.forEach((cb) => cb({ isConnected: true }));
  await run(5_000);
  expect(mockPost).toHaveBeenCalledTimes(1);
});

test('waits as long as the server asked, also when another report is written', async () => {
  mockPost.mockImplementation(refuse(429, 600_000));
  startFeedbackDelivery();
  await saveFeedback(DRAFT, 1);
  await run();
  mockPost.mockImplementation(accept);
  await saveFeedback(DRAFT, 1);
  await run(599_000);
  expect(mockPost).toHaveBeenCalledTimes(1);
  await run(2_000);
  expect(ids()).toEqual(['id-1', 'id-1', 'id-2']);
});

test.each([400, 413, 422])('%i: kept as refused, not repeated, and the next one still goes', async (status) => {
  mockPost.mockImplementationOnce(refuse(status));
  await saveFeedback(DRAFT, 1);
  await saveFeedback(DRAFT, 1);
  startFeedbackDelivery();
  await run(60 * 60_000);
  expect(ids()).toEqual(['id-1', 'id-2']);
  const left = await getFeedbackReports();
  expect(left.map(({ id, state, message }) => [id, state, message])).toEqual([['id-1', 'refused', 'Mapa znika']]);
  await deleteFeedback('id-1');
  expect(await getFeedbackReports()).toEqual([]);
});

test.each([404, 405, 403])('%i: an older server is asked once an hour', async (status) => {
  mockPost.mockImplementation(refuse(status));
  startFeedbackDelivery();
  await saveFeedback(DRAFT, 1);
  await run(59 * 60_000);
  expect(mockPost).toHaveBeenCalledTimes(1);
  await run(2 * 60_000);
  expect(mockPost).toHaveBeenCalledTimes(2);
  expect(await getFeedbackReports()).toHaveLength(1);
});

test('only an answer of the server counts: a Wi-Fi login page does not, the older server does', async () => {
  startFeedbackDelivery();
  for (const data of ['<html>Log in</html>', { report_id: 'other', status: 'received' }, null]) {
    mockPost.mockClear().mockResolvedValue({ data });
    if (data === '<html>Log in</html>') await saveFeedback(DRAFT, 1);
    await run(10 * 60_000);
    expect(mockPost).toHaveBeenCalled();
    expect(await getFeedbackReports()).toHaveLength(1);
  }
  mockPost.mockResolvedValue({ data: { id: 4, status: 'received', message: 'Thank you' } });
  await run(10 * 60_000);
  expect(await getFeedbackReports()).toEqual([]);
});

describe('accounts', () => {
  test('a report never goes out, nor shows, under another account; its owner sends it later', async () => {
    mockPost.mockImplementation(refuse());
    startFeedbackDelivery();
    await saveFeedback(DRAFT, 1);
    await run();
    setActiveGpsOwner(null);
    mockPost.mockClear().mockImplementation(accept);
    setActiveGpsOwner(2);
    await run(60 * 60_000);
    expect(mockPost).not.toHaveBeenCalled();
    expect(await getFeedbackReports()).toEqual([]);
    setActiveGpsOwner(null);
    setActiveGpsOwner(1);
    await run();
    expect(ids()).toEqual(['id-1']);
  });

  test('the account changes between two reports: the second one stays', async () => {
    await saveFeedback(DRAFT, 1);
    await saveFeedback(DRAFT, 1);
    mockPost.mockImplementation(async (url, body) => {
      setActiveGpsOwner(2);
      return accept(url, body);
    });
    startFeedbackDelivery();
    await run(60 * 60_000);
    expect(ids()).toEqual(['id-1']);
  });

  test('a form opened by one account is not saved for another', async () => {
    setActiveGpsOwner(2);
    expect(await saveFeedback(DRAFT, 1)).toBe('failed');
  });

  test('signed in from memory: kept until the server confirms the account', async () => {
    lockGpsOwner();
    setOfflineGpsOwner(1);
    startFeedbackDelivery();
    await saveFeedback(DRAFT, 1);
    await run(60_000);
    expect(mockPost).not.toHaveBeenCalled();
    setActiveGpsOwner(1);
    await run(5 * 60_000);
    expect(ids()).toEqual(['id-1']);
  });

  test('an expired session keeps the report', async () => {
    mockPost.mockImplementation(async () => {
      lockGpsOwner();
      throw new AuthAppError('x');
    });
    startFeedbackDelivery();
    await saveFeedback(DRAFT, 1);
    await run(60_000);
    expect(mockPost).toHaveBeenCalledTimes(1);
    mockPost.mockImplementation(accept);
    setActiveGpsOwner(1);
    await run();
    expect(ids()).toEqual(['id-1', 'id-1']);
  });

  test('a report of an account that has not come back for 30 days is deleted', async () => {
    await saveFeedback(DRAFT, 1);
    setActiveGpsOwner(2);
    jest.setSystemTime(new Date('2027-01-20T12:00:00Z'));
    startFeedbackDelivery();
    await run();
    setActiveGpsOwner(1);
    expect(await getFeedbackReports()).toEqual([]);
  });
});

test('nothing is sent during a ride', async () => {
  mockRiding = true;
  startFeedbackDelivery();
  await saveFeedback(DRAFT, 1);
  await run(60 * 60_000);
  expect(mockPost).not.toHaveBeenCalled();
  mockRiding = false;
  await run(5 * 60_000);
  expect(ids()).toEqual(['id-1']);
});

test('one request at a time', async () => {
  let finish: (() => void) | undefined;
  mockPost.mockImplementationOnce((url, body) => new Promise((resolve) => (finish = () => resolve(accept(url, body)))));
  startFeedbackDelivery();
  await saveFeedback(DRAFT, 1);
  await saveFeedback(DRAFT, 1);
  await run(60_000);
  expect(ids()).toEqual(['id-1']);
  finish!();
  await run();
  expect(ids()).toEqual(['id-1', 'id-2']);
});

test('after sign-out nothing runs any more', async () => {
  mockPost.mockImplementation(refuse());
  const stop = startFeedbackDelivery();
  await saveFeedback(DRAFT, 1);
  await run();
  stop();
  mockPost.mockClear();
  await run(60 * 60_000);
  expect(mockPost).not.toHaveBeenCalled();
});

test('a text over the limit is cut, without half of an emoji at the end', async () => {
  await saveFeedback({ ...DRAFT, message: `${'a'.repeat(3999)}\u{1F6B2}` }, 1);
  expect((await getFeedbackReports())[0]!.message).toBe('a'.repeat(3999));
});

test('too many waiting reports: the next one is refused, not lost silently', async () => {
  for (let i = 0; i < 20; i += 1) await saveFeedback(DRAFT, 1);
  expect(await saveFeedback(DRAFT, 1)).toBe('full');
});
