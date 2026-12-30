/**
 * The queue of batches in the phone against a server that fails in different ways: what goes out,
 * in which order, under which number of the batch, and what stays.
 */
import { AxiosError } from 'axios';

import {
  appendToBuffer,
  appendToOutbox,
  getIngestPauseUntil,
  loadBuffer,
  loadOutbox,
  nextPointSeq,
  type GpsPoint,
  type GpsStorageAdapter,
  type OutboxEntry,
} from '../../src/services/gpsSyncStorage';

type Sent = { client_batch_id: string; activity_id: number; max_seq: number; packets: GpsPoint[] };

const mockPost = jest.fn();
const mockToken = jest.fn();

jest.mock('axios', () => {
  const actual = jest.requireActual('axios');
  return {
    __esModule: true,
    AxiosError: actual.AxiosError,
    default: {
      post: (...args: unknown[]) => mockPost(...args),
      isAxiosError: actual.isAxiosError,
    },
  };
});
jest.mock('../../src/services/apiClient', () => ({
  getTelemetryIngestToken: (...args: unknown[]) => mockToken(...args),
}));
jest.mock('../../src/services/gpsWsIngest', () => ({
  WS_INGEST_ENABLED: false,
  postTelemetryBatchViaWs: jest.fn(),
}));
jest.mock('../../src/services/gpsTelemetryUrl', () => ({
  TELEMETRY_URL: 'https://telemetry.example.test',
}));
jest.mock('../../src/services/FirebaseService', () => ({ firebaseCapture: jest.fn() }));
// The waiting between tries ends at once, as on a screen that stays on.
jest.mock('../../src/services/waitOnScreen', () => ({ waitOnScreen: async () => true }));
jest.mock('../../src/services/performanceBudget', () => ({
  measureAsync: async (_name: string, fn: () => Promise<unknown>) => fn(),
}));

import {
  __setGpsStorageForTests,
  flushGpsUploadQueues,
  getGpsSyncStatus,
  MAX_RETRIES,
  MAX_UPLOAD_BATCH_POINTS,
  processGpsOutbox,
} from '../../src/services/gpsSyncUpload';
import { setActiveGpsOwner } from '../../src/services/gpsOwner';

const OWNER = 7;

function memory(): GpsStorageAdapter {
  const data = new Map<string, string>();
  return {
    getString: (key) => data.get(key) ?? null,
    set: (key, value) => void data.set(key, String(value)),
    delete: (key) => void data.delete(key),
  };
}

let storage: GpsStorageAdapter;
/** A pause also lives in the module, so every test starts an hour after the one before. */
let now = 1_800_000_000_000;

afterEach(() => jest.restoreAllMocks());

beforeEach(() => {
  now += 3_600_000;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  storage = memory();
  __setGpsStorageForTests(storage);
  setActiveGpsOwner(OWNER);
  mockPost.mockReset().mockImplementation(async (_url: string, body: Sent) => stored(body));
  mockToken.mockReset().mockResolvedValue({ token: 'ride-token' });
});

const point = (ride: number, seq: number, owner = OWNER): GpsPoint => ({
  device_id: 'device-1',
  user_id: owner,
  activity_id: ride,
  lat: 52.1,
  lon: 21 + seq / 10_000,
  altitude_m: 150,
  speed_ms: 5,
  accuracy_m: 4,
  timestamp: 1_789_000_000_000 + seq * 1_000,
  seq,
  idempotency_key: `${ride}:${seq}`,
});

function queue(id: string, ride: number, seqs: number[], extra: Partial<OutboxEntry> = {}): void {
  const points = seqs.map((seq) => point(ride, seq, extra.owner_user_id ?? OWNER));
  appendToOutbox(storage, {
    client_batch_id: id,
    points,
    created_at: 0,
    attempts: 0,
    state: 'pending',
    owner_user_id: OWNER,
    activity_id: ride,
    point_count: points.length,
    max_seq: seqs[seqs.length - 1],
    ...extra,
  });
}

