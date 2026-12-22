/**
 * Elevation gain of a ride, counted as the positions come (#500). GPS altitude wanders by a few
 * metres all the time, and the sum of its rises is several times the real climb. So:
 * - altitude counts only once the phone has moved on, so standing or walking about a flat adds
 *   nothing,
 * - it is smoothed along the way, and one wild value changes nothing,
 * - a jump no road can have moves the reference and is not a climb,
 * - a climb counts whole, but only after it has reached `MIN_CLIMB_M`; then comes a descent of
 *   the same size before the next one.
 */
import { haversineM } from './gpsQualityFilter';

/** To be tuned against rides of a known climb. */
export const ELEVATION = {
  /** A smaller climb is taken for noise. */
  MIN_CLIMB_M: 5,
  /** The altitude is looked at again after this way, or twice the error of the position. */
  STEP_M: 30,
  /** The longer, the smoother, and the more is lost on short hills. */
  SMOOTH_OVER_M: 60,
  /** Altitudes whose median is taken. */
  MEDIAN_OF: 5,
  /** More than this and a fifth of the way at once is a jump, not a road. */
  JUMP_M: 3,
  JUMP_SLOPE: 0.2,
  /** With a worse altitude than this the smoothing gets longer, up to four times. */
  GOOD_ACCURACY_M: 10,
  MAX_SMOOTHING: 4,
  /** With an altitude on less of the distance than this the climb would be too low: not known. */
  KNOWN_PART: 0.9,
} as const;

/** Kept with the numbers of the ride. Lost (an older version, damage) it simply begins anew. */
export interface ElevationState {
  lat: number;
  lon: number;
  recent: number[];
  /** Median at the last step, smoothed altitude, and the top or bottom it is compared with. */
  median?: number;
  smooth?: number;
  turn?: number;
  climbing?: boolean;
  /** Set by a pause on the spot: the next altitude may stand on another level. */
  resumed?: boolean;
}

export interface AltitudeSample {
  lat: number;
  lon: number;
  accuracyM: number;
  altitude: number | null | undefined;
  altitudeAccuracy?: number | null;
}

type Counted = { gainM: number; state: ElevationState | undefined };

const isNumber = (value: unknown): value is number => Number.isFinite(value);

/** Android gives exactly 0 when it does not know the altitude. */
export const knownAltitude = (altitude: number | null | undefined): number | null =>
  isNumber(altitude) && altitude !== 0 ? altitude : null;

function readState(value: unknown): ElevationState | undefined {
  const state = value as ElevationState | null | undefined;
  if (!state || ![state.lat, state.lon].every(isNumber)) return undefined;
  if (!Array.isArray(state.recent) || !state.recent.length || !state.recent.every(isNumber)) return undefined;
  const levels = [state.median, state.smooth, state.turn];
  return levels.every(isNumber) || levels.every((level) => level === undefined) ? state : undefined;
}

function medianOf(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

/** The next accepted position. `previous` is what was stored, or undefined to begin anew. */
export function countElevation(gainM: number, previous: unknown, at: AltitudeSample): Counted {
  const state = readState(previous);
  const altitude = knownAltitude(at.altitude);
  if (altitude === null) return { gainM, state };
  const { lat, lon } = at;
  if (!state) return { gainM, state: { lat, lon, recent: [altitude] } };

  // A change of level over a pause is not a climb; what was begun before it stays.
  const { resumed, ...kept } = state;
  const off = resumed ? altitude - state.recent[state.recent.length - 1]! : 0;
  const shift = Math.abs(off) > ELEVATION.JUMP_M ? off : 0;
  const moved = (level: number | undefined) => (level === undefined ? undefined : level + shift);
  const base = { ...kept, median: moved(state.median), smooth: moved(state.smooth), turn: moved(state.turn) };

  const recent = [...state.recent.map((value) => value + shift), altitude].slice(-ELEVATION.MEDIAN_OF);
  const way = haversineM(state.lat, state.lon, lat, lon);
  // One wild value among two cannot be told.
  if (recent.length < 3 || way < Math.max(ELEVATION.STEP_M, 2 * at.accuracyM)) {
    return { gainM, state: { ...base, recent } };
  }
  const median = medianOf(recent);
  const next = { lat, lon, recent, median };
  if (base.median === undefined) return { gainM, state: { ...next, smooth: median, turn: median, climbing: false } };

  let { smooth, turn, climbing } = base as Required<ElevationState>;
  const change = median - base.median;
  if (Math.abs(change) > ELEVATION.JUMP_M + ELEVATION.JUMP_SLOPE * way) {
    smooth += change;
    turn += change;
  }
  const worse = (isNumber(at.altitudeAccuracy) ? at.altitudeAccuracy : 0) / ELEVATION.GOOD_ACCURACY_M;
  const over = ELEVATION.SMOOTH_OVER_M * Math.min(ELEVATION.MAX_SMOOTHING, Math.max(1, worse));
  smooth += (1 - Math.exp(-way / over)) * (median - smooth);

  if (climbing ? smooth > turn : smooth - turn >= ELEVATION.MIN_CLIMB_M) {
    gainM += smooth - turn;
    turn = smooth;
    climbing = true;
  } else if (climbing ? turn - smooth >= ELEVATION.MIN_CLIMB_M : smooth < turn) {
    turn = smooth;
    climbing = false;
  }
  return { gainM, state: { ...next, smooth, turn, climbing } };
}
