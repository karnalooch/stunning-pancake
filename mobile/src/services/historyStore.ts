/**
 * The ride history an account last got from the server, for a rider without coverage. It is kept
 * 30 days from the download, in its own encrypted file with its own key, apart from the rides
 * themselves: a ride that was not sent yet is never here (waitingRides.ts), so no expiry can
 * touch it. The store works like the one of the route (guideRouteStore.ts). Nothing here is
 * logged: an error could quote what is stored.
 */
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import type { ActivityItem } from './api';
import { getActiveGpsOwner, isGpsDeliveryContextCurrent } from './gpsOwner';
import { appMmkvExists, createAppMmkv, deleteAppMmkv, type AppMmkvStorage } from './mmkvStorage';

export const HISTORY_KEY_ALIAS = '4velo.history.mmkv.encryption-key-v1';
export const HISTORY_STORAGE_ID = 'history-encrypted-v1';
/** No timer waits for it (one this long would fire at once): checked at launch and at each reading. */
export const HISTORY_TTL_MS = 30 * 24 * 60 * 60_000;
/** A clock turned back a little is no reason to lose the history; one turned back far must not prolong it. */
const FUTURE_LIMIT_MS = 24 * 60 * 60_000;

/** The account and its session at the moment a request is made (`epoch`: see gpsOwner.ts). */
export type RequestSession = { owner: number; epoch: number };
export type SavedHistory = { savedAt: number; items: ActivityItem[] };

const entryKey = (owner: number) => `history_${owner}`;

/** One queue for writing and removing, so a write in progress cannot bring a removed history back. */
let queue: Promise<unknown> = Promise.resolve();
function inTurn(operation: () => Promise<void>): Promise<void> {
  // The history is only a copy: when the phone cannot keep it, there is none.
  const result = queue.then(operation).catch(() => undefined);
  queue = result;
  return result;
}

let storage: AppMmkvStorage | null = null;
/** Once opened, a store is emptied and gets a new key; its file is not deleted (#952, see deleteAppMmkv). */
let opened: AppMmkvStorage | null = null;

const openWith = (encryptionKey: string) =>
  (opened ??= createAppMmkv({ id: HISTORY_STORAGE_ID, encryptionKey, encryptionType: 'AES-256' }));

/** Null when there is nothing to read, or no key to read it with. Creates no key and no file. */
async function openExisting(): Promise<AppMmkvStorage | null> {
  if (storage) return storage;
  if (!appMmkvExists(HISTORY_STORAGE_ID)) return null;
  const key = await SecureStore.getItemAsync(HISTORY_KEY_ALIAS);
  if (!key) return null;
  storage = openWith(key);
  return storage;
}

async function openForWriting(): Promise<AppMmkvStorage | null> {
  if (storage) return storage;
  if (!(await SecureStore.isAvailableAsync())) return null;
  // Throws when the keystore cannot answer now: then the key is not replaced.
  const stored = await SecureStore.getItemAsync(HISTORY_KEY_ALIAS);
  if (stored) return (storage = openWith(stored));
  // Without its key an old file cannot be read.
  if (!opened && appMmkvExists(HISTORY_STORAGE_ID)) deleteAppMmkv(HISTORY_STORAGE_ID);
  // 16 random bytes: 32 characters, the whole length of an AES-256 key of MMKV.
  const bytes = await Crypto.getRandomBytesAsync(16);
  const key = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  if (opened) {
    // Before the keystore gets the key: a store left with another one could not be read after a restart.
    opened.clearAll();
    opened.encryptAes256(key);
  }
  await SecureStore.setItemAsync(HISTORY_KEY_ALIAS, key, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK });
  if ((await SecureStore.getItemAsync(HISTORY_KEY_ALIAS)) !== key) return null;
  storage = openWith(key);
  return storage;
}

/** Field by field: only what the screens show, and no route. */
const kept = (item: ActivityItem): ActivityItem => ({
  id: item.id,
  type: item.type,
  start_time: item.start_time,
  end_time: item.end_time,
  distance: item.distance,
  duration: item.duration,
  duration_without_pauses: item.duration_without_pauses,
  elevation_gain_m: item.elevation_gain_m,
  is_verified: item.is_verified,
  verification_score: item.verification_score,
  rejection_reason: item.rejection_reason,
});

/** Null also for a damaged entry, an old one, and one from the future (the clock was changed). */
function decode(raw: string | undefined): SavedHistory | null {
  try {
    const { v, savedAt, items } = JSON.parse(raw ?? '') as { v?: unknown } & Partial<SavedHistory>;
    if (v !== 1 || typeof savedAt !== 'number' || !Array.isArray(items)) return null;
    const age = Date.now() - savedAt;
    return age <= HISTORY_TTL_MS && age >= -FUTURE_LIMIT_MS ? { savedAt, items } : null;
  } catch {
    return null;
  }
}

/** The history of the signed-in account; null for nobody and before the store was opened. */
export function readHistory(): SavedHistory | null {
  const owner = getActiveGpsOwner();
  if (owner === null) return null;
  try {
    return decode(storage?.getString(entryKey(owner)));
  } catch {
    return null;
  }
}

/** Opens what is stored and deletes what expired, whoever's it is. */
export function openHistory(): Promise<void> {
  return inTurn(async () => {
    const target = await openExisting();
    for (const key of target?.getAllKeys() ?? []) {
      if (!decode(target!.getString(key))) target!.delete(key);
    }
  });
}

/**
 * `session`: who asked, taken before the request. An answer that comes after that session ended is
 * dropped, also when the same account signed in again: its history was removed with the session.
 */
export function saveHistory(items: ActivityItem[], session: RequestSession | null): Promise<void> {
  return inTurn(async () => {
    if (session === null || !isGpsDeliveryContextCurrent(session)) return;
    const target = await openForWriting();
    // No await from here on: a sign-out either came before this check or removes what is written.
    if (!target || !isGpsDeliveryContextCurrent(session)) return;
    target.set(entryKey(session.owner), JSON.stringify({ v: 1, savedAt: Date.now(), items: items.map(kept) }));
  });
}

/** Each step on its own: one that fails does not stop the other. */
async function removeAll(): Promise<void> {
  emptyNow();
  try {
    if (!opened && appMmkvExists(HISTORY_STORAGE_ID)) deleteAppMmkv(HISTORY_STORAGE_ID);
  } catch {
    // Without its key the file cannot be read; tried again at the next confirmed account.
  }
  await SecureStore.deleteItemAsync(HISTORY_KEY_ALIAS);
}

function emptyNow(): void {
  storage = null;
  try {
    opened?.clearAll();
  } catch {
    // The key goes in removeAll.
  }
}

/** The session ended. What is open is emptied before this returns, the key goes right after. */
export function clearHistory(): Promise<void> {
  emptyNow();
  return inTurn(removeAll);
}

/** The server confirmed who is signed in: the history of anybody else goes, with its key. */
export function reconcileHistory(userId: number): Promise<void> {
  return inTurn(async () => {
    if (!appMmkvExists(HISTORY_STORAGE_ID)) return;
    // Throws when the keystore cannot answer: nothing is removed on a guess.
    const target = await openExisting();
    if (!target || target.getAllKeys().some((key) => key !== entryKey(userId))) await removeAll();
  });
}

/** Test-only: as after a restart of the app. */
export function __closeHistoryStoreForTests(): void {
  storage = null;
  opened = null;
  queue = Promise.resolve();
}
