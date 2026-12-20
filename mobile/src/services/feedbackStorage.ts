/**
 * Encrypted store of reports that wait to be sent (#557). Its own file and its own key in
 * the keystore, so nothing that happens to it can touch the GPS store.
 */
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { createAppMmkv, type AppMmkvStorage } from './mmkvStorage';

const KEY_ALIAS = '4velo.feedback.mmkv.encryption-key-v1';
const STORAGE_ID = 'feedback-encrypted-v1';

let storage: AppMmkvStorage | null = null;
let opening: Promise<AppMmkvStorage | null> | null = null;

async function open(): Promise<AppMmkvStorage | null> {
  try {
    if (!(await SecureStore.isAvailableAsync())) return null;
    // Throws when the keystore cannot answer now: then the key is not replaced.
    const stored = await SecureStore.getItemAsync(KEY_ALIAS);
    if (stored) return createAppMmkv({ id: STORAGE_ID, encryptionKey: stored });

    const bytes = await Crypto.getRandomBytesAsync(32);
    const encryptionKey = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
    await SecureStore.setItemAsync(KEY_ALIAS, encryptionKey, {
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
    });
    if ((await SecureStore.getItemAsync(KEY_ALIAS)) !== encryptionKey) return null;
    const fresh = createAppMmkv({ id: STORAGE_ID, encryptionKey });
    // Without the old key nothing written before can be read.
    fresh.clearAll();
    return fresh;
  } catch {
    return null;
  }
}

/** Null when the phone cannot keep anything encrypted; a report is then not saved. */
export async function openFeedbackStorage(): Promise<AppMmkvStorage | null> {
  if (storage) return storage;
  opening ??= open().finally(() => {
    opening = null;
  });
  storage = await opening;
  return storage;
}

/** Test-only: as after a restart of the app. */
export function __closeFeedbackStorageForTests(): void {
  storage = null;
  opening = null;
}
