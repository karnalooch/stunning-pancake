/**
 * Standing without a pause (lights, a rest): its time and the way counted during it do not
 * count in the average speed (item 141). The ride time and the distance stay as they are.
 */

import type { StoredStats, TrackingState } from './gpsSyncStorage';

/** Slower than this on the way between two points, in m/s (2.5 km/h), is standing. */
const STOP_SPEED_MS = 0.7;
/** A shorter silence is the usual time between two positions. */
const STOP_MIN_S = 10;
/**
 * A silence still going on is left out later: a walker gets a position every 10 m, at the
 * slowest moving speed every 14 s, and must not be taken for standing in between.
 */
const OPEN_STOP_MIN_S = 15;

/** Was the rider standing between two neighbouring points of one recording? */
export function isStop(wayM: number, seconds: number): boolean {
  return seconds >= STOP_MIN_S && wayM / seconds < STOP_SPEED_MS;
}

/**
 * A stop still going on: no position has been counted for a while, as a standing phone is
 * silent. The next point says whether it was one; until then the time is left out. In a
 * pause it ends where the pause began, as the pause is not ride time.
 */
export function openStopS(stats: StoredStats, state: TrackingState | null, nowMs: number): number {
  if (stats.countedAtMs === undefined || !state) return 0;
  // The phone clock of the pause when it was kept; the ride clock only for a pause of an older version.
  const pausedAt = state.pausedWallMs ?? state.pausedAtMs;
  const endMs = state.isPaused && pausedAt != null ? pausedAt : nowMs;
  const seconds = (endMs - stats.countedAtMs) / 1000;
  return seconds >= OPEN_STOP_MIN_S ? seconds : 0;
}

/** The stats with the stop before a pause kept: after it nothing is counted from there. */
export function closeStop(stats: StoredStats, state: TrackingState, nowMs: number): StoredStats {
  const { countedAtMs: _countedAtMs, ...rest } = stats;
  return { ...rest, stoppedS: (stats.stoppedS ?? 0) + openStopS(stats, state, nowMs) };
}
