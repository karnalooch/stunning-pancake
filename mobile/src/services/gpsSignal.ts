/**
 * Does the phone receive GPS right now? That is not the same as having recorded
 * a point: standing still records nothing, and the last recorded position stays
 * on the screen long after the signal is lost.
 *
 * A signal is a position accurate enough to record that is NEWER than the one
 * seen before. It is remembered by the time it was seen, so a phone clock that
 * differs from the GPS time does not matter.
 */

import * as Location from 'expo-location';
import { AppState } from 'react-native';
import { DEFAULT_GPS_FILTER_PROFILE, haversineM } from './gpsQualityFilter';

/** Without a newer position for this long the signal counts as lost. */
const SIGNAL_MAX_AGE_MS = 30_000;
/**
 * A rider who moves is heard from every second, so after this silence they may have
 * stopped, and the speed on the screen may be old.
 */
const ASK_AFTER_MS = 1_500;
/** With the app off the screen nobody reads the speed. */
const ASK_AFTER_HIDDEN_MS = 10_000;

/**
 * A phone this far from where recording last heard of it has moved without
 * recording: more than the largest distance between two points and the error.
 */
const UNHEARD_MOVE_M = 150;

type Position = {
  coords: {
    accuracy: number | null;
    speed?: number | null;
    latitude: number;
    longitude: number;
  };
  timestamp: number;
};

let newestPosition = 0;
let seenAt: number | null = null;
let speedMs = 0;
/** Where recording last got a position. */
let heardAt: Position['coords'] | null = null;
/** Has recording got a position it can record, since it was ordered? */
let heard = false;
/** How much the phone clock is ahead of the GPS time (behind: negative). */
let clockAheadMs = 0;
let asking = false;
let oldRun: number[] = [];
/** Older than the newest by more than this, three times in order: the clock was set back. */
const SET_BACK_MIN_MS = 2_000;
const SET_BACK_RUN = 3;

/**
 * The positions are ordered anew, at START and after a pause: what was seen before says
 * nothing. Not for a repeated order of a running task: silence then goes on being silence.
 */
export function resetGpsSignal(): void {
  newestPosition = 0;
  seenAt = null;
  speedMs = 0;
  heardAt = null;
  heard = false;
  oldRun = [];
}

/**
 * Several positions in a row, in order, all older than the newest seen: the phone clock was
 * set back, and what follows is the present (#696). One old position alone is a stale one.
 */
function clockSetBack(position: Position): boolean {
  if (position.timestamp > newestPosition - SET_BACK_MIN_MS) return false;
  const before = oldRun.at(-1);
  oldRun = before != null && position.timestamp > before ? [...oldRun, position.timestamp] : [position.timestamp];
  if (oldRun.length < SET_BACK_RUN) return false;
  oldRun = [];
  newestPosition = 0;
  return true;
}

/** A position that reached the recording. */
export function noteRecordedPosition(position: Position): void {
  heardAt = position.coords;
  if (isAccurateEnough(position)) heard = true;
  notePosition(position);
}

function isAccurateEnough(position: Position): boolean {
  return (position.coords.accuracy ?? 0) <= DEFAULT_GPS_FILTER_PROFILE.maxAccuracyM;
}

function notePosition(position: Position): void {
  if (!isAccurateEnough(position)) return;
  if (position.timestamp <= newestPosition && !clockSetBack(position)) return;
  const first = newestPosition === 0;
  newestPosition = position.timestamp;
  clockAheadMs = Date.now() - position.timestamp;
  // The phone may open with a position it remembers from long ago.
  if (first && Date.now() - position.timestamp > SIGNAL_MAX_AGE_MS) return;
  seenAt = Date.now();
  speedMs = Math.max(0, position.coords.speed ?? 0);
}

/**
 * The present moment in GPS time, the time recorded points carry. Only with it can
 * the age of a point be told on a phone whose clock is wrong. Without any position
 * yet it is the phone clock.
 */
export function gpsNow(): number {
  return Date.now() - clockAheadMs;
}

/** The speed the phone reports now; 0 when there is no signal. */
export function currentSpeedMs(): number {
  return hasGpsSignal() ? speedMs : 0;
}

export function hasGpsSignal(): boolean {
  let age = seenAt == null ? Infinity : Date.now() - seenAt;
  // The phone clock was turned back: nobody knows how long ago that was.
  if (age < 0) age = Infinity;
  const askAfter = AppState.currentState === 'background' ? ASK_AFTER_HIDDEN_MS : ASK_AFTER_MS;
  if (age > askAfter) void askPhone();
  return age <= SIGNAL_MAX_AGE_MS;
}

/**
 * Positions are reported only after some metres of movement, so a rider at the
 * lights is silent. The phone still knows its position: reading it switches
 * nothing on and costs no battery.
 *
 * But a phone that keeps moving while recording hears nothing is no proof that
 * GPS works for the ride (#493). Nor is any position before recording got its first one:
 * another app may have ordered it, and the ride has no points (#912).
 */
async function askPhone(): Promise<void> {
  if (asking || !heard) return;
  asking = true;
  try {
    const known = await Location.getLastKnownPositionAsync();
    if (!known || !heardAt) return;
    const { latitude, longitude } = known.coords;
    if (haversineM(heardAt.latitude, heardAt.longitude, latitude, longitude) > UNHEARD_MOVE_M) return;
    notePosition(known);
  } catch {
    // Location is switched off or not allowed: no signal.
  } finally {
    asking = false;
  }
}
