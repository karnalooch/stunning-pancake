// @vitest-environment jsdom
import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../api/client';
import { useAuth } from '../core/auth/useAuth';

/** Like the server: an access token can expire, a refresh token works once. */
let access: string;
let refresh: string;
let issued: number;
const before = useAuth.getState();

const answer = (config: InternalAxiosRequestConfig, status: number, data: unknown) =>
  ({ config, status, statusText: '', headers: {}, data });

const expire = () => { access = 'expired-for-the-server'; };
const refreshes = vi.fn();

beforeEach(() => {
  access = 'access-0';
  refresh = 'refresh-0';
  issued = 0;
  localStorage.setItem('access_token', access);
  localStorage.setItem('refresh_token', refresh);
  useAuth.setState({
    user: { id: 1, username: 'boss', role: 'GLOBAL_OWNER' } as unknown as typeof before.user,
    isAuthenticated: true, token: access, refreshToken: refresh,
  });
  apiClient.defaults.adapter = async (config) => {
    await Promise.resolve();
    if (config.headers.Authorization === `Bearer ${access}`) {
      return answer(config, 200, config.url?.includes('my_roles') ? [] : { ok: true });
    }
    throw new AxiosError('401', undefined, config, null, answer(config, 401, {}));
  };
  vi.spyOn(axios, 'post').mockImplementation(async (_url, body) => {
    refreshes();
    await Promise.resolve();
    if ((body as { refresh: string }).refresh !== refresh) throw new AxiosError('401');
    issued += 1;
    access = `access-${issued}`;
    refresh = `refresh-${issued}`;
    return { data: { access, refresh } };
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  refreshes.mockClear();
  localStorage.clear();
  useAuth.setState(before);
});

const signedIn = () => {
  expect(useAuth.getState().isAuthenticated).toBe(true);
  expect(useAuth.getState().refreshToken).toBe(refresh);
  expect(localStorage.getItem('refresh_token')).toBe(refresh);
  expect(localStorage.getItem('access_token')).toBe(access);
};

describe('the session of the panel is renewed', () => {
  it('twice in a row', async () => {
    for (const turn of [1, 2]) {
      expire();
      expect((await apiClient.get('/users/all/')).data).toEqual({ ok: true });
      expect(refreshes).toHaveBeenCalledTimes(turn);
      signedIn();
    }
  });

  it('twice in a row before the profile is read', async () => {
    useAuth.setState({ user: null });
    for (let turn = 0; turn < 2; turn += 1) {
      expire();
      await apiClient.get('/users/profile/');
      expect(localStorage.getItem('refresh_token')).toBe(refresh);
      expect(useAuth.getState().refreshToken).toBe(refresh);
    }
  });

  it('once for requests refused together', async () => {
    expire();
    const all = await Promise.all(['/a/', '/b/', '/c/'].map((url) => apiClient.get(url)));
    expect(all.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(refreshes).toHaveBeenCalledTimes(1);
    signedIn();
  });

  it('with the token another tab has left', async () => {
    expire();
    refresh = 'refresh-of-another-tab';
    localStorage.setItem('refresh_token', refresh);
    await apiClient.get('/users/all/');
    signedIn();
  });

  it('at the opening of the panel, and the new tokens stay', async () => {
    const serve = apiClient.defaults.adapter;
    const usual = axios.defaults.adapter;
    axios.defaults.adapter = serve;
    expire();
    vi.resetModules();
    try {
      const { useAuth: opened } = await import('../core/auth/useAuth');
      await vi.waitFor(() => expect(opened.getState().isAuthenticated).toBe(true));
      expect(refreshes).toHaveBeenCalledTimes(1);
      expect(opened.getState().refreshToken).toBe('refresh-1');
      expect(localStorage.getItem('refresh_token')).toBe('refresh-1');
      expect(localStorage.getItem('access_token')).toBe('access-1');
    } finally {
      axios.defaults.adapter = usual;
    }
  });

  it('and ends when the server refuses it', async () => {
    expire();
    refresh = 'revoked';
    await expect(apiClient.get('/users/all/')).rejects.toThrow();
    expect(useAuth.getState().isAuthenticated).toBe(false);
    expect(localStorage.getItem('refresh_token')).toBeNull();
  });
});
