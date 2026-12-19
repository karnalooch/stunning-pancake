/**
 * Secure token storage — Keychain (iOS) / Keystore (Android) via expo-secure-store.
 * Migrates legacy MMKV tokens on first access.
 */

import * as SecureStore from 'expo-secure-store';
import { createAppMmkv, type AppMmkvStorage } from './mmkvStorage';

const ACCESS_KEY = '4velo.auth.access';
const REFRESH_KEY = '4velo.auth.refresh';
/**
 * Numeric id of the account the stored tokens belong to, nothing else. It is
 * removed before tokens of another sign-in are written and before tokens are
 * removed, so at every moment it is either right or missing.
 */
const ACCOUNT_KEY = '4velo.auth.account';
const LEGACY_ACCESS = 'auth_token';
const LEGACY_REFRESH = 'refresh_token';

let legacyMmkv: AppMmkvStorage | null | undefined;
let migrationDone = false;

/** In-memory fallback when SecureStore is unavailable (tests / web). */
const memoryStore = new Map<string, string>();

let memoryFallback = false;

async function ensureAvailability(): Promise<void> {
  if (memoryFallback) return;
  try {
    const available = await SecureStore.isAvailableAsync();
    memoryFallback = !available;
  } catch {
    memoryFallback = true;
  }
}

function getLegacyMmkv(): AppMmkvStorage | null {
  if (legacyMmkv !== undefined) return legacyMmkv;
  try {
    legacyMmkv = createAppMmkv();
  } catch {
    legacyMmkv = null;
  }
  return legacyMmkv;
}

async function migrateFromLegacyMmkv(): Promise<void> {
  if (migrationDone) return;
  migrationDone = true;

  const legacy = getLegacyMmkv();
  if (!legacy) return;

  const legacyAccess = legacy.getString(LEGACY_ACCESS);
  if (!legacyAccess) return;

  await ensureAvailability();
  const existing = memoryFallback
    ? memoryStore.get(ACCESS_KEY)
    : await SecureStore.getItemAsync(ACCESS_KEY);

  if (!existing) {
    const legacyRefresh = legacy.getString(LEGACY_REFRESH);
    await secureDelete(ACCOUNT_KEY);
    await secureSet(ACCESS_KEY, legacyAccess);
    if (legacyRefresh) {
      await secureSet(REFRESH_KEY, legacyRefresh);
    } else {
      await secureDelete(REFRESH_KEY);
    }
  }

  legacy.delete(LEGACY_ACCESS);
  legacy.delete(LEGACY_REFRESH);
}

async function secureGet(key: string): Promise<string | null> {
  await ensureAvailability();
  if (memoryFallback) return memoryStore.get(key) ?? null;
  return SecureStore.getItemAsync(key);
}

async function secureSet(key: string, value: string): Promise<void> {
  await ensureAvailability();
  if (memoryFallback) {
    memoryStore.set(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function secureDelete(key: string): Promise<void> {
  await ensureAvailability();
  if (memoryFallback) {
    memoryStore.delete(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

async function writeTokens(access: string, refresh: string | null): Promise<void> {
  // Refresh first: killed in between, an old access token still renews itself,
  // while an old (rotated, blacklisted) refresh token would end the session.
  if (refresh) {
    await secureSet(REFRESH_KEY, refresh);
  } else {
    await secureDelete(REFRESH_KEY);
  }
  await secureSet(ACCESS_KEY, access);
}

/**
 * One operation at a time, in call order. A pair is two keystore writes; without
 * the queue a token refresh and a sign-in could leave a mix of two accounts.
 */
let queue: Promise<unknown> = Promise.resolve();

function enqueue<T>(operation: () => Promise<T>): Promise<T> {
  const result = queue.then(operation);
  queue = result.catch(() => undefined);
  return result;
}

export const authTokenStorage = {
  getAccessToken(): Promise<string | null> {
    return enqueue(async () => {
      await migrateFromLegacyMmkv();
      return secureGet(ACCESS_KEY);
    });
  },

  getRefreshToken(): Promise<string | null> {
    return enqueue(async () => {
      await migrateFromLegacyMmkv();
      return secureGet(REFRESH_KEY);
    });
  },

  /** Tokens of a new sign-in: whose they are is not known yet. */
  setTokens(access: string, refresh: string | null): Promise<void> {
    return enqueue(async () => {
      await secureDelete(ACCOUNT_KEY);
      await writeTokens(access, refresh);
    });
  },

  /** Renewed tokens of the same sign-in: the account stays. */
  replaceTokens(access: string, refresh: string | null): Promise<void> {
    return enqueue(() => writeTokens(access, refresh));
  },

  /** The server said whose the stored tokens are. */
  setAccountId(userId: number): Promise<void> {
    return enqueue(async () => {
      const value = String(userId);
      if ((await secureGet(ACCOUNT_KEY)) !== value) await secureSet(ACCOUNT_KEY, value);
    });
  },

  /** Account of the stored tokens; null when unknown or when there are no tokens. */
  getAccountId(): Promise<number | null> {
    return enqueue(async () => {
      if (!(await secureGet(ACCESS_KEY))) return null;
      const value = await secureGet(ACCOUNT_KEY);
      return value && /^\d+$/.test(value) ? Number(value) : null;
    });
  },

  clearTokens(): Promise<void> {
    return enqueue(async () => {
      await secureDelete(ACCOUNT_KEY);
      await secureDelete(ACCESS_KEY);
      await secureDelete(REFRESH_KEY);
      const legacy = getLegacyMmkv();
      legacy?.delete(LEGACY_ACCESS);
      legacy?.delete(LEGACY_REFRESH);
    });
  },

  /** Test-only: reset in-memory fallback state. */
  __resetForTests(options = { memoryFallback: true }): void {
    queue = Promise.resolve();
    memoryStore.clear();
    migrationDone = false;
    memoryFallback = options.memoryFallback;
  },
};
