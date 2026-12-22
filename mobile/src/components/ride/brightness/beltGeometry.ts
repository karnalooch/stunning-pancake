/** Sizes of the sun button and of the belt that grows out of it, from UKLAD-JAZDY-01 (j09). */
export const SUN = 64;
export const BELT_HEIGHT = 372;
export const KNOB = 56;
export const TRACK_HEIGHT = 200;
/** How far the centre of the knob can go. */
export const TRAVEL = TRACK_HEIGHT - KNOB;
/** From the bottom of the belt to the bottom of the track: border 2, the sun 60, gap 4. */
export const TRACK_BOTTOM = 66;

/** Level for a knob whose centre is `up` dp above its lowest place. */
export const levelAt = (up: number, min: number) => min + Math.min(1, Math.max(0, up / TRAVEL)) * (1 - min);

/** Where the knob stands, in dp above its lowest place. */
export const knobAt = (level: number, min: number) =>
  Math.min(1, Math.max(0, (level - min) / (1 - min))) * TRAVEL;
