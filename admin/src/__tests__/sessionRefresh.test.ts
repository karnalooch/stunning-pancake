// @vitest-environment jsdom
import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../api/client';
import { queryClient } from '../api/queryClient';
import { reloadPanel } from '../core/auth/reloadPanel';
import { currentSession } from '../core/auth/tokens';
import { useAuth } from '../core/auth/useAuth';
import { getViewportCache, setViewportCache, viewportCacheWriter } from '../modules/analytics/live-map/engine/liveMapViewportCache';

vi.mock('../core/auth/reloadPanel', () => ({ reloadPanel: vi.fn() }));

const jwt = (user: number, name: string) =>
  `h.${btoa(JSON.stringify({ user_id: String(user), name }))}.s`;
const account = (id: number) =>
  ({ id, username: `user${id}`, role: 'GLOBAL_OWNER' }) as unknown as NonNullable<ReturnType<typeof useAuth.getState>['user']>;
const later = () => {
  let go = () => {};
  const wait = new Promise<void>((resolve) => { go = resolve; });
  return { wait, go };
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

/** Like the server: an access token can expire, a refresh token works once. */
const server = {
  access: new Set<string>(),
  refresh: new Map<string, number>(),
  issued: 0,
  seen: [] as { url: string; method: string; token: string; data?: unknown }[],
  refreshes: 0,
  hold: {} as Record<string, Promise<void> | undefined>,
  refusal: null as null | number | 'network',
  refusesNewAccess: false,
  issue(user: number) {
    this.issued += 1;
    const pair = { access: jwt(user, `access-${this.issued}`), refresh: jwt(user, `refresh-${this.issued}`) };
    if (!this.refusesNewAccess) this.access.add(pair.access);
    this.refresh.set(pair.refresh, user);
    return pair;
  },
  expire() { this.access.clear(); },
};

const answer = (config: InternalAxiosRequestConfig, status: number, data: unknown) =>
  ({ config, status, statusText: '', headers: {}, data });
const refused = (config: InternalAxiosRequestConfig, status: number) =>
  new AxiosError(String(status), undefined, config, null, answer(config, status, {}));

const store = (pair: { access: string; refresh: string }) => {
  localStorage.setItem('access_token', pair.access);
  localStorage.setItem('refresh_token', pair.refresh);
};
const stored = () => [localStorage.getItem('access_token'), localStorage.getItem('refresh_token')];
const fromAnotherTab = (key: string | null = 'refresh_token') =>
  window.dispatchEvent(new StorageEvent('storage', { key }));

beforeEach(async () => {
  Object.assign(server, {
    access: new Set(), refresh: new Map(), issued: 0, seen: [], refreshes: 0, hold: {}, refusal: null, refusesNewAccess: false,
  });
  apiClient.defaults.adapter = async (config) => {
    const url = String(config.url);
    const token = String(config.headers.Authorization ?? '').replace('Bearer ', '');
    server.seen.push({ url, method: String(config.method), token, data: config.data });
    const known = server.access.has(token);
    await server.hold[url];
    if (!known) throw refused(config, 401);
    return answer(config, 200, url.includes('my_roles') ? [] : { ok: true });
  };
  vi.spyOn(axios, 'post').mockImplementation(async (url, body) => {
    server.refreshes += 1;
    const config = { url } as InternalAxiosRequestConfig;
    const { refresh } = body as { refresh: string };
    const { refusal } = server;
    const user = server.refresh.get(refresh);
    const pair = refusal === null && user !== undefined ? server.issue(user) : null;
    if (pair) server.refresh.delete(refresh);
    await server.hold.refresh;
    if (refusal === 'network') throw new AxiosError('Network Error', 'ERR_NETWORK', config);
    if (!pair) throw refused(config, refusal ?? 401);
    return { data: pair };
  });
  const first = server.issue(1);
  await useAuth.getState().login(first.access, first.refresh, account(1));
  server.seen = [];
});

afterEach(() => {
  useAuth.getState().logout();
  vi.restoreAllMocks();
  vi.mocked(reloadPanel).mockClear();
  localStorage.clear();
});

const signedInAs = (id: number) => {
  const state = useAuth.getState();
  expect(state.isAuthenticated).toBe(true);
  expect(state.user?.id).toBe(id);
  expect([state.token, state.refreshToken]).toEqual(stored());
};
const signedOut = () => {
  expect(useAuth.getState()).toMatchObject({ isAuthenticated: false, user: null, token: null, refreshToken: null });
};
const sent = (url: string) => server.seen.filter((r) => r.url === url);

describe('the session is renewed', () => {
  it('twice in a row, reading the permissions again', async () => {
    for (const turn of [1, 2]) {
      server.expire();
      expect((await apiClient.get('/a/')).data).toEqual({ ok: true });
      await settle();
      expect(server.refreshes).toBe(turn);
      expect(server.seen.filter((r) => r.url.includes('my_roles'))).toHaveLength(turn);
      signedInAs(1);
    }
  });

  it('once for requests refused together', async () => {
    server.expire();
    const all = await Promise.all(['/a/', '/b/', '/c/'].map((url) => apiClient.get(url)));
    expect(all.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(server.refreshes).toBe(1);
    signedInAs(1);
  });

  it('and a refused write is repeated exactly once, with the same body', async () => {
    server.expire();
    await apiClient.post('/write/', { a: 1 });
    expect(sent('/write/').map((r) => [r.method, r.data])).toEqual([['post', '{"a":1}'], ['post', '{"a":1}']]);
    expect(sent('/write/')[1].token).toBe(useAuth.getState().token);
  });

  it('with the token another tab has renewed', async () => {
    server.expire();
    store(server.issue(1));
    server.expire();
    await apiClient.get('/a/');
    signedInAs(1);
  });

  it('when another tab was given the same pair and has kept it', async () => {
    server.expire();
    const { wait, go } = later();
    server.hold.refresh = wait;
    const request = apiClient.get('/a/');
    await settle();
    const [access] = [...server.access];
    const [refresh] = [...server.refresh.keys()];
    store({ access, refresh });
    go();
    expect((await request).status).toBe(200);
    expect(reloadPanel).not.toHaveBeenCalled();
    signedInAs(1);
  });

  it('one tab at a time where the browser has locks', async () => {
    const request = vi.fn((_name: string, _options: unknown, work: () => Promise<unknown>) => work());
    vi.stubGlobal('navigator', { ...navigator, locks: { request } });
    server.expire();
    await apiClient.get('/a/');
    expect(request).toHaveBeenCalledTimes(1);
    // A refusal in one's own turn is not asked for again.
    server.expire();
    server.refusal = 401;
    await expect(apiClient.get('/a/')).rejects.toThrow();
    expect(server.refreshes).toBe(2);
    vi.unstubAllGlobals();
  });

  it('without a turn when another tab does not give it back in time', async () => {
    const request = vi.fn((_name: string, { signal }: { signal: AbortSignal }) => new Promise((_, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason));
    }));
    vi.stubGlobal('navigator', { ...navigator, locks: { request } });
    vi.useFakeTimers();
    try {
      server.expire();
      const answered = apiClient.get('/a/');
      await vi.advanceTimersByTimeAsync(9_000);
      expect(server.refreshes).toBe(0);
      await vi.advanceTimersByTimeAsync(1_500);
      expect((await answered).status).toBe(200);
      expect(server.refreshes).toBe(1);
      signedInAs(1);
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });
});

describe('an answer of an ended session changes nothing', () => {
  it('renewal answered after signing out', async () => {
    server.expire();
    const { wait, go } = later();
    server.hold.refresh = wait;
    const request = apiClient.get('/a/');
    await settle();
    useAuth.getState().logout();
    go();
    await expect(request).rejects.toThrow();
    await settle();
    signedOut();
    expect(stored()).toEqual([null, null]);
    expect(sent('/a/')).toHaveLength(1);
  });

  it('permissions answered after signing out', async () => {
    const { wait, go } = later();
    server.expire();
    server.hold['/users/rbac/user-roles/my_roles/'] = wait;
    await apiClient.get('/a/');
    useAuth.getState().logout();
    go();
    await settle();
    signedOut();
    expect(useAuth.getState().permissions).toEqual([]);
    expect(stored()).toEqual([null, null]);
  });

  it('sign-in whose permissions are answered after signing out', async () => {
    const { wait, go } = later();
    server.hold['/users/rbac/user-roles/my_roles/'] = wait;
    const pair = server.issue(2);
    const login = useAuth.getState().login(pair.access, pair.refresh, account(2));
    useAuth.getState().logout();
    go();
    await login;
    signedOut();
    expect(stored()).toEqual([null, null]);
  });

  for (const refusal of [null, 401] as const) {
    it(`renewal of A ${refusal ? 'refused' : 'answered'} after signing in as B`, async () => {
      server.expire();
      const { wait, go } = later();
      server.hold.refresh = wait;
      server.refusal = refusal;
      const request = apiClient.post('/write/');
      await settle();
      useAuth.getState().logout();
      const second = server.issue(2);
      await useAuth.getState().login(second.access, second.refresh, account(2));
      go();
      await expect(request).rejects.toThrow();
      signedInAs(2);
      expect(stored()).toEqual([second.access, second.refresh]);
      expect(sent('/write/')).toHaveLength(1);
      expect(reloadPanel).not.toHaveBeenCalled();
    });
  }

  it('request of A refused after signing in as B is not sent as B', async () => {
    server.expire();
    const { wait, go } = later();
    server.hold['/write/'] = wait;
    const request = apiClient.post('/write/');
    await settle();
    useAuth.getState().logout();
    const second = server.issue(2);
    await useAuth.getState().login(second.access, second.refresh, account(2));
    go();
    await expect(request).rejects.toThrow();
    expect(server.refreshes).toBe(0);
    expect(sent('/write/')).toHaveLength(1);
    signedInAs(2);
  });
});

describe('another tab', () => {
  it('that signed out is not undone by a renewal here', async () => {
    server.expire();
    localStorage.clear();
    await expect(apiClient.get('/a/')).rejects.toThrow();
    expect(server.refreshes).toBe(0);
    signedOut();
    expect(stored()).toEqual([null, null]);
  });

  it('that signs out during a renewal is not undone', async () => {
    server.expire();
    const { wait, go } = later();
    server.hold.refresh = wait;
    const request = apiClient.get('/a/');
    await settle();
    localStorage.clear();
    go();
    await expect(request).rejects.toThrow();
    signedOut();
    expect(stored()).toEqual([null, null]);
  });

  it('with another account: the panel starts again, its tokens stay, nothing is repeated', async () => {
    server.expire();
    const second = server.issue(2);
    store(second);
    await expect(apiClient.post('/write/')).rejects.toThrow();
    expect(reloadPanel).toHaveBeenCalledTimes(1);
    expect(server.refreshes).toBe(0);
    expect(sent('/write/')).toHaveLength(1);
    expect(stored()).toEqual([second.access, second.refresh]);
  });

  it('that signs in to another account during a renewal: the same', async () => {
    server.expire();
    const { wait, go } = later();
    server.hold.refresh = wait;
    const request = apiClient.post('/write/');
    await settle();
    const second = server.issue(2);
    store(second);
    go();
    await expect(request).rejects.toThrow();
    expect(reloadPanel).toHaveBeenCalledTimes(1);
    expect(sent('/write/')).toHaveLength(1);
    expect(stored()).toEqual([second.access, second.refresh]);
  });

  it('is followed at once: sign-out, renewal, another account', async () => {
    const next = server.issue(1);
    store(next);
    fromAnotherTab();
    signedInAs(1);
    expect(useAuth.getState().token).toBe(next.access);

    const second = server.issue(2);
    store(second);
    fromAnotherTab();
    expect(reloadPanel).toHaveBeenCalledTimes(1);
    expect(stored()).toEqual([second.access, second.refresh]);

    localStorage.clear();
    fromAnotherTab(null);
    signedOut();
  });
});

describe('tokens given after turning MFA on', () => {
  it('are kept in the same session', () => {
    const next = server.issue(1);
    expect(useAuth.getState().renewTokens(currentSession(), next.access, next.refresh)).toBe(true);
    expect(stored()).toEqual([next.access, next.refresh]);
    signedInAs(1);
  });

  it('are dropped when another tab has signed out, or signed in to another account', () => {
    const next = server.issue(1);
    const second = server.issue(2);
    for (const left of [null, second]) {
      localStorage.clear();
      if (left) store(left);
      const kept = stored();
      expect(useAuth.getState().renewTokens(currentSession(), next.access, next.refresh)).toBe(false);
      expect(stored()).toEqual(kept);
      expect(useAuth.getState().token).not.toBe(next.access);
    }
  });
});

describe('answers kept in the memory of the panel', () => {
  const keep = () => queryClient.setQueryData(['users'], ['of the first account']);
  const kept = () => queryClient.getQueryData(['users']);

  it('stay when the session is renewed', async () => {
    keep();
    server.expire();
    await apiClient.get('/a/');
    await settle();
    expect(kept()).toBeTruthy();
  });

  it('go with a sign-out, a sign-in and a change of account in another tab', async () => {
    keep();
    useAuth.getState().logout();
    expect(kept()).toBeUndefined();

    keep();
    const second = server.issue(2);
    await useAuth.getState().login(second.access, second.refresh, account(2));
    expect(kept()).toBeUndefined();

    keep();
    store(server.issue(1));
    fromAnotherTab();
    expect(kept()).toBeUndefined();

    await useAuth.getState().login(second.access, second.refresh, account(2));
    keep();
    localStorage.clear();
    fromAnotherTab(null);
    expect(kept()).toBeUndefined();
  });

  it('of the live map go too, and a late one is not kept', () => {
    const view = { positions: [], meta: null };
    for (const end of [
      () => useAuth.getState().logout(),
      () => { useAuth.getState().startSession('a', 'r'); },
    ]) {
      setViewportCache('view', view);
      const keep = viewportCacheWriter();
      end();
      expect(getViewportCache('view')).toBeUndefined();
      keep('view', view);
      expect(getViewportCache('view')).toBeUndefined();
      viewportCacheWriter()('view', view);
      expect(getViewportCache('view')).toBeTruthy();
    }
  });

  it('do not come back with a late answer', async () => {
    const { wait, go } = later();
    const asked = queryClient.fetchQuery({ queryKey: ['users'], queryFn: () => wait.then(() => ['late']) });
    asked.catch(() => {});
    useAuth.getState().logout();
    go();
    await settle();
    expect(kept()).toBeUndefined();
  });
});

describe('what ends the session', () => {
  for (const refusal of ['network', 503, 429] as const) {
    it(`not a renewal that failed with ${refusal}`, async () => {
      const kept = stored();
      server.expire();
      server.refusal = refusal;
      await expect(apiClient.post('/write/')).rejects.toThrow();
      expect(stored()).toEqual(kept);
      signedInAs(1);
      expect(sent('/write/')).toHaveLength(1);
      server.refusal = null;
      expect((await apiClient.get('/a/')).status).toBe(200);
    });
  }

  it('a renewal refused by the server, together with the preview of an account', async () => {
    localStorage.setItem('impersonation_token', 'x');
    localStorage.setItem('impersonated_user', 'x');
    server.expire();
    server.refusal = 401;
    await expect(apiClient.get('/a/')).rejects.toThrow();
    signedOut();
    expect(localStorage.length).toBe(0);
  });

  it('a renewed access token that is refused, without a loop', async () => {
    server.expire();
    server.refusesNewAccess = true;
    await expect(apiClient.get('/a/')).rejects.toThrow();
    await settle();
    expect(server.refreshes).toBe(1);
    signedOut();
  });

  it('not a refused reading of the permissions, which starts no renewal', async () => {
    server.expire();
    const { wait, go } = later();
    server.hold['/users/rbac/user-roles/my_roles/'] = wait;
    await apiClient.get('/a/');
    server.expire();
    await apiClient.get('/b/'); // the next renewal, while the permissions are still read
    const newest = stored();
    server.expire();
    server.hold = {};
    void useAuth.getState().refreshPermissions();
    go();
    await settle();
    expect(server.refreshes).toBe(2);
    expect(stored()).toEqual(newest);
    signedInAs(1);
    expect(useAuth.getState().permissions).toEqual(['*']);
  });
});

describe('opening the panel with an expired access token', () => {
  const open = async (refusal: typeof server.refusal) => {
    const usual = axios.defaults.adapter;
    const old = apiClient.defaults.adapter;
    axios.defaults.adapter = async (config) => {
      const reply = await (old as (c: InternalAxiosRequestConfig) => Promise<ReturnType<typeof answer>>)(config);
      return config.url?.includes('profile') ? { ...reply, data: { id: 1, username: 'user1', role: 'GLOBAL_OWNER' } } : reply;
    };
    server.expire();
    server.refusal = refusal;
    vi.resetModules();
    try {
      const { useAuth: opened } = await import('../core/auth/useAuth');
      await vi.waitFor(() => expect(server.refreshes).toBe(1));
      await settle();
      return opened.getState();
    } finally {
      axios.defaults.adapter = usual;
    }
  };

  it('keeps the new tokens', async () => {
    const before = stored();
    const state = await open(null);
    expect(state).toMatchObject({ isAuthenticated: true, user: { id: 1 } });
    expect(stored()).toEqual([state.token, state.refreshToken]);
    expect(stored()).not.toEqual(before);
  });

  it('without a connection keeps the session for the next opening', async () => {
    const before = stored();
    expect((await open('network')).isAuthenticated).toBe(false);
    expect(stored()).toEqual(before);
  });

  it('clears a session the server refuses', async () => {
    expect((await open(401)).isAuthenticated).toBe(false);
    expect(stored()).toEqual([null, null]);
  });
});
