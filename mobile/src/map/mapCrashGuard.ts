/**
 * The marker of a running map (#719, conditions M1–M3). Only the map of the ride screen arms it, and
 * that map is switched off (`rideViews.ts`).
 *
 * A native crash of MapLibre, or the memory it takes, ends the whole process, and no error
 * boundary sees it. So "the map is running" is stored before the map mounts and taken away a
 * while after it is gone. A marker found by a new process means that the app died with the map.
 *
 * Everything fails towards "no map". It lives in the memory of the app, never in the GPS store,
 * and it never changes the setting of the maps or a route.
 */
import { AppState } from 'react-native';
import { getAppStorage, type AppStorage } from '../bootstrap/storage';
import { monotonicNowMs } from '../services/monotonicClock';

export const MAP_GUARD_KEY = 'map_crash_guard_v1';
/** A crash may follow the end of the map or the move to the background (M2). */
export const RELEASE_AFTER_MS = 5_000;
/** From this many failures in one ride the map stays off until the ride ends (M3). */
const OFF_FOR_RIDE_AT = 2;

/**
 * `manual`: off until the rider turns it on again. `off-for-ride`: nothing turns it on in this
 * ride. `unavailable`: the marker cannot be read.
 */
export type MapState = 'ready' | 'manual' | 'off-for-ride' | 'unavailable';

/** `rideId` of the ride on the screen, as the ride controller gives it; `paused` as it is shown. */
export type MapRide = { rideId: string | null; paused: boolean };

type Storage = Pick<AppStorage, 'getString' | 'set'>;

interface Guard {
  /** The ride in which the map ran last; `failures` are counted for it alone. */
  rideId: string | null;
  failures: number;
  /** A failure was not yet answered by the rider. */
  held: boolean;
  /** The map may be mounted. */
  running: boolean;
  /** The last failure ended the process, so nobody saw it happen. */
  closed?: boolean;
}

const NEVER_USED: Guard = { rideId: null, failures: 0, held: false, running: false };
const DAMAGED: Guard = { ...NEVER_USED, held: true };

/** The running marker was written by this process, so it is no sign of a crash. */
let armedHere = false;
/** A failure could not be stored: without it the next crash would not be counted right. */
let lostFailure = false;
/** When the map was let go, while its marker still waits to be taken away. */
let releasedAt: number | null = null;
let release: ReturnType<typeof setTimeout> | null = null;
/**
 * The marker went while the app was behind. React Native changes no views there, so the native
 * map is still alive, and MapLibre wakes it at the return, before the view is removed.
 */
let oldViewLeft = false;
let watchesReturn = false;

function read(storage: Storage): Guard {
  const raw = storage.getString(MAP_GUARD_KEY);
  if (raw === undefined) return NEVER_USED;
  try {
    const { rideId, failures, held, running, closed } = JSON.parse(raw) as Partial<Guard>;
    const whole =
      (rideId === null || typeof rideId === 'string') &&
      Number.isInteger(failures) &&
      failures! >= 0 &&
      typeof held === 'boolean' &&
      typeof running === 'boolean';
    return whole ? { rideId, failures: failures!, held, running, ...(closed === true && { closed }) } : DAMAGED;
  } catch {
    return DAMAGED;
  }
}

/** True only when what was written is read back: the fallback storage drops writes silently. */
function write(storage: Storage, guard: Guard): boolean {
  const text = JSON.stringify(guard);
  try {
    storage.set(MAP_GUARD_KEY, text);
    return storage.getString(MAP_GUARD_KEY) === text;
  } catch {
    return false;
  }
}

const failuresIn = (guard: Guard, rideId: string | null) => (guard.rideId === rideId ? guard.failures : 0);

const failed = (guard: Guard, rideId: string | null): Guard => ({
  rideId,
  failures: failuresIn(guard, rideId) + 1,
  held: true,
  running: false,
});

/** The guard as it stands, with the crash of an earlier process counted. */
function settled(storage: Storage): Guard {
  const guard = read(storage);
  if (!guard.running || armedHere) return guard;
  const next = { ...failed(guard, guard.rideId), closed: true };
  // When this write fails the marker stays, and the same crash is counted again from it.
  write(storage, next);
  return next;
}

function stateOf(guard: Guard, rideId: string | null): MapState {
  if (rideId !== null && failuresIn(guard, rideId) >= OFF_FOR_RIDE_AT) return 'off-for-ride';
  return guard.held ? 'manual' : 'ready';
}

/** What the screen may say about the map in this ride, or before the next one (`null`). */
export function mapState(rideId: string | null, storage: Storage = getAppStorage()): MapState {
  if (lostFailure) return 'unavailable';
  try {
    return stateOf(settled(storage), rideId);
  } catch {
    return 'unavailable';
  }
}

