/**
 * The way the rider goes, read from the line of the ride (#964). Not from a compass, which lies in a
 * holder and next to metal, and not from two last positions, which on a stop point anywhere.
 */
import { distanceM, type TrailPoint } from './rideTrail';

/** The direction is told over this way in a straight line, and again after as much. */
export const TRAVEL_MIN_M = 15;
/**
 * A place this far away in a straight line proves a ride. GPS that wanders 10 m around a standing
 * rider puts two positions 20 m apart, so 15 m alone would turn the map on every red light.
 */
export const TRAVEL_PROOF_M = 25;
/** The straight line to that place, as a part of the way ridden from it: wandering goes to and fro. */
export const TRAVEL_STRAIGHT = 0.7;
/** A smaller change is not shown. */
export const TRAVEL_TURN_DEG = 5;
/** Farther back along the way nothing can prove a ride any more. */
const GIVE_UP_M = 300;

export interface Travel {
  /** 0 is north, 90 is east; null until it is known. */
  deg: number | null;
  /** Where it was told. */
  at: TrailPoint | null;
}
export const NO_TRAVEL: Travel = { deg: null, at: null };

/** From -180 to 180: the shorter way round. */
export const turnDeg = (from: number, to: number) => ((((to - from) % 360) + 540) % 360) - 180;

function bearingDeg([lngA, latA]: TrailPoint, [lngB, latB]: TrailPoint): number {
  const x = (((lngB - lngA + 540) % 360) - 180) * Math.cos((((latA + latB) / 2) * Math.PI) / 180);
  return (Math.round((Math.atan2(x, latB - latA) * 180) / Math.PI) + 360) % 360;
}

/**
 * The direction after the last position of the segment. The same object while nothing changes: on a
 * stop, on a pause and at the beginning of a new segment the last direction stays.
 */
export function readTravel(before: Travel, segment: readonly TrailPoint[] | undefined): Travel {
  const here = segment?.at(-1);
  if (!segment || !here || (before.at && distanceM(before.at, here) < TRAVEL_MIN_M)) return before;
  let from: TrailPoint | null = null;
  let wayM = 0;
  for (let i = segment.length - 2; i >= 0 && wayM < GIVE_UP_M; i -= 1) {
    const place = segment[i]!;
    wayM += distanceM(place, segment[i + 1]!);
    const straightM = distanceM(place, here);
    if (from === null && straightM >= TRAVEL_MIN_M) from = place;
    if (from === null || straightM < TRAVEL_PROOF_M) continue;
    if (straightM < wayM * TRAVEL_STRAIGHT) return before;
    const deg = bearingDeg(from, here);
    const turned = before.deg === null || Math.abs(turnDeg(before.deg, deg)) >= TRAVEL_TURN_DEG;
    return { deg: turned ? deg : before.deg, at: here };
  }
  return before;
}
