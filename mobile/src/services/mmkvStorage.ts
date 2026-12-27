/**
 * Stable MMKV boundary for 4VELO.
 *
 * react-native-mmkv v4 moved instance creation to createMMKV() and renamed
 * delete() to remove(). Keep those native API details behind this adapter so
 * domain/storage code can retain a small, testable contract.
 */

import { createMMKV, deleteMMKV, existsMMKV } from 'react-native-mmkv';

export type AppMmkvValue = string | number | boolean | ArrayBuffer;

export interface AppMmkvConfig {
  id: string;
  encryptionKey?: string;
  /** MMKV takes AES-128 when nothing is said. A store has to be opened the way it was made. */
  encryptionType?: 'AES-256';
}

export interface AppMmkvStorage {
  getString(key: string): string | undefined;
  set(key: string, value: AppMmkvValue): void;
  /** MMKV does not throw when it cannot remove: it answers `false`, also for a key that is not there. */
  delete(key: string): boolean | void;
  clearAll(): void;
  getAllKeys(): string[];
  contains(key: string): boolean;
  /** Changes the key of an open AES-256 store. Opening it again with another key does not: MMKV ignores that key. */
  encryptAes256(encryptionKey: string): void;
}

export function createAppMmkv(): AppMmkvStorage;
export function createAppMmkv(config: AppMmkvConfig): AppMmkvStorage;
export function createAppMmkv(config?: AppMmkvConfig): AppMmkvStorage {
  const native = config ? createMMKV(config) : createMMKV();

  return {
    getString: (key) => native.getString(key),
    set: (key, value) => {
      native.set(key, value);
    },
    delete: (key) => native.remove(key),
    clearAll: () => {
      native.clearAll();
    },
    getAllKeys: () => native.getAllKeys(),
    contains: (key) => native.contains(key),
    encryptAes256: (encryptionKey) => {
      native.encrypt(encryptionKey, 'AES-256');
    },
  };
}

/** Whether the store has a file on the phone. Creates nothing. */
export function appMmkvExists(id: string): boolean {
  return existsMMKV(id);
}

/**
 * Removes the files of a store without its key. Answers `false` when nothing was removed.
 * Only for a store not opened since the app started: MMKV frees an open one, but its JS object
 * stays, and the library calls it at every return to the app, which ends the process (#952).
 */
export function deleteAppMmkv(id: string): boolean {
  return deleteMMKV(id);
}