/** The server stored the whole batch. */
const stored = (body: Sent) => ({
  data: { client_batch_id: body.client_batch_id, acked: true, inserted: body.packets.length, dropped_privacy: 0 },
});

const answered = (status: number, headers: Record<string, string> = {}) =>
  new AxiosError('server', AxiosError.ERR_BAD_RESPONSE, undefined, {}, {
    status,
    headers,
    data: {},
    statusText: '',
    config: {} as never,
  });
const noAnswer = () => new AxiosError('timeout', AxiosError.ECONNABORTED);

const sent = (): Sent[] => mockPost.mock.calls.map((call) => call[1] as Sent);
const sentIds = () => sent().map((body) => body.client_batch_id);
const waiting = () => loadOutbox(storage).map((entry) => entry.client_batch_id);

test('batches go in the order they were stored, each removed only after its answer', async () => {
  queue('a', 1, [1, 2]);
  queue('b', 1, [3, 4]);
  queue('c', 2, [1]);
  const before: string[][] = [];
  mockPost.mockImplementation(async (_url: string, body: Sent) => {
    before.push(waiting());
    return stored(body);
  });

  await processGpsOutbox();

  expect(sentIds()).toEqual(['a', 'b', 'c']);
  expect(before).toEqual([['a', 'b', 'c'], ['b', 'c'], ['c']]);
  expect(waiting()).toEqual([]);
});

test('an answer lost on the way: every try is the same batch, and a "had it already" ends it', async () => {
  queue('a', 1, [1, 2]);
  mockPost
    .mockRejectedValueOnce(noAnswer())
    .mockRejectedValueOnce(noAnswer())
    .mockImplementation(async () => ({ data: { client_batch_id: 'a', acked: true, deduped: true } }));

  await processGpsOutbox();

  expect(mockPost).toHaveBeenCalledTimes(3);
  expect(new Set(sent().map((body) => JSON.stringify(body))).size).toBe(1);
  expect(waiting()).toEqual([]);
});

test('a ride without an answer keeps its later batches for the next pass; another ride goes', async () => {
  queue('a', 1, [1]);
  queue('b', 1, [2]);
  queue('c', 2, [1]);
  mockPost.mockImplementation(async (_url: string, body: Sent) => {
    if (body.activity_id === 1) throw noAnswer();
    return stored(body);
  });

  await processGpsOutbox();

  expect(sentIds()).toEqual([...Array(MAX_RETRIES).fill('a'), 'c']);
  expect(waiting()).toEqual(['a', 'b']);
  expect(loadOutbox(storage).map((e) => [e.state, e.attempts])).toEqual([
    ['pending', 1],
    ['pending', 0],
  ]);

  mockPost.mockReset().mockImplementation(async (_url: string, body: Sent) => stored(body));
  await processGpsOutbox();

  expect(sentIds()).toEqual(['a', 'b']);
  expect(waiting()).toEqual([]);
});

test.each([400, 409, 413, 422])('a batch refused with %i stays and does not hold the next ones', async (status) => {
  queue('a', 1, [1]);
  queue('b', 1, [2]);
  mockPost.mockImplementation(async (_url: string, body: Sent) => {
    if (body.client_batch_id === 'a') throw answered(status);
    return stored(body);
  });

  await processGpsOutbox();

  expect(sentIds()).toEqual([...Array(MAX_RETRIES).fill('a'), 'b']);
  expect(waiting()).toEqual(['a']);
  expect(loadOutbox(storage)[0]!.points).toHaveLength(1);
});

