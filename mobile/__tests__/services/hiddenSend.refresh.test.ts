/* eslint-env jest */
/**
 * The access token expires with the screen off and the answer with the new one is lost (#650).
 * Real api client, token storage and GPS code; the server repeats a lost answer for 60 s only,
 * like JWT_REFRESH_REUSE_GRACE_SECONDS. JS timers stand still all the time.
 */
import axios, { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { AppState } from 'react-native';
import { API_PATHS_FULL } from '@4velo/api-client';
import { api, setAuthToken, setOnSessionExpired } from '../../src/services/apiClient';
import { persistSession } from '../../src/services/authSession';
import { authTokenStorage } from '../../src/services/authTokenStorage';
import { lockGpsOwner, setActiveGpsOwner } from '../../src/services/gpsOwner';
import * as manager from '../../src/services/GpsSyncManager';
import { resetWorld, withoutGaps, world } from './support/gpsWorld';

jest.mock('../../src/services/gpsBackgroundProofLogging', () => ({
  isGpsBackgroundProofEnabled: () => false,
  logGpsBackgroundProof: () => undefined,
}));
jest.mock('@react-native-community/netinfo', () => require('./support/gpsWorld').factories.netInfo());
jest.mock('expo-location', () => require('./support/gpsWorld').factories.location());
jest.mock('expo-task-manager', () => require('./support/gpsWorld').factories.taskManager());
jest.mock('../../src/services/FirebaseService', () => ({ firebaseCapture: jest.fn(), setAnalyticsEvent: jest.fn() }));
jest.mock('../../src/services/gpsLocalExport', () => ({ saveLocalRideSnapshot: async () => null }));
jest.mock('../../src/services/gpsWsIngest', () => ({ WS_INGEST_ENABLED: false, postTelemetryBatchViaWs: jest.fn() }));
jest.mock('../../src/services/gpsTelemetryUrl', () => ({ TELEMETRY_URL: 'https://telemetry.test' }));
jest.mock('../../src/services/gpsEncryptedStorage', () => require('./support/gpsWorld').factories.encryptedStorage());

const S = 1_000;
const server = {
  serial: 0,
  access: '',
  /** Refresh token -> its one successor and when it was first used. */
  used: new Map<string, { pair: { access: string; refresh: string }; at: number }>(),
  refreshTimes: [] as number[],
  lostAnswers: 0,
  seqs: [] as number[],
};
const expired = jest.fn(() => lockGpsOwner());

const newPair = () => {
  server.serial += 1;
  return { access: `a${server.serial}`, refresh: `r${server.serial}` };
};

async function adapter(config: InternalAxiosRequestConfig) {
  const url = `${config.url}`;
  const body = typeof config.data === 'string' ? JSON.parse(config.data) : {};
  await Promise.resolve();
  let status = 200;
  let data: unknown = {};
  if (url.includes(API_PATHS_FULL.authTokenRefresh)) {
    const now = Date.now();
    server.refreshTimes.push(now);
    const before = server.used.get(body.refresh);
    if (before && now - before.at > 60 * S) {
      status = 401;
    } else {
      const pair = before?.pair ?? newPair();
      if (!before) server.used.set(body.refresh, { pair, at: now });
      server.access = pair.access;
      data = pair;
    }
    if (server.lostAnswers > 0) {
      server.lostAnswers -= 1;
      jest.setSystemTime(now + 15 * S); // the time limit of Android's HTTP client
      throw new AxiosError('timeout of 15000ms exceeded', AxiosError.ECONNABORTED, config);
    }
  } else if (url.includes('telemetry.test')) {
    server.seqs.push(...body.packets.map((p: { seq: number }) => p.seq));
    status = 202;
    data = { acked: true, inserted: body.packets.length, client_batch_id: body.client_batch_id };
  } else if (config.headers.Authorization !== `Bearer ${server.access}`) {
    status = 401;
  } else {
    data = { token: 'ingest', expires_at: '', audience: 'telemetry', activity_id: 901 };
  }
  const response = { status, statusText: '', data, headers: new AxiosHeaders(), config };
  if (status < 300) return response;
  throw new AxiosError('refused', AxiosError.ERR_BAD_REQUEST, config, {}, response);
}

const settle = async () => {
  for (let i = 0; i < 80; i += 1) await new Promise((r) => setImmediate(r));
};
let n = 0;
/** The modules are loaded once, so every test is a day later. */
let day = Date.parse('2026-12-20T10:00:00Z');
async function positions(count: number): Promise<void> {
  for (let i = 0; i < count; i += 1) {
    n += 1;
    jest.setSystemTime(Date.now() + 10 * S);
    const coords = { latitude: 52 + n * 0.0003, longitude: 21, altitude: 100, speed: 3, accuracy: 5 };
    await world().taskHandler!({ data: { locations: [{ coords, timestamp: Date.now() }] } });
    await settle();
  }
}

beforeEach(async () => {
  day += 86_400 * S;
  jest.useFakeTimers({ now: day, doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  const handler = world().taskHandler;
  resetWorld();
  world().taskHandler = handler;
  api.defaults.adapter = adapter;
  axios.defaults.adapter = adapter;
  Object.assign(server, { used: new Map(), refreshTimes: [], lostAnswers: 0, seqs: [] });
  n = 0;
  expired.mockClear();
  setOnSessionExpired(expired);
  const pair = newPair();
  server.access = pair.access;
  await persistSession(pair);
  setActiveGpsOwner(1);
  await new manager.GpsSyncManager('dev', 1).startTracking(901);
  (AppState as { currentState: string }).currentState = 'background';
});
afterEach(() => {
  manager.stopGpsBackgroundSync();
  (AppState as { currentState: string }).currentState = 'active';
  setOnSessionExpired(null);
  setAuthToken(null);
  authTokenStorage.__resetForTests();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test.each([0, 1])('%i lost answers with a new token do not end the session', async (lost) => {
  await positions(1);
  expect(server.seqs).toEqual([1]);
  // Twice in one ride: the second loss is as urgent as the first.
  for (let time = 1; time <= 2; time += 1) {
    server.access = 'expired';
    server.lostAnswers = lost;
    server.refreshTimes = [];
    await positions(60);
    expect(expired).not.toHaveBeenCalled();
    expect(server.refreshTimes).toHaveLength(lost + 1);
    if (lost) expect(server.refreshTimes[1]! - server.refreshTimes[0]!).toBeLessThanOrEqual(50 * S);
    expect(server.seqs.length).toBeGreaterThan(60 * time - 12);
  }
  expect(withoutGaps(server.seqs)).toBe(true);
});

test('a server silent for long is not asked every 30 s: only while a repetition can help', async () => {
  await positions(1);
  server.access = 'expired';
  server.lostAnswers = 99;
  await positions(60);
  const gaps = server.refreshTimes.slice(1).map((t, i) => (t - server.refreshTimes[i]!) / S);
  // One attempt may ask twice, 15 s apart: for the stored batch and for a new one.
  const attempts = gaps.filter((gap) => gap > 15);
  expect(attempts.length).toBeGreaterThan(3);
  expect(attempts.filter((gap) => gap < 100).length).toBeLessThanOrEqual(2);
});
