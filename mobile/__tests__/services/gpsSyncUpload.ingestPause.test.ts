/* eslint-env jest */
/** The pause after 429/503 in the memory of the app: a clock set back does not make it longer (#776, #787). */
import type { GpsPoint, GpsStorageAdapter } from '../../src/services/gpsSyncStorage';

const mockPost = jest.fn();
const mockMem = new Map<string, string>();
const mockStorage = {
  getString: (k: string) => mockMem.get(k),
  set: (k: string, v: string) => void mockMem.set(k, v),
  delete: (k: string) => void mockMem.delete(k),
} as unknown as GpsStorageAdapter;

jest.mock('axios', () => ({
  __esModule: true,
  default: {
    post: (...args: unknown[]) => mockPost(...args),
    isAxiosError: (e: unknown) => (e as { isAxiosError?: boolean })?.isAxiosError === true,
  },
}));
jest.mock('../../src/services/apiClient', () => ({
  getTelemetryIngestToken: async () => ({ token: 't', expiresAt: '2030-01-01T00:00:00Z', audience: 'telemetry', activityId: 42 }),
}));
jest.mock('../../src/services/gpsWsIngest', () => ({ WS_INGEST_ENABLED: false, postTelemetryBatchViaWs: jest.fn() }));
jest.mock('../../src/services/gpsTelemetryUrl', () => ({ TELEMETRY_URL: 'https://telemetry.example.test' }));
jest.mock('../../src/services/FirebaseService', () => ({ firebaseCapture: jest.fn() }));
jest.mock('../../src/services/gpsEncryptedStorage', () => ({
  getGpsStorage: () => mockStorage,
  initializeGpsStorage: jest.fn(),
  __setGpsStorageForTests: jest.fn(),
}));
jest.mock('../../src/services/performanceBudget', () => ({
  measureAsync: async (_name: string, fn: () => Promise<unknown>) => fn(),
}));

const START = 1_700_000_000_000;
const MINUTE = 60_000;
/** The longest pause there is. */
const LONGEST = 15 * MINUTE;
let now = START;
let upload: typeof import('../../src/services/gpsSyncUpload');

const point: GpsPoint = {
  device_id: 'dev', user_id: 7, activity_id: 42, lat: 52, lon: 21, altitude_m: 100, speed_ms: 5, accuracy_m: 4,
  timestamp: START / 1000, seq: 1, idempotency_key: '42:1:1',
};

/** The server answers one batch with `status` and Retry-After. */
async function refused(status: number, retryAfterS: number): Promise<void> {
  mockPost.mockRejectedValueOnce({
    isAxiosError: true,
    response: { status, headers: { 'retry-after': String(retryAfterS) } },
  });
  expect((await upload.uploadPointsWithRetry([point], 'batch-42')).acked).toBe(false);
  expect(mockPost).toHaveBeenCalledTimes(1);
}

beforeEach(() => {
  jest.resetModules();
  mockPost.mockReset();
  mockMem.clear();
  now = START;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  /* eslint-disable @typescript-eslint/no-require-imports */
  upload = require('../../src/services/gpsSyncUpload');
  require('../../src/services/gpsOwner').setActiveGpsOwner(7);
  /* eslint-enable @typescript-eslint/no-require-imports */
});
afterEach(() => jest.restoreAllMocks());

test.each([429, 503])('%i: nothing is sent for as long as the server asked', async (status) => {
  await refused(status, 120);
  now += 119_000;
  expect(upload.isGlobalIngestPaused()).toBe(true);
  now += 2_000;
  expect(upload.isGlobalIngestPaused()).toBe(false);
});

// The first question cuts the pause in memory only, the stored one is cut when that ends: twice the
// longest pause is the most that comes of it today.
test.each([3600, 86_400])('the clock set back by %i s after 429: the pause still ends', async (back) => {
  await refused(429, 120);
  now -= back * 1000;
  const since = now;
  while (upload.isGlobalIngestPaused() && now - since < 100 * MINUTE) now += MINUTE;
  expect(now - since).toBeLessThanOrEqual(2 * LONGEST + MINUTE);
});

test('the status shows the pause as it is cut', async () => {
  await refused(429, 120);
  now -= 3600_000;
  expect(upload.getGpsSyncStatus()).toMatchObject({ ingestPaused: true, pauseUntil: now + LONGEST });
});

test('a longer Retry-After than the longest pause is cut at once, not when somebody asks', async () => {
  await refused(429, 3600);
  now += LONGEST + 1;
  expect(upload.isGlobalIngestPaused()).toBe(false);
});
