/**
 * The one route the phone keeps for following (#933): where somebody rides, often from their
 * door. Its own encrypted file and its own key, apart from rides and reports; only the
 * simplified line, a name to show and the account that loaded it. Nothing here is logged:
 * an error could quote what is stored.
 */
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { appMmkvExists, createAppMmkv, deleteAppMmkv, type AppMmkvStorage } from './mmkvStorage';
import { getActiveGpsOwner, getGpsSessionEpoch } from './gpsOwner';
import { isRoutePoint, MAX_NAME_LENGTH, MAX_ROUTE_POINTS, type GuideRoute } from '../ride/gpxRoute';
import { forgetGuide } from '../ride/guideProgress';
import { ROUTE_GUIDE_ENABLED } from '../ride/routeGuideSwitch';

export const GUIDE_ROUTE_KEY_ALIAS = '4velo.guide-route.mmkv.encryption-key-v1';
export const GUIDE_ROUTE_STORAGE_ID = 'guide-route-encrypted-v1';
const VALUE_KEY = 'route';

/** Who was signed in when the rider started picking the file. */
export type RouteSession = { owner: number; epoch: number };
export type RouteSaved = 'saved' | 'sessionChanged' | 'storageUnavailable';

/** One queue for writing and removing, so a write in progress cannot bring a removed route back. */
let queue: Promise<unknown> = Promise.resolve();
function inTurn<T>(operation: () => Promise<T>): Promise<T> {
  const result = queue.then(operation);
  queue = result.catch(() => undefined);
  return result;
}

let storage: AppMmkvStorage | null = null;
/**
 * The store once it was opened, also after a removal: until the app starts again it is emptied
 * and gets a new key, but its file is not deleted (#952, see deleteAppMmkv).
 */
let opened: AppMmkvStorage | null = null;

const openWith = (encryptionKey: string) =>
  (opened ??= createAppMmkv({ id: GUIDE_ROUTE_STORAGE_ID, encryptionKey, encryptionType: 'AES-256' }));

/** The store as it is; null when there is nothing to read it with. Creates no key and no file. */
async function openExisting(): Promise<AppMmkvStorage | null> {
  if (!appMmkvExists(GUIDE_ROUTE_STORAGE_ID)) return null;
  if (storage) return storage;
  const key = await SecureStore.getItemAsync(GUIDE_ROUTE_KEY_ALIAS);
  if (!key) return null;
  storage = openWith(key);
  return storage;
}

async function openForWriting(): Promise<AppMmkvStorage | null> {
  if (!(await SecureStore.isAvailableAsync())) return null;
  // Throws when the keystore cannot answer now: then the key is not replaced.
  const stored = await SecureStore.getItemAsync(GUIDE_ROUTE_KEY_ALIAS);
  if (stored) return (storage ??= openWith(stored));
  // Without its key an old file cannot be read.
  storage = null;
  if (!opened && appMmkvExists(GUIDE_ROUTE_STORAGE_ID)) deleteAppMmkv(GUIDE_ROUTE_STORAGE_ID);
  // 16 random bytes: 32 characters, the whole length of an AES-256 key of MMKV.
  const bytes = await Crypto.getRandomBytesAsync(16);
  const key = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  if (opened) {
    // Before the keystore gets the key: a store left with another one could not be read after a restart.
    opened.clearAll();
    opened.encryptAes256(key);
  }
  await SecureStore.setItemAsync(GUIDE_ROUTE_KEY_ALIAS, key, {
    keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
  });
  if ((await SecureStore.getItemAsync(GUIDE_ROUTE_KEY_ALIAS)) !== key) return null;
  storage = openWith(key);
  storage.clearAll();
  return storage;
}

const round = (value: number) => Math.round(value * 1e6) / 1e6;

function encode(owner: number, { name, segments }: GuideRoute): string {
  return JSON.stringify({
    v: 1,
    owner,
    name,
    // Field by field: whatever else a point may carry stays out of the store.
    segments: segments.map((points) => points.flatMap(({ lat, lon }) => [round(lat), round(lon)])),
  });
}

function decode(raw: string | undefined): { owner: number; route: GuideRoute } | null {
  if (raw === undefined) return null;
  try {
    const { v, owner, name, segments } = JSON.parse(raw) as Record<string, unknown>;
    if (v !== 1 || typeof owner !== 'number' || !Array.isArray(segments) || segments.length === 0) return null;
    if (name !== null && (typeof name !== 'string' || name.length > 2 * MAX_NAME_LENGTH)) return null;
    let count = 0;
    const read = segments.map((flat: unknown) => {
      if (!Array.isArray(flat) || flat.length < 4 || flat.length % 2 !== 0) throw new Error();
      count += flat.length / 2;
      if (count > MAX_ROUTE_POINTS) throw new Error();
      return Array.from({ length: flat.length / 2 }, (_, i) => {
        const lat: unknown = flat[2 * i];
        const lon: unknown = flat[2 * i + 1];
        if (!isRoutePoint(lat, lon)) throw new Error();
        return { lat: lat as number, lon: lon as number };
      });
    });
    return { owner, route: { name, segments: read } };
  } catch {
    return null;
  }
}

