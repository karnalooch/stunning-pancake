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
import { DEFAULT_GPS_FILTER_PROFILE } from './gpsQualityFilter';

/** Without a newer position for this long the signal counts as lost. */
const SIGNAL_MAX_AGE_MS = 30_000;
/** A rider who moves is heard from more often than this. */
const ASK_AFTER_MS = 10_000;

type Position = { coords: { accuracy: number | null }; timestamp: number };

let newestPosition = 0;
let seenAt: number | null = null;
/** How much the phone clock is ahead of the GPS time (behind: negative). */
let clockAheadMs = 0;
let asking = false;

/** Recording (re)starts: what was seen before it says nothing. */
export function resetGpsSignal(): void {
  newestPosition = 0;
  seenAt = null;
}

export function notePosition(position: Position): void {
  if ((position.coords.accuracy ?? 0) > DEFAULT_GPS_FILTER_PROFILE.maxAccuracyM) return;
  if (position.timestamp <= newestPosition) return;
  const first = newestPosition === 0;
  newestPosition = position.timestamp;
  clockAheadMs = Date.now() - position.timestamp;
  // The phone may open with a position it remembers from long ago.
  if (first && Date.now() - position.timestamp > SIGNAL_MAX_AGE_MS) return;
  seenAt = Date.now();
}

/**
 * The present moment in GPS time, the time recorded points carry. Only with it can
 * the age of a point be told on a phone whose clock is wrong. Without any position
 * yet it is the phone clock.
 */
export function gpsNow(): number {
  return Date.now() - clockAheadMs;
}

export function hasGpsSignal(): boolean {
  let age = seenAt == null ? Infinity : Date.now() - seenAt;
  // The phone clock was turned back: nobody knows how long ago that was.
  if (age < 0) age = Infinity;
  if (age > ASK_AFTER_MS) void askPhone();
  return age <= SIGNAL_MAX_AGE_MS;
}

/**
 * Positions are reported only after some metres of movement, so a rider at the
 * lights is silent. The phone still knows its position: reading it switches
 * nothing on and costs no battery.
 */
async function askPhone(): Promise<void> {
  if (asking) return;
  asking = true;
  try {
    const known = await Location.getLastKnownPositionAsync();
    if (known) notePosition(known);
  } catch {
    // Location is switched off or not allowed: no signal.
  } finally {
    asking = false;
  }
}