test.each([429, 503])('%i with Retry-After: one request, then nothing until the pause is over', async (status) => {
  queue('a', 1, [1]);
  queue('b', 2, [1]);
  mockPost.mockRejectedValueOnce(answered(status, { 'retry-after': '60' }));
  const started = now;

  await processGpsOutbox();
  await processGpsOutbox();

  expect(mockPost).toHaveBeenCalledTimes(1);
  expect(waiting()).toEqual(['a', 'b']);
  expect(getGpsSyncStatus().ingestPaused).toBe(true);
  expect(getIngestPauseUntil(storage)).toBeGreaterThanOrEqual(started + 59_000);

  now = started + 61_000;
  await processGpsOutbox();
  expect(sentIds()).toEqual(['a', 'a', 'b']);
  expect(waiting()).toEqual([]);
});

test('an answer about another batch or about only a part keeps the batch', async () => {
  queue('a', 1, [1, 2]);
  queue('b', 2, [1, 2]);
  mockPost.mockImplementation(async (_url: string, body: Sent) =>
    body.client_batch_id === 'a'
      ? { data: { client_batch_id: 'other', acked: true, inserted: 2 } }
      : { data: { client_batch_id: 'b', acked: true, inserted: 1, dropped_privacy: 0 } },
  );

  await processGpsOutbox();

  expect(waiting()).toEqual(['a', 'b']);
});

test('a batch marked as received before the app ended is removed without a request', async () => {
  queue('a', 1, [1, 2], { state: 'acked' });

  await processGpsOutbox();

  expect(mockPost).not.toHaveBeenCalled();
  expect(waiting()).toEqual([]);
  // The numbers of the removed points are not handed out again.
  expect(nextPointSeq(storage, 1)).toBeGreaterThan(2);
});

test('a batch left half-way by an app that ended is sent again under its own number', async () => {
  queue('a', 1, [1, 2], { state: 'syncing', attempts: 3 });

  await processGpsOutbox();

  expect(sentIds()).toEqual(['a']);
  expect(waiting()).toEqual([]);
});

test('only the signed-in account sends; the other one’s batches stay as they were', async () => {
  queue('theirs', 1, [1], { owner_user_id: 8 });
  queue('mine', 2, [1]);

  await processGpsOutbox();

  expect(sentIds()).toEqual(['mine']);
  expect(waiting()).toEqual(['theirs']);
  expect(loadOutbox(storage)[0]!.attempts).toBe(0);
});

test('two passes at the same time send each batch once', async () => {
  queue('a', 1, [1]);
  queue('b', 1, [2]);

  await Promise.all([processGpsOutbox(), processGpsOutbox()]);

  expect(sentIds()).toEqual(['a', 'b']);
  expect(waiting()).toEqual([]);
});

test('a long stretch without coverage goes out in whole batches, in order, each point once', async () => {
  const total = 2 * MAX_UPLOAD_BATCH_POINTS + 1;
  for (let seq = 1; seq <= total; seq += 1) appendToBuffer(storage, point(1, seq));

  await flushGpsUploadQueues();

  expect(sent().map((body) => body.packets.length)).toEqual([MAX_UPLOAD_BATCH_POINTS, MAX_UPLOAD_BATCH_POINTS, 1]);
  expect(sent().flatMap((body) => body.packets.map((p) => p.seq))).toEqual(
    Array.from({ length: total }, (_, i) => i + 1),
  );
  expect(sent().map((body) => body.max_seq)).toEqual([500, 1000, 1001]);
  expect(new Set(sentIds()).size).toBe(3);
  expect(loadBuffer(storage)).toEqual([]);
  expect(waiting()).toEqual([]);
});

test('without an answer the buffer is not split further: one batch waits, the rest stays', async () => {
  for (let seq = 1; seq <= MAX_UPLOAD_BATCH_POINTS + 10; seq += 1) appendToBuffer(storage, point(1, seq));
  mockPost.mockRejectedValue(noAnswer());

  await flushGpsUploadQueues();

  expect(waiting()).toHaveLength(1);
  expect(loadOutbox(storage)[0]!.points).toHaveLength(MAX_UPLOAD_BATCH_POINTS);
  expect(loadBuffer(storage)).toHaveLength(10);
});