/** Replaces the kept route, only for the session in which the file was picked. */
export function saveGuideRoute(route: GuideRoute, session: RouteSession): Promise<RouteSaved> {
  const current = () => getGpsSessionEpoch() === session.epoch && getActiveGpsOwner() === session.owner;
  return inTurn(async () => {
    if (!ROUTE_GUIDE_ENABLED) return 'storageUnavailable';
    if (!current()) return 'sessionChanged';
    try {
      const target = await openForWriting();
      if (!target) return 'storageUnavailable';
      const value = encode(session.owner, route);
      // No await from here on: a sign-out either came before this check or removes what is written.
      if (!current()) return 'sessionChanged';
      target.set(VALUE_KEY, value);
      return target.getString(VALUE_KEY) === value ? 'saved' : 'storageUnavailable';
    } catch {
      return 'storageUnavailable';
    }
  });
}

/** The route of the signed-in account; null for nobody, another account or an unreadable entry. */
export function loadGuideRoute(): Promise<GuideRoute | null> {
  return inTurn(async () => {
    if (!ROUTE_GUIDE_ENABLED || getActiveGpsOwner() === null) return null;
    try {
      const found = decode((await openExisting())?.getString(VALUE_KEY));
      // Asked again: the account may have changed while the keystore was being read.
      return found && found.owner === getActiveGpsOwner() ? found.route : null;
    } catch {
      return null;
    }
  });
}

/**
 * The route of the account whose ride is being recorded, for the location task (A1): there nobody
 * may be signed in, after the session ended or in an app Android started without a screen. Null
 * for a route of anybody else, and while another account is signed in.
 */
export function loadGuideRouteOfRide(owner: number): Promise<GuideRoute | null> {
  const anotherSignedIn = () => {
    const signedIn = getActiveGpsOwner();
    return signedIn !== null && signedIn !== owner;
  };
  return inTurn(async () => {
    if (!ROUTE_GUIDE_ENABLED || anotherSignedIn()) return null;
    try {
      const found = decode((await openExisting())?.getString(VALUE_KEY));
      return found && found.owner === owner && !anotherSignedIn() ? found.route : null;
    } catch {
      return null;
    }
  });
}

/** Whether a route is stored, of whoever: said where nobody is signed in. A removed one can leave an empty file. */
export function guideRouteKept(): Promise<boolean> {
  return inTurn(async () => ROUTE_GUIDE_ENABLED && ((await openExisting())?.contains(VALUE_KEY) ?? false)).catch(
    () => false,
  );
}

/**
 * Each step on its own: one that fails does not stop the other. The file of a store opened since
 * the app started stays, empty and without its key; the next start deletes it at a confirmed account.
 */
async function removeAll(): Promise<void> {
  forgetGuide();
  try {
    opened?.clearAll();
  } catch {
    // The file and the key go below.
  }
  storage = null;
  try {
    if (!opened && appMmkvExists(GUIDE_ROUTE_STORAGE_ID)) deleteAppMmkv(GUIDE_ROUTE_STORAGE_ID);
  } catch {
    // Without its key the file cannot be read; tried again at the next confirmed account.
  }
  try {
    await SecureStore.deleteItemAsync(GUIDE_ROUTE_KEY_ALIAS);
  } catch {
    // Tried again at the next confirmed account.
  }
}

/** Sign-out and "Remove". Never rejects, and works with the feature switched off. */
export function clearGuideRoute(): Promise<void> {
  return inTurn(removeAll).catch(() => undefined);
}

/**
 * The server confirmed who is signed in: a route of anybody else goes, and so does what a
 * failed removal left. Never rejects. Without a stored file no key is read and none is made.
 */
export function reconcileGuideRoute(userId: number): Promise<void> {
  return inTurn(async () => {
    if (!appMmkvExists(GUIDE_ROUTE_STORAGE_ID)) {
      // A key without a file holds nothing.
      await SecureStore.deleteItemAsync(GUIDE_ROUTE_KEY_ALIAS);
      return;
    }
    // Throws when the keystore cannot answer: nothing is removed on a guess.
    const target = await openExisting();
    if (target && decode(target.getString(VALUE_KEY))?.owner === userId) return;
    await removeAll();
  }).catch(() => undefined);
}

/** Test-only: as after a restart of the app. */
export function __closeGuideRouteStoreForTests(): void {
  storage = null;
  opened = null;
  queue = Promise.resolve();
}