/**
 * The failure the rider has not answered yet: in which ride, and whether the app closed with it.
 * Only read, apart from counting the crash of an earlier process as every read does.
 */
export function mapFailure(storage: Storage = getAppStorage()): { rideId: string | null; closed: boolean } | null {
  try {
    const { held, rideId, closed } = settled(storage);
    return held ? { rideId, closed: closed === true } : null;
  } catch {
    return null;
  }
}

/** Call before mounting the map (M1). Mount it only when this returns true. Never throws. */
export function armMap(rideId: string, storage: Storage = getAppStorage()): boolean {
  if (lostFailure) return false;
  try {
    const guard = settled(storage);
    if (stateOf(guard, rideId) !== 'ready') return false;
    watchReturn();
    stopWaiting();
    releasedAt = null;
    oldViewLeft = false; // it goes under the marker of the new one
    armedHere = true;
    const failures = failuresIn(guard, rideId);
    if (write(storage, { rideId, failures, held: false, running: true })) return true;
    releaseMap(storage); // the write may have reached the storage all the same
    return false;
  } catch {
    return false;
  }
}

function stopWaiting(): void {
  if (release) clearTimeout(release);
  release = null;
}

function waitToRelease(storage: Storage, ms: number): void {
  stopWaiting();
  release = setTimeout(() => {
    release = null;
    releaseIfDue(storage);
    // A timer may run a moment before the clock says so.
    const left = releasedAt === null ? 0 : releasedAt + RELEASE_AFTER_MS - monotonicNowMs();
    if (left > 0) waitToRelease(storage, Math.ceil(left));
  }, ms);
}

function watchReturn(): void {
  if (watchesReturn) return;
  AppState.addEventListener('change', (state) => {
    if (state === 'active') markOldView();
  });
  watchesReturn = true;
}

/**
 * The app is in front again and the native map let go behind wakes up for a moment: it is marked
 * at once, outside React and also when no map is to return, and for the usual time from now.
 * The failures and the hold stay as they are.
 */
function markOldView(): void {
  if (releasedAt === null && !oldViewLeft) return;
  try {
    const storage = getAppStorage();
    if (oldViewLeft) {
      const guard = read(storage);
      armedHere = true;
      write(storage, { ...guard, running: true });
    }
    releaseMap(storage);
  } catch {
    // Nothing can be marked: this return goes on without it.
  }
}

/** The map is gone or the app left the screen: the marker goes a while later (M2). */
export function releaseMap(storage: Storage = getAppStorage()): void {
  if (!armedHere) return;
  releasedAt = monotonicNowMs();
  waitToRelease(storage, RELEASE_AFTER_MS);
}

/**
 * Takes the marker of a map let go long enough ago away. Never throws.
 *
 * React Native stops the timers in the background, so the timer of `releaseMap` alone would
 * leave the marker behind a dark screen. The location task also calls this when a position
 * arrives, after it is recorded. Without either, a kill there is taken for a crash.
 */
export function releaseIfDue(storage: Storage = getAppStorage()): void {
  // The failure that could not be stored is known only from this marker.
  if (releasedAt === null || lostFailure) return;
  try {
    if (monotonicNowMs() - releasedAt < RELEASE_AFTER_MS) return;
    if (!write(storage, { ...read(storage), running: false })) return;
    oldViewLeft = AppState.currentState !== 'active';
    armedHere = false;
    releasedAt = null;
    stopWaiting();
  } catch {
    // The marker stays: the next start takes it for a crash, which only turns the map off.
  }
}

/**
 * The map threw and the app lives (M3). One failure until the rider turns the map on again,
 * however many errors it gives. The running marker stays until `releaseMap` takes it away, so
 * that a crash while the map is being taken down counts too.
 */
export function reportMapError(rideId: string, storage: Storage = getAppStorage()): void {
  try {
    const guard = settled(storage);
    if (guard.held) return;
    if (!write(storage, { ...failed(guard, rideId), running: guard.running })) lostFailure = true;
  } catch {
    lostFailure = true;
  }
}

/**
 * The rider's own "turn the map on again" (M3): on a pause, or with no ride (`null`), and never
 * in the ride that already had two failures. Pass `null` only once the ride is known to be none.
 */
export function allowMapAgain(ride: MapRide | null, storage: Storage = getAppStorage()): boolean {
  if (ride && (!ride.paused || ride.rideId === null)) return false;
  if (lostFailure) return false;
  try {
    const guard = settled(storage);
    if (ride && stateOf(guard, ride.rideId) === 'off-for-ride') return false;
    return write(storage, { ...guard, held: false });
  } catch {
    return false;
  }
}
