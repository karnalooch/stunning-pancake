/**
 * The distance and the average start at the first accurate position (#701). Right after START
 * the phone may give a rough one, and the way from it to the next is its error, not the ride.
 * Every point is still recorded and sent; only the numbers wait. They wait for 60 s, or for the
 * second position, however late: with none in between nothing is known of the way to it.
 *
 * The same rule is in `backend/activities/start_fix.py`: change both together.
 */

import type { GpsPoint, StoredStats } from './gpsSyncStorage';

/** A position this accurate, or better, may be the one the ride is counted from. */
export const START_FIX_ACCURACY_M = 20;
/** After this long without one the ride is counted from its first position after all. */
export const START_FIX_WAIT_S = 60;

/** The counting has not begun yet; absent once it has. */
export interface StartFix {
  /** The way counted so far, not in `distanceM` until it is known to be part of the ride. */
  heldM: number;
  /** The first position: its time, and the ride time it was taken at. */
  first?: { timestamp: number; rideS: number };
  /** Another position came after the first one, also not accurate. */
  more?: true;
}

/**
 * The numbers with the position `point` counted in them. `rideS` is the ride time at which it
 * was taken; undefined when the start of the ride is not known: the screen then shows the time
 * between the positions, so that one is used here too. `stats` are those of the usual counting,
 * with the way to this position.
 */
export function countFromStartFix<T extends StoredStats>(
  stats: T,
  point: Pick<GpsPoint, 'accuracy_m' | 'timestamp'>,
  rideS: number | undefined,
): T {
  const startFix = stats.startFix;
  if (!startFix) return stats;
  const takenS = rideS ?? stats.gpsActiveTimeS ?? 0;
  const first = startFix.first ?? { timestamp: point.timestamp, rideS: takenS };
  const late = point.timestamp - first.timestamp > START_FIX_WAIT_S;
  if (point.accuracy_m <= START_FIX_ACCURACY_M && (!late || !startFix.more)) {
    // Counted from here: what was before is neither way nor moving time. The time of a gap is
    // told apart and the average leaves it out by itself.
    const gapS = stats.unrecordedM ? (stats.unrecordedS ?? 0) : 0;
    const stoppedS = Math.max(0, takenS - gapS);
    return { ...stats, startFix: undefined, distanceM: 0, stoppedM: 0, stoppedS, climbMissedM: stats.climbMissedM && 0 };
  }
  const more = startFix.first ? (true as const) : undefined;
  const waiting = { ...stats, distanceM: 0, startFix: { heldM: startFix.heldM + stats.distanceM, first, more } };
  return late ? countFromFirst(waiting) : waiting;
}

/** No accurate position came: the ride is counted from the first one. Also at STOP. */
export function countFromFirst<T extends StoredStats>(stats: T): T {
  const startFix = stats.startFix;
  if (!startFix) return stats;
  return {
    ...stats,
    startFix: undefined,
    distanceM: stats.distanceM + startFix.heldM,
    stoppedS: (stats.stoppedS ?? 0) + (startFix.first?.rideS ?? 0),
  };
}

/** The distance of the ride if it ended now: nothing held may be lost. */
export function rideDistanceM(stats: StoredStats): number {
  return stats.distanceM + (stats.startFix?.heldM ?? 0);
}
