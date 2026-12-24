import axios, { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import {
  API_PATHS_FULL,
  mobileActivityPaths,
  type TokenRefreshResponse,
} from '@4velo/api-client';
import { authTokenStorage } from './authTokenStorage';
import { AuthAppError, NetworkAppError, telemetryContext, toAppError } from './appError';
import { firebaseCapture } from './FirebaseService';
import { subscribeActiveGpsOwner } from './gpsOwner';
import { isMmkvFallbackActive } from './mmkvSupport';
import { asRideRequest } from './rideRequests';
import { noteRefreshSettled, noteRefreshUnanswered, noteServerWait } from './serverWait';
import { API_BASE_URL } from './apiBaseUrl';
import { useI18n } from '../i18n/useI18n';

const BASE_URL = API_BASE_URL;

if (!BASE_URL) {
  console.warn(
    '[API] Missing EXPO_PUBLIC_API_URL. Configure runtime env before release builds.',
  );
}

/** Background endpoints — failures must not spam LogBox or Crashlytics. */
const SILENT_ERROR_URL_FRAGMENTS = [
  API_PATHS_FULL.usersPushRegister,
  '/users/push/register',
  API_PATHS_FULL.betaFeedback,
];

function isSilentApiError(url: string | undefined): boolean {
  if (!url) return false;
  return SILENT_ERROR_URL_FRAGMENTS.some((fragment) => url.includes(fragment));
}

function formatClientErrorMessage(
  error: AxiosError<{ error?: string; detail?: string }>,
): string {
  const axiosMsg = error.message || '';
  const bodyMsg = error.response?.data?.error || error.response?.data?.detail;

  if (!error.response) {
    if (axiosMsg === 'Network Error' || /network/i.test(axiosMsg)) {
      if (__DEV__ && isMmkvFallbackActive()) {
        return 'Wyłącz Remote JS Debugging (menu deweloperskie), aby API działało na urządzeniu.';
      }
      return 'Brak połączenia z serwerem. Sprawdź internet i spróbuj ponownie.';
    }
    return bodyMsg || axiosMsg || 'Błąd sieci';
  }

  return bodyMsg || axiosMsg || 'Błąd sieci';
}

export const api = axios.create({
  baseURL: BASE_URL,
  headers: { 'Content-Type': 'application/json' },
  timeout: 15_000,
});

// The server writes some of its messages in the language asked for here.
api.interceptors.request.use((req) => {
  req.headers['Accept-Language'] = useI18n.getState().locale;
  return req;
});

type RetryableConfig = InternalAxiosRequestConfig & { _retry?: boolean };

let onSessionExpired: (() => void) | null = null;

export function setOnSessionExpired(handler: (() => void) | null): void {
  onSessionExpired = handler;
}

/**
 * Which credentials the client holds. The GPS session epoch marks every change
 * of the signed-in account, but it also advances when the profile of credentials
 * already in use is loaded (nobody -> account). That is not a new session here:
 * dropping a rotated refresh token then would sign the rider out, because the
 * server has already blacklisted the previous one.
 */
let credentialSession = 0;
let currentAccess: string | null = null;
/** Access tokens issued to the current session. Memory only, never logged. */
const sessionAccessTokens = new Set<string>();

/**
 * Renewed refresh token that could not be written to the keystore, which still
 * holds one of `replaces` (used up at the server). Memory only, never logged.
 * Used by the session that renewed it, or, after that session was suspended and
 * restored, when the keystore gives back exactly a token it replaced: the same
 * sign-in of the same account. A sign-out drops it.
 */
let unsaved: { session: number; replaces: string[]; refresh: string } | null = null;

subscribeActiveGpsOwner((next, previous, change) => {
  if (change === 'signed-out') unsaved = null;
  if (next != null && previous == null) return;
  credentialSession += 1;
  noteRefreshSettled();
  sessionAccessTokens.clear();
});

type RefreshOutcome =
  | { kind: 'access'; access: string }
  /** The server refused the refresh token: the session is over. */
  | { kind: 'refused' }
  /** No verdict (offline, timeout, 429, 5xx): tokens stay, try again later. */
  | { kind: 'unavailable' }
  /** The signed-in account changed meanwhile: the result is nobody's. */
  | { kind: 'superseded' };

let refreshInFlight: { session: number; promise: Promise<RefreshOutcome> } | null = null;

const MAX_REFRESH_PAUSE_MS = 5 * 60_000;
/** The server asked to wait (Retry-After); only that session's refresh waits. */
let refreshPause: { session: number; until: number } | null = null;

function isAuthEndpoint(url: string | undefined): boolean {
  if (!url) return false;
  return (
    url.includes(API_PATHS_FULL.authToken) ||
    url.includes(API_PATHS_FULL.authTokenRefresh) ||
    url.includes(API_PATHS_FULL.usersRegister)
  );
}

function isRefreshPaused(session: number): boolean {
  if (refreshPause?.session !== session) return false;
  const left = refreshPause.until - Date.now();
  // More than the maximum left means the device clock was moved back.
  return left > 0 && left <= MAX_REFRESH_PAUSE_MS;
}

function retryAfterMs(error: AxiosError): number {
  const seconds = Number(error.response?.headers?.['retry-after']);
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 0;
}

function noteRetryAfter(session: number, error: AxiosError): void {
  const wait = Math.min(retryAfterMs(error), MAX_REFRESH_PAUSE_MS);
  if (wait > 0) refreshPause = { session, until: Date.now() + wait };
}

async function endSession(): Promise<RefreshOutcome> {
  // Everything takes effect before the await; afterwards the next account may be
  // signed in (the storage queues its tokens behind this removal).
  const cleared = authTokenStorage.clearTokens();
  unsaved = null;
  setAuthToken(null);
  onSessionExpired?.();
  await cleared.catch((err) => firebaseCapture(err, 'AUTH_TOKEN_CLEAR_FAILED'));
  return { kind: 'refused' };
}

async function refreshAccessToken(session: number): Promise<RefreshOutcome> {
  const superseded = () => credentialSession !== session;
  if (isRefreshPaused(session)) return { kind: 'unavailable' };

  let refresh = unsaved?.session === session ? unsaved.refresh : null;
  if (!refresh) {
    try {
      refresh = await authTokenStorage.getRefreshToken();
    } catch (err) {
      firebaseCapture(err, 'AUTH_TOKEN_READ_FAILED');
      return superseded() ? { kind: 'superseded' } : { kind: 'unavailable' };
    }
    if (superseded()) return { kind: 'superseded' };
    if (refresh && unsaved?.replaces.includes(refresh)) refresh = unsaved.refresh;
  }
  if (!refresh) return endSession();

  let data: Partial<TokenRefreshResponse> | undefined;
  const askedAt = Date.now();
  try {
    const res = await axios.post<TokenRefreshResponse>(
      `${BASE_URL}${API_PATHS_FULL.authTokenRefresh}`,
      { refresh },
      { headers: { 'Content-Type': 'application/json' }, timeout: 15_000 },
    );
    data = res.data;
    if (!superseded()) noteRefreshSettled();
  } catch (err) {
    if (superseded()) return { kind: 'superseded' };
    const status = axios.isAxiosError(err) ? err.response?.status : undefined;
    if (status === undefined) noteRefreshUnanswered(askedAt);
    else noteRefreshSettled();
    if (status === 400 || status === 401) {
      // Only the status: the axios error carries the refresh token in its request.
      firebaseCapture(
        new AuthAppError(`Token refresh refused (${status})`),
        'AUTH_REFRESH_FAILED',
      );
      return endSession();
    }
    if (axios.isAxiosError(err)) noteRetryAfter(session, err);
    return { kind: 'unavailable' };
  }
  if (superseded()) return { kind: 'superseded' };

  const access = data?.access;
  // 200 without a token is not the refresh endpoint talking (captive portal, proxy).
  if (typeof access !== 'string' || !access) return { kind: 'unavailable' };
  // The server rotates refresh tokens and blacklists the one just used.
  const nextRefresh = data?.refresh || refresh;
  setAuthToken(access);
  try {
    // Queued before any later sign-in or sign-out writes, so it cannot overwrite them.
    await authTokenStorage.replaceTokens(access, nextRefresh);
    if (!superseded()) unsaved = null;
  } catch (err) {
    if (!superseded()) {
      unsaved = { session, replaces: [...(unsaved?.replaces ?? []), refresh], refresh: nextRefresh };
    }
    firebaseCapture(err, 'AUTH_TOKEN_STORE_FAILED');
  }
  return superseded() ? { kind: 'superseded' } : { kind: 'access', access };
}

/** A usable access token for the session that sent `rejected`; one refresh at a time. */
async function renewAccess(rejected: string): Promise<RefreshOutcome> {
  // Sent with no token or with another session's: this session must not answer for it.
  if (!sessionAccessTokens.has(rejected)) return { kind: 'superseded' };
  // A late 401 for a token that was already replaced needs no further refresh.
  if (currentAccess && currentAccess !== rejected) {
    return { kind: 'access', access: currentAccess };
  }
  const session = credentialSession;
  if (refreshInFlight?.session !== session) {
    const flight = {
      session,
      // The server takes back the old token at once: the new one has to reach the phone (#884).
      promise: asRideRequest(() => refreshAccessToken(session)).finally(() => {
        if (refreshInFlight === flight) refreshInFlight = null;
      }),
    };
    refreshInFlight = flight;
  }
  const outcome = await refreshInFlight!.promise;
  return credentialSession === session || outcome.kind === 'refused'
    ? outcome
    : { kind: 'superseded' };
}

function bearerToken(config: InternalAxiosRequestConfig): string {
  const header = config.headers?.Authorization;
  return typeof header === 'string' ? header.replace(/^Bearer /, '') : '';
}

function unwrapEnvelope<T>(res: AxiosResponse<T>): AxiosResponse<T> {
  const body = res.data as unknown;
  if (body && typeof body === 'object' && 'ok' in body && 'data' in body) {
    (res as AxiosResponse<unknown>).data = (body as { data: T }).data;
  }
  return res;
}

if (__DEV__) {
  api.interceptors.request.use((req) => {
    console.log(`[API] ${req.method?.toUpperCase()} ${req.url}`);
    return req;
  });
}

api.interceptors.response.use(
  (res) => unwrapEnvelope(res),
  async (error: AxiosError<{ error?: string; detail?: string }>) => {
    const original = error.config as RetryableConfig | undefined;
    let refreshUnavailable = false;

    if (
      error.response?.status === 401 &&
      original &&
      !original._retry &&
      !isAuthEndpoint(original.url)
    ) {
      original._retry = true;
      const renewed = await renewAccess(bearerToken(original));
      if (renewed.kind === 'access') {
        original.headers.Authorization = `Bearer ${renewed.access}`;
        const retryRes = await api.request(original);
        return unwrapEnvelope(retryRes);
      }
      refreshUnavailable = renewed.kind === 'unavailable';
    }

    const msg = refreshUnavailable
      ? 'Nie udało się teraz odnowić sesji. Sprawdź internet i spróbuj ponownie.'
      : formatClientErrorMessage(error);
    // Without a verdict on the session the request may simply be repeated later.
    const appErr =
      error.response?.status === 401 && !refreshUnavailable
        ? new AuthAppError(msg, telemetryContext(toAppError(error, msg)))
        : new NetworkAppError(msg, {
            ...telemetryContext(toAppError(error, msg)),
            // No answer, or no verdict on the session, has no status of its own.
            status: refreshUnavailable ? undefined : error.response?.status,
            retryAfterMs: retryAfterMs(error),
          });

    if (__DEV__) {
      console.warn(
        `[API] ${error.config?.method?.toUpperCase()} ${error.config?.url} → ${msg}`,
      );
    }
    const silent = isSilentApiError(error.config?.url);
    if (!silent) {
      firebaseCapture(appErr, 'API_ERROR');
    }
    return Promise.reject(appErr);
  },
);

export const setAuthToken = (token: string | null) => {
  currentAccess = token;
  if (token) sessionAccessTokens.add(token);
  if (token) {
    api.defaults.headers.common.Authorization = `Bearer ${token}`;
  } else {
    delete api.defaults.headers.common.Authorization;
  }
};

export type TelemetryIngestToken = {
  token: string;
  expiresAt: string;
  audience: 'telemetry';
  activityId: number;
};

/**
 * Fetch a short-lived JWT scoped to one activity for telemetry ingest.
 *
 * The middleware in `telemetry/ingest_auth.py` enforces ``aud='telemetry'`` when
 * the deployment enables audience enforcement, so the Django access token
 * cannot be replayed against the telemetry service. This authenticated Django
 * endpoint is the supported way for mobile clients to obtain the scoped token
 * once the activity has been created.
 *
 * Returns null on failure; callers should fall back to skipping the batch
 * (the outbox retains points for the next attempt).
 */
export async function getTelemetryIngestToken(
  activityId: number,
): Promise<TelemetryIngestToken | null> {
  try {
    const res = await api.post<{
      token: string;
      expires_at: string;
      audience: 'telemetry';
      activity_id: number;
    }>(
      mobileActivityPaths.sessionTelemetryToken(activityId),
      undefined,
      { timeout: 10_000 },
    );
    const body = res.data;
    if (!body?.token || body.audience !== 'telemetry') return null;
    return {
      token: body.token,
      expiresAt: body.expires_at,
      audience: 'telemetry',
      activityId: body.activity_id,
    };
  } catch (err) {
    noteServerWait(err);
    if (__DEV__) {
      console.warn(
        `[API] telemetry-token(${activityId}) failed:`,
        err instanceof Error ? err.message : err,
      );
    }
    return null;
  }
}

export default api;
