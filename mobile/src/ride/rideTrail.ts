/**
 * The line of the ride on the map of the ride screen (#719, P6b). Kept in memory only, made of the
 * positions the screen already has; recording knows nothing of it.
 *
 * The line is in segments, so no straight line is drawn over a way nobody saw.
 */
export type TrailPoint = [longitude: number, latitude: number];

/** Longer without a reading ends a segment; the screen gets one every 2 s. */
export const TRAIL_GAP_MS = 6_000;
/** Farther than this from the last point of the line ends a segment. */
export const TRAIL_JUMP_M = 150;
export const MAX_TRAIL_POINTS = 2_000;

export interface RideTrail {
  /** Where the map stands. The same array for as long as the value is the same. */
  position: TrailPoint | null;
  segments: readonly (readonly TrailPoint[])[];
  /** The array of the last reading: another one is another reading, also with the same value. */
  input: TrailPoint | null;
  readAtMs: number | null;
  /** The next new value starts a segment. */
  broken: boolean;
  /** The value seen before there was a GPS signal: a point recorded earlier. */
  stored: TrailPoint | null;
  /** The screen had no readings for a while during the ride, and nothing new since. */
  missed: boolean;
  /** The line has a gap over such a while. */
  gapped: boolean;
}

export const EMPTY_TRAIL: RideTrail = { position: null, segments: [], input: null, readAtMs: null, broken: false, stored: null, missed: false, gapped: false };

export interface TrailReading {
  coord: TrailPoint | null;
  paused: boolean;
  gpsSignal: boolean;
}

const METRES_PER_DEGREE = 111_320;

export function distanceM([lngA, latA]: TrailPoint, [lngB, latB]: TrailPoint): number {
  const x = (((lngB - lngA + 540) % 360) - 180) * Math.cos((((latA + latB) / 2) * Math.PI) / 180);
  return Math.hypot(x, latB - latA) * METRES_PER_DEGREE;
}

const count = (segments: RideTrail['segments']) => segments.reduce((n, segment) => n + segment.length, 0);

/**
 * Every other point goes, the first and the last of each segment stay. When the segments are too
 * short to give enough back, the oldest go whole.
 */
function thin(segments: RideTrail['segments']): RideTrail['segments'] {
  const thinned = segments.map((segment) => segment.filter((_, i) => i % 2 === 0 || i === segment.length - 1));
  let total = count(thinned);
  while (total > MAX_TRAIL_POINTS) total -= thinned.shift()!.length;
  return thinned;
}

/** Kept within the limit of points. */
export const trimTrail = (segments: RideTrail['segments']): RideTrail['segments'] => {
  let kept = segments;
  while (count(kept) > MAX_TRAIL_POINTS) kept = thin(kept);
  return kept;
};

/** How much way the line shows, in km. */
export const trailKm = (segments: RideTrail['segments']): number =>
  segments.reduce((sum, segment) => segment.reduce((m, point, i) => (i ? m + distanceM(segment[i - 1]!, point) : m), sum), 0) / 1000;

/**
 * The trail after one look of the screen. `nowMs` is of a monotonic clock that counts sleep.
 *
 * The first position counts once the phone has a GPS signal, or on a pause, where the last point
 * of the ride is enough. A value seen before the signal was recorded earlier, so it only places the
 * map and the line starts with the first other value. After any break the old value, which the screen still holds, adds nothing:
 * the new segment starts with the first other value.
 */
export function readTrail(trail: RideTrail, { coord, paused, gpsSignal }: TrailReading, nowMs: number): RideTrail {
  const isRead = coord !== trail.input;
  const gap = isRead && trail.readAtMs !== null && (nowMs - trail.readAtMs > TRAIL_GAP_MS || nowMs < trail.readAtMs);
  const next: RideTrail = {
    ...trail,
    input: coord,
    readAtMs: isRead ? nowMs : trail.readAtMs,
    broken: trail.broken || gap || paused || coord === null,
    missed: trail.missed || (gap && !paused),
  };
  if (coord === null) return next;
  if (trail.position === null && !gpsSignal && !paused) return { ...next, stored: coord };
  if (trail.position !== null && trail.position[0] === coord[0] && trail.position[1] === coord[1]) return next;

  const position: TrailPoint = [coord[0], coord[1]];
  next.position = position;
  if (paused) return next;
  const { stored } = trail;
  if (trail.position === null && stored !== null && stored[0] === coord[0] && stored[1] === coord[1]) {
    return { ...next, broken: true };
  }

  const segment = next.segments.at(-1);
  const joins = !next.broken && segment !== undefined && distanceM(segment.at(-1)!, position) <= TRAIL_JUMP_M;
  const segments = joins ? [...next.segments.slice(0, -1), [...segment, position]] : [...next.segments, [position]];
  next.segments = count(segments) > MAX_TRAIL_POINTS ? thin(segments) : segments;
  next.broken = false;
  // Only a line that was there before has a gap.
  next.gapped = trail.gapped || (next.missed && !joins && segment !== undefined);
  next.missed = false;
  return next;
}
