/** Canonical activity types supported by 4VELO (Tier 0). */
export type ActivitySportType = 'RUN' | 'BIKE' | 'WALK';

/**
 * Types the old start screen offers. Hidden since #498: 4VELO is for cyclists for now, and
 * `StartAlpine` always starts a `BIKE` ride. Earlier activities of the other types keep their
 * names in the history.
 */
export const ACTIVITY_SPORT_OPTIONS: { type: ActivitySportType; labelPl: string; labelEn: string }[] = [
  { type: 'BIKE', labelPl: 'Rower', labelEn: 'Cycling' },
  { type: 'RUN', labelPl: 'Bieg', labelEn: 'Running' },
  { type: 'WALK', labelPl: 'Nordic walking', labelEn: 'Nordic walking' },
];
