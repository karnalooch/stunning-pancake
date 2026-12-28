/** Where the map of the ride screen looks from (#964). Numbers only, so it loads nothing of MapLibre. */

/** `navigation`: the way ridden is up and the map leans; `above`: north is up and the map is flat. */
export type RideMapLook = 'navigation' | 'above';

export const RIDE_MAP_PITCH = 45;
export const RIDER_SIZE = 44;
/** How far down the map the rider stands: lower when it leans, so more of the way ahead is seen. */
const RIDER_AT = { navigation: 2 / 3, above: 1 / 2 } as const;
/** From the middle of the rider to what must not cover them. */
const RIDER_ROOM = RIDER_SIZE / 2 + 8;

export interface RideMapCamera {
  bearing: number;
  pitch: number;
  /** The middle of the rider, in dp from the top; null until the map has its height. */
  riderY: number | null;
  height: number;
  /** The way the rider goes, 0 is north; null while it is not known. */
  heading: number | null;
  /** The map follows fingers, so nothing is animated. */
  instant: boolean;
}

/** Until the direction is known the map stands as it always did: north up, flat. */
export function lookFrom(look: RideMapLook, travelDeg: number | null) {
  const leans = look === 'navigation' && travelDeg !== null;
  return { bearing: leans ? travelDeg : 0, pitch: leans ? RIDE_MAP_PITCH : 0, share: RIDER_AT[leans ? 'navigation' : 'above'] };
}

/** `freeTo`: from there down something lies over the map. */
export const riderPlace = (height: number, share: number, freeTo: number) =>
  Math.round(Math.max(RIDER_ROOM, Math.min(height * share, freeTo - RIDER_ROOM)));

/**
 * MapLibre puts the position in the middle of what the padding leaves. All four sides, also as zeros:
 * a side that is not given keeps the value of the move before.
 */
export function cameraPadding({ riderY, height }: Pick<RideMapCamera, 'riderY' | 'height'>) {
  const lower = riderY === null ? 0 : Math.round(2 * riderY - height);
  return { top: Math.max(0, lower), bottom: Math.max(0, -lower), left: 0, right: 0 };
}
