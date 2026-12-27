/**
 * A fatal error of JS during a ride (#973). React Native then destroys JS and leaves a white screen,
 * and the recording may stay dead under it until the rider opens the app again. While a ride is being
 * recorded the app reloads its JS instead: the stored ride goes on, with the same number.
 *
 * Everything else belongs to the handler that was there before, which also reports the error and lets
 * expo-updates take a broken fix back: no ride, a pause, the first seconds of a start, a used up
 * limit. The reload is not trusted: its promise is kept before anything happens, so what proves it is
 * the next point of the same ride, stored by the new JS.
 */
import { Platform } from 'react-native';
import { reloadAppAsync } from 'expo';
import { readyForMs } from '../bootstrap/startMarks';
import { areUpdatesOn } from '../updates/appUpdate';
import { errorName } from './appError';
import { firebaseCapture } from './FirebaseService';
import { getGpsStorage } from './gpsEncryptedStorage';
import { recordingRide } from './GpsSyncManager';
import { GPS_STORAGE_KEYS, peekNextPointSeq, type GpsStorageAdapter } from './gpsSyncStorage';
import { monotonicNowMs, readMonotonic } from './monotonicClock';
import { watchRecordedPositions, type RecordingRide } from './recordedPositions';

export const MAX_RELOADS_OF_RIDE = 3;
export const RELOAD_GAP_MS = 10 * 60_000;
/** For this long after the first screen expo-updates takes a broken fix back by itself. */
export const START_MS = 10_000;
/** A reload that has not ended this JS by then will not. */
export const RELOAD_WAIT_MS = 5_000;

type Handler = (error: unknown, isFatal?: boolean) => void;
type ErrorUtilsLike = { getGlobalHandler(): Handler; setGlobalHandler(handler: Handler): void };

/** The last reload, stored before it happens. */
interface Note {
  ride: number;
  owner: number;
  /** Reloads in this ride. */
  tries: number;
  /** By the clock of the phone's boot: nobody can set it. */
  atMs: number;
  /** The number the next point was to get. */
  seq: number;
  /** A later run of JS stored a point of this ride. */
  goesOn: boolean;
}

let previous: Handler | null = null;
/** This JS is on its way out; `giveUp` hands the error over if it stays after all. */
let leaving: { sinceMs: number; giveUp: () => void } | null = null;
/** What the last reload did for its ride has been told, or there is nothing to tell. */
let told = false;

/** Is a start still going on, whose errors are for expo-updates? */
function isStarting(): boolean {
  const readyMs = readyForMs();
  return readyMs === null || (areUpdatesOn() && readyMs <= START_MS);
}

function readNote(storage: GpsStorageAdapter): Note | null {
  try {
    const note = JSON.parse(storage.getString(GPS_STORAGE_KEYS.CRASH_RELOAD) ?? 'null') as Note | null;
    const good = note && [note.ride, note.owner, note.tries, note.atMs, note.seq].every(Number.isFinite);
    return good ? note : null;
  } catch {
    return null;
  }
}

/** Counts this reload for the ride and stores that. False: no reload, whatever the reason. */
function mayReload(): boolean {
  if (isStarting()) return false;
  const storage = getGpsStorage();
  const ride = recordingRide();
  const now = readMonotonic();
  // A clock that begins with every run of JS cannot tell when the last reload was.
  if (!storage || !ride || !now.sinceBoot) return false;
  const last = readNote(storage);
  // A smaller reading than the stored one: the phone was started anew meanwhile.
  if (last && now.ms >= last.atMs && now.ms - last.atMs < RELOAD_GAP_MS) return false;
  const tries = last && last.ride === ride.id && last.owner === ride.owner ? last.tries : 0;
  if (tries >= MAX_RELOADS_OF_RIDE) return false;
  const note = JSON.stringify({
    ride: ride.id,
    owner: ride.owner,
    tries: tries + 1,
    atMs: now.ms,
    seq: peekNextPointSeq(storage, ride.id),
    goesOn: false,
  } satisfies Note);
  storage.set(GPS_STORAGE_KEYS.CRASH_RELOAD, note);
  // Not stored means not counted, and that would be a loop.
  return storage.getString(GPS_STORAGE_KEYS.CRASH_RELOAD) === note;
}

function reload(error: unknown, isFatal: boolean | undefined): void {
  const giveUp = () => {
    if (!leaving) return;
    leaving = null;
    previous?.(error, isFatal);
  };
  leaving = { sinceMs: monotonicNowMs(), giveUp };
  let allowed = false;
  try {
    allowed = mayReload();
  } catch (fault) {
    console.warn('[CRASH] no reload', errorName(fault));
  }
  if (!allowed) return giveUp();
  report(error);
  // Timers may stand behind a dark screen: a position looks at it too, see `onPositions`.
  setTimeout(giveUp, RELOAD_WAIT_MS);
  // Rejected without a screen. Kept, it means nothing.
  reloadAppAsync('js-fatal').catch(giveUp);
}

function report(error: unknown): void {
  try {
    firebaseCapture(error, 'JS_FATAL_RELOAD');
    console.warn('[CRASH] reload', errorName(error));
  } catch {
    // The ride matters more.
  }
}

const onError: Handler = (error, isFatal) => {
  if (!isFatal) return previous?.(error, isFatal);
  // One is enough, and the old JS may go on failing until it is gone.
  if (leaving) return report(error);
  reload(error, isFatal);
};

function onPositions(rideNow: () => RecordingRide | null): void {
  if (leaving) {
    if (monotonicNowMs() - leaving.sinceMs >= RELOAD_WAIT_MS) leaving.giveUp();
    // What this JS still stores proves nothing about the next one.
    return;
  }
  if (told) return;
  const storage = getGpsStorage();
  const ride = rideNow();
  if (!storage || !ride) return;
  const note = readNote(storage);
  if (!note || note.goesOn || note.ride !== ride.id || note.owner !== ride.owner) {
    told = true;
    return;
  }
  if (peekNextPointSeq(storage, ride.id) <= note.seq) return;
  told = true;
  storage.set(GPS_STORAGE_KEYS.CRASH_RELOAD, JSON.stringify({ ...note, goesOn: true } satisfies Note));
  console.info(`[CRASH] the ride goes on after ${Math.round((monotonicNowMs() - note.atMs) / 1000)} s, reload ${note.tries}`);
}

/** Once, from index.ts. In development the red box of React Native is more useful. */
export function installCrashReload(): void {
  const errors = (globalThis as { ErrorUtils?: ErrorUtilsLike }).ErrorUtils;
  if (previous || !errors || Platform.OS !== 'android') return;
  previous = errors.getGlobalHandler();
  errors.setGlobalHandler(onError);
  watchRecordedPositions(onPositions);
}
