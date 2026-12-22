/* eslint-env jest */
/** The pause after 429/503 is kept by the phone clock; one set back does not make it longer (#776). */
import {
  getIngestPauseUntil,
  isIngestPaused,
  MAX_INGEST_PAUSE_MS,
  setIngestPauseUntil,
  type GpsStorageAdapter,
} from '../../src/services/gpsSyncStorage';

const mem = new Map<string, string>();
const storage = {
  getString: (k: string) => mem.get(k),
  set: (k: string, v: string) => void mem.set(k, v),
  delete: (k: string) => void mem.delete(k),
} as unknown as GpsStorageAdapter;
const KEY = 'gps_ingest_pause_until';
const START = 1_700_000_000_000;
let now = START;

beforeEach(() => {
  mem.clear();
  now = START;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
});
afterEach(() => jest.restoreAllMocks());

test('a pause by the server lasts as it was asked', () => {
  setIngestPauseUntil(storage, now + 120_000);
  expect(isIngestPaused(storage)).toBe(true);
  now += 119_000;
  expect(isIngestPaused(storage)).toBe(true);
  now += 2_000;
  expect(isIngestPaused(storage)).toBe(false);
});

test.each([60, 3600, 86_400])('the clock set back by %i s: the pause is never longer than the longest there is', (back) => {
  setIngestPauseUntil(storage, now + 120_000);
  now -= back * 1000;
  const left = getIngestPauseUntil(storage) - now;
  expect(left).toBeLessThanOrEqual(MAX_INGEST_PAUSE_MS);
  // The rest of the pause is as long as one set back by a minute can make it.
  now += MAX_INGEST_PAUSE_MS + 1;
  expect(isIngestPaused(storage)).toBe(false);
});

test('a pause stored before, longer than any, is cut when it is read', () => {
  mem.set(KEY, String(now + 6 * 3_600_000));
  expect(getIngestPauseUntil(storage)).toBe(now + MAX_INGEST_PAUSE_MS);
});

test('a longer Retry-After than the longest is cut when it is stored', () => {
  setIngestPauseUntil(storage, now + 3_600_000);
  expect(Number(mem.get(KEY))).toBe(now + MAX_INGEST_PAUSE_MS);
});
