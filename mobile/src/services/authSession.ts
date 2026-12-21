/**
 * Session persistence — secure token storage + API auth header wiring.
 */

import type { TokenPair, UserProfile } from '@4velo/api-client';
import { AuthService, setAuthToken } from './api';
import { NetworkAppError } from './appError';
import { authTokenStorage } from './authTokenStorage';
import { firebaseCapture } from './FirebaseService';
import { getGpsSessionEpoch, lockGpsOwner, setActiveGpsOwner } from './gpsOwner';

/** A newer sign-in, sign-out or expiry happened while this step was waiting. */
export class SessionSupersededError extends Error {
  constructor() {
    super('The session changed while signing in');
    this.name = 'SessionSupersededError';
  }
}

/** Await one step of signing in; its outcome counts only for the same session. */
async function inSameSession<T>(epoch: number, step: Promise<T>): Promise<T> {
  try {
    return await step;
  } finally {
    // Throwing here on purpose replaces both the result and the step's own error.
    assertSameSession(epoch);
  }
}

function assertSameSession(epoch: number): void {
  if (getGpsSessionEpoch() !== epoch) throw new SessionSupersededError();
}

export async function persistSession(tokens: TokenPair): Promise<void> {
  // New credentials: who they belong to is unknown until the profile is loaded.
  // Until then nobody is the signed-in GPS owner (no claim, delivery or
  // finalization may run with the new token under the previous account's id).
  // Not a sign-out: the same rider may be signing in again during a ride.
  lockGpsOwner();
  await inSameSession(
    getGpsSessionEpoch(),
    authTokenStorage.setTokens(tokens.access, tokens.refresh ?? null),
  );
  setAuthToken(tokens.access);
}

/** Profile of the credentials now in use (just stored, or restored at launch). */
export async function loadSessionProfile(epoch = getGpsSessionEpoch()): Promise<UserProfile> {
  assertSameSession(epoch);
  const user = await inSameSession(epoch, AuthService.getProfile());
  // 200 without an account is not our server talking (captive portal, proxy).
  if (user?.id == null || !Number.isFinite(Number(user.id))) {
    throw new NetworkAppError('Brak połączenia z serwerem. Sprawdź internet i spróbuj ponownie.');
  }
  // Same session and no await since: the write is queued behind this session's
  // tokens and before those of any later sign-in, which removes it again.
  assertSameSession(epoch);
  authTokenStorage
    .setAccountId(Number(user.id))
    .catch((err) => firebaseCapture(err, 'AUTH_ACCOUNT_STORE_FAILED'));
  return user;
}

/** Account of the stored tokens, as the server last confirmed it. */
export async function loadRememberedAccount(epoch: number): Promise<number | null> {
  assertSameSession(epoch);
  return inSameSession(epoch, authTokenStorage.getAccountId());
}

/** Deliberate sign-out: a ride being recorded is paused for its owner. */
export async function clearSession(): Promise<void> {
  // Nobody is signed in: recorded GPS data stays on the device, undelivered.
  setActiveGpsOwner(null);
  // Before the await: afterwards the header may already be the next account's.
  setAuthToken(null);
  await authTokenStorage.clearTokens();
}

/** The credentials could not be used (not a sign-out): recording goes on. */
export async function discardSession(): Promise<void> {
  lockGpsOwner();
  setAuthToken(null);
  await authTokenStorage.clearTokens();
}

/**
 * The stored credentials could not be checked now (no coverage, server down).
 * Nobody is signed in, but the tokens stay for the next launch: only a refusal
 * by the refresh endpoint ends the session, and apiClient removes them then.
 */
export function suspendSession(): void {
  lockGpsOwner();
  setAuthToken(null);
}

/**
 * Returns the epoch of the restored session, or null when there is none to restore.
 * `yieldTo`: asked once the keystore is read, just before the session changes; true leaves
 * it to someone else (rideDeliveryTask.ts gives way to the screens reading it at the same time).
 */
export async function restoreSessionFromStorage(
  yieldTo: () => boolean = () => false,
): Promise<number | null> {
  const epoch = getGpsSessionEpoch();
  const access = await authTokenStorage.getAccessToken();
  // Somebody signed in while the keystore was being read: theirs is the session.
  if (!access || getGpsSessionEpoch() !== epoch || yieldTo()) return null;
  lockGpsOwner();
  setAuthToken(access);
  return getGpsSessionEpoch();
}

export async function loginAndLoadProfile(
  email: string,
  password: string,
): Promise<UserProfile> {
  const data = await AuthService.login(email, password);
  if (!data.access) throw new Error('Login returned no access token');
  await persistSession(data);
  return loadSessionProfile();
}

export async function registerAndLogin(
  payload: Parameters<typeof AuthService.register>[0],
  email: string,
  password: string,
): Promise<UserProfile> {
  await AuthService.register(payload);
  return loginAndLoadProfile(email, password);
}

export async function loadProfileAfterOAuth(
  access: string,
  refresh: string,
): Promise<UserProfile> {
  await persistSession({ access, refresh });
  return loadSessionProfile();
}
