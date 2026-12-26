/**
 * Is the bicycle standing or moving, for the layout editor (UKLAD-JAZDY-01, "Postój"; #719, P1)?
 * A pure rule: it only looks at positions the phone knows, recording does not use it.
 *
 * Standing has to be proven; `moving` is everything else while a ride is recorded, also when
 * nothing is known. The way alone proves nothing: right after START the distance stays at 0 for
 * up to a minute (#701) and the first position after a gap waits for the next one (#876). So the
 * speed must be low too, and the readings fresh and accurate enough to tell 6 m.
 */
import { haversineM } from '../services/gpsQualityFilter';

/** `none`: nobody rides now, there is no ride or it is paused. */
export type RideMotion = 'none' | 'standing' | 'moving';

/** 5 km/h in m/s: from here on it is riding. */
const MOVING_MS = 5 / 3.6;
const MOVING_FOR_MS = 3_000;
export const STANDING_BELOW_M = 6;
export const STANDING_FOR_MS = 8_000;
/** Readings come every 2 s; after a longer silence than this nothing is known. */
export const FRESH_MS = 5_000;
/** A worse position cannot tell a stop from a ride; the ride is counted from such a one too (#701). */
const ACCURATE_M = 20;

/** A position as the phone gives it. */
export interface MotionPosition {
  coords: { latitude: number; longitude: number; accuracy: number | null; speed: number | null };
  timestamp: number;
}

interface Reading {
  atMs: number;
  lat: number;
  lon: number;
  distanceM: number;
}

export interface MotionTrack {
  standing: boolean;
  /** The newest position and when it came. It may be an old one the phone remembers. */
  newest: { timestamp: number; atMs: number } | null;
  /** Fresh ones only, the oldest first: just enough of them to cover the last 8 s. */
  readings: Reading[];
  /** Since when every reading is of a riding speed. */
  fastSinceMs: number | null;
}

export const UNKNOWN_MOTION: MotionTrack = { standing: false, newest: null, readings: [], fastSinceMs: null };

/** After a silence nothing of what was known holds. */
export function expireMotion(track: MotionTrack, nowMs: number): MotionTrack {
  return track.newest && nowMs - track.newest.atMs > FRESH_MS ? UNKNOWN_MOTION : track;
}

/**
 * The first look after a time when nobody looked: the screen was off, or another app or screen was
 * in front. No readings from then are no proof of riding, so a bicycle that stood still stands
 * until the first new position says otherwise, but no longer than any silence may last.
 */
export function resumeMotion(track: MotionTrack, nowMs: number): MotionTrack {
  const now = expireMotion(track, nowMs);
  if (now === track || !track.standing || !track.newest) return now;
  return { ...UNKNOWN_MOTION, standing: true, newest: { ...track.newest, atMs: nowMs } };
}

/**
 * One look at the phone. `distanceM` is the distance of the ride on the screen, `nowMs` a clock
 * nobody can set (LESSONS, 1).
 */
export function trackMotion(
  before: MotionTrack,
  position: MotionPosition | null,
  distanceM: number,
  nowMs: number,
): MotionTrack {
  const track = expireMotion(before, nowMs);
  if (!position) return track;
  const { latitude: lat, longitude: lon, accuracy, speed } = position.coords;
  // A negative speed means "not known" (iOS). Android then says 0: the way below tells that.
  if (accuracy == null || accuracy > ACCURATE_M || speed == null || !(speed >= 0)) return track;
  if (position.timestamp === track.newest?.timestamp) return track;

  const newest = { timestamp: position.timestamp, atMs: nowMs };
  // Fresh is only what follows another one closely, also by its own time: a single position may be
  // one from long ago, the first after a gap, or one after the phone clock was changed.
  const step = track.newest ? position.timestamp - track.newest.timestamp : Infinity;
  const fast = speed >= MOVING_MS;
  // Only `resumeMotion` gives standing without readings: a riding speed ends it at once, and a
  // position from after the break is only the first of the new ones.
  const resumed = track.standing && track.readings.length === 0;
  if (step < 0 || (resumed && fast) || (step > FRESH_MS && !resumed)) return { ...UNKNOWN_MOTION, newest };
  if (step > FRESH_MS) return { ...track, newest };

  const reading = { atMs: nowMs, lat, lon, distanceM };
  const readings = [...track.readings, reading];
  while (readings.length > 1 && nowMs - readings[1]!.atMs >= STANDING_FOR_MS) readings.shift();

  const fastSinceMs = fast ? (track.fastSinceMs ?? nowMs) : null;
  const next = { newest, readings, fastSinceMs };
  if (fastSinceMs !== null && nowMs - fastSinceMs >= MOVING_FOR_MS) return { ...next, standing: false };

  const coveredMs = nowMs - readings[0]!.atMs;
  // Standing with less than 8 s of readings is one from before a break.
  if (coveredMs < STANDING_FOR_MS) return { ...next, standing: track.standing };
  const wayM = Math.max(
    distanceM - readings[0]!.distanceM,
    ...readings.map((r) => haversineM(r.lat, r.lon, lat, lon)),
  );
  // Once standing, a bicycle pushed slowly or a wandering GPS does not end it; riding speed does.
  const standing = track.standing
    ? wayM / (coveredMs / 1000) < MOVING_MS
    : !fast && wayM < STANDING_BELOW_M;
  return { ...next, standing };
}
