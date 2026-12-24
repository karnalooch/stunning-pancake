/**
 * Token refresh of the real api client, real session steps and real token
 * storage; only the network (axios adapter) and the keystore are faked.
 *
 * The fake refresh endpoint answers like the backend's TokenRefreshView with
 * ROTATE_REFRESH_TOKENS + BLACKLIST_AFTER_ROTATION (djangorestframework-simplejwt
 * 5.5.1, checked against the real view): 200 {access, refresh}; used or invalid
 * token 401 {detail, code: 'token_not_valid'}; inactive account 401 {detail};
 * no token 400 {refresh: [...]}; throttled 429 {detail} with Retry-After.
 */
import axios, { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import * as SecureStore from 'expo-secure-store';
import { API_PATHS_FULL } from '@4velo/api-client';
import { firebaseCapture } from '../../src/services/FirebaseService';
import { api, setAuthToken, setOnSessionExpired } from '../../src/services/apiClient';
import {
  clearSession,
  loadSessionProfile,
  persistSession,
  restoreSessionFromStorage,
  suspendSession,
} from '../../src/services/authSession';
import { authTokenStorage } from '../../src/services/authTokenStorage';
import { lockGpsOwner, setActiveGpsOwner } from '../../src/services/gpsOwner';
import { __setGpsStorageForTests } from '../../src/services/gpsEncryptedStorage';
import { processGpsOutbox } from '../../src/services/gpsSyncUpload';
import { isRideRequestInFlight } from '../../src/services/rideRequests';
import { createSessionWithDurability } from '../../src/services/sessionDurability';

jest.mock('../../src/services/FirebaseService', () => ({ firebaseCapture: jest.fn() }));
jest.mock('../../src/services/gpsWsIngest', () => ({
  WS_INGEST_ENABLED: false,
  postTelemetryBatchViaWs: jest.fn(),
}));
jest.mock('../../src/services/gpsTelemetryUrl', () => ({ TELEMETRY_URL: 'https://telemetry.test' }));

type Reply = { status: number; data?: unknown; headers?: Record<string, string> };
type Failure = 'offline' | 'timeout' | Reply;

const REFUSED = { detail: 'Token is blacklisted', code: 'token_not_valid' };

/** Access tokens look like `a:<user>:<n>`, refresh tokens like `r:<user>:<n>`. */
const server = {
  serial: 0,
  validAccess: new Set<string>(),
  validRefresh: new Set<string>(),
  rotate: true,
  refreshFailure: null as Failure | null,
  refreshGate: null as Promise<void> | null,
  /** Refresh tokens presented, in order. */
  refreshes: [] as string[],
  /** Every other request: path and the bearer token it carried. */
  requests: [] as { path: string; token: string }[],
};

function issue(user: number) {
  server.serial += 1;
  const pair = { access: `a:${user}:${server.serial}`, refresh: `r:${user}:${server.serial}` };
  server.validAccess.add(pair.access);
  server.validRefresh.add(pair.refresh);
  return pair;
}

/** An hour passes: every access token issued so far is refused. */
const expireAccess = () => server.validAccess.clear();

async function refreshEndpoint(body: { refresh?: string }): Promise<Reply | 'offline' | 'timeout'> {
  server.refreshes.push(body.refresh ?? '');
  const failure = server.refreshFailure;
  if (server.refreshGate) await server.refreshGate;
  if (failure) return failure;
  if (!body.refresh) return { status: 400, data: { refresh: ['This field is required.'] } };
  if (!server.validRefresh.has(body.refresh)) return { status: 401, data: REFUSED };
  const pair = issue(Number(body.refresh.split(':')[1]));
  if (!server.rotate) {
    server.validRefresh.delete(pair.refresh);
    return { status: 200, data: { access: pair.access } };
  }
  server.validRefresh.delete(body.refresh);
  return { status: 200, data: pair };
}

async function adapter(config: InternalAxiosRequestConfig) {
  const url = `${config.url}`;
  const body = typeof config.data === 'string' ? JSON.parse(config.data) : (config.data ?? {});
  await Promise.resolve();
  let reply: Reply | 'offline' | 'timeout';
  if (url.includes(API_PATHS_FULL.authTokenRefresh)) {
    reply = await refreshEndpoint(body);
  } else {
    const token = `${config.headers.Authorization ?? ''}`.replace('Bearer ', '');
    server.requests.push({ path: url, token });
    if (url.includes('telemetry.test')) {
      reply = {
        status: 202,
        data: { acked: true, inserted: body.packets.length, client_batch_id: body.client_batch_id },
      };
    } else if (!server.validAccess.has(token)) {
      reply = { status: 401, data: { detail: 'Given token not valid for any token type' } };
    } else if (url.includes('telemetry-token')) {
      reply = {
        status: 200,
        data: { token: 'ingest', expires_at: '', audience: 'telemetry', activity_id: 42 },
      };
    } else {
      reply = { status: 200, data: { id: Number(token.split(':')[1]) } };
    }
  }
  if (reply === 'offline') throw new AxiosError('Network Error', AxiosError.ERR_NETWORK, config);
  if (reply === 'timeout') {
    throw new AxiosError('timeout of 15000ms exceeded', AxiosError.ECONNABORTED, config);
  }
  const response = {
    status: reply.status,
    statusText: '',
    data: reply.data,
    headers: new AxiosHeaders(reply.headers),
    config,
  };
  if (reply.status < 300) return response;
  throw new AxiosError('refused', AxiosError.ERR_BAD_REQUEST, config, {}, response);
}

const stored = async () => ({
  access: await authTokenStorage.getAccessToken(),
  refresh: await authTokenStorage.getRefreshToken(),
});
const header = () => api.defaults.headers.common.Authorization;
const flush = async () => {
  for (let i = 0; i < 10; i += 1) await new Promise((resolve) => setImmediate(resolve));
};
function gate() {
  let open!: () => void;
  const wait = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { wait, open };
}
async function signIn(user: number) {
  const pair = issue(user);
  await persistSession(pair);
  setActiveGpsOwner(user);
  return pair;
}

const expired = jest.fn(() => lockGpsOwner()); // as useAuthSession does
let now = 1_800_000_000_000;

beforeEach(async () => {
  now += 3_600_000;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
  jest.mocked(firebaseCapture).mockClear();
  Object.assign(server, {
    rotate: true,
    refreshFailure: null,
    refreshGate: null,
    refreshes: [],
    requests: [],
  });
  server.validAccess.clear();
  server.validRefresh.clear();
  api.defaults.adapter = adapter;
  axios.defaults.adapter = adapter;
  authTokenStorage.__resetForTests();
  setActiveGpsOwner(null);
  setAuthToken(null);
  expired.mockClear();
  setOnSessionExpired(expired);
});

afterEach(() => {
  setOnSessionExpired(null);
  __setGpsStorageForTests(null);
  jest.restoreAllMocks();
});

describe('1. refresh token rotation', () => {
  test('two refreshes in a row: each uses the token the server gave last', async () => {
    const first = await signIn(1);
    expireAccess();
    await api.get('/x/');
    const second = await stored();
    expect(second.refresh).not.toBe(first.refresh);
    expireAccess();
    await api.get('/x/');

    expect(server.refreshes).toEqual([first.refresh, second.refresh]);
    expect(expired).not.toHaveBeenCalled();
    const last = await stored();
    expect(server.validRefresh.has(last.refresh!)).toBe(true);
    expect(header()).toBe(`Bearer ${last.access}`);
  });

  test('without a new refresh token in the answer the current one stays', async () => {
    server.rotate = false;
    const { refresh } = await signIn(1);
    expireAccess();
    await api.get('/x/');
    expireAccess();
    await api.get('/x/');
    expect(server.refreshes).toEqual([refresh, refresh]);
    expect((await stored()).refresh).toBe(refresh);
  });

  // The profile turns "credentials being checked" into "signed in": same session.
  test('the rotated token is kept when the account is confirmed during the refresh', async () => {
    const pair = issue(1);
    await persistSession(pair);
    expireAccess();
    const g = gate();
    server.refreshGate = g.wait;
    const request = api.get('/x/');
    await flush();
    setActiveGpsOwner(1);
    g.open();
    await request;
    expect(server.validRefresh.has((await stored()).refresh!)).toBe(true);
  });
});

describe('2. only a refusal by the refresh endpoint ends the session', () => {
  const noVerdict: [string, Failure][] = [
    ['no network', 'offline'],
    ['timeout', 'timeout'],
    ['429', { status: 429, data: { detail: 'Request was throttled.' } }],
    ['500', { status: 500, data: '<html>' }],
    ['503', { status: 503, data: '<html>' }],
    ['200 from something else', { status: 200, data: '<html>' }],
  ];
  test.each(noVerdict)('%s keeps the session; a later request recovers', async (_name, failure) => {
    const pair = await signIn(1);
    expireAccess();
    server.refreshFailure = failure;
    await expect(api.get('/x/')).rejects.toMatchObject({ code: 'NETWORK' });

    expect(server.refreshes).toHaveLength(1);
    expect(server.requests).toHaveLength(1); // not repeated: no request loop
    expect(await stored()).toEqual(pair);
    expect(header()).toBe(`Bearer ${pair.access}`);
    expect(expired).not.toHaveBeenCalled();

    server.refreshFailure = null;
    await expect(api.get('/x/')).resolves.toMatchObject({ data: { id: 1 } });
    expect(expired).not.toHaveBeenCalled();
  });

  test('Retry-After is respected: no refresh request until it passes', async () => {
    await signIn(1);
    expireAccess();
    server.refreshFailure = { status: 429, data: {}, headers: { 'retry-after': '60' } };
    for (let i = 0; i < 5; i += 1) await expect(api.get('/x/')).rejects.toThrow();
    expect(server.refreshes).toHaveLength(1);

    server.refreshFailure = null;
    now += 61_000;
    await expect(api.get('/x/')).resolves.toMatchObject({ status: 200 });
    expect(server.refreshes).toHaveLength(2);
  });

  test.each([
    [400, { refresh: ['This field may not be blank.'] }],
    [401, REFUSED],
  ])('%s ends the session once and logs no token', async (status, data) => {
    const pair = await signIn(1);
    expireAccess();
    server.refreshFailure = { status, data };
    await expect(api.get('/x/')).rejects.toMatchObject({ code: 'AUTH' });
    expect(await stored()).toEqual({ access: null, refresh: null });
    expect(header()).toBeUndefined();
    expect(expired).toHaveBeenCalledTimes(1);
    const captured = jest
      .mocked(firebaseCapture)
      .mock.calls.map(([e]) => JSON.stringify({ ...(e as object), m: `${e}` }))
      .join();
    expect(captured).not.toContain(pair.refresh);
    expect(captured).not.toContain(pair.access);
  });

  test('a request refused again with the new token is not repeated forever', async () => {
    await signIn(1);
    expireAccess();
    const add = jest.spyOn(server.validAccess, 'add').mockReturnThis(); // new tokens do not work either
    await expect(api.get('/x/')).rejects.toMatchObject({ code: 'AUTH' });
    add.mockRestore();
    expect(server.requests).toHaveLength(2);
    expect(server.refreshes).toHaveLength(1);
    expect(expired).not.toHaveBeenCalled();
  });
});

describe('the renewed pair cannot be written to the keystore (#460)', () => {
  /** A keystore that can be told to refuse writes after `allowed` more of them. */
  function breakKeystore() {
    const keystore = new Map<string, string>();
    const store = jest.mocked(SecureStore);
    let left = Infinity;
    const write = async (apply: () => void) => {
      if (left <= 0) throw new Error('keystore unavailable');
      left -= 1;
      apply();
    };
    store.isAvailableAsync.mockResolvedValue(true);
    store.getItemAsync.mockImplementation(async (k) => keystore.get(k) ?? null);
    store.setItemAsync.mockImplementation((k, v) => write(() => keystore.set(k, v)));
    store.deleteItemAsync.mockImplementation((k) => write(() => keystore.delete(k)));
    authTokenStorage.__resetForTests({ memoryFallback: false });
    return { keystore, fail: (allowed = 0) => (left = allowed), repair: () => (left = Infinity) };
  }
  afterEach(() => {
    const store = jest.mocked(SecureStore);
    store.isAvailableAsync.mockResolvedValue(false);
    store.getItemAsync.mockResolvedValue(null);
    store.setItemAsync.mockResolvedValue(undefined);
    store.deleteItemAsync.mockResolvedValue(undefined);
  });

  test.each([
    ['nothing', 0],
    ['only the refresh token', 1],
  ])('%s was written: the next refreshes use the newest token, a later write catches up', async (_n, allowed) => {
    const phone = breakKeystore();
    await signIn(1);
    phone.fail(allowed);
    for (let i = 0; i < 3; i += 1) {
      expireAccess();
      await expect(api.get('/x/')).resolves.toMatchObject({ data: { id: 1 } });
    }
    phone.repair();
    expireAccess();
    await api.get('/x/');
    expect(expired).not.toHaveBeenCalled();
    expect(server.validRefresh.has((await stored()).refresh!)).toBe(true);
    expect(new Set(server.refreshes).size).toBe(4); // no token was presented twice
  });

  test('also after the session was suspended and restored from the keystore', async () => {
    const phone = breakKeystore();
    await signIn(1);
    phone.fail(1);
    expireAccess();
    await api.get('/x/'); // refresh token written, access token not
    phone.fail();
    expireAccess();
    await api.get('/x/');
    suspendSession(); // no coverage; behind the login screen
    expect(await restoreSessionFromStorage()).not.toBeNull();
    expireAccess();
    await expect(loadSessionProfile()).resolves.toMatchObject({ id: 1 });
    expect(expired).not.toHaveBeenCalled();
  });

  test('the unsaved token of A is never used for B, also when B renews', async () => {
    const phone = breakKeystore();
    await signIn(1);
    phone.fail();
    expireAccess();
    await api.get('/x/');
    phone.repair();
    await clearSession();
    const b = await signIn(2);
    expireAccess();
    server.refreshes = [];
    await expect(api.get('/x/')).resolves.toMatchObject({ data: { id: 2 } });
    expect(server.refreshes).toEqual([b.refresh]);
  });

  test('A is suspended, not signed out, and B signs in: B never uses a token of A', async () => {
    const phone = breakKeystore();
    await signIn(1);
    phone.fail();
    expireAccess();
    await api.get('/x/'); // the renewed token of A is only in memory
    suspendSession();
    phone.repair();
    const b = await signIn(2);
    server.refreshes = [];
    server.requests = [];
    for (let i = 0; i < 3; i += 1) {
      expireAccess();
      await expect(api.get('/x/')).resolves.toMatchObject({ data: { id: 2 } });
    }
    phone.fail(); // also when B has an unsaved token of its own, suspended and restored
    expireAccess();
    await api.get('/x/');
    suspendSession();
    expect(await restoreSessionFromStorage()).not.toBeNull();
    expireAccess();
    await expect(loadSessionProfile()).resolves.toMatchObject({ id: 2 });

    expect(server.refreshes[0]).toBe(b.refresh);
    expect(server.refreshes).toHaveLength(5);
    expect(server.refreshes.every((t) => t.startsWith('r:2:'))).toBe(true);
    expect(server.requests.every((r) => r.token.startsWith('a:2:'))).toBe(true);
    expect(expired).not.toHaveBeenCalled();
  });

  test('after the keystore is repaired every further refresh uses the newest token', async () => {
    const phone = breakKeystore();
    await signIn(1);
    phone.fail();
    expireAccess();
    await api.get('/x/');
    phone.repair();
    const newest = () => [...server.validRefresh].at(-1);
    for (let i = 0; i < 4; i += 1) {
      const expected = newest();
      expireAccess();
      await expect(api.get('/x/')).resolves.toMatchObject({ data: { id: 1 } });
      expect(server.refreshes.at(-1)).toBe(expected);
      expect((await stored()).refresh).toBe(newest());
    }
    expect(new Set(server.refreshes).size).toBe(5);
    expect(expired).not.toHaveBeenCalled();
  });

  test('several writes fail in a row, then the session is suspended and restored', async () => {
    const phone = breakKeystore();
    const first = await signIn(1);
    phone.fail();
    for (let i = 0; i < 3; i += 1) {
      expireAccess();
      await api.get('/x/');
    }
    expect((await stored()).refresh).toBe(first.refresh); // used up three refreshes ago
    const newest = [...server.validRefresh].at(-1);
    suspendSession();
    expect(await restoreSessionFromStorage()).not.toBeNull();
    expireAccess();
    await expect(loadSessionProfile()).resolves.toMatchObject({ id: 1 });
    expect(server.refreshes.at(-1)).toBe(newest);
    expect(server.refreshes).toHaveLength(4);
    expect(expired).not.toHaveBeenCalled();
  });

  test('after a sign-out it is gone, even if the keystore still holds the old tokens', async () => {
    const phone = breakKeystore();
    await signIn(1);
    phone.fail();
    expireAccess();
    await api.get('/x/');
    await clearSession().catch(() => undefined); // the removal fails as well
    server.refreshes = [];
    await restoreSessionFromStorage();
    await expect(api.get('/x/')).rejects.toThrow();
    expect(server.refreshes.every((t) => !server.validRefresh.has(t))).toBe(true);
    expect(expired).toHaveBeenCalledTimes(1);
  });

  test('B signs in while the write of A is failing: the pair of A is not kept', async () => {
    const phone = breakKeystore();
    await signIn(1);
    const g = gate();
    let writing = false;
    jest.mocked(SecureStore).setItemAsync.mockImplementationOnce(async () => {
      writing = true;
      await g.wait;
      throw new Error('keystore unavailable');
    });
    expireAccess();
    const settled = expect(api.get('/x/')).rejects.toThrow();
    for (let i = 0; i < 50 && !writing; i += 1) await flush();
    const signingOut = clearSession();
    g.open();
    await settled;
    await signingOut;
    const b = await signIn(2);
    expect([...phone.keystore.values()].sort()).toEqual([b.access, b.refresh].sort());
    server.refreshes = [];
    expireAccess();
    await expect(api.get('/x/')).resolves.toMatchObject({ data: { id: 2 } });
    expect(server.refreshes).toEqual([b.refresh]);
  });
});

describe('3. the account changes while a refresh is running', () => {
  const answers: [string, Failure | null][] = [
    ['succeeds', null],
    ['is refused', { status: 401, data: REFUSED }],
    ['gets no answer', 'offline'],
  ];
  test.each(answers)('refresh of A %s after B signed in: B is untouched', async (_name, failure) => {
    await signIn(1);
    expireAccess();
    const g = gate();
    server.refreshGate = g.wait;
    server.refreshFailure = failure;
    const request = api.post('/a-data/', { secret: 'A' });
    const settled = expect(request).rejects.toThrow();
    await flush();
    expect(server.refreshes).toHaveLength(1);

    await clearSession();
    const b = await signIn(2);
    g.open();
    await settled;

    expect(await stored()).toEqual(b);
    expect(header()).toBe(`Bearer ${b.access}`);
    expect(expired).not.toHaveBeenCalled();
    expect(server.requests.filter((r) => r.token !== '' && r.token.startsWith('a:2'))).toEqual([]);
  });

  test('a 401 for A that arrives after B signed in is not repeated with the token of B', async () => {
    await signIn(1);
    expireAccess();
    const request = api.post('/a-data/', {});
    const settled = expect(request).rejects.toThrow();
    lockGpsOwner(); // B's credentials replace A's before the answer arrives
    const b = issue(2);
    setAuthToken(b.access);
    await authTokenStorage.setTokens(b.access, b.refresh);
    await settled;
    expect(server.refreshes).toEqual([]);
    expect(server.requests.map((r) => r.token.slice(0, 3))).toEqual(['a:1']);
    expect(await stored()).toEqual(b);
  });

  test('B does not wait for the refresh of A, it gets its own', async () => {
    const a = await signIn(1);
    expireAccess();
    const g = gate();
    server.refreshGate = g.wait;
    const old = expect(api.get('/a/')).rejects.toThrow();
    await flush();
    await clearSession();
    const b = await signIn(2);
    expireAccess();
    server.refreshGate = null;
    await expect(api.get('/b/')).resolves.toMatchObject({ data: { id: 2 } });
    expect(server.refreshes).toEqual([a.refresh, b.refresh]);
    const mine = await stored();
    g.open();
    await old;
    expect(await stored()).toEqual(mine);
  });

  test('sign-out during a refresh: no token comes back', async () => {
    await signIn(1);
    expireAccess();
    const g = gate();
    server.refreshGate = g.wait;
    const settled = expect(api.get('/x/')).rejects.toThrow();
    await flush();
    await clearSession();
    g.open();
    await settled;
    expect(await stored()).toEqual({ access: null, refresh: null });
    expect(header()).toBeUndefined();
    expect(expired).not.toHaveBeenCalled();
  });

  test('B signs in while the refreshed pair of A is being written to the keystore', async () => {
    const keystore = new Map<string, string>();
    const slow = () => new Promise<void>((resolve) => setImmediate(resolve));
    const store = jest.mocked(SecureStore);
    let slowWrites = 0;
    store.isAvailableAsync.mockResolvedValue(true);
    store.getItemAsync.mockImplementation(async (k) => keystore.get(k) ?? null);
    store.deleteItemAsync.mockImplementation(async (k) => void keystore.delete(k));
    store.setItemAsync.mockImplementation(async (k, v) => {
      if (v.includes(':1:')) {
        slowWrites += 1;
        for (let i = 0; i < 20; i += 1) await slow(); // writes of A are slow, B's are fast
      }
      keystore.set(k, v);
    });
    authTokenStorage.__resetForTests({ memoryFallback: false });
    try {
      await signIn(1);
      expireAccess();
      slowWrites = 0;
      const settled = expect(api.get('/x/')).rejects.toThrow();
      for (let i = 0; i < 200 && slowWrites === 0; i += 1) await slow();
      expect(slowWrites).toBeGreaterThan(0);
      const b = await signIn(2);
      await settled;
      await flush();
      expect([...keystore.values()].sort()).toEqual([b.access, b.refresh].sort());
      expect(header()).toBe(`Bearer ${b.access}`);
    } finally {
      store.isAvailableAsync.mockResolvedValue(false);
      store.getItemAsync.mockResolvedValue(null);
      store.setItemAsync.mockResolvedValue(undefined);
      store.deleteItemAsync.mockResolvedValue(undefined);
    }
  });
});

describe('a restart into a fix waits for a renewal (#884)', () => {
  test('asked for by any screen: from the request until the new tokens are in the phone', async () => {
    await signIn(1);
    expireAccess();
    const answer = gate();
    const keystore = gate();
    server.refreshGate = answer.wait;
    const replace = authTokenStorage.replaceTokens.bind(authTokenStorage);
    let written = false;
    const spy = jest.spyOn(authTokenStorage, 'replaceTokens').mockImplementation(async (...tokens) => {
      await keystore.wait;
      await replace(...tokens);
      written = true;
    });
    const history = api.get('/history/');
    expect(isRideRequestInFlight()).toBe(false);
    await flush();
    expect([server.refreshes.length, isRideRequestInFlight()]).toEqual([1, true]);
    answer.open();
    await flush();
    expect([spy.mock.calls.length, written, isRideRequestInFlight()]).toEqual([1, false, true]);
    keystore.open();
    await history;
    expect([written, isRideRequestInFlight()]).toEqual([true, false]);
  });

  test.each<[string, Failure]>([
    ['refused', { status: 401, data: REFUSED }],
    ['without an answer', 'timeout'],
  ])('%s: it counts no longer', async (_name, failure) => {
    await signIn(1);
    expireAccess();
    server.refreshFailure = failure;
    await expect(api.get('/history/')).rejects.toThrow();
    expect(isRideRequestInFlight()).toBe(false);
  });

  test('the tokens cannot be written: it counts no longer', async () => {
    await signIn(1);
    expireAccess();
    jest.spyOn(authTokenStorage, 'replaceTokens').mockRejectedValue(new Error('keystore'));
    await api.get('/history/');
    expect(isRideRequestInFlight()).toBe(false);
  });
});

describe('4. parallel 401s', () => {
  test('ten requests share one refresh and all succeed', async () => {
    await signIn(1);
    expireAccess();
    const all = await Promise.all(Array.from({ length: 10 }, (_, i) => api.get(`/x/${i}/`)));
    expect(all.every((r) => r.status === 200)).toBe(true);
    expect(server.refreshes).toHaveLength(1);
  });

  test('a 401 that arrives after the refresh finished uses the new token', async () => {
    const pair = await signIn(1);
    expireAccess();
    await api.get('/x/');
    await api.get('/late/', { headers: { Authorization: `Bearer ${pair.access}` } });
    expect(server.refreshes).toHaveLength(1);
    expect(server.requests.at(-1)).toEqual({ path: '/late/', token: (await stored()).access });
  });

  test('ten requests share one failed refresh as well', async () => {
    await signIn(1);
    expireAccess();
    server.refreshFailure = 'offline';
    const all = await Promise.allSettled(Array.from({ length: 10 }, () => api.get('/x/')));
    expect(all.every((r) => r.status === 'rejected')).toBe(true);
    expect(server.refreshes).toHaveLength(1);
    expect(expired).not.toHaveBeenCalled();
  });
});

describe('5. GPS delivery while the refresh has no network', () => {
  const memory = () => {
    const mem = new Map<string, string>();
    __setGpsStorageForTests({
      getString: (k: string) => mem.get(k),
      set: (k: string, v: string) => void mem.set(k, v),
      delete: (k: string) => void mem.delete(k),
    } as unknown as Parameters<typeof __setGpsStorageForTests>[0]);
    return mem;
  };

  test('the batch stays queued, the account stays signed in, the next attempt delivers', async () => {
    const mem = memory();
    const point = {
      device_id: 'd', user_id: 1, activity_id: 42, lat: 52, lon: 21, altitude_m: 1, speed_ms: 1,
      accuracy_m: 1, timestamp: 1_789_000_000_000, seq: 1, idempotency_key: '42:1:1',
    };
    mem.set('gps_buffer_schema', '2');
    mem.set('gps_outbox', JSON.stringify([
      { client_batch_id: 'b1', points: [point], created_at: 1, attempts: 0, state: 'pending', owner_user_id: 1, activity_id: 42 },
    ]));
    await signIn(1);
    expireAccess();
    server.refreshFailure = 'offline';
    await processGpsOutbox();
    expect(JSON.parse(mem.get('gps_outbox')!)).toMatchObject([
      { client_batch_id: 'b1', state: 'pending', attempts: 1, points: [{ seq: 1 }] },
    ]);
    expect(expired).not.toHaveBeenCalled();

    server.refreshFailure = null;
    await processGpsOutbox();
    expect(server.requests.filter((r) => r.path.includes('telemetry.test'))).toHaveLength(1);
    expect(JSON.parse(mem.get('gps_outbox') ?? '[]')).toEqual([]);
  });

  test('a ride start fails as a network error and its intent is created on retry', async () => {
    const mem = memory();
    await signIn(1);
    expireAccess();
    server.refreshFailure = 'timeout';
    const ride = { type: 'BIKE', start_time: '2026-12-18T10:00:00Z', owner_user_id: 1 } as const;
    await expect(createSessionWithDurability(ride)).rejects.toMatchObject({ code: 'NETWORK' });
    expect([...mem.values()].join()).toContain('2026-12-18T10:00:00Z');
    server.refreshFailure = null;
    await expect(createSessionWithDurability(ride)).resolves.toBe(1);
    expect([...mem.values()].join()).not.toContain('2026-12-18T10:00:00Z');
  });

  test('the profile at launch fails as a network error, not as a refusal', async () => {
    const pair = await signIn(1);
    expireAccess();
    server.refreshFailure = 'offline';
    await expect(loadSessionProfile()).rejects.toMatchObject({ code: 'NETWORK' });
    expect(await stored()).toEqual(pair);
  });
});
